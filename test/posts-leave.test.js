import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game, POST_HOURS } from '../src/game.js';
import { config, HOUR } from '../src/config.js';

// The owner, 30.12: «автоудаление через 3 часа не работает». Every post of the cat (a gift, a treat, a «мяу», growth,
// the evening report) leaves the chat 3 hours after it was sent. The base remembers it, so a restart forgets nothing.

/** A group (-1) and a pair with adopted cats; notify answers with message ids 101, 102…; remove is recorded. */
function world() {
  const sent = [], removed = [];
  let next = 100;
  const game = new Game(openDb(':memory:'), {
    notify: (chat, text, opts) => { const id = ++next; sent.push({ chat, id, text }); opts.onSent?.(id, chat, false, false); },
    edit: () => {}, react: () => {},
    remove: (chat, id) => removed.push([chat, id]),
  });
  game.upsertChat(-1, 'Чат');
  for (const id of [1, 2]) game.touchMember(-1, { id, first_name: `U${id}` });
  game.createPet(-1, 1, { name: 'Луна', gender: 'f' });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(-1, 1 + i);
  const { chat: pair, invite } = game.createPair({ id: 11, first_name: 'U11' });
  game.joinPair(invite, { id: 12, first_name: 'U12' });
  game.db.exec('DELETE FROM posts'); // «теперь дома», «принял(а) приглашение»: count from the test's own posts
  sent.length = 0; removed.length = 0;
  return { game, pair, sent, removed };
}
const mine = (removed, ids) => removed.filter(([, id]) => ids.includes(id));

test('a post of the cat leaves the chat 3 hours later, not before', () => {
  const { game, sent, removed } = world();
  const t = Date.now();
  assert.equal(POST_HOURS, 3);
  game.notify(-1, '⭐ Подарок от щедрого человека!', { kind: 'always' });
  const [{ id }] = sent;
  game.removeOldPosts(t + 3 * HOUR - 60_000);
  assert.deepEqual(removed, [], 'two hours 59 minutes: still there');
  game.removeOldPosts(t + 3 * HOUR + 60_000);
  assert.deepEqual(removed, [[-1, id]]);
  game.removeOldPosts(t + 4 * HOUR);
  assert.equal(removed.length, 1, 'once');
});

test('the minute tick removes them, also after a restart of the server', () => {
  const { game, sent, removed } = world();
  const t = Date.now();
  game.notify(-1, '🍤 Королевские креветки! Мурчит на весь чат 😻', { kind: 'always' });
  const ids = sent.map((s) => s.id);
  const again = new Game(game.db, { remove: (chat, id) => removed.push([chat, id]) }); // a new process, the same base
  again.tick(t + 3 * HOUR + 60_000);
  assert.deepEqual(mine(removed, ids), [[-1, ids[0]]]);
});

test('a pair gets a copy in each private chat: both copies leave', () => {
  const { game, pair, sent, removed } = world();
  const t = Date.now();
  game.notify(pair, '💞 Новость для двоих', { kind: 'always' });
  assert.deepEqual(sent.map((s) => s.chat).sort(), [11, 12]);
  game.removeOldPosts(t + 3 * HOUR + 60_000);
  assert.deepEqual(removed.sort(), sent.map((s) => [s.chat, s.id]).sort());
});

test('a post the game already removed (an answered «мяу») is not deleted twice; one the ration kept out is not recorded', () => {
  const { game, sent, removed } = world();
  const t = Date.now();
  game.notify(-1, 'мяу', { kind: 'always' });
  game.remove(-1, sent[0].id);
  assert.equal(removed.length, 1);
  game.removeOldPosts(t + 3 * HOUR + 60_000);
  assert.equal(removed.length, 1);
  game.db.prepare(`UPDATE chats SET freq = 'pause' WHERE chat_id = -1`).run();
  assert.equal(game.notify(-1, 'лишнее'), false);
  assert.equal(game.db.prepare('SELECT COUNT(*) n FROM posts').get().n, 0);
});

test('a post older than Telegram lets a bot delete (48 h) is only forgotten', () => {
  const { game, sent, removed } = world();
  const t = Date.now();
  game.notify(-1, 'давнее', { kind: 'always' });
  game.removeOldPosts(t + 47 * HOUR + 60_000); // the bot was off for two days
  assert.deepEqual(mine(removed, [sent[0].id]), []);
  assert.equal(game.db.prepare('SELECT COUNT(*) n FROM posts').get().n, 0);
});

test('a group upgraded to a supergroup: its old message ids are dropped, never deleted in the new chat', () => {
  const { game, removed } = world();
  const t = Date.now();
  game.notify(-1, 'до переезда', { kind: 'always' });
  game.migrateChat(-1, -1001);
  game.removeOldPosts(t + 3 * HOUR + 60_000);
  assert.deepEqual(removed, []);
});
