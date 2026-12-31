import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game, POST_HOURS } from '../src/game.js';
import { config, HOUR } from '../src/config.js';
import { createIO, sentViaBot } from '../src/bot.js';
import { log } from '../src/log.js';

// The owner, 30.12: «автоудаление через 3 часа не работает». Every post of the cat (a gift, a treat, a «мяу», growth,
// the evening report) leaves the chat 3 hours after it was sent. The base remembers it, so a restart forgets nothing.

/** A group (-1) and a pair with adopted cats; notify answers with message ids 101, 102…; remove is recorded. */
function world() {
  const sent = [], removed = [];
  let next = 100;
  const game = new Game(openDb(':memory:'), {
    notify: (chat, text, opts) => { const id = ++next; sent.push({ chat, id, text }); opts.onSent?.(id, chat, false, false); },
    edit: () => {}, react: () => {},
    remove: (chat, id, opts) => removed.push(opts?.quiet ? [chat, id, 'quiet'] : [chat, id]),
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

// The owner, 31.12: «автоудаление сообщений через 3 часа — не работает». Not only the cat's posts: everything the bot
// writes into a chat leaves in 3 hours, and a refusal of Telegram is no longer swallowed without a word.
test('the bot\'s answers in a group (/cat, /top, /help, /feedback, the gallery\'s post) leave in 3 hours too', () => {
  const { game, removed } = world();
  const t = Date.now();
  game.rememberPost(-1, 501); // what src/bot.js, src/feedback.js and server.js call with the id Telegram gave back
  game.rememberPost(-1, undefined); // a send that gave no message: nothing to remember
  game.removeOldPosts(t + 3 * HOUR - 60_000);
  assert.deepEqual(removed, []);
  game.removeOldPosts(t + 3 * HOUR + 60_000);
  assert.deepEqual(removed, [[-1, 501]]);
  assert.equal(game.db.prepare('SELECT COUNT(*) n FROM posts').get().n, 0);
});

test('a card a player sent via the bot leaves too, quietly: Telegram lets only an admin bot delete it', () => {
  const { game, removed } = world();
  const t = Date.now();
  assert.equal(sentViaBot({ via_bot: { is_bot: true, username: 'MiniAiApp_bot' } }, 'miniaiapp_bot'), true);
  assert.equal(sentViaBot({ via_bot: { is_bot: true, username: 'other_bot' } }, 'MiniAiApp_bot'), false);
  assert.equal(sentViaBot({ text: 'привет' }, 'MiniAiApp_bot'), false);
  game.rememberPost(-1, 777, { foreign: true });
  game.removeOldPosts(t + 3 * HOUR + 60_000);
  assert.deepEqual(removed, [[-1, 777, 'quiet']]);
});

test('the tick says in the log how many posts went', (t) => {
  const { game } = world();
  const lines = [];
  log.sink = (line) => lines.push(JSON.parse(line));
  t.after(() => { log.sink = null; });
  const now = Date.now();
  game.notify(-1, 'пост', { kind: 'always' });
  game.removeOldPosts(now + 60_000);
  assert.deepEqual(lines, [], 'nothing due: no line');
  game.removeOldPosts(now + 3 * HOUR + 60_000);
  assert.deepEqual(lines.map((l) => [l.event, l.n, l.forgotten]), [['posts_removed', 1, 0]]);
});

/** The bot's queue with a Telegram that refuses deleteMessage with `answer(call)`; returns the calls and console.error lines. */
async function queueWith(t, answer) {
  const token = config.botToken;
  config.botToken = 'test';
  const errors = [];
  const errorWas = console.error;
  console.error = (...a) => { const line = a.join(' '); if (line.startsWith('tg ')) errors.push(line); else errorWas(...a); }; // the queue's lines only
  t.after(() => { config.botToken = token; console.error = errorWas; });
  const calls = [];
  const io = createIO(() => ({ setBotActive: () => {}, migrateChat: () => {} }), {
    render: async () => null, sticker: async () => null, wait: async () => {},
    api: async (method, params) => {
      calls.push([method, params.chat_id, params.message_id]);
      const e = answer(calls.length);
      if (e) throw e;
      return true;
    },
  });
  return { io, calls, errors, idle: () => new Promise((r) => setTimeout(r, 30)) };
}
const tgError = (code, description, parameters) => Object.assign(new Error(`deleteMessage: ${description}`), { code, parameters });

test('Telegram refuses to delete the bot\'s own post: it is said in the log; already gone: silence', async (t) => {
  const q = await queueWith(t, (n) => (n === 1 ? tgError(400, "Bad Request: message can't be deleted") : tgError(400, 'Bad Request: message to delete not found')));
  q.io.remove(-1, 10);
  q.io.remove(-1, 11);
  await q.idle();
  assert.equal(q.errors.length, 1, q.errors.join(' || '));
  assert.match(q.errors[0], /tg remove failed -1 deleteMessage: Bad Request: message can't be deleted/);
});

test('a player\'s card the bot may not delete (not an admin): silence', async (t) => {
  const q = await queueWith(t, () => tgError(400, "Bad Request: message can't be deleted"));
  q.io.remove(-1, 12, { quiet: true });
  await q.idle();
  assert.deepEqual(q.errors, []);
});

test('too many requests: the delete waits and goes again instead of being lost', async (t) => {
  const q = await queueWith(t, (n) => (n === 1 ? tgError(429, 'Too Many Requests: retry after 1', { retry_after: 1 }) : null));
  q.io.remove(-1, 13);
  await q.idle();
  assert.deepEqual(q.calls, [['deleteMessage', -1, 13], ['deleteMessage', -1, 13]]);
  assert.deepEqual(q.errors, []);
});

test('the group became a supergroup: the old id is not deleted in the new chat', async (t) => {
  const q = await queueWith(t, () => tgError(400, 'Bad Request: group chat was upgraded to a supergroup chat', { migrate_to_chat_id: -1009 }));
  q.io.remove(-1, 14);
  await q.idle();
  assert.deepEqual(q.calls, [['deleteMessage', -1, 14]]);
});
