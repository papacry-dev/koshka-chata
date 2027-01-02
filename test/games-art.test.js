// The look of the three live mini-games (public/games-art.js): where the title goes round the shell's countdown and rules,
// how the title fits the width, the cap on sparks, the pond's lines, and that the look never reaches the score code.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { introSlots, logoLayout, capped, pondOf, sparks, SPARKS_MAX, LOGOS } from '../public/games-art.js';

// a fake measureText: every letter 0.62 of the font size wide
const measure = (t, s) => t.length * s * 0.62;

test('introSlots: the title sits between the top bar and the countdown, the picture below the rules card', () => {
  const s = introSlots(393, 852, { count: 250, card: 520 });
  assert.equal(s.logo.top, 50);
  assert.equal(s.logo.bottom, 238);
  assert.equal(s.logo.h, 188);
  assert.equal(s.below.top, 534);
  // no DOM numbers: the shell's usual layout round 0.44 of the height
  const d = introSlots(320, 640);
  assert.ok(d.logo.bottom > d.logo.top && d.logo.bottom <= 640 * 0.44 - 135);
  assert.ok(d.below.top >= 640 * 0.44 + 135);
  // a cramped screen still leaves the title some room, and the picture never goes off the bottom
  const c = introSlots(320, 300, { count: 40, card: 290 });
  assert.ok(c.logo.h >= 36);
  assert.ok(c.below.top <= 300 - 60);
});

test('logoLayout: two big lines when there is height, one smaller line when not; never wider than the screen', () => {
  for (const [name, { lines }] of Object.entries(LOGOS)) {
    for (const W of [320, 393, 430]) {
      const L = logoLayout(lines, W, 50, 238, measure);
      assert.equal(L.lines.length, 2, `${name} at ${W}`);
      for (const ln of L.lines) assert.ok(measure(ln.t, ln.size) + ln.size * 0.04 * (ln.t.length - 1) <= W - 32 + 1e-6, `${name} «${ln.t}» fits ${W}`);
      assert.ok(L.size <= 72);
      assert.ok(L.lines[0].y < L.lines[1].y);
    }
    const flat = logoLayout(lines, 393, 50, 100, measure);
    assert.equal(flat.lines.length, 1, `${name} in a low slot`);
    assert.equal(flat.lines[0].t, lines.join(' '));
    assert.ok(flat.size <= 46);
  }
  const one = logoLayout(['КОШКА'], 393, 50, 238, measure);
  assert.equal(one.lines.length, 1);
  assert.ok(one.size <= 72);
});

test('capped: the oldest go first, the list is kept as it is', () => {
  const l = Array.from({ length: 60 }, (_, i) => i);
  assert.equal(capped(l), l);
  assert.equal(l.length, SPARKS_MAX);
  assert.equal(l[0], 60 - SPARKS_MAX);
  assert.deepEqual(capped([1, 2, 3], 2), [2, 3]);
  assert.deepEqual(capped([1], 5), [1]);
});

test('sparks: a few dozen at most, and all of them are gone within a second', () => {
  const calls = [];
  const ctx = new Proxy({}, { get: (o, k) => (k in o ? o[k] : (...a) => calls.push(k)), set: (o, k, v) => { o[k] = v; return true; } });
  const fx = sparks();
  for (let i = 0; i < 20; i++) fx.burst(100, 100, ['#fff'], 8, { kind: i % 2 ? 'drop' : 'star' });
  fx.ring(50, 50, '#fff', 4, 40); fx.word(60, 70, '×2!', '#f80');
  assert.equal(fx.n, SPARKS_MAX);
  for (let t = 0; t < 1; t += 1 / 60) fx.draw(ctx, 1 / 60);
  assert.equal(fx.n, 0);
  assert.ok(calls.includes('fillText'), 'the word was drawn');
});

test('pondOf: the jetty over the water, both under the cat (H - 150) and over the bottom', () => {
  for (const H of [640, 852]) {
    const P = pondOf(H);
    assert.ok(H - 150 < P.deck && P.deck < P.water && P.water < H);
  }
});

test('games.js: the look is drawn round the games, a word pop is given its place first', () => {
  const src = fs.readFileSync(new URL('../public/games.js', import.meta.url), 'utf8');
  assert.match(src, /import \* as art from '\.\/games-art\.js';/);
  for (const m of src.matchAll(/fx\.word\(([^,]+),/g)) assert.doesNotMatch(m[1], /^\s*[`'"]/, `fx.word(x, y, text…): ${m[0]}`);
  const art = fs.readFileSync(new URL('../public/games-art.js', import.meta.url), 'utf8');
  assert.doesNotMatch(art, /shadowBlur[^\n]*\n[^\n]*requestAnimationFrame/, 'no blur in a frame loop');
  assert.doesNotMatch(art, /\bscore\b/, 'the look does not touch the score');
});
