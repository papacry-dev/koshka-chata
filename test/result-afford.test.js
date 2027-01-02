// After a mini-game (designer, 31.12, idea 25): under «+30 🪙» a strip «🛍️ теперь хватает: 🛏️ Лежанка · 🏠 Лоток-домик ›» that
// opens the shop. Only things for 🪙 the home could not buy before this game's coins and can now, two at most, the ones that
// stay first; none, no strip. Not in the box (the coins go to the kitten's piggy bank).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ITEMS, g } from '../public/shared.js';
import { resultSheet, nowAffordable } from '../public/games.js';

const pet = (o = {}) => ({ status: 'alive', gender: 'f', traits: [], coins: 70, age: { days: 6 }, items: [], toys: {}, inv: {}, ...o });
const done = (coins) => ({ score: 600, best: 600, newRecord: false, rewards: { coins, xp: 0, stat: 'agility', gain: 1, mood: 8, purrs: 600 }, chatRank: 1, chats: 1, chatGain: 600 });

test('only what this game\'s coins made affordable: not before, now; not owned, not too young, coins not stars', () => {
  // 70 before, +30: 71…100 came in reach — the bed (90) and the tray house (100); the scratcher (60) could be bought before
  assert.deepEqual(nowAffordable(pet(), 30).map(([id]) => id), ['tray_house', 'bed']);
  assert.deepEqual(nowAffordable(pet({ items: ['bed'] }), 30).map(([id]) => id), ['tray_house'], 'owned for good: not again');
  assert.deepEqual(nowAffordable(pet({ coins: 40 }), 30).map(([id]) => id), ['scratcher', 'scarf'], 'the things that stay first, the dearer first');
  assert.deepEqual(nowAffordable(pet({ coins: 50 }), 20).map(([id]) => id), ['scratcher'], 'the glasses (65) come from day 7');
  assert.deepEqual(nowAffordable(pet({ coins: 50, age: { days: 7 } }), 20).map(([id]) => id), ['glasses', 'scratcher']);
  assert.deepEqual(nowAffordable(pet({ coins: 0 }), 30).map(([id]) => id), ['bow', 'mouse'], 'food and toys after the things that stay');
  assert.deepEqual(nowAffordable(pet({ coins: 0 }), 15).map(([id]) => id), ['pouch'], 'a consumable when nothing else');
  assert.deepEqual(nowAffordable(pet({ coins: 200 }), 30), [], 'could buy all before');
  assert.deepEqual(nowAffordable(pet(), 0), []);
  assert.deepEqual(nowAffordable(pet({ status: 'egg' }), 30), [], 'the box: the piggy bank');
  assert.deepEqual(nowAffordable({ status: 'alive' }, 30), [], 'a pet without its coins known');
  for (const [, it] of nowAffordable(pet({ coins: 0 }), 100)) assert.ok(it.price.coins);
});

test('the strip under the rewards: two things, the shop tab of the first, nothing that breaks; none when nothing came in reach', () => {
  const h = resultSheet(done(30), 'catch', { left: 4, pet: pet() });
  assert.match(h, /<div class="rewards">.*<\/div>\s*<button class="rs-shop" data-x="shop" data-v="tray"><span class="em">🛍️<\/span><span>теперь хватает<b><em>🏠 Лоток-домик<\/em> · <em>🛏️ Лежанка<\/em><\/b><\/span><i>›<\/i><\/button>/s);
  assert.equal(g('m', h), g('f', h), 'no word of the cat');
  assert.doesNotMatch(resultSheet(done(30), 'catch', { left: 4, pet: pet({ coins: 500 }) }), /rs-shop/);
  assert.doesNotMatch(resultSheet(done(30), 'catch', { left: 4, pet: pet({ status: 'egg' }) }), /rs-shop/);
  assert.doesNotMatch(resultSheet({ ...done(0), rewards: null }, 'catch', { pet: pet() }), /rs-shop/);
  assert.equal(ITEMS.tray_house.kind, 'tray');
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.rs-shop b em \{[^}]*white-space: nowrap/, 'a thing\'s name never breaks');
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /querySelector\('\[data-x=shop\]'\)/, 'the strip opens the shop');
});
