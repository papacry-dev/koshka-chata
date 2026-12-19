import crypto from 'node:crypto';
import { tx } from './db.js';
import {
  config, HOUR, DAY, dayKey, monthKey, weekKey, prevWeekKey, prevMonthKey, weekEndsAt, monthEndsAt,
} from './config.js';
import {
  FOODS, LIMITS, REWARDED_GAMES_PER_DAY, STAGES, BRANCHES, SHOP, GAMES, FAIR_WEIGHTS,
  sanitizeLook, randomLook, randomName,
} from '../public/shared.js';

export class GameError extends Error {}
const fail = (msg) => { throw new GameError(msg); };
const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
const JSON_FIELDS = ['look', 'counters', 'items', 'equipped', 'medals', 'prev_stats'];
const MUTABLE = ['status', 'name', 'look', 'hatched_at', 'gone_at', 'updated_at', 'hunger', 'mood', 'clean', 'energy',
  'health', 'sleep_until', 'xp', 'stage', 'branch', 'strength', 'agility', 'coins', 'counters', 'items', 'equipped',
  'medals', 'stat_month', 'mood_sum', 'clean_sum', 'stat_hours', 'prev_stats', 'alerted_sick'];

// Needs decay per hour (awake / asleep)
const DECAY = {
  awake: { hunger: 4, mood: 3, clean: 2.5, energy: 2.5 },
  asleep: { hunger: 2, mood: 0, clean: 1, energy: -30 },
};

export class Game {
  constructor(db, { notify = () => {} } = {}) {
    this.db = db;
    this.notify = notify; // (chatId, text, {button?}) => void
    this.pendingPairs = new Map(); // userId -> {month, a, b, exp}
  }

  // ------------------------------------------------------------------ chats & members
  upsertChat(chatId, title) {
    this.db.prepare(`INSERT INTO chats (chat_id, title, created_at) VALUES (?, ?, ?)
      ON CONFLICT(chat_id) DO UPDATE SET title = excluded.title, bot_active = 1`).run(chatId, title || 'Чат', Date.now());
  }
  getChat(chatId) { return this.db.prepare('SELECT * FROM chats WHERE chat_id = ?').get(chatId); }
  /** Group upgraded to supergroup: Telegram gives it a new id. */
  migrateChat(oldId, newId) {
    tx(this.db, () => {
      if (this.getChat(newId)) this.db.prepare('DELETE FROM chats WHERE chat_id = ?').run(newId);
      for (const t of ['chats', 'members', 'pets', 'actions', 'game_sessions', 'game_scores', 'week_results', 'fair_entries', 'fair_results']) {
        this.db.prepare(`UPDATE OR IGNORE ${t} SET chat_id = ? WHERE chat_id = ?`).run(newId, oldId);
      }
    });
  }

  setBotActive(chatId, active) { this.db.prepare('UPDATE chats SET bot_active = ? WHERE chat_id = ?').run(active ? 1 : 0, chatId); }

  touchMember(chatId, user) {
    const name = [user.first_name, user.last_name].filter(Boolean).join(' ').slice(0, 40) || 'Без имени';
    this.db.prepare(`INSERT INTO members (chat_id, user_id, name, username, last_seen) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(chat_id, user_id) DO UPDATE SET name = excluded.name, username = excluded.username, last_seen = excluded.last_seen`)
      .run(chatId, user.id, name, user.username || null, Date.now());
  }
  isMember(chatId, userId) {
    return !!this.db.prepare('SELECT 1 FROM members WHERE chat_id = ? AND user_id = ?').get(chatId, userId);
  }
  userChats(userId) {
    return this.db.prepare(`SELECT c.chat_id, c.title, p.name AS pet_name, p.look, p.status, p.stage
      FROM members m JOIN chats c ON c.chat_id = m.chat_id
      LEFT JOIN pets p ON p.chat_id = c.chat_id AND p.status != 'gone'
      WHERE m.user_id = ? ORDER BY m.last_seen DESC`).all(userId)
      .map((r) => ({ ...r, look: r.look ? JSON.parse(r.look) : null }));
  }
  memberName(chatId, userId) {
    return this.db.prepare('SELECT name FROM members WHERE chat_id = ? AND user_id = ?').get(chatId, userId)?.name || 'Кто-то';
  }

  /** Group messages "feed" the pet's mood a little (if bot privacy mode is off). */
  onChatMessage(chatId) {
    const chat = this.getChat(chatId);
    if (!chat) return;
    const hour = Math.floor(Date.now() / HOUR);
    let bonus = chat.chatter_hour === hour ? chat.chatter_bonus : 0;
    if (bonus >= 10) return;
    bonus += 0.5;
    this.db.prepare('UPDATE chats SET chatter_hour = ?, chatter_bonus = ? WHERE chat_id = ?').run(hour, bonus, chatId);
    const pet = this.getPet(chatId);
    if (pet?.status === 'alive') { pet.mood = clamp(pet.mood + 0.5); this.savePet(pet); }
  }

  // ------------------------------------------------------------------ pets: load/save/decay
  loadPet(chatId) {
    const row = this.db.prepare(`SELECT * FROM pets WHERE chat_id = ? AND status != 'gone' ORDER BY id DESC LIMIT 1`).get(chatId);
    if (!row) return null;
    const pet = { ...row };
    for (const f of JSON_FIELDS) pet[f] = JSON.parse(pet[f]);
    return pet;
  }

  /** Load the chat's current pet with time-based decay applied (and persisted). */
  getPet(chatId, now = Date.now()) {
    const pet = this.loadPet(chatId);
    if (!pet) return null;
    if (pet.status === 'alive' && now - pet.updated_at > 1000) {
      this.applyDecay(pet, now);
      this.savePet(pet);
    }
    return pet;
  }

  savePet(pet) {
    const vals = MUTABLE.map((f) => (JSON_FIELDS.includes(f) ? JSON.stringify(pet[f]) : pet[f]));
    this.db.prepare(`UPDATE pets SET ${MUTABLE.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`).run(...vals, pet.id);
  }

  applyDecay(pet, now) {
    let t = Math.max(pet.updated_at, now - 30 * DAY);
    while (t < now && pet.status === 'alive') {
      const step = Math.min(HOUR, now - t);
      const h = step / HOUR;
      const asleep = t < pet.sleep_until;
      const r = asleep ? DECAY.asleep : DECAY.awake;
      const tired = pet.energy < 15 ? 1.5 : 1;
      pet.hunger = clamp(pet.hunger - r.hunger * h);
      pet.mood = clamp(pet.mood - r.mood * h * tired);
      pet.clean = clamp(pet.clean - r.clean * h);
      pet.energy = clamp(pet.energy - r.energy * h);

      const low = [pet.hunger, pet.mood, pet.clean].filter((v) => v < 15).length;
      if (low) pet.health = clamp(pet.health - 3 * low * h);
      else if (Math.min(pet.hunger, pet.mood, pet.clean) > 40) pet.health = clamp(pet.health + 2 * h);
      if (pet.mood < 25) pet.counters.neglect = (pet.counters.neglect || 0) + h;

      // monthly averages for the fair
      const m = monthKey(t);
      if (pet.stat_month !== m) {
        if (pet.stat_month && pet.stat_hours > 0) {
          pet.prev_stats = { month: pet.stat_month, mood: pet.mood_sum / pet.stat_hours, clean: pet.clean_sum / pet.stat_hours };
        }
        pet.stat_month = m; pet.mood_sum = 0; pet.clean_sum = 0; pet.stat_hours = 0;
      }
      pet.mood_sum += pet.mood * h;
      pet.clean_sum += pet.clean * h;
      pet.stat_hours += h;

      if (pet.health <= 0) {
        pet.status = 'gone';
        pet.gone_at = t + step;
        this.notify(pet.chat_id, `💔 ${pet.name} слишком долго был без заботы и ушёл искать новый дом...\n\nОн останется в мемориале чата. Заведите нового питомца — и в этот раз заботьтесь вместе!`, { button: 'Завести нового' });
      }
      t += step;
    }
    pet.updated_at = now;
    if (pet.status === 'alive') {
      if (pet.health < 35 && !pet.alerted_sick) {
        pet.alerted_sick = 1;
        this.notify(pet.chat_id, `🤒 ${pet.name} заболел!\n\nКаждый может дать лекарство один раз в день — нужно несколько разных людей, чтобы вылечить.`, { button: 'Вылечить' });
      } else if (pet.health > 60) pet.alerted_sick = 0;
    }
  }

  // ------------------------------------------------------------------ creation & egg
  createPet(chatId, userId, { name, look, random } = {}) {
    return tx(this.db, () => {
      if (this.loadPet(chatId)) fail('У этого чата уже есть питомец');
      const finalLook = random ? randomLook() : sanitizeLook(look);
      let finalName = String(name || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20);
      if (!finalName) finalName = randomName();
      const now = Date.now();
      this.db.prepare(`INSERT INTO pets (chat_id, name, look, created_by, created_at, updated_at, stat_month)
        VALUES (?, ?, ?, ?, ?, ?, ?)`).run(chatId, finalName, JSON.stringify(finalLook), userId, now, now, monthKey(now));
      this.logAction(this.loadPet(chatId), userId, 'create');
      return this.loadPet(chatId);
    });
  }

  warmEgg(chatId, userId) {
    return tx(this.db, () => {
      const pet = this.loadPet(chatId);
      if (!pet || pet.status !== 'egg') fail('Яйца нет');
      const already = this.db.prepare(`SELECT 1 FROM actions WHERE pet_id = ? AND user_id = ? AND kind = 'warm'`).get(pet.id, userId);
      if (already) fail('Ты уже согрел яйцо — позови друзей из чата!');
      this.logAction(pet, userId, 'warm');
      const warmers = this.eggWarmers(pet);
      if (warmers.length >= config.hatchWarmers) {
        const now = Date.now();
        Object.assign(pet, { status: 'alive', stage: 1, hatched_at: now, updated_at: now });
        this.savePet(pet);
        this.notify(chatId, `🐣 Ура! Из яйца вылупился ${pet.name}!\n\nТеперь это питомец всего чата. Кормите, играйте, растите вместе — у каждого свой лимит заботы в день.`, { button: 'Познакомиться' });
        return { hatched: true };
      }
      return { hatched: false, warmers: warmers.length, need: config.hatchWarmers };
    });
  }

  eggWarmers(pet) {
    return this.db.prepare(`SELECT a.user_id, m.name FROM actions a LEFT JOIN members m ON m.chat_id = a.chat_id AND m.user_id = a.user_id
      WHERE a.pet_id = ? AND a.kind = 'warm' ORDER BY a.id`).all(pet.id);
  }

  // ------------------------------------------------------------------ care actions
  logAction(pet, userId, kind, detail = null) {
    const now = Date.now();
    this.db.prepare(`INSERT INTO actions (pet_id, chat_id, user_id, kind, detail, day, month, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(pet.id, pet.chat_id, userId, kind, detail, dayKey(now), monthKey(now), now);
  }

  usedToday(chatId, userId, kind) {
    return this.db.prepare(`SELECT COUNT(*) n FROM actions WHERE chat_id = ? AND user_id = ? AND day = ? AND kind = ?`)
      .get(chatId, userId, dayKey(), kind).n;
  }

  limitsLeft(chatId, userId) {
    const left = {};
    for (const [k, max] of Object.entries(LIMITS)) left[k] = Math.max(0, max - this.usedToday(chatId, userId, k));
    left.games = Math.max(0, REWARDED_GAMES_PER_DAY - this.usedToday(chatId, userId, 'game'));
    return left;
  }

  act(chatId, userId, kind, opts = {}) {
    return tx(this.db, () => {
      const pet = this.getPet(chatId);
      if (!pet) fail('Питомца нет');
      if (pet.status !== 'alive') fail('Питомец ещё в яйце');
      const now = Date.now();
      const asleep = now < pet.sleep_until;
      if (asleep && kind !== 'wake') fail(`${pet.name} спит 😴 Не буди!`);
      if (LIMITS[kind] !== undefined && this.usedToday(chatId, userId, kind) >= LIMITS[kind]) {
        fail('Твой лимит на сегодня исчерпан — дай позаботиться другим из чата 😉');
      }
      let detail = null;
      let msg = '';
      switch (kind) {
        case 'feed': {
          const food = FOODS[opts.food];
          if (!food) fail('Неизвестная еда');
          if (pet.hunger > 92) fail(`${pet.name} уже сыт и отворачивается 🙅`);
          pet.hunger = clamp(pet.hunger + food.hunger);
          if (food.mood) pet.mood = clamp(pet.mood + food.mood);
          if (food.health) pet.health = clamp(pet.health + food.health);
          if (food.strength) pet.strength = clamp(pet.strength + food.strength * (1 - pet.strength / 110));
          if (opts.food === 'cake') pet.counters.sweet = (pet.counters.sweet || 0) + 1;
          detail = opts.food;
          msg = `${food.emoji} Ням!`;
          break;
        }
        case 'wash':
          if (pet.clean > 90) fail(`${pet.name} и так блестит ✨`);
          pet.clean = clamp(pet.clean + 40);
          pet.counters.wash = (pet.counters.wash || 0) + 1;
          msg = '🛁 Чистота!';
          break;
        case 'play':
          if (pet.energy < 10) fail(`${pet.name} слишком устал — уложите спать`);
          pet.mood = clamp(pet.mood + 15);
          pet.energy = clamp(pet.energy - 5);
          msg = '💞 Мурчит от счастья';
          break;
        case 'sleep':
          if (pet.energy > 70) fail(`${pet.name} бодр и не хочет спать`);
          pet.sleep_until = now + 90 * 60e3;
          msg = '😴 Спокойной ночи...';
          break;
        case 'heal':
          if (pet.health >= 70) fail(`${pet.name} здоров!`);
          pet.health = clamp(pet.health + 20);
          msg = '💊 Стало лучше';
          break;
        default:
          fail('Неизвестное действие');
      }
      this.addXp(pet, 5);
      this.savePet(pet);
      this.logAction(pet, userId, kind, detail);
      return { msg };
    });
  }

  addXp(pet, amount) {
    pet.xp += amount;
    while (pet.stage < STAGES.length - 1 && pet.xp >= STAGES[pet.stage + 1].xp) {
      pet.stage += 1;
      let extra = '';
      if (pet.stage === 2 && !pet.branch) {
        pet.branch = this.pickBranch(pet);
        const b = BRANCHES[pet.branch];
        if (pet.branch) extra = `\nОн вырос и стал: ${b.emoji} ${b.name}! (${b.desc.toLowerCase()})`;
      }
      this.notify(pet.chat_id, `🎉 ${pet.name} подрос: теперь он ${STAGES[pet.stage].name}!${extra}`, { button: 'Посмотреть' });
    }
  }

  pickBranch(pet) {
    const c = pet.counters;
    const scores = { sweet: (c.sweet || 0) * 1, sport: (c.sport || 0) * 0.8, dandy: (c.wash || 0) * 1.3, punk: (c.neglect || 0) / 5 };
    const [best, val] = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
    return val >= 4 ? best : '';
  }

  // ------------------------------------------------------------------ shop
  buy(chatId, userId, itemId) {
    return tx(this.db, () => {
      const pet = this.getPet(chatId);
      if (!pet || pet.status !== 'alive') fail('Нет питомца');
      const item = SHOP.find((i) => i.id === itemId) || fail('Нет такого предмета');
      if (pet.items.includes(itemId)) fail('Уже куплено');
      if (pet.coins < item.price) fail('Не хватает монет — играйте в мини-игры!');
      pet.coins -= item.price;
      pet.items.push(itemId);
      pet.equipped[item.slot] = itemId;
      this.savePet(pet);
      this.logAction(pet, userId, 'buy', itemId);
      return { ok: true };
    });
  }

  equip(chatId, userId, itemId, on) {
    const pet = this.getPet(chatId);
    if (!pet || pet.status !== 'alive') fail('Нет питомца');
    const item = SHOP.find((i) => i.id === itemId) || fail('Нет такого предмета');
    if (!pet.items.includes(itemId)) fail('Сначала купите');
    if (on) pet.equipped[item.slot] = itemId;
    else if (pet.equipped[item.slot] === itemId) delete pet.equipped[item.slot];
    this.savePet(pet);
    return { ok: true };
  }

  // ------------------------------------------------------------------ mini-games & tournament
  startGame(chatId, userId, game) {
    if (!GAMES[game]) fail('Нет такой игры');
    const pet = this.getPet(chatId);
    if (!pet || pet.status !== 'alive') fail('Сначала вырастите питомца');
    const sid = crypto.randomBytes(12).toString('hex');
    this.db.prepare('INSERT INTO game_sessions (sid, chat_id, user_id, game, started_at) VALUES (?, ?, ?, ?, ?)')
      .run(sid, chatId, userId, game, Date.now());
    this.db.prepare('DELETE FROM game_sessions WHERE started_at < ?').run(Date.now() - DAY);
    return { sid };
  }

  finishGame(userId, sid, rawScore) {
    return tx(this.db, () => {
      const s = this.db.prepare('SELECT * FROM game_sessions WHERE sid = ?').get(sid);
      if (!s || s.user_id !== userId || s.finished) fail('Игровая сессия не найдена');
      this.db.prepare('UPDATE game_sessions SET finished = 1 WHERE sid = ?').run(sid);
      const elapsed = (Date.now() - s.started_at) / 1000;
      let score = Math.max(0, Math.floor(Number(rawScore) || 0));
      // light anti-cheat: plausible score for the time played
      if (s.game === 'catch') { if (elapsed < 20) score = 0; score = Math.min(score, 1500); }
      if (s.game === 'power') score = Math.min(score, Math.floor(elapsed * 100), 6000);

      const chatId = s.chat_id;
      const week = weekKey();
      const before = this.weekRanking(week);
      const prev = this.db.prepare('SELECT best FROM game_scores WHERE week = ? AND chat_id = ? AND user_id = ? AND game = ?')
        .get(week, chatId, userId, s.game);
      this.db.prepare(`INSERT INTO game_scores (week, chat_id, user_id, game, best, plays) VALUES (?, ?, ?, ?, ?, 1)
        ON CONFLICT(week, chat_id, user_id, game) DO UPDATE SET best = MAX(best, excluded.best), plays = plays + 1`)
        .run(week, chatId, userId, s.game, score);
      const newRecord = !prev || score > prev.best;

      const pet = this.getPet(chatId);
      let rewards = null;
      if (pet?.status === 'alive' && this.usedToday(chatId, userId, 'game') < REWARDED_GAMES_PER_DAY) {
        const perf = Math.min(1, score / (s.game === 'catch' ? 600 : 800));
        const stat = GAMES[s.game].stat;
        const gain = +(3 * perf * (1 - pet[stat] / 110)).toFixed(2);
        const coins = Math.min(40, Math.floor(score / 15));
        const xp = Math.min(25, 3 + Math.floor(score / 40));
        pet[stat] = clamp(pet[stat] + gain);
        pet.mood = clamp(pet.mood + 8);
        pet.energy = clamp(pet.energy - 6);
        pet.coins += coins;
        pet.counters.sport = (pet.counters.sport || 0) + 1;
        this.addXp(pet, xp);
        this.savePet(pet);
        rewards = { coins, xp, stat, gain, mood: 8 };
      }
      if (pet) this.logAction(pet, userId, 'game', `${s.game}:${score}`);

      const after = this.weekRanking(week);
      this.checkOvertake(chatId, before, after);
      const myRank = after.findIndex((r) => r.chat_id === chatId) + 1;
      const best = Math.max(score, prev?.best || 0);
      return { score, best, newRecord, rewards, chatRank: myRank, chats: after.length };
    });
  }

  /** Chat tournament score = sum of the 5 best players' weekly records in each game. */
  weekRanking(week = weekKey()) {
    return this.db.prepare(`SELECT g.chat_id, c.title, SUM(g.best) AS score, COUNT(DISTINCT g.user_id) AS players
      FROM (SELECT chat_id, user_id, best, ROW_NUMBER() OVER (PARTITION BY chat_id, game ORDER BY best DESC) rn
            FROM game_scores WHERE week = ?) g
      JOIN chats c ON c.chat_id = g.chat_id
      WHERE g.rn <= 5 GROUP BY g.chat_id ORDER BY score DESC, g.chat_id`).all(week);
  }

  checkOvertake(chatId, before, after) {
    const oldRank = before.findIndex((r) => r.chat_id === chatId);
    const newRank = after.findIndex((r) => r.chat_id === chatId);
    if (newRank < 0 || (oldRank >= 0 && newRank >= oldRank)) return;
    const me = after[newRank];
    const passedUntil = oldRank < 0 ? before.length : oldRank;
    for (let i = newRank; i < passedUntil && i < 3 + newRank; i++) {
      const victim = before[i];
      if (!victim || victim.chat_id === chatId) continue;
      const chat = this.getChat(victim.chat_id);
      if (!chat || Date.now() - chat.last_overtake_alert < 2 * HOUR) continue;
      this.db.prepare('UPDATE chats SET last_overtake_alert = ? WHERE chat_id = ?').run(Date.now(), victim.chat_id);
      const place = after.findIndex((r) => r.chat_id === victim.chat_id) + 1;
      this.notify(victim.chat_id, `⚔️ Чат «${me.title}» обогнал вас в недельном турнире!\nВы теперь на ${place} месте. Отыграемся? 💪`, { button: 'Отыграться' });
    }
  }

  tournament(chatId, userId) {
    const week = weekKey();
    const ranking = this.weekRanking(week);
    const idx = ranking.findIndex((r) => r.chat_id === chatId);
    const players = this.db.prepare(`SELECT g.user_id, m.name, g.game, g.best FROM game_scores g
      LEFT JOIN members m ON m.chat_id = g.chat_id AND m.user_id = g.user_id
      WHERE g.week = ? AND g.chat_id = ? ORDER BY g.best DESC`).all(week, chatId);
    const byUser = {};
    for (const p of players) {
      byUser[p.user_id] ??= { user_id: p.user_id, name: p.name || 'Игрок', catch: 0, power: 0 };
      byUser[p.user_id][p.game] = p.best;
    }
    const lastWeek = this.db.prepare('SELECT rank, score FROM week_results WHERE week = ? AND chat_id = ?').get(prevWeekKey(), chatId);
    return {
      week, endsAt: weekEndsAt(),
      top: ranking.slice(0, 10).map((r, i) => ({ rank: i + 1, chat_id: r.chat_id, title: r.title, score: r.score, players: r.players })),
      mine: idx >= 0 ? { rank: idx + 1, score: ranking[idx].score, gapUp: idx > 0 ? ranking[idx - 1].score - ranking[idx].score + 1 : 0 } : null,
      totalChats: ranking.length,
      players: Object.values(byUser).sort((a, b) => b.catch + b.power - a.catch - a.power),
      myBest: byUser[userId] || { catch: 0, power: 0 },
      lastWeek,
    };
  }

  finalizeWeekIfNeeded() {
    const week = prevWeekKey();
    if (this.kvGet('week_done') === week) return;
    tx(this.db, () => {
      if (this.kvGet('week_done') === week) return;
      this.kvSet('week_done', week);
      const ranking = this.weekRanking(week);
      const prizes = [300, 200, 100];
      ranking.forEach((r, i) => {
        this.db.prepare('INSERT OR IGNORE INTO week_results (week, chat_id, rank, score) VALUES (?, ?, ?, ?)').run(week, r.chat_id, i + 1, r.score);
        const pet = this.getPet(r.chat_id);
        const prize = prizes[i] || 20;
        if (pet?.status === 'alive') {
          pet.coins += prize;
          if (i === 0) pet.medals.push({ type: 'cup', label: 'Кубок недели', period: week });
          this.savePet(pet);
        }
        const medal = ['🥇', '🥈', '🥉'][i] || '🏅';
        this.notify(r.chat_id, `${medal} Итоги недельного турнира чатов: вы на ${i + 1} месте из ${ranking.length}!\nОчки: ${r.score}. Приз в копилку: +${prize} 🪙\n\nНовая неделя уже началась — всё с нуля!`, { button: 'Играть' });
      });
    });
  }

  // ------------------------------------------------------------------ monthly fair
  fairRegister(chatId) {
    const pet = this.getPet(chatId);
    if (!pet || pet.status !== 'alive') fail('Сначала вырастите питомца');
    const month = monthKey();
    const exists = this.db.prepare('SELECT 1 FROM fair_entries WHERE month = ? AND chat_id = ?').get(month, chatId);
    if (exists) fail('Уже записаны!');
    this.db.prepare('INSERT INTO fair_entries (month, chat_id, pet_id, registered_at) VALUES (?, ?, ?, ?)').run(month, chatId, pet.id, Date.now());
    return { ok: true };
  }

  friendship(chatId, month) {
    const n = this.db.prepare(`SELECT COUNT(DISTINCT user_id) n FROM actions WHERE chat_id = ? AND month = ?`).get(chatId, month).n;
    return clamp(n * 15);
  }

  /** Scores 0..100 for each fair category. */
  fairScores(pet, entry, month) {
    let moodAvg = pet.mood, cleanAvg = pet.clean;
    if (pet.stat_month === month && pet.stat_hours > 0) { moodAvg = pet.mood_sum / pet.stat_hours; cleanAvg = pet.clean_sum / pet.stat_hours; }
    else if (pet.prev_stats?.month === month) { moodAvg = pet.prev_stats.mood; cleanAvg = pet.prev_stats.clean; }
    const outfit = clamp(Object.keys(pet.equipped).length * 34);
    const popular = clamp(50 + ((entry?.elo ?? 1000) - 1000) / 4);
    const s = {
      beauty: 0.5 * popular + 0.3 * cleanAvg + 0.2 * outfit,
      fitness: 0.7 * clamp((pet.strength + pet.agility) / 2) + 0.3 * pet.health,
      joy: moodAvg,
      friendship: this.friendship(pet.chat_id, month),
    };
    s.total = Object.entries(FAIR_WEIGHTS).reduce((acc, [k, w]) => acc + s[k] * w, 0);
    for (const k of Object.keys(s)) s[k] = Math.round(s[k] * 10) / 10;
    return s;
  }

  fair(chatId, userId) {
    const month = monthKey();
    const entry = this.db.prepare('SELECT * FROM fair_entries WHERE month = ? AND chat_id = ?').get(month, chatId);
    const pet = this.getPet(chatId);
    const count = this.db.prepare('SELECT COUNT(*) n FROM fair_entries WHERE month = ?').get(month).n;
    let preview = null, place = null;
    if (entry && pet?.status === 'alive') {
      preview = this.fairScores(pet, entry, month);
      const others = this.db.prepare('SELECT chat_id FROM fair_entries WHERE month = ?').all(month);
      if (others.length <= 60) {
        const totals = others.map((o) => {
          if (o.chat_id === chatId) return preview.total;
          const p = this.getPet(o.chat_id);
          const e = this.db.prepare('SELECT * FROM fair_entries WHERE month = ? AND chat_id = ?').get(month, o.chat_id);
          return p?.status === 'alive' ? this.fairScores(p, e, month).total : 0;
        });
        place = totals.filter((t) => t > preview.total).length + 1;
      }
    }
    const prev = prevMonthKey();
    return {
      month, endsAt: monthEndsAt(), registered: !!entry, participants: count,
      preview, place,
      votesToday: this.db.prepare('SELECT COUNT(*) n FROM fair_votes WHERE user_id = ? AND day = ?').get(userId, dayKey()).n,
      votesMax: 30,
      myLast: this.db.prepare('SELECT * FROM fair_results WHERE month = ? AND chat_id = ?').get(prev, chatId) || null,
      podium: this.db.prepare('SELECT * FROM fair_results WHERE month = ? ORDER BY rank LIMIT 3').all(prev)
        .map((r) => ({ ...r, look: JSON.parse(r.look), awards: JSON.parse(r.awards) })),
      prevMonth: prev,
    };
  }

  fairPair(chatId, userId) {
    const month = monthKey();
    const myChats = this.db.prepare('SELECT chat_id FROM members WHERE user_id = ?').all(userId).map((r) => r.chat_id);
    const exclude = new Set([chatId, ...myChats]);
    const pool = this.db.prepare('SELECT chat_id FROM fair_entries WHERE month = ?').all(month)
      .map((r) => r.chat_id).filter((id) => !exclude.has(id));
    if (pool.length < 2) return { pair: null };
    const a = pool.splice(Math.floor(Math.random() * pool.length), 1)[0];
    const b = pool[Math.floor(Math.random() * pool.length)];
    this.pendingPairs.set(userId, { month, a, b, exp: Date.now() + 10 * 60e3 });
    const card = (id) => {
      const p = this.getPet(id);
      return p && { chat_id: id, name: p.name, look: p.look, stage: p.stage, branch: p.branch, equipped: p.equipped, mood: p.mood, clean: p.clean, health: p.health, medals: p.medals, title: this.getChat(id)?.title };
    };
    const ca = card(a), cb = card(b);
    if (!ca || !cb) return { pair: null };
    return { pair: [ca, cb] };
  }

  fairVote(chatId, userId, winner) {
    return tx(this.db, () => {
      const p = this.pendingPairs.get(userId);
      if (!p || p.exp < Date.now() || (winner !== p.a && winner !== p.b)) fail('Пара устарела, обновите');
      this.pendingPairs.delete(userId);
      const day = dayKey();
      const n = this.db.prepare('SELECT COUNT(*) n FROM fair_votes WHERE user_id = ? AND day = ?').get(userId, day).n;
      if (n >= 30) fail('На сегодня всё — 30 голосов. Возвращайся завтра!');
      const loser = winner === p.a ? p.b : p.a;
      const get = (id) => this.db.prepare('SELECT elo FROM fair_entries WHERE month = ? AND chat_id = ?').get(p.month, id);
      const ew = get(winner)?.elo, el = get(loser)?.elo;
      if (ew === undefined || el === undefined) fail('Участник выбыл');
      const exp = 1 / (1 + 10 ** ((el - ew) / 400));
      const K = 24;
      this.db.prepare('UPDATE fair_entries SET elo = elo + ?, votes = votes + 1 WHERE month = ? AND chat_id = ?').run(K * (1 - exp), p.month, winner);
      this.db.prepare('UPDATE fair_entries SET elo = elo - ?, votes = votes + 1 WHERE month = ? AND chat_id = ?').run(K * (1 - exp), p.month, loser);
      this.db.prepare('INSERT INTO fair_votes (month, user_id, day, a, b, winner, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(p.month, userId, day, p.a, p.b, winner, Date.now());
      // judging is rewarded: +1 coin to the voter's chat
      const pet = this.getPet(chatId);
      if (pet?.status === 'alive') { pet.coins += 1; this.savePet(pet); }
      return { ok: true, votesToday: n + 1 };
    });
  }

  finalizeMonthIfNeeded() {
    const month = prevMonthKey();
    if (this.kvGet('fair_done') === month) return;
    tx(this.db, () => {
      if (this.kvGet('fair_done') === month) return;
      this.kvSet('fair_done', month);
      const entries = this.db.prepare('SELECT * FROM fair_entries WHERE month = ?').all(month);
      const rows = [];
      for (const e of entries) {
        const pet = this.getPet(e.chat_id);
        if (!pet || pet.id !== e.pet_id || pet.status !== 'alive') continue;
        rows.push({ e, pet, s: this.fairScores(pet, e, month) });
      }
      if (!rows.length) return;
      rows.sort((a, b) => b.s.total - a.s.total);
      const awards = new Map(rows.map((r) => [r.e.chat_id, []]));
      const give = (chat, type, label, coins) => awards.get(chat).push({ type, label, coins });
      ['🥇 Чемпион ярмарки', '🥈 Серебро ярмарки', '🥉 Бронза ярмарки'].forEach((label, i) => {
        if (rows[i]) give(rows[i].e.chat_id, ['gold', 'silver', 'bronze'][i], label, [1000, 600, 400][i]);
      });
      const catLabels = { beauty: '✨ Красавчик месяца', fitness: '💪 Атлет месяца', joy: '😊 Душа компании', friendship: '🤝 Самый дружный чат' };
      for (const [cat, label] of Object.entries(catLabels)) {
        const best = [...rows].sort((a, b) => b.s[cat] - a.s[cat])[0];
        give(best.e.chat_id, cat, label, 250);
      }
      const fav = [...rows].filter((r) => r.e.votes >= 10).sort((a, b) => b.e.elo - a.e.elo)[0];
      if (fav) give(fav.e.chat_id, 'people', '❤️ Народный любимец', 250);

      rows.forEach((r, i) => {
        const list = awards.get(r.e.chat_id);
        const coins = 50 + list.reduce((a, x) => a + x.coins, 0);
        r.pet.coins += coins;
        for (const a of list) r.pet.medals.push({ type: a.type, label: a.label, period: month });
        this.savePet(r.pet);
        this.db.prepare(`INSERT OR REPLACE INTO fair_results (month, chat_id, pet_id, pet_name, look, beauty, fitness, joy, friendship, total, rank, awards)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(month, r.e.chat_id, r.pet.id, r.pet.name, JSON.stringify(r.pet.look),
          r.s.beauty, r.s.fitness, r.s.joy, r.s.friendship, r.s.total, i + 1, JSON.stringify(list));
        const aw = list.length ? `\n\nНаграды:\n${list.map((a) => a.label).join('\n')}` : '';
        this.notify(r.e.chat_id, `🎪 Итоги ярмарки питомцев!\n\n${r.pet.name} занял ${i + 1} место из ${rows.length}\n✨ Внешний вид: ${r.s.beauty}\n💪 Физическая форма: ${r.s.fitness}\n😊 Радость жизни: ${r.s.joy}\n🤝 Дружба чата: ${r.s.friendship}\n⭐ Итог: ${r.s.total}${aw}\n\n+${coins} 🪙 в копилку. Новая ярмарка уже открыта — записывайтесь!`, { button: 'На ярмарку' });
      });
    });
  }

  // ------------------------------------------------------------------ state for the Mini App
  state(chatId, userId) {
    const chat = this.getChat(chatId);
    const pet = this.getPet(chatId);
    const feed = this.db.prepare(`SELECT a.kind, a.detail, a.created_at, a.user_id, m.name FROM actions a
      LEFT JOIN members m ON m.chat_id = a.chat_id AND m.user_id = a.user_id
      WHERE a.chat_id = ? ORDER BY a.id DESC LIMIT 15`).all(chatId);
    const memorial = this.db.prepare(`SELECT name, look, created_at, gone_at, stage FROM pets WHERE chat_id = ? AND status = 'gone' ORDER BY id DESC LIMIT 5`)
      .all(chatId).map((p) => ({ ...p, look: JSON.parse(p.look) }));
    const out = {
      chat: chat && { id: chat.chat_id, title: chat.title },
      me: { id: userId, limits: this.limitsLeft(chatId, userId) },
      pet: null, feed, memorial, now: Date.now(),
    };
    if (pet) {
      out.pet = {
        id: pet.id, name: pet.name, status: pet.status, look: pet.look, stage: pet.stage, branch: pet.branch,
        hunger: pet.hunger, mood: pet.mood, clean: pet.clean, energy: pet.energy, health: pet.health,
        sleeping: Date.now() < pet.sleep_until, sleep_until: pet.sleep_until,
        xp: pet.xp, nextXp: STAGES[pet.stage + 1]?.xp ?? null, stageXp: STAGES[pet.stage]?.xp ?? 0,
        strength: pet.strength, agility: pet.agility, coins: pet.coins,
        items: pet.items, equipped: pet.equipped, medals: pet.medals,
        created_at: pet.created_at, hatched_at: pet.hatched_at,
      };
      if (pet.status === 'egg') {
        const w = this.eggWarmers(pet);
        out.egg = { warmers: w.map((x) => x.name || 'Кто-то'), need: config.hatchWarmers, iWarmed: w.some((x) => x.user_id === userId) };
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ periodic jobs (bot reminders)
  tick(now = Date.now()) {
    this.finalizeWeekIfNeeded();
    this.finalizeMonthIfNeeded();
    const chats = this.db.prepare('SELECT * FROM chats WHERE bot_active = 1').all();
    const hourLocal = new Date(now + config.tzOffset * HOUR).getUTCHours();
    for (const chat of chats) {
      const pet = this.getPet(chat.chat_id, now);
      if (!pet) continue;
      const awake = hourLocal >= 9 && hourLocal < 23;
      if (pet.status === 'alive' && awake && now >= pet.sleep_until && now - chat.last_hungry_alert > 4 * HOUR) {
        let text = null;
        if (pet.hunger < 20) text = `🥺 ${pet.name} очень голодный... Кто покормит?`;
        else if (pet.mood < 20) text = `😢 ${pet.name} грустит. Поиграйте с ним!`;
        else if (pet.clean < 15) text = `🦨 ${pet.name} весь в грязи. Пора в ванну!`;
        if (text) {
          this.db.prepare('UPDATE chats SET last_hungry_alert = ? WHERE chat_id = ?').run(now, chat.chat_id);
          this.notify(chat.chat_id, text, { button: 'Помочь' });
        }
      }
      const today = dayKey(now);
      if (hourLocal >= 10 && chat.last_report_day !== today) {
        this.db.prepare('UPDATE chats SET last_report_day = ? WHERE chat_id = ?').run(today, chat.chat_id);
        const report = this.dailyReport(chat, pet, now);
        if (report) this.notify(chat.chat_id, report, { button: 'Открыть' });
      }
    }
  }

  dailyReport(chat, pet, now) {
    const yesterday = dayKey(now - DAY);
    if (pet.status === 'egg') {
      return `🥚 Яйцо всё ещё ждёт тепла! Нужно ${config.hatchWarmers} разных человека, чтобы ${pet.name} вылупился.`;
    }
    const rows = this.db.prepare(`SELECT a.user_id, m.name, COUNT(*) n FROM actions a
      LEFT JOIN members m ON m.chat_id = a.chat_id AND m.user_id = a.user_id
      WHERE a.chat_id = ? AND a.day = ? GROUP BY a.user_id ORDER BY n DESC`).all(chat.chat_id, yesterday);
    const missed = this.db.prepare(`SELECT name FROM members WHERE chat_id = ? AND last_seen < ? AND last_seen > ? ORDER BY last_seen DESC LIMIT 3`)
      .all(chat.chat_id, now - 3 * DAY, now - 30 * DAY).map((r) => r.name);
    const bar = (v) => (v > 70 ? '🟢' : v > 35 ? '🟡' : '🔴');
    let t = `☀️ Доброе утро от ${pet.name}!\n\n${bar(pet.hunger)} Сытость ${Math.round(pet.hunger)}  ${bar(pet.mood)} Настроение ${Math.round(pet.mood)}\n${bar(pet.clean)} Чистота ${Math.round(pet.clean)}  ${bar(pet.health)} Здоровье ${Math.round(pet.health)}`;
    if (rows.length) t += `\n\n👑 Кормилец дня: ${rows[0].name || 'Кто-то'} (${rows[0].n} действий)\nВчера заботились: ${rows.length} чел.`;
    else t += `\n\nВчера никто не заходил... 😔`;
    if (missed.length) t += `\n\n🥲 Скучаю по: ${missed.join(', ')}`;
    const rank = this.weekRanking().findIndex((r) => r.chat_id === chat.chat_id);
    if (rank >= 0) t += `\n\n🏆 Ваш чат на ${rank + 1} месте в турнире недели`;
    return t;
  }

  kvGet(k) { return this.db.prepare('SELECT v FROM kv WHERE k = ?').get(k)?.v ?? null; }
  kvSet(k, v) { this.db.prepare('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)').run(k, v); }
}
