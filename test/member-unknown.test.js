// The owner, 1.01: a player's two cats both say «не открывается». The server's log: getChatMember answered
// «Bad Request: PARTICIPANT_ID_INVALID» for both homes. That is Telegram unable to look the person up in the chat at the moment,
// not «not a member» (someone who left comes back as status «left»). Someone the game knows in that home is let in, as when
// Telegram does not answer; a stranger still is not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { verifyMembership, memberOf } from '../src/bot.js';

const CHAT = -4223344556;
const anya = { id: 7, first_name: 'Аня' }, stranger = { id: 8, first_name: 'Гость' };

function home() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {}, remove: () => {} });
  game.upsertChat(CHAT, 'Тестовая группа');
  game.touchMember(CHAT, anya);
  game.touchMember(CHAT, { id: 9, first_name: 'Дима' });
  game.createPet(CHAT, anya.id, { name: 'Клёпа' });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(CHAT, [anya.id, 9][i] ?? 100 + i);
  return game;
}
function telegram(t, answer) {
  const fetch = globalThis.fetch, token = config.botToken;
  config.botToken = '1:test';
  globalThis.fetch = async (url, opts) => ({ json: async () => answer(String(url).split('/').pop(), JSON.parse(opts.body)) });
  t.after(() => { globalThis.fetch = fetch; config.botToken = token; });
}
const bad = (description) => ({ ok: false, error_code: 400, description });

test('Telegram cannot look the person up (PARTICIPANT_ID_INVALID, USER_ID_INVALID, user not found): the one the game knows comes in', async (t) => {
  const game = home();
  let reply;
  telegram(t, () => reply);
  for (const d of ['Bad Request: PARTICIPANT_ID_INVALID', 'Bad Request: USER_ID_INVALID', 'Bad Request: user not found']) {
    reply = bad(d);
    assert.equal(await verifyMembership(game, CHAT, anya), 'member', `${d}: Аня has played in this home`);
    assert.equal(await verifyMembership(game, CHAT, stranger), false, `${d}: a stranger is not let in`);
    assert.deepEqual(await memberOf(game, CHAT, anya), { chatId: CHAT, status: 'member' });
  }
});

test('a clear answer still decides: «left» and «chat not found» keep the home shut', async (t) => {
  const game = home();
  let reply;
  telegram(t, () => reply);
  reply = { ok: true, result: { status: 'left', user: { id: anya.id } } };
  assert.equal(await verifyMembership(game, CHAT, anya), false, 'she left the group');
  reply = bad('Bad Request: chat not found');
  assert.equal(await verifyMembership(game, CHAT, anya), false);
});
