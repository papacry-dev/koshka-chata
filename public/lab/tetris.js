// «Котопад», a game of «🧪 Лаборатория» (public/lab.js; the owner, 1.01: «кошачий тетрис… механика чуть лучше, чем в обычном»).
// Shapes of four cats fall into a cardboard box, a full row leaves. Kept from the classic: the seven shapes dealt from a bag of
// seven, the next three on the shelf, a spare one in the basket («запас»), the shadow of where a piece lands, turns that push
// off a wall (SRS kicks), half a second on the ground before a piece sets (15 moves at most). Its own: the cats come in five
// furs, four pieces of a litter in a row, and a row of one fur counts thrice («мурр-линия»); a sleepy cat is liquid and flows
// into the pits under it; a ball of yarn in a cleared row takes every cat of its fur after it, the rest lie down where they
// were (and more rows may go: a cascade). The game is a row of rounds of 60 s (the owner, 2.01: «следующий раунд быстрее, потом
// ещё быстрее»): the speed keeps within a round, each round has its goal in rows (5, then +2); met, the seconds left pay and the
// next round falls faster on the same box; the minute out without it, the game is over. Points × the round. A full box does not
// end the game, the top half of the cats run away. The box below has no DOM (test/lab-tetris.test.js plays it in node); play(g) draws it, takes the finger.

import { catHeadSVG } from '../pet.js';

// ================================================================ the box, no DOM
export const COLS = 9, ROWS = 16, N = COLS * ROWS;
/** A round is ROUND_SEC s; its goal is GOAL.first rows, GOAL.step more each next one; met, every whole second left pays BONUS_PTS ×
 *  the round («за скорость»), and ROUND_PAUSE s of a banner lead into the next one. */
export const ROUND_SEC = 60, GOAL = { first: 5, step: 2 }, BONUS_PTS = 2, ROUND_PAUSE = 1.8;
/** Seconds a row in rounds 1..8 (later ones stay at the last): a piece crosses the empty box in 13 s at first, 2 s in round 8. */
export const FALL = [0.8, 0.64, 0.5, 0.39, 0.3, 0.23, 0.17, 0.12];
/** On the ground a piece waits LOCK_DELAY s before it sets; a move or a turn there starts the wait over, MAX_RESETS times. */
export const LOCK_DELAY = 0.5, MAX_RESETS = 15;
/** The shelf shows QUEUE pieces; a litter is LITTER pieces of one fur in a row, the next litter of another fur. */
export const QUEUE = 3, FURS = 5, LITTER = 4;
/** Points of rows gone at once: 1, 2, 3, 4 (a «котопад»); more come only in a cascade, +30 each. Everything × the round. */
export const LINE_PTS = [0, 10, 30, 50, 80];
/** A streak of pieces that each clear a row: +5 × (streak − 1); a cat that runs after a ball: +2; an empty box: +100. */
export const COMBO_PTS = 5, RUN_PTS = 2, PERFECT_PTS = 100;
/** A row of one fur makes its wave ×3 (two such rows ×9, more are not counted). */
export const MURR_X = 3, MURR_MAX = 2;
/** How often a piece is sleepy or has a ball: from the `from`-th piece, more than `gap` pieces after the last, with chance p. */
export const SLEEPY = { p: 0.14, from: 5, gap: 5 }, YARN = { p: 0.12, from: 7, gap: 7 };
export const TYPES = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];
const BOX = { I: 4, O: 2, T: 3, S: 3, Z: 3, J: 3, L: 3 };
const SPAWN = { // [row, col] in the piece's box, flat side down as the classic deals them
  I: [[1, 0], [1, 1], [1, 2], [1, 3]], O: [[0, 0], [0, 1], [1, 0], [1, 1]], T: [[0, 1], [1, 0], [1, 1], [1, 2]],
  S: [[0, 1], [0, 2], [1, 0], [1, 1]], Z: [[0, 0], [0, 1], [1, 1], [1, 2]], J: [[0, 0], [1, 0], [1, 1], [1, 2]], L: [[0, 2], [1, 0], [1, 1], [1, 2]],
};
const SPAWN_X = { I: 2, O: 3, T: 3, S: 3, Z: 3, J: 3, L: 3 };
/** The four turns of each shape, clockwise. A cell keeps its place in the list, so a ball of yarn turns with its cat. */
export const SHAPES = Object.fromEntries(TYPES.map((t) => {
  const turns = [SPAWN[t]];
  for (let i = 1; i < 4; i++) turns.push(turns[i - 1].map(([r, c]) => [c, BOX[t] - 1 - r]));
  return [t, turns];
}));
// SRS wall kicks as the guideline writes them (x to the right, y up): the first shift that fits wins; O turns in its place
const KICKS = {
  '01': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]], '10': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]],
  '12': [[0, 0], [1, 0], [1, -1], [0, 2], [1, 2]], '21': [[0, 0], [-1, 0], [-1, 1], [0, -2], [-1, -2]],
  '23': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]], '32': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]],
  '30': [[0, 0], [-1, 0], [-1, -1], [0, 2], [-1, 2]], '03': [[0, 0], [1, 0], [1, 1], [0, -2], [1, -2]],
};
const KICKS_I = {
  '01': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]], '10': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]],
  '12': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]], '21': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]],
  '23': [[0, 0], [2, 0], [-1, 0], [2, 1], [-1, -2]], '32': [[0, 0], [-2, 0], [1, 0], [-2, -1], [1, 2]],
  '30': [[0, 0], [1, 0], [-2, 0], [1, -2], [-2, 1]], '03': [[0, 0], [-1, 0], [2, 0], [-1, 2], [2, -1]],
};

export const fallSec = (round) => FALL[clamp(Math.floor(round) || 1, 1, FALL.length) - 1];
/** Rows to clear in round r. */
export const roundGoal = (r) => GOAL.first + GOAL.step * (Math.max(1, r) - 1);
/** The points of the seconds left when the goal of round r is met. */
export const speedBonus = (left, r) => Math.floor(Math.max(0, left)) * BONUS_PTS * r;
/** The goal met with `left` s on the clock: they pay, the next round starts from zero rows. Returns the bonus. */
export function nextRound(st, left) {
  const bonus = speedBonus(left, st.round);
  st.score += bonus; st.bonus += bonus; st.rounds++; st.round++; st.roundLines = 0;
  return bonus;
}
/** Points of n rows at once, before the round and the doubles. */
export const linePts = (n) => (n <= 4 ? LINE_PTS[Math.max(0, n)] : LINE_PTS[4] + 30 * (n - 4));
/** The multiplier of a wave with m rows of one fur. */
export const murrX = (m) => MURR_X ** Math.min(MURR_MAX, m);

/** mulberry32 on the game's own state: the same seed, the same game. */
export function random(st) {
  st.s = (st.s + 0x6d2b79f5) >>> 0;
  let t = st.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (st, n) => Math.floor(random(st) * n);

export function newGame(seed = Math.floor(Math.random() * 2 ** 32)) {
  const st = {
    s: seed >>> 0, ids: 0, cells: new Array(N).fill(null), bag: [], queue: [], fur: -1, litter: 0, dealt: 0, sinceSleepy: 0, sinceYarn: 0,
    piece: null, hold: null, held: false, round: 1, roundLines: 0, rounds: 0, bonus: 0, fall: 0, lockT: 0, resets: 0, lowest: 0,
    score: 0, lines: 0, combo: 0, b2b: false, pieces: 0, murrs: 0, yarns: 0, scatters: 0,
  };
  while (st.queue.length < QUEUE) st.queue.push(deal(st));
  return st;
}

/** The next piece: a shape out of the bag of seven, the fur of its litter, now and then sleepy or carrying a ball of yarn. */
function deal(st) {
  if (!st.bag.length) {
    st.bag = TYPES.slice();
    for (let i = st.bag.length - 1; i > 0; i--) { const j = pick(st, i + 1); [st.bag[i], st.bag[j]] = [st.bag[j], st.bag[i]]; }
  }
  const type = st.bag.pop();
  if (st.litter <= 0) { let c; do c = pick(st, FURS); while (c === st.fur); st.fur = c; st.litter = LITTER; }
  st.litter--; st.dealt++; st.sinceSleepy++; st.sinceYarn++;
  let k = 'cat', ball = -1;
  if (st.dealt >= SLEEPY.from && st.sinceSleepy > SLEEPY.gap && random(st) < SLEEPY.p) { k = 'sleepy'; st.sinceSleepy = 0; }
  else if (st.dealt >= YARN.from && st.sinceYarn > YARN.gap && random(st) < YARN.p) { ball = pick(st, 4); st.sinceYarn = 0; }
  return { type, c: st.fur, k, ball };
}

/** The cells a piece covers: { x, y, i } (i: the cell's place in its shape). */
export const cellsOf = (p) => SHAPES[p.type][p.rot].map(([r, c], i) => ({ x: p.x + c, y: p.y + r, i }));
/** Inside the walls and over the floor, on no cat; above the box is open air. */
export const fits = (st, p) => cellsOf(p).every(({ x, y }) => x >= 0 && x < COLS && y < ROWS && (y < 0 || !st.cells[y * COLS + x]));
export const grounded = (st) => !!st.piece && !fits(st, { ...st.piece, y: st.piece.y + 1 });

function enter(st, d) {
  st.piece = { type: d.type, c: d.c, k: d.k, ball: d.ball, rot: 0, x: SPAWN_X[d.type], y: d.type === 'I' ? -1 : 0 };
  st.fall = 0; st.lockT = 0; st.resets = 0; st.lowest = st.piece.y;
  return fits(st, st.piece);
}
/** The next piece from the shelf into the box. False: the box is full there (the screen lets the top half run away). */
export function spawn(st) {
  const d = st.queue.shift();
  st.queue.push(deal(st));
  st.held = false;
  return enter(st, d);
}

function put(st, q) {
  if (!st.piece || !fits(st, q)) return false;
  st.piece = q;
  if (q.y > st.lowest) { st.lowest = q.y; st.resets = 0; } // lower than ever: the moves on the ground are counted anew
  if (st.lockT > 0 && st.resets < MAX_RESETS) { st.lockT = 0; st.resets++; }
  return true;
}
export const shift = (st, dx) => !!st.piece && put(st, { ...st.piece, x: st.piece.x + dx });
export const down = (st) => !!st.piece && put(st, { ...st.piece, y: st.piece.y + 1 });
/** Turn the piece (dir 1 clockwise, −1 back), pushed off a wall or a cat if it must be. */
export function turn(st, dir = 1) {
  const p = st.piece;
  if (!p) return false;
  const to = (p.rot + (dir > 0 ? 1 : 3)) % 4;
  const kicks = p.type === 'O' ? [[0, 0]] : (p.type === 'I' ? KICKS_I : KICKS)[`${p.rot}${to}`];
  return kicks.some(([kx, ky]) => put(st, { ...p, rot: to, x: p.x + kx, y: p.y - ky }));
}
/** How far down the piece can go. */
export function dropY(st, p = st.piece) {
  let y = p.y;
  while (fits(st, { ...p, y: y + 1 })) y++;
  return y;
}
/** Where the cats of the piece would end up: under it as it is, a sleepy one flowed down its columns. */
export function landing(st) {
  const p = st.piece;
  if (!p) return [];
  const cells = cellsOf({ ...p, y: dropY(st) });
  if (p.k !== 'sleepy') return cells;
  const taken = new Set();
  return cells.sort((a, b) => b.y - a.y).map((q) => {
    let y = q.y;
    while (y + 1 < ROWS && !st.cells[(y + 1) * COLS + q.x] && !taken.has((y + 1) * COLS + q.x)) y++;
    taken.add(y * COLS + q.x);
    return { ...q, y };
  });
}
/** Straight down and set at once (the swipe). The board's answer as lock's, with the rows it fell. */
export function slam(st) {
  if (!st.piece) return null;
  const from = st.piece.y;
  st.piece = { ...st.piece, y: dropY(st) };
  const res = lock(st);
  res.dropped = res.piece.y - from;
  return res;
}
/** The piece into the basket, the basket's (or the shelf's next) into the box; once a piece. null: not now; false: no room. */
export function hold(st) {
  if (!st.piece || st.held) return null;
  const p = st.piece, back = st.hold;
  st.hold = { type: p.type, c: p.c, k: p.k, ball: p.ball };
  st.held = true;
  if (back) return enter(st, back);
  const d = st.queue.shift();
  st.queue.push(deal(st));
  return enter(st, d);
}

/** Time passes: the piece falls a row every fallSec(round) s; on the ground it sets after LOCK_DELAY. Returns lock's answer then. */
export function tick(st, dt) {
  if (!st.piece) return null;
  if (!grounded(st)) {
    st.lockT = 0;
    st.fall += dt;
    const per = fallSec(st.round);
    while (st.fall >= per && !grounded(st)) { st.fall -= per; down(st); }
    if (!grounded(st)) return null;
    st.fall = 0;
    return null;
  }
  st.fall = 0;
  st.lockT += dt;
  return st.lockT >= LOCK_DELAY || st.resets >= MAX_RESETS ? lock(st) : null;
}

const full = (st, r) => { for (let x = 0; x < COLS; x++) if (!st.cells[r * COLS + x]) return false; return true; };
/** The fur of a row all of one fur (a ball counts as its fur), else −1. */
const oneFur = (st, r) => { const c = st.cells[r * COLS].c; for (let x = 1; x < COLS; x++) if (st.cells[r * COLS + x].c !== c) return -1; return c; };
const at = (i, cell) => ({ id: cell.id, c: cell.c, k: cell.k, col: i % COLS, row: Math.floor(i / COLS) });

/**
 * The piece sets. Its cats join the box (a sleepy one flows down first), then full rows go in waves: rows above come down;
 * a ball of yarn among them takes every cat of its fur, the rest lie down as far as they can, and that may fill more rows.
 * Returns what happened for the screen: { piece, placed, flows, waves: [{ k, rows, murr: [{ row, c }], cleared, falls, balls,
 * ran, settle, points }], lines, points, combo, comboPts, b2b, perfect, perfectPts, over, goal }. over: a cat set above the box;
 * goal: the rows of this round reached its goal (the screen ends the round).
 */
export function lock(st) {
  const p = st.piece;
  if (!p) return null;
  st.piece = null; st.pieces++;
  const res = { piece: p, placed: [], flows: [], waves: [], lines: 0, points: 0, combo: 0, comboPts: 0, b2b: false, perfect: false, perfectPts: 0, over: false, goal: false, dropped: 0 };
  for (const q of cellsOf(p)) {
    if (q.y < 0) { res.over = true; continue; } // above the box: it falls out, and the box is too full
    const cell = { id: ++st.ids, c: p.c, k: q.i === p.ball ? 'yarn' : p.k };
    st.cells[q.y * COLS + q.x] = cell;
    res.placed.push({ ...cell, col: q.x, row: q.y });
  }
  if (p.k === 'sleepy') res.flows = pour(st, res.placed);
  for (let k = 1; ; k++) { const w = wave(st, k); if (!w) break; res.waves.push(w); }
  const lv = st.round;
  res.lines = res.waves.reduce((a, w) => a + w.rows.length, 0);
  if (res.lines) {
    st.combo++;
    res.combo = st.combo;
    const hard = res.waves[0].rows.length >= 4; // a «котопад» after a «котопад» (rows of fewer between break it): ×1.5
    res.b2b = hard && st.b2b;
    st.b2b = hard;
    for (const w of res.waves) {
      w.points = linePts(w.rows.length) * lv * murrX(w.murr.length) * w.k + RUN_PTS * lv * w.ran.length;
      if (w.k === 1 && res.b2b) w.points = Math.round(w.points * 1.5);
    }
    res.comboPts = st.combo >= 2 ? COMBO_PTS * (st.combo - 1) * lv : 0;
    res.perfect = st.cells.every((c) => !c);
    res.perfectPts = res.perfect ? PERFECT_PTS * lv : 0;
  } else st.combo = 0;
  res.points = res.waves.reduce((a, w) => a + w.points, 0) + res.comboPts + res.perfectPts;
  st.score += res.points; st.lines += res.lines; st.roundLines += res.lines;
  res.goal = st.roundLines >= roundGoal(st.round);
  st.murrs += res.waves.reduce((a, w) => a + w.murr.length, 0);
  st.yarns += res.waves.reduce((a, w) => a + (w.ran.length ? 1 : 0), 0);
  return res;
}

/** A sleepy cat is liquid: each of its cats flows down its column as far as it can (the lowest first). */
function pour(st, placed) {
  const flows = [];
  for (const q of [...placed].sort((a, b) => b.row - a.row)) {
    let r = q.row;
    while (r + 1 < ROWS && !st.cells[(r + 1) * COLS + q.col]) r++;
    if (r === q.row) continue;
    st.cells[r * COLS + q.col] = st.cells[q.row * COLS + q.col];
    st.cells[q.row * COLS + q.col] = null;
    flows.push({ id: q.id, col: q.col, from: q.row, to: r });
    q.row = r;
  }
  return flows;
}

function wave(st, k) {
  const rows = [];
  for (let r = 0; r < ROWS; r++) if (full(st, r)) rows.push(r);
  if (!rows.length) return null;
  const w = { k, rows, murr: [], cleared: [], falls: [], balls: [], ran: [], settle: [], points: 0 };
  for (const r of rows) {
    const c = oneFur(st, r);
    if (c >= 0) w.murr.push({ row: r, c });
    for (let x = 0; x < COLS; x++) { const i = r * COLS + x; w.cleared.push(at(i, st.cells[i])); st.cells[i] = null; }
  }
  w.falls = collapse(st, rows);
  w.balls = w.cleared.filter((x) => x.k === 'yarn');
  const furs = new Set(w.balls.map((b) => b.c));
  if (furs.size) {
    for (let i = 0; i < N; i++) if (st.cells[i] && furs.has(st.cells[i].c)) { w.ran.push(at(i, st.cells[i])); st.cells[i] = null; }
    w.settle = settle(st);
  }
  return w;
}
/** The classic way: the rows above the cleared ones come down by as many rows as went under them. */
function collapse(st, rows) {
  const gone = new Set(rows), next = new Array(N).fill(null), falls = [];
  for (let r = ROWS - 1, to = ROWS - 1; r >= 0; r--) {
    if (gone.has(r)) continue;
    for (let x = 0; x < COLS; x++) {
      const cell = st.cells[r * COLS + x];
      if (!cell) continue;
      next[to * COLS + x] = cell;
      if (to !== r) falls.push({ id: cell.id, col: x, from: r, to });
    }
    to--;
  }
  st.cells = next;
  return falls;
}
/** After the runaways every cat lies down as far as it can, column by column. */
function settle(st) {
  const falls = [];
  for (let x = 0; x < COLS; x++) {
    for (let r = ROWS - 1, to = ROWS - 1; r >= 0; r--) {
      const cell = st.cells[r * COLS + x];
      if (!cell) continue;
      if (to !== r) { st.cells[to * COLS + x] = cell; st.cells[r * COLS + x] = null; falls.push({ id: cell.id, col: x, from: r, to }); }
      to--;
    }
  }
  return falls;
}

/** The box is full at the top: the cats of its top half run away (no points lost, the streaks start over). Returns them. */
export function scatter(st) {
  const ran = [];
  for (let i = 0; i < (ROWS / 2) * COLS; i++) if (st.cells[i]) { ran.push(at(i, st.cells[i])); st.cells[i] = null; }
  st.combo = 0; st.b2b = false; st.scatters++;
  return ran;
}

/** Rows from the floor to the highest cat (0: empty). */
export function stackHeight(cells) {
  for (let i = 0; i < N; i++) if (cells[i]) return ROWS - Math.floor(i / COLS);
  return 0;
}
/** A board scored the classic way for a bot: low, flat, without holes. */
function shape(cells, w) {
  let height = 0, holes = 0, bump = 0, prev = -1;
  for (let x = 0; x < COLS; x++) {
    let h = 0, seen = false;
    for (let r = 0; r < ROWS; r++) {
      const filled = !!cells[r * COLS + x];
      if (filled && !seen) { seen = true; h = ROWS - r; } else if (!filled && seen) holes++;
    }
    height += h;
    if (prev >= 0) bump += Math.abs(h - prev);
    prev = h;
  }
  return w.height * height + w.holes * holes + w.bump * bump;
}
/** The DEV bot's and the tests' player: every turn and column of the piece tried, the board after it sets scored the classic
 *  way (rows gone, then low, flat and without holes). Returns { rot: clockwise turns, x, value } or null. */
export function bestMove(st, w = { lines: 0.76, height: -0.51, holes: -0.36, bump: -0.18 }) {
  const p = st.piece;
  if (!p) return null;
  let best = null;
  for (let rot = 0; rot < 4; rot++) {
    for (let x = -2; x <= COLS; x++) {
      const t = { ...st, cells: st.cells.slice(), piece: { ...p }, lockT: 0 };
      let ok = true;
      for (let i = 0; i < rot && ok; i++) ok = turn(t, 1);
      while (ok && t.piece.x < x) ok = shift(t, 1);
      while (ok && t.piece.x > x) ok = shift(t, -1);
      if (!ok || t.piece.x !== x) continue;
      const res = slam(t);
      const v = w.lines * res.lines + shape(t.cells, w) + (res.over ? -100 : 0);
      if (!best || v > best.value + 1e-9) best = { rot, x, value: v };
    }
  }
  return best;
}

/** A board for a test: strings from the top, the last one the floor; «.» empty, 0–4 a cat of that fur, a–e a sleepy one, A–E a ball. */
export function loadRows(st, rows) {
  st.cells = new Array(N).fill(null);
  const top = ROWS - rows.length;
  rows.forEach((line, r) => [...line].forEach((ch, x) => {
    const i = (top + r) * COLS + x;
    if (/[0-4]/.test(ch)) st.cells[i] = { id: ++st.ids, c: Number(ch), k: 'cat' };
    else if (/[a-e]/.test(ch)) st.cells[i] = { id: ++st.ids, c: ch.charCodeAt(0) - 97, k: 'sleepy' };
    else if (/[A-E]/.test(ch)) st.cells[i] = { id: ++st.ids, c: ch.charCodeAt(0) - 65, k: 'yarn' };
  }));
  return st;
}
/** The board as such strings (test/lab-tetris.test.js). */
export const boardRows = (st) => Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, x) => {
  const c = st.cells[r * COLS + x];
  return !c ? '.' : c.k === 'yarn' ? 'ABCDE'[c.c] : c.k === 'sleepy' ? 'abcde'[c.c] : String(c.c);
}).join(''));

// ================================================================ the screen
export const def = {
  name: 'Котопад',
  emoji: '🙀',
  desc: 'Котики падают в коробку фигурами по четыре: собери ряд, и он уйдёт. Ряд одного окраса ×3, клубок уводит котиков своего окраса. Раунды по 60 секунд: собери нужные ряды, и следующий быстрее.',
  rules: [['ряд', '+10'], ['один окрас', '×3'], ['🧶 клубок', 'уводит окрас']],
  how: 'Тап — поворот, веди — сдвиг, смахни вниз — бросок',
  par: 4500, // about what a careful player makes in about 5 rounds (test/lab-tetris.test.js plays it)
};
/** Its sounds (public/sfx/, loaded with it): a soft thump into the box and a row's purr of its own, the rest the other games'. */
export const sfx = ['plop', 'murr', 'mew', 'chime', 'flip', 'swoosh', 'whoosh', 'harp', 'blub', 'powerup', 'hiss', 'fall', 'rustle', 'ding'];

const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif';
const FUR_NAMES = ['Рыжие', 'Серые', 'Чёрные', 'Белые', 'Сиамские'];
const POP = 260; // ms a cleared cat takes to go
const G = 90; // rows/s² of a fall
const fallMs = (rows) => (rows > 0 ? Math.sqrt((2 * rows) / G) * 1000 : 0);
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
const rnd = (a, b) => a + Math.random() * (b - a);
const rowsWord = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'ряд' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'ряда' : 'рядов');
const haptic = (t = 'light') => { try { globalThis.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t); } catch {} };
const hapticN = (t) => { try { globalThis.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(t); } catch {} };
const isDark = (hex) => { const n = parseInt(String(hex).slice(1, 7), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255 < 0.3; };

/** A cat of the tiles asleep: pet.js draws her open eyes in one group, here two shut lids instead (no group: she stays awake). */
export function sleepyHead(svg, dark = false) {
  const lid = dark ? '#efe6dd' : '#2b2d42';
  return svg.replace(/<g class="eyes">[\s\S]*?<\/g>/, [-20, 20].map((x) => `<path d="M${x - 10} 1 Q${x} 9 ${x + 10} 1" stroke="${lid}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`).join(''));
}

export function play(g) {
  const { kit } = g, F = kit.M3_FURS;
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const st = newGame();
  let running = false, ended = false, finished = false, busy = false, t0 = 0, last = 0, el = 0;
  // the round's clock: `left` s; frozen from the piece that met the goal until the next round starts
  let left = ROUND_SEC, frozen = false, lastNow = 0, gone = null;
  let sprites = new Map(), leaving = [], steps = [], parts = [], floaters = [], flashes = [], trails = [], rolls = [], notes = [];
  let banner = null, shake = null, shown = 0, happyUntil = 0, pawUp = 0, look = null, vis = null, spin = 0, touch = null, keyOn = false;
  const noted = new Set();
  const dev = typeof location !== 'undefined' && /[?&]dev\b/.test(location.search) ? { sounds: [] } : null;
  const sound = (id, o) => { g.sound(id, o); dev?.sounds.push({ id, t: +el.toFixed(2) }); };
  const combo = (n, id, o) => { g.combo(n, id, o); dev?.sounds.push({ id, n, t: +el.toFixed(2) }); };

  // the five furs as in «Котики в ряд» (catHeadSVG), awake, happy and asleep, decoded once
  let decoded = false, tiles = null;
  const image = (svg) => { const im = new Image(); im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`; return im; };
  const heads = F.map((f) => [false, true].map((happy) => image(catHeadSVG({ look: f.look }, { size: 240, happy }))));
  const sleepy = F.map((f) => { const im = image(sleepyHead(catHeadSVG({ look: f.look }, { size: 240 }), isDark(f.look.fur))); return [im, im]; });
  Promise.all([...heads.flat(), ...sleepy.map((x) => x[0])].map((im) => (im.decode ? im.decode() : Promise.resolve()).catch(() => {}))).then(() => {
    decoded = true; tiles = null;
    if (!running && !g.isStopped()) draw(0);
  });

  function layout() {
    const { W, H } = g;
    const top = 50, strip = clamp(Math.round(H * 0.095), 58, 84), bottom = clamp(Math.round(H * 0.05), 26, 60);
    const y0 = top + strip;
    const S = Math.max(12, Math.floor(Math.min((W - 20) / COLS, (H - y0 - bottom) / ROWS)));
    const bw = S * COLS, bh = S * ROWS, x0 = Math.round((W - bw) / 2), rim = Math.max(5, Math.round(S * 0.2));
    const m = clamp(Math.round(S * 0.36), 8, 14), cat = clamp(Math.round(strip * 0.33), 20, 27);
    const my = y0 - rim - 8 - m * 1.25; // the middle of the basket and the shelf
    const hold = { x: 8, y: my - m * 1.2, w: m * 4 + 14, h: m * 2.4 };
    const a = m * 1.1, b = m * 0.72, qx = W - 8 - (a + b * 2) * 4 - 12; // the next one bigger: it comes first
    const next = [[qx, a], [qx + a * 4 + 6, b], [qx + (a + b) * 4 + 12, b]].map(([x, s]) => ({ x, y: hold.y, w: s * 4, h: hold.h, s }));
    return { W, H, S, bw, bh, x0, y0, rim, m, cat, hold, next, step: clamp(S * 0.8, 18, 30), catY: y0 - rim * 0.5 - cat * 0.62 };
  }
  const cellXY = (L, col, row) => ({ x: L.x0 + col * L.S, y: L.y0 + row * L.S });

  function bake(S) {
    const a = kit.bakeM3(S, dpr, decoded ? heads : null), b = kit.bakeM3(S, dpr, decoded ? sleepy : null);
    return { S, decoded, cat: a.cat, happy: a.happy, sleepy: b.cat, yarn: F.map((f) => yarnTile(S, f)) };
  }
  /** A ball of yarn on its fur's tile: whose cats will follow it shows at a glance. */
  function yarnTile(S, f) {
    const c = document.createElement('canvas');
    c.width = c.height = Math.round(S * dpr);
    const x = c.getContext('2d');
    x.scale(dpr, dpr);
    const pad = S * 0.045, r = S * 0.27, h = S - 2 * pad;
    kit.roundRect(x, pad, pad + S * 0.045, h, h - S * 0.045, r); x.fillStyle = f.ring; x.globalAlpha = 0.5; x.fill(); x.globalAlpha = 1;
    const gr = x.createLinearGradient(0, pad, 0, S - pad); gr.addColorStop(0, kit.shade(f.tile, 0.5)); gr.addColorStop(1, f.tile);
    kit.roundRect(x, pad, pad, h, h - S * 0.045, r); x.fillStyle = gr; x.fill();
    const cx = S / 2, cy = S / 2, R = S * 0.3;
    x.save(); x.beginPath(); x.arc(cx, cy, R, 0, 7);
    const bg = x.createRadialGradient(cx - R * 0.35, cy - R * 0.35, R * 0.1, cx, cy, R); bg.addColorStop(0, kit.shade(f.ring, 0.45)); bg.addColorStop(1, f.ring);
    x.fillStyle = bg; x.fill(); x.clip();
    x.lineWidth = Math.max(1.2, S * 0.045); x.lineCap = 'round';
    for (let i = 0; i < 4; i++) { x.strokeStyle = i % 2 ? f.ink : kit.shade(f.ring, 0.6); x.beginPath(); x.ellipse(cx, cy, R * 1.05, R * 0.4, (i / 4) * Math.PI + 0.3, 0, 7); x.stroke(); }
    x.restore();
    x.strokeStyle = f.ink; x.lineWidth = Math.max(1, S * 0.035); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke();
    x.strokeStyle = f.ink; x.lineWidth = Math.max(1.2, S * 0.04);
    x.beginPath(); x.moveTo(cx + R * 0.7, cy + R * 0.72); x.bezierCurveTo(cx + R * 1.1, cy + R * 1.05, cx + R * 1.3, cy + R * 0.5, cx + R * 1.45, cy + R * 0.95); x.stroke();
    x.fillStyle = 'rgba(255,255,255,.8)'; x.beginPath(); x.ellipse(cx - R * 0.4, cy - R * 0.45, R * 0.2, R * 0.12, -0.6, 0, 7); x.fill();
    return c;
  }
  const tileOf = (d, i) => (d.k === 'sleepy' ? tiles.sleepy[d.c] : i === d.ball ? tiles.yarn[d.c] : tiles.cat[d.c]);

  // ---- what the board did, shown step by step (the board itself is already done)
  const later = (ms, fn) => steps.push({ at: performance.now() + ms, fn });
  const tween = (s, row, ms) => { s.tw = { r0: s.row, r1: row, t0: performance.now(), d: Math.max(1, ms) }; };
  const can = () => running && !ended && !busy && !!st.piece && !g.isStopped();
  const bannerOf = (t, c, d = 1000) => { banner = { t, c, t0: performance.now(), d }; };

  /** The board and its pictures must agree after every step: what went astray is put where the board says. */
  function sync() {
    const ids = new Set();
    st.cells.forEach((x, i) => {
      if (!x) return;
      ids.add(x.id);
      const col = i % COLS, row = Math.floor(i / COLS);
      const s = sprites.get(x.id) || { id: x.id, col, row, tw: null, land: 0 };
      Object.assign(s, { c: x.c, k: x.k, happy: false });
      if (!(s.tw && s.tw.r1 === row && s.col === col)) Object.assign(s, { col, row, tw: null });
      sprites.set(x.id, s);
    });
    for (const id of [...sprites.keys()]) if (!ids.has(id)) sprites.delete(id);
  }

  function burst(L, col, row, color) {
    if (parts.length > 360) return;
    const { x, y } = cellXY(L, col + 0.5, row + 0.5);
    for (let i = 0; i < 4; i++) {
      const a = rnd(0, Math.PI * 2), v = rnd(70, 170);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0, max: rnd(0.35, 0.6), c: i ? color : '#fff', s: rnd(2.5, 4.5), paw: false, rot: a });
    }
    if (Math.random() < 0.35) parts.push({ x, y, vx: rnd(-40, 40), vy: rnd(-130, -70), life: 0, max: 0.7, c: color, s: L.S * 0.2, paw: true, rot: rnd(-0.6, 0.6) });
  }

  /** A piece is down: its cats become the box's, then each wave of rows goes. */
  function landed(res, slammed = false) {
    busy = true;
    const now = performance.now(), p = res.piece;
    const flowed = new Map(res.flows.map((f) => [f.id, f]));
    for (const q of res.placed) {
      const f = flowed.get(q.id);
      const s = { id: q.id, c: q.c, k: q.k, col: q.col, row: f ? f.from : q.row, tw: null, land: now, happy: false };
      sprites.set(q.id, s);
      if (f) tween(s, f.to, fallMs(f.to - f.from) * 1.5);
    }
    if (p.k === 'sleepy') { sound('blub', { vol: 0.9, rate: rnd(0.78, 0.88) }); sound('plop', { vol: 0.45, rate: 0.9, delay: 0.08 }); }
    else sound('plop', { vol: slammed ? 1 : 0.7, rate: rnd(0.94, 1.08) });
    haptic(slammed ? 'medium' : 'soft');
    if (slammed) shake = { t0: now, d: 140, amp: 2.5 };
    let t = res.flows.length ? Math.max(...res.flows.map((f) => fallMs(f.to - f.from) * 1.5)) + 40 : res.waves.length ? 40 : 0;
    res.waves.forEach((w, i) => {
      later(t, () => popWave(w, res, i));
      t += POP;
      later(t, () => { for (const f of w.falls) { const s = sprites.get(f.id); if (s) tween(s, f.to, fallMs(f.to - f.from)); } });
      t += fallMs(Math.max(0, ...w.falls.map((f) => f.to - f.from))) + 40;
      if (w.ran.length) {
        later(t, () => runAfter(w));
        t += 420;
        later(t, () => {
          for (const f of w.settle) { const s = sprites.get(f.id); if (s) tween(s, f.to, fallMs(f.to - f.from)); }
          if (w.settle.length) sound('plop', { vol: 0.6, rate: 0.82 });
        });
        t += fallMs(Math.max(0, ...w.settle.map((f) => f.to - f.from))) + 60;
      }
    });
    if (res.perfect) later(t, () => { bannerOf('Пустая коробка!', '#f4a300', 1300); sound('sparkle', { vol: 0.8 }); sound('chord', { vol: 0.7, delay: 0.05 }); sound('wow', { vol: 0.75, delay: 0.12 }); hapticN('success'); });
    if (res.goal) frozen = true; // the goal is met as the piece sets: the clock stops there
    later(t, () => { busy = false; sync(); if (res.goal) roundUp(res.over); else if (res.over) topOut(); else next(); });
  }

  /** The goal of the round met: the seconds left pay, a banner, a breath, and the next round falls faster on the same box. */
  function roundUp(over) {
    busy = true; touch = null;
    const L = layout(), bonus = nextRound(st, left);
    bannerOf(`Раунд ${st.round} — быстрее!`, '#3a86ff', ROUND_PAUSE * 1000);
    if (bonus) floaters.push({ x: L.W / 2, y: L.y0 + L.bh * 0.52, t: `+${bonus} за скорость`, c: '#f08427', a: 1.6 });
    sound('powerup', { vol: 0.8, rate: 2 ** (Math.min(st.round - 2, 10) / 12) });
    sound('chord', { vol: 0.6, delay: 0.08 });
    if (bonus) { sound('ding', { vol: 0.7, delay: 0.3 }); sound('sparkle', { vol: 0.55, delay: 0.35 }); }
    hapticN('success');
    happyUntil = performance.now() + ROUND_PAUSE * 1000; pawUp = 1;
    later(ROUND_PAUSE * 1000, () => {
      busy = false; left = ROUND_SEC; frozen = false;
      if (over) topOut(); else next();
    });
  }

  function popWave(w, res, i) {
    const now = performance.now(), L = layout(), n = w.rows.length;
    for (const x of w.cleared) {
      const s = sprites.get(x.id);
      if (!s) continue;
      sprites.delete(x.id);
      Object.assign(s, { pop: now, happy: true, tw: null, col: x.col, row: x.row });
      leaving.push(s);
      burst(L, x.col, x.row, x.k === 'yarn' ? F[x.c].ink : F[x.c].ring);
    }
    const murr = new Map(w.murr.map((m) => [m.row, m.c]));
    for (const r of w.rows) flashes.push({ row: r, t0: now, c: murr.has(r) ? F[murr.get(r)].ring : null });
    const pts = w.points + (i === 0 ? res.comboPts + res.perfectPts : 0);
    const mid = (w.rows[0] + w.rows[n - 1]) / 2 + 0.5;
    floaters.push({ ...cellXY(L, COLS / 2, mid), t: `+${pts}`, c: w.murr.length ? F[w.murr[0].c].ink : n >= 4 ? '#f08427' : '#2a9d8f', a: 1.25 });
    // the banner: a «котопад» first, then a purring row, a cascade, a streak
    if (i === 0 && n >= 4) bannerOf(res.b2b ? 'Котопад подряд!' : 'КОТОПАД!', '#f08427', 1200);
    else if (w.murr.length) bannerOf(`Мурр-линия${w.murr.length > 1 ? ` ×${murrX(w.murr.length)}` : '!'}`, F[w.murr[0].c].ink, 1200);
    else if (w.k >= 2) bannerOf(`Каскад ×${w.k}`, '#8456d8', 1000);
    else if (i === 0 && res.combo >= 2) bannerOf(`Комбо ×${res.combo}`, '#2a9d8f', 900);
    if (w.murr.length) floaters.push({ ...cellXY(L, COLS / 2, mid - 1.1), t: `мурр ×${murrX(w.murr.length)}`, c: F[w.murr[0].c].ink, a: 1.15 });
    // the sound: the music box climbs with the streak (more rows and a cascade climb higher), a meow for every row going
    const step = res.combo + (n - 1) + (w.k - 1);
    combo(step, 'chime', { chord: 'self', vol: 0.8 });
    for (let j = 0; j < Math.min(n, 4); j++) sound('mew', { rate: 2 ** ([0, 4, 7, 12][j] / 12), vol: 0.5, delay: 0.04 + j * 0.07, max: 6 });
    if (i === 0 && n >= 4) { sound('harp', { vol: 0.85 }); if (res.b2b) sound('ding', { vol: 0.75, delay: 0.2 }); }
    if (w.murr.length) { sound('murr', { vol: 0.95, max: 2 }); sound('sparkle', { vol: 0.6, delay: 0.1, max: 3 }); }
    if (n >= 3 || w.murr.length || w.k >= 2) shake = { t0: now, d: n >= 4 ? 320 : 200, amp: n >= 4 ? 7 : 4 };
    if (n >= 4 || w.murr.length) hapticN('success'); else haptic('medium');
    happyUntil = now + 1300; pawUp = 1;
    look = cellXY(L, COLS / 2, mid);
  }

  /** The ball rolls out of the box and every cat of its fur runs after it. */
  function runAfter(w) {
    const now = performance.now(), L = layout();
    for (const b of w.balls) rolls.push({ col: b.col, row: b.row, c: b.c, t0: now, dir: b.col < COLS / 2 ? -1 : 1 });
    for (const x of w.ran) {
      const s = sprites.get(x.id);
      if (!s) continue;
      sprites.delete(x.id);
      const dir = w.balls.find((b) => b.c === x.c)?.col < COLS / 2 ? -1 : 1;
      Object.assign(s, { happy: true, tw: null, col: x.col, row: x.row, run: { t0: now + rnd(0, 120), vx: dir * rnd(240, 420), vy: -rnd(260, 420), spin: dir * rnd(2, 6) } });
      leaving.push(s);
    }
    const fur = w.balls[0].c;
    bannerOf(`${FUR_NAMES[fur]} — за клубком!`, F[fur].ink, 1100);
    floaters.push({ ...cellXY(L, COLS / 2, w.balls[0].row - 1.6), t: `+${RUN_PTS * st.round * w.ran.length}`, c: F[fur].ink, a: 1.2 });
    sound('rustle', { vol: 0.9 }); sound('swoosh', { vol: 0.7, delay: 0.05 });
    for (let j = 0; j < 3; j++) sound('mew', { rate: rnd(1.1, 1.5), vol: 0.45, delay: 0.1 + j * 0.09, max: 6 });
    hapticN('success');
    happyUntil = performance.now() + 1500; pawUp = 1;
  }

  /** The box is full: the cats of the top half run away, the game goes on. */
  function topOut() {
    busy = true; touch = null;
    const now = performance.now(), L = layout();
    for (const x of scatter(st)) {
      const s = sprites.get(x.id);
      if (!s) continue;
      sprites.delete(x.id);
      const dir = x.col < COLS / 2 ? -1 : 1;
      Object.assign(s, { tw: null, col: x.col, row: x.row, run: { t0: now + rnd(0, 160), vx: dir * rnd(200, 380), vy: -rnd(300, 480), spin: dir * rnd(3, 7) } });
      leaving.push(s);
    }
    bannerOf('Разбежались!', '#e63946', 1100);
    floaters.push({ x: L.W / 2 + L.cat * 1.4, y: L.catY, t: '🙀', c: '#e63946', a: 1.3 });
    sound('hiss', { vol: 0.9 }); sound('fall', { vol: 0.6, delay: 0.25 });
    hapticN('error');
    later(950, () => { busy = false; sync(); if (ended) return end(); if (st.piece && fits(st, st.piece)) entered(); else next(); });
  }

  function next() {
    if (ended) return end();
    if (st.round === 1 && !st.pieces) notes.push({ t: [`Раунд 1: собери ${roundGoal(1)} ${rowsWord(roundGoal(1))}`, `за ${ROUND_SEC} секунд`], c: '#3a86ff', t0: performance.now(), d: 3200 });
    if (!spawn(st)) return topOut();
    entered();
  }
  /** A new piece in the box: the cat pushed it off the shelf. */
  function entered() {
    const p = st.piece;
    vis = { x: p.x, y: p.y - 0.9 };
    pawUp = 1;
    const kind = p.k === 'sleepy' ? 'sleepy' : p.ball >= 0 ? 'yarn' : null;
    if (kind && !noted.has(kind)) {
      noted.add(kind);
      notes.push({ t: kind === 'sleepy' ? ['💤 Сонный кот', 'растекается по ямкам'] : ['🧶 Убери ряд с клубком:', 'котики его окраса убегут'], c: F[p.c].ink, t0: performance.now(), d: 2800 });
    }
  }
  /** The minute is out before the goal: the game is over, the box says how far it came, then the shell's whistle and sheet. */
  function end() {
    if (finished) return;
    finished = true; touch = null; happyUntil = Infinity;
    gone = { t0: performance.now() };
    sound('fall', { vol: 0.45, rate: 1.2 });
    later(1400, () => g.finish(st.score));
  }

  /** What a finger, a key or the DEV bot does to the piece. */
  function act(kind, arg) {
    if (!can()) return false;
    if (kind === 'shift') return shift(st, arg);
    if (kind === 'down') { const ok = down(st); if (ok) st.fall = 0; return ok; }
    if (kind === 'turn') {
      const ok = turn(st, arg || 1);
      if (ok) { spin = 1; sound('flip', { vol: 0.35, rate: rnd(1.1, 1.3), max: 2 }); haptic('light'); }
      return ok;
    }
    if (kind === 'slam') {
      const p = st.piece, res = slam(st);
      trails.push({ cells: cellsOf(p), rows: res.dropped, c: p.c, t0: performance.now() });
      sound('whoosh', { vol: 0.45, rate: 1.3 });
      vis = { x: res.piece.x, y: res.piece.y };
      landed(res, true);
      return true;
    }
    if (kind === 'hold') {
      const r = hold(st);
      if (r === null) return false;
      sound('swoosh', { vol: 0.6 }); haptic('light');
      if (r) entered(); else topOut();
      return true;
    }
    return false;
  }

  // ---- the finger: tap turns, a drag moves (a cell per `step` px, like a trackpad), a flick down drops, a flick up or the basket holds
  const xy = (e) => { const r = g.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const inside = (p, R, pad) => p.x >= R.x - pad && p.x <= R.x + R.w + pad && p.y >= R.y - pad && p.y <= R.y + R.h + pad;
  g.canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!running || ended || g.isStopped()) return;
    const p = xy(e), L = layout(), now = performance.now();
    if (inside(p, L.hold, 10)) { touch = null; act('hold'); return; }
    try { g.canvas.setPointerCapture(e.pointerId); } catch {}
    touch = { id: e.pointerId, x0: p.x, y0: p.y, t0: now, ax: p.x, ay: p.y, mode: null, hist: [{ x: p.x, y: p.y, t: now }] };
  });
  g.canvas.addEventListener('pointermove', (e) => {
    if (!touch || e.pointerId !== touch.id) return;
    const p = xy(e), now = performance.now(), step = layout().step;
    touch.hist.push({ x: p.x, y: p.y, t: now });
    while (touch.hist.length > 2 && now - touch.hist[0].t > 140) touch.hist.shift();
    const dx = p.x - touch.x0, dy = p.y - touch.y0;
    if (!touch.mode && Math.hypot(dx, dy) > 10) touch.mode = Math.abs(dx) > Math.abs(dy) * 0.9 ? 'h' : 'v';
    if (!can()) { touch.ax = p.x; touch.ay = p.y; return; }
    if (touch.mode === 'h') {
      while (p.x - touch.ax >= step) { if (!act('shift', 1)) { touch.ax = p.x; break; } touch.ax += step; }
      while (touch.ax - p.x >= step) { if (!act('shift', -1)) { touch.ax = p.x; break; } touch.ax -= step; }
    } else if (touch.mode === 'v') {
      while (p.y - touch.ay >= step) { if (!act('down')) { touch.ay = p.y; break; } touch.ay += step; }
    }
  });
  g.canvas.addEventListener('pointerup', (e) => {
    if (!touch || e.pointerId !== touch.id) return;
    const t = touch, now = performance.now();
    touch = null;
    // the speed of the last 0.1 s of the move (the lift itself repeats the last place); a finger that stopped first is no flick
    const end = t.hist[t.hist.length - 1], h0 = t.hist.find((q) => end.t - q.t <= 100) || t.hist[0];
    const span = Math.max(16, end.t - h0.t), vx = (end.x - h0.x) / span, vy = (end.y - h0.y) / span; // px a ms
    const dy = end.y - t.y0, fast = now - end.t < 150 && Math.abs(vy) > 0.8 && Math.abs(vy) > Math.abs(vx) * 1.6;
    if (fast && vy > 0 && dy > 34 && (t.mode !== 'h' || end.y - h0.y > 44)) act('slam');
    else if (fast && vy < 0 && dy < -34 && t.mode !== 'h') act('hold');
    else if (!t.mode && now - t.t0 < 350) act('turn', 1);
  });
  g.canvas.addEventListener('pointercancel', (e) => { if (touch && e.pointerId === touch.id) touch = null; });
  g.canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  // a keyboard (Telegram on a computer): arrows, ↑ or X turn, Z back, space drops, C or Shift holds
  const KEYS = { ArrowLeft: ['shift', -1], ArrowRight: ['shift', 1], ArrowDown: ['down'], ArrowUp: ['turn', 1], KeyX: ['turn', 1], KeyZ: ['turn', -1], Space: ['slam'], KeyC: ['hold'], ShiftLeft: ['hold'], ShiftRight: ['hold'] };
  function onKey(e) {
    if (g.isStopped()) return unbind();
    const a = KEYS[e.code];
    if (!a || !running) return;
    e.preventDefault();
    if (!e.repeat || a[0] === 'shift' || a[0] === 'down') act(...a);
  }
  function unbind() { if (keyOn) { globalThis.removeEventListener?.('keydown', onKey); keyOn = false; } }

  // ---- drawing
  function drawBox(ctx, L) {
    const { x0, y0, bw, bh, rim, S } = L;
    ctx.fillStyle = 'rgba(120,70,30,.15)'; kit.roundRect(ctx, x0 - rim, y0 - rim * 0.6 + 6, bw + rim * 2, bh + rim * 1.6, rim * 1.3); ctx.fill();
    const wall = ctx.createLinearGradient(0, y0, 0, y0 + bh);
    wall.addColorStop(0, '#e5b884'); wall.addColorStop(1, '#d09c62');
    ctx.fillStyle = wall; kit.roundRect(ctx, x0 - rim, y0 - rim * 0.6, bw + rim * 2, bh + rim * 1.6, rim * 1.3); ctx.fill();
    ctx.fillStyle = '#c38c52'; ctx.fillRect(x0 - rim * 0.55, y0 - rim * 0.6, bw + rim * 1.1, Math.max(2, rim * 0.35)); // the top edge of the cardboard
    ctx.fillStyle = '#fbf1e4'; ctx.fillRect(x0, y0, bw, bh);
    const sh = ctx.createLinearGradient(0, y0, 0, y0 + S * 1.4);
    sh.addColorStop(0, 'rgba(160,100,45,.22)'); sh.addColorStop(1, 'rgba(160,100,45,0)');
    ctx.fillStyle = sh; ctx.fillRect(x0, y0, bw, S * 1.4);
    ctx.strokeStyle = 'rgba(176,122,69,.14)'; ctx.lineWidth = 1; ctx.beginPath();
    for (let c = 1; c < COLS; c++) { ctx.moveTo(x0 + c * S + 0.5, y0); ctx.lineTo(x0 + c * S + 0.5, y0 + bh); }
    for (let r = 1; r < ROWS; r++) { ctx.moveTo(x0, y0 + r * S + 0.5); ctx.lineTo(x0 + bw, y0 + r * S + 0.5); }
    ctx.stroke();
  }

  function drawSprite(ctx, L, s, now) {
    let sc = 1, sx = 1, sy = 1, a = 1, rot = 0, ox = 0, oy = 0;
    if (s.tw) {
      const p = clamp((now - s.tw.t0) / s.tw.d, 0, 1);
      s.row = s.tw.r0 + (s.tw.r1 - s.tw.r0) * p * p;
      if (p >= 1) { s.row = s.tw.r1; s.tw = null; s.land = now; }
    }
    if (s.land) { const p = (now - s.land) / 160; if (p < 1) { const q = Math.sin(p * Math.PI) * 0.12; sx = 1 + q; sy = 1 - q; } else s.land = 0; }
    if (s.pop) {
      const p = (now - s.pop) / POP;
      if (p >= 1) return false;
      sc = p < 0.3 ? 1 + p * 0.7 : 1.21 * (1 - (p - 0.3) / 0.7); a = p < 0.5 ? 1 : 1 - (p - 0.5) / 0.5;
    }
    if (s.run) {
      const t = Math.max(0, (now - s.run.t0) / 1000);
      if (t > 1.15) return false;
      ox = s.run.vx * t; oy = s.run.vy * t + 450 * t * t; rot = s.run.spin * t; a = t < 0.75 ? 1 : 1 - (t - 0.75) / 0.4;
    }
    const S = L.S, x = L.x0 + (s.col + 0.5) * S + ox, y = L.y0 + (s.row + 0.5) * S + oy;
    const im = s.k === 'yarn' ? tiles.yarn[s.c] : s.happy ? tiles.happy[s.c] : s.k === 'sleepy' ? tiles.sleepy[s.c] : tiles.cat[s.c];
    ctx.save();
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.translate(x, y + S * 0.5 * (1 - sy)); ctx.rotate(rot); ctx.scale(sc * sx, sc * sy);
    ctx.drawImage(im, -S / 2, -S / 2, S, S);
    ctx.restore();
    return true;
  }

  function drawGhost(ctx, L) {
    const p = st.piece;
    if (!p || busy || ended) return;
    const here = new Set(cellsOf(p).map((q) => `${q.x},${q.y}`)), f = F[p.c];
    for (const q of landing(st)) {
      if (q.y < 0 || here.has(`${q.x},${q.y}`)) continue;
      const { x, y } = cellXY(L, q.x, q.y);
      ctx.globalAlpha = 0.6; ctx.strokeStyle = f.ring; ctx.lineWidth = 2; ctx.setLineDash([4, 3]);
      kit.roundRect(ctx, x + 3, y + 3, L.S - 6, L.S - 6, L.S * 0.24); ctx.stroke(); ctx.setLineDash([]);
      ctx.globalAlpha = 0.3; kit.pawPrint(ctx, x + L.S / 2, y + L.S * 0.55, L.S * 0.27, f.ring, 0);
      ctx.globalAlpha = 1;
    }
  }

  function drawPiece(ctx, L, now, dt) {
    const p = st.piece;
    if (!p || !vis) return;
    vis.x += (p.x - vis.x) * Math.min(1, dt * 30); vis.y += (p.y - vis.y) * Math.min(1, dt * 24);
    if (Math.abs(p.x - vis.x) > 3 || Math.abs(p.y - vis.y) > 4) vis = { x: p.x, y: p.y };
    spin = Math.max(0, spin - dt * 6);
    const cells = cellsOf({ ...p, x: vis.x, y: vis.y }), S = L.S;
    const lockK = st.lockT > 0 && !ended ? clamp(st.lockT / LOCK_DELAY, 0, 1) : 0;
    const cx = L.x0 + (cells.reduce((a, q) => a + q.x, 0) / 4 + 0.5) * S, cy = L.y0 + (cells.reduce((a, q) => a + q.y, 0) / 4 + 0.5) * S;
    ctx.save();
    if (spin > 0) { const s = 1 + 0.09 * Math.sin(spin * Math.PI); ctx.translate(cx, cy); ctx.scale(s, s); ctx.translate(-cx, -cy); }
    for (const q of cells) {
      const { x, y } = cellXY(L, q.x, q.y);
      ctx.drawImage(tileOf(p, q.i), x, y, S, S);
      if (lockK > 0) { ctx.globalAlpha = lockK * 0.28; ctx.fillStyle = '#fff'; kit.roundRect(ctx, x + 2, y + 2, S - 4, S - 4, S * 0.26); ctx.fill(); ctx.globalAlpha = 1; }
    }
    ctx.restore();
    if (p.k === 'sleepy') { // «z» over a sleepy piece
      const top = cells.reduce((a, q) => (q.y < a.y ? q : a));
      const { x, y } = cellXY(L, top.x + 0.75, top.y);
      ctx.save(); ctx.fillStyle = '#5a67d8'; ctx.font = `900 ${Math.round(S * 0.34)}px system-ui, sans-serif`; ctx.textAlign = 'center';
      const k = (now / 900) % 1;
      ctx.globalAlpha = 1 - k; ctx.fillText('z', x + k * S * 0.3, y - k * S * 0.5);
      ctx.globalAlpha = 1 - ((k + 0.5) % 1); ctx.fillText('z', x + ((k + 0.5) % 1) * S * 0.3 + S * 0.15, y - ((k + 0.5) % 1) * S * 0.5 - S * 0.2);
      ctx.restore();
    }
  }

  function drawFx(ctx, L, now, dt) {
    const S = L.S;
    flashes = flashes.filter((f) => now - f.t0 < 420);
    for (const f of flashes) { // a row going: a white flash, a purring one glows in its fur
      const p = (now - f.t0) / 420, y = L.y0 + f.row * S;
      ctx.globalAlpha = (1 - p) * (f.c ? 0.75 : 0.6);
      ctx.fillStyle = f.c || '#fff'; kit.roundRect(ctx, L.x0 - 2, y + 1, L.bw + 4, S - 2, S * 0.3); ctx.fill();
      if (f.c) { ctx.globalAlpha = 1 - p; ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke(); }
    }
    ctx.globalAlpha = 1;
    trails = trails.filter((t) => now - t.t0 < 220);
    for (const t of trails) { // a dropped piece leaves a streak down to where it landed
      const p = (now - t.t0) / 220;
      ctx.globalAlpha = (1 - p) * 0.35; ctx.fillStyle = F[t.c].ring;
      for (const q of t.cells) if (q.y + t.rows >= 0) { const top = Math.max(0, q.y); ctx.fillRect(L.x0 + q.x * S + S * 0.18, L.y0 + top * S, S * 0.64, (q.y + t.rows - top) * S); }
    }
    ctx.globalAlpha = 1;
    rolls = rolls.filter((r) => now - r.t0 < 900);
    for (const r of rolls) { // the ball rolls out of the box
      const t = (now - r.t0) / 1000, x = L.x0 + (r.col + 0.5) * S + r.dir * 520 * t, y = L.y0 + (r.row + 0.5) * S - Math.sin(Math.min(1, t * 3) * Math.PI) * S * 0.6;
      ctx.save(); ctx.translate(x, y); ctx.rotate(r.dir * t * 14); ctx.drawImage(tiles.yarn[r.c], -S / 2, -S / 2, S, S); ctx.restore();
    }
    for (const p of parts) {
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 300 * dt; p.vx *= 0.98;
      const a = 1 - p.life / p.max;
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      if (p.paw) kit.pawPrint(ctx, p.x, p.y, p.s, p.c, p.rot); else kit.sparkle(ctx, p.x, p.y, p.s, p.c, p.rot);
    }
    ctx.globalAlpha = 1;
    parts = parts.filter((p) => p.life < p.max);
  }

  /** A piece on the shelf or in the basket, in its first turn, in the middle of its place. */
  function drawMini(ctx, d, R, m, alpha = 1) {
    const cells = SHAPES[d.type][0], rs = cells.map((c) => c[0]), cs = cells.map((c) => c[1]);
    const r0 = Math.min(...rs), c0 = Math.min(...cs), w = (Math.max(...cs) - c0 + 1) * m, h = (Math.max(...rs) - r0 + 1) * m;
    const ox = R.x + (R.w - w) / 2, oy = R.y + (R.h - h) / 2;
    ctx.globalAlpha = alpha;
    cells.forEach(([r, c], i) => ctx.drawImage(tileOf(d, i), ox + (c - c0) * m, oy + (r - r0) * m, m, m));
    ctx.globalAlpha = 1;
  }

  function drawShelf(ctx, L, now) {
    const { hold: B } = L;
    // the basket: the spare piece («запас»), a tap here or a flick up swaps it
    ctx.fillStyle = 'rgba(255,255,255,.72)'; kit.roundRect(ctx, B.x, B.y, B.w, B.h, 12); ctx.fill();
    ctx.strokeStyle = st.held ? 'rgba(176,122,69,.35)' : '#e0b98a'; ctx.lineWidth = 2; ctx.setLineDash([5, 4]); ctx.stroke(); ctx.setLineDash([]);
    if (st.hold) drawMini(ctx, st.hold, B, L.m, st.held ? 0.45 : 1);
    else { ctx.fillStyle = '#c9a57c'; ctx.font = `700 ${Math.round(L.m * 1.05)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('⇡', B.x + B.w / 2, B.y + B.h / 2); }
    // the shelf: the next three, the nearest to the cat first
    const last = L.next[L.next.length - 1];
    ctx.fillStyle = 'rgba(255,255,255,.55)'; kit.roundRect(ctx, L.next[0].x - 4, B.y, last.x + last.w - L.next[0].x + 8, B.h, 12); ctx.fill();
    st.queue.forEach((d, i) => { const R = L.next[i]; if (R) drawMini(ctx, d, R, R.s); });
    ctx.fillStyle = '#9a7a5a'; ctx.font = `800 ${clamp(Math.round(L.m * 0.85), 10, 12)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.fillText('запас', B.x + B.w / 2, B.y + B.h + 2);
    ctx.fillText('дальше', (L.next[0].x + last.x + last.w) / 2, B.y + B.h + 2);
    // the cat on the rim of the box: she pushes each piece in, follows it with her eyes, is glad of rows and worried when it is full
    const p = st.piece, lk = look || (p ? cellXY(L, p.x + 1.5, p.y + 1) : { x: L.W / 2, y: L.y0 + L.bh / 2 });
    const worried = !ended && stackHeight(st.cells) >= ROWS - 4;
    const cx = L.W / 2 + (worried ? Math.sin(now / 45) * 1.2 : 0);
    kit.peekCat(ctx, cx, L.catY, L.cat, g.color, lk.x, lk.y, { paw: pawUp, happy: now < happyUntil, face: g.face });
    if (worried) { ctx.font = `${Math.round(L.cat * 0.6)}px ${EMOJI}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('💦', cx + L.cat * 1.05, L.catY - L.cat * 0.55); }
  }

  function drawText(ctx, L, now, dt) {
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    notes = notes.filter((n) => now < n.t0 + n.d);
    for (const n of notes) { // a word the first time a sleepy cat or a ball comes: low in the box, off the piece coming in
      const p = (now - n.t0) / n.d, fs = Math.round(clamp(L.S * 0.36, 13, 17));
      ctx.font = `900 ${fs}px system-ui, sans-serif`;
      const lines = ctx.measureText(n.t.join(' ')).width <= L.bw - 24 ? [n.t.join(' ')] : n.t; // two lines on a narrow box
      const w = Math.max(...lines.map((t) => ctx.measureText(t).width)), lh = fs * 1.3, h = lh * lines.length + 12, y = L.y0 + L.bh * 0.62;
      ctx.globalAlpha = p > 0.85 ? (1 - p) / 0.15 : Math.min(1, p * 8);
      ctx.fillStyle = 'rgba(255,255,255,.93)'; kit.roundRect(ctx, L.W / 2 - w / 2 - 12, y - h / 2, w + 24, h, 15); ctx.fill();
      ctx.fillStyle = n.c;
      lines.forEach((t, i) => ctx.fillText(t, L.W / 2, y + (i - (lines.length - 1) / 2) * lh + 1, L.bw - 12));
    }
    ctx.globalAlpha = 1;
    if (banner) {
      const p = (now - banner.t0) / banner.d;
      if (p >= 1) banner = null;
      else {
        const s = p < 0.14 ? 0.6 + (p / 0.14) * 0.5 : p < 0.24 ? 1.1 - ((p - 0.14) / 0.1) * 0.1 : 1;
        ctx.globalAlpha = p > 0.75 ? (1 - p) / 0.25 : 1;
        ctx.font = `900 ${Math.round(clamp(L.S * 0.85, 22, 40))}px system-ui, sans-serif`;
        const fit = Math.min(1, (L.bw * 0.92) / ctx.measureText(banner.t).width);
        ctx.translate(L.x0 + L.bw / 2, L.y0 + L.bh * 0.38 - p * 14); ctx.scale(s * fit, s * fit);
        ctx.lineWidth = 8; ctx.strokeStyle = '#fff'; ctx.strokeText(banner.t, 0, 0);
        ctx.fillStyle = banner.c; ctx.fillText(banner.t, 0, 0);
      }
    }
    ctx.restore();
    floaters = kit.drawFloaters(ctx, floaters, dt);
    // under the box: the round and its goal, the rows made of it and a bar filling up
    const goal = roundGoal(st.round), made = Math.min(goal, st.roundLines);
    const y = L.y0 + L.bh + L.rim + clamp((L.H - L.y0 - L.bh - L.rim) * 0.45, 9, 24);
    ctx.save(); ctx.textBaseline = 'middle';
    const fs = clamp(Math.round(L.S * 0.38), 12, 16);
    const a = `Раунд ${st.round}`, b = ` · ${made}/${goal} ${rowsWord(goal)}`;
    ctx.font = `900 ${fs}px system-ui, sans-serif`; const aw = ctx.measureText(a).width;
    ctx.font = `800 ${fs}px system-ui, sans-serif`; const bw = ctx.measureText(b).width;
    const barW = clamp(L.bw * 0.3, 60, 120), barH = Math.round(fs * 0.55), x = L.W / 2 - (aw + bw + 12 + barW) / 2;
    ctx.textAlign = 'left';
    ctx.font = `900 ${fs}px system-ui, sans-serif`; ctx.fillStyle = '#3a86ff'; ctx.fillText(a, x, y);
    ctx.font = `800 ${fs}px system-ui, sans-serif`; ctx.fillStyle = '#7a5a3a'; ctx.fillText(b, x + aw, y);
    const bx = x + aw + bw + 12;
    ctx.fillStyle = 'rgba(176,122,69,.22)'; kit.roundRect(ctx, bx, y - barH / 2, barW, barH, barH / 2); ctx.fill();
    if (made) { ctx.fillStyle = made >= goal ? '#2a9d8f' : '#f08427'; kit.roundRect(ctx, bx, y - barH / 2, Math.max(barH, (barW * made) / goal), barH, barH / 2); ctx.fill(); }
    ctx.restore();
    if (gone) { // the end: how far it came, over the box until the sheet
      const p = clamp((now - gone.t0) / 260, 0, 1), cy = L.y0 + L.S * 2.4; // high: the shell's «Готово!» comes in the middle
      ctx.save(); ctx.globalAlpha = p; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      const t1 = 'Время вышло!', t2 = `раунд ${st.round} · пройдено ${st.rounds}`;
      ctx.font = `900 ${Math.round(clamp(L.S * 0.8, 22, 36))}px system-ui, sans-serif`;
      const w1 = ctx.measureText(t1).width;
      ctx.fillStyle = 'rgba(255,255,255,.93)'; kit.roundRect(ctx, L.W / 2 - Math.min(L.bw, w1 + 40) / 2, cy - L.S * 1.2, Math.min(L.bw, w1 + 40), L.S * 2.4, 18); ctx.fill();
      ctx.fillStyle = '#e63946'; ctx.fillText(t1, L.W / 2, cy - L.S * 0.38, L.bw - 16);
      ctx.font = `800 ${fs}px system-ui, sans-serif`; ctx.fillStyle = '#7a5a3a'; ctx.fillText(t2, L.W / 2, cy + L.S * 0.55, L.bw - 16);
      ctx.restore();
    }
  }

  function draw(dt, now = performance.now()) {
    const { ctx, W, H } = g, L = layout();
    if (!tiles || tiles.S !== L.S || tiles.decoded !== decoded) tiles = bake(L.S);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    if (shake && now < shake.t0 + shake.d) { const k = shake.amp * (1 - (now - shake.t0) / shake.d); ctx.translate(rnd(-k, k), rnd(-k, k)); }
    drawBox(ctx, L);
    drawShelf(ctx, L, now); // the cat sits behind the box's rim: what falls into it passes in front of her
    ctx.save(); ctx.beginPath(); ctx.rect(L.x0, L.y0 - L.S * 2, L.bw, L.bh + L.S * 2); ctx.clip();
    for (const s of sprites.values()) drawSprite(ctx, L, s, now);
    drawGhost(ctx, L);
    ctx.restore();
    leaving = leaving.filter((s) => drawSprite(ctx, L, s, now));
    drawFx(ctx, L, now, dt);
    drawPiece(ctx, L, now, dt);
    ctx.restore();
    drawText(ctx, L, now, dt);
  }

  function frame(ts) {
    if (g.isStopped()) return unbind();
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    const now = performance.now();
    el = (now - t0) / 1000;
    const due = steps.filter((s) => s.at <= now);
    if (due.length) { steps = steps.filter((s) => s.at > now); due.sort((a, b) => a.at - b.at).forEach((s) => s.fn()); }
    if (g.isStopped()) return unbind();
    if (!ended) {
      if (!frozen) left -= Math.max(0, (now - lastNow) / 1000);
      if (left <= 0 && !frozen) { left = 0; ended = true; touch = null; if (!busy) end(); }
      else if (!busy && st.piece) { const res = tick(st, dt); if (res) landed(res); }
    }
    lastNow = now;
    if (shown < st.score) shown = Math.min(st.score, shown + Math.max(1, Math.ceil((st.score - shown) * dt * 9)));
    pawUp = Math.max(0, pawUp - dt * 2.5);
    draw(dt, now);
    const sec = Math.max(0, Math.ceil(left));
    if (!ended && !frozen) g.clock(left);
    g.hudL.textContent = `⭐ ${shown}${st.combo >= 2 && !gone ? `  🔥${st.combo}` : ''}`;
    g.hudR.textContent = gone ? `раунд ${st.round}` : `⏱ ${sec}`; // the end: how far it came, in place of the 0
    g.hudR.classList.toggle('hurry', sec <= 10 && sec > 0 && !ended && !frozen);
    requestAnimationFrame(frame);
  }

  if (dev) { // DEV: a test reads the box and plays it (scripts, the QA bot)
    globalThis.__tetris = {
      st: () => st, busy: () => busy, left: () => left, setLeft: (v) => { left = v; }, running: () => running && !ended, layout, best: () => bestMove(st), sounds: dev.sounds,
      act, load(rows) { loadRows(st, rows); sync(); },
    };
  }

  return {
    preview() { g.hudL.textContent = '⭐ 0'; g.hudR.textContent = `⏱ ${ROUND_SEC}`; draw(0); },
    start() {
      running = true; t0 = performance.now(); last = t0; lastNow = t0;
      globalThis.addEventListener?.('keydown', onKey); keyOn = true;
      next();
      requestAnimationFrame(frame);
    },
  };
}
