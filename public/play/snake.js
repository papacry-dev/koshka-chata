// «Кошачий паровозик», a mini-game of «Игры» (GAMES.snake; first in «🧪 Лаборатория», open to all since 2.01): the classic snake, of a cat and her kittens. The player's
// cat walks a room cell by cell; a kitten she steps on joins the train right behind her and follows her steps. A room has no
// walls: over an edge she comes in at the other one (left and right, top and bottom), the train after her. A bump into a thing,
// the dog, the pigeon or her own train scatters the kittens over the floor. Three of one fur in a row behind her run home to
// the basket. Enough kittens gathered (at home and in the train), the door in the bottom edge opens: the train walks out, a
// kitten is points, and on to the next room (shut, the door's cell is an edge like any other). Four rooms, each with one thing
// more: the kitchen (the classic), the living room (two boxes: into one, out of the other), the garden (a dog walks its row),
// the roof (a pigeon walks its column, over the edges too). Two minutes, at a pace a thumb on a phone keeps up with.
// The rules are pure functions of a state (node plays them: test/snake.test.js); play(g) draws them on the shell's canvas.

import { catHeadSVG } from '../pet.js';
import { sceneOf, irisAt, logoLayout, paradeAt, bakeBackdrop, lightFloor, bakePortal, drawChevrons, makeDrift, drawDrift, heart, drawIris, bakeLogo, bakeIntro, FONT } from './snake-scene.js';

export const def = {
  name: 'Кошачий паровозик',
  emoji: '🚂',
  desc: 'Змейка из котят без стен: за край — и с другой стороны. Веди котят к двери, не врезаясь в вещи и в свой хвост. Трое одного окраса подряд бегут домой. 4 комнаты.',
  rules: [['🐱\uFE0F', '+10'], ['трое одного окраса', '+30'], ['🐟', '+25']],
  how: 'Свайпай в любую сторону или тапай, куда свернуть. За край можно: выйдешь с другой стороны',
  par: 800,
};
/** Its sounds, public/sfx/ (the shell's own load anyway: count, go, tick, whistle, fanfare, sparkle, chord, wow). */
export const sfx = ['mew', 'harp', 'chime', 'toot', 'blub', 'splash', 'bom', 'hiss', 'woof', 'rustle', 'whoosh', 'ding', 'powerup', 'flip', 'swoosh', 'flap'];

// ---------------------------------------------------------------- the rules
export const COLS = 11, ROWS = 15, DOOR_C = 5, DURATION = 120;
/** A kitten; three of a fur (and `chain` more for each clean triple before it in a row, CHAIN_MAX at most); the fish; a kitten
 *  out of the door; a room (× its number: the rooms are what the game is about); a second left when the roof is done. */
export const PTS = { kitten: 10, triple: 30, chain: 15, fish: 25, out: 10, room: 100, time: 10 };
export const CHAIN_MAX = 5;
/** Three of a fur, the k-th clean triple in a row: 30, 45, 60, 75, 90. */
export const triplePoints = (k) => PTS.triple + PTS.chain * (Math.min(Math.max(1, k), CHAIN_MAX) - 1);
/** Seconds: stunned after a bump; the fish on the floor; steps a second out of the door; the pause between rooms. */
export const DIZZY = 0.8, FISH_LIFE = 5, EXIT_SPEED = 12, ROOM_PAUSE = 1.5;
/** Each kitten in the train makes the walk a little faster (cells a second, 12 kittens at most). */
export const SPEED_UP = 0.05;
export const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
export const OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
/** A swipe of the finger by (dx, dy) px: the way it means, or null while shorter than `min` (the longer axis wins). */
export function swipeDir(dx, dy, min) {
  if (Math.max(Math.abs(dx), Math.abs(dy)) < min) return null;
  return Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
}
/** A tap (dx, dy) px from her head: standing, toward it; walking `cur`, the side of her it is on (left or right of her way up
 *  or down; above or below it going sideways), null closer than `near` to her line (a tap on her way is not a turn). */
export function tapDir(dx, dy, cur, waiting, near) {
  if (waiting) return swipeDir(dx, dy, 0);
  if (cur === 'up' || cur === 'down') return Math.abs(dx) < near ? null : dx > 0 ? 'right' : 'left';
  return Math.abs(dy) < near ? null : dy > 0 ? 'down' : 'up';
}
const TRAIL_EXTRA = 6; // cells of her path kept behind the train: the pictures slide along them

// Furs are M3_FURS' (public/games.js): 0 ginger, 1 grey, 2 black, 3 white, 4 siamese. A thing is [kind, col, row, w, h].
export const ROOMS = [
  { id: 'kitchen', name: 'Кухня', emoji: '🍳', furs: [0, 1, 3], goal: 7, speed: 3.6, kittens: 3, start: [5, 12],
    things: [['table', 4, 5, 3, 2], ['stove', 8, 0, 2, 1], ['bucket', 1, 10]],
    note: 'Трое одного окраса подряд бегут домой' },
  { id: 'living', name: 'Гостиная', emoji: '🛋️', furs: [0, 1, 2, 3], goal: 11, speed: 4, kittens: 3, start: [5, 12],
    things: [['sofa', 4, 2, 4, 1], ['plant', 1, 6], ['coffee', 5, 7, 2, 1], ['chair', 9, 8], ['tv', 2, 11, 2, 1]],
    boxes: [[2, 2], [8, 12]], note: '📦 В одну коробку — из другой' },
  { id: 'garden', name: 'Сад', emoji: '🌳', furs: [0, 1, 2, 4], goal: 14, speed: 4.4, kittens: 4, start: [5, 12],
    things: [['bush', 2, 2], ['bush', 8, 2], ['flowers', 4, 4, 3, 1], ['flowers', 4, 10, 3, 1], ['bush', 2, 12], ['bush', 8, 12]],
    dog: { r: 7, speed: 2.2 }, note: '🐶 Пёс гуляет — не наткнись' },
  { id: 'roof', name: 'Крыша', emoji: '🏠', furs: [0, 1, 2, 3, 4], goal: 18, speed: 4.8, kittens: 4, start: [5, 12],
    things: [['chimney', 3, 2, 1, 2], ['chimney', 7, 2, 1, 2], ['antenna', 5, 6], ['chimney', 1, 9], ['chimney', 9, 9]],
    bird: { c: 8, speed: 2.6 }, note: '🕊️ Голубь гуляет по крыше — не спугни' },
];

const key = (c, r) => (r + 8) * 64 + (c + 8);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** mulberry32 on the game's own state: the same seed, the same game. */
export function random(s) {
  s.rs = (s.rs + 0x6d2b79f5) >>> 0;
  let t = s.rs;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (s, list) => list[Math.floor(random(s) * list.length)];

/** A new game in the kitchen (o.room: in another room, for the tests): the cat waits for the first swipe. */
export function newGame(seed = Math.floor(Math.random() * 2 ** 32), o = {}) {
  const s = { rs: seed >>> 0, ids: 0, score: 0, time: 0, phase: 'play', streak: 0, chain: 0, basket: 0, win: false,
    stats: { kittens: 0, triples: 0, bumps: 0, fish: 0, out: 0, rooms: 0, boxes: 0, edges: 0, times: [] } };
  enterRoom(s, clamp(Math.floor(o.room || 0), 0, ROOMS.length - 1));
  return s;
}

function enterRoom(s, ix) {
  const R = ROOMS[ix];
  Object.assign(s, {
    roomIx: ix, room: R, phase: 'play', head: { c: R.start[0], r: R.start[1] }, dir: 'up', queue: [], wish: null, train: [],
    kittens: [], fish: null, fishIn: 6 + random(s) * 3, home: 0, doorOpen: false, waiting: true, dizzy: 0, stepAcc: 0, out: 0,
    dog: R.dog ? { c: 0, r: R.dog.r, d: 1, t: 0, from: 0 } : null,
    bird: R.bird ? { c: R.bird.c, r: 0, d: 1, t: 0, from: 0 } : null,
  });
  s.trail = [{ ...s.head }];
  s.blocked = new Set();
  for (const [, c, r, w = 1, h = 1] of R.things) for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) s.blocked.add(key(x, y));
  s.boxes = (R.boxes || []).map(([c, r]) => ({ c, r }));
  fill(s);
}

export const boxAt = (s, c, r) => s.boxes.findIndex((b) => b.c === c && b.r === r);
/** The cells the cat and her train stand on: the head first. */
export const body = (s) => s.trail.slice(0, s.train.length + 1);
export const speed = (s) => s.room.speed + SPEED_UP * Math.min(s.train.length, 12);
export const timeLeft = (s) => Math.max(0, DURATION - s.time);
/** Kittens gathered in this room: at home and in the train. */
export const gathered = (s) => s.home + s.train.length;
/** Steps between two cells (the shorter way: over an edge maybe). */
export function dist(s, a, b) {
  const dc = Math.abs(a.c - b.c), dr = Math.abs(a.r - b.r);
  return Math.min(dc, COLS - dc) + Math.min(dr, ROWS - dr);
}
/** The walkers: the garden's dog along its row, the roof's pigeon along its column. */
const walkerAt = (s, c, r) => (s.dog && s.dog.c === c && s.dog.r === r ? 'dog' : s.bird && s.bird.c === c && s.bird.r === r ? 'bird' : null);

/**
 * Where a step from `from` (the head) toward d leads: { c, r, kind, via, edge }. kind: 'go' (a free cell, a kitten or the fish
 * maybe on it), 'door' (open), 'thing', 'dog', 'bird' or 'self'. There are no walls: over an edge she comes in at the other one
 * (edge: true); the shut door's cell is an edge like any other. Into a box she comes out of the other one: via is the box she
 * went into, { c, r } the one she is in. The tail's cell is free: it steps on as she does (a kitten is never on it).
 */
export function lookAhead(s, d, from = s.head) {
  const [dx, dy] = DIRS[d];
  let c = from.c + dx, r = from.r + dy;
  if (c === DOOR_C && r === ROWS && s.doorOpen) return { c, r, kind: 'door', via: null, edge: false };
  const edge = c < 0 || c >= COLS || r < 0 || r >= ROWS;
  c = (c + COLS) % COLS; r = (r + ROWS) % ROWS;
  if (s.blocked.has(key(c, r))) return { c, r, kind: 'thing', via: null, edge };
  let via = null;
  const b = boxAt(s, c, r);
  if (b >= 0) { via = { c, r }; ({ c, r } = s.boxes[1 - b]); }
  const w = walkerAt(s, c, r);
  if (w) return { c, r, kind: w, via, edge };
  for (let i = 1; i < s.train.length; i++) if (s.trail[i].c === c && s.trail[i].r === r) return { c, r, kind: 'self', via, edge };
  return { c, r, kind: 'go', via, edge };
}

/**
 * A swipe: turn toward d. Walking, up to two turns wait in a queue (a quick «up, left» between two steps is kept), the same way
 * or straight back (with kittens behind her) is not a turn. Standing (the room's start, after a bump) any free way starts her;
 * still stunned, the last swipe waits. Returns whether it is taken.
 */
export function turn(s, d) {
  if (!DIRS[d] || s.phase !== 'play') return false;
  if (s.waiting) {
    if (s.dizzy > 0) { s.wish = d; return true; }
    const t = lookAhead(s, d);
    if (t.kind !== 'go' && t.kind !== 'door') return false;
    s.dir = d; s.queue = []; s.waiting = false; s.stepAcc = 1; // the first step at once
    return true;
  }
  const last = s.queue.length ? s.queue[s.queue.length - 1] : s.dir;
  if (d === last || (d === OPP[last] && s.train.length) || s.queue.length >= 2) return false;
  s.queue.push(d);
  return true;
}

/** Time goes by: the clock (not between rooms), the dog, the fish, and as many steps as the pace gives. Returns what happened. */
export function advance(s, dt) {
  const ev = [];
  if (s.phase === 'done') return ev;
  if (s.phase === 'room') {
    s.pause -= dt;
    if (s.pause <= 0) { enterRoom(s, s.roomIx + 1); ev.push({ type: 'room', room: s.roomIx }); }
    return ev;
  }
  if (s.phase === 'exit') {
    s.stepAcc += dt * EXIT_SPEED;
    while (s.stepAcc >= 1 && s.phase === 'exit') { s.stepAcc -= 1; ev.push(...step(s)); }
    return ev;
  }
  s.time = Math.min(DURATION, s.time + dt);
  if (s.time >= DURATION) { s.phase = 'done'; ev.push({ type: 'timeUp' }); return ev; }
  if (s.dizzy > 0) {
    s.dizzy = Math.max(0, s.dizzy - dt);
    if (s.dizzy === 0 && s.wish) { const w = s.wish; s.wish = null; turn(s, w); }
  }
  if (s.dog) walkTick(s, s.dog, 'c', s.room.dog.speed, dt, ev, 'dog');
  if (s.bird) walkTick(s, s.bird, 'r', s.room.bird.speed, dt, ev, 'bird');
  fishTick(s, dt, ev);
  if (!s.waiting) {
    s.stepAcc += dt * speed(s);
    while (s.stepAcc >= 1 && s.phase === 'play' && !s.waiting) { s.stepAcc -= 1; ev.push(...step(s)); }
  }
  return ev;
}

/** One step of the cat (out of the door: of the train behind her). Returns what happened. */
export function step(s) {
  const ev = [];
  if (s.phase === 'exit') { exitStep(s, ev); return ev; }
  if (s.phase !== 'play' || s.waiting || s.dizzy > 0) return ev;
  if (s.queue.length) s.dir = s.queue.shift();
  const t = lookAhead(s, s.dir);
  if (t.kind === 'door') {
    s.phase = 'exit'; s.queue = []; s.out = 0; s.stepAcc = 0;
    s.trail.unshift({ c: t.c, r: t.r }); s.head = s.trail[0];
    ev.push({ type: 'step', ate: false }, { type: 'exit', n: s.train.length });
    return ev;
  }
  if (t.kind !== 'go') { bump(s, ev, t); return ev; }
  s.trail.unshift({ c: t.c, r: t.r }); s.head = s.trail[0];
  const ki = s.kittens.findIndex((k) => k.c === t.c && k.r === t.r);
  ev.push({ type: 'step', ate: ki >= 0 });
  if (t.via) { s.stats.boxes++; ev.push({ type: 'box', from: t.via, to: { c: t.c, r: t.r } }); }
  if (t.edge) { s.stats.edges++; ev.push({ type: 'edge', first: s.stats.edges === 1 }); }
  if (ki >= 0) eat(s, ev, s.kittens.splice(ki, 1)[0]);
  if (s.fish && s.fish.c === t.c && s.fish.r === t.r) {
    s.score += PTS.fish; s.stats.fish++;
    ev.push({ type: 'fishEat', at: { c: t.c, r: t.r }, pts: PTS.fish });
    s.fish = null; s.fishIn = 7 + random(s) * 4;
  }
  s.trail.length = Math.min(s.trail.length, s.train.length + 1 + TRAIL_EXTRA);
  return ev;
}

/**
 * A kitten joins right behind her. «Clean» when it is of the fur of the kitten behind her (or none is): a clean streak climbs
 * the scale (g.combo), a kitten of another fur starts it over. Three of a fur in a row behind her run home: points × the chain
 * of clean triples. The room's kittens gathered, the door opens.
 */
function eat(s, ev, k) {
  const clean = !s.train.length || s.train[0] === k.fur;
  s.train.unshift(k.fur);
  s.streak = clean ? s.streak + 1 : 1;
  if (!clean) s.chain = 0;
  s.score += PTS.kitten; s.stats.kittens++;
  let run = 1;
  while (run < s.train.length && s.train[run] === k.fur) run++;
  ev.push({ type: 'eat', id: k.id, fur: k.fur, at: { c: k.c, r: k.r }, n: s.streak, run, pts: PTS.kitten });
  if (run >= 3) {
    const cells = s.trail.slice(1, 4).map((x) => ({ ...x }));
    s.train.splice(0, 3);
    s.home += 3; s.basket += 3; s.chain++; s.stats.triples++;
    const pts = triplePoints(s.chain);
    s.score += pts;
    ev.push({ type: 'triple', fur: k.fur, cells, chain: s.chain, n: s.streak, pts });
  }
  if (!s.doorOpen && gathered(s) >= s.room.goal) { s.doorOpen = true; ev.push({ type: 'door' }); }
  fill(s, ev);
}

/** A bump: she stays where she is, stunned; her kittens scatter over the floor (to be gathered again) and the streak is over. */
function bump(s, ev, t) {
  s.stats.bumps++;
  const lost = [], taken = new Set();
  s.train.forEach((fur, i) => {
    const from = s.trail[i + 1];
    const cell = scatterCell(s, from, taken);
    if (!cell) return;
    taken.add(key(cell.c, cell.r));
    lost.push({ id: ++s.ids, c: cell.c, r: cell.r, fur, from: { ...from } });
  });
  s.train = []; s.trail = [{ ...s.head }];
  s.kittens.push(...lost);
  s.streak = 0; s.chain = 0; s.queue = []; s.wish = null;
  s.dizzy = DIZZY; s.waiting = true; s.stepAcc = 0;
  ev.push({ type: 'bump', kind: t.kind, at: { c: t.c, r: t.r }, lost });
}

/** Out of the door one by one, each kitten home to the basket; then the room is done, and after the last one the game. */
function exitStep(s, ev) {
  s.trail.unshift({ c: DOOR_C, r: s.head.r + 1 }); s.head = s.trail[0];
  ev.push({ type: 'step', ate: false });
  while (s.out < s.train.length && s.trail[s.out + 1].r >= ROWS) {
    s.out++; s.score += PTS.out; s.stats.out++; s.basket++;
    ev.push({ type: 'out', i: s.out, fur: s.train[s.out - 1], pts: PTS.out });
  }
  if (s.out < s.train.length) return;
  s.home += s.train.length;
  const pts = PTS.room * (s.roomIx + 1);
  s.score += pts; s.stats.rooms++; s.stats.times.push(Math.round(s.time * 10) / 10);
  ev.push({ type: 'roomDone', room: s.roomIx, pts, kittens: s.home });
  if (s.roomIx + 1 < ROOMS.length) { s.phase = 'room'; s.pause = ROOM_PAUSE; return; }
  const bonus = Math.ceil(timeLeft(s)) * PTS.time;
  s.score += bonus; s.phase = 'done'; s.win = true;
  ev.push({ type: 'win', pts: bonus });
}

/** A walker's beat: on along its line (`along`: 'c' a row, 'r' a column), over the edge as she goes; something in the way, back. */
function walkTick(s, w, along, pace, dt, ev, type) {
  const every = 1 / pace, n = along === 'c' ? COLS : ROWS;
  w.t += dt;
  while (w.t >= every) {
    w.t -= every;
    w.from = w[along];
    for (const d of [w.d, -w.d]) {
      const v = (w[along] + d + n) % n, c = along === 'c' ? v : w.c, r = along === 'r' ? v : w.r;
      if (!walkFree(s, c, r)) continue;
      w.d = d; w[along] = v;
      break;
    }
    ev.push({ type });
  }
}
const walkFree = (s, c, r) => !s.blocked.has(key(c, r)) && !body(s).some((x) => x.c === c && x.r === r)
  && !s.kittens.some((x) => x.c === c && x.r === r) && !(s.fish && s.fish.c === c && s.fish.r === r);

function fishTick(s, dt, ev) {
  if (s.fish) {
    s.fish.t -= dt;
    if (s.fish.t <= 0) { ev.push({ type: 'fishGone', at: { c: s.fish.c, r: s.fish.r } }); s.fish = null; s.fishIn = 7 + random(s) * 4; }
    return;
  }
  s.fishIn -= dt;
  if (s.fishIn > 0) return;
  const cell = spawnCell(s, 4);
  if (!cell) { s.fishIn = 1; return; }
  s.fish = { ...cell, t: FISH_LIFE };
  ev.push({ type: 'fish', at: cell });
}

/** Free sides of a cell: not a thing (an edge leads on, over it: a spot with one way in is no place for a kitten). */
export function openSides(s, c, r) {
  let n = 0;
  for (const [dx, dy] of Object.values(DIRS)) if (!s.blocked.has(key((c + dx + COLS) % COLS, (r + dy + ROWS) % ROWS))) n++;
  return n;
}
/** A cell a kitten or the fish may appear on: on the floor, free, off the dog's row and the pigeon's column, not the door's doorstep. */
function freeCell(s, c, r, taken) {
  if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return false;
  const k = key(c, r);
  if (s.blocked.has(k) || taken?.has(k) || boxAt(s, c, r) >= 0) return false;
  if (s.room.dog && r === s.room.dog.r) return false;
  if (s.room.bird && c === s.room.bird.c) return false;
  if (c === DOOR_C && r === ROWS - 1) return false;
  if (body(s).some((x) => x.c === c && x.r === r) || s.kittens.some((x) => x.c === c && x.r === r)) return false;
  if (s.fish && s.fish.c === c && s.fish.r === r) return false;
  return openSides(s, c, r) >= 2;
}
function cells(s, ok) {
  const out = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) if (ok(c, r)) out.push({ c, r });
  return out;
}
/** A free cell at least `far` steps from her head (nearer ones when the floor is that full). */
function spawnCell(s, far) {
  for (let f = far; f >= 1; f--) {
    const list = cells(s, (c, r) => freeCell(s, c, r) && dist(s, { c, r }, s.head) >= f);
    if (list.length) return pick(s, list);
  }
  return null;
}
/** Where a kitten of a scattered train runs: a free cell a few steps from where it was, not right next to her. */
function scatterCell(s, from, taken) {
  const ok = (near) => cells(s, (c, r) => freeCell(s, c, r, taken) && dist(s, { c, r }, s.head) >= 2 && dist(s, { c, r }, from) <= near);
  for (const near of [4, 7, 30]) { const list = ok(near); if (list.length) return pick(s, list); }
  return null;
}
/** The fur of a new kitten: one of the fur behind her is always on the floor (a run can always grow), else any of the room's. */
function pickFur(s) {
  const front = s.train[0];
  if (front !== undefined && !s.kittens.some((k) => k.fur === front)) return front;
  const seen = new Set(s.kittens.map((k) => k.fur)), fresh = s.room.furs.filter((f) => !seen.has(f));
  return pick(s, fresh.length && random(s) < 0.5 ? fresh : s.room.furs);
}
/** Kittens on the floor: as many as the room has (a scattered train leaves more for a while), one of the fur behind her among them. */
function fill(s, ev) {
  const add = (fur) => {
    const cell = spawnCell(s, 3);
    if (!cell) return false;
    const k = { id: ++s.ids, c: cell.c, r: cell.r, fur };
    s.kittens.push(k);
    ev?.push({ type: 'spawn', id: k.id });
    return true;
  };
  while (s.kittens.length < s.room.kittens) if (!add(pickFur(s))) return;
  const front = s.train[0];
  if (s.room.kittens && front !== undefined && !s.kittens.some((k) => k.fur === front)) add(front);
}

// ---------------------------------------------------------------- the picture
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif';
const rnd = (a, b) => a + Math.random() * (b - a);
const haptic = (t = 'light') => { try { globalThis.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t); } catch {} };
/** Each room's floor and things (drawn once a room and a cell size). */
const LOOK = {
  kitchen: { tiles: ['#fffaf3', '#f5e7d4'] },
  living: { planks: ['#f4ddc0', '#eed2b0', '#e2c29c'] },
  garden: { grass: ['#e4f3cf', '#d8ecc0'] },
  roof: { roof: ['#f4cdb4', '#ebb898', '#dca07e'] },
};
const THINGS = {
  table: { e: '🍽️', fill: '#d6a26d', top: '#e7bd8c' },
  stove: { fill: '#d5dbe2', top: '#eef1f4', burners: true },
  bucket: { e: '🪣' },
  sofa: { fill: '#86b2dc', top: '#a9cbec', sofa: true },
  plant: { e: '🪴' },
  coffee: { e: '☕', fill: '#c48b59', top: '#d9a778' },
  chair: { e: '🪑' },
  tv: { e: '📺', fill: '#55596e', top: '#6c7188' },
  bush: { e: '🌳' },
  flowers: { e: '🌷', fill: '#b98557', top: '#a0703f', each: ['🌷', '🌼', '🌷'] },
  chimney: { fill: '#b9543b', top: '#8b3927', bricks: true },
  antenna: { e: '📡' },
};
const EXIT_NOTE = { kitchen: '🚪 Дверь открыта — веди котят!', living: '🚪 Дверь открыта — веди котят!', garden: '🚪 Калитка открыта — веди котят!', roof: '🪜 Люк открыт — веди котят домой!' };

export function play(g) {
  const { drawFace, roundRect, drawFloaters, sparkle, shade, pawPrint, bakeM3, M3_FURS } = g.kit;
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  let s = newGame();
  let running = false, finished = false, last = 0, shown = 0, finishAt = 0;
  // pictures: vis[j] is where along her path the head (0) and the j-th kitten are drawn; it runs to j (the rules' place)
  let vis = [0], floaters = [], parts = [], flyers = [], notes = [], banner = null, shake = null, bumpFx = null;
  let paws = [], kitFx = new Map(), boxFx = 0, doorFx = 0, fishFx = 0, happyUntil = 0, basketShown = 0, basketFurs = [], hinted = false, bumped = false;
  // the scene (public/play/snake-scene.js): the backdrop baked for a room and a size, what drifts in it, hearts and rings, the
  // flash of three going home, the iris between rooms (openAt: when it last opened), the intro before the start
  let back = null, backUrl = null, drift = [], pops = [], flash = -1e9, openAt = -1e9, intro = null;
  const log = []; // DEV: the sounds played, for the browser check

  // ---- sounds: the game's own through the shell (g.sound, g.combo), each noted for the check
  const snd = (id, o = {}) => { log.push({ t: Math.round(s.time * 100) / 100, id }); g.sound(id, o); };
  const cmb = (n, id, o = {}) => { log.push({ t: Math.round(s.time * 100) / 100, id, n }); g.combo(n, id, o); };

  // ---- the five kittens (the furs of «Котики в ряд»), normal and happy, decoded once; tiles baked for the cell size
  let decoded = false, tiles = null;
  const heads = M3_FURS.map((f) => [false, true].map((happy) => {
    const im = new Image();
    im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(catHeadSVG({ look: f.look }, { size: 240, happy }))}`;
    return im;
  }));
  Promise.all(heads.flat().map((im) => (im.decode ? im.decode() : Promise.resolve()).catch(() => {}))).then(() => {
    decoded = true; tiles = null;
    if (intro) intro.tiles = null; // the intro's loop draws them anew
  });

  function layout() {
    const { W, H } = g;
    const top = 70, band = clamp(Math.round(H * 0.15), 64, 124);
    const availH = H - top - band - 10, availW = W - 28; // room at the sides for the rim: the floor goes on over the edge
    const S = Math.max(16, Math.floor(Math.min(availW / COLS, availH / ROWS)));
    const bw = S * COLS, bh = S * ROWS;
    return { S, bw, bh, band, x0: Math.round((W - bw) / 2), y0: Math.round(top + Math.max(0, (availH - bh) * 0.4)), wall: Math.max(6, Math.round(S * 0.24)) };
  }
  const px = (L, c, r) => ({ x: L.x0 + (c + 0.5) * L.S, y: L.y0 + (r + 0.5) * L.S });

  /** Where the path point v is drawn (v = j: the j-th cell of her path; between two cells a part of the way). Over an edge a
   *  second copy comes in on the other side (x2 over a side, y2 over the top or the bottom); through a box she goes into one,
   *  smaller, and grows out of the other (k). */
  function segPos(L, v) {
    const tr = s.trail, i = clamp(Math.floor(v), 0, tr.length - 1), t = clamp(v - i, 0, 1);
    const a = tr[i], b = tr[Math.min(i + 1, tr.length - 1)], A = px(L, a.c, a.r);
    if (t <= 0 || a === b) return { ...A, k: 1 };
    const dc = b.c - a.c, dr = b.r - a.r;
    if (Math.abs(dc) + Math.abs(dr) === 1) { const B = px(L, b.c, b.r); return { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t, k: 1 }; }
    if (dr === 0 && Math.abs(dc) === COLS - 1) { const m = Math.sign(dc), B = px(L, b.c, b.r); return { x: A.x - m * L.S * t, y: A.y, k: 1, x2: B.x + m * L.S * (1 - t) }; }
    if (dc === 0 && Math.abs(dr) === ROWS - 1) { const m = Math.sign(dr), B = px(L, b.c, b.r); return { x: A.x, y: A.y - m * L.S * t, k: 1, y2: B.y + m * L.S * (1 - t) }; }
    const into = s.boxes.find((x) => x.c !== a.c || x.r !== a.r);
    if (!into) return { ...A, k: 1 };
    if (t <= 0.5) return { ...A, k: 0.35 + 0.65 * (1 - 2 * t) };
    const X = px(L, into.c, into.r), B = px(L, b.c, b.r), q = (t - 0.5) * 2;
    return { x: X.x + (B.x - X.x) * q, y: X.y + (B.y - X.y) * q, k: 0.35 + 0.65 * q };
  }

  // ---- the room: its floor and things baked into a canvas once a room and a size; round it the open rim, where the other side
  // of the room peeks in (over an edge she comes in there), fading out, and soft arrows: no wall, one can pass
  let floor = null;
  const rimOf = (L) => Math.max(10, Math.round(L.S * 0.42));
  function bakeFloor(L) {
    const R = s.room, look = LOOK[R.id], S = L.S, pad = rimOf(L);
    const b = document.createElement('canvas'); // the board itself
    b.width = Math.round(L.bw * dpr); b.height = Math.round(L.bh * dpr);
    const x = b.getContext('2d');
    x.scale(dpr, dpr);
    x.save();
    x.beginPath(); x.rect(0, 0, L.bw, L.bh); x.clip();
    if (look.tiles) {
      for (let r = 0; r < ROWS; r++) for (let q = 0; q < COLS; q++) {
        x.fillStyle = look.tiles[(r + q) % 2]; x.fillRect(q * S, r * S, S, S);
        x.fillStyle = 'rgba(255,255,255,.32)'; roundRect(x, q * S + S * 0.12, r * S + S * 0.1, S * 0.34, S * 0.1, S * 0.05); x.fill(); // a glint
      }
      x.fillStyle = 'rgba(170,125,85,.16)';
      for (let r = 1; r < ROWS; r++) x.fillRect(0, r * S - 0.5, L.bw, 1);
      for (let q = 1; q < COLS; q++) x.fillRect(q * S - 0.5, 0, 1, L.bh);
    }
    if (look.planks) {
      for (let r = 0; r < ROWS * 2; r++) { x.fillStyle = look.planks[r % 3]; x.fillRect(0, (r * S) / 2, L.bw, S / 2); }
      x.fillStyle = 'rgba(150,100,55,.18)';
      for (let r = 0; r < ROWS * 2; r++) { x.fillRect(0, (r * S) / 2, L.bw, 1); for (let q = (r % 2) * 1.5; q < COLS; q += 3) x.fillRect(q * S, (r * S) / 2, 1, S / 2); }
    }
    if (look.grass) {
      for (let r = 0; r < ROWS; r++) { x.fillStyle = look.grass[r % 2]; x.fillRect(0, r * S, L.bw, S); }
      x.fillStyle = 'rgba(90,150,60,.22)';
      for (let i = 0; i < 70; i++) { const gx = ((i * 97) % 101) / 101 * L.bw, gy = ((i * 53) % 89) / 89 * L.bh; x.fillRect(gx, gy, 1.5, 4); x.fillRect(gx + 3, gy + 1, 1.5, 3); }
      if (R.dog) { x.fillStyle = 'rgba(190,150,100,.35)'; x.fillRect(0, R.dog.r * S + S * 0.18, L.bw, S * 0.64); } // the dog's path
    }
    if (look.roof) { // rows of tiles, each row's rounded edges over the next one
      const h = S / 2, tw = S / 2;
      x.fillStyle = look.roof[1]; x.fillRect(0, 0, L.bw, L.bh);
      for (let r = ROWS * 2 - 1; r >= 0; r--) {
        for (let q = -1; q <= COLS * 2; q++) {
          const tx = q * tw + ((r % 2) * tw) / 2, ty = r * h;
          x.fillStyle = look.roof[(q + r) % 3 === 0 ? 2 : 0];
          x.beginPath(); x.moveTo(tx, ty); x.lineTo(tx + tw, ty); x.lineTo(tx + tw, ty + h * 0.6); x.arc(tx + tw / 2, ty + h * 0.6, tw / 2, 0, Math.PI); x.closePath(); x.fill();
          x.strokeStyle = 'rgba(150,70,45,.35)'; x.lineWidth = 1; x.stroke();
        }
      }
    }
    if (R.bird) { x.fillStyle = 'rgba(150,70,45,.16)'; x.fillRect(R.bird.c * S + S * 0.18, 0, S * 0.64, L.bh); } // the pigeon's path
    lightFloor(x, g.kit, R.id, L.bw, L.bh, S);
    x.restore();
    for (const [kind, c0, r0, w = 1, h = 1] of R.things) drawThing(x, S, THINGS[kind], c0, r0, w, h);
    const c = document.createElement('canvas');
    c.width = Math.round((L.bw + pad * 2) * dpr); c.height = Math.round((L.bh + pad * 2) * dpr);
    const o = c.getContext('2d');
    o.scale(dpr, dpr); o.translate(pad, pad);
    o.globalAlpha = 0.75;
    for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) if (dx || dy) o.drawImage(b, dx * L.bw, dy * L.bh, L.bw, L.bh);
    o.globalAlpha = 1;
    o.globalCompositeOperation = 'destination-out'; // the peek fades out away from the board
    const fade = (x0, y0, x1, y1, rx, ry, rw, rh) => { const gr = o.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.95)'); o.fillStyle = gr; o.fillRect(rx, ry, rw, rh); };
    fade(0, 0, -pad, 0, -pad, -pad, pad, L.bh + pad * 2);
    fade(L.bw, 0, L.bw + pad, 0, L.bw, -pad, pad, L.bh + pad * 2);
    fade(0, 0, 0, -pad, -pad, -pad, L.bw + pad * 2, pad);
    fade(0, L.bh, 0, L.bh + pad, -pad, L.bh, L.bw + pad * 2, pad);
    o.globalCompositeOperation = 'source-over';
    o.drawImage(b, 0, 0, L.bw, L.bh);
    // the edge itself is light, not a wall (bakePortal: it glows over each edge; drawChevrons: arrows going out)
    o.setTransform(1, 0, 0, 1, 0, 0); o.globalAlpha = 0.85; o.drawImage(bakePortal(L, pad, R.id, dpr), 0, 0); // the edges' glow
    return { c, pad, room: R.id, S };
  }
  function drawThing(x, S, t, c0, r0, w, h) {
    const X = c0 * S, Y = r0 * S, Wd = w * S, Hd = h * S, m = S * 0.07;
    x.save();
    x.fillStyle = 'rgba(80,50,20,.16)'; // its shadow
    roundRect(x, X + m, Y + m + S * 0.08, Wd - m * 2, Hd - m * 2, S * 0.2); x.fill();
    if (t.fill) {
      roundRect(x, X + m, Y + m, Wd - m * 2, Hd - m * 2, S * 0.2); x.fillStyle = t.fill; x.fill();
      roundRect(x, X + m * 2, Y + m * 2, Wd - m * 4, Hd * 0.5 - m, S * 0.15); x.fillStyle = t.top; x.fill();
    }
    if (t.burners) { x.fillStyle = '#3d4250'; for (let i = 0; i < w; i++) { x.beginPath(); x.arc(X + (i + 0.5) * S, Y + S * 0.5, S * 0.25, 0, 7); x.fill(); x.strokeStyle = '#d64b3c'; x.lineWidth = 2; x.beginPath(); x.arc(X + (i + 0.5) * S, Y + S * 0.5, S * 0.16, 0, 7); x.stroke(); } }
    if (t.sofa) {
      x.fillStyle = shade(t.fill, -0.18);
      roundRect(x, X + m, Y + m, S * 0.34, Hd - m * 2, S * 0.14); x.fill(); roundRect(x, X + Wd - m - S * 0.34, Y + m, S * 0.34, Hd - m * 2, S * 0.14); x.fill();
      x.strokeStyle = shade(t.fill, -0.12); x.lineWidth = 2;
      for (let i = 1; i < w; i++) { x.beginPath(); x.moveTo(X + i * S, Y + S * 0.3); x.lineTo(X + i * S, Y + Hd - S * 0.2); x.stroke(); }
    }
    if (t.bricks) {
      x.strokeStyle = 'rgba(255,255,255,.35)'; x.lineWidth = 1.5;
      for (let yy = Y + m + S * 0.24; yy < Y + Hd - m; yy += S * 0.24) { x.beginPath(); x.moveTo(X + m, yy); x.lineTo(X + Wd - m, yy); x.stroke(); }
      x.fillStyle = t.top; roundRect(x, X, Y + m * 0.5, Wd, S * 0.22, 4); x.fill();
    }
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000'; // a colour glyph takes the fill's alpha
    if (t.each) { x.font = `${Math.round(S * 0.62)}px ${EMOJI}`; for (let i = 0; i < w; i++) x.fillText(t.each[i % t.each.length], X + (i + 0.5) * S, Y + Hd / 2 + 1); }
    else if (t.e) { const sz = t.fill ? Math.min(Wd, Hd) * 0.62 : S * 0.86; x.font = `${Math.round(sz)}px ${EMOJI}`; x.fillText(t.e, X + Wd / 2, Y + Hd / 2 + 1); }
    x.restore();
  }

  // ---- the finger: a swipe anywhere on the screen turns her, a short one will do (a long L-shaped drag turns twice, the second
  // leg a longer one: a wobbling thumb is not a turn); a quick flick seen only at its end is a swipe too; a tap turns her toward
  // it. Two quick swipes between her steps both wait in the queue (turn); straight back is never a turn.
  let touch = null;
  const xy = (e) => { const r = g.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const swipeMin = () => clamp(layout().S * 0.4, 10, 18);
  function wantTurn(d) {
    if (!running || finished || s.phase !== 'play') return;
    const was = s.waiting;
    if (turn(s, d)) { snd('flip', { vol: was ? 0.45 : 0.22, rate: rnd(1.25, 1.45), max: 2 }); haptic('light'); }
    else if (s.waiting && s.dizzy <= 0) { snd('bom', { vol: 0.35, rate: 1.5, max: 1 }); bumpFx = { d, t0: performance.now(), soft: true }; }
  }
  g.canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!running || finished || g.isStopped()) return;
    const p = xy(e);
    touch = { id: e.pointerId, x: p.x, y: p.y, x0: p.x, y0: p.y, turns: 0 };
    try { g.canvas.setPointerCapture(e.pointerId); } catch {}
  });
  const drag = (e) => {
    const p = xy(e), d = swipeDir(p.x - touch.x, p.y - touch.y, swipeMin() * (touch.turns ? 1.8 : 1));
    if (!d) return;
    touch.x = p.x; touch.y = p.y; touch.turns++;
    wantTurn(d);
  };
  g.canvas.addEventListener('pointermove', (e) => { if (touch && e.pointerId === touch.id) drag(e); });
  const up = (e) => {
    if (!touch || e.pointerId !== touch.id) return;
    if (!touch.turns) drag(e); // a flick faster than the moves
    const t = touch; touch = null;
    if (t.turns || !running || finished) return;
    const L = layout(), h = segPos(L, vis[0]), d = tapDir(t.x0 - h.x, t.y0 - h.y, s.queue.at(-1) || s.dir, s.waiting, L.S * 0.5);
    if (d) wantTurn(d);
  };
  g.canvas.addEventListener('pointerup', up);
  g.canvas.addEventListener('pointercancel', (e) => { if (touch && e.pointerId === touch.id) touch = null; });
  g.canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  const KEYS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', KeyW: 'up', KeyS: 'down', KeyA: 'left', KeyD: 'right' };
  const onKey = (e) => {
    if (g.isStopped()) { globalThis.removeEventListener('keydown', onKey); return; }
    if (KEYS[e.code]) { e.preventDefault(); wantTurn(KEYS[e.code]); }
  };
  globalThis.addEventListener?.('keydown', onKey);

  // ---- what the rules did: pictures, sounds, points flying up
  function note(t, c = '#b9560c', d = 2200) { notes = [{ t, c, t0: performance.now(), d }]; }
  function fly(fur, from, to, { delay = 0, d = 520, arc = 60, then = null, happy = true } = {}) {
    flyers.push({ fur, from, to, t0: performance.now() + delay * 1000, d, arc, then, happy, spin: rnd(-3, 3) });
  }
  const basketAt = (L) => ({ x: g.W / 2 - 18, y: g.H - L.band * 0.5 });
  function toBasket(fur) { basketShown++; basketFurs.push(fur); if (basketFurs.length > 7) basketFurs.shift(); }
  /** Points flying up, the whole text on the screen (drawFloaters keeps only its middle 50 px from the edges). */
  function float(x, y, t, c, a = 1) {
    g.ctx.save(); g.ctx.font = 'bold 24px system-ui, sans-serif'; const w = g.ctx.measureText(t).width; g.ctx.restore();
    floaters.push({ x: clamp(x, w / 2 + 8, g.W - w / 2 - 8), y, t, c, a });
  }
  function sparks(x, y, color, n = 10, v = 170) {
    for (let i = 0; i < n && parts.length < 240; i++) {
      const a = rnd(0, Math.PI * 2), sp = rnd(v * 0.5, v);
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 60, life: 0, max: rnd(0.35, 0.7), c: i % 3 ? color : '#fff', s: rnd(3, 5.5), rot: a });
    }
  }

  function onEvent(e, L, now) {
    const S = L.S;
    switch (e.type) {
      case 'step': {
        const h = s.trail[1];
        if (h && h.r < ROWS) paws.push({ c: h.c, r: h.r, t0: now, rot: { up: 0, down: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }[s.dir] || 0, side: paws.length % 2 });
        if (paws.length > 24) paws.shift();
        for (let j = 0; j < vis.length; j++) vis[j] += 1;
        if (e.ate) vis.splice(1, 0, 0);
        break;
      }
      case 'eat': {
        const P = px(L, e.at.c, e.at.r);
        float(P.x, P.y - S * 0.4, `+${e.pts}`, M3_FURS[e.fur].ink);
        kitFx.delete(e.id);
        pops.push({ kind: 'heart', x: P.x, y: P.y - S * 0.2, c: '#ff5d8f', t0: now, d: 560 }, { kind: 'ring', x: P.x, y: P.y, c: M3_FURS[e.fur].ring, t0: now, d: 420 });
        haptic('light');
        if (e.run < 3) cmb(e.n, 'mew', { vol: 0.8 }); // a clean streak climbs: each kitten of the same fur a step higher
        if (e.run === 2 && !hinted) { hinted = true; note('Ещё один такой — и трое бегут домой!', M3_FURS[e.fur].ink); }
        break;
      }
      case 'triple': {
        const c = M3_FURS[e.fur];
        // the three hop off to the basket, the rest of the train slides up behind her
        const gone = vis.splice(1, 3);
        const B = basketAt(L);
        gone.forEach((v, i) => { const P = segPos(L, v); sparks(P.x, P.y, c.ring, 7); fly(e.fur, P, B, { delay: i * 0.07, d: 560, arc: 90, then: () => toBasket(e.fur) }); });
        const P = segPos(L, gone[1] ?? 1);
        float(P.x, P.y - S * 0.6, e.chain > 1 ? `Домой ×${e.chain}! +${e.pts}` : `Домой! +${e.pts}`, c.ink, 1.35);
        cmb(e.n, 'mew', { chord: 'self', vol: 0.95, max: 6 });
        snd('harp', { vol: 0.5, rate: e.chain > 1 ? 2 ** (Math.min(e.chain - 1, 4) * 2 / 12) : 1 });
        happyUntil = now + 1200; haptic('medium');
        shake = { t0: now, d: 180, amp: 3 }; flash = now;
        pops.push({ kind: 'ring', x: P.x, y: P.y, c: c.ring, t0: now, d: 520, big: true });
        break;
      }
      case 'fish': fishFx = now; snd('blub', { vol: 0.5, rate: 1.15 }); break;
      case 'fishGone': { const P = px(L, e.at.c, e.at.r); sparks(P.x, P.y, '#8ecae6', 6, 90); snd('blub', { vol: 0.35, rate: 0.7 }); break; }
      case 'fishEat': {
        const P = px(L, e.at.c, e.at.r);
        float(P.x, P.y - S * 0.5, `🐟 +${e.pts}`, '#f08c00', 1.2);
        sparks(P.x, P.y, '#ffb703', 12, 200);
        snd('splash', { vol: 0.85 }); snd('sparkle', { vol: 0.7, delay: 0.05 });
        happyUntil = now + 1000; haptic('medium');
        break;
      }
      case 'edge': { // she came in over the other edge: a ring of the edges' light there; the first time, a word: there are no walls
        const P = px(L, s.head.c, s.head.r), [r0, g0, b0] = sceneOf(s.room.id).portal;
        pops.push({ kind: 'ring', x: P.x, y: P.y, c: `rgb(${r0},${g0},${b0})`, t0: now, d: 380 });
        if (e.first) { note('⇆ Стен нет: за край — и с другой стороны!', '#3a86ff', 2600); snd('swoosh', { vol: 0.8, rate: 1.1 }); haptic('light'); }
        break;
      }
      case 'box': boxFx = now; snd('rustle', { vol: 0.85, rate: rnd(0.9, 1.1) }); snd('whoosh', { vol: 0.4, delay: 0.08, rate: 1.2 }); break;
      case 'door': doorFx = now; note(EXIT_NOTE[s.room.id], '#2f9f5c', 2600); snd('ding', { vol: 0.85 }); haptic('medium'); break;
      case 'bump': {
        vis = [0]; bumped = true;
        bumpFx = { d: s.dir, t0: now };
        shake = { t0: now, d: 300, amp: 7 };
        const P = px(L, s.head.c, s.head.r);
        float(P.x, P.y - S * 0.7, e.kind === 'dog' ? 'Гав!' : e.kind === 'bird' ? 'Кур-р!' : 'Бум!', '#e63946', 1.2);
        if (e.kind === 'dog') snd('woof', { vol: 0.95, rate: rnd(0.96, 1.06) });
        else if (e.kind === 'bird') { snd('flap', { vol: 0.95, rate: rnd(0.95, 1.1) }); snd('bom', { vol: 0.5, rate: 0.9 }); }
        else snd('bom', { vol: 0.95, rate: 0.72 });
        if (e.lost.length) { snd('hiss', { vol: 0.55, delay: 0.08, rate: rnd(1.05, 1.2) }); for (const k of e.lost) kitFx.set(k.id, { fly: { from: px(L, k.from.c, k.from.r), t0: now, d: 460 } }); }
        try { globalThis.Telegram?.WebApp?.HapticFeedback?.notificationOccurred('error'); } catch {}
        break;
      }
      case 'exit': snd('toot', { vol: 0.8 }); if (e.n) snd('whoosh', { vol: 0.35, delay: 0.1 }); break;
      case 'out': {
        const D = px(L, DOOR_C, ROWS);
        float(D.x + rnd(-14, 14), D.y - S * 0.6, `+${PTS.out}`, M3_FURS[e.fur].ink);
        fly(e.fur, D, basketAt(L), { d: 420, arc: 50, then: () => toBasket(e.fur) });
        cmb(e.i, 'chime', { vol: 0.7, max: 6 }); // the longer the train, the higher the last one out
        break;
      }
      case 'roomDone': {
        banner = { t: `${s.room.name}: готово!`, sub: `+${e.pts}`, c: '#2f9f5c', t0: now, d: ROOM_PAUSE * 1000 };
        snd('powerup', { vol: 0.85 }); happyUntil = now + 1500; haptic('heavy');
        break;
      }
      case 'room': {
        vis = [0]; paws = []; floor = null; kitFx = new Map(); bumped = false; pops = []; openAt = now;
        for (const k of s.kittens) kitFx.set(k.id, { born: now + rnd(0, 250) });
        banner = { t: `${s.room.emoji} ${s.room.name}`, sub: `комната ${s.roomIx + 1} из ${ROOMS.length}`, c: '#3a3d5c', t0: now, d: 1500 };
        note(s.room.note, '#3a86ff', 3200);
        snd('whoosh', { vol: 0.6 });
        if (s.room.dog) snd('woof', { vol: 0.5, delay: 0.5, rate: 1.1 });
        if (s.room.bird) snd('flap', { vol: 0.5, delay: 0.5 });
        break;
      }
      case 'spawn': kitFx.set(e.id, { born: now }); break;
      case 'win': {
        banner = { t: 'Все комнаты! 🎉', sub: `+${e.pts} за время`, c: '#e4578f', t0: now, d: 2000 };
        happyUntil = now + 3000;
        finishAt = now + 900;
        break;
      }
      case 'timeUp': finishAt = now; break;
    }
  }

  // ---- drawing
  function ensureTiles(L) {
    const T = Math.round(L.S * 0.92);
    if (!tiles || tiles.S !== T || tiles.decoded !== decoded) { tiles = bakeM3(T, dpr, decoded ? heads : null); tiles.decoded = decoded; }
    if (!floor || floor.room !== s.room.id || floor.S !== L.S) floor = bakeFloor(L);
    const k = `${g.W}x${g.H}:${s.room.id}:${L.S}`;
    if (!back || back.key !== k) {
      const b = back = { key: k, c: bakeBackdrop(g.kit, g.W, g.H, L, s.room.id, dpr), css: false };
      drift = makeDrift(s.room.id, g.W, g.H, L, rimOf(L)); paintHud();
      // drawn under the canvas by the browser (the canvas element's own background), not again every frame
      b.c.toBlob?.((blob) => {
        if (back !== b || !blob || g.isStopped()) return;
        const url = URL.createObjectURL(blob);
        g.canvas.style.background = `url(${url}) 0 0 / 100% 100%`;
        if (backUrl) URL.revokeObjectURL(backUrl);
        backUrl = url; b.css = true;
      });
    }
  }
  /** Over the roof at dusk the shell's dark HUD and close button go light (their own elements, inline: the shell's CSS stays). */
  function paintHud() {
    const sc = sceneOf(s.room.id);
    for (const el of [g.hudL, g.hudR]) { el.style.color = sc.hud || ''; el.style.textShadow = sc.dark ? '0 1px 4px rgba(0,0,0,.55)' : ''; }
    const x = g.canvas.parentElement?.querySelector('.game-close');
    if (x) { x.style.color = sc.dark ? '#fff' : ''; x.style.background = sc.dark ? 'rgba(255,255,255,.18)' : ''; }
  }
  function drawPops(ctx, L, now) {
    pops = pops.filter((p) => now < p.t0 + p.d);
    for (const p of pops) {
      const q = (now - p.t0) / p.d;
      ctx.save();
      if (p.kind === 'heart') {
        const k = q < 0.3 ? (q / 0.3) * 1.2 : 1.2 - 0.2 * Math.min(1, (q - 0.3) / 0.2);
        ctx.globalAlpha = q > 0.6 ? (1 - q) / 0.4 : 1;
        heart(ctx, p.x, p.y - q * L.S * 0.9, L.S * 0.26 * k, p.c);
      } else {
        ctx.globalAlpha = (1 - q) * 0.9; ctx.strokeStyle = p.c; ctx.lineWidth = (p.big ? 5 : 3) * (1 - q) + 0.5;
        ctx.beginPath(); ctx.arc(p.x, p.y, L.S * (0.3 + q * (p.big ? 1.6 : 0.7)), 0, 7); ctx.stroke();
      }
      ctx.restore();
    }
  }
  function kittenTile(x, y, fur, size, { happy = false, rot = 0, a = 1 } = {}) {
    const ctx = g.ctx, im = happy ? tiles.happy[fur] : tiles.cat[fur];
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.rotate(rot);
    ctx.drawImage(im, -size / 2, -size / 2, size, size);
    ctx.restore();
  }
  function drawDoor(ctx, L, now) {
    const S = L.S, x = L.x0 + DOOR_C * S, y = L.y0 + L.bh;
    const w = S, h = L.wall + S * 0.42;
    if (!s.doorOpen) {
      ctx.fillStyle = '#9b6a3f'; roundRect(ctx, x + S * 0.08, y - 1, w - S * 0.16, h, 5); ctx.fill();
      ctx.fillStyle = '#b98556'; roundRect(ctx, x + S * 0.16, y + 2, w - S * 0.32, h - 6, 4); ctx.fill();
      ctx.fillStyle = '#f2c230'; ctx.beginPath(); ctx.arc(x + w - S * 0.27, y + h * 0.55, Math.max(1.8, S * 0.06), 0, 7); ctx.fill();
      return;
    }
    const p = clamp((now - doorFx) / 400, 0, 1);
    ctx.fillStyle = '#5a3a22'; roundRect(ctx, x + S * 0.08, y - 1, w - S * 0.16, h, 5); ctx.fill();
    const glow = ctx.createLinearGradient(0, y, 0, y + h); glow.addColorStop(0, 'rgba(255,220,140,.95)'); glow.addColorStop(1, 'rgba(255,180,80,.5)');
    ctx.fillStyle = glow; roundRect(ctx, x + S * 0.16, y, w - S * 0.32, h - 4, 4); ctx.fill();
    ctx.fillStyle = '#b98556'; ctx.fillRect(x + S * 0.08, y, (w - S * 0.16) * (1 - p * 0.82), h - 2); // the door swings open
    if (s.phase === 'play') { // an arrow on the doorstep
      const b = Math.sin(now / 160) * S * 0.1, D = px(L, DOOR_C, ROWS - 1);
      ctx.save(); ctx.globalAlpha = 0.85; ctx.fillStyle = '#2f9f5c';
      ctx.beginPath(); ctx.moveTo(D.x - S * 0.22, D.y - S * 0.1 + b); ctx.lineTo(D.x + S * 0.22, D.y - S * 0.1 + b); ctx.lineTo(D.x, D.y + S * 0.22 + b); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
  function drawBoxes(ctx, L, now) {
    const S = L.S, p = (now - boxFx) / 350;
    for (const b of s.boxes) {
      const P = px(L, b.c, b.r), wob = p < 1 ? Math.sin(p * Math.PI * 4) * 0.12 * (1 - p) : 0;
      ctx.save(); ctx.translate(P.x, P.y + S * 0.12); ctx.rotate(wob);
      ctx.fillStyle = 'rgba(80,50,20,.18)'; ctx.beginPath(); ctx.ellipse(0, S * 0.32, S * 0.44, S * 0.12, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#d9a86c'; roundRect(ctx, -S * 0.4, -S * 0.2, S * 0.8, S * 0.52, 4); ctx.fill();
      ctx.fillStyle = '#6e4a2a'; roundRect(ctx, -S * 0.34, -S * 0.2, S * 0.68, S * 0.16, 3); ctx.fill(); // the way in
      ctx.fillStyle = '#e8bd85';
      for (const sd of [-1, 1]) { ctx.beginPath(); ctx.moveTo(sd * S * 0.4, -S * 0.2); ctx.lineTo(sd * S * 0.5, -S * 0.42); ctx.lineTo(sd * S * 0.12, -S * 0.36); ctx.lineTo(sd * S * 0.05, -S * 0.2); ctx.closePath(); ctx.fill(); }
      ctx.strokeStyle = '#b9824a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-S * 0.4, S * 0.06); ctx.lineTo(S * 0.4, S * 0.06); ctx.stroke();
      ctx.restore();
    }
  }
  function drawBasket(ctx, L, now) {
    const B = basketAt(L), S = clamp(L.band * 0.5, 34, 58);
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const T = S * 0.46; // kittens peeking over the rim, as many as fit in it
    basketFurs.forEach((f, i) => { const k = basketFurs.length, x = B.x + (i - (k - 1) / 2) * T * 0.42, y = B.y - S * 0.3 - (i % 2) * T * 0.12 - Math.abs(Math.sin(now / 400 + i)) * 2; kittenTile(x, y, f, T, { happy: true }); });
    ctx.fillStyle = '#000'; ctx.font = `${Math.round(S)}px ${EMOJI}`; ctx.fillText('🧺', B.x, B.y + S * 0.08);
    ctx.font = '900 20px system-ui, sans-serif'; ctx.textAlign = 'left'; ctx.fillStyle = sceneOf(s.room.id).count;
    ctx.fillText(`× ${basketShown}`, B.x + S * 0.62, B.y + S * 0.1);
    ctx.restore();
  }
  function drawTrain(ctx, L, now) {
    const S = L.S, n = s.train.length, T = tiles.S;
    const pos = vis.map((v) => segPos(L, v));
    // a soft path under them: they walk as one
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(150,95,45,.16)'; ctx.lineWidth = S * 0.52;
    ctx.beginPath();
    for (let j = 0; j < pos.length; j++) {
      const p = pos[j], q = pos[j - 1];
      if (!q || Math.hypot(p.x - q.x, p.y - q.y) > S * 1.4) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.stroke(); ctx.restore();
    for (let j = n; j >= 1; j--) {
      const p = pos[j];
      if (!p) continue;
      const rot = Math.sin(now / 110 + j * 1.3) * 0.09, size = T * p.k;
      kittenTile(p.x, p.y, s.train[j - 1], size, { happy: true, rot });
      if (p.x2 !== undefined || p.y2 !== undefined) kittenTile(p.x2 ?? p.x, p.y2 ?? p.y, s.train[j - 1], size, { happy: true, rot });
    }
  }
  /** The cat herself, a little bigger, bobbing with her steps; stunned: stars over her. Her ears may stick out over the top
   *  edge; going over an edge (a second copy of her comes in on the other side) and through the doorway she is cut like her
   *  kittens. */
  function drawHead(ctx, L, now) {
    const S = L.S, h = segPos(L, vis[0]), over = h.x2 !== undefined || h.y2 !== undefined;
    ctx.save();
    ctx.beginPath(); ctx.rect(L.x0, L.y0 - (over ? 0 : S), L.bw, L.bh + (over ? 0 : S)); ctx.rect(L.x0 + DOOR_C * S, L.y0 + L.bh - 1, S, L.wall * 0.6); ctx.clip();
    let hx = h.x, hy = h.y - Math.abs(Math.sin((vis[0] % 1) * Math.PI)) * S * 0.06;
    if (bumpFx) {
      const p = (now - bumpFx.t0) / (bumpFx.soft ? 180 : 260);
      if (p >= 1) bumpFx = null;
      else { const [dx, dy] = DIRS[bumpFx.d], k = Math.sin(p * Math.PI) * S * (bumpFx.soft ? 0.1 : 0.22); hx += dx * k; hy += dy * k; }
    }
    const happy = now < happyUntil || finished;
    const r = S * 0.5 * h.k;
    if (!drawFace(ctx, g.face, hx, hy, r, happy)) {
      ctx.fillStyle = g.color; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(hx, hy, r * 0.9, 0, 7); ctx.fill(); ctx.stroke();
    }
    if (over) drawFace(ctx, g.face, h.x2 ?? hx, h.y2 ?? hy, r, happy);
    if (s.dizzy > 0) {
      ctx.font = `${Math.round(S * 0.42)}px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
      for (let i = 0; i < 3; i++) { const a = now / 160 + (i * Math.PI * 2) / 3; ctx.fillText('⭐', hx + Math.cos(a) * S * 0.5, hy - S * 0.62 + Math.sin(a) * S * 0.14); }
    }
    ctx.restore();
  }
  function drawFloorKittens(ctx, L, now) {
    const T = tiles.S, front = s.train[0];
    for (const k of s.kittens) {
      const fx = kitFx.get(k.id);
      let P = px(L, k.c, k.r), size = T, a = 1;
      if (fx?.fly) {
        const p = (now - fx.fly.t0) / fx.fly.d;
        if (p < 1) { const e = 1 - (1 - p) ** 2; P = { x: fx.fly.from.x + (P.x - fx.fly.from.x) * e, y: fx.fly.from.y + (P.y - fx.fly.from.y) * e - Math.sin(p * Math.PI) * L.S * 1.2 }; }
        else fx.fly = null;
      }
      if (fx?.born) { const p = (now - fx.born) / 260; if (p < 0) continue; size *= p < 1 ? (p < 0.6 ? (p / 0.6) * 1.15 : 1.15 - 0.15 * ((p - 0.6) / 0.4)) : 1; }
      const bob = Math.sin(now / 260 + k.id) * L.S * 0.035;
      if (front !== undefined && k.fur === front && s.phase === 'play') { // the one that makes the run longer glows
        ctx.save(); ctx.globalAlpha = 0.55 + 0.35 * Math.sin(now / 170 + k.id);
        ctx.drawImage(tiles.glow[k.fur], P.x - T * 0.85, P.y - T * 0.85, T * 1.7, T * 1.7); ctx.restore();
      }
      kittenTile(P.x, P.y + bob, k.fur, size, { a });
    }
  }
  function drawFish(ctx, L, now) {
    if (!s.fish) return;
    const P = px(L, s.fish.c, s.fish.r), S = L.S, left = s.fish.t / FISH_LIFE;
    if (s.fish.t < 1.5 && Math.floor(now / 120) % 2) return; // about to go: it blinks
    const born = clamp((now - fishFx) / 250, 0, 1);
    ctx.save();
    const gl = ctx.createRadialGradient(P.x, P.y, 0, P.x, P.y, S * 0.7);
    gl.addColorStop(0, 'rgba(255,214,10,.75)'); gl.addColorStop(1, 'rgba(255,214,10,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(P.x, P.y, S * 0.7, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(240,140,0,.8)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(P.x, P.y, S * 0.46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke();
    ctx.translate(P.x, P.y); ctx.rotate(Math.sin(now / 200) * 0.2); ctx.scale(born, born);
    ctx.font = `${Math.round(S * 0.66)}px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000'; ctx.fillText('🐟', 0, 1);
    ctx.restore();
  }
  /** Where a walker is drawn along its line: it walks the first half of each beat, then looks around; over an edge it is drawn
   *  on both sides (the board's clip cuts each). */
  function walkerAt(w, along, pace, n) {
    const q = clamp(w.t * pace * 2.2, 0, 1), moved = w[along] !== w.from, v = moved ? w.from + w.d * q : w[along];
    return { q, at: v > n - 1 ? [v, v - n] : v < 0 ? [v, v + n] : [v] };
  }
  function drawWalker(ctx, L, c, r, q, e, flip, size) {
    const P = px(L, c, r), S = L.S;
    ctx.save(); ctx.translate(P.x, P.y - Math.abs(Math.sin(q * Math.PI)) * S * 0.08);
    ctx.fillStyle = 'rgba(80,50,20,.2)'; ctx.beginPath(); ctx.ellipse(0, S * 0.36, S * 0.36 * size, S * 0.1, 0, 0, 7); ctx.fill();
    if (flip) ctx.scale(-1, 1);
    ctx.font = `${Math.round(S * 0.92 * size)}px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000'; ctx.fillText(e, 0, 0);
    ctx.restore();
  }
  function drawDog(ctx, L, now) {
    if (s.dog) { const w = walkerAt(s.dog, 'c', s.room.dog.speed, COLS); for (const c of w.at) drawWalker(ctx, L, c, s.dog.r, w.q, '🐕', s.dog.d > 0, 1); }
    if (s.bird) { // the pigeon nods as it walks, now this way, now that
      const w = walkerAt(s.bird, 'r', s.room.bird.speed, ROWS);
      for (const r of w.at) drawWalker(ctx, L, s.bird.c, r, w.q, '🕊️', Math.floor(now / 700) % 2 === 0, 0.86);
    }
  }
  function drawPaws(ctx, L, now) {
    paws = paws.filter((p) => now - p.t0 < 1300);
    for (const p of paws) {
      const P = px(L, p.c, p.r), a = 1 - (now - p.t0) / 1300;
      ctx.globalAlpha = a * 0.22;
      pawPrint(ctx, P.x + (p.side ? 1 : -1) * L.S * 0.13, P.y, L.S * 0.2, '#7a5230', p.rot);
    }
    ctx.globalAlpha = 1;
  }
  function drawFlyers(ctx, L, now) {
    const T = tiles.S;
    flyers = flyers.filter((f) => {
      const p = (now - f.t0) / f.d;
      if (p < 0) return true;
      if (p >= 1) { f.then?.(); return false; }
      const e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      const x = f.from.x + (f.to.x - f.from.x) * e, y = f.from.y + (f.to.y - f.from.y) * e - Math.sin(p * Math.PI) * f.arc;
      kittenTile(x, y, f.fur, T * (1 - p * 0.45), { happy: f.happy, rot: f.spin * p });
      return true;
    });
  }
  function drawParts(ctx, dt) {
    for (const p of parts) {
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 320 * dt; p.vx *= 0.98;
      const a = 1 - p.life / p.max;
      if (a <= 0) continue;
      ctx.globalAlpha = a; sparkle(ctx, p.x, p.y, p.s, p.c, p.rot + p.life * 4);
    }
    ctx.globalAlpha = 1;
    parts = parts.filter((p) => p.life < p.max);
  }
  function drawStrip(ctx, L, now) {
    if (notes.some((n) => now < n.t0 + n.d)) return; // a note says something now, in its place
    const y = L.y0 - rimOf(L) - 9, R = s.room, sc = sceneOf(R.id);
    ctx.save(); ctx.textBaseline = 'middle'; ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = sc.ink; ctx.textAlign = 'left';
    ctx.fillText(`${R.emoji} ${R.name} · ${s.roomIx + 1}/${ROOMS.length}`, L.x0 - 2, y);
    ctx.textAlign = 'right';
    if (s.doorOpen) { ctx.fillStyle = sc.dark ? '#8ff0b0' : '#2f9f5c'; ctx.fillText(R.id === 'roof' ? '🪜 люк открыт' : '🚪 открыто', L.x0 + L.bw + 2, y); }
    else { ctx.fillStyle = sc.dark ? '#ffc078' : '#b9560c'; ctx.fillText(`🐱\uFE0F ${gathered(s)}/${R.goal}`, L.x0 + L.bw + 2, y); }
    ctx.restore();
  }
  function drawText(ctx, L, now) {
    notes = notes.filter((n) => now < n.t0 + n.d);
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const n of notes) {
      const p = (now - n.t0) / n.d;
      ctx.font = `900 ${clamp(Math.round(L.S * 0.44), 13, 17)}px system-ui, sans-serif`;
      const w = Math.min(ctx.measureText(n.t).width, L.bw - 10), x = L.x0 + L.bw / 2, y = L.y0 - rimOf(L) - 9;
      ctx.globalAlpha = p > 0.82 ? (1 - p) / 0.18 : Math.min(1, p * 8);
      ctx.fillStyle = 'rgba(255,255,255,.95)'; roundRect(ctx, x - w / 2 - 10, y - 14, w + 20, 28, 14); ctx.fill();
      ctx.fillStyle = n.c; ctx.fillText(n.t, x, y + 1, L.bw - 10);
    }
    if (banner) {
      const p = (now - banner.t0) / banner.d;
      if (p >= 1) banner = null;
      else {
        const k = p < 0.14 ? 0.6 + (p / 0.14) * 0.5 : p < 0.24 ? 1.1 - ((p - 0.14) / 0.1) * 0.1 : 1;
        ctx.globalAlpha = p > 0.78 ? (1 - p) / 0.22 : 1;
        ctx.translate(L.x0 + L.bw / 2, L.y0 + L.bh * 0.42); ctx.scale(k, k);
        ctx.font = `900 ${Math.round(L.S * 0.9)}px system-ui, sans-serif`;
        const fit = Math.min(1, (L.bw * 0.9) / ctx.measureText(banner.t).width);
        ctx.save(); ctx.scale(fit, fit);
        ctx.lineWidth = 8; ctx.strokeStyle = '#fff'; ctx.strokeText(banner.t, 0, 0); ctx.fillStyle = banner.c; ctx.fillText(banner.t, 0, 0);
        ctx.restore();
        if (banner.sub) { ctx.font = `800 ${Math.round(L.S * 0.5)}px system-ui, sans-serif`; ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; ctx.strokeText(banner.sub, 0, L.S * 0.85); ctx.fillStyle = '#5f6178'; ctx.fillText(banner.sub, 0, L.S * 0.85); }
      }
    }
    ctx.restore();
    if (running && s.phase === 'play' && s.waiting && s.dizzy <= 0 && !banner) { // standing: a swipe starts her
      const h = px(L, s.head.c, s.head.r), t = bumped ? 'свайпни, куда дальше' : '👆 свайпни — и в путь';
      ctx.save(); ctx.font = `800 ${clamp(Math.round(L.S * 0.42), 12, 15)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const w = ctx.measureText(t).width, y = h.y + (s.head.r > ROWS - 3 ? -L.S * 1.15 : L.S * 1.05), x = clamp(h.x, L.x0 + w / 2 + 12, L.x0 + L.bw - w / 2 - 12);
      ctx.globalAlpha = 0.75 + 0.25 * Math.sin(now / 200);
      ctx.fillStyle = 'rgba(58,61,92,.88)'; roundRect(ctx, x - w / 2 - 10, y - 13, w + 20, 26, 13); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.fillText(t, x, y + 1);
      ctx.restore();
    }
  }

  function draw(dt, now = performance.now()) {
    const { ctx, W, H } = g, L = layout();
    ensureTiles(L);
    const sc = sceneOf(s.room.id), fw = floor.c.width / dpr, fh = floor.c.height / dpr;
    ctx.clearRect(0, 0, W, H);
    if (!back.css) ctx.drawImage(back.c, 0, 0, W, H);
    if (sc.drift === 'stars') drawDrift(ctx, drift, s.room.id, W, H, dt, now); // the stars are behind the roof
    drawBasket(ctx, L, now);
    ctx.save();
    if (shake && now < shake.t0 + shake.d) { const k = shake.amp * (1 - (now - shake.t0) / shake.d); ctx.translate(rnd(-k, k), rnd(-k, k)); }
    ctx.drawImage(floor.c, L.x0 - floor.pad, L.y0 - floor.pad, fw, fh);
    drawChevrons(ctx, L, floor.pad, s.room.id, now, [3, 7, 11], [2, 8]);
    drawDoor(ctx, L, now);
    ctx.save();
    ctx.beginPath(); ctx.rect(L.x0, L.y0, L.bw, L.bh); // the board, and the doorway under the door's cell
    ctx.rect(L.x0 + DOOR_C * L.S, L.y0 + L.bh - 1, L.S, L.wall * 0.6);
    ctx.clip();
    drawPaws(ctx, L, now);
    drawBoxes(ctx, L, now);
    drawFloorKittens(ctx, L, now);
    drawFish(ctx, L, now);
    drawDog(ctx, L, now);
    drawTrain(ctx, L, now);
    if (now < flash + 260) { ctx.globalAlpha = 0.32 * (1 - (now - flash) / 260); ctx.fillStyle = '#fffbe8'; ctx.fillRect(L.x0, L.y0, L.bw, L.bh); ctx.globalAlpha = 1; }
    ctx.restore();
    drawHead(ctx, L, now);
    drawParts(ctx, dt);
    drawPops(ctx, L, now);
    ctx.restore();
    if (sc.drift !== 'stars') drawDrift(ctx, drift, s.room.id, W, H, dt, now);
    drawFlyers(ctx, L, now);
    floaters = drawFloaters(ctx, floaters, dt);
    drawStrip(ctx, L, now);
    drawText(ctx, L, now);
    const k = irisAt(s.phase, s.pause, now - openAt);
    if (k < 1) { const h = segPos(L, vis[0]); drawIris(ctx, W, H, h.x, h.y, k, sc.dark); }
  }

  // ---- the intro, under the shell's 3-2-1 and its card: the name as a logo over them, the cat leading her kittens under them
  // along a winding road, steam puffing (a little train); its own loop until the start
  function introScene() {
    const { W, H, ctx } = g, key = `${W}x${H}`;
    if (intro && intro.key === key && intro.tiles) return intro;
    if (!intro || intro.key !== key) {
      const root = g.canvas.parentElement, cr = g.canvas.getBoundingClientRect();
      const cd = root?.querySelector('.countdown')?.getBoundingClientRect(), card = root?.querySelector('.game-rules')?.getBoundingClientRect();
      const top = cd ? cd.top - cr.top + 4 : H * 0.27, below = card ? card.bottom - cr.top : H * 0.62;
      const measure = (t, size) => { ctx.save(); ctx.font = `900 100px ${FONT}`; const w = ctx.measureText(t).width; ctx.restore(); return (w * size) / 100; };
      const lay = logoLayout(W, 48, top - 6, measure);
      const room = H - below, y0 = room > 80 ? below + room * 0.42 : H - 40, amp = clamp(room * 0.12, 6, 22);
      const T = clamp(Math.round(W * 0.1), 28, 44);
      intro = { key, lay, logo: bakeLogo(W, lay, dpr), bg: bakeIntro(W, H, y0, amp, dpr), y0, amp, T, puffs: [], puffAt: 0, t0: performance.now() };
    }
    intro.tiles = bakeM3(intro.T, dpr, decoded ? heads : null);
    return intro;
  }
  function drawIntro(now) {
    const { ctx, W } = g, I = introScene(), t = (now - I.t0) / 1000, T = I.T, gap = T * 0.98, cycle = W + T * 9;
    ctx.clearRect(0, 0, W, g.H);
    ctx.drawImage(I.bg, 0, 0, W, g.H);
    const at = (i) => { const x = (((t * 46 + W * 0.62 - i * gap) % cycle) + cycle) % cycle - T * 1.5; return paradeAt(x, W, I.y0, I.amp); };
    // steam out of the little engine
    if (now > I.puffAt) { const h = at(0); I.puffs.push({ x: h.x - T * 0.15, y: h.y - T * 0.95, t0: now }); I.puffAt = now + 360; if (I.puffs.length > 6) I.puffs.shift(); }
    for (const p of I.puffs) {
      const q = (now - p.t0) / 1200;
      if (q >= 1) continue;
      ctx.globalAlpha = 0.75 * (1 - q); ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(p.x - q * 14, p.y - q * 34, 4 + q * 9, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (let i = 5; i >= 0; i--) {
      const p = at(i), hop = Math.abs(Math.sin(t * 7 + i * 0.9)) * T * 0.12;
      ctx.fillStyle = 'rgba(90,60,30,.16)'; ctx.beginPath(); ctx.ellipse(p.x, p.y + T * 0.42, T * 0.38, T * 0.1, 0, 0, 7); ctx.fill();
      if (i === 0) {
        if (!drawFace(ctx, g.face, p.x, p.y - hop - T * 0.08, T * 0.6, true)) { ctx.fillStyle = g.color; ctx.beginPath(); ctx.arc(p.x, p.y - hop, T * 0.55, 0, 7); ctx.fill(); }
        continue;
      }
      ctx.save(); ctx.translate(p.x, p.y - hop); ctx.rotate(p.a * 0.6 + Math.sin(t * 7 + i) * 0.08);
      ctx.drawImage(I.tiles.happy[(i - 1) % I.tiles.happy.length], -T / 2, -T / 2, T, T);
      ctx.restore();
    }
    const bob = Math.sin(now / 700) * 2.5;
    ctx.drawImage(I.logo.c, 0, I.logo.top + bob, W, I.logo.h);
    for (const [i, l] of I.lay.lines.entries()) { // a twinkle at the logo's ends
      const w = Math.min(W - 28, l.t.length * l.size * 0.68), tw = 0.5 + 0.5 * Math.sin(now / 260 + i * 2);
      ctx.globalAlpha = tw; sparkle(ctx, W / 2 + (i % 2 ? 1 : -1) * (w / 2 + 2), l.y - l.size * 0.45 + bob, 5 + tw * 4, '#fff6c8', now / 900);
    }
    ctx.globalAlpha = 1;
  }

  function syncVis(dt) {
    const sp = s.phase === 'exit' ? EXIT_SPEED : speed(s);
    for (let j = 0; j < vis.length; j++) {
      const gap = vis[j] - j, rate = Math.abs(gap) > 1.05 ? Math.max(sp, Math.abs(gap) * 9) : sp;
      vis[j] = Math.abs(gap) <= rate * dt ? j : vis[j] - Math.sign(gap) * rate * dt;
    }
    while (vis.length < s.train.length + 1) vis.push(vis.length); // never short of a picture (a late frame)
    vis.length = s.train.length + 1;
  }

  function hud() {
    if (shown < s.score) shown = Math.min(s.score, shown + Math.max(1, Math.ceil((s.score - shown) * 0.15)));
    const left = Math.ceil(timeLeft(s));
    g.hudL.textContent = `🚂 ${shown}${s.streak >= 3 ? `  🔥${s.streak}` : ''}`;
    g.hudR.textContent = `⏱ ${left}`;
    g.hudR.classList.toggle('hurry', running && left <= 10 && left > 0 && !finished);
  }

  function frame(ts) {
    if (g.isStopped()) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    const now = performance.now(), L = layout();
    if (!finished) {
      const ev = advance(s, dt);
      for (const e of ev) onEvent(e, L, now);
      if (s.phase === 'play') g.clock(timeLeft(s));
    }
    syncVis(dt);
    draw(dt, now);
    hud();
    if (finishAt && now >= finishAt && !finished) {
      finished = true;
      g.finish(s.score, s.win ? { whistle: false, after: 0.15 } : {});
      return;
    }
    requestAnimationFrame(frame);
  }

  if (typeof location !== 'undefined' && /[?&]dev\b/.test(location.search)) { // DEV: a check reads the rules' state and plays
    globalThis.__snake = {
      state: () => s, log, layout, turn: (d) => wantTurn(d),
      api: { COLS, ROWS, DOOR_C, DIRS, OPP, DURATION, lookAhead, dist, speed, turn, newGame, advance },
      load(seed, room = 0) { s = newGame(seed, { room }); vis = [0]; floor = null; kitFx = new Map(); pops = []; },
    };
  }

  return {
    preview() {
      g.hudL.textContent = '🚂 0'; g.hudR.textContent = `⏱ ${DURATION}`;
      const loop = () => { if (running || g.isStopped()) { intro = null; return; } drawIntro(performance.now()); requestAnimationFrame(loop); };
      loop();
    },
    start() {
      running = true; last = performance.now(); intro = null;
      openAt = last; // the room opens round her, the kittens pop in
      for (const k of s.kittens) kitFx.set(k.id, { born: last + 150 + rnd(0, 300) });
      note(s.room.note, '#3a86ff', 3400);
      requestAnimationFrame(frame);
    },
  };
}
