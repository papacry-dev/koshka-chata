// Распорядок дня кошки: она живёт своей жизнью, даже когда чат молчит — спит, умывается, ест,
// смотрит в окно, валяется, гуляет на улице у деревьев, носится. План на день строится из характера,
// возраста и привычек (одинаковый весь день: зерно = кошка + дата) и управляет сном и прогулками.
import { config, HOUR, dayKey } from './config.js';
import { g } from '../public/shared.js';
import { fail, clamp, pick } from './util.js';
import { pickSpot, emitOutdoorEvent, publicCat, refreshSpots } from './outdoors.js';

const MIN = 60e3;

function seeded(str) {
  let h = 2166136261;
  for (const ch of str) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Local midnight (game time zone) of the day containing ts, as a UTC timestamp. */
export function localDayStart(ts) {
  const d = new Date(ts + config.tzOffset * HOUR);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - config.tzOffset * HOUR;
}

/** «14:20» in game time. */
export function hhmm(ts) {
  const d = new Date(ts + config.tzOffset * HOUR);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/**
 * The day's plan: [{ kind, from, to }] covering 00:00–24:00 local time.
 * @param {{ id, traits, stage, zoomies?, hammock? }} cat
 */
export function planDay(cat, dayStart) {
  const r = seeded(`${cat.id}:${dayKey(dayStart + HOUR)}`);
  const rr = (a, b) => Math.round(a + r() * (b - a));
  const has = (t) => cat.traits?.includes(t);
  const kitten = cat.stage <= 1;
  const out = [];
  let m = 0;
  const push = (kind, dur) => { if (dur > 0) { out.push({ kind, a: m, b: m + dur }); m += dur; } };
  const padUntil = (minute, kind = 'chill') => { if (m < minute) push(kind, minute - m); };

  const bed = 23 * 60 - (has('sleepy') ? 30 : 0) + rr(-10, 20);
  push('sleep', 8 * 60 + rr(0, 50) + (has('sleepy') ? 30 : 0));
  push('groom', rr(15, 25));
  push('eat', rr(20, 30));
  push('window', rr(30, 60) * (cat.hammock ? 1.5 : 1) | 0);
  push('chill', rr(20, 50));
  push('nap', rr(70, 120) * (has('sleepy') ? 1.3 : 1) | 0);
  padUntil(12 * 60 + rr(0, 40));
  push('walk', kitten ? rr(25, 40) : rr(45, 90));
  push('groom', rr(10, 20));
  push('play', rr(30, 45) * (has('playful') ? 1.4 : 1) | 0);
  push('nap', rr(60, 100));
  padUntil(18 * 60 + rr(0, 30));
  push('eat', rr(20, 30));
  push(has('cuddly') ? 'cuddle' : 'chill', rr(30, 45));
  if (!kitten) push('walk', rr(30, 60));
  push('cuddle', rr(20, 40));
  if (cat.zoomies) { padUntil(22 * 60); push('zoom', rr(15, 20)); }
  padUntil(bed);
  // nothing runs past bedtime; the rest of the night is sleep
  const blocks = out.filter((x) => x.a < bed).map((x) => ({ ...x, b: Math.min(x.b, bed) }));
  blocks.push({ kind: 'sleep', a: bed, b: 24 * 60 });
  return blocks.map(({ kind, a, b }) => ({ kind, from: dayStart + a * MIN, to: dayStart + b * MIN }));
}

const WALK_TALES = [
  'погонял{|а} воробьёв под деревом',
  'посидел{|а} в тени и понюхал{|а} каждую травинку',
  'познакомил{ся|ась} с соседским котом. Шипели оба',
  'залез{|ла} на нижнюю ветку и гордо смотрел{|а} на всех сверху',
  'нашёл{|ла} тёплый камень и повалял{ся|ась} на солнце',
  'проводил{|а} взглядом каждую машину',
  'принюхал{ся|ась} к опавшим листьям и чихнул{|а}',
  'посмотрел{|а}, как дедушки играют в нарды',
  'поймал{|а} бабочку. Почти',
];

export function installRoutine(Game) {
  Object.assign(Game.prototype, {
    catPlanInput(pet, now) {
      return { id: pet.id, traits: pet.traits, stage: pet.stage, zoomies: this.hasHabit(pet, 'zoomies', now), hammock: this.has(pet, 'window') };
    },

    /** Today's plan + what she's doing right now (live state beats the plan). */
    routine(pet, now = Date.now()) {
      const blocks = planDay(this.catPlanInput(pet, now), localDayStart(now));
      const planned = blocks.find((b) => now >= b.from && now < b.to) || blocks[blocks.length - 1];
      let current = { kind: planned.kind, until: planned.to };
      if (now < pet.outside_until) current = { kind: 'walk', until: pet.outside_until, spot: this.currentWalk(pet)?.spot };
      else if (now < pet.sleep_until) current = { kind: planned.kind === 'sleep' ? 'sleep' : 'nap', until: pet.sleep_until };
      else if (planned.kind === 'sleep' || planned.kind === 'nap') current = { kind: 'chill', until: planned.to, woke: true };
      else if (planned.kind === 'walk') current = { kind: 'chill', until: planned.to, stayedHome: true };
      return { blocks, current };
    },

    currentWalk(pet) {
      const w = this.db.prepare('SELECT * FROM walks WHERE pet_id = ? AND ended_at IS NULL ORDER BY id DESC LIMIT 1').get(pet.id);
      return w && { ...w, spot: JSON.parse(w.spot) };
    },

    recentWalks(pet, n = 3) {
      return this.db.prepare('SELECT * FROM walks WHERE pet_id = ? AND ended_at IS NOT NULL ORDER BY id DESC LIMIT ?').all(pet.id, n)
        .map((w) => ({ spot: JSON.parse(w.spot), started_at: w.started_at, ended_at: w.ended_at, story: g(pet.gender, w.story || '') }));
    },

    /** Called every minute: the plan puts her to sleep and sends her out for walks. */
    routineTick(chat, pet, now) {
      if (pet.outside_until && now >= pet.outside_until) { this.finishWalk(pet, now); return true; }
      if (now < pet.outside_until) return true; // outside: nothing else happens at home
      const { blocks } = this.routine(pet, now);
      const i = blocks.findIndex((b) => now >= b.from && now < b.to);
      const blk = blocks[i];
      if (!blk) return false;
      const key = `${dayKey(now)}:${i}`;
      const c = pet.counters;
      if (c.blk === key) return false;
      if (blk.kind === 'sleep' || blk.kind === 'nap') {
        c.blk = key;
        if (now >= pet.sleep_until) pet.sleep_until = blk.to;
        this.savePet(pet);
        return true;
      }
      if (blk.kind === 'walk') {
        if (now < pet.sleep_until || this.openWant(chat.chat_id) || blk.to - now < 10 * MIN) return false; // wait until she's up and nobody is meowing
        c.blk = key;
        this.startWalk(pet, now, blk.to);
        return true;
      }
      return false;
    },

    startWalk(pet, now, until) {
      const spot = pickSpot(this.rnd);
      pet.outside_until = until;
      this.savePet(pet);
      const info = this.db.prepare('INSERT INTO walks (pet_id, chat_id, spot, started_at, ends_at) VALUES (?, ?, ?, ?, ?)')
        .run(pet.id, pet.chat_id, JSON.stringify(spot), now, until);
      emitOutdoorEvent('cat.walk.started', { walk: Number(info.lastInsertRowid), cat: publicCat(pet), spot, until });
      return spot;
    },

    finishWalk(pet, now) {
      const w = this.currentWalk(pet);
      pet.outside_until = 0;
      pet.mood = clamp(pet.mood + 8);
      pet.energy = clamp(pet.energy - 8);
      pet.hunger = clamp(pet.hunger - 6);
      pet.coins += 3;
      this.savePet(pet);
      if (!w) return;
      const story = `${pick(WALK_TALES, this.rnd)} — ${w.spot.name}`;
      this.db.prepare('UPDATE walks SET ended_at = ?, story = ? WHERE id = ?').run(now, story, w.id);
      emitOutdoorEvent('cat.walk.finished', { walk: w.id, cat: publicCat(pet), spot: w.spot, story: g(pet.gender, story) });
    },

    /** At home actions need the cat at home. The litter tray can be cleaned any time. */
    assertHome(pet, kind, now = Date.now()) {
      if (now < pet.outside_until && kind !== 'litter') fail(g(pet.gender, `${pet.name} гуляет на улице 🌳 Вернётся в ${hhmm(pet.outside_until)}`));
    },

    /** Cats outside right now — for «Тут Дарахт». */
    catsOutside(now = Date.now()) {
      refreshSpots(now);
      return this.db.prepare(`SELECT chat_id FROM pets WHERE status = 'alive' AND outside_until > ?`).all(now)
        .map((r) => {
          const pet = this.loadPet(r.chat_id);
          const w = this.currentWalk(pet);
          return { ...publicCat(pet), spot: w?.spot, since: w?.started_at, until: pet.outside_until };
        });
    },
  });
}

