import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb, oldClickLevel } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { clickLevel } from '../src/clicker.js';
import { CLICK_LEVELS, CLICK_LEVEL_SCALE, CLICK_REWARDS, CLICK_REWARD_COINS, rewardLevel } from '../public/shared.js';

const T = Date.UTC(2026, 11, 29, 12);
function setup() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {}, remove: () => {} });
  game.upsertChat(-1, 'Чат');
  for (const id of [1, 2]) game.touchMember(-1, { id, first_name: `U${id}` });
  game.createPet(-1, 1, { random: true, gender: 'f' });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, 1 + (i % 2));
  return game;
}
const setTotal = (game, total, extra = {}) => game.saveClick({ ...game.clickRow(game.getPet(-1).id, T), purrs: total, total, ...extra });

test('30 levels, half of the scale of 29.12 since 31.12 (chats and pairs alike); each level needs ×1.15 more than the one before', () => {
  assert.equal(CLICK_LEVEL_SCALE, 0.5);
  assert.equal(CLICK_LEVELS.length, 30);
  const from = CLICK_LEVELS.map((l) => l.from);
  assert.equal(from[0], 0);
  assert.equal(from[1], 21050, 'level 2: half of 42 100');
  assert.ok(Math.abs(31565 / from[1] - 1.5) < 0.02, `the average cat of 29.12 (31 565 purrs) is at 1.5, not 0.75: level 2 at ${from[1]}`);
  for (let i = 2; i < from.length; i++) {
    const step = (from[i] - from[i - 1]) / (from[i - 1] - from[i - 2]);
    assert.ok(step > 1.05 && step < 1.25, `level ${i + 1}: ×${step.toFixed(2)}`);
  }
  assert.equal(from[29], 7950000, 'level 30 from 7.95 million, half of 15.9');
  assert.ok(from.every(Number.isInteger));
  assert.equal(new Set(CLICK_LEVELS.map((l) => l.name)).size, 30);
});

test('nobody goes down: the old level stays until the new scale catches up', () => {
  assert.deepEqual([100, 500, 30000, 100000, 196800].map(oldClickLevel), [2, 3, 6, 7, 7]);
  assert.equal(clickLevel(100000), 4);
  assert.equal(clickLevel(100000, 7), 7, 'the floor wins');
  assert.equal(clickLevel(8e6, 7), 30, 'and the scale wins once it is higher');
});

test('every new level: 50 coins; things on 3, 6 … 27; a set on 10, 20, 30; given once, shown in the feed', () => {
  const game = setup();
  const coins0 = game.getPet(-1).coins;
  setTotal(game, CLICK_LEVELS[2].from - 10); // just below level 3
  const r = game.tap(-1, 1, { n: 10 }, T);
  assert.equal(r.clicker.level, 3);
  assert.deepEqual(r.reward, { from: 2, to: 3, coins: 2 * CLICK_REWARD_COINS, items: CLICK_REWARDS[3] });
  let pet = game.getPet(-1);
  assert.equal(pet.coins, coins0 + 2 * CLICK_REWARD_COINS);
  assert.ok(pet.items.includes(CLICK_REWARDS[3][0]));
  assert.ok(!Object.values(pet.equipped).includes(CLICK_REWARDS[3][0]), 'given, not put on');
  assert.equal(game.tap(-1, 2, { n: 5 }, T).reward, null, 'once');
  setTotal(game, CLICK_LEVELS[9].from, { rewarded: 3 });
  game.tap(-1, 1, { n: 1 }, T);
  pet = game.getPet(-1);
  for (const id of CLICK_REWARDS[10]) assert.ok(pet.items.includes(id), `set item ${id}`);
  assert.equal(pet.coins, coins0 + 9 * CLICK_REWARD_COINS);
  const feed = game.db.prepare(`SELECT detail FROM actions WHERE kind = 'level' ORDER BY id`).all().map((a) => a.detail);
  assert.deepEqual(feed, ['2-3', '4-10']);
});

test('the gift of 29.12: a cat at old level 6 gets the rewards for 2 … 6 once, at start', () => {
  const game = setup();
  const coins0 = game.getPet(-1).coins;
  setTotal(game, 30000, { floor: 6 }); // the migration sets floor from the old scale
  assert.equal(game.catchUpLevelRewards(T), 1);
  const pet = game.getPet(-1);
  assert.equal(pet.coins, coins0 + 5 * CLICK_REWARD_COINS);
  for (const id of [...CLICK_REWARDS[3], ...CLICK_REWARDS[6]]) assert.ok(pet.items.includes(id));
  assert.equal(game.catchUpLevelRewards(T), 0, 'only once');
  assert.equal(game.state(-1, 1).clicker.level, 6);
});

test('the halving of 31.12: a cat jumps to its new level and gets every new level once, at start, without a chat message', () => {
  const notes = [];
  const game = new Game(openDb(':memory:'), { notify: (...a) => notes.push(a), edit: () => {}, react: () => {}, remove: () => {} });
  game.upsertChat(-1, 'Чат');
  for (const id of [1, 2]) game.touchMember(-1, { id, first_name: `U${id}` });
  game.createPet(-1, 1, { random: true, gender: 'f' });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, 1 + (i % 2));
  const coins0 = game.getPet(-1).coins;
  const sent = notes.length;
  setTotal(game, 200000, { rewarded: 4 }); // level 4 on the scale of 29.12 (146 000 … 209 999), level 7 now (184 000 …)
  assert.equal(game.state(-1, 1).clicker.level, 7);
  assert.equal(game.catchUpLevelRewards(T), 1);
  const pet = game.getPet(-1);
  assert.equal(pet.coins, coins0 + 3 * CLICK_REWARD_COINS, 'levels 5, 6, 7');
  for (const id of CLICK_REWARDS[6]) assert.ok(pet.items.includes(id));
  assert.equal(game.catchUpLevelRewards(T), 0, 'only once');
  assert.deepEqual(game.db.prepare(`SELECT detail FROM actions WHERE kind = 'level'`).all().map((a) => a.detail), ['5-7']);
  assert.equal(notes.length, sent, 'the feed shows it; nothing goes to the chat');
});

test('reward things are not sold', () => {
  const game = setup();
  for (const ids of Object.values(CLICK_REWARDS)) for (const id of ids) assert.ok(rewardLevel(id) > 0);
  const pet = game.getPet(-1);
  pet.coins = 1e6; game.savePet(pet);
  assert.throws(() => game.buy(-1, 1, CLICK_REWARDS[3][0]), /награда за 3-й уровень/);
  assert.equal(rewardLevel('clothes_01_01'), 0);
});
