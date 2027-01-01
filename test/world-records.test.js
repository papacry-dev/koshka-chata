// Records of every chat and pair together (the owner, 2.01: «общий рейтинг… вне зависимости от чата… именно игрока, не
// кошечку»): a person's best in a game over all their homes and weeks, the first ten and my own place. Only a name and the
// points leave the server: no user ids of people from other chats.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, weekKey, DAY } from '../src/config.js';
import { PLAY_GAMES } from '../public/shared.js';
import { gamePanel, gameItem, worldCard, resultSheet } from '../public/games.js';

const weeksAgo = (n) => weekKey(Date.now() - n * 7 * DAY);
const NAMES = ['Аня', 'Боря', 'Вика', 'Гоша', 'Даша', 'Егор', 'Жора', 'Зоя', 'Ира', 'Катя', 'Лёва', 'Маша'];

function world() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  for (const chat of [-1, -2]) {
    game.upsertChat(chat, `Группа ${-chat}`);
    NAMES.forEach((first_name, i) => game.touchMember(chat, { id: i + 1, first_name }));
    game.createPet(chat, 1, { name: 'Пельмешка' });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chat, i);
  }
  const score = (chat, user, gm, best, week = weekKey()) =>
    game.db.prepare('INSERT OR REPLACE INTO game_scores (week, chat_id, user_id, game, best, plays) VALUES (?,?,?,?,?,1)').run(week, chat, user, gm, best);
  const play = (chat, user, gm, pts) => {
    const { sid } = game.startGame(chat, user, gm);
    game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 31e3, sid);
    return game.finishGame(user, sid, pts);
  };
  return { game, score, play };
}

test('a person once, with the best of all the chats and weeks; the first ten; my place below them', () => {
  const { game, score } = world();
  score(-1, 1, 'catch', 300);
  score(-2, 1, 'catch', 990, weeksAgo(2)); // the same person in another chat, an older week: this is the record
  for (let u = 2; u <= 12; u++) score(u % 2 ? -1 : -2, u, 'catch', 1000 - u * 10);
  const w = game.worldRecords(12).catch;
  assert.equal(w.players, 12, 'Аня counts once');
  assert.equal(w.top.length, 10);
  assert.deepEqual(w.top.slice(0, 2), [{ name: 'Аня', best: 990 }, { name: 'Боря', best: 980 }], 'her best of all her homes');
  assert.deepEqual(w.me, { rank: 12, best: 880 }, 'Маша: lower than the ten');
  assert.equal(game.worldRecords(2).catch.top[1].me, true, 'me marked in the ten');
  for (const p of w.top) assert.deepEqual(Object.keys(p).sort(), ['best', 'name'], 'no user_id of other chats');
});

test('zero is no record; the same score: who reached it in an earlier week stands higher; only the games one can play', () => {
  const { game, score } = world();
  score(-1, 3, 'laser', 400);
  score(-2, 4, 'laser', 400, weeksAgo(1));
  score(-1, 5, 'laser', 0);
  score(-1, 6, 'mice', 900);
  const w = game.worldRecords(5);
  assert.deepEqual(w.laser.top.map((p) => p.name), ['Гоша', 'Вика']);
  assert.equal(w.laser.me, null, 'played for 0: no place');
  assert.deepEqual(w.match3, { top: [], me: null, players: 0 });
  assert.deepEqual(Object.keys(w), Object.keys(PLAY_GAMES), 'no board for a retired game');
});

test('a finished game brings the fresh board; the tournament brings every game', () => {
  const { game, score, play } = world();
  score(-2, 2, 'catch', 500);
  assert.equal(game.worldRecords(1).catch.players, 1);
  const r = play(-1, 1, 'catch', 600);
  assert.deepEqual(r.world.top, [{ name: 'Аня', best: 600, me: true }, { name: 'Боря', best: 500 }], 'the board is rebuilt after a game');
  assert.deepEqual(r.world.me, { rank: 1, best: 600 });
  const t = game.tournament(-1, 1);
  assert.deepEqual(Object.keys(t.world), Object.keys(PLAY_GAMES));
  assert.equal(t.world.catch.players, 2);
});

test('the screens: «🌍 Лучшие во всех чатах» with the count, a letter face without a photo, «Ты»; nothing when nobody played', () => {
  const w = { top: [{ name: 'Боря', best: 980 }, { name: '<b>x</b>', best: 700 }, { name: 'Аня', best: 500, me: true }], me: { rank: 3, best: 500 }, players: 21 };
  const panel = gamePanel({ top: [], me: null }, 'catch', { world: w });
  assert.match(panel, /<h4 class="gp-title world-title">🌍 Лучшие во всех чатах <small>21 игрок<\/small><\/h4>/);
  assert.match(panel, /<li><span class="pos">👑<\/span><span class="ava" style="[^"]+" aria-hidden="true">Б<\/span><span class="name">Боря<\/span><span class="sc">980<\/span><\/li>/);
  assert.match(panel, /<li class="me"><span class="pos">3<\/span>.*?<span class="name">Ты<\/span><span class="sc">500<\/span>/);
  assert.doesNotMatch(panel, /data-ava|<b>x/, 'no photo lookup of strangers, names escaped');
  assert.match(panel, /gp-play/);
  const low = worldCard({ ...w, top: w.top.slice(0, 2), me: { rank: 14, best: 90 } });
  assert.match(low, /<li class="me below"><span class="pos">14<\/span>.*?Ты<\/span><span class="sc">90<\/span><\/li>/);
  assert.equal(worldCard({ top: [], me: null, players: 0 }), '');
  assert.doesNotMatch(gamePanel(null, 'catch'), /world/);
  assert.match(gameItem('catch', { world: w }), /Лучшие во всех чатах/);
  const sheet = resultSheet({ score: 500, world: w, records: { top: [], me: null } }, 'catch', { left: 2, pet: { status: 'alive' } });
  assert.match(sheet, /<div class="rs-records rs-world">/);
});
