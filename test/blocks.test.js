// «Котики на пледе» (GAMES.blocks, first in «🧪 Лаборатория»): the plaid of public/play/blocks-board.js played in node — the figures, lines, the streak,
// the fish and the clock (60 s, +20 a level), boxes, the ball of yarn, levels, a stuck tray, the seed, and bots over whole games (what def.par is
// chosen from). The contract of a game module (def, sfx files, play) is test/game-lab.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import * as P from '../public/play/blocks-board.js';
import { def, sfx } from '../public/play/blocks.js';
import { sceneFor, ribbonX, windowBox, SKIES, PLAIDS, DETAILS } from '../public/play/blocks-art.js';
import { GAME_SFX, GAME_MODULES } from '../public/games.js';

const E = '........';
const at = (r, c) => r * P.SIZE + c;
/** A plaid of rows; the rest empty. */
const rows = (...top) => [...top, ...Array(P.SIZE - top.length).fill(E)];
/** After every move: no full line stays, the tray is three or fewer of different furs, the fish is never in a box. */
function settled(b) {
  const full = P.boardRows(b);
  for (let r = 0; r < P.SIZE; r++) assert.ok(/[.~]/.test(full[r]), `row ${r} is not left full`);
  for (let c = 0; c < P.SIZE; c++) assert.ok(full.some((line) => /[.~]/.test(line[c])), `column ${c} is not left full`);
  const furs = b.tray.filter(Boolean).map((p) => p.fur);
  assert.equal(new Set(furs).size, furs.length, 'three different furs');
  if (b.fish >= 0) assert.ok(!b.cells[b.fish]?.box, 'no fish in a box');
}
const checker = () => Array.from({ length: P.SIZE }, (_, r) => Array.from({ length: P.SIZE }, (_, c) => ((r + c) % 2 ? '.' : String((r + c) % 5))).join(''));

test('the figures: as drawn, no turning; small ones at level 1, bigger ones with the levels', () => {
  for (const [key, s] of Object.entries(P.SHAPES)) {
    assert.equal(s.key, key);
    assert.equal(s.n, s.cells.length);
    for (let r = 0; r < s.h; r++) for (let c = 0; c < s.w; c++) assert.equal(!!(s.masks[r] & (1 << c)), s.cells.some(([y, x]) => y === r && x === c), key);
    for (let r = 0; r < s.h; r++) assert.ok(s.masks[r], `${key}: no empty row`);
    for (let c = 0; c < s.w; c++) assert.ok(s.cells.some(([, x]) => x === c), `${key}: no empty column`);
  }
  assert.equal(new Set(Object.values(P.SHAPES).map((s) => `${s.w}:${s.masks}`)).size, Object.keys(P.SHAPES).length, 'no form twice');
  const biggest = (L) => Math.max(...P.pool(L).map(([k]) => P.SHAPES[k].n));
  assert.deepEqual([1, 2, 3, 4, 5].map(biggest), [4, 4, 6, 9, 9]);
  assert.ok(!P.pool(1).some(([k]) => /^(l4|t4|s4|i5|v5|r6|o9)/.test(k)), 'level 1: lines, corners, squares');
  assert.ok(P.pool(2).some(([k]) => k.startsWith('t4')) && !P.pool(2).some(([k]) => k.startsWith('i5')));
  assert.deepEqual(P.pool(12), P.pool(5), 'from level 5 on the figures stay');
  assert.ok(P.pool(1).every(([, w]) => w > 0));
});

test('a new game: an empty plaid, a fish on it, three figures of three furs; the same seed, the same game', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const b = P.newGame(seed);
    assert.ok(b.cells.every((x) => x === null));
    assert.ok(b.fish >= 0 && b.fish < P.N);
    assert.equal(b.tray.length, 3);
    assert.equal(new Set(b.tray.map((p) => p.fur)).size, 3);
    assert.ok(b.tray.every((p) => P.pool(1).some(([k]) => k === p.shape) && p.fur >= 0 && p.fur < P.FURS));
    assert.deepEqual([b.score, b.level, b.streak, b.seconds, b.yarn], [0, 1, 0, 0, false]);
  }
  const play = (b) => { for (let k = 0; k < 9; k++) { const slot = b.tray.findIndex((p) => p && P.spots(b, p.shape).length); const [r, c] = P.spots(b, b.tray[slot].shape)[0]; P.place(b, slot, r, c); } return b; };
  assert.deepEqual(play(P.newGame(42)), play(P.newGame(42)), 'the same moves from the same seed: the same game');
  assert.notDeepEqual(P.newGame(42).tray, P.newGame(43).tray);
});

test('a figure goes where it fits, as it is; its kittens are of its fur, a point each; three down, three new', () => {
  const b = P.boardFrom(rows('0.......'), { tray: ['i3.0', 'o4', 'l4.0'] });
  assert.equal(P.place(b, 0, 0, 0), null, 'not on a kitten');
  assert.equal(P.place(b, 0, 0, 6), null, 'not over the edge');
  assert.equal(P.place(b, 0, -1, 2), null);
  assert.equal(P.place(b, 0, 8, 0), null);
  assert.equal(P.fits(b, 'i3.0', 0, 5), true);
  const ev = P.place(b, 0, 0, 1);
  assert.deepEqual([ev.cells, ev.points, ev.lines, ev.dealt], [[1, 2, 3], 3, 0, null]);
  assert.equal(P.boardRows(b)[0], '0000....');
  assert.equal(b.tray[0], null);
  assert.equal(P.place(b, 0, 2, 2), null, 'a figure goes once');
  P.place(b, 1, 2, 0);
  const last = P.place(b, 2, 4, 0);
  assert.deepEqual(P.boardRows(b).slice(0, 7).map((x) => x.replace('~', '.')), ['0000....', E, '11......', '11......', '2.......', '2.......', '22......']);
  assert.equal(b.score, 3 + 4 + 4);
  assert.ok(last.dealt && b.tray.every(Boolean), 'the next three come when all three are down');
  assert.equal(b.trays, 1);
});

test('full rows and columns empty at once, the crossing once; n lines at once 10·(1+…+n)', () => {
  assert.deepEqual([1, 2, 3, 4].map(P.linePoints), [10, 30, 60, 100]);
  const b = P.boardFrom(['1111111.', ...Array(6).fill('.......2'), '...3...2'], { tray: ['dot', 'dot', 'i2.0'] });
  const ev = P.place(b, 0, 0, 7);
  assert.deepEqual([ev.rows, ev.cols, ev.lines], [[0], [7], 2]);
  assert.equal(ev.jumped.length, 7 + 7 + 1, 'the dot itself jumps too; the crossing once');
  assert.ok(ev.jumped.every((k) => k.i < 8 || k.i % 8 === 7));
  assert.deepEqual([ev.linePts, ev.mult, ev.points], [30, 1, 31]);
  assert.deepEqual(P.boardRows(b), rows(E, E, E, E, E, E, E, '...3....'));
  // a row alone, a column alone
  const row = P.place(P.boardFrom(rows('.1111111', '3'), { tray: ['dot'] }), 0, 0, 0);
  assert.deepEqual([row.rows, row.cols, row.linePts], [[0], [], 10]);
  const col = P.place(P.boardFrom(['.', ...Array(7).fill('4')], { tray: ['dot'] }), 0, 0, 0);
  assert.deepEqual([col.rows, col.cols], [[], [0]]);
});

test('the streak: a clear at least every 3 moves multiplies the next, up to ×5; it sounds a step higher each clear', () => {
  const b = P.boardFrom(rows('1111111.', E, '3'), { tray: ['dot', 'dot', 'dot'], streak: 4, grace: 1 });
  const ev = P.place(b, 0, 0, 7);
  assert.deepEqual([ev.streak, ev.mult, ev.linePts, ev.grace, ev.voice], [5, 5, 50, P.GRACE, 5]);
  const top = P.place(P.boardFrom(rows('1111111.', E, '3'), { tray: ['dot'], streak: 9, grace: 2 }), 0, 0, 7);
  assert.deepEqual([top.mult, top.linePts], [P.MULT_MAX, 10 * P.MULT_MAX], 'the multiplier stops at ×5');
  assert.equal(P.boardFrom([], {}).best, 0);
  // two lines at once: one step of the streak, the sound one step more
  const two = P.place(P.boardFrom(['1111111.', ...Array(6).fill('.......2'), '...3...2'], { tray: ['dot'], streak: 1, grace: 2 }), 0, 0, 7);
  assert.deepEqual([two.streak, two.mult, two.linePts, two.voice], [2, 2, 60, 3]);
  // three moves with no line: the streak is over
  const c = P.boardFrom(rows(E, E, '3'), { tray: ['dot', 'dot', 'dot'], streak: 3, grace: P.GRACE });
  assert.deepEqual([P.place(c, 0, 7, 0).grace, c.streak], [2, 3]);
  assert.deepEqual([P.place(c, 1, 7, 2).grace, c.streak], [1, 3]);
  const over = P.place(c, 2, 7, 4);
  assert.deepEqual([over.broke, over.streak, c.streak, over.voice], [3, 0, 0, 0]);
});

test('a fish: a line through it gives the clock 4 seconds; the next one comes with the next tray', () => {
  const b = P.boardFrom(rows('1111111.', E, E, E, E, '.....3'), { tray: ['dot', 'dot', 'dot'], fish: at(0, 3) });
  assert.equal(P.boardRows(b)[0], '1111111.', 'under a kitten it waits');
  const ev = P.place(b, 0, 0, 7);
  assert.deepEqual([ev.fish, ev.seconds, b.seconds, b.fish, b.fishes], [{ i: 3 }, P.FISH_SEC, P.FISH_SEC, -1, 1]);
  assert.equal(P.FISH_SEC, 4);
  P.place(b, 1, 7, 7);
  const third = P.place(b, 2, 7, 0);
  assert.ok(third.dealt && third.fishNew >= 0 && b.fish === third.fishNew && !b.cells[b.fish], 'a new fish on a free cell');
  // a line elsewhere leaves it; the ball's cross catches it even on a free cell
  const d = P.boardFrom(rows('1111111.', E, '..3'), { tray: ['dot'], fish: at(4, 4) });
  assert.equal(P.place(d, 0, 0, 7).fish, null);
  assert.equal(d.fish, at(4, 4));
  const y = P.boardFrom(rows(E, '3'), { tray: ['dot'], fish: at(4, 4), yarn: true });
  assert.deepEqual(P.throwYarn(y, 2, 4).fish, { i: at(4, 4) });
});

test('a box fills its cell for the lines; the first line knocks its lid off, the second lets its kitten out', () => {
  const b = P.boardFrom(rows('111B111.', E, '..3'), { tray: ['dot', 'dot', 'dot'] });
  const first = P.place(b, 0, 0, 7);
  assert.deepEqual([first.rows, first.jumped.length, first.boxes, first.bonus], [[0], 7, [{ i: 3, id: b.cells[3].id, fur: 0, left: 1 }], 0]);
  assert.equal(P.boardRows(b)[0], '...b....', 'the box stays, open');
  const second = P.place(P.boardFrom(rows('111b111.', E, '..3'), { tray: ['dot'] }), 0, 0, 7);
  assert.deepEqual([second.boxes[0].left, second.bonus, second.points], [0, P.BOX_PTS, 1 + 10 + 50]);
  const c = P.boardFrom(rows('111b111.', E, '..3'), { tray: ['dot'] });
  P.place(c, 0, 0, 7);
  assert.deepEqual([c.cells[3], c.freed], [null, 1]);
  // a row and a column through a box in one move: one hit
  const y = P.boardFrom(rows('.......B', E, '3'), { tray: ['dot'], yarn: true });
  const ev = P.throwYarn(y, 0, 7);
  assert.deepEqual(ev.boxes.map((x) => x.left), [1]);
  assert.equal(P.place(P.boardFrom(rows('B.'), { tray: ['dot'] }), 0, 0, 0), null, 'nothing goes on a box');
});

test('an emptied plaid: +300 and 5 seconds; boxes left on it are not empty', () => {
  const b = P.boardFrom(rows('1111111.'), { tray: ['dot', 'i2.0', 'i2.0'] });
  const ev = P.place(b, 0, 0, 7);
  assert.deepEqual([ev.perfect, ev.bonus, ev.points, ev.seconds, b.perfects], [true, P.PERFECT_PTS, 1 + 10 + 300, P.PERFECT_SEC, 1]);
  const box = P.place(P.boardFrom(rows('1111111.', E, '....B'), { tray: ['dot'] }), 0, 0, 7);
  assert.equal(box.perfect, false);
});

test('the ball of yarn: every 4th clear of a streak; its row and column empty wherever it lands; with it the cat is never stuck', () => {
  const b = P.boardFrom(rows('1111111.', E, '..3'), { tray: ['dot', 'dot', 'dot'], streak: 3, grace: 2 });
  const ev = P.place(b, 0, 0, 7);
  assert.deepEqual([ev.streak, ev.yarnGot, b.yarn], [4, true, true]);
  const held = P.boardFrom(rows('1111111.', E, '..3'), { tray: ['dot'], streak: 7, grace: 2, yarn: true });
  assert.equal(P.place(held, 0, 0, 7).yarnGot, false, 'one ball at a time');
  assert.equal(P.throwYarn(P.boardFrom(rows(E)), 0, 0), null, 'no ball, no throw');
  assert.equal(P.throwYarn(P.boardFrom(rows(E), { yarn: true }), 8, 0), null, 'on the plaid only');
  const y = P.boardFrom(rows('12.34...', E, E, '....0...', '0000.000', '....4...', E, '....2...'), { tray: ['o4', null, null], yarn: true, streak: 1, grace: 1 });
  const cross = P.throwYarn(y, 4, 4);
  assert.deepEqual([cross.rows, cross.cols, cross.lines, cross.streak, cross.mult, cross.linePts], [[4], [4], 2, 2, 2, 60]);
  assert.equal(cross.jumped.length, 7 + 4, 'every kitten in the row and the column, wherever the ball lands');
  assert.deepEqual(P.boardRows(y), rows('12.3....'));
  assert.equal(y.yarn, false);
  assert.equal(y.tray[0].shape, 'o4', 'the tray stays as it was');
  const chk = checker();
  assert.equal(P.stuck(P.boardFrom(chk, { tray: ['o4', 'i2.0', 'i3.1'] })), true);
  assert.equal(P.stuck(P.boardFrom(chk, { tray: ['o4', 'i2.0', 'i3.1'], yarn: true })), false);
});

test('levels at 0, 3, 7, 12, 18, 25, 35, 48 lines; a new level drops boxes: never on the fish, never filling a line, never leaving the tray stuck', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(P.levelLines), [0, 3, 7, 12, 18, 25]);
  // a level takes one line more than the one before (3, 4, 5, 6, 7), from level 6 on three more (10, 13, 16…):
  // each +20 s costs more lines, so a fast game still ends
  assert.deepEqual([7, 8, 9, 10].map(P.levelLines), [35, 48, 64, 83]);
  const need = (L) => P.levelLines(L + 1) - P.levelLines(L);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(need), [3, 4, 5, 6, 7, 10, 13, 16]);
  for (let L = 6; L < 30; L++) assert.equal(need(L + 1) - need(L), 3, `level ${L}`);
  assert.deepEqual([0, 2, 3, 6, 7, 11, 12, 17, 18, 100].map(P.levelOf), [1, 1, 2, 2, 3, 3, 4, 4, 5, P.levelOf(100)]);
  assert.ok(P.levelLines(P.levelOf(100)) <= 100 && P.levelLines(P.levelOf(100) + 1) > 100);
  assert.deepEqual([1, 2, 3, 4, 9].map(P.boxesAt), [0, 1, 2, 3, 3]);
  for (let seed = 1; seed <= 60; seed++) {
    const b = P.boardFrom(rows('1111111.', '2222.222', '..3', E, '4444444.'), { seed, lines: 2, tray: ['dot', 'o4', 'i2.0'], fish: at(6, 6) });
    const ev = P.place(b, 0, 0, 7);
    assert.deepEqual(ev.level, { from: 1, to: 2, sec: P.LEVEL_SEC });
    assert.equal(ev.dropped.length, 1);
    const i = ev.dropped[0].i;
    assert.ok(b.cells[i].box === P.BOX_HITS && i !== at(6, 6), 'a closed box, not on the fish');
    assert.ok(i !== at(1, 4) && i !== at(4, 7), 'not where it would fill a line');
    settled(b);
    assert.ok(!P.stuck(b));
  }
  // at level 4 three drop
  const b = P.boardFrom(rows('1111111.', E, '..3'), { lines: 11, level: 3, tray: ['dot', 'dot', 'dot'] });
  assert.equal(P.place(b, 0, 0, 7).dropped.length, 3);
});

test('the clock: 60 seconds at the start, every new level +20 of them, on top of the fish', () => {
  assert.deepEqual([P.START_SEC, P.LEVEL_SEC], [60, 20]);
  const b = P.boardFrom(rows('1111111.', E, '..3'), { lines: 2, tray: ['dot', 'dot', 'dot'], fish: at(0, 2) });
  const ev = P.place(b, 0, 0, 7);
  assert.deepEqual(ev.level, { from: 1, to: 2, sec: P.LEVEL_SEC });
  assert.deepEqual([ev.seconds, b.seconds], [P.FISH_SEC + P.LEVEL_SEC, P.FISH_SEC + P.LEVEL_SEC], 'the fish and the level both');
  // a line that brings no new level brings no seconds
  const same = P.place(P.boardFrom(rows('1111111.', E, '..3'), { lines: 3, level: 2, tray: ['dot'] }), 0, 0, 7);
  assert.deepEqual([same.level, same.seconds], [null, 0]);
  // two levels at once (a cross of lines over two thresholds): +20 each
  const two = P.boardFrom(['1111111.', ...Array(6).fill('.......2'), '...3...2'], { lines: 5, level: 2, tray: ['dot'] });
  const ev2 = P.place(two, 0, 0, 7);
  assert.deepEqual([ev2.level, ev2.seconds], [{ from: 2, to: 3, sec: P.LEVEL_SEC }, P.LEVEL_SEC]);
  const jump = P.place(P.boardFrom(['1111111.', ...Array(6).fill('.......2'), '...3...2'], { lines: 11, level: 3, tray: ['dot'] }), 0, 0, 7);
  assert.ok(jump.level.to - jump.level.from >= 1 && jump.level.sec === P.LEVEL_SEC * (jump.level.to - jump.level.from));
});

test('nothing fits: the cat shakes the tray out — the streak ends, the clock pays 5 seconds, small figures that each fit come', () => {
  const chk = checker();
  chk[0] = `.${chk[0].slice(1)}`;
  const b = P.boardFrom(chk, { tray: ['dot', 'o4', 'i3.0'], streak: 2, grace: 3 });
  const ev = P.place(b, 0, 0, 0);
  assert.equal(ev.stuck, true);
  assert.equal(P.stuck(b), true);
  const u = P.unstick(b);
  assert.deepEqual([u.seconds, b.seconds, b.streak, b.grace, b.stucks, u.lost.map((p) => p.shape)], [-P.STUCK_SEC, -5, 0, 0, 1, ['o4', 'i3.0']]);
  assert.equal(P.STUCK_SEC, 5);
  assert.ok(b.tray.every((p) => p && P.spots(b, p.shape).length > 0), 'each of the new ones fits');
  assert.equal(new Set(b.tray.map((p) => p.fur)).size, 3);
  assert.equal(P.stuck(b), false);
  assert.deepEqual(u.dealt.map((p) => p.shape), b.tray.map((p) => p.shape));
  assert.ok(b.tray.every((p) => P.usable(b, b.tray.indexOf(p))));
});

test('preview: the lines a held figure would empty there; the ball: its row and column', () => {
  const b = P.boardFrom(rows('1111111.', E, '..3'), { tray: ['dot', 'i2.1', null] });
  assert.deepEqual(P.preview(b, 0, 0, 7), { rows: [0], cols: [] });
  assert.deepEqual(P.preview(b, 1, 0, 7), { rows: [0], cols: [] });
  assert.deepEqual(P.preview(b, 0, 1, 7), { rows: [], cols: [] });
  assert.deepEqual(P.preview(b, 0, 0, 0), { rows: [], cols: [] }, 'it does not fit there');
  assert.deepEqual(P.preview(b, 2, 3, 3), { rows: [], cols: [] }, 'an empty slot');
  assert.deepEqual(P.preview(b, -1, 3, 5), { rows: [3], cols: [5] });
});

test('boardFrom and boardRows read each other', () => {
  const r = rows('0.1.2.3.', '4B.b....', '...~....');
  assert.deepEqual(P.boardRows(P.boardFrom(r)), r);
  assert.deepEqual(P.boardRows(P.newGame(5)).join('').replace(/[.~]/g, ''), '');
});

// ---- whole games: a player at a human pace (seconds a move), the clock as in the game (START_SEC + b.seconds)
function game(seed, pick, pace) {
  const b = P.newGame(seed);
  let t = 0, moves = 0;
  while (t < P.START_SEC + b.seconds) {
    const m = pick(b);
    const ev = m.slot < 0 ? P.throwYarn(b, m.r, m.c) : P.place(b, m.slot, m.r, m.c);
    assert.ok(ev, 'a legal move');
    settled(b);
    moves++;
    t += pace;
    if (ev.stuck) { P.unstick(b); t += 1.2; assert.equal(P.stuck(b), false); }
  }
  return { b, moves, len: Math.min(t, P.START_SEC + b.seconds) };
}
const all = (b) => b.tray.flatMap((p, slot) => (p ? P.spots(b, p.shape).map(([r, c]) => ({ slot, r, c })) : []));
/** A player who puts any figure anywhere it fits (its own generator: the same games every run). */
function randomPlayer(seed) {
  const g = { s: seed };
  return (b) => { const m = all(b); return m.length ? m[Math.floor(P.random(g) * m.length)] : { slot: -1, r: 3, c: 3 }; };
}
/** A plain good player: the most lines, the fish, kittens close together; the ball when the plaid is crowded. */
function greedy(b) {
  const m0 = P.masks(b), filled = (r, c) => r < 0 || c < 0 || r >= P.SIZE || c >= P.SIZE || !!(m0[r] & (1 << c));
  let best = null, bs = -1e9;
  for (const m of all(b)) {
    const s = P.SHAPES[b.tray[m.slot].shape], pv = P.preview(b, m.slot, m.r, m.c), n = pv.rows.length + pv.cols.length;
    let touch = 0;
    for (const [dr, dc] of s.cells) for (const [y, x] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) touch += filled(m.r + dr + y, m.c + dc + x) ? 1 : 0;
    const fish = b.fish >= 0 && (pv.rows.includes(Math.floor(b.fish / 8)) || pv.cols.includes(b.fish % 8)) ? 30 : 0;
    const sc = n * 40 + fish + touch * 2 + s.n;
    if (sc > bs) { bs = sc; best = m; }
  }
  if (b.yarn && (!best || b.cells.filter(Boolean).length > 36)) return { slot: -1, r: 3, c: 3 };
  return best || { slot: -1, r: 3, c: 3 };
}
const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];

test('whole games: every move legal, nothing left full; a good player plays 3–5 minutes, a beginner about one; the par is for a good player', () => {
  const rnd = Array.from({ length: 30 }, (_, i) => game(100 + i, randomPlayer(i + 1), 1.6));
  const slow = Array.from({ length: 30 }, (_, i) => game(100 + i, randomPlayer(i + 1), 2.5)); // a beginner: slow and anywhere
  const good = Array.from({ length: 30 }, (_, i) => game(200 + i, greedy, 2.2));
  for (const g of [...rnd, ...slow, ...good]) assert.ok(g.len >= 40 && g.len <= 330, `a game of ${g.len.toFixed(0)} s`);
  const glen = median(good.map((g) => g.len)), blen = median(slow.map((g) => g.len));
  assert.ok(glen >= 180 && glen <= 300, `a good game lasts ${glen.toFixed(0)} s`);
  assert.ok(blen >= 55 && blen <= 100, `a beginner's game lasts ${blen.toFixed(0)} s`);
  assert.ok(median(slow.map((g) => g.b.level)) <= 3, 'a beginner sees a level or two, no more');
  assert.ok(median(good.map((g) => g.b.level)) >= 6, 'a good player climbs: the levels are where the minutes come from');
  const rs = median(rnd.map((g) => g.b.score)), gs = median(good.map((g) => g.b.score)), top = Math.max(...good.map((g) => g.b.score));
  assert.ok(rs < def.par * 0.5, `random: ${rs}`);
  assert.ok(gs > rs * 1.3 && gs > def.par * 0.35 && gs < def.par, `good: ${gs} against the par ${def.par}`);
  assert.ok(top > def.par * 0.8, `the best good game: ${top}`);
  assert.ok(good.some((g) => g.b.freed > 0) && good.some((g) => g.b.fishes >= 3), 'kittens out of boxes, fish caught');
  assert.ok(median(rnd.map((g) => g.b.stucks)) >= 1, 'a random player gets stuck now and then');
  // a fast good player (1.3 s a move) outruns the levels for longer, but the clock still wins within about 7 minutes
  const fast = Array.from({ length: 10 }, (_, i) => game(300 + i, greedy, 1.3));
  for (const g of fast) assert.ok(g.len <= 420, `a fast game of ${g.len.toFixed(0)} s`);
});

test('the rules card: its rules say the numbers of the game; it loads and plays its own sounds, all of them, small files', async () => {
  assert.equal(GAME_MODULES.blocks, './play/blocks.js', 'runGame loads it');
  assert.equal((await import(new URL('../public/play/blocks.js', import.meta.url))).def, def);
  assert.deepEqual(def.rules, [['линия', `+${P.linePoints(1)}`], ['новый уровень', `+${P.LEVEL_SEC} с`], ['🐟', `+${P.FISH_SEC} с`]]);
  assert.match(def.desc, new RegExp(`${P.START_SEC} с`), 'the start of the clock');
  assert.match(def.desc, new RegExp(`уровень.*\\+${P.LEVEL_SEC} с`, 'i'));
  assert.ok(def.name && def.emoji && def.desc && def.how && def.par > 0);
  const src = readFileSync(new URL('../public/play/blocks.js', import.meta.url), 'utf8');
  const played = new Set([...src.matchAll(/\bsound\('([\w-]+)'|\bcombo\([^'\n]*?, '([\w-]+)'/g)].map((m) => m[1] || m[2]));
  const loaded = new Set([...sfx, ...GAME_SFX.shell]);
  for (const n of played) assert.ok(loaded.has(n), `plays «${n}», which does not load with it`);
  for (const n of sfx) assert.ok(played.has(n), `loads «${n}» and never plays it`);
  const manifest = new Set(JSON.parse(readFileSync(new URL('../public/sfx/manifest.json', import.meta.url), 'utf8')).sounds.map((s) => s.name));
  for (const n of sfx) {
    assert.ok(manifest.has(n), `«${n}» in manifest.json`);
    for (const ext of ['webm', 'mp3']) { const size = statSync(new URL(`../public/sfx/${n}.${ext}`, import.meta.url)).size; assert.ok(size > 500 && size < 20_000, `${n}.${ext}: ${size}`); }
  }
});

// ---- the look (public/play/blocks-art.js): the scene of a level, the ribbon's way, the window between the HUD's numbers
test('сцена уровня: 1 это утро на терракоте; соседние уровни другие; вещей в комнате больше, не больше пяти', () => {
  const one = sceneFor(1);
  assert.equal(one.sky.id, 'утро'); assert.equal(one.plaid.id, 'терракота'); assert.deepEqual(one.details, []);
  for (const bad of [0, -3, NaN, undefined, 'x']) assert.equal(sceneFor(bad).level, 1, String(bad));
  assert.equal(sceneFor(2.7).level, 2);
  let had = 0;
  for (let L = 1; L <= 40; L++) {
    const a = sceneFor(L), n = sceneFor(L + 1);
    assert.notEqual(a.sky.id, n.sky.id, `sky ${L}`); assert.notEqual(a.plaid.id, n.plaid.id, `plaid ${L}`);
    assert.ok(a.details.length >= had && a.details.length <= DETAILS.length, `details ${L}`); had = a.details.length;
  }
  assert.equal(sceneFor(6).details.length, DETAILS.length);
  const lamp = (id) => SKIES.find((s) => s.id === id).lamp;
  assert.ok(lamp('ночь') > lamp('день') && lamp('сумерки') > lamp('утро'), 'the lamp is brighter at night');
});

test('плед: клетки светлые у каждого цвета (котики на них главное)', () => {
  const lum = (hex) => { const v = parseInt(hex.slice(1), 16); return (0.2126 * (v >> 16) + 0.7152 * ((v >> 8) & 255) + 0.0722 * (v & 255)) / 255; };
  for (const p of PLAIDS) for (const c of p.cell) assert.ok(lum(c) > 0.88, `${p.id} ${c}`);
});

test('лента «Уровень N!»: въезжает из-за левого края, стоит в середине, уезжает за правый', () => {
  for (const [W, w] of [[320, 230], [393, 280]]) {
    assert.ok(ribbonX(0, W, w) + w / 2 < 0, 'starts off the left edge');
    assert.equal(ribbonX(0.5, W, w), W / 2);
    assert.ok(ribbonX(1, W, w) - w / 2 > W, 'ends off the right edge');
    let prev = -Infinity;
    for (let p = 0.84; p <= 1.0001; p += 0.02) { const x = ribbonX(p, W, w); assert.ok(x >= prev); prev = x; }
    for (let p = 0; p <= 1; p += 0.01) assert.ok(Number.isFinite(ribbonX(p, W, w)));
  }
});

test('окно: между счётом и часами HUD, подоконник у спинки дивана', () => {
  for (const [W, sofaTop] of [[320, 75], [393, 136], [430, 160]]) {
    const w = windowBox({ W, sofaTop });
    assert.ok(w.x >= 100, `${W}: clear of the score`); assert.ok(w.x + w.w <= W - 110, `${W}: clear of the clock`);
    assert.equal(w.sill, sofaTop - 3); assert.ok(w.h >= 16 && w.y + w.h <= w.sill);
  }
});
