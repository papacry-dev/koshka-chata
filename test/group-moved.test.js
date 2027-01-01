// The owner, 1.01: «пользователь не может зайти в кошку, хотя и бот в чате есть и сам пользователь» — «Ты не участник этого чата».
// A group that becomes a supergroup (an admin changes a setting) gets a new id from Telegram; every old button in the chat (the
// pinned post, a «мяу») still names the old one, and Telegram answers for it «group chat was upgraded to a supergroup chat».
// The home opens under its new id now. And Telegram not answering (no network, too many requests) no longer turns away someone the
// game knows in that home.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { memberOf, verifyMembership } from '../src/bot.js';

const OLD = -4123456789, NEW = -1004123456789;
const anya = { id: 7, first_name: 'Аня' }, stranger = { id: 8, first_name: 'Гость' };

function home(chatId = OLD) {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {}, remove: () => {} });
  game.upsertChat(chatId, 'Семья');
  game.touchMember(chatId, anya);
  game.touchMember(chatId, { id: 9, first_name: 'Дима' });
  game.createPet(chatId, anya.id, { name: 'Мурка' });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(chatId, [anya.id, 9][i] ?? 100 + i);
  return game;
}

/** Telegram of the test: answer(method, params) gives { ok, result } or an error; every call is kept. */
function telegram(t, answer) {
  const calls = [];
  const fetch = globalThis.fetch, token = config.botToken;
  config.botToken = '1:test';
  globalThis.fetch = async (url, opts) => {
    const method = String(url).split('/').pop(), params = JSON.parse(opts.body);
    calls.push([method, params.chat_id]);
    const a = answer(method, params);
    if (a instanceof Error) throw a;
    return { json: async () => a };
  };
  t.after(() => { globalThis.fetch = fetch; config.botToken = token; });
  return calls;
}
const upgraded = { ok: false, error_code: 400, description: 'Bad Request: group chat was upgraded to a supergroup chat', parameters: { migrate_to_chat_id: NEW } };
const member = { ok: true, result: { status: 'member', user: { id: anya.id } } };

test('an old button of a group that became a supergroup opens its cat under the new id', async (t) => {
  const game = home();
  const calls = telegram(t, (method, p) => (method === 'getChatMember' ? (p.chat_id === OLD ? upgraded : member) : { ok: true, result: { title: 'Семья' } }));
  assert.deepEqual(await memberOf(game, OLD, anya), { chatId: NEW, status: 'member' });
  assert.equal(game.getPet(NEW)?.name, 'Мурка', 'the cat moved with the home');
  assert.equal(game.getChat(OLD), undefined);
  assert.equal(game.movedTo(OLD), NEW);
  calls.length = 0;
  assert.deepEqual(await memberOf(game, OLD, anya), { chatId: NEW, status: 'member' });
  assert.deepEqual(calls, [['getChatMember', NEW]], 'the next old button goes straight to the new id');
});

test('the bot heard of the move first, or before a restart: an old button leads to the home, the home stays whole', async (t) => {
  const heard = home();
  heard.migrateChat(OLD, NEW); // the «migrate_to_chat_id» message in the group
  const calls = telegram(t, (method, p) => (p.chat_id === OLD ? upgraded : member));
  assert.deepEqual(await memberOf(heard, OLD, anya), { chatId: NEW, status: 'member' });
  assert.deepEqual(calls, [['getChatMember', NEW]]);

  const restarted = home(NEW); // moved yesterday: the server has forgotten the old id since
  assert.deepEqual(await memberOf(restarted, OLD, anya), { chatId: NEW, status: 'member' });
  assert.equal(restarted.getChat(NEW)?.title, 'Семья', 'the home under the new id is not touched');
  assert.equal(restarted.getPet(NEW)?.name, 'Мурка');
});

test('someone not in the new group is still turned away', async (t) => {
  const game = home();
  telegram(t, (method, p) => (p.chat_id === OLD ? upgraded : { ok: true, result: { status: 'left', user: { id: stranger.id } } }));
  assert.deepEqual(await memberOf(game, OLD, stranger), { chatId: NEW, status: false });
});

test('Telegram not answering does not turn away someone the game knows in that home; a clear «no» still does', async (t) => {
  const game = home();
  let reply;
  telegram(t, () => reply);
  for (const [why, r] of [['no network', new TypeError('fetch failed')], ['too many requests', { ok: false, error_code: 429, description: 'Too Many Requests: retry after 5', parameters: { retry_after: 5 } }], ['its own trouble', { ok: false, error_code: 502, description: 'Bad Gateway' }]]) {
    reply = r;
    assert.equal(await verifyMembership(game, OLD, anya), 'member', `${why}: Аня has been in this home`);
    assert.equal(await verifyMembership(game, OLD, stranger), false, `${why}: a stranger is not let in`);
  }
  for (const description of ['Bad Request: chat not found', 'Forbidden: bot is not a member of the group chat']) {
    reply = { ok: false, error_code: description.startsWith('Bad') ? 400 : 403, description };
    assert.equal(await verifyMembership(game, OLD, anya), false, description);
  }
});

test('the server asks through memberOf, and the game takes the id its state answers with', () => {
  const server = fs.readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  const require = server.slice(server.indexOf('async function requireChat('), server.indexOf('const devRoutes'));
  assert.match(require, /game\.movedTo\(chatId\)/, 'an id known to have moved is the new one at once');
  assert.match(require, /await memberOf\(game, chatId, user\)/);
  const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const load = app.slice(app.indexOf('async function loadState('), app.indexOf('async function openFirstChat('));
  assert.match(load, /if \(S\.state\.chat\?\.id && S\.state\.chat\.id !== S\.chat\) S\.chat = S\.state\.chat\.id;/);
});
