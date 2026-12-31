import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { TRAIT_PERKS, WANT_COINS } from '../public/shared.js';

function setup(traits) {
  const game = new Game(openDb(':memory:'), { notify: (c, t, o = {}) => o.onSent?.(1, c), edit: () => {}, react: () => {} });
  game.upsertChat(-1, 'A');
  game.touchMember(-1, { id: 1, first_name: 'Маша' });
  game.touchMember(-1, { id: 2, first_name: 'Дима' });
  game.createPet(-1, 1, { name: 'Пельмень', look: { fur: '#f39a4c' } });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
  game.db.prepare('UPDATE pets SET traits = ?, sleep_until = 0 WHERE chat_id = -1').run(JSON.stringify(traits));
  return game;
}
const coins = (game) => game.getPet(-1).coins;
const play = (game, score) => {
  const { sid } = game.startGame(-1, 1, 'catch');
  game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 31e3, sid);
  return game.finishGame(1, sid, score);
};

test('playful: mini-games pay half as much again', () => {
  assert.equal(play(setup(['playful']), 450).rewards.coins, 15);
  assert.equal(play(setup([]), 450).rewards.coins, 10);
});

test('glutton pays for feeding, neat pays for the litter box', () => {
  let game = setup(['glutton']);
  game.db.prepare('UPDATE pets SET hunger = 30 WHERE chat_id = -1').run();
  let before = coins(game);
  game.act(-1, 1, 'feed');
  assert.equal(coins(game), before + TRAIT_PERKS.gluttonCoins);
  game = setup(['neat']);
  game.db.prepare('UPDATE pets SET clean = 20 WHERE chat_id = -1').run();
  before = coins(game);
  game.act(-1, 1, 'litter');
  assert.equal(coins(game), before + TRAIT_PERKS.neatCoins);
  game = setup([]);
  game.db.prepare('UPDATE pets SET clean = 20 WHERE chat_id = -1').run();
  before = coins(game);
  game.act(-1, 1, 'litter');
  assert.equal(coins(game), before);
});

test('cuddly: each answer to a «мяу» pays extra', () => {
  const game = setup(['cuddly']);
  const w = game.spawnWant(game.getPet(-1), 'cuddle');
  const before = coins(game);
  game.respondWant(-1, 1, w.id);
  assert.equal(coins(game), before + WANT_COINS + TRAIT_PERKS.cuddlyCoins);
});

test('sleepy: waking up gives everyone tap energy, once per nap', () => {
  const game = setup(['sleepy']);
  const now = Date.now();
  game.tap(-1, 1, { n: 100 }, now);
  const energy = () => game.clickerView(game.getPet(-1), -1, 1, now).energy;
  const low = energy();
  const pet = game.getPet(-1);
  pet.sleep_until = now - 1000;
  game.savePet(pet);
  const chat = game.getChat(-1);
  game.lifeTick(chat, game.getPet(-1), now, 3);
  assert.equal(Math.round(energy()), Math.round(low + TRAIT_PERKS.sleepyEnergy));
  game.lifeTick(chat, game.getPet(-1), now, 3);
  assert.equal(Math.round(energy()), Math.round(low + TRAIT_PERKS.sleepyEnergy), 'not twice for one nap');
});

test('naughty: every third mischief finds coins or a toy', () => {
  for (const [traits, finds] of [[['naughty'], [false, false, true]], [[], [false, false, false]]]) {
    const game = setup(traits);
    const said = [];
    game.notify = (c, t) => { said.push(t); return true; };
    const chat = game.db.prepare('SELECT * FROM chats WHERE chat_id = -1').get();
    for (let i = 0; i < 3; i++) game.mischief(chat, game.getPet(-1), Date.now());
    assert.deepEqual(said.map(t => t.includes('Зато под диваном')), finds);
    assert.equal(game.getPet(-1).mischiefs, 3);
  }
});

// The owner, 31.12, choosing by buttons: «Независимый» was almost all plus — every third stroke he turns away;
// «Болтун» was almost no plus — each answer to his «мяу» pays +3 🪙.
test('aloof: every third stroke he turns away — the mood does not rise, the next stroke counts again', () => {
  const game = setup(['aloof']);
  const mood = () => game.getPet(-1).mood;
  game.db.prepare(`UPDATE pets SET mood = 50, gender = 'm' WHERE chat_id = -1`).run();
  const r1 = game.act(-1, 1, 'pet'); const m1 = mood();
  const r2 = game.act(-1, 2, 'pet'); const m2 = mood();
  const r3 = game.act(-1, 1, 'pet'); const m3 = mood();
  assert.ok(m1 > 50 && m2 > m1, 'the first two strokes please him');
  assert.equal(m3, m2, 'the third: no mood');
  assert.match(r3.msg, /Отвернулся/);
  assert.doesNotMatch(r1.msg + r2.msg, /Отвернул/);
  game.act(-1, 2, 'pet');
  assert.ok(mood() > m3, 'the fourth pleases him again');
  const other = setup([]);
  other.db.prepare('UPDATE pets SET mood = 50 WHERE chat_id = -1').run();
  for (const u of [1, 2, 1]) assert.doesNotMatch(other.act(-1, u, 'pet').msg, /Отвернул/, 'other cats never turn away like this');
});

test('chatty: each answer to his «мяу» pays +3 🪙', () => {
  assert.equal(TRAIT_PERKS.chattyCoins, 3);
  const game = setup(['chatty']);
  const w = game.spawnWant(game.getPet(-1), 'cuddle');
  const before = coins(game);
  game.respondWant(-1, 1, w.id);
  assert.equal(coins(game), before + WANT_COINS + TRAIT_PERKS.chattyCoins);
});
