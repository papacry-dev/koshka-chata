import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { GAMES, REWARDED_GAMES_PER_DAY, WAIT_GAMES } from '../public/shared.js';
import { resultSheet } from '../public/games.js';

// The owner, 31.12: «пока ждём, что коробку откроют — игра не работает, пользователи жалуются… ещё пару игр там из тех,
// что есть». A game in the box gave nothing (no coins, no purrs) and still spent one of the day's games with a reward,
// so after the adoption the games of that day gave nothing either. Now it counts like any game: the coins wait in the
// kitten's piggy bank, the purrs on its tapping level. And the box offers three games, not one.

/** A group whose kitten waits in the box: one caress of the config.hatchWarmers it needs. */
function box() {
  assert.ok(config.hatchWarmers >= 2, 'one caress keeps the kitten in the box');
  const game = new Game(openDb(':memory:'), {});
  game.upsertChat(-1, 'Чат');
  for (const id of [1, 2, 3]) game.touchMember(-1, { id, first_name: `U${id}` });
  game.createPet(-1, 1, { name: 'Пушок', gender: 'm' });
  game.warmEgg(-1, 1);
  assert.equal(game.getPet(-1).status, 'egg');
  return game;
}
/** A whole game: started `secs` ago (past minSec), finished with `score`. */
function play(game, user, kind, score, secs = 60) {
  const { sid } = game.startGame(-1, user, kind);
  game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - secs * 1000, sid);
  return game.finishGame(user, sid, score);
}

test('a game in the box gives coins into the kitten\'s piggy bank, purrs and a stat; it is one of the day\'s games', () => {
  const game = box();
  const before = game.getPet(-1);
  const r = play(game, 1, 'catch', 600);
  assert.ok(r.rewards, 'rewards in the box too');
  assert.ok(r.rewards.coins > 0);
  assert.equal(r.rewards.purrs, 600, 'as many purrs as points');
  assert.equal(r.rewards.mood, 0, 'no mood: the kitten in the box has no needs yet');
  const pet = game.getPet(-1);
  assert.equal(pet.status, 'egg');
  assert.equal(pet.coins, before.coins + r.rewards.coins);
  assert.ok(pet.agility > before.agility);
  assert.equal(pet.mood, before.mood, 'mood untouched');
  assert.equal(pet.energy, before.energy, 'energy untouched: it does not come out of the box tired');
  assert.equal(r.gamesLeft, REWARDED_GAMES_PER_DAY - 1);
});

test('after the adoption the coins are there and the next game still gives a reward', () => {
  const game = box();
  const r = play(game, 2, 'laser', 600);
  game.warmEgg(-1, 3);
  const pet = game.getPet(-1);
  assert.equal(pet.status, 'alive');
  assert.ok(pet.coins >= r.rewards.coins, 'the piggy bank is the same');
  const next = play(game, 2, 'laser', 600);
  assert.ok(next.rewards, 'not «награды завтра» because of the box');
  assert.equal(next.gamesLeft, REWARDED_GAMES_PER_DAY - 2, 'one day, one count');
});

test('the box offers three games while waiting, each a real game', () => {
  assert.deepEqual(WAIT_GAMES, ['catch', 'laser', 'match3']);
  for (const k of WAIT_GAMES) assert.ok(GAMES[k] && GAMES[k].day === 0, k);
  const src = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const egg = src.slice(src.indexOf('function eggScreen()'), src.indexOf('function mainScreen()'));
  assert.match(egg, /WAIT_GAMES\.map/);
  assert.match(egg, /data-a="play" data-v="\$\{k\}"/);
});

test('the result in the box shows what the kitten got, where the coins wait, and the games left', () => {
  const r = { score: 600, best: 600, newRecord: false, rewards: { coins: 20, xp: 18, stat: 'agility', gain: 2.6, mood: 0, purrs: 600, next: 800 },
    chatRank: 1, chats: 3, chatWas: 1, chatGain: 600, gamesLeft: 5, records: { top: [], me: null } };
  for (const gender of ['m', 'f']) {
    const h = resultSheet(r, 'catch', { left: 5, pet: { status: 'egg', traits: [], gender } });
    assert.match(h, /\+20 🪙/);
    assert.match(h, /\+600 мурр/);
    assert.doesNotMatch(h, /😸/, 'no mood chip');
    assert.match(h, /копилк/);
    assert.match(h, /с наградой ещё 5 из 6/);
    assert.doesNotMatch(h, /начнутся, когда/);
  }
});

// Designer 31.12 (idea 23): «🪙 Монеты и мурр копятся котёнку» gave no number; the result says «+20 🪙», the box did not say
// how much waits. The state now carries the box's purrs, the screen shows «в копилке 🪙 70 · 💗 1 420 мурр».
test('the box says how much waits in the piggy bank: the coins and the purrs from the games', () => {
  const game = box();
  const caress = game.state(-1, 1).egg.purrs; // the caress itself purrs a little
  assert.equal(caress, game.clickRow(game.getPet(-1).id, Date.now()).purrs);
  const r = play(game, 1, 'catch', 600);
  const s = game.state(-1, 1);
  assert.equal(s.egg.purrs, caress + r.rewards.purrs);
  assert.equal(s.pet.coins, game.getPet(-1).coins);
  const src = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const egg = src.slice(src.indexOf('function eggScreen()'), src.indexOf('function mainScreen()'));
  assert.doesNotMatch(egg, /копятся котёнку/);
  assert.match(egg, /в копилке/);
  assert.match(egg, /egg\.purrs/);
});
