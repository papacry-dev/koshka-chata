// «Клубочки» (🧪 Лаборатория): the board and its rules, no DOM (test/lab-yarn.test.js plays it in node). A square of the plaid
// with pairs of balls of yarn, two of each colour; the player pulls a thread from a ball to its twin cell by cell. Threads never
// cross, and a board is done when every pair is joined and every cell of the plaid is under a thread.
// A board is made whole first: one path through every cell (a snake, shuffled by «backbite» moves), cut into pieces; a piece
// is a pair, its two ends are the balls. So every board has an answer; a board with a dull piece (shorter than 3, its two balls
// side by side, a 2×2 knot of one colour, too many straight ones) is made again. The same seed, the same boards.
// The round: START_SEC on the clock, every solved board gives points by its size, a bonus for speed, a bonus for a board joined
// with no thread broken on the way, and seconds (SEC_FOR); the boards grow 5×5 → 6×6 → 7×7 → 8×8.

export const START_SEC = 75;
/** The boards of a round, in order; from the last one on it repeats. n: the side, pairs: [fewest, most]. */
export const LADDER = [
  { n: 5, pairs: [4, 5] }, { n: 5, pairs: [4, 5] },
  { n: 6, pairs: [5, 6] }, { n: 6, pairs: [5, 6] },
  { n: 7, pairs: [6, 7] }, { n: 7, pairs: [6, 7] },
  { n: 8, pairs: [7, 8] },
];
/** The seconds a solved board adds to the clock, by its side. */
export const SEC_FOR = { 5: 15, 6: 20, 7: 20, 8: 15 };
/** Points for a solved board by its side; a fast one gets up to SPEED × of them more, one with no thread broken CLEAN more. */
export const PTS_FOR = { 5: 100, 6: 150, 7: 210, 8: 280 };
export const SPEED = 0.5, CLEAN = 0.2;
/** A board solved within this many seconds (by its side) gets all of its speed bonus; twice that, none. */
export const FAST_SEC = { 5: 8, 6: 13, 7: 19, 8: 25 };
export const COLORS = 9;
/** A thread may be this many times a board's mean thread at most (or the search went on long). */
export const LONGEST = 2.2; // pairs of a board at most

/** A small fast generator of numbers 0..1 from a seed (mulberry32). */
export function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The cells next to cell i of an n×n board. */
export function around(n, i) {
  const r = Math.floor(i / n), c = i % n, out = [];
  if (r > 0) out.push(i - n);
  if (r < n - 1) out.push(i + n);
  if (c > 0) out.push(i - 1);
  if (c < n - 1) out.push(i + 1);
  return out;
}
export const touching = (n, a, b) => Math.abs(Math.floor(a / n) - Math.floor(b / n)) + Math.abs((a % n) - (b % n)) === 1;

/** The neighbours of every cell of a side n, once: [4 a cell, how many]. */
const TABLES = new Map();
function table(n) {
  if (!TABLES.has(n)) {
    const N = n * n, nb = new Int32Array(N * 4), cnt = new Uint8Array(N);
    for (let i = 0; i < N; i++) { const a = around(n, i); cnt[i] = a.length; a.forEach((x, k) => { nb[i * 4 + k] = x; }); }
    TABLES.set(n, [nb, cnt]);
  }
  return TABLES.get(n);
}
/** One path through every cell: a snake row by row, then shuffled by backbite moves (an end steps to a neighbour, the part
 *  of the path between turns round). `from`: go on shuffling that path instead (a retry: fewer moves). */
function wholePath(n, rand, from = null) {
  const N = n * n, p = new Int32Array(N), at = new Int32Array(N);
  if (from) p.set(from);
  else {
    for (let r = 0, k = 0; r < n; r++) for (let c = 0; c < n; c++, k++) p[k] = r * n + (r % 2 ? n - 1 - c : c);
    if (rand() < 0.5) for (let k = 0; k < N; k++) p[k] = (p[k] % n) * n + Math.floor(p[k] / n); // by columns
  }
  for (let k = 0; k < N; k++) at[p[k]] = k;
  const moves = N * (from ? 4 : 14);
  const turn = (a, b) => { for (; a < b; a++, b--) { const t = p[a]; p[a] = p[b]; p[b] = t; at[p[a]] = a; at[p[b]] = b; } };
  const [nb, cnt] = table(n);
  for (let m = 0; m < moves; m++) {
    if (rand() < 0.5) { // the head: the new edge p[0]–p[i], the edge p[i-1]–p[i] goes, p[0..i-1] turns round
      const x = p[0], i = at[nb[x * 4 + Math.floor(rand() * cnt[x])]];
      if (i > 1) turn(0, i - 1);
    } else { // the tail, the same from the other end
      const x = p[N - 1], i = at[nb[x * 4 + Math.floor(rand() * cnt[x])]];
      if (i < N - 2) turn(i + 1, N - 1);
    }
  }
  return Array.from(p);
}

/** Is a piece a dull one? Shorter than 3, or its ends side by side. */
function dull(n, seg) {
  return seg.length < 3 || touching(n, seg[0], seg[seg.length - 1]);
}
/** How many 2×2 squares of one colour a board has. */
export function knotsOf(n, sol) {
  const own = new Int8Array(n * n);
  sol.forEach((seg, k) => { for (const i of seg) own[i] = k; });
  let x = 0;
  for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) { const i = r * n + c; if (own[i] === own[i + 1] && own[i] === own[i + n] && own[i] === own[i + n + 1]) x++; }
  return x;
}
/** 2×2 squares of one colour a board of side n may have (a bigger board: a few, or it is hardly ever made). */
export const KNOTS = { 5: 0, 6: 0, 7: 1, 8: 2 };
const straight = (n, seg) => seg.every((i) => Math.floor(i / n) === Math.floor(seg[0] / n)) || seg.every((i) => i % n === seg[0] % n);

/** Where the whole path is cut into `pairs` pieces: the starts of the pieces (0 first), every piece 3 cells or more, a cut
 *  inside every knot (knots: [first, last] along the path, by last) but `spare` of them, the rest of the cuts at random.
 *  Null: it does not fit. */
function placeCuts(N, pairs, knots, rand, spare) {
  const cuts = [0];
  let lastCut = 0;
  for (const [lo, hi] of knots) {
    if (lastCut > lo) continue; // a cut already falls inside it
    const from = Math.max(lo + 1, lastCut + 3), to = Math.min(hi, N - 3);
    if (from > to || cuts.length >= pairs) { if (spare-- <= 0) return null; continue; } // a knot let be
    lastCut = to - Math.floor(rand() * Math.min(3, to - from + 1)); // near its last cell: that cut falls in the most knots
    cuts.push(lastCut);
  }
  // the rest: each splits one of the longer pieces somewhere, 3 cells or more on both sides (the lengths differ, none huge)
  while (cuts.length < pairs) {
    cuts.sort((x, y) => x - y);
    const len = cuts.map((x, k) => (k + 1 < cuts.length ? cuts[k + 1] : N) - x);
    const long = len.map((l, k) => [l * (0.6 + rand()), k]).sort((x, y) => y[0] - x[0])[0][1];
    if (len[long] < 6) return null;
    cuts.push(cuts[long] + 3 + Math.floor(rand() * (len[long] - 5)));
  }
  return cuts.sort((x, y) => x - y);
}

/**
 * A board of side n with `pairs` pairs, whole: { n, ends: [[a, b]…], sol: [[cells from a to b]…] }. `tries` says how many
 * whole paths it took (for the test). A long search lets more knots be; at the very end, the last try whatever it is.
 */
export function makeBoard(n, pairs, rand) {
  const N = n * n;
  let last = null, tries = 0, prev = null;
  for (let t = 0; t < 60; t++) {
    tries++;
    const p = wholePath(n, rand, prev);
    prev = p;
    const at = new Int32Array(N);
    p.forEach((x, k) => { at[x] = k; });
    // every 2×2 square of the plaid is a knot unless a cut falls between its first and its last cell along the path
    const knots = [];
    for (let r = 0; r < n - 1; r++) for (let c = 0; c < n - 1; c++) {
      const q = [at[r * n + c], at[r * n + c + 1], at[r * n + n + c], at[r * n + n + c + 1]];
      knots.push([Math.min(...q), Math.max(...q)]);
    }
    knots.sort((x, y) => x[1] - y[1]);
    const spare = t < 59 ? (KNOTS[n] ?? 2) + Math.floor(t / 8) : Infinity; // a long search lets more knots be
    if (!placeCuts(N, pairs, knots, () => 0, spare)) continue; // the fewest cuts (each at its knot's end) do not do: next path
    for (let cut = 0; cut < 25; cut++) {
      const cuts = placeCuts(N, pairs, knots, rand, spare);
      if (!cuts) continue;
      const len = cuts.map((x, k) => (k + 1 < cuts.length ? cuts[k + 1] : N) - x);
      if (Math.max(...len) > LONGEST * (t < 40 ? 1 : t < 59 ? 1.4 : 1.55) * (N / pairs)) continue; // one thread over most of the plaid: a dull board
      const sol = [];
      for (let k = 0; k < pairs; k++) sol.push(p.slice(cuts[k], cuts[k] + len[k]));
      last = sol;
      if (sol.some((seg) => dull(n, seg))) continue;
      if (sol.filter((seg) => straight(n, seg)).length > 1) continue;
      return shuffled(n, sol, rand, tries);
    }
  }
  return shuffled(n, last, rand, tries);
}
/** The pairs in a random order (so colour 0 is not always the path's start), each path from a random end. */
function shuffled(n, sol, rand, tries) {
  const s = sol.map((seg) => (rand() < 0.5 ? seg.slice().reverse() : seg.slice()));
  for (let k = s.length - 1; k > 0; k--) { const j = Math.floor(rand() * (k + 1)); [s[k], s[j]] = [s[j], s[k]]; }
  return { n, ends: s.map((seg) => [seg[0], seg[seg.length - 1]]), sol: s, tries };
}

/** The board of step k of a round (LADDER), played: { n, ends, sol, paths, endAt, owner, … }. */
export function boardAt(k, rand) {
  const spec = LADDER[Math.min(k, LADDER.length - 1)];
  const pairs = spec.pairs[0] + Math.floor(rand() * (spec.pairs[1] - spec.pairs[0] + 1));
  return fresh(makeBoard(spec.n, pairs, rand), k);
}
/** A board from its ends (a test's, a DEV one): no answer known. */
export function boardFrom(n, ends, k = 0) { return fresh({ n, ends, sol: null, tries: 0 }, k); }
function fresh(base, k) {
  const N = base.n * base.n, endAt = new Int8Array(N).fill(-1);
  base.ends.forEach(([a, b], c) => { endAt[a] = c; endAt[b] = c; });
  const b = { ...base, k, paths: base.ends.map(() => []), endAt, owner: new Int8Array(N).fill(-1), joinedOnce: base.ends.map(() => false), broke: 0, t: 0 };
  return b;
}
const other = (b, c, end) => (b.ends[c][0] === end ? b.ends[c][1] : b.ends[c][0]);
/** Is the thread of colour c joined: from one ball to the other. */
export const joined = (b, c) => { const p = b.paths[c]; return p.length >= 2 && p[p.length - 1] === other(b, c, p[0]); };
/** How many cells are under a thread (the balls of a joined pair too). */
export const filled = (b) => b.paths.reduce((a, p) => a + p.length, 0);
export const solved = (b) => b.paths.every((_, c) => joined(b, c)) && filled(b) === b.n * b.n;
function own(b) {
  b.owner.fill(-1);
  b.paths.forEach((p, c) => { for (const i of p) b.owner[i] = c; });
}

/**
 * A finger down on cell i: on a ball the thread of its colour starts anew from it; on a thread it goes on from there (the
 * rest of it is let go). Returns the drag { c, path, base, tap } or null (an empty cell).
 */
export function grab(b, i) {
  let c = b.endAt[i], path;
  if (c >= 0) path = [i];
  else {
    c = b.owner[i];
    if (c < 0) return null;
    const p = b.paths[c];
    path = p.slice(0, p.indexOf(i) + 1);
  }
  const d = { c, path, base: b.paths.map((p) => p.slice()), wasJoined: b.paths.map((_, k) => joined(b, k)), moved: false, at: i };
  apply(b, d);
  return d;
}
/** The threads as the drag has them: its own thread, the others cut where it goes over them (back as they were if it leaves). */
function apply(b, d) {
  const mine = new Uint8Array(b.n * b.n);
  for (const i of d.path) mine[i] = 1;
  b.paths = d.base.map((p, k) => {
    if (k === d.c) return d.path.slice();
    const cut = p.findIndex((i) => mine[i]);
    return cut < 0 ? p.slice() : p.slice(0, cut);
  });
  own(b);
}
/**
 * The finger moves to cell i next to the thread's head. What happened: 'back' (along its own thread: shorter), 'step',
 * 'cut' (over another thread, `of` its colour), 'join' (the twin ball), 'blocked' (another ball, a joined thread's end, not
 * next to the head) or 'none' (the same cell).
 */
export function step(b, d, i) {
  const head = d.path[d.path.length - 1];
  if (i === head) return { type: 'none' };
  const back = d.path.indexOf(i);
  if (back >= 0) { d.path.length = back + 1; d.moved = true; apply(b, d); return { type: 'back', len: d.path.length }; }
  if (!touching(b.n, head, i)) return { type: 'blocked' };
  if (d.path.length >= 2 && head === other(b, d.c, d.path[0])) return { type: 'blocked' }; // joined: only back from here
  const e = b.endAt[i];
  if (e >= 0 && e !== d.c) return { type: 'blocked' };
  const was = b.owner[i];
  d.path.push(i); d.moved = true;
  apply(b, d);
  if (e === d.c) return { type: 'join', c: d.c, len: d.path.length };
  if (was >= 0 && was !== d.c) return { type: 'cut', of: was, len: d.path.length };
  return { type: 'step', len: d.path.length };
}
/**
 * The cells the finger crossed from the head to cell i (it may skip a few on a quick pull): a walk of steps, the longer way
 * first, as far as it gets. Returns the events.
 */
export function pull(b, d, i) {
  const out = [];
  for (let guard = 0; guard < 2 * b.n; guard++) {
    const head = d.path[d.path.length - 1];
    if (head === i) break;
    const back = d.path.indexOf(i);
    if (back >= 0) { out.push(step(b, d, i)); break; }
    const hr = Math.floor(head / b.n), hc = head % b.n, tr = Math.floor(i / b.n), tc = i % b.n;
    const dr = Math.sign(tr - hr), dc = Math.sign(tc - hc), down = dr ? head + dr * b.n : -1, side = dc ? head + dc : -1;
    const [first, second] = Math.abs(tr - hr) >= Math.abs(tc - hc) ? [down, side] : [side, down];
    let ev = step(b, d, first);
    if (ev.type === 'blocked' && second >= 0) ev = step(b, d, second);
    out.push(ev);
    if (ev.type === 'blocked' || ev.type === 'join' || ev.type === 'none') break;
  }
  return out;
}
/**
 * The finger lifts: the threads stay as they are; a tap (no move) on a thread's middle or on a joined ball lets that thread go.
 * A pair that was joined and is not any more counts as broken (no «с первого раза» for this board). Returns
 * { solved, joined: [colours joined by this pull], broken: n }.
 */
export function release(b, d) {
  if (!d.moved) { d.path = []; apply(b, d); }
  const now = b.paths.map((_, k) => joined(b, k));
  let broken = 0;
  now.forEach((j, k) => { if (d.wasJoined[k] && !j) broken++; });
  b.broke += broken;
  const fresh = [];
  now.forEach((j, k) => { if (j && !d.wasJoined[k]) { fresh.push(k); b.joinedOnce[k] = true; } });
  return { solved: solved(b), joined: fresh, broken };
}
/** The board's points when solved in `sec` seconds: its size, a speed bonus (FAST_SEC and less: all of it), «clean». */
export function boardScore(n, sec, clean) {
  const base = PTS_FOR[n] || PTS_FOR[8], fast = FAST_SEC[n] || FAST_SEC[8];
  const speed = Math.round(base * SPEED * Math.max(0, Math.min(1, 2 - sec / fast)));
  const tidy = clean ? Math.round(base * CLEAN) : 0;
  return { base, speed, tidy, total: base + speed + tidy, sec: SEC_FOR[n] || SEC_FOR[8] };
}

/** A round: { seed, rand, k (boards solved), board, score, seconds (added), solvedAt: [] }. */
export function newRound(seed = (Math.random() * 2 ** 31) | 0) {
  const rand = rng(seed);
  return { seed, rand, k: 0, board: boardAt(0, rand), score: 0, seconds: 0, log: [] };
}
/** The board is solved at `sec` seconds of its own: its points and seconds go in, and the next board comes. */
export function finishBoard(R, sec) {
  const b = R.board;
  if (!solved(b)) return null;
  const s = boardScore(b.n, sec, b.broke === 0);
  R.score += s.total; R.seconds += s.sec; R.k++;
  R.log.push({ n: b.n, pairs: b.ends.length, took: sec, ...s });
  R.board = boardAt(R.k, R.rand);
  return s;
}
