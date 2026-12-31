// Tapping: the chat's cat has one purr counter and level, each person has their own energy.
// A rewarded mini-game gives as many purrs as points (at least CARE_PURRS), within REWARDED_GAMES_PER_DAY like its coins.
// Purrs live apart from needs: tapping changes no needs, prices or chat messages. Only a new level gives coins and things
// (levelRewards: 50 🪙 a level, a thing nobody can buy on 3, 6 … 27, a set on 10, 20, 30), shown in the chat's feed.
// A pair («на двоих») gets PAIR_PURRS times the purrs for a tap, the golden paw and care; the motor and people's own counts are as everywhere.
import { tx } from './db.js';
import { fail, HOUR_MS, PAIR_BASE, isPairId } from './util.js';
import { CARE_PURRS, CLICK_LEVELS, CLICK_UPGRADES, CLICK_REWARD_COINS, CLICK_REWARDS, PAIR_PURRS } from '../public/shared.js';

export const ENERGY = 300;
export const ENERGY_REFILL = 30 * 60e3; // empty → full
export const IDLE_CAP = 3 * HOUR_MS;
export const GOLDEN_PAUSE = 90e3;
export const GOLDEN_TAPS = 30; // a golden paw is worth this many taps
export const MAX_BATCH = 100;

/** The level by every purr ever, never below the level the cat had on the old scale (floor, set once on 29.12). */
export const clickLevel = (total, floor = 0) => Math.max(floor, CLICK_LEVELS.findLastIndex((l) => total >= l.from) + 1);

export const upgradeCost = (id, level) => Math.round(CLICK_UPGRADES[id].cost * CLICK_UPGRADES[id].growth ** level);

const power = (c) => clickLevel(c.total, c.floor) + c.paw;
/** How many times the purrs of a tap and of care count for this cat: PAIR_PURRS in a pair, 1 in a group. */
const pairX = (pet) => (isPairId(pet.chat_id) ? PAIR_PURRS : 1);
const energyMax = (c) => ENERGY + CLICK_UPGRADES.stamina.step * c.stamina;
const energyNow = (c, u, now) => Math.min(energyMax(c), u.energy + Math.max(0, now - u.energy_at) * energyMax(c) / ENERGY_REFILL);

function idle(c, now) {
  const perHour = c.motor * CLICK_UPGRADES.motor.step;
  return Math.floor(perHour * Math.min(IDLE_CAP, Math.max(0, now - c.idle_at)) / HOUR_MS);
}

export function installClicker(Game) {
  Object.assign(Game.prototype, {
    clickRow(petId, now) {
      return this.db.prepare('SELECT * FROM clicker WHERE pet_id = ?').get(petId)
        || { pet_id: petId, purrs: 0, total: 0, paw: 0, stamina: 0, motor: 0, idle_at: now, floor: 0, rewarded: 1 };
    },
    clickUser(petId, chatId, userId, c, now) {
      return this.db.prepare('SELECT * FROM clicker_users WHERE pet_id = ? AND chat_id = ? AND user_id = ?').get(petId, chatId, userId)
        || { pet_id: petId, chat_id: chatId, user_id: userId, energy: energyMax(c), energy_at: now, taps: 0, golden_at: 0 };
    },
    saveClick(c) {
      this.db.prepare('INSERT OR REPLACE INTO clicker (pet_id, purrs, total, paw, stamina, motor, idle_at, floor, rewarded) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(c.pet_id, c.purrs, c.total, c.paw, c.stamina, c.motor, c.idle_at, c.floor || 0, c.rewarded || 1);
    },
    /** Move what the cat purred on its own into the counter. */
    collectIdle(c, now) {
      const got = idle(c, now);
      if (got) { c.purrs += got; c.total += got; }
      if (got || !c.motor) c.idle_at = now;
      return got;
    },
    /** Care and games feed the same counter as taps: one level for everything the chat does.
     *  A pair's cat gets PAIR_PURRS times more; the person's own count stays CARE_PURRS an act. */
    // base: CARE_PURRS for an act of care; a rewarded mini-game gives its points (finishGame, the owner 31.12).
    // Returns the purrs the cat got and the level reward, if a level was reached.
    creditCare(pet, userId, now = Date.now(), base = CARE_PURRS) {
      const c = this.clickRow(pet.id, now);
      const purrs = base * pairX(pet);
      c.purrs += purrs;
      c.total += purrs;
      const got = this.levelRewards(pet, c);
      this.saveClick(c);
      if (got) this.rewarded(pet, userId, got);
      this.db.prepare(`INSERT INTO clicker_users (pet_id, chat_id, user_id, energy, energy_at, taps, golden_at, care) VALUES (?, ?, ?, 0, 0, 0, 0, ?)
        ON CONFLICT(pet_id, chat_id, user_id) DO UPDATE SET care = care + excluded.care`).run(pet.id, pet.chat_id, userId, base);
      return { purrs, level: got };
    },
    /** Everyone who taps this cat gets a little energy (over the cap is lost). */
    boostTapEnergy(pet, add, now = Date.now()) {
      const c = this.clickRow(pet.id, now);
      const rows = this.db.prepare('SELECT * FROM clicker_users WHERE pet_id = ?').all(pet.id);
      const set = this.db.prepare('UPDATE clicker_users SET energy = ?, energy_at = ? WHERE pet_id = ? AND chat_id = ? AND user_id = ?');
      for (const u of rows) set.run(Math.min(energyMax(c), energyNow(c, u, now) + add), now, u.pet_id, u.chat_id, u.user_id);
      return rows.length;
    },
    /** Coins and things for every level the cat reached since the last reward; mutates pet and c, the caller saves c.
     *  Returns { from, to, coins, items } or null. A thing the cat already has is not given twice. */
    levelRewards(pet, c) {
      const level = clickLevel(c.total, c.floor);
      const last = c.rewarded || 1;
      if (level <= last) return null;
      const got = { from: last + 1, to: level, coins: 0, items: [] };
      for (let lv = last + 1; lv <= level; lv++) {
        got.coins += CLICK_REWARD_COINS;
        for (const id of CLICK_REWARDS[lv] || []) if (!pet.items.includes(id)) { pet.items.push(id); got.items.push(id); }
      }
      pet.coins += got.coins;
      c.rewarded = level;
      return got;
    },
    /** Save the cat with its reward and show it in the chat's feed («🎁 уровень 8»). userId: who reached it (0: the catch-up). */
    rewarded(pet, userId, got) {
      this.savePet(pet);
      this.logAction(pet, userId ?? 0, 'level', got.from === got.to ? String(got.to) : `${got.from}-${got.to}`);
    },
    /** Levels a cat already has without their rewards: on 29.12 every cat gets them for its old level (the gift from the letter). */
    catchUpLevelRewards(now = Date.now()) {
      let cats = 0;
      for (const { chat_id: chatId, id } of this.db.prepare(`SELECT p.chat_id, p.id FROM pets p JOIN clicker c ON c.pet_id = p.id WHERE p.status = 'alive'`).all()) {
        tx(this.db, () => {
          const pet = this.getPet(chatId, now);
          if (pet?.id !== id) return;
          const c = this.clickRow(id, now);
          const got = this.levelRewards(pet, c);
          if (!got) return;
          this.saveClick(c);
          this.rewarded(pet, 0, got);
          cats++;
        });
      }
      return cats;
    },
    clickPet(chatId) {
      const pet = this.getPet(chatId);
      if (pet?.status !== 'alive') fail('Котёнка ещё не приютили');
      return pet;
    },

    /** A batch of taps. Taps beyond the person's energy are dropped, not refused. */
    tap(chatId, userId, { n = 0, golden = false } = {}, now = Date.now()) {
      if (!Number.isInteger(n) || n < 0 || n > MAX_BATCH) fail('Столько тапов не бывает');
      return tx(this.db, () => {
        const pet = this.clickPet(chatId);
        const c = this.clickRow(pet.id, now);
        const u = this.clickUser(pet.id, chatId, userId, c, now);
        const per = power(c) * pairX(pet); // the golden paw too; `taps` below stays a count of taps
        const energy = energyNow(c, u, now);
        const taps = Math.min(n, Math.floor(energy));
        let gold = 0;
        if (golden === true && now >= u.golden_at) {
          gold = GOLDEN_TAPS * per;
          u.golden_at = now + GOLDEN_PAUSE;
        }
        const slept = this.collectIdle(c, now);
        c.purrs += taps * per + gold;
        c.total += taps * per + gold;
        const got = this.levelRewards(pet, c);
        this.saveClick(c);
        if (got) this.rewarded(pet, userId, got);
        this.db.prepare(`INSERT INTO clicker_users (pet_id, chat_id, user_id, energy, energy_at, taps, golden_at) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(pet_id, chat_id, user_id) DO UPDATE SET energy = excluded.energy, energy_at = excluded.energy_at, taps = excluded.taps, golden_at = excluded.golden_at`)
          .run(pet.id, chatId, userId, energy - taps, now, u.taps + taps, u.golden_at);
        return { taps, gold, idle: slept, reward: got, clicker: this.clickerView(pet, chatId, userId, now) };
      });
    },

    /** `level` is the level the person saw: if someone else bought first, the price is no longer what they agreed to. */
    clickUpgrade(chatId, userId, id, level, now = Date.now()) {
      if (!Object.hasOwn(CLICK_UPGRADES, id)) fail('Такого улучшения нет');
      return tx(this.db, () => {
        const pet = this.clickPet(chatId);
        const c = this.clickRow(pet.id, now);
        if (c[id] !== level) fail(this.isPair(chatId) ? 'Половинка уже улучшила, цена новая' : 'Кто-то из чата уже улучшил, цена новая');
        if (level >= CLICK_UPGRADES[id].max) fail('Лучше уже некуда');
        this.collectIdle(c, now);
        const cost = upgradeCost(id, level);
        if (c.purrs < cost) fail('Не хватает мурр, потапайте ещё');
        c.purrs -= cost;
        c[id] += 1;
        const got = this.levelRewards(pet, c); // what the cat purred on its own may have reached a level
        this.saveClick(c);
        if (got) this.rewarded(pet, userId, got);
        return { clicker: this.clickerView(pet, chatId, userId, now) };
      });
    },

    clickerView(pet, chatId, userId, now = Date.now()) {
      const c = this.clickRow(pet.id, now);
      const u = this.clickUser(pet.id, chatId, userId, c, now);
      const level = clickLevel(c.total, c.floor);
      return {
        purrs: c.purrs, total: c.total, level, from: CLICK_LEVELS[level - 1].from, next: CLICK_LEVELS[level]?.from ?? null,
        // what one tap really gives (a pair's ×PAIR_PURRS included): the screen adds unsent taps by it
        power: power(c) * pairX(pet), pairX: pairX(pet), energy: energyNow(c, u, now), energyMax: energyMax(c), refill: ENERGY_REFILL,
        idle: idle(c, now), goldenIn: Math.max(0, u.golden_at - now),
        upgrades: Object.fromEntries(Object.entries(CLICK_UPGRADES).map(([id, up]) => [id, { level: c[id], cost: c[id] < up.max ? upgradeCost(id, c[id]) : null }])),
        // only this chat's taps: a moved cat must not show who knew it before
        top: this.db.prepare(`SELECT m.name, t.taps + t.care AS taps, t.user_id = ? AS me FROM clicker_users t JOIN members m ON m.chat_id = t.chat_id AND m.user_id = t.user_id
          WHERE t.pet_id = ? AND t.chat_id = ? AND t.taps + t.care > 0 ORDER BY t.taps + t.care DESC LIMIT 5`).all(userId, pet.id, chatId),
      };
    },
  });
}

/** Totals only, no chats or people: how many purrs cats have, to set the level scale. */
export function purrStats(db) {
  const all = db.prepare(`SELECT c.total, c.paw, c.stamina, c.motor FROM clicker c JOIN pets p ON p.id = c.pet_id
    WHERE p.status = 'alive' ORDER BY c.total`).all();
  const totals = all.map((r) => r.total);
  const quantile = (sorted, q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] : 0);
  const at = (q) => quantile(totals, q);
  const sum = totals.reduce((a, b) => a + b, 0);
  // «на двоих» apart (their purrs count ×PAIR_PURRS): do pairs keep up with groups on the same scale
  const pairs = db.prepare(`SELECT c.total FROM clicker c JOIN pets p ON p.id = c.pet_id
    WHERE p.status = 'alive' AND p.chat_id <= ? ORDER BY c.total`).all(PAIR_BASE).map((r) => r.total);
  return {
    cats: totals.length,
    avg: totals.length ? Math.round(sum / totals.length) : 0,
    p25: at(0.25), median: at(0.5), p75: at(0.75), p90: at(0.9), max: totals.at(-1) ?? 0,
    levels: CLICK_LEVELS.map((l, i) => totals.filter((t) => clickLevel(t) === i + 1).length), // by purrs alone, without the old floor
    taps_people: db.prepare('SELECT COUNT(*) n FROM clicker_users WHERE taps > 0').get().n,
    taps_avg: Math.round(db.prepare('SELECT AVG(taps) a FROM clicker_users WHERE taps > 0').get().a || 0),
    pairs: {
      cats: pairs.length, median: quantile(pairs, 0.5),
      taps_people: db.prepare('SELECT COUNT(*) n FROM clicker_users WHERE taps > 0 AND chat_id <= ?').get(PAIR_BASE).n,
    },
  };
}
