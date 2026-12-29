// «Котики в ряд»: the match-three board without the DOM, so test/match3.test.js plays it in node and public/games.js draws it.
// Cells go row by row from the top left: i = row * COLS + col. A cell is { id, c, k }: c is the fur (0..4) or YARN, k is
// 'cat', 'bomb' or 'yarn'. Every random choice comes from the board's own generator: the same seed, the same game.

export const COLS = 7, ROWS = 8, N = COLS * ROWS;
/** The furs, in this order everywhere (the pictures in public/games.js too). */
export const FURS = ['рыжий', 'серый', 'чёрный', 'белый', 'сиамский'];
export const GINGER = 0, GREY = 1, BLACK = 2, WHITE = 3, SIAMESE = 4, YARN = -1;
/** What a bomb of each fur does: the whole row, the whole column, 3×3, repaints the nearest cats white, both diagonals. */
export const BLAST = ['row', 'col', 'square', 'paint', 'diag'];
/** A white bomb repaints this many nearest cats of other furs. */
export const PAINT = 6;
/**
 * A cat in a row or in a blast; one more for every cat over three in a row (two at most). Wave k of a cascade counts ×k.
 * 4, not 10: 24 moves a minute with 10 a cat gave a random player ~2000 and a greedy one ~4000 (test/match3.test.js).
 */
export const CAT_PTS = 4;
export const BONUS_MAX = 2;
/** Points of one row of n cats in wave k: 3 → 12, 4 → 20, 5 → 28, all ×k. */
export const rowPoints = (n, k = 1) => CAT_PTS * (n + Math.min(BONUS_MAX, Math.max(0, n - 3))) * k;

const rowOf = (i) => Math.floor(i / COLS);
const colOf = (i) => i % COLS;

/** mulberry32 on the board's own state. */
export function random(b) {
  b.s = (b.s + 0x6d2b79f5) >>> 0;
  let t = b.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const pick = (b, n) => Math.floor(random(b) * n);
const make = (b, c, k = 'cat') => ({ id: ++b.ids, c, k });
const fur = (x) => (x && x.k !== 'yarn' ? x.c : null);
const same = (b, i, j) => { const a = fur(b.cells[i]); return a !== null && a === fur(b.cells[j]); };

/** A fresh board: no rows yet and at least one move. */
export function newBoard(seed = Math.floor(Math.random() * 2 ** 32)) {
  const b = { s: seed >>> 0, ids: 0, cells: new Array(N).fill(null) };
  do calm(b); while (!findMove(b));
  return b;
}

/** Plain cats into every cell (or every cell that holds a plain cat), none making a row with the two to the left or above. */
function calm(b, keep = false) {
  for (let i = 0; i < N; i++) {
    if (keep && b.cells[i]?.k !== 'cat') continue;
    const ban = [];
    if (colOf(i) >= 2 && same(b, i - 1, i - 2)) ban.push(fur(b.cells[i - 1]));
    if (rowOf(i) >= 2 && same(b, i - COLS, i - 2 * COLS)) ban.push(fur(b.cells[i - COLS]));
    const ok = [0, 1, 2, 3, 4].filter((c) => !ban.includes(c));
    b.cells[i] = make(b, ok[pick(b, ok.length)]);
  }
}

export const clone = (b) => ({ s: b.s, ids: b.ids, cells: b.cells.map((x) => x && { ...x }) });
export const adjacent = (a, c) => a >= 0 && c >= 0 && a < N && c < N
  && (Math.abs(a - c) === COLS || (Math.abs(a - c) === 1 && rowOf(a) === rowOf(c)));
function swapCells(b, a, c) { const t = b.cells[a]; b.cells[a] = b.cells[c]; b.cells[c] = t; }

/** Is cell i in a row of three or more? */
function inRow(b, i) {
  const r = rowOf(i), c = colOf(i);
  let n = 1;
  for (let x = c - 1; x >= 0 && same(b, i, r * COLS + x); x--) n++;
  for (let x = c + 1; x < COLS && same(b, i, r * COLS + x); x++) n++;
  if (n >= 3) return true;
  n = 1;
  for (let y = r - 1; y >= 0 && same(b, i, y * COLS + c); y--) n++;
  for (let y = r + 1; y < ROWS && same(b, i, y * COLS + c); y++) n++;
  return n >= 3;
}

/** Does swapping these two do anything? A ball of yarn and two bombs always do. The board stays as it was. */
export function isMove(b, a, c) {
  if (!adjacent(a, c) || !b.cells[a] || !b.cells[c]) return false;
  const A = b.cells[a], C = b.cells[c];
  if (A.k === 'yarn' || C.k === 'yarn' || (A.k === 'bomb' && C.k === 'bomb')) return true;
  if (A.c === C.c) return false;
  swapCells(b, a, c);
  const ok = inRow(b, a) || inRow(b, c);
  swapCells(b, a, c);
  return ok;
}

/** Every move on the board: [a, c] pairs, each once. */
export function findMoves(b) {
  const out = [];
  for (let i = 0; i < N; i++) {
    if (colOf(i) < COLS - 1 && isMove(b, i, i + 1)) out.push([i, i + 1]);
    if (rowOf(i) < ROWS - 1 && isMove(b, i, i + COLS)) out.push([i, i + COLS]);
  }
  return out;
}
export function findMove(b) {
  for (let i = 0; i < N; i++) {
    if (colOf(i) < COLS - 1 && isMove(b, i, i + 1)) return [i, i + 1];
    if (rowOf(i) < ROWS - 1 && isMove(b, i, i + COLS)) return [i, i + COLS];
  }
  return null;
}

/**
 * Rows of three or more, joined into figures where they share a cat (an L, a T, a cross).
 * kind: 'yarn' for five in a line or any such figure, 'bomb' for four in a line, null for three.
 */
export function findMatches(b) {
  const runs = [];
  const line = (cells, dir) => {
    let s = 0;
    for (let e = 1; e <= cells.length; e++) {
      if (e < cells.length && same(b, cells[s], cells[e])) continue;
      if (e - s >= 3) runs.push({ dir, cells: cells.slice(s, e) });
      s = e;
    }
  };
  for (let r = 0; r < ROWS; r++) line(Array.from({ length: COLS }, (_, c) => r * COLS + c), 'h');
  for (let c = 0; c < COLS; c++) line(Array.from({ length: ROWS }, (_, r) => r * COLS + c), 'v');
  const parent = runs.map((_, i) => i);
  const root = (x) => (parent[x] === x ? x : (parent[x] = root(parent[x])));
  const owner = new Map();
  runs.forEach((run, ri) => run.cells.forEach((i) => { if (owner.has(i)) parent[root(ri)] = root(owner.get(i)); else owner.set(i, ri); }));
  const groups = new Map();
  runs.forEach((run, ri) => { const k = root(ri); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(run); });
  return [...groups.values()].map((rs) => {
    const cells = [...new Set(rs.flatMap((r) => r.cells))].sort((x, y) => x - y);
    const h = new Set(rs.filter((r) => r.dir === 'h').flatMap((r) => r.cells));
    const cross = rs.filter((r) => r.dir === 'v').flatMap((r) => r.cells).find((i) => h.has(i)) ?? null;
    const long = Math.max(...rs.map((r) => r.cells.length));
    const kind = long >= 5 || cross !== null ? 'yarn' : long === 4 ? 'bomb' : null;
    const main = rs.find((r) => r.cells.length === long);
    return { c: fur(b.cells[cells[0]]), cells, runs: rs, long, cross, kind, main };
  });
}

/** Where a figure leaves its bomb or ball of yarn: where the cat was moved to, else the corner, else the middle. */
function spot(group, prefer) {
  for (const i of prefer) if (group.cells.includes(i)) return i;
  if (group.cross !== null) return group.cross;
  return group.main.cells[Math.floor((group.main.cells.length - 1) / 2)];
}

/** The cells a bomb of this fur at i clears (a white one only itself: it repaints instead). */
export function bombArea(i, c) {
  const r = rowOf(i), col = colOf(i), out = [];
  for (let j = 0; j < N; j++) {
    const dr = rowOf(j) - r, dc = colOf(j) - col;
    if (BLAST[c] === 'row' ? dr === 0 : BLAST[c] === 'col' ? dc === 0 : BLAST[c] === 'square' ? Math.abs(dr) <= 1 && Math.abs(dc) <= 1
      : BLAST[c] === 'diag' ? Math.abs(dr) === Math.abs(dc) : j === i) out.push(j);
  }
  return out;
}

/** Up to n plain cats of other furs nearest to i (the nearest first; among equals the upper left). */
export function nearestOthers(b, i, n = PAINT, fur0 = WHITE) {
  const d = (j) => (rowOf(j) - rowOf(i)) ** 2 + (colOf(j) - colOf(i)) ** 2;
  return b.cells.map((x, j) => j).filter((j) => j !== i && b.cells[j]?.k === 'cat' && b.cells[j].c !== fur0)
    .sort((x, y) => d(x) - d(y) || x - y).slice(0, n);
}

const cellsOf = (b, c) => b.cells.map((x, j) => j).filter((j) => b.cells[j] && b.cells[j].k !== 'yarn' && b.cells[j].c === c);
function commonFur(b, gone) {
  const n = [0, 0, 0, 0, 0];
  b.cells.forEach((x, j) => { if (x && x.k !== 'yarn' && !gone.has(j)) n[x.c]++; });
  return n.indexOf(Math.max(...n));
}
/** The middle of some cells, in rows and columns (fractions too): where the «+12» shows. */
const centre = (cells) => ({ row: cells.reduce((a, i) => a + rowOf(i), 0) / cells.length, col: cells.reduce((a, i) => a + colOf(i), 0) / cells.length });

/**
 * A fur for a cat dropping into (r, c) that makes no row with the cats already there: new cats never land in a row by
 * themselves, cascades come from the cats that moved. With a random drop a cascade followed almost every move and a random
 * player scored twice as much.
 */
function calmFur(b, r, c) {
  const at = (y, x) => (y >= 0 && y < ROWS && x >= 0 && x < COLS ? fur(b.cells[y * COLS + x]) : null);
  const ban = new Set();
  const pair = (p, q) => { if (p !== null && p === q) ban.add(p); };
  pair(at(r, c - 1), at(r, c - 2)); pair(at(r, c + 1), at(r, c + 2)); pair(at(r, c - 1), at(r, c + 1)); pair(at(r + 1, c), at(r + 2, c));
  const ok = [0, 1, 2, 3, 4].filter((x) => !ban.has(x));
  return ok[pick(b, ok.length)];
}

/**
 * One wave: the rows found, set off what they hold, clear, leave the new bombs and balls, repaint, let the cats fall and
 * new ones drop in. forced: a special move's own blast { kind, at, c, clear: [], fire: [], spent: [], cells }.
 */
function wave(b, k, groups, forced, prefer) {
  const cells = b.cells;
  const inGroup = new Set(groups.flatMap((gr) => gr.cells));
  const gone = new Set(), queue = [], fired = new Set(), blasts = [], painters = [];
  let current = null; // the blast that is clearing now: its cats count for its floater
  const hit = (i) => {
    if (!cells[i] || gone.has(i)) return;
    gone.add(i);
    if (current && !inGroup.has(i)) current.n++;
    if (cells[i].k !== 'cat') queue.push(i);
  };
  const made = groups.filter((gr) => gr.kind).map((gr) => ({ i: spot(gr, prefer), k: gr.kind, c: gr.kind === 'yarn' ? YARN : gr.c }));
  for (const i of inGroup) hit(i);
  if (forced) {
    current = { kind: forced.kind, i: forced.at, c: forced.c, cells: forced.cells || forced.clear, n: 0 };
    blasts.push(current);
    for (const i of forced.spent) { fired.add(i); hit(i); }
    for (const i of forced.clear) hit(i);
    for (const i of forced.fire) { hit(i); queue.push(i); }
    current = null;
  }
  while (queue.length) {
    const i = queue.shift();
    if (fired.has(i)) continue;
    fired.add(i);
    const x = cells[i];
    if (x.k === 'bomb' && x.c === WHITE) { painters.push(i); blasts.push({ kind: 'paint', i, c: WHITE, cells: [i], n: 0 }); continue; }
    const c = x.k === 'yarn' ? commonFur(b, gone) : x.c; // a ball caught in a blast rolls away with the commonest fur
    current = { kind: x.k === 'yarn' ? 'yarn' : BLAST[x.c], i, c, cells: x.k === 'yarn' ? cellsOf(b, c).filter((j) => !gone.has(j)) : bombArea(i, x.c), n: 0 };
    blasts.push(current);
    current.cells.forEach(hit);
    current = null;
  }

  const pops = groups.map((gr) => ({ ...centre(gr.cells), c: gr.c, n: gr.cells.length, kind: gr.kind, cells: gr.cells, pts: rowPoints(gr.cells.length, k) }));
  for (const bl of blasts) { bl.pts = bl.n * CAT_PTS * k; Object.assign(bl, centre([bl.i])); }
  const points = pops.reduce((a, p) => a + p.pts, 0) + blasts.reduce((a, bl) => a + bl.pts, 0);
  const cleared = [...gone].sort((x, y) => x - y).map((i) => ({ i, id: cells[i].id, c: cells[i].c, k: cells[i].k }));
  for (const i of gone) cells[i] = null;
  const created = made.map(({ i, k: kind, c }) => { cells[i] = make(b, c, kind); return { i, ...cells[i] }; });
  const painted = [];
  for (const p of painters) for (const j of nearestOthers(b, p)) { painted.push({ i: j, id: cells[j].id, from: cells[j].c, by: p }); cells[j].c = WHITE; }

  const falls = [], spawns = [];
  for (let c = 0; c < COLS; c++) {
    let w = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      const i = r * COLS + c;
      if (!cells[i]) continue;
      const to = w * COLS + c;
      if (to !== i) { cells[to] = cells[i]; cells[i] = null; falls.push({ id: cells[to].id, from: i, to }); }
      w--;
    }
    const m = w + 1;
    for (let r = w; r >= 0; r--) {
      const x = cells[r * COLS + c] = make(b, calmFur(b, r, c));
      spawns.push({ id: x.id, c: x.c, to: r * COLS + c, from: r - m });
    }
  }
  return { k, pops, blasts, cleared, created, painted, points, falls, spawns };
}

/**
 * Swap a and c. Null if nothing would happen (the cats go back). Else the waves, the points and, if no move was left,
 * the shuffle; the board is settled after it. Special moves: a ball with a cat takes every cat of its fur; a ball with a
 * bomb turns every cat of its fur into such bombs and sets them off; two balls clear the board; two bombs both go off.
 */
export function play(b, a, c) {
  if (!isMove(b, a, c)) return null;
  const A = b.cells[a], C = b.cells[c];
  swapCells(b, a, c); // A is at c now, C at a
  let forced = null, combo = null;
  const converted = [];
  if (A.k === 'yarn' && C.k === 'yarn') {
    combo = 'yarns';
    forced = { kind: 'all', at: c, c: YARN, spent: [a, c], clear: b.cells.map((x, j) => j).filter((j) => j !== a && j !== c), fire: [] };
  } else if (A.k === 'yarn' || C.k === 'yarn') {
    const [y, x] = A.k === 'yarn' ? [c, a] : [a, c];
    const X = b.cells[x];
    if (X.k === 'bomb') {
      combo = 'yarn-bomb';
      const all = cellsOf(b, X.c);
      for (const j of all) if (b.cells[j].k === 'cat') { b.cells[j].k = 'bomb'; converted.push({ i: j, id: b.cells[j].id, c: X.c }); }
      forced = { kind: 'yarn', at: y, c: X.c, spent: [y], clear: [], fire: all, cells: all };
    } else {
      combo = 'yarn';
      forced = { kind: 'yarn', at: y, c: X.c, spent: [y], clear: cellsOf(b, X.c), fire: [] };
    }
  } else if (A.k === 'bomb' && C.k === 'bomb') {
    combo = 'bombs';
    forced = { kind: 'bombs', at: c, c: A.c, spent: [], clear: [], fire: [c, a] };
  }
  const waves = [];
  let groups = forced ? [] : findMatches(b), prefer = [c, a]; // a special move's first wave is its own blast
  for (let k = 1; k <= 99 && (groups.length || forced); k++) {
    const w = wave(b, k, groups, forced, prefer);
    if (k === 1) w.converted = converted;
    waves.push(w);
    forced = null; prefer = [];
    groups = findMatches(b);
  }
  const shuffled = findMove(b) ? null : shuffle(b);
  return { a, c, combo, waves, points: waves.reduce((s, w) => s + w.points, 0), shuffled };
}

/** Mix the board until there are no rows and a move exists. Returns where every cat went: [{ id, from, to, c }]. */
export function shuffle(b) {
  const from = new Map(b.cells.map((x, i) => [x.id, i]));
  const mixed = () => {
    for (let i = N - 1; i > 0; i--) swapCells(b, i, pick(b, i + 1));
    for (let fix = 0; fix < 200; fix++) {
      const m = findMatches(b);
      if (!m.length) break;
      swapCells(b, m[0].cells[pick(b, m[0].cells.length)], pick(b, N));
    }
    return !findMatches(b).length && findMove(b);
  };
  let ok = false;
  for (let t = 0; t < 50 && !ok; t++) ok = mixed();
  for (let t = 0; t < 20 && !ok; t++) { calm(b, true); ok = !findMatches(b).length && !!findMove(b); } // hardly ever: new furs
  while (!ok) { calm(b); ok = !!findMove(b); } // never in practice: all new plain cats, no rows by construction
  return b.cells.map((x, i) => ({ id: x.id, from: from.get(x.id) ?? i, to: i, c: x.c }));
}

/**
 * A board from 8 strings of 7 letters, for tests and DEV: o g k w s are the furs (рыжий серый чёрный белый сиамский),
 * a capital letter is a bomb of that fur, * is a ball of yarn.
 */
export function boardFrom(rows, seed = 1) {
  const b = { s: seed >>> 0, ids: 0, cells: new Array(N).fill(null) };
  rows.join('').split('').forEach((ch, i) => {
    if (ch === '*') b.cells[i] = make(b, YARN, 'yarn');
    else { const c = 'ogkws'.indexOf(ch.toLowerCase()); if (c < 0) throw new Error(`bad cell «${ch}»`); b.cells[i] = make(b, c, ch === ch.toUpperCase() ? 'bomb' : 'cat'); }
  });
  return b;
}
/** The board back as letters (see boardFrom). */
export const boardRows = (b) => Array.from({ length: ROWS }, (_, r) => b.cells.slice(r * COLS, r * COLS + COLS)
  .map((x) => (x.k === 'yarn' ? '*' : x.k === 'bomb' ? 'ogkws'[x.c].toUpperCase() : 'ogkws'[x.c])).join(''));
