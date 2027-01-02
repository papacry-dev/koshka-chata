// «Котики на пледе»: the plaid of public/lab/blocks.js without the DOM, so test/lab-blocks.test.js plays it in node.
// 8×8 cells row by row from the top left: i = row * SIZE + col. A cell is null (free), a kitten { id, fur } or a box
// { id, box: hits left, fur } with a kitten inside. Three figures wait in the tray and go anywhere they fit, as they come
// (no turning); the next three come when all three are down. Every full row and column empties at once: its kittens jump out.
// What is ours: the clock starts at START_SEC and every new level adds LEVEL_SEC, so good play plays longer; a fish on the
// plaid gives the clock FISH_SEC when a line through it empties; at a new level boxes drop and
// each opens after BOX_HITS lines through it; clears at least every GRACE moves make a streak that multiplies the points,
// and every YARN_EVERY-th clear of it gives the cat a ball of yarn that empties its row and its column wherever it lands.
// Nothing fits: the cat shakes out a new tray and the clock pays STUCK_SEC. Every random choice comes from the board's own
// generator: the same seed, the same game.

export const SIZE = 8, N = SIZE * SIZE, FURS = 5;
const FULL = (1 << SIZE) - 1;

/** The clock: START_SEC at the start, a new level LEVEL_SEC, a fish and an emptied plaid add, a stuck tray takes (the game counts the seconds). */
export const START_SEC = 60, LEVEL_SEC = 20, FISH_SEC = 4, PERFECT_SEC = 5, STUCK_SEC = 5;
/** A streak waits GRACE moves for its next clear; its multiplier stops at MULT_MAX; every YARN_EVERY-th clear of it: a ball. */
export const GRACE = 3, MULT_MAX = 5, YARN_EVERY = 4;
/** A box opens after BOX_HITS lines through it (one a move); its kitten and an emptied plaid are bonuses on top. */
export const BOX_HITS = 2, BOX_PTS = 50, PERFECT_PTS = 300;
/** A kitten put down is a point; n lines at once 10·(1+2+…+n): 10, 30, 60, 100, all × the streak's multiplier. */
export const linePoints = (n) => (10 * n * (n + 1)) / 2;
/** Lines for level L: 0, 3, 7, 12, 18, 25, then 35, 48, 64, 83, … (a level takes 3, 4, 5, 6, 7 lines, from level 6 on three
 *  more each: 10, 13, 16…, so the LEVEL_SEC of a level costs more and more lines and even a fast game ends). */
export const levelLines = (L) => ((L - 1) * (L + 4)) / 2 + (L > 6 ? (L - 6) * (L - 5) : 0);
export const levelOf = (lines) => { let L = 1; while (levelLines(L + 1) <= lines) L++; return L; };
/** Boxes that drop on the plaid as level L begins. */
export const boxesAt = (L) => (L < 2 ? 0 : Math.min(3, L - 1));

// The figures: families of forms as they come, and how often each family comes at levels 1..5 (the 5th for every level on).
// A family's weight is shared by its forms.
const FAMILIES = [
  { id: 'dot', w: [3, 2, 1.5, 1, 1], forms: [['#']] },
  { id: 'i2', w: [4, 3, 2, 1.5, 1.5], forms: [['##'], ['#', '#']] },
  { id: 'i3', w: [4, 3.5, 3, 2.5, 2], forms: [['###'], ['#', '#', '#']] },
  { id: 'c3', w: [4, 3, 2.5, 2, 2], forms: [['##', '#.'], ['##', '.#'], ['#.', '##'], ['.#', '##']] },
  { id: 'o4', w: [3, 3, 3, 3, 3], forms: [['##', '##']] },
  { id: 'i4', w: [2, 3, 3, 3, 3], forms: [['####'], ['#', '#', '#', '#']] },
  { id: 'l4', w: [0, 3, 3, 3, 3], forms: [['#.', '#.', '##'], ['.#', '.#', '##'], ['##', '#.', '#.'], ['##', '.#', '.#'], ['###', '#..'], ['###', '..#'], ['#..', '###'], ['..#', '###']] },
  { id: 't4', w: [0, 2, 2.5, 2.5, 2.5], forms: [['###', '.#.'], ['.#.', '###'], ['#.', '##', '#.'], ['.#', '##', '.#']] },
  { id: 's4', w: [0, 1.5, 2, 2.5, 2.5], forms: [['.##', '##.'], ['##.', '.##'], ['#.', '##', '.#'], ['.#', '##', '#.']] },
  { id: 'i5', w: [0, 0, 2, 2.5, 3], forms: [['#####'], ['#', '#', '#', '#', '#']] },
  { id: 'v5', w: [0, 0, 2, 2.5, 3], forms: [['###', '#..', '#..'], ['###', '..#', '..#'], ['#..', '#..', '###'], ['..#', '..#', '###']] },
  { id: 'r6', w: [0, 0, 1.5, 2, 2.5], forms: [['###', '###'], ['##', '##', '##']] },
  { id: 'o9', w: [0, 0, 0, 1.5, 2], forms: [['###', '###', '###']] },
];
/** Every form by its key ('l4.5'): h × w, its cells [[row, col]] from its top left, a bit mask per row. */
export const SHAPES = {};
for (const f of FAMILIES) {
  f.forms.forEach((lines, k) => {
    const key = f.forms.length > 1 ? `${f.id}.${k}` : f.id, cells = [];
    lines.forEach((line, r) => [...line].forEach((ch, c) => { if (ch === '#') cells.push([r, c]); }));
    const masks = lines.map((line) => [...line].reduce((m, ch, c) => (ch === '#' ? m | (1 << c) : m), 0));
    SHAPES[key] = { key, family: f.id, h: lines.length, w: lines[0].length, n: cells.length, cells, masks };
  });
}
/** [key, weight] of every form that comes at level L. */
export const pool = (L) => FAMILIES.flatMap((f) => {
  const w = f.w[Math.min(5, Math.max(1, L)) - 1] / f.forms.length;
  return w > 0 ? f.forms.map((_, k) => [f.forms.length > 1 ? `${f.id}.${k}` : f.id, w]) : [];
});
const POOLS = [1, 2, 3, 4, 5].map(pool);
/** How many trays a new tray tries for one whose three figures all go down, one after another (levels 1..5 on). */
const TRIES = [40, 30, 14, 8, 5];
/** The chance that one figure of a new tray can empty a line at once (levels 1..5 on). */
const HELP = [0.5, 0.4, 0.3, 0.22, 0.15];

/** mulberry32 on the board's own state. */
export function random(b) {
  b.s = (b.s + 0x6d2b79f5) >>> 0;
  let t = b.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (b, n) => Math.floor(random(b) * n);
function pickFrom(b, list) {
  let x = random(b) * list.reduce((a, [, w]) => a + w, 0);
  for (const [key, w] of list) if ((x -= w) < 0) return key;
  return list[list.length - 1][0];
}
function shuffled(b, list) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = pick(b, i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

// ---- the plaid as bit masks: a row a number, bit c for column c
/** Filled cells (kittens and boxes), a mask per row. */
export function masks(b) {
  const m = new Array(SIZE).fill(0);
  b.cells.forEach((x, i) => { if (x) m[Math.floor(i / SIZE)] |= 1 << (i % SIZE); });
  return m;
}
/** Boxes that stay after the next line through them. */
function keeps(b) {
  const m = new Array(SIZE).fill(0);
  b.cells.forEach((x, i) => { if (x?.box > 1) m[Math.floor(i / SIZE)] |= 1 << (i % SIZE); });
  return m;
}
const fitsAt = (m, s, r, c) => {
  if (r < 0 || c < 0 || r + s.h > SIZE || c + s.w > SIZE) return false;
  for (let k = 0; k < s.h; k++) if (m[r + k] & (s.masks[k] << c)) return false;
  return true;
};
function fitsSomewhere(m, s) {
  for (let r = 0; r + s.h <= SIZE; r++) for (let c = 0; c + s.w <= SIZE; c++) if (fitsAt(m, s, r, c)) return true;
  return false;
}
const put = (m, s, r, c) => { const n = m.slice(); for (let k = 0; k < s.h; k++) n[r + k] |= s.masks[k] << c; return n; };
/** The full rows and columns of a mask. */
function fullOf(m) {
  const rows = [], cols = [];
  let all = FULL;
  for (let r = 0; r < SIZE; r++) { if (m[r] === FULL) rows.push(r); all &= m[r]; }
  for (let c = 0; c < SIZE; c++) if (all & (1 << c)) cols.push(c);
  return { rows, cols };
}
function cleared(m, keep) {
  const { rows, cols } = fullOf(m);
  if (!rows.length && !cols.length) return m;
  const colMask = cols.reduce((a, c) => a | (1 << c), 0);
  return m.map((x, r) => ((rows.includes(r) ? 0 : x & ~colMask) | (keep[r] & x)));
}

/** Do these figures all go down, one after another in some order, lines emptying between? budget.n: places to try at most. */
function solvable(m, keep, shapes, budget) {
  const orders = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].slice(0, shapes.length === 3 ? 6 : 1);
  const seen = new Set();
  for (const o of orders) {
    const list = o.map((k) => shapes[k]), id = list.map((s) => s.key).join();
    if (seen.has(id)) continue;
    seen.add(id);
    if (down(m, keep, list, 0, budget)) return true;
    if (budget.n <= 0) return false;
  }
  return false;
}
function down(m, keep, list, k, budget) {
  const s = list[k];
  if (k === list.length - 1) return fitsSomewhere(m, s);
  for (let r = 0; r + s.h <= SIZE; r++) for (let c = 0; c + s.w <= SIZE; c++) {
    if (!fitsAt(m, s, r, c)) continue;
    if (--budget.n < 0) return false;
    if (down(cleared(put(m, s, r, c), keep), keep, list, k + 1, budget)) return true;
  }
  return false;
}
/** Forms of the pool that would empty a line somewhere right now. */
function helpers(m, list) {
  const out = [];
  for (const [key] of list) {
    const s = SHAPES[key];
    search: for (let r = 0; r + s.h <= SIZE; r++) for (let c = 0; c + s.w <= SIZE; c++) {
      if (!fitsAt(m, s, r, c)) continue;
      const f = fullOf(put(m, s, r, c));
      if (f.rows.length || f.cols.length) { out.push([key, 1]); break search; }
    }
  }
  return out;
}

// ---- the game
/** A new game: an empty plaid, a fish on it and the first tray. */
export function newGame(seed = Math.floor(Math.random() * 2 ** 32)) {
  const b = blank(seed);
  deal(b);
  return b;
}
function blank(seed) {
  return {
    s: seed >>> 0, ids: 0, cells: new Array(N).fill(null), tray: [null, null, null], fish: -1, yarn: false,
    score: 0, lines: 0, level: 1, streak: 0, grace: 0, best: 0, seconds: 0,
    placed: 0, trays: 0, fishes: 0, freed: 0, perfects: 0, stucks: 0,
  };
}

/**
 * Three new figures of three different furs. A tray tries to be one whose three all go down (the more often the lower the
 * level), sometimes with a figure that empties a line at once; one that fits at all is the least. A rescue tray (after a
 * stuck one) is of level 1's small figures, each of which fits now. No fish on the plaid: one comes with the tray.
 */
function deal(b, rescue = false) {
  const L = Math.min(5, b.level) - 1, m = masks(b), keep = keeps(b), budget = { n: 30000 };
  let list = rescue ? POOLS[0].filter(([key]) => fitsSomewhere(m, SHAPES[key])) : POOLS[L];
  if (!list.length) list = [['dot', 1]];
  let got = null, some = null, help = null;
  for (let t = 0; t < (rescue ? 60 : TRIES[L]) && budget.n > 0; t++) {
    const keys = [0, 1, 2].map(() => pickFrom(b, list));
    if (random(b) < (rescue ? 1 : HELP[L])) {
      help ||= helpers(m, list);
      if (help.length) keys[pick(b, 3)] = pickFrom(b, help);
    }
    const shapes = keys.map((k) => SHAPES[k]);
    if (solvable(m, keep, shapes, budget)) { got = keys; break; }
    if (!some && shapes.some((s) => fitsSomewhere(m, s))) some = keys;
  }
  got ||= some || ['dot', 'dot', 'dot']; // a free cell is always there: a full line never stays
  const furs = shuffled(b, [0, 1, 2, 3, 4]);
  b.tray = got.map((shape, k) => ({ id: ++b.ids, shape, fur: furs[k] }));
  b.trays++;
  if (b.fish < 0) {
    const free = b.cells.map((x, i) => (x ? -1 : i)).filter((i) => i >= 0);
    if (free.length) b.fish = free[pick(b, free.length)];
  }
}

export const fits = (b, key, r, c) => !!SHAPES[key] && fitsAt(masks(b), SHAPES[key], r, c);
/** Every [row, col] where a form fits now. */
export function spots(b, key) {
  const m = masks(b), s = SHAPES[key], out = [];
  for (let r = 0; r + s.h <= SIZE; r++) for (let c = 0; c + s.w <= SIZE; c++) if (fitsAt(m, s, r, c)) out.push([r, c]);
  return out;
}
/** Can this figure of the tray go anywhere? */
export const usable = (b, slot) => !!b.tray[slot] && fitsSomewhere(masks(b), SHAPES[b.tray[slot].shape]);
/** The rows and columns a figure would empty there (the yarn: its row and its column). */
export function preview(b, slot, r, c) {
  if (slot < 0) return { rows: [r], cols: [c] };
  const s = SHAPES[b.tray[slot]?.shape];
  if (!s || !fitsAt(masks(b), s, r, c)) return { rows: [], cols: [] };
  return fullOf(put(masks(b), s, r, c));
}
/** Nothing in the tray fits and the cat has no yarn. */
export function stuck(b) {
  if (b.yarn) return false;
  const m = masks(b);
  return !b.tray.some((p) => p && fitsSomewhere(m, SHAPES[p.shape]));
}

/**
 * Puts figure `slot` with its top left at (r, c). Returns what happened, for the pictures, or null when it does not fit:
 * { cells, rows, cols, lines, jumped: [{ i, id, fur }], boxes: [{ i, id, fur, left }], fish: { i } | null, points, placePts,
 *   linePts, mult, bonus, seconds, perfect, streak, grace, broke, voice, level: { from, to } | null, dropped, yarnGot,
 *   dealt: the new tray | null, fishNew: the new fish's cell | -1, stuck }.
 */
export function place(b, slot, r, c) {
  const p = b.tray[slot];
  if (!p || !fits(b, p.shape, r, c)) return null;
  const cells = SHAPES[p.shape].cells.map(([dr, dc]) => (r + dr) * SIZE + c + dc);
  for (const i of cells) b.cells[i] = { id: ++b.ids, fur: p.fur };
  b.tray[slot] = null;
  b.placed++;
  const ev = { slot, piece: p, r, c, cells, ...settle(b, fullOf(masks(b)), cells.length) };
  return after(b, ev, b.tray.every((x) => !x));
}
/** The cat's ball of yarn thrown at (r, c), on anything: its row and its column empty whatever is in them. */
export function throwYarn(b, r, c) {
  if (!b.yarn || !(r >= 0 && r < SIZE && c >= 0 && c < SIZE)) return null;
  b.yarn = false;
  b.placed++;
  return after(b, { slot: -1, piece: null, r, c, cells: [], yarn: true, ...settle(b, { rows: [r], cols: [c] }, 0) }, false);
}
function after(b, ev, empty) {
  const fish = b.fish;
  ev.dealt = null;
  if (empty) { deal(b); ev.dealt = b.tray.map((x) => ({ ...x })); }
  ev.fishNew = b.fish !== fish ? b.fish : -1;
  ev.stuck = stuck(b);
  return ev;
}

/** Empties the lines; counts the points, the streak, the fish, the boxes, the level. */
function settle(b, { rows, cols }, placePts) {
  const n = rows.length + cols.length, hit = new Set();
  for (const r of rows) for (let c = 0; c < SIZE; c++) hit.add(r * SIZE + c);
  for (const c of cols) for (let r = 0; r < SIZE; r++) hit.add(r * SIZE + c);
  const ev = { rows, cols, lines: n, jumped: [], boxes: [], fish: null, placePts, linePts: 0, mult: 0, bonus: 0, seconds: 0,
    perfect: false, broke: 0, level: null, dropped: [], yarnGot: false };
  if (n) {
    b.streak++; b.grace = GRACE; b.best = Math.max(b.best, b.streak);
    for (const i of [...hit].sort((x, y) => x - y)) {
      const x = b.cells[i];
      if (!x) continue;
      if (x.box) { // a line through a box: one hit a move; the last lets its kitten out
        x.box--;
        ev.boxes.push({ i, id: x.id, fur: x.fur, left: x.box });
        if (x.box <= 0) { b.cells[i] = null; ev.bonus += BOX_PTS; b.freed++; }
      } else { ev.jumped.push({ i, id: x.id, fur: x.fur }); b.cells[i] = null; }
    }
    if (b.fish >= 0 && hit.has(b.fish)) { ev.fish = { i: b.fish }; ev.seconds += FISH_SEC; b.fish = -1; b.fishes++; }
    ev.mult = Math.min(MULT_MAX, b.streak);
    ev.linePts = linePoints(n) * ev.mult;
    b.lines += n;
    if (b.cells.every((x) => !x)) { ev.perfect = true; ev.bonus += PERFECT_PTS; ev.seconds += PERFECT_SEC; b.perfects++; }
    if (b.streak % YARN_EVERY === 0 && !b.yarn) { b.yarn = true; ev.yarnGot = true; }
    const L = levelOf(b.lines);
    if (L > b.level) {
      ev.level = { from: b.level, to: L, sec: LEVEL_SEC * (L - b.level) };
      ev.seconds += ev.level.sec; b.level = L; ev.dropped = dropBoxes(b, boxesAt(L));
    }
  } else if (b.streak) {
    b.grace--;
    if (b.grace <= 0) { ev.broke = b.streak; b.streak = 0; b.grace = 0; }
  }
  ev.points = placePts + ev.linePts + ev.bonus;
  b.score += ev.points;
  b.seconds += ev.seconds;
  ev.streak = b.streak; ev.grace = b.grace;
  ev.voice = n ? b.streak + n - 1 : 0; // how big it sounds: the streak, one step more for every line over one
  return ev;
}

/** Boxes with a kitten inside drop on free cells: never on the fish, never filling a line, never leaving the tray stuck. */
function dropBoxes(b, count) {
  const out = [];
  for (let k = 0; k < count; k++) {
    const m = masks(b);
    const free = shuffled(b, b.cells.map((x, i) => (x || i === b.fish ? -1 : i)).filter((i) => i >= 0));
    const ok = free.find((i) => {
      const mm = m.slice();
      mm[Math.floor(i / SIZE)] |= 1 << (i % SIZE);
      const f = fullOf(mm);
      if (f.rows.length || f.cols.length) return false;
      const left = b.tray.filter(Boolean);
      return !left.length || left.some((p) => fitsSomewhere(mm, SHAPES[p.shape]));
    });
    if (ok === undefined) break;
    b.cells[ok] = { id: ++b.ids, box: BOX_HITS, fur: pick(b, FURS) };
    out.push({ i: ok, id: b.cells[ok].id, fur: b.cells[ok].fur });
  }
  return out;
}

/** Nothing fits: the cat shakes the tray out (the streak is over, the clock pays STUCK_SEC) and small figures come. */
export function unstick(b) {
  const lost = b.tray.filter(Boolean);
  b.streak = 0; b.grace = 0; b.seconds -= STUCK_SEC; b.stucks++;
  b.tray = [null, null, null];
  const fish = b.fish;
  deal(b, true);
  return { lost, seconds: -STUCK_SEC, dealt: b.tray.map((x) => ({ ...x })), fishNew: b.fish !== fish ? b.fish : -1 };
}

// ---- for tests and the DEV hook
/**
 * A board from rows of 8: '.' free, '0'–'4' a kitten of that fur, 'B' a box (two hits), 'b' a box with one hit left,
 * '~' the fish on a free cell. o: { seed, tray: [form keys or null], fish (a cell under a kitten), yarn, level, lines, streak, grace }.
 */
export function boardFrom(rows, o = {}) {
  const b = blank(o.seed ?? 7);
  rows.forEach((line, r) => [...line].forEach((ch, c) => {
    const i = r * SIZE + c;
    if (/[0-4]/.test(ch)) b.cells[i] = { id: ++b.ids, fur: Number(ch) };
    else if (ch === 'B' || ch === 'b') b.cells[i] = { id: ++b.ids, box: ch === 'B' ? BOX_HITS : 1, fur: 0 };
    else if (ch === '~') b.fish = i;
  }));
  if (o.fish !== undefined) b.fish = o.fish;
  for (const k of ['yarn', 'level', 'lines', 'streak', 'grace']) if (o[k] !== undefined) b[k] = o[k];
  b.tray = (o.tray || [null, null, null]).map((shape, k) => (shape ? { id: ++b.ids, shape, fur: k } : null));
  return b;
}
/** The plaid as rows of 8, as boardFrom reads them. */
export const boardRows = (b) => Array.from({ length: SIZE }, (_, r) => b.cells.slice(r * SIZE, r * SIZE + SIZE)
  .map((x, c) => (x ? (x.box ? (x.box > 1 ? 'B' : 'b') : String(x.fur)) : r * SIZE + c === b.fish ? '~' : '.')).join(''));
