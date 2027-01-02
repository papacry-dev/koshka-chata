// Designer 31.12 (idea 21, the shop's second pass): the coins come mostly from the mini-games, and the shop did not lead there
// («ещё 15» gave a toast, the strip at the bottom opened the list three taps away). Now a card «🎮 Монетки за игры» under the
// list: the games as tiles (a tap starts one), the result sheet's coin steps, the day's games with a reward, whose coins they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { PLAY_GAMES, GAME_COIN_STEPS, REWARDED_GAMES_PER_DAY, TRAIT_PERKS, GAMES } from '../public/shared.js';
import { coinLadder } from '../public/games.js';
import { shopEarn, coinsNeed, scaleNote } from '../public/shop-earn.js';

const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('a tile per live game, each starts its game; no retired game', () => {
  const h = shopEarn({ left: 6 });
  const tiles = [...h.matchAll(/data-a="play" data-v="(\w+)"/g)].map((m) => m[1]);
  assert.deepEqual(tiles, Object.keys(PLAY_GAMES));
  for (const k of Object.keys(GAMES).filter((k) => GAMES[k].retired)) assert.ok(!tiles.includes(k), k);
});

test('the steps are the result sheet\'s numbers; a playful cat gets its +50% there too', () => {
  const steps = (h) => [...h.matchAll(/<b>🪙 (\d+)<\/b>(\d+)\+/g)].map((m) => [+m[1], +m[2]]);
  assert.deepEqual(steps(shopEarn({ left: 6 })), GAME_COIN_STEPS.map((s) => [s.coins, s.score]));
  const playful = coinLadder(0, TRAIT_PERKS.playfulGames).steps;
  assert.deepEqual(steps(shopEarn({ left: 6, mult: TRAIT_PERKS.playfulGames })), playful.map((s) => [s.coins, s.score]));
});

test('whose coins: «общие для чата» in a group, «общие на двоих» at a pair (no «чат» there)', () => {
  assert.match(words(shopEarn({ left: 6 })), /🪙 общие для чата/);
  const pair = words(shopEarn({ left: 6, pair: true }));
  assert.match(pair, /🪙 общие на двоих/);
  assert.doesNotMatch(pair, /чат/);
});

test('the games with a reward left, and the day over: grey steps, «награды завтра · 🏆 очки в турнир»', () => {
  assert.match(words(shopEarn({ left: 4 })), new RegExp(`с наградой ещё 4 из ${REWARDED_GAMES_PER_DAY}`));
  const over = shopEarn({ left: 0 });
  assert.match(over, /coin-steps se-steps off/);
  assert.match(words(over), /награды завтра · 🏆 очки в турнир/);
});

test('«ещё 15» on a price: the step that pays it is outlined, «ещё 15 🪙 — игра на 600 очков»; more than the top: a few games', () => {
  const steps = coinLadder(0).steps;
  assert.deepEqual(coinsNeed(15, steps), { at: 2, text: 'ещё 15 🪙 — игра на 600 очков' });
  assert.deepEqual(coinsNeed(5, steps), { at: 0, text: 'ещё 5 🪙 — игра на 200 очков' });
  assert.deepEqual(coinsNeed(25, steps), { at: 3, text: 'ещё 25 🪙 — игра на 800 очков' });
  assert.deepEqual(coinsNeed(50, steps), { at: 3, text: 'ещё 50 🪙 — 2 игры на 800 очков' });
  assert.deepEqual(coinsNeed(130, steps), { at: 3, text: 'ещё 130 🪙 — 5 игр на 800 очков' });
  const h = shopEarn({ left: 6, need: 15 });
  assert.equal((h.match(/class="next"/g) || []).length, 1);
  assert.match(h, /<span class="next"><b>🪙 20<\/b>600\+/);
  assert.match(words(h), /ещё 15 🪙 — игра на 600 очков/);
  assert.doesNotMatch(shopEarn({ left: 6 }), /class="next"|se-need/);
});

test('games with points of another size are named with their scale, so the steps read right for them', () => {
  assert.equal(scaleNote(), 'в 🙀 🧩 очки ×5 · в ⭐ ×3');
  assert.equal(scaleNote({ a: { emoji: '💎' } }), '');
});

test('the shop puts the card under the list instead of the strip at the bottom; «ещё N» leads to it', () => {
  const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const shop = app.slice(app.indexOf('function shopTab()'), app.indexOf('function buyButton('));
  assert.doesNotMatch(shop, /shop-coins/);
  assert.match(shop, /shopEarn\(\{/);
  assert.ok(shop.indexOf('shopEarn(') > shop.indexOf('shop-list') && shop.indexOf('shopEarn(') < shop.indexOf('shop-later'), 'under the list, over «Подрастёт»');
  assert.doesNotMatch(app, /играйте в мини-игры и откликайтесь/);
});
