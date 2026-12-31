// DEV only: made-up history for the statistics page (POST /api/dev/stats-seed, a DEV server without a bot token).
// Invented groups, people and cats over the last `days` days: homes appear, people come and go, cats grow, things are
// bought. Nothing here is anyone's real data. Never run it on a real base: it only adds rows, but they are all fake.
import { DAY, HOUR, dayKey, monthKey, weekKey } from '../src/config.js';
import { tx } from '../src/db.js';
import { pseudonym } from '../src/telemetry.js';
import { PAIR_BASE } from '../src/util.js';
import { randomLook, randomName, CLICK_LEVELS, GAMES } from '../public/shared.js';

const TITLES = ['Тестовая группа', 'Котоклуб', 'Мурлыкин двор', 'Пушистый чат', 'Хвост трубой', 'Клубок новостей', 'Сырники и коты',
  'Лапки вверх', 'Чай с котом', 'Пятничный мур', 'Дача у озера', 'Книжный клуб', 'Соседи по подъезду', 'Утренний кофе', 'Однокурсники',
  'Мяу-команда', 'Тёплый подоконник', 'Рыбный четверг', 'Кошачья почта', 'Шерсть на свитере'];
const COIN_ITEMS = ['pouch', 'chicken', 'mouse', 'feather', 'bow', 'flower', 'bell', 'scarf', 'scratcher', 'bed', 'tray_house', 'glasses'];
const STAR_ITEMS = ['pate', 'shrimp', 'salmon', 'catnip', 'wand', 'laser', 'tunnel', 'silica', 'fountain', 'bowtie', 'tophat', 'tree', 'crown', 'tuna'];
const STAR_PRICE = { pate: 3, shrimp: 6, salmon: 15, catnip: 9, wand: 6, laser: 12, tunnel: 25, silica: 9, fountain: 19, bowtie: 6, tophat: 9, tree: 29, crown: 55, tuna: 39 };
const WISH = ['Хочу больше игрушек для кошки', 'Добавьте новую мини-игру', 'Можно котику шапку Деда Мороза?', 'Пусть кошка спит на клавиатуре чаще'];

/** A small seeded generator: the same pictures every time. */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function seedStats(db, { days = 45, groups = 18, pairs = 6, people = 140, now = Date.now(), seed = 7 } = {}) {
  const rnd = rng(seed);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const chance = (p) => rnd() < p;
  const start = now - days * DAY;
  const u = (id) => pseudonym(db, 'u', id), c = (id) => pseudonym(db, 'c', id);
  const ins = {
    chat: db.prepare('INSERT OR IGNORE INTO chats (chat_id, title, created_at, kind, bot_active) VALUES (?, ?, ?, ?, ?)'),
    member: db.prepare('INSERT OR IGNORE INTO members (chat_id, user_id, name, last_seen) VALUES (?, ?, ?, ?)'),
    pet: db.prepare(`INSERT INTO pets (chat_id, status, name, look, created_by, created_at, hatched_at, gone_at, updated_at, gender, stage, coins)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 120)`),
    clicker: db.prepare('INSERT OR REPLACE INTO clicker (pet_id, purrs, total, paw, stamina, motor, idle_at, floor, rewarded) VALUES (?, ?, ?, 0, 0, 0, ?, 0, ?)'),
    action: db.prepare('INSERT INTO actions (pet_id, chat_id, user_id, kind, detail, day, month, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
    event: db.prepare('INSERT INTO events (at, name, uid, cid, tag, ref, n) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    want: db.prepare(`INSERT INTO wants (chat_id, pet_id, kind, text, need, responders, status, created_at, expires_at, closed_at) VALUES (?, ?, ?, 'Мяу', ?, ?, ?, ?, ?, ?)`),
    purchase: db.prepare('INSERT INTO purchases (id, chat_id, user_id, item, stars, status, created_at, paid_at, pet_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'),
    vote: db.prepare('INSERT INTO fair_votes (month, user_id, day, a, b, winner, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'),
    feedback: db.prepare('INSERT INTO feedback (uid, cid, text, rating, source, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
    sub: db.prepare('INSERT OR IGNORE INTO subscribers (user_id, name, source, created_at) VALUES (?, ?, ?, ?)'),
    move: db.prepare('INSERT INTO pet_moves (pet_id, from_chat, from_title, to_chat, to_title, user_id, user_name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'),
  };
  const totals = { chats: 0, people: 0, actions: 0, events: 0 };
  const at = (d, hour = 8 + rnd() * 15) => Math.round(Math.min(now - 60e3, start + d * DAY + hour * HOUR));
  const act = (home, user, kind, detail, ts) => { ins.action.run(home.pet, home.id, user, kind, detail, dayKey(ts), monthKey(ts), ts); totals.actions++; };
  const ev = (ts, name, user, chat, tag = null, n = null, ref = null) => { ins.event.run(ts, name, user ? u(user) : null, chat ? c(chat) : null, tag, ref, n); totals.events++; };

  tx(db, () => {
    // homes: a few at the start, the rest joining over the days; pairs are virtual chats far below any group
    const homes = [];
    const base = Number(db.prepare('SELECT COUNT(*) n FROM chats').get().n);
    for (let i = 0; i < groups + pairs; i++) {
      const pair = i >= groups;
      const id = pair ? PAIR_BASE - 900 - base - i : -1009000 - base - i;
      const born = Math.floor(i < 4 ? rnd() * 3 : (i / (groups + pairs)) * days * 0.92 + rnd() * 3);
      const ts = at(Math.min(born, days - 1), 10);
      const removed = !pair && chance(0.12) && born < days - 6;
      ins.chat.run(id, pair ? 'Мурка 💞 Барсик' : TITLES[(base + i) % TITLES.length], ts, pair ? 'pair' : 'group', removed ? 0 : 1);
      if (!pair) ev(ts, 'bot_added', null, id, 'new');
      if (removed) ev(at(born + 3 + Math.floor(rnd() * (days - born - 4))), 'bot_removed', null, id);
      const gender = chance(0.3) ? 'm' : 'f';
      const waiting = i === groups - 1 || i === groups + pairs - 1; // a box nobody has opened all the way
      const hatched = waiting ? null : ts + (1 + rnd() * 20) * HOUR;
      const info = ins.pet.run(id, waiting ? 'egg' : 'alive', randomName(rnd, gender), JSON.stringify(randomLook(rnd)), null, ts, hatched, null, now, gender, waiting ? 0 : 2);
      homes.push({ id, pair, born, pet: Number(info.lastInsertRowid), hatched, removed, level: 1, purrs: 0, people: [] });
      totals.chats++;
    }
    // a cat that left for the neighbour long ago, in the first home
    ins.pet.run(homes[0].id, 'gone', randomName(rnd, 'f'), JSON.stringify(randomLook(rnd)), null, start - 20 * DAY, start - 19 * DAY, at(2), now, 'f', 2);

    // people: each comes on some day, lives in one or two homes, plays a while, some stop
    const folks = [];
    const firstId = 7000000 + base * 1000;
    for (let i = 0; i < people; i++) {
      const id = firstId + i;
      const joined = Math.floor(Math.pow(rnd(), 0.8) * days);
      const open = homes.filter((h) => h.born <= joined);
      const home = open.length ? pick(open) : homes[0];
      const mine = [home];
      if (chance(0.15)) mine.push(pick(homes));
      for (const h of mine) { ins.member.run(h.id, id, `Игрок ${i + 1}`, now); h.people.push(id); }
      folks.push({ id, joined, homes: mine, stay: chance(0.3) ? 2 + Math.floor(rnd() * 8) : days, zeal: 0.35 + rnd() * 0.6, tapper: chance(0.7) });
      if (chance(0.35)) ins.sub.run(id, `Игрок ${i + 1}`, 'sub', at(joined));
      totals.people++;
    }

    let wantId = 0, payId = 0;
    for (let d = 0; d < days; d++) {
      const weekend = [0, 6].includes(new Date(start + d * DAY).getUTCDay());
      for (const f of folks) {
        if (d < f.joined || d > f.joined + f.stay) continue;
        if (!chance(f.zeal * (weekend ? 1.1 : 0.9))) continue;
        const home = pick(f.homes);
        if (home.born > d || home.removed) continue;
        const ts = at(d);
        ev(ts, 'open', f.id, chance(0.5) ? home.id : null);
        const pet = home.hatched && home.hatched < ts;
        if (!pet) { if (chance(0.5)) act(home, f.id, 'warm', null, ts); continue; }
        for (const kind of ['pet', 'feed', 'play', 'litter']) {
          const times = Math.floor(rnd() * (kind === 'pet' ? 4 : 2.4));
          for (let k = 0; k < times; k++) act(home, f.id, kind, null, ts + k * 60e3);
        }
        if (chance(0.45)) act(home, f.id, 'want', 'food', ts + 5 * 60e3);
        const plays = Math.floor(rnd() * 4);
        for (let k = 0; k < plays; k++) {
          const game = pick(Object.keys(GAMES));
          act(home, f.id, 'game', `${game}:${Math.round(GAMES[game].par * (0.3 + rnd() * 0.9))}`, ts + (10 + k) * 60e3);
        }
        if (chance(0.12)) act(home, f.id, 'buy', pick(COIN_ITEMS), ts + 20 * 60e3);
        if (f.tapper) {
          const n = Math.round(80 + rnd() * 700 * f.zeal);
          ev(ts + 30 * 60e3, 'taps', f.id, home.id, null, n);
          home.purrs += n * home.level * (home.pair ? 2 : 1);
          if (chance(0.3)) ev(ts + 31 * 60e3, 'golden', f.id, home.id, null, 1 + Math.floor(rnd() * 3));
        }
        home.purrs += 60;
        // a level when the purrs reach the next step
        const next = CLICK_LEVELS[home.level]?.from;
        if (next != null && home.purrs * 9 >= next) {
          const was = home.level;
          home.level += chance(0.2) ? 2 : 1;
          act(home, f.id, 'level', home.level - was > 1 ? `${was + 1}-${home.level}` : String(home.level), ts + 40 * 60e3);
        }
        if (chance(0.03)) {
          const item = pick(STAR_ITEMS);
          ins.purchase.run(`seed${base}x${++payId}`, home.id, f.id, item, STAR_PRICE[item], 'paid', ts, ts + 60e3, home.pet);
        } else if (chance(0.02)) ins.purchase.run(`seed${base}x${++payId}`, home.id, f.id, pick(STAR_ITEMS), 9, 'pending', ts, null, home.pet);
        if (chance(0.25)) for (let k = 0; k < 1 + rnd() * 8; k++) ins.vote.run(monthKey(ts), f.id, dayKey(ts), homes[0].pet, homes[1].pet, homes[0].pet, ts + k * 1000);
      }
      // the cats' «мяу»: up to three a day in every home with a cat
      for (const home of homes) {
        if (!home.hatched || home.hatched > start + (d + 1) * DAY || home.removed) continue;
        for (let k = 0; k < 3; k++) {
          if (!chance(0.8)) continue;
          const ts = at(d, 9 + k * 5);
          if (ts >= now - HOUR) continue;
          const who = home.people.filter(() => chance(0.4)).slice(0, 2);
          const status = who.length ? 'done' : 'failed';
          ins.want.run(home.id, home.pet, 'food', 1, JSON.stringify(who.map((id) => ({ id, name: 'Игрок' }))), status, ts, ts + HOUR, ts + 40 * 60e3);
          ev(ts, 'meow_sent', null, home.id, 'food', null, ++wantId);
          if (who.length) ev(ts + 9 * 60e3, 'meow_first', who[0], home.id, 'food', 3 + rnd() * 30, wantId);
          else ev(ts + HOUR, 'meow_ignored', null, home.id, 'food', null, wantId);
        }
      }
      if (chance(0.5)) ins.feedback.run(u(folks[d % folks.length].id), null, null, 2 + (chance(0.6) ? 1 : 0), 'weekly', at(d));
      if (chance(0.15)) ins.feedback.run(u(folks[(d * 7) % folks.length].id), null, pick(WISH), null, 'app', at(d));
    }
    // one paid order that could not be given (to refund), and a move between two groups
    ins.purchase.run(`seed${base}x${++payId}`, homes[2].id, folks[2].id, 'tunnel', 25, 'review', at(days - 3), at(days - 3) + 60e3, homes[2].pet);
    ins.move.run(homes[3].pet, homes[3].id, 'Котоклуб', homes[4].id, 'Мурлыкин двор', folks[3].id, 'Игрок', at(days - 5));
    for (const h of homes) {
      ins.clicker.run(h.pet, h.purrs, Math.max(h.purrs, CLICK_LEVELS[h.level - 1]?.from ?? 0), now, h.level);
      db.prepare('UPDATE pets SET stage = ? WHERE id = ? AND status = ?').run(Math.min(4, 1 + Math.floor((now - (h.hatched || now)) / (5 * DAY))), h.pet, 'alive');
    }
    db.prepare(`INSERT INTO kv (k, v) VALUES ('stats_seeded', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`).run(String(now));
  });
  return { ...totals, week: weekKey(now) };
}
