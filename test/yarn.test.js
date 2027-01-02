// «Клубочки» (GAMES.yarn, first in «🧪 Лаборатория»; public/play/yarn.js): the board of public/play/yarn-board.js played in node — the boards are whole and always have an
// answer, the pull (a step, back along the thread, over another thread, the twin ball, blocked), a tap, the clock and the
// points, and bots at a human pace over whole rounds (what the clock, the points and def.par are chosen from). The module's
// contract (def, sfx files, play) is test/game-lab.test.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import * as Y from '../public/play/yarn-board.js';
import { def, sfx } from '../public/play/yarn.js';
import { sceneFor, YARNS } from '../public/play/yarn-art.js';
import { LAB_GAMES } from '../public/lab.js';
import { GAMES } from '../public/shared.js';
import { playRound, solveBoard, PACES } from './yarn-bot.js';

/** A board is whole: every cell in exactly one thread of the answer, a thread from its ball to its twin, step by step. */
function whole(b) {
  const N = b.n * b.n, seen = new Int8Array(N).fill(-1);
  assert.equal(b.sol.length, b.ends.length);
  b.sol.forEach((seg, k) => {
    assert.deepEqual([seg[0], seg[seg.length - 1]], b.ends[k], 'the answer runs from ball to ball');
    assert.ok(seg.length >= 3, `thread ${k}: 3 cells or more`);
    assert.ok(!Y.touching(b.n, seg[0], seg[seg.length - 1]), `thread ${k}: its balls are not side by side`);
    seg.forEach((i, s) => {
      assert.ok(i >= 0 && i < N);
      assert.equal(seen[i], -1, `cell ${i} once`); seen[i] = k;
      if (s) assert.ok(Y.touching(b.n, seg[s - 1], i), 'step by step');
    });
  });
  assert.ok(seen.every((k) => k >= 0), 'every cell is under a thread');
}

test('the boards: whole, with an answer, of the ladder\'s size and pairs, fast; the same seed, the same boards', () => {
  for (let k = 0; k < Y.LADDER.length; k++) {
    const spec = Y.LADDER[k];
    const times = [];
    let knots = 0, straight = 0;
    for (let seed = 1; seed <= 150; seed++) {
      const t0 = performance.now(), b = Y.boardAt(k, Y.rng(seed * 977 + k));
      times.push(performance.now() - t0);
      assert.equal(b.n, spec.n);
      assert.ok(b.ends.length >= spec.pairs[0] && b.ends.length <= spec.pairs[1] && b.ends.length <= Y.COLORS);
      whole(b);
      knots += Y.knotsOf(b.n, b.sol);
      straight += b.sol.filter((s) => s.every((i) => Math.floor(i / b.n) === Math.floor(s[0] / b.n)) || s.every((i) => i % b.n === s[0] % b.n)).length;
      assert.ok(Math.max(...b.sol.map((s) => s.length)) <= Math.ceil(Y.LONGEST * 1.6 * (b.n * b.n) / b.ends.length), 'no thread over most of the plaid');
    }
    // one slow board in a full parallel `npm test` is the machine (a GC, the other files); the 95th and the mean are the board's
    times.sort((x, y) => x - y);
    const p95 = times[Math.floor(times.length * 0.95)], mean = times.reduce((a, v) => a + v, 0) / times.length;
    assert.ok(p95 < 25 && mean < 6, `${spec.n}×${spec.n}: ${p95.toFixed(1)} ms for 95% of the boards, ${mean.toFixed(1)} ms mean, in node`);
    assert.ok(knots / 150 <= (Y.KNOTS[spec.n] ?? 2) + 0.5, `${spec.n}×${spec.n}: ${knots / 150} 2×2 knots a board`);
    assert.ok(straight / 150 <= 1, `${spec.n}×${spec.n}: few straight threads`);
  }
  const a = Y.newRound(42), b = Y.newRound(42), c = Y.newRound(43);
  assert.deepEqual(a.board.ends, b.board.ends);
  assert.notDeepEqual(a.board.ends, c.board.ends);
});

// a 5×5 to play by hand: red (0) from the top left corner to the bottom left, blue (1) from the top right to cell 12
//   0 . . . 1        rows: r0 = 0..4, r1 = 5..9, …
//   . . . . .
//   . . 1 . .
//   . . . . .
//   0 . . . .
const hand = () => Y.boardFrom(5, [[0, 20], [4, 12]]);

test('a pull: cell by cell from a ball, back along its own thread, the twin ball joins and ends it; not over another ball', () => {
  const b = hand();
  assert.equal(Y.grab(b, 7), null, 'an empty cell: nothing to pull');
  const d = Y.grab(b, 0);
  assert.equal(d.c, 0);
  assert.deepEqual(Y.step(b, d, 5), { type: 'step', len: 2 });
  assert.equal(Y.step(b, d, 7).type, 'blocked', 'not next to the head');
  assert.equal(Y.step(b, d, 10).type, 'step');
  assert.deepEqual(Y.step(b, d, 5), { type: 'back', len: 2 }, 'back along its own thread: shorter');
  assert.deepEqual(b.paths[0], [0, 5]);
  assert.equal(Y.step(b, d, 5).type, 'none');
  for (const i of [10, 15]) Y.step(b, d, i);
  assert.equal(Y.step(b, d, 20).type, 'join');
  assert.ok(Y.joined(b, 0));
  assert.equal(Y.step(b, d, 21).type, 'blocked', 'joined: on only by going back');
  const r = Y.release(b, d);
  assert.deepEqual(r, { solved: false, joined: [0], broken: 0 });
  const e = Y.grab(b, 4);
  assert.equal(Y.step(b, e, 3).type, 'step');
  assert.equal(Y.step(b, e, 2).type, 'step');
  assert.equal(Y.step(b, e, 1).type, 'step');
  assert.equal(Y.step(b, e, 0).type, 'blocked', 'another colour\'s ball');
  Y.release(b, e);
  assert.deepEqual(b.paths[1], [4, 3, 2, 1]);
});

test('over another thread: it is cut there, and comes back whole if the pull goes back off it; lifted, the cut stays', () => {
  const b = hand();
  let d = Y.grab(b, 0);
  for (const i of [1, 2, 7]) Y.step(b, d, i);
  Y.release(b, d);
  assert.deepEqual(b.paths[0], [0, 1, 2, 7]);
  d = Y.grab(b, 4);
  Y.step(b, d, 3);
  assert.deepEqual(Y.step(b, d, 2), { type: 'cut', of: 0, len: 3 }, 'blue over red');
  assert.deepEqual(b.paths[0], [0, 1], 'red ends where blue crossed it');
  assert.equal(b.owner[7], -1);
  Y.step(b, d, 3);
  assert.deepEqual(b.paths[0], [0, 1, 2, 7], 'blue went back: red is whole again');
  Y.step(b, d, 2);
  Y.release(b, d);
  assert.deepEqual(b.paths[0], [0, 1]);
  assert.deepEqual(b.paths[1], [4, 3, 2]);
});

test('a joined thread cut, or let go by a tap, is broken: the board is no longer «с первого раза»', () => {
  const b = hand();
  let d = Y.grab(b, 0);
  for (const i of [5, 10, 15, 20]) Y.step(b, d, i);
  Y.release(b, d);
  assert.equal(b.broke, 0);
  d = Y.grab(b, 10); // a tap on the middle of the thread
  assert.deepEqual(Y.release(b, d), { solved: false, joined: [], broken: 1 });
  assert.deepEqual(b.paths[0], [], 'the tap lets the whole thread go');
  assert.equal(b.broke, 1);
  d = Y.grab(b, 0);
  for (const i of [5, 10]) Y.step(b, d, i);
  Y.release(b, d);
  d = Y.grab(b, 10); // on from the thread's head
  assert.equal(Y.step(b, d, 15).type, 'step');
  assert.equal(Y.step(b, d, 20).type, 'join');
  Y.release(b, d);
  d = Y.grab(b, 5); // from the middle: the rest goes
  assert.deepEqual(b.paths[0], [0, 5]);
  Y.step(b, d, 6);
  assert.equal(Y.release(b, d).broken, 1);
  d = Y.grab(b, 20); // a ball: anew from it
  assert.deepEqual(b.paths[0], [20]);
  Y.release(b, d);
  assert.deepEqual(b.paths[0], [], 'a tap on a ball lets its thread go');
});

test('a quick pull skips cells: the walk goes step by step towards the finger, round a ball in its way, no further than it can', () => {
  const b = hand();
  let d = Y.grab(b, 0);
  const ev = Y.pull(b, d, 15);
  assert.deepEqual(ev.map((e) => e.type), ['step', 'step', 'step']);
  assert.deepEqual(b.paths[0], [0, 5, 10, 15]);
  Y.pull(b, d, 24);
  assert.equal(b.paths[0].at(-1), 24, 'down the longer way first, then across');
  Y.pull(b, d, 5);
  assert.deepEqual(b.paths[0], [0, 5], 'back to a cell of its own: shorter at once');
  Y.release(b, d);
  d = Y.grab(b, 4);
  Y.pull(b, d, 14);
  Y.pull(b, d, 11); // 14 → 13 → 12 is the blue ball: its twin, joined
  assert.ok(Y.joined(b, 1));
  Y.release(b, d);
});

test('solved: every pair joined and every cell under a thread; a solved board gives its points and seconds, the next is bigger', () => {
  const R = Y.newRound(7), b = R.board;
  assert.equal(Y.finishBoard(R, 10), null, 'not solved: nothing');
  b.sol.forEach((seg, k) => {
    const d = Y.grab(b, seg[0]);
    for (const i of seg.slice(1)) Y.step(b, d, i);
    const r = Y.release(b, d);
    assert.deepEqual(r.joined, [k]);
    assert.equal(r.solved, k === b.sol.length - 1);
  });
  assert.ok(Y.solved(b));
  const s = Y.finishBoard(R, 6);
  assert.deepEqual(s, { base: 100, speed: 50, tidy: 20, total: 170, sec: 15 });
  assert.deepEqual([R.score, R.seconds, R.k], [170, 15, 1]);
  assert.equal(R.board.n, 5);
  assert.notEqual(R.board, b);
  // joined but with a cell left bare: not solved
  const e = Y.boardFrom(5, [[0, 2], [5, 7], [10, 12], [15, 17], [20, 22]]);
  for (const [a, m, z] of [[0, 1, 2], [5, 6, 7], [10, 11, 12], [15, 16, 17], [20, 21, 22]]) { const d = Y.grab(e, a); Y.step(e, d, m); Y.step(e, d, z); Y.release(e, d); }
  assert.ok(e.paths.every((_, k) => Y.joined(e, k)));
  assert.equal(Y.solved(e), false, 'two columns bare');
});

test('the points: by the size, all of the speed bonus up to FAST_SEC, none from twice that, «с первого раза» a fifth more', () => {
  for (const n of [5, 6, 7, 8]) {
    const base = Y.PTS_FOR[n], fast = Y.FAST_SEC[n];
    assert.equal(Y.boardScore(n, fast, false).total, base * 1.5);
    assert.equal(Y.boardScore(n, fast * 2, false).total, base);
    assert.equal(Y.boardScore(n, fast * 9, true).total, base * 1.2);
    assert.equal(Y.boardScore(n, 1, true).sec, Y.SEC_FOR[n]);
    assert.ok(Y.boardScore(n, fast * 1.5, false).speed === Math.round(base * 0.25));
  }
  assert.ok(Y.PTS_FOR[8] > Y.PTS_FOR[7] && Y.PTS_FOR[7] > Y.PTS_FOR[6] && Y.PTS_FOR[6] > Y.PTS_FOR[5], 'a bigger board is worth more');
  assert.deepEqual(Y.LADDER.map((s) => s.n), [5, 5, 6, 6, 7, 7, 8]);
});

test('bots at a human pace: a beginner solves 2–3 boards, a good player stays for minutes, def.par is what a steady one makes', () => {
  const res = {};
  for (const pace of Object.keys(PACES)) {
    const rs = Array.from({ length: 40 }, (_, s) => playRound(1000 + s * 37, pace));
    const mean = (f) => rs.reduce((a, r) => a + f(r), 0) / rs.length;
    res[pace] = { boards: mean((r) => r.boards), score: mean((r) => r.score), sec: mean((r) => r.sec), big: mean((r) => r.sizes.filter((n) => n === 8).length) };
  }
  console.log('«Клубочки» bots:', JSON.stringify(res, (k, v) => (typeof v === 'number' ? Math.round(v * 10) / 10 : v)));
  assert.ok(res.weak.boards >= 2 && res.weak.boards <= 3.5, `a beginner: ${res.weak.boards} boards`);
  assert.ok(res.weak.sec < 150, 'a beginner\'s round is two minutes or so');
  assert.ok(res.medium.boards > res.weak.boards + 2 && res.medium.sec > 150, 'a steady player: more boards, longer');
  assert.ok(res.strong.sec >= 200 && res.strong.sec < 600 && res.strong.big >= 2, `a good player keeps going for minutes (${res.strong.sec} s) up to 8×8`);
  assert.ok(def.par > res.weak.score * 1.5 && def.par >= res.medium.score * 0.8 && def.par <= res.medium.score * 1.3, `par ${def.par} near the steady player's score`);
  assert.ok(res.strong.score < 3 * GAMES.match3.max, 'a good round is of the order of the other games');
});

test('the game: in «Игры» (GAMES.yarn), named on its own, its rules of its numbers, its sounds small and in the manifest; a scene a board size', async () => {
  assert.ok(!LAB_GAMES.some((x) => x.id === 'yarn'), 'out of the lab');
  assert.equal(GAMES.yarn.name, def.name);
  assert.equal(GAMES.yarn.par, def.par);
  const names = Object.entries(GAMES).filter(([k]) => k !== 'yarn').map(([, x]) => x.name);
  assert.ok(!names.includes(def.name), 'a name of its own');
  assert.ok(def.rules.length <= 3);
  assert.match(def.desc, new RegExp(`${Y.START_SEC} с`));
  assert.equal(def.par, 1000);
  const manifest = new Set(JSON.parse(readFileSync(new URL('../public/sfx/manifest.json', import.meta.url), 'utf8')).sounds.map((s) => s.name));
  for (const n of sfx) {
    assert.ok(manifest.has(n), `${n} in manifest.json`);
    if (n.startsWith('yarn-')) for (const ext of ['webm', 'mp3']) assert.ok(statSync(new URL(`../public/sfx/${n}.${ext}`, import.meta.url)).size < 20_000, `${n}.${ext} small`);
  }
  assert.ok(sfx.some((n) => n.startsWith('yarn-')), 'sounds of its own');
  const src = readFileSync(new URL('../public/play/yarn.js', import.meta.url), 'utf8');
  for (const n of sfx) assert.ok(src.includes(`'${n}'`), `plays ${n}`);
  for (const m of src.matchAll(/\bsound\('([\w-]+)'/g)) assert.ok([...sfx, 'sparkle', 'chord', 'wow', 'tick'].includes(m[1]), `«${m[1]}» loads with it`);
  assert.ok(YARNS.length >= Y.COLORS, 'a colour for every pair');
  assert.equal(new Set(YARNS.map((y) => y.c)).size, YARNS.length, 'all colours differ');
  assert.deepEqual([5, 6, 7, 8].map((n) => sceneFor(n).id).length, new Set([5, 6, 7, 8].map((n) => sceneFor(n).id)).size, 'every size its own scene');
  assert.doesNotMatch(src, /shadowBlur/, 'no blur in a frame: the pictures are baked (yarn-art.js)');
});

test('a solved board really was solvable by the bot\'s pulls on every seed (the rules and the answers agree)', () => {
  for (let seed = 1; seed <= 60; seed++) for (const k of [0, 3, 6]) {
    const b = Y.boardAt(k, Y.rng(seed * 13 + k));
    solveBoard(b, Y.rng(seed), PACES.weak);
    assert.ok(Y.solved(b));
  }
});
