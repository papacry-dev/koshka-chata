import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { gameCoins, GAME_COIN_STEPS } from '../public/shared.js';

test('mini-game coins come in steps: nothing for a weak game, a bonus for a beaten record', () => {
  assert.deepEqual([0, 199, 200, 399, 400, 599, 600, 799, 800, 5000].map((s) => gameCoins(s)), [0, 0, 5, 5, 10, 10, 20, 20, 30, 30]);
  assert.equal(gameCoins(650, true), 30, 'record +10');
  assert.equal(gameCoins(150, true), 0, 'a record below the first step gives nothing');
  assert.equal(GAME_COIN_STEPS[0].score, 200);
});

function setup() {
  const game = new Game(openDb(':memory:'), { notify: (c, t, o = {}) => o.onSent?.(1, c), edit: () => {}, react: () => {} });
  game.upsertChat(-1, 'A');
  game.touchMember(-1, { id: 1, first_name: 'Маша' });
  game.touchMember(-1, { id: 2, first_name: 'Дима' });
  game.createPet(-1, 1, { name: 'Пельмень', look: { fur: '#f39a4c' } });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
  game.db.prepare("UPDATE pets SET traits = '[]' WHERE chat_id = -1").run(); // a playful cat pays more
  return game;
}
const play = (game, score) => {
  const { sid } = game.startGame(-1, 1, 'catch');
  game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 31e3, sid);
  return game.finishGame(1, sid, score);
};

test('a finished game pays by the steps; the first game of the week is not a «beaten record»', () => {
  const game = setup();
  const coins = () => game.getPet(-1).coins;
  let before = coins();
  assert.equal(play(game, 150).rewards.coins, 0);
  assert.equal(coins(), before);
  before = coins();
  assert.equal(play(game, 450).rewards.coins, 20, '10 + 10 for beating 150');
  assert.equal(coins(), before + 20);
  assert.equal(play(game, 420).rewards.coins, 10, 'no record');
  const r = play(game, 700);
  assert.equal(r.rewards.coins, 30);
  assert.equal(r.rewards.next, 800, 'the screen can say how far the next step is');
});
