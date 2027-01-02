// «Одной лапкой» (public/play/line.js): draw the figure in one stroke, every line once. The figures and the rules are
// public/play/line-figure.js, played here in node: every figure can be done and reads well, the stroke's rules, the points,
// the clock, and whole rounds by bots of three paces (the numbers the par, max and perSec of GAMES.line are chosen from).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import * as F from '../public/play/line-figure.js';
import { def, sfx, edgePad } from '../public/play/line.js';
import { GAME_MODULES, GAME_SFX } from '../public/games.js';
import { GAMES, gamePoints, GAME_POINTS_MAX } from '../public/shared.js';

const SEEDS = 150, FIGS = 18;
/** Are all the lines one piece (reachable from the first star of the first line)? */
function connected(fig) {
  const adj = fig.pts.map(() => []);
  for (const [a, b] of fig.edges) { adj[a].push(b); adj[b].push(a); }
  const seen = new Set([fig.edges[0][0]]), st = [fig.edges[0][0]];
  while (st.length) { const x = st.pop(); for (const y of adj[x]) if (!seen.has(y)) { seen.add(y); st.push(y); } }
  return fig.pts.every((_, i) => seen.has(i));
}
const degrees = (fig) => { const d = fig.pts.map(() => 0); for (const [a, b] of fig.edges) { d[a]++; d[b]++; } return d; };

test('every figure can be done and reads well: one piece, 0 or 2 odd stars, no line over a star, stars apart, the size of its place', () => {
  const names = new Set();
  for (let s = 1; s <= SEEDS; s++) for (let k = 0; k < FIGS; k++) {
    const f = F.makeFigure(s, k), at = `${s}/${k}`;
    names.add(f.name);
    assert.equal(f.lines, F.linesFor(k), at);
    assert.equal(f.edges.length, f.lines, at);
    assert.ok(connected(f), `${at}: one piece`);
    const d = degrees(f), odd = d.flatMap((x, i) => (x % 2 ? [i] : []));
    assert.ok(d.every((x) => x > 0), `${at}: no star alone`);
    assert.deepEqual(f.odd, odd, at);
    assert.ok(odd.length === 0 || odd.length === 2, `${at}: ${odd.length} odd stars`);
    if (k < F.CIRCUITS) assert.equal(odd.length, 0, `${at}: the first figures start anywhere`);
    const seen = new Set();
    for (const [a, b] of f.edges) {
      assert.notEqual(a, b, at);
      const key = a < b ? `${a}-${b}` : `${b}-${a}`;
      assert.ok(!seen.has(key), `${at}: a line twice`); seen.add(key);
      f.pts.forEach((p, i) => { if (i !== a && i !== b) assert.ok(F.segDist(p, f.pts[a], f.pts[b]) >= F.CLEAR, `${at}: a line over star ${i}`); });
    }
    for (let i = 0; i < f.pts.length; i++) {
      assert.ok(f.pts[i].every((v) => v >= -1e-9 && v <= 1 + 1e-9), `${at}: in the box`);
      for (let j = i + 1; j < f.pts.length; j++) assert.ok(Math.hypot(f.pts[i][0] - f.pts[j][0], f.pts[i][1] - f.pts[j][1]) >= F.MIN_GAP, `${at}: stars ${i} and ${j} too close`);
    }
    assert.ok(f.crossings <= F.MAX_CROSS, `${at}: ${f.crossings} crossings`);
    // the walk it was made of does it, from a good start
    const st = F.newStroke(f);
    assert.ok(F.goodStarts(f).includes(f.walk[0]), at);
    assert.equal(F.touch(st, f.walk[0]), 'start');
    for (const p of f.walk.slice(1)) assert.equal(F.touch(st, p), 'line', at);
    assert.ok(F.isDone(st), at);
  }
  assert.equal(names.size, F.PICTURES.length, 'every picture comes');
});

test('the same seed, the same figures; another seed, others; a round shows its pictures in turn, not one twice running', () => {
  assert.deepEqual(F.makeFigure(7, 5), F.makeFigure(7, 5));
  assert.notDeepEqual(F.makeFigure(7, 5).pts, F.makeFigure(8, 5).pts);
  for (let s = 1; s <= 40; s++) for (let k = 1; k < 12; k++) assert.notEqual(F.makeFigure(s, k).name, F.makeFigure(s, k - 1).name, `${s}/${k}`);
  const t0 = performance.now();
  for (let k = 0; k < 30; k++) F.makeFigure(99, k);
  assert.ok(performance.now() - t0 < 600, 'fast: a new figure comes at once');
});

test('the figures grow: 5 and 6 lines, 8 by the fourth, 12–16 later; later ones mostly need the right start', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 7, 10, 13, 20].map(F.linesFor), [5, 6, 7, 8, 9, 12, 14, 16, 16]);
  let paths = 0, n = 0;
  for (let s = 1; s <= 60; s++) for (let k = F.CIRCUITS; k < 14; k++) { n++; if (F.makeFigure(s, k).odd.length === 2) paths++; }
  assert.ok(paths / n > 0.85, `${paths} of ${n} with two odd stars`);
  // the pictures' outlines come back when done: lines not in the figure, in the same box
  const f = F.makeFigure(3, 0);
  assert.ok(f.rest.length > 0 && f.rest.every((r) => r.length === 4));
});

test('the pictures: points apart, no line of them over another point that it would lose, enough lines for the biggest figure', () => {
  for (const p of F.PICTURES) {
    for (let i = 0; i < p.pts.length; i++) for (let j = i + 1; j < p.pts.length; j++) assert.ok(Math.hypot(p.pts[i][0] - p.pts[j][0], p.pts[i][1] - p.pts[j][1]) >= 1.5, `${p.name}: ${i}, ${j}`);
    for (const [a, b] of [...p.outline, ...p.extra]) assert.ok(a < p.pts.length && b < p.pts.length && a !== b, p.name);
    for (const [a, b] of p.outline) p.pts.forEach((q, i) => { if (i !== a && i !== b) assert.ok(F.segDist(q, p.pts[a], p.pts[b]) >= 0.9, `${p.name}: outline ${a}-${b} over ${i}`); });
    assert.ok(p.outline.length + p.extra.length >= 13, `${p.name}: ${p.outline.length + p.extra.length} lines`);
  }
});

test('the stroke: a star to start, a line to pass, never a line twice nor where there is none; back along the last line undoes it', () => {
  const f = { pts: [[0, 0], [1, 0], [1, 1], [0, 1]], edges: [[0, 1], [1, 2], [2, 0], [2, 3]], odd: [0, 3] };
  // 0-1-2 a triangle, 2-3 a tail: from 3 (odd) or 0 (odd)
  const s = F.newStroke(f);
  assert.equal(F.strokeEnd(s), -1);
  assert.equal(F.touch(s, 9), 'none');
  assert.equal(F.touch(s, 0), 'start');
  assert.equal(F.touch(s, 0), 'same');
  assert.equal(F.touch(s, 3), 'none', 'no line 0–3');
  assert.equal(F.touch(s, 1), 'line');
  assert.equal(F.touch(s, 0), 'back', 'back along the last line: undone');
  assert.deepEqual([s.path, s.passed, s.mistakes], [[0], [], 1]);
  assert.equal(F.touch(s, 2), 'line', '0–2');
  assert.equal(F.touch(s, 1), 'line', '2–1');
  assert.equal(F.touch(s, 0), 'line', '1–0');
  assert.ok(F.isStuck(s), 'at 0 with 2–3 left: stuck');
  assert.equal(F.touch(s, 2), 'used', '0–2 drawn: no way back but the last line');
  assert.equal(F.touch(s, 1), 'back');
  assert.ok(!F.isStuck(s));
  F.restart(s);
  assert.deepEqual([s.path, s.passed, s.used, s.mistakes], [[], [], [false, false, false, false], 3], "two steps back and a restart");
  for (const p of [3, 2, 0, 1, 2]) F.touch(s, p);
  assert.ok(F.isDone(s) && !F.isStuck(s));
  assert.deepEqual(F.goodStarts(f), [0, 3]);
  assert.equal(F.undo(s), true);
  assert.equal(F.isDone(s), false);
  const e = F.newStroke(f);
  assert.equal(F.undo(e), false, 'nothing to undo');
  F.touch(e, 2); assert.equal(F.undo(e), true, 'the start let go'); assert.deepEqual(e.path, []);
  assert.equal(e.mistakes, 0, 'letting the start go is not a mistake');
  F.restart(e); assert.equal(e.mistakes, 0, 'nor a restart with nothing drawn');
});

test('the points: 10 a line, a clean figure ×2, quick seconds 5 each; a round adds the clock\'s seconds as figures are done', () => {
  assert.deepEqual(F.figurePoints(6, 100, 0), { lines: 60, clean: 60, quick: 0, total: 120 });
  assert.deepEqual(F.figurePoints(6, 100, 1), { lines: 60, clean: 0, quick: 0, total: 60 });
  assert.equal(F.quickSec(6), 10);
  assert.deepEqual(F.figurePoints(6, 4.5, 0), { lines: 60, clean: 60, quick: 25, total: 145 });
  assert.deepEqual([0, 1, 2, 3, 5, 6, 8, 9, 20, 40].map(F.figSec), [12, 12, 12, 11, 11, 10, 10, 9, 6, 4]);
  const R = F.newRound(5);
  assert.equal(F.timeLeft(R, 0), F.START_SEC);
  for (const p of R.fig.walk) F.touch(R.stroke, p);
  assert.equal(F.roundScore(R), R.fig.lines * 10, 'the stroke in hand counts');
  const n = R.fig.lines, pts = F.figureDone(R, 30);
  assert.equal(pts.total, n * 20, 'clean, not quick');
  assert.deepEqual([R.score, R.solved, R.clean, R.k, R.fig.lines, R.stroke.path.length], [n * 20, 1, 1, 1, F.linesFor(1), 0]);
  assert.equal(F.timeLeft(R, 30), F.START_SEC + F.FIG_SEC - 30);
});

// ---- bots: a person's pace (seconds a line, at a fork, to look at a new figure), how often they start right and
// avoid cutting the figure in two (Fleury's rule), and how much a restart teaches them
function comps(fig, used, v) {
  const adj = fig.pts.map(() => []);
  fig.edges.forEach(([a, b], i) => { if (!used[i]) { adj[a].push(b); adj[b].push(a); } });
  const seen = new Set([v]), st = [v];
  while (st.length) { const x = st.pop(); for (const y of adj[x]) if (!seen.has(y)) { seen.add(y); st.push(y); } }
  return fig.edges.every(([a, b], i) => used[i] || (seen.has(a) && seen.has(b)));
}
export function bot(seed, P, rnd) {
  const R = F.newRound(seed);
  let t = P.look, skill = 0, restarts = 0, stuck = 0;
  while (t < F.timeLeft(R, 0)) {
    const s = R.stroke, fig = R.fig, end = F.strokeEnd(s);
    if (end < 0) {
      const good = F.goodStarts(fig);
      F.touch(s, rnd() < P.start + skill ? good[Math.floor(rnd() * good.length)] : Math.floor(rnd() * fig.pts.length));
      t += P.line * 0.5;
      continue;
    }
    const opts = fig.edges.map((_, i) => i).filter((i) => !s.used[i] && fig.edges[i].includes(end));
    if (!opts.length) { stuck++; assert.ok(F.isStuck(s)); F.restart(s); t += P.restart; skill += P.learn; restarts++; continue; }
    const other = (i) => (fig.edges[i][0] === end ? fig.edges[i][1] : fig.edges[i][0]);
    const good = opts.filter((i) => { const u = s.used.slice(); u[i] = true; return comps(fig, u, other(i)); });
    if (opts.length > 1) t += P.fork;
    const pick = good.length && rnd() < P.fleury + skill ? good[Math.floor(rnd() * good.length)] : opts[Math.floor(rnd() * opts.length)];
    assert.equal(F.touch(s, other(pick)), 'line');
    t += P.line;
    if (t > F.timeLeft(R, 0)) break;
    if (F.isDone(s)) { F.figureDone(R, t); R.figT0 = t + P.pause; t += P.pause + P.look; skill = 0; }
  }
  return { score: F.roundScore(R), solved: R.solved, clean: R.clean, len: Math.min(t, F.timeLeft(R, 0)), restarts, stuck };
}
export const BOTS = {
  weak: { look: 4, line: 1.3, fork: 1.2, start: 0.35, fleury: 0.55, learn: 0.15, restart: 1.2, pause: 1.2 },
  medium: { look: 2.5, line: 0.9, fork: 0.7, start: 0.75, fleury: 0.82, learn: 0.1, restart: 1, pause: 1.2 },
  strong: { look: 1.5, line: 0.6, fork: 0.35, start: 0.97, fleury: 0.97, learn: 0.05, restart: 0.8, pause: 1.2 },
  fast: { look: 0.8, line: 0.35, fork: 0.1, start: 1, fleury: 1, learn: 0, restart: 0.5, pause: 1.2 }, // faster than a person
};
const median = (a) => a.slice().sort((x, y) => x - y)[Math.floor(a.length / 2)];
const rounds = (P, n = 40) => Array.from({ length: n }, (_, i) => bot(1000 + i, P, F.rng(i * 99 + 5)));

test('whole rounds: a beginner does 3–5 figures in under two minutes, a good player 3–5 minutes; the par is for a good one', () => {
  const r = Object.fromEntries(Object.entries(BOTS).map(([k, P]) => [k, rounds(P, k === 'fast' ? 10 : 40)]));
  const m = (k, f) => median(r[k].map(f));
  const report = Object.fromEntries(Object.keys(BOTS).map((k) => [k, { score: m(k, (x) => x.score), solved: m(k, (x) => x.solved), sec: Math.round(m(k, (x) => x.len)), best: Math.max(...r[k].map((x) => x.score)), perSec: +Math.max(...r[k].map((x) => x.score / x.len)).toFixed(1) }]));
  console.log('«Одной лапкой», bots:', JSON.stringify(report));
  assert.ok(m('weak', (x) => x.solved) >= 3 && m('weak', (x) => x.solved) <= 5, 'a beginner');
  assert.ok(m('weak', (x) => x.len) >= 70 && m('weak', (x) => x.len) <= 130);
  assert.ok(m('weak', (x) => x.stuck) >= 1, 'a beginner gets stuck');
  assert.ok(m('medium', (x) => x.len) >= 120 && m('medium', (x) => x.len) <= 200);
  assert.ok(m('strong', (x) => x.len) >= 180 && m('strong', (x) => x.len) <= 300, 'a good player plays minutes');
  assert.ok(r.fast.every((x) => x.len < 480), 'even a superhuman round ends within 8 minutes');
  assert.ok(m('weak', (x) => x.score) < def.par * 0.3 && m('medium', (x) => x.score) < def.par, 'the par is not for everyone');
  assert.ok(m('strong', (x) => x.score) >= def.par, 'a good player reaches it');
  // the anti-cheat of GAMES.line lets every honest round through
  const x = GAMES.line;
  for (const g of Object.values(r).flat()) {
    assert.ok(g.len >= x.minSec, 'no honest round is shorter than minSec');
    assert.ok(g.score <= g.len * x.perSec && g.score <= x.max, `${g.score} in ${g.len.toFixed(0)} s`);
  }
  // on the common scale: a par game is what the old games' par is, a superhuman one not more than GAME_POINTS_MAX
  assert.ok(gamePoints('line', def.par) >= GAMES.catch.par && gamePoints('line', def.par) <= GAMES.match3.par);
  assert.ok(Math.floor(Math.max(...r.fast.map((g) => g.score)) / GAMES.line.scale) <= GAME_POINTS_MAX, 'the best superhuman round is under the ceiling, not cut by it');
});

test('the rules card says the numbers of the game; it loads and plays its own sounds, all of them, small files', () => {
  assert.equal(GAME_MODULES.line, './play/line.js');
  assert.deepEqual(def.rules, [['линия', `+${F.LINE_PTS}`], ['без ошибок', `×${F.CLEAN_MULT}`], ['фигура', `до +${F.FIG_SEC} с`]]);
  assert.match(def.desc, new RegExp(`${F.START_SEC} с`));
  assert.ok(def.name && def.emoji && def.how && def.par > 0);
  for (const f of ['name', 'emoji', 'desc', 'how', 'par']) assert.equal(GAMES.line[f], def[f], f);
  const src = readFileSync(new URL('../public/play/line.js', import.meta.url), 'utf8');
  const played = new Set([...src.matchAll(/\bsound\('([\w-]+)'/g)].map((m) => m[1]));
  const loaded = new Set([...sfx, ...GAME_SFX.shell]);
  for (const n of played) assert.ok(loaded.has(n), `plays «${n}», which does not load with it`);
  for (const n of sfx) assert.ok(played.has(n), `loads «${n}» and never plays it`);
  const manifest = new Set(JSON.parse(readFileSync(new URL('../public/sfx/manifest.json', import.meta.url), 'utf8')).sounds.map((s) => s.name));
  for (const n of sfx) {
    assert.ok(manifest.has(n), `«${n}» in manifest.json`);
    for (const ext of ['webm', 'mp3']) { const size = statSync(new URL(`../public/sfx/${n}.${ext}`, import.meta.url)).size; assert.ok(size > 500 && size < 20_000, `${n}.${ext}: ${size}`); }
  }
});

test('the figure keeps off the screen\'s sides: an edge star is out of the Android back-gesture zone (designer, 2.01, idea 37)', () => {
  for (const W of [320, 360, 393, 430]) {
    const pad = edgePad(W);
    assert.ok(pad >= 36, `${W}: ${pad} px`); // the gesture zone is about 24–32 px
    assert.ok(pad >= W * 0.1 - 1e-9, `${W}: a tenth of the width`);
    assert.ok(W - 2 * pad >= W * 0.75, `${W}: the figure still most of the width`);
  }
  const src = readFileSync(new URL('../public/play/line.js', import.meta.url), 'utf8');
  assert.match(src, /pad = edgePad\(W\)/, 'layout() places the figure by it');
});
