import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import * as T from '../public/play/tetris.js';
import { GAME_MODULES } from '../public/games.js';
import { GAME_SFX } from '../public/games.js';
import { catHeadSVG } from '../public/pet.js';

// «Котопад» (GAMES.tetris, first in «🧪 Лаборатория»; the owner, 1.01: «кошачий тетрис… механика чуть лучше, чем в обычном; со звуками интересными»):
// the classic falling pieces (a bag of seven, the next three, a spare one, SRS turns, half a second on the ground) and three
// cat things of its own: litters of one fur and a row of one fur ×3, a sleepy cat that flows into pits, a ball of yarn that
// takes every cat of its fur. The box has no DOM, so the game is played here.
const src = readFileSync(new URL('../public/play/tetris.js', import.meta.url), 'utf8');
const { COLS, ROWS } = T;
const EMPTY = '.'.repeat(COLS);

/** A game with a board of strings (from the top; the last one the floor) and a piece of our choosing in it. */
function box(rows = [], piece = null, round = 1) {
  const st = T.loadRows(T.newGame(7), rows);
  st.round = round;
  if (piece) st.piece = { rot: 0, c: 0, k: 'cat', ball: -1, ...piece };
  return st;
}
/** The whole board expected: these rows on the floor, empty above. */
const floor = (rows) => [...Array(ROWS - rows.length).fill(EMPTY), ...rows];
const gap8 = (ch) => ch.repeat(COLS - 1) + '.'; // a row full but its last column
const I_LAST = { type: 'I', rot: 1, x: COLS - 3, y: 0 }; // an I standing in the last column
const cellsAt = (st) => T.cellsOf(st.piece).map((q) => `${q.x},${q.y}`).sort();
const drop = (st, piece) => { st.piece = { rot: 0, c: 0, k: 'cat', ball: -1, ...piece }; return T.slam(st); };

test('«Котопад» is a game of its own module and keeps its contract: the rules card, its sounds, play(g)', async () => {
  assert.equal(GAME_MODULES.tetris, './play/tetris.js', 'runGame loads it');
  const m = await import(new URL('../public/play/tetris.js', import.meta.url));
  assert.equal(m.def, T.def);
  assert.equal(T.def.name, 'Котопад');
  assert.ok(T.def.rules.length <= 3 && T.def.how.length <= 60, 'a card that fits on 320 px');
  assert.deepEqual(T.def.rules[0], ['ряд', `+${T.LINE_PTS[1]}`], 'the card says what a row gives in the first round');
  assert.deepEqual(T.def.rules[1], ['один окрас', `×${T.MURR_X}`]);
  assert.match(T.def.rules[2].join(' '), /клубок.*уводит/, 'the ball\'s chip says in words what it does, not in emoji only');
  assert.match(T.def.desc, new RegExp(`${T.ROUND_SEC} секунд`), 'the card tells the round');
  assert.match(T.def.desc, /быстрее/);
  assert.match(T.def.desc, new RegExp(`×${T.MURR_X}`));
  assert.equal(typeof T.play, 'function');
});

test('a bag of seven: every seven pieces are the seven shapes; furs come in litters; the same seed, the same game', () => {
  const st = T.newGame(12345);
  const dealt = [];
  for (let i = 0; i < 70; i++) { assert.ok(T.spawn(st)); dealt.push(st.piece); }
  for (let b = 0; b < 70; b += 7) assert.deepEqual(dealt.slice(b, b + 7).map((p) => p.type).sort(), [...T.TYPES].sort(), `bag ${b / 7}`);
  for (let i = 0; i + T.LITTER <= dealt.length; i += T.LITTER) {
    const litter = dealt.slice(i, i + T.LITTER).map((p) => p.c);
    assert.equal(new Set(litter).size, 1, `pieces ${i}..: one litter, one fur`);
    if (i + T.LITTER < dealt.length) assert.notEqual(dealt[i + T.LITTER].c, litter[0], 'the next litter is of another fur');
  }
  const again = T.newGame(12345);
  assert.deepEqual(Array.from({ length: 20 }, () => (T.spawn(again), again.piece.type + again.piece.c)), dealt.slice(0, 20).map((p) => p.type + p.c));
});

test('sleepy cats and balls of yarn: now and then, not at the very start, never both on one piece', () => {
  let sleepy = 0, yarn = 0, n = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const st = T.newGame(seed);
    for (let i = 0; i < 60; i++) {
      T.spawn(st); n++;
      const p = st.piece;
      if (i < T.SLEEPY.from - 1) assert.ok(p.k === 'cat' && p.ball < 0, 'the first pieces are plain');
      if (p.k === 'sleepy') { sleepy++; assert.equal(p.ball, -1); }
      if (p.ball >= 0) { yarn++; assert.ok(p.ball < 4); }
    }
  }
  assert.ok(n / sleepy > 8 && n / sleepy < 16, `a sleepy cat every ${(n / sleepy).toFixed(1)} pieces`);
  assert.ok(n / yarn > 10 && n / yarn < 22, `a ball every ${(n / yarn).toFixed(1)} pieces`);
});

test('turns: four of each shape, back where it started after four; the O turns in its own square, its cats go round', () => {
  for (const t of T.TYPES) {
    assert.equal(T.SHAPES[t].length, 4);
    for (const cells of T.SHAPES[t]) assert.equal(new Set(cells.map(String)).size, 4, t);
    const st = box([], { type: t, x: 3, y: 5 });
    const start = cellsAt(st);
    for (let i = 0; i < 4; i++) assert.ok(T.turn(st, 1), `${t} turns`);
    assert.deepEqual(cellsAt(st), start, `${t}: four turns, the same place`);
    for (let i = 0; i < 4; i++) assert.ok(T.turn(st, -1), `${t} turns back`);
    assert.deepEqual(cellsAt(st), start);
  }
  const o = box([], { type: 'O', x: 3, y: 5 }), square = cellsAt(o);
  const first = () => T.cellsOf(o.piece).find((q) => q.i === 0);
  assert.deepEqual([first().x, first().y], [3, 5]);
  T.turn(o, 1);
  assert.deepEqual(cellsAt(o), square, 'the same square');
  assert.deepEqual([first().x, first().y], [4, 5], 'its first cat went round: a ball on it goes where it is wanted');
});

test('a turn against a wall pushes off it (SRS kicks); a shift stops at walls and cats', () => {
  const st = box([], { type: 'I', rot: 1, x: -2, y: 4 }); // standing in the first column
  assert.deepEqual([...new Set(T.cellsOf(st.piece).map((q) => q.x))], [0]);
  assert.ok(T.turn(st, 1), 'lies down though the wall is there');
  assert.equal(st.piece.x, 0, 'kicked two cells off the wall');
  assert.deepEqual(T.cellsOf(st.piece).map((q) => q.x).sort(), [0, 1, 2, 3]);
  const t = box([], { type: 'T', rot: 3, x: COLS - 2, y: 4 }); // its stem in the last column
  assert.ok(T.cellsOf(t.piece).some((q) => q.x === COLS - 1));
  assert.ok(T.turn(t, 1));
  assert.equal(t.piece.x, COLS - 3, 'a cell off the right wall');
  assert.ok(T.cellsOf(t.piece).every((q) => q.x < COLS));
  const w = box([], { type: 'O', x: 0, y: 3 });
  assert.equal(T.shift(w, -1), false, 'the wall');
  for (let i = 0; i < COLS; i++) T.shift(w, 1);
  assert.equal(w.piece.x, COLS - 2, 'the other wall');
  const c = box(['..1......'], { type: 'O', x: 0, y: ROWS - 2 });
  assert.equal(T.shift(c, 1), false, 'a cat in the way');
});

test('time: a row every fallSec(round), each round faster, the last speed stays; on the ground half a second, 15 moves', () => {
  assert.ok(T.FALL.length >= 7, 'more rounds than the old six levels');
  for (let r = 2; r <= T.FALL.length; r++) assert.ok(T.fallSec(r) < T.fallSec(r - 1), `round ${r} is faster`);
  assert.equal(T.fallSec(T.FALL.length + 5), T.fallSec(T.FALL.length), 'after the last speed the rounds stay at the fastest');
  assert.ok(T.fallSec(1) * ROWS > 10, 'round 1 calm: 13 s across the box');
  assert.ok(T.fallSec(7) * ROWS < 3, 'round 7 hard: under 3 s across');
  const st = box([], { type: 'T', x: 3, y: 0 });
  assert.equal(T.tick(st, T.fallSec(1) - 0.01), null);
  assert.equal(st.piece.y, 0);
  T.tick(st, 0.02);
  assert.equal(st.piece.y, 1, 'a row down');
  st.round = 6;
  T.tick(st, T.fallSec(6) * 3 + 0.001);
  assert.equal(st.piece.y, 4, 'three rows in round 6');
  st.piece = { ...st.piece, y: T.dropY(st) };
  assert.ok(T.grounded(st));
  assert.equal(T.tick(st, T.LOCK_DELAY - 0.01), null, 'it waits on the ground');
  assert.ok(T.shift(st, 1), 'a move on the ground');
  assert.equal(st.lockT, 0, 'starts the wait over');
  let res = null, ground = 0;
  for (let i = 0; i < 40 && !res; i++) { T.shift(st, i % 2 ? 1 : -1); res = T.tick(st, 0.3); ground += 0.3; }
  assert.ok(res && !st.piece, 'it set');
  assert.equal(st.resets, T.MAX_RESETS, 'after fifteen moves on the ground');
  assert.ok(ground > 4, `${ground.toFixed(1)} s on the ground, a move each 0.3 s`);
  assert.equal(res.placed.length, 4);
});

test('rows go and pay 10·30·50·80 × the round, the rows above come down; a row of one fur ×3', () => {
  const left = { 1: ['........0', '........0', '1.......0'], 2: ['........0', '1.......0'], 3: ['1.......0'], 4: ['1........'] };
  for (const [n, pts] of [[1, 10], [2, 30], [3, 50], [4, 80]]) {
    const rows = Array.from({ length: n }, (_, i) => gap8(String(i % 2 ? 1 : 2)));
    const st = box(['1........', ...rows], { ...I_LAST, c: 0 }, 2);
    const res = T.slam(st);
    assert.equal(res.lines, n);
    assert.equal(res.points, pts * 2, `${n} rows in round 2`);
    assert.equal(st.score, pts * 2);
    assert.deepEqual(T.boardRows(st), floor(left[n]), `${n}: the rows above came down`);
  }
  const m = box([gap8('3')], { ...I_LAST, c: 3 });
  const rm = T.slam(m);
  assert.deepEqual(rm.waves[0].murr, [{ row: ROWS - 1, c: 3 }]);
  assert.equal(rm.points, T.LINE_PTS[1] * T.MURR_X);
  assert.equal(m.murrs, 1);
  assert.equal(T.slam(box(['12121212.'], { ...I_LAST, c: 1 })).waves[0].murr.length, 0, 'of two furs: no purr');
});

test('two rows of one fur ×9; a streak of clearing pieces +5 each, over when one clears nothing; an empty box +100 × round', () => {
  const two = box(['4444444..', '4444444..'], { type: 'O', x: COLS - 2, y: 0, c: 4 }, 2);
  const r2 = T.slam(two);
  assert.equal(r2.lines, 2);
  assert.equal(r2.waves[0].points, 30 * 2 * 9);
  assert.ok(r2.perfect, 'nothing left in the box');
  assert.equal(r2.points, 30 * 2 * 9 + 100 * 2);
  const s = box(['0000000..', '0000000..', '1111111..', '2222222..']);
  const a = drop(s, { type: 'O', x: COLS - 2, y: 0, c: 2 }); // the floor row is all fur 2 now, the one over it is not
  assert.deepEqual([a.lines, a.combo, a.comboPts, a.waves[0].murr.length, a.points], [2, 1, 0, 1, 30 * 3]);
  const b = drop(s, { type: 'O', x: COLS - 2, y: 0, c: 0 }); // two rows of fur 0
  assert.deepEqual([b.lines, b.combo, b.comboPts, b.waves[0].murr.length, b.perfect], [2, 2, 5, 2, true]);
  assert.equal(b.points, 30 * 9 + 5 + 100);
  const c = drop(s, { type: 'T', x: 0, y: 0, c: 1 });
  assert.equal(c.lines, 0);
  assert.equal(s.combo, 0, 'no row: the streak is over');
});

test('a «котопад» right after a «котопад» is ×1.5; a piece with no row between keeps it, a smaller clear breaks it', () => {
  const st = box(Array.from({ length: 8 }, (_, i) => gap8(String(i % 2))), { ...I_LAST, c: 2 });
  const a = T.slam(st);
  assert.deepEqual([a.lines, a.b2b, a.points], [4, false, 80]);
  assert.equal(drop(st, { type: 'O', x: 0, y: 0, c: 2 }).lines, 0);
  const b = drop(st, { ...I_LAST, c: 2 });
  assert.deepEqual([b.lines, b.b2b, b.waves[0].points], [4, true, 120]);
  const single = box([gap8('1')], { ...I_LAST, c: 2 });
  single.b2b = true;
  const r = T.slam(single);
  assert.deepEqual([r.lines, r.b2b, single.b2b], [1, false, false]);
});

test('a sleepy cat is liquid: its cats flow down into the pits under them, and the shadow shows where', () => {
  const pits = ['1.1...1..', '111.1.111'];
  const st = box(pits, { type: 'I', x: 0, y: 0, c: 2, k: 'sleepy' });
  const where = T.landing(st).map((q) => `${q.x},${q.y}`).sort();
  const res = T.slam(st);
  assert.deepEqual(res.placed.map((q) => `${q.col},${q.row}`).sort(), where, 'the shadow knew');
  assert.deepEqual(T.boardRows(st), floor(['c.c......', '1c1...1..', '111c1.111']), 'into the pit between two cats, down to the floor of an empty column');
  assert.deepEqual(res.flows.map((f) => [f.col, f.from, f.to]).sort(), [[1, 13, 14], [3, 13, 15]]);
  const awake = box(pits, { type: 'I', x: 0, y: 0, c: 2 });
  T.slam(awake);
  assert.deepEqual(T.boardRows(awake), floor(['2222.....', '1.1...1..', '111.1.111']), 'a cat that is awake leaves the holes');
});

test('a ball of yarn in a cleared row takes every cat of its fur, the rest lie down, and a row they fill goes in a cascade ×2', () => {
  // the floor row has a ball of fur 1 (B); over the hole at column 4 a fur-1 cat holds up a fur-0 one
  const st = box(['....0....', '....1....', '0000.000.', '0B000000.'], { ...I_LAST, c: 0 });
  const res = T.slam(st);
  assert.equal(res.waves.length, 2);
  const [w1, w2] = res.waves;
  assert.deepEqual(w1.rows, [ROWS - 1]);
  assert.deepEqual(w1.balls.map((b) => [b.c, b.col]), [[1, 1]]);
  assert.deepEqual(w1.ran.map((x) => [x.c, x.col, x.row]), [[1, 4, ROWS - 2]], 'the fur-1 cat ran after the ball');
  assert.deepEqual(w1.settle.map((f) => [f.col, f.from, f.to]), [[4, ROWS - 3, ROWS - 1]], 'the fur-0 one lay down into the hole');
  assert.equal(w1.points, T.linePts(1) + T.RUN_PTS * 1);
  assert.deepEqual([w2.k, w2.rows, w2.murr], [2, [ROWS - 1], [{ row: ROWS - 1, c: 0 }]], 'the row it filled goes too, all of fur 0');
  assert.equal(w2.points, T.linePts(1) * T.MURR_X * 2);
  assert.equal(res.points, 12 + 60);
  assert.deepEqual(T.boardRows(st), floor(['........0', '........0']));
  assert.equal(st.yarns, 1);
});

test('the box full at the top does not end the game: the top half runs away and the piece goes in', () => {
  const rows = Array.from({ length: ROWS }, (_, i) => (i % 2 ? '1111.1111' : '22222222.'));
  const st = T.loadRows(T.newGame(3), rows);
  Object.assign(st, { combo: 3, b2b: true, score: 500 });
  assert.equal(T.spawn(st), false, 'no room for the next piece');
  const ran = T.scatter(st);
  assert.equal(ran.length, (ROWS / 2) * (COLS - 1));
  assert.ok(ran.every((x) => x.row < ROWS / 2));
  assert.ok(T.fits(st, st.piece), 'now it fits');
  assert.deepEqual(T.boardRows(st), [...Array(ROWS / 2).fill(EMPTY), ...rows.slice(ROWS / 2)]);
  assert.deepEqual([st.score, st.combo, st.b2b, st.scatters], [500, 0, false, 1], 'no points lost, the streaks start over');
  const over = box([], { type: 'I', rot: 1, x: 2, y: -3 }); // three of its cats above the box
  const res = T.lock(over);
  assert.equal(res.over, true);
  assert.equal(res.placed.length, 1);
});

test('rounds: a goal of rows each (5, then +2), the rows of a round counted, the seconds left paid, the next one anew', () => {
  assert.deepEqual([1, 2, 3, 6].map(T.roundGoal), [5, 7, 9, 15]);
  assert.equal(T.ROUND_SEC, 60);
  const st = box(Array.from({ length: 4 }, () => gap8('1')), { ...I_LAST, c: 2 });
  assert.deepEqual([st.round, st.roundLines], [1, 0], 'a new game is in round 1');
  const a = T.slam(st);
  assert.deepEqual([a.lines, st.roundLines, a.goal], [4, 4, false], '4 of 5');
  st.cells.fill(null);
  const b = drop(st, { type: 'I', x: 0, y: 0, c: 3 }); // nothing
  assert.deepEqual([b.lines, b.goal], [0, false]);
  T.loadRows(st, [gap8('2'), gap8('1')]);
  const c = drop(st, { ...I_LAST, c: 0 });
  assert.deepEqual([c.lines, st.roundLines, c.goal], [2, 6, true], 'the goal met (more rows are fine)');
  const score = st.score;
  assert.equal(T.speedBonus(23.4, 1), 23 * T.BONUS_PTS, 'whole seconds left × BONUS_PTS × the round');
  assert.equal(T.speedBonus(0.6, 3), 0);
  const bonus = T.nextRound(st, 23.4);
  assert.equal(bonus, T.speedBonus(23.4, 1));
  assert.deepEqual([st.round, st.roundLines, st.score, st.rounds], [2, 0, score + bonus, 1], 'round 2 from zero rows, the bonus counted');
  assert.equal(T.nextRound(st, 0), 0);
  assert.equal(st.round, 3);
  const r3 = box([gap8('1')], { ...I_LAST, c: 2 }, 3);
  assert.equal(T.slam(r3).points, T.LINE_PTS[1] * 3, 'points × the round');
});

test('the basket: once a piece; the first swap takes the shelf\'s next, then gives back its own, as it came', () => {
  const st = T.newGame(99);
  T.spawn(st);
  const first = st.piece, next = st.queue[0];
  T.turn(st, 1); T.shift(st, 2);
  assert.equal(T.hold(st), true);
  assert.equal(st.hold.type, first.type);
  assert.equal(st.piece.type, next.type);
  assert.equal(T.hold(st), null, 'once a piece');
  T.slam(st);
  T.spawn(st);
  assert.equal(T.hold(st), true);
  assert.deepEqual([st.piece.type, st.piece.c, st.piece.rot, st.piece.x, st.piece.y], [first.type, first.c, 0, first.x, first.y], 'in its first turn, at the top');
});

// A player of the tests: `think` s a piece, bestMove's place or a random one, dropped at once. Rounds of ROUND_SEC: the goal met,
// the seconds left are paid and the next round (faster) starts; the time out, the game is over. When a piece falls on its own
// sooner than `think` (the fast rounds), the player is late: the later, the likelier the piece goes wrong (a random place).
function game(seed, { think = 1.4, random = false } = {}) {
  const st = T.newGame(seed);
  let left = T.ROUND_SEC, r = seed;
  st.time = 0;
  const rand = () => ((r = (r * 1103515245 + 12345) >>> 0) / 4294967296);
  if (!T.spawn(st)) T.scatter(st);
  for (;;) {
    const own = T.fallSec(st.round) * (T.dropY(st) - st.piece.y) + T.LOCK_DELAY; // s the piece takes to set by itself
    const spent = Math.min(think, own), late = think > own && rand() < (think - own) / think;
    if (spent >= left) { st.time += left; break; }
    left -= spent; st.time += spent;
    const m = random || late ? { rot: Math.floor(rand() * 4), x: Math.floor(rand() * COLS) - 1 } : T.bestMove(st);
    for (let i = 0; i < m.rot; i++) T.turn(st, 1);
    for (let k = 0; k < COLS && st.piece.x < m.x; k++) T.shift(st, 1);
    for (let k = 0; k < COLS && st.piece.x > m.x; k++) T.shift(st, -1);
    const res = T.slam(st);
    const show = (res.lines ? 0.5 : 0) + (res.waves.some((w) => w.ran.length) ? 1.2 : 0);
    if (res.goal) { T.nextRound(st, left); left = T.ROUND_SEC; st.time += show + T.ROUND_PAUSE; }
    else { left -= show; st.time += show; }
    if (res.over) { T.scatter(st); left -= 1; st.time += 1; }
    if (!T.spawn(st)) { T.scatter(st); left -= 1; st.time += 1; }
    if (left <= 0) break;
  }
  return st;
}

test('rounds of play: a careful player clears 4–6 and reaches about par, a fast one more, a random one not round 1; a full box never ends it', () => {
  const avg = (games, f) => games.reduce((a, s) => a + f(s), 0) / games.length;
  const careful = Array.from({ length: 12 }, (_, i) => game(i + 1, { think: 1.4 }));
  const fast = Array.from({ length: 12 }, (_, i) => game(i + 1, { think: 1.0 }));
  const wild = Array.from({ length: 12 }, (_, i) => game(i + 1, { random: true }));
  const par = T.def.par, c = avg(careful, (s) => s.score), cleared = avg(careful, (s) => s.rounds);
  assert.ok(cleared >= 4 && cleared <= 6, `careful: ${cleared.toFixed(1)} rounds cleared`);
  assert.ok(careful.every((s) => s.rounds >= 2), 'everyone careful gets past round 2');
  assert.ok(avg(careful, (s) => s.time) > 3 * 60, `careful: ${avg(careful, (s) => s.time).toFixed(0)} s of play`);
  assert.ok(c > par * 0.7 && c < par * 1.4, `careful: ${c}`);
  assert.ok(avg(fast, (s) => s.score) > c, 'faster is more');
  assert.ok(avg(fast, (s) => s.rounds) >= cleared, 'a faster one gets further');
  assert.ok(wild.every((s) => s.rounds === 0), 'a random player does not clear round 1');
  assert.ok(avg(wild, (s) => s.score) < par * 0.05, `random: ${avg(wild, (s) => s.score)}`);
  assert.ok(avg(wild, (s) => s.scatters) >= 1, 'a random player fills the box, and the game goes on');
  assert.ok(avg(careful, (s) => s.yarns) >= 1, 'a ball takes its fur now and then');
  assert.ok(careful.some((s) => s.murrs > 0), 'a row of one fur comes even to a bot blind to furs');
});

test('sounds: it plays only what loads with it (its list or the shell\'s) and all of its list; its own two are small', () => {
  const played = [...src.matchAll(/\bsound\('([\w-]+)'|\bcombo\([^']*?, '([\w-]+)'/g)].map((m) => m[1] || m[2]);
  const loaded = new Set([...T.sfx, ...GAME_SFX.shell]);
  for (const n of played) assert.ok(loaded.has(n), `plays «${n}», which does not load with it`);
  for (const n of T.sfx) assert.ok(played.includes(n), `loads «${n}» and never plays it`);
  const manifest = new Set(JSON.parse(readFileSync(new URL('../public/sfx/manifest.json', import.meta.url), 'utf8')).sounds.map((s) => s.name));
  for (const n of ['plop', 'murr']) {
    assert.ok(manifest.has(n), `${n} in the manifest`);
    for (const ext of ['webm', 'mp3']) { const size = statSync(new URL(`../public/sfx/${n}.${ext}`, import.meta.url)).size; assert.ok(size > 500 && size < 20_000, `${n}.${ext}: ${size}`); }
  }
  assert.match(src, /combo\(step, 'chime'/, 'the streak climbs on the music box');
  assert.match(src, /sound\('murr'/, 'a row of one fur purrs');
});

test('a sleepy cat has her eyes shut: the open ones of catHeadSVG are replaced', () => {
  const svg = catHeadSVG({ look: { fur: '#9a9a9a' } }, { size: 100 });
  assert.match(svg, /<g class="eyes">/, 'pet.js still draws the eyes in one group');
  const shut = T.sleepyHead(svg);
  assert.doesNotMatch(shut, /<g class="eyes">/);
  assert.equal((shut.match(/Q-20 9|Q20 9/g) || []).length, 2, 'two lids');
  assert.match(T.sleepyHead(svg, true), /#efe6dd/, 'light lids on a black cat');
});

test('the look: the window\'s sky is the round\'s (morning, day, evening, night, the northern lights), each round new, the wall light', () => {
  assert.deepEqual([1, 2, 3, 4, 5].map((r) => T.skyFor(r).key), ['morning', 'day', 'evening', 'night', 'aurora']);
  for (const r of [0, -3, NaN, undefined, 1.7]) assert.equal(T.skyFor(r).key, 'morning', String(r));
  for (let r = 2; r <= 12; r++) assert.notEqual(T.skyFor(r).key, T.skyFor(r - 1).key, `round ${r} looks like the one before`);
  assert.equal(T.skyFor(9).key, T.skyFor(9).key);
  const luma = (hex) => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255; };
  for (let r = 1; r <= 12; r++) {
    const s = T.skyFor(r);
    assert.ok(luma(s.wall) > 0.85, `round ${r}: the HUD is dark text on the wall`);
    for (const k of ['top', 'mid', 'low', 'roofs']) assert.match(s[k], /^#[0-9a-f]{6}$/, `${r} ${k}`);
  }
  assert.ok(T.skyFor(1).sun && !T.skyFor(1).stars, 'a morning sun, no stars');
  assert.ok(T.skyFor(4).moon && T.skyFor(4).stars > 10 && !T.skyFor(4).sun, 'a night of a moon and stars');
  assert.ok(T.skyFor(5).aurora && T.skyFor(8).aurora);
  assert.ok(T.SKIES.every((s) => s.stars <= 30 && s.clouds <= 3), 'a few dozen moving things at most');
});

test('the title scene: the name above the shell\'s countdown and rules card, the box below them, on a phone of 320 px and bigger', () => {
  // the countdown and the card as they stand on the screen (style.css .game-center.intro), top of the one and bottom of the other
  for (const [W, H, count, card] of [[320, 640, 165, 400], [393, 852, 270, 505], [360, 740, 215, 450]]) {
    const I = T.introLayout(W, H);
    assert.ok(I.logo.y >= 50, `${W}×${H}: under the HUD`);
    assert.ok(I.logo.y + I.logo.h <= count, `${W}×${H}: the name ends over the countdown`);
    assert.ok(I.logo.h >= 60, `${W}×${H}: room for big letters`);
    assert.ok(I.box.y >= card + 60, `${W}×${H}: the box stands under the card, with room to fall`);
    assert.ok(I.box.y + I.box.h <= H && I.box.x >= 0 && I.box.x + I.box.w <= W, `${W}×${H}: the box on the screen`);
    assert.ok(I.fall < I.box.y && I.fall > card - 60, `${W}×${H}: the cats come from behind the card`);
  }
});

test('the look stays cheap: baked layers, no shadowBlur or filter a frame, particles capped, the intro loop stops', () => {
  const screen = src.slice(src.indexOf('export function play('));
  assert.doesNotMatch(screen, /\.filter\s*=/, 'no canvas filter');
  const blur = [...screen.matchAll(/shadowBlur/g)].map((m) => m.index);
  const bakes = [screen.indexOf('function bakeIntro('), screen.indexOf('function introCat(')];
  assert.ok(blur.length && blur.every((i) => i > bakes[0] && i < bakes[1]), 'shadowBlur only while baking the title letters');
  assert.ok(Number(src.match(/const PARTS = (\d+)/)[1]) <= 48, 'a few dozen sparkles at most');
  assert.match(screen, /if \(parts\.length >= PARTS\) return;/);
  assert.match(screen, /if \(!intro \|\| running \|\| g\.isStopped\(\)\) \{ intro = null; return; \}/, 'the title loop ends at the start and when the game is closed');
  assert.match(screen, /running = true; intro = null;/);
});
