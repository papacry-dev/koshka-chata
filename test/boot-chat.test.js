// public/boot-chat.js: which home the game opens at start, and whose cat is asked for together with /api/me
// (one trip to the server instead of two: /api/me, then /api/state).
import test from 'node:test';
import assert from 'node:assert/strict';
import { chatOfStart, startHints, earlyChat, firstChat } from '../public/boot-chat.js';
import { decodeChat, encodeChat } from '../src/telegram.js';

const G = -100500, H = -1001234567890; // a group and a supergroup
const initData = (start, user = 42) => new URLSearchParams({ query_id: 'q', user: JSON.stringify({ id: user, first_name: 'A' }), auth_date: '1', ...(start ? { start_param: start } : {}), hash: 'h' }).toString();
const home = (chat_id) => ({ chat_id, title: 'Чат', kind: 'group' });
/** /api/me as the server answers it: startChat is the «g…» start link. */
const me = (chats, start = '') => ({ user: { id: 42 }, startChat: decodeChat(start), goPair: start === 'newpair', invite: null, chats: chats.map(home) });

test('a «g…» start link names the group as the server reads it', () => {
  for (const p of [encodeChat(G), encodeChat(H), 'g', 'g-5', 'gx', 'G100', `g${'1'.repeat(21)}`, 'pAbc_1', 'newpair', '', null, undefined]) {
    assert.equal(chatOfStart(p), decodeChat(p), String(p));
  }
  assert.equal(chatOfStart(encodeChat(H)), H);
});

test('what is known before /api/me: the start link and who opens (initData), ?chat, the last visit and by whom', () => {
  assert.deepEqual(startHints({ initData: initData(encodeChat(G)), last: String(H), lastBy: '42' }), { start: encodeChat(G), chat: null, last: H, mine: true });
  assert.equal(startHints({ initData: initData('', 7), last: String(H), lastBy: '42' }).mine, false, 'another account on this phone');
  assert.equal(startHints({ initData: initData(''), last: String(H), lastBy: null }).mine, false, 'the visit before the game kept who made it');
  assert.equal(startHints({ initData: 'user=%7Bbroken&hash=h', last: String(H), lastBy: '42' }).mine, false);
  // DEV in a browser lets anyone into any chat: the last visit is not a guess there, ?chat is
  assert.deepEqual(startHints({ search: `?dev=1&uid=7&chat=${G}`, dev: true, last: String(H), lastBy: '7' }), { start: '', chat: G, last: H, mine: false });
  assert.equal(startHints({ initData: initData(''), search: '?dev=1', dev: true, last: String(G), lastBy: '42' }).mine, true, 'DEV inside Telegram');
  // DEV: ?invite and ?go=pair stand for the start links «p…» and «newpair»
  assert.equal(startHints({ search: '?dev=1&uid=2&invite=abcd', dev: true }).start, 'pabcd');
  assert.equal(startHints({ search: '?dev=1&go=pair', dev: true }).start, 'newpair');
  assert.deepEqual(startHints({ search: '?invite=abcd&go=pair&chat=x', last: null }), { start: '', chat: null, last: null, mine: false }, 'no DEV: ?invite and ?go mean nothing');
});

test('the cat asked for early: the address, a «g…» link, the last visit of the same person; never an invitation or a new pair', () => {
  const hints = (h) => ({ start: '', chat: null, last: null, mine: false, ...h });
  assert.equal(earlyChat(hints({ chat: G })), G);
  assert.equal(earlyChat(hints({ start: encodeChat(H) })), H);
  assert.equal(earlyChat(hints({ chat: G, start: encodeChat(H) })), G, 'boot puts the address first');
  assert.equal(earlyChat(hints({ start: encodeChat(H), last: G, mine: true })), H, 'a button from a group wins over the last visit');
  assert.equal(earlyChat(hints({ last: G, mine: true })), G);
  assert.equal(earlyChat(hints({ last: G, mine: false })), null, 'someone else opened it on this phone');
  for (const start of ['pabcd', 'newpair']) assert.equal(earlyChat(hints({ start, chat: G, last: G, mine: true })), null, start);
  assert.equal(earlyChat(hints({})), null, 'nothing to go by: no early request');
});

test('the home boot opens after /api/me, as before: the address, the start link, the last visit if still ours, the only home', () => {
  assert.equal(firstChat(me([G, H]), { chat: G, last: H }), G);
  assert.equal(firstChat(me([G, H], encodeChat(H)), { chat: null, last: G }), H);
  assert.equal(firstChat(me([], encodeChat(H)), { chat: null, last: null }), H, 'a new member from a group button');
  assert.equal(firstChat(me([G, H]), { chat: null, last: H }), H);
  assert.equal(firstChat(me([G]), { chat: null, last: H }), G, 'the last home is gone: the only one');
  assert.equal(firstChat(me([G, H]), { chat: null, last: -5 }), null, 'the list of cats');
  assert.equal(firstChat(me([]), { chat: null, last: null }), null, 'the first visit: the box');
});

test('the early answer is used only for the home boot opens; otherwise it is dropped', () => {
  const at = (start, chats, { chat = null, last = null, lastBy = '42' } = {}) => {
    const hints = startHints({ initData: initData(start), search: chat ? `?chat=${chat}` : '', last: last && String(last), lastBy });
    return { early: earlyChat(hints), opens: firstChat(me(chats, start), hints) };
  };
  // the usual starts: the early request names the very home boot opens
  for (const [why, x] of Object.entries({
    'the menu button, last visit': at('', [G, H], { last: H }),
    'the only home, last visit': at('', [G], { last: G }),
    'a button in the group': at(encodeChat(H), [G, H], { last: G }),
    'a new member from a group button': at(encodeChat(H), []),
    'someone else’s home from a forwarded button (its answer is an error, the usual path explains it)': at(encodeChat(-777), [G]),
    'the address': at('', [G, H], { chat: G, last: H }),
  })) assert.ok(x.early && x.early === x.opens, why);
  // dropped: the last home is no longer among the player's homes (the only one or the list opens)
  assert.deepEqual(at('', [G], { last: H }), { early: H, opens: G });
  assert.deepEqual(at('', [G, -5], { last: H }), { early: H, opens: null });
  // not asked for at all
  assert.equal(at('', [G], { last: G, lastBy: '7' }).early, null, 'another account on this phone');
  assert.equal(earlyChat(startHints({ search: '?dev=1&uid=1', dev: true, last: String(G), lastBy: '1' })), null, 'DEV in a browser, an old visit');
  assert.equal(at('', [G, H]).early, null, 'no last visit');
  assert.equal(at('', []).early, null, 'the first visit');
  assert.equal(at('pabcd', [G], { last: G }).early, null, 'an invitation to a pair');
  assert.equal(at('newpair', [G], { last: G }).early, null, 'a new pair');
});
