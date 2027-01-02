// Three games of «🧪 Лаборатория» open to every player (the owner, 2.01): «Котопад» (tetris), «Котики на пледе» (blocks) and
// «Кошачий паровозик» (snake) are games of «Игры» like «Котики в ряд», «Рыбки» and «Лазер»: records, rewards, the tournament.
// They are longer (a round of the snake is two minutes, a good game of the other two several), and their points are of
// another size: five of «Котопад» or «Котики на пледе» make one of the common scale (GAMES.scale, gamePoints), so neither the
// tournament nor the coins and purrs lean to them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, weekKey } from '../src/config.js';
import { GAMES, PLAY_GAMES, GAME_COIN_STEPS, GAME_POINTS_MAX, CARE_PURRS, gamePoints, gameCoinSteps, isNewGame, gameCoins } from '../public/shared.js';
import { GAME_MODULES, GAME_SFX, playerRows, tourGo, coinLadder, chatLine, gameItem, resultSheet, newFirst } from '../public/games.js';
import { LAB_GAMES } from '../public/lab.js';

const NEW = ['tetris', 'blocks', 'snake', 'yarn', 'line'];
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

function home() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {}, remove: () => {} });
  for (const chat of [-1, -2]) {
    game.upsertChat(chat, `Группа ${-chat}`);
    for (let u = 1; u <= 3; u++) game.touchMember(chat, { id: u, first_name: `Игрок ${u}` });
    game.createPet(chat, 1, { name: 'Пельмешка' });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chat, i);
  }
  game.db.prepare("UPDATE pets SET traits = '[]'").run(); // a playful cat pays more (TRAIT_PERKS): the sums here are of a plain one
  /** A game played for `secs` seconds (the session moved back in time) and finished with `score`. */
  const play = (chat, user, name, score, secs) => {
    const { sid } = game.startGame(chat, user, name);
    game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - secs * 1000, sid);
    return game.finishGame(user, sid, score);
  };
  const score = (chat, user, gm, best) =>
    game.db.prepare('INSERT OR REPLACE INTO game_scores (week, chat_id, user_id, game, best, plays) VALUES (?,?,?,?,?,1)').run(weekKey(), chat, user, gm, best);
  return { game, play, score };
}

test('the three are games of «Игры», after the three of before, every field the live ones have', () => {
  assert.deepEqual(Object.keys(PLAY_GAMES), ['match3', 'catch', 'laser', ...NEW]);
  for (const k of NEW) {
    const x = GAMES[k];
    assert.ok(!x.retired, k);
    assert.ok(x.name && x.short && x.emoji && x.desc && x.how && x.rules?.length, k);
    assert.ok(['strength', 'agility'].includes(x.stat), k);
    assert.equal(x.day, 0, `${k}: open from the first day, as the others`);
    assert.ok(x.par > 0 && x.max > x.par * 5 && x.minSec > 0 && x.perSec > 0, k);
  }
});

test('GAMES says what the module says: the name, the card, the par (the countdown and the fanfare read the module\'s)', async () => {
  for (const k of NEW) {
    const m = await import(new URL(`../public/${GAME_MODULES[k].slice(2)}`, import.meta.url));
    for (const f of ['name', 'emoji', 'desc', 'how', 'par']) assert.equal(GAMES[k][f], m.def[f], `${k}.${f}`);
    assert.deepEqual(GAMES[k].rules, m.def.rules, `${k}.rules`);
  }
});

test('out of the lab: its card hides, the modules load only as a game opens', () => {
  assert.deepEqual(LAB_GAMES, []);
  const app = read('public/app.js'), games = read('public/games.js');
  assert.doesNotMatch(app + games, /^import .*play\//m, 'no static import of a game module');
  assert.match(games, /export const GAME_MODULES = \{ tetris: '\.\/play\/tetris\.js', blocks: '\.\/play\/blocks\.js', snake: '\.\/play\/snake\.js', yarn: '\.\/play\/yarn\.js', line: '\.\/play\/line\.js' \};/);
  assert.match(app, /load: lazy,/, 'through lazy(): a failed load after an update is tried again');
  for (const k of NEW) assert.ok(!(k in GAME_SFX), `${k}: its sounds come with its module, into GAME_SFX as it opens`);
});

test('each new id starts and finishes, scores and rewards like a live game', () => {
  const { game, play } = home();
  for (const k of NEW) {
    const r = play(-1, 2, k, GAMES[k].par, GAMES[k].minSec + 60);
    assert.equal(r.score, GAMES[k].par, k);
    assert.ok(r.rewards && r.rewards.coins > 0 && r.rewards.gain > 0, k);
    assert.equal(r.rewards.stat, GAMES[k].stat);
    assert.equal(r.records.top[0].best, GAMES[k].par, `${k}: a record of the group`);
    assert.equal(r.world.top[0].best, GAMES[k].par, `${k}: and of the world`);
  }
  const t = game.tournament(-1, 2);
  for (const k of NEW) assert.equal(t.myBest[k], GAMES[k].par, k);
  for (const k of NEW) assert.ok(t.records[k] && t.world[k], k);
});

test('a long honest game is taken whole: a session of a quarter of an hour still finishes, points kept', () => {
  const { play } = home();
  assert.equal(play(-1, 2, 'tetris', 33000, 8 * 60).score, 33000, 'a fast player, eight minutes');
  assert.equal(play(-1, 2, 'blocks', 41000, 15 * 60).score, 41000, 'a very good one, a quarter of an hour');
  assert.equal(play(-1, 2, 'snake', 3400, 75).score, 3400, 'the roof done early');
  assert.equal(play(-1, 3, 'snake', 3000, 125).score, 3000, 'two minutes and the countdown');
});

test('anti-cheat: too quick is nothing, the points a second and the ceiling cut', () => {
  const { play } = home();
  for (const k of NEW) assert.equal(play(-1, 2, k, 500, GAMES[k].minSec - 5).score, 0, k);
  assert.equal(play(-1, 2, 'tetris', 1e6, 60).score, 60 * GAMES.tetris.perSec);
  assert.equal(play(-1, 2, 'tetris', 1e7, 24 * 3600).score, GAMES.tetris.max);
  assert.equal(play(-1, 2, 'snake', 9000, 100).score, Math.min(100 * GAMES.snake.perSec, GAMES.snake.max));
});

test('the common scale: five points of «Котопад» and «Котики на пледе» are one, three of «Одной лапкой», the old games as they were', () => {
  assert.deepEqual(NEW.map((k) => GAMES[k].scale || 1), [5, 5, 1, 1, 3]);
  for (const k of ['match3', 'catch', 'laser', 'power', 'mice', 'memory']) {
    assert.equal(GAMES[k].scale, undefined, k);
    assert.equal(gamePoints(k, GAMES[k].max), GAMES[k].max, `${k}: untouched`);
  }
  assert.equal(GAME_POINTS_MAX, GAMES.match3.max, 'no game brings more than the biggest of the old ones');
  assert.deepEqual([gamePoints('tetris', 4500), gamePoints('tetris', 4504), gamePoints('blocks', 999), gamePoints('snake', 800)], [900, 900, 199, 800]);
  assert.equal(gamePoints('tetris', GAMES.tetris.max), GAME_POINTS_MAX);
  assert.deepEqual(gameCoinSteps('tetris').map((s) => s.score), GAME_COIN_STEPS.map((s) => s.score * 5));
  assert.deepEqual(gameCoinSteps('catch'), GAME_COIN_STEPS);
  // a par game pays about what the old games' par does
  for (const k of NEW) assert.ok(gamePoints(k, GAMES[k].par) >= GAMES.catch.par && gamePoints(k, GAMES[k].par) <= GAMES.match3.par, k);
});

test('coins, purrs and the tournament go by the common scale; the record stays in the game\'s own points', () => {
  const { game, play } = home();
  const a = play(-1, 2, 'tetris', 999, 120);
  assert.equal(a.rewards.coins, 0, '999 of «Котопад» is 199: under the first coin step');
  assert.equal(a.rewards.purrs, Math.max(CARE_PURRS, 199));
  const b = play(-1, 3, 'tetris', 4500, 300);
  assert.equal(b.rewards.coins, gameCoins(900, false));
  assert.equal(b.rewards.purrs, 900);
  assert.equal(b.score, 4500);
  assert.equal(b.best, 4500);
  const rank = game.weekRanking(weekKey(), 'groups');
  assert.deepEqual(rank.map((r) => [r.chat_id, r.score]), [[-1, 199 + 900]]);
  assert.equal(b.chatGain, 900, '«Чату +900»');
});

test('the tournament: a new game cannot outweigh the old ones, the old sums as before', () => {
  const { game, score } = home();
  score(-1, 1, 'match3', 1200); score(-1, 2, 'catch', 700); score(-1, 3, 'laser', 650);
  score(-2, 1, 'tetris', 150000); score(-2, 2, 'blocks', 22500); score(-2, 3, 'snake', 900);
  const rank = game.weekRanking(weekKey(), 'groups');
  assert.deepEqual(rank.map((r) => [r.chat_id, r.score]), [[-2, GAME_POINTS_MAX + 4500 + 900], [-1, 1200 + 700 + 650]]);
  const t = game.tournament(-2, 1);
  assert.equal(t.mine.score, GAME_POINTS_MAX + 4500 + 900);
  // «Наши игроки»: what each record brings, and their sum, as the rank counts them
  const rows = playerRows(t.players, 1);
  assert.match(rows, /🙀\u00a08000/);
  assert.match(rows, /🧩\u00a04500/);
  assert.match(rows, /<span class="sc">8000<\/span>/);
  assert.deepEqual(t.players.map((p) => p.user_id), [1, 2, 3], 'sorted by what they bring');
});

test('the card\'s button goes to the game that brings the most, by the common scale', () => {
  const t = { mine: { rank: 2 }, myBest: {}, players: [] };
  assert.equal(/data-v="(\w+)"/.exec(tourGo(t, ['catch', 'tetris', 'blocks', 'match3']))[1], 'match3');
  assert.equal(/data-v="(\w+)"/.exec(tourGo(t, ['catch', 'tetris', 'snake']))[1], 'tetris', '900 over 800 and 600');
});

test('the result sheet: the coin steps of the game\'s own points; the chat line says what goes to the tournament', () => {
  assert.deepEqual(coinLadder(2500, 1, 'tetris').steps.map((s) => s.score), [1000, 2000, 3000, 4000]);
  assert.equal(coinLadder(2500, 1, 'tetris').at, 1);
  assert.equal(coinLadder(500, 1).steps[0].score, GAME_COIN_STEPS[0].score, 'an old game as before');
  const r = { score: 4500, best: 4500, newRecord: false, rewards: { coins: 30, xp: 25, stat: 'strength', gain: 1, mood: 8, purrs: 900 }, chatRank: 1, chats: 2, chatGain: 0 };
  assert.match(chatLine(r, 'tetris'), /в турнир идёт 900/);
  assert.match(chatLine(r, 'catch'), /в турнир идёт рекорд 4500/, 'an old game: the words as before');
  const h = resultSheet(r, 'tetris', { left: 3 });
  assert.match(h, /<b>🪙 30<\/b>4000\+/);
  assert.match(h, /<div class="result-big">4500<\/div>/);
});

test('«новое» on the three rows for the first two weeks, no chat message about them', () => {
  const at = (d) => Date.parse(`${d}T12:00:00+03:00`);
  for (const k of NEW) {
    assert.equal(isNewGame(k, at('2027-01-03')), true, k);
    assert.equal(isNewGame(k, at('2027-01-15')), true, k);
    assert.equal(isNewGame(k, at('2027-01-16')), false, k);
  }
  assert.equal(isNewGame('catch', at('2027-01-03')), false);
  assert.match(gameItem('snake', { now: at('2027-01-03') }), /class="gi-new">новое</);
  assert.doesNotMatch(gameItem('snake', { now: at('2027-02-01') }), /gi-new/);
  assert.doesNotMatch(gameItem('catch', { now: at('2027-01-03') }), /gi-new/);
  assert.doesNotMatch(read('src/age.js') + read('src/life.js') + read('src/game.js'), /isNewGame|tetris|Котопад/, 'nothing posts about them');
});

test('«новое» is a badge on the game\'s tile, not in its name: the name keeps one line, every row the same height (designer, 2.01, idea 38)', () => {
  const at = Date.parse('2027-01-03T12:00:00+03:00');
  const h = gameItem('line', { now: at });
  assert.match(h, /<span class="game-tile" aria-hidden="true">⭐<i class="gt-play">▶<\/i><span class="gi-new">новое<\/span><\/span>/);
  assert.match(h, /<span class="nm">Одной лапкой<\/span>/, 'the name alone');
  assert.match(h, /aria-label="Играть: Одной лапкой, новая игра"/, 'a screen reader still hears it');
  assert.match(read('public/style.css'), /\.game-tile \.gi-new \{[^}]*position: absolute/);
});

test('the new games come first in «Мои рекорды», the rest in their order; after the «новое» days the order of before', () => {
  const keys = Object.keys(PLAY_GAMES), at = (d) => Date.parse(`${d}T12:00:00+03:00`);
  assert.deepEqual(newFirst(keys, at('2027-01-03')), [...NEW, 'match3', 'catch', 'laser']);
  assert.deepEqual(newFirst(keys, at('2027-02-01')), keys);
  assert.deepEqual(newFirst(['catch', 'line', 'match3'], at('2027-01-03')), ['line', 'catch', 'match3']);
  assert.match(read('public/app.js'), /newFirst\(open\.map\(\(\[k\]\) => k\)\)\.map\(\(k\) => gameItem\(k,/, '«Игры» list them so');
});
