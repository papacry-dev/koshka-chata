// Taps ran out (designer 31.12, idea 20): after the first «💤» a bar under the taps says when they are full again and,
// while games still pay, that a mini-game's points are purrs: «🎮 Тапы вернутся через 30 мин / а мини-игры: 1 очко = 1 мурр ›».
// The bar stays until the taps are full: they come back one every 6 s, a bar gone at the first one would blink and jump.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { ENERGY, ENERGY_REFILL } from '../src/clicker.js';
import { CLICK_UPGRADES, purrRule } from '../public/shared.js';
import { clickRow, createClicker, refillIn, restBar } from '../public/clicker.js';

/** What the player reads: no tags, any run of spaces (a no-break one too) is one space. */
const seen = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const MIN = 60e3;

test('when the taps are full again, in whole minutes rounded up; an hour and more in hours', () => {
  assert.equal(ENERGY_REFILL, 30 * MIN, 'from none to full: the bar starts at 30 min');
  assert.equal(refillIn(30 * MIN), '30 мин');
  assert.equal(refillIn(29 * MIN + 1), '30 мин');
  assert.equal(refillIn(29 * MIN), '29 мин');
  assert.equal(refillIn(61e3), '2 мин');
  assert.equal(refillIn(1e3), '1 мин');
  assert.equal(refillIn(65 * MIN), '1 ч 5 мин');
  assert.equal(refillIn(60 * MIN), '1 ч');
});

test('the bar: when, then the mini-games while they pay (a pair\'s rule its own); without them only when', () => {
  assert.equal(seen(restBar(30 * MIN, { games: 5 })), '🎮 Тапы вернутся через 30 мин а мини-игры: 1 очко = 1 мурр ›');
  assert.equal(seen(restBar(30 * MIN, { pair: true, games: 1 })), '🎮 Тапы вернутся через 30 мин а мини-игры: 1 очко = 2 мурр 💞 ›');
  assert.match(restBar(30 * MIN, { pair: true, games: 1 }), new RegExp(`<small>а мини-игры: <span class="nw">${purrRule(true)}</span></small>`));
  for (const pair of [false, true]) assert.equal(seen(restBar(12 * MIN, { pair, games: 0 })), '🎮 Тапы вернутся через 12 мин ›');
});

test('the bar sits under the taps, hidden until they run out, and leads to the mini-games', () => {
  assert.match(clickRow(), /<div class="click-row">[^]*<\/div>\s*<button class="tap-rest" data-a="restGames" hidden><\/button>$/);
  const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const go = /\n {2}restGames: \(\) => \{([^]*?)\n {2}\},/.exec(app)?.[1] ?? '';
  assert.match(go, /getElementById\('catGames'\)/, 'the mini-games on the «Кошка» tab first');
  assert.match(go, /scrollIntoView\(\{ behavior: matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches \? 'auto' : 'smooth'/);
  assert.match(go, /handlers\.tab\('games'\)/, 'else the «Игры» tab, as «Тренировать ›»');
  const css = fs.readFileSync(new URL('../public/room.css', import.meta.url), 'utf8');
  assert.match(css, /\.tap-rest \{[^}]*min-height: 44px/);
  assert.match(css, /\.tap-rest\[hidden\] \{ display: none \}/);
  assert.match(css, /\.tap-rest \.nw \{ white-space: nowrap \}/, 'the rule moves down whole, no 💞 alone at a line\'s end');
});

/** A group (-1) and a pair with adopted cats; player 1 (the group) and 11 (the pair) tapped all their taps away. */
function drained() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {}, remove: () => {} });
  game.upsertChat(-1, 'Чат');
  for (const id of [1, 2]) game.touchMember(-1, { id, first_name: `U${id}` });
  game.createPet(-1, 1, { name: 'Луна', gender: 'f' });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(-1, 1 + i);
  const { chat: pair, invite } = game.createPair({ id: 11, first_name: 'U11' });
  game.joinPair(invite, { id: 12, first_name: 'U12' });
  game.createPet(pair, 11, { name: 'Пух', gender: 'm' });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(pair, 11 + i);
  const now = Date.now();
  for (const [chat, user] of [[-1, 1], [pair, 11]]) for (let i = 0; i < ENERGY / 100; i++) game.tap(chat, user, { n: 100 }, now);
  return { game, pair, group: game.state(-1, 1), couple: game.state(pair, 11) };
}

/** The screen without a browser: the bar, the rest of the page absent. */
function screen(t, state, chat = -1) {
  const bar = { hidden: true, innerHTML: '' };
  globalThis.document = { hidden: false, querySelector: (s) => (s === '.tap-rest' ? bar : null), querySelectorAll: () => [], addEventListener() {} };
  globalThis.window = { addEventListener() {} };
  mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: Date.now() });
  t.after(() => { mock.timers.reset(); delete globalThis.document; delete globalThis.window; });
  let current = state;
  const io = { api: async () => ({}), toast() {}, haptic() {}, hapticN() {}, openSheet() {}, chat: () => current.chat.id ?? chat, state: () => current };
  const clicker = createClicker(io);
  clicker.sync();
  return { bar, clicker, shown: () => (bar.hidden ? '' : seen(bar.innerHTML)), switchTo: (st) => { current = st; clicker.sync(); } };
}

test('none left is not enough: the bar comes with the first «💤», counts down and goes when the taps are full', (t) => {
  const { group } = drained();
  assert.equal(Math.floor(group.clicker.energy), 0);
  assert.equal(group.clicker.refill, ENERGY_REFILL);
  const s = screen(t, group);
  assert.equal(s.shown(), '', 'no «💤» yet: no bar');
  assert.equal(s.clicker.tap(), false, '💤');
  assert.equal(s.shown(), '🎮 Тапы вернутся через 30 мин а мини-игры: 1 очко = 1 мурр ›');
  mock.timers.tick(10 * MIN);
  assert.equal(s.shown(), '🎮 Тапы вернутся через 20 мин а мини-игры: 1 очко = 1 мурр ›', 'a tap is back every 6 s: still there');
  mock.timers.tick(20 * MIN - 1e3);
  assert.equal(s.shown(), '🎮 Тапы вернутся через 1 мин а мини-игры: 1 очко = 1 мурр ›');
  mock.timers.tick(1e3);
  assert.equal(s.shown(), '', 'full again: gone');
  assert.equal(s.clicker.tap(), true);
  assert.equal(s.shown(), '', 'and not back until the next «💤»');
});

test('a pair reads its own rule; no games with a reward left: only when the taps come back; another home starts clean', (t) => {
  const { group, couple } = drained();
  const s = screen(t, couple);
  s.clicker.tap();
  assert.equal(s.shown(), '🎮 Тапы вернутся через 30 мин а мини-игры: 1 очко = 2 мурр 💞 ›');
  couple.me.limits.games = 0;
  mock.timers.tick(1e3);
  assert.equal(s.shown(), '🎮 Тапы вернутся через 30 мин ›');
  s.switchTo(group);
  assert.equal(s.shown(), '', 'the group\'s taps are empty too, but no «💤» there yet');
});

test('more taps with «Выносливость» still fill in the same 30 min', (t) => {
  const { game } = drained();
  const pet = game.getPet(-1);
  game.saveClick({ ...game.clickRow(pet.id, Date.now()), stamina: 2 });
  const max = ENERGY + 2 * CLICK_UPGRADES.stamina.step;
  game.db.prepare('UPDATE clicker_users SET energy = 0, energy_at = ? WHERE pet_id = ? AND user_id = 1').run(Date.now(), pet.id);
  const st = game.state(-1, 1);
  assert.equal(st.clicker.energyMax, max);
  const s = screen(t, st);
  s.clicker.tap();
  assert.match(s.shown(), /через 30 мин/);
});
