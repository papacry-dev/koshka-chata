// The three least played games are put away (the owner, 2.01: «самые непопулярные — три? Удали»; by game_scores: mice,
// memory, power). Their ids stay in GAMES: they are written in game_scores and actions, and old records and cards still name
// them. They leave the menu, the tiles, the records and the «всё в зачёт» hint; a new game of them cannot start. Points
// already scored in them this week stay in the tournament, so nobody loses a place halfway through the week.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, weekKey } from '../src/config.js';
import { GAMES, PLAY_GAMES } from '../public/shared.js';
import { catGames, wholeGames } from '../public/games.js';

const RETIRED = ['power', 'mice', 'memory'];
const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

function home() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  game.upsertChat(-1, 'Группа');
  game.touchMember(-1, { id: 1, first_name: 'Аня' });
  game.createPet(-1, 1, { name: 'Пельмешка' });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
  const score = (user, gm, best) =>
    game.db.prepare('INSERT OR REPLACE INTO game_scores (week, chat_id, user_id, game, best, plays) VALUES (?,?,?,?,?,1)').run(weekKey(), -1, user, gm, best);
  return { game, score };
}

test('the retired games keep their ids, the games to play are the other three and the three out of the lab (2.01)', () => {
  for (const k of RETIRED) assert.ok(GAMES[k]?.retired, k);
  assert.deepEqual(Object.keys(PLAY_GAMES), ['match3', 'catch', 'laser', 'tetris', 'blocks', 'snake', 'yarn', 'line']);
});

test('no tile and no row for a retired game', () => {
  const h = catGames(5, '');
  for (const k of RETIRED) assert.ok(!h.includes(`data-v="${k}"`), k);
  assert.match(app, /Object\.entries\(PLAY_GAMES\)\.filter\(\(\[, x\]\) => days >= x\.day\)/);
});

test('a retired game does not start', () => {
  const { game } = home();
  assert.throws(() => game.startGame(-1, 1, 'mice'), /больше нет/);
  assert.ok(game.startGame(-1, 1, 'catch').sid);
});

test('the records and the «всё в зачёт» hint leave the retired games out', () => {
  const { game, score } = home();
  score(1, 'mice', 500);
  assert.deepEqual(Object.keys(game.gameRecords(-1, 1)), Object.keys(PLAY_GAMES));
  assert.deepEqual(wholeGames({ myBest: { catch: 10 }, players: [{ user_id: 1, catch: 10 }] }).sort(), ['blocks', 'laser', 'line', 'match3', 'snake', 'tetris', 'yarn']);
});

test('this week\'s points of a retired game stay in the tournament', () => {
  const { game, score } = home();
  score(1, 'mice', 500);
  score(1, 'catch', 100);
  assert.equal(game.weekRanking()[0].score, 600);
});
