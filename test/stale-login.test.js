import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { staleInitData, STALE_LOGIN, validateInitData } from '../src/telegram.js';

// Found in the server's log (1.01): a Mini App left open over a day (Telegram Desktop keeps it) asked /api/state every 30 s
// and /api/admin every minute, and each got 401 «Открой игру из Telegram». Telegram's login lives a day (validateInitData),
// a reload keeps the same old one, and the player saw the words for a browser while in Telegram; taps were lost.
// Now the server tells a day-old login apart, the game says to open it again and asks nothing more.
const TOKEN = '123:test-token';
const signed = (authDate, token = TOKEN, user = { id: 1001, first_name: 'Мурка' }) => {
  const params = new URLSearchParams({ auth_date: String(authDate), query_id: 'q1', user: JSON.stringify(user) });
  const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
  params.set('hash', crypto.createHmac('sha256', crypto.createHmac('sha256', 'WebAppData').update(token).digest()).update(check).digest('hex'));
  return String(params);
};
const now = Math.floor(Date.now() / 1000), HOUR = 3600;

test('a login Telegram signed a day ago is stale; a fresh one, a foreign one or a broken one is not', () => {
  assert.ok(validateInitData(signed(now - HOUR), TOKEN), 'an hour old: a good login');
  assert.equal(staleInitData(signed(now - HOUR), TOKEN), false);
  assert.equal(validateInitData(signed(now - 25 * HOUR), TOKEN), null, 'a day old: refused as before');
  assert.equal(staleInitData(signed(now - 25 * HOUR), TOKEN), true);
  assert.equal(staleInitData(signed(now - 25 * HOUR, 'another:token'), TOKEN), false, 'signed by another bot');
  assert.equal(staleInitData(signed(now - 25 * HOUR).replace(/hash=\w/, 'hash=0'), TOKEN), false, 'a broken signature');
  assert.equal(staleInitData('', TOKEN), false);
  assert.equal(staleInitData('user=%7B%7D', TOKEN), false, 'no signature at all');
});

test('the words say what to do, and not «Открой игру из Telegram»', () => {
  assert.match(STALE_LOGIN, /больше суток/);
  assert.match(STALE_LOGIN, /закрой.*открой/i);
  assert.doesNotMatch(STALE_LOGIN, /[A-Za-z]/);
  const server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(server, /staleInitData\(/, 'the 401 of the server tells a day-old login apart');
  assert.match(server, /stale: true/);
});

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const piece = (head) => { const start = app.indexOf(head); assert.ok(start >= 0, head); return app.slice(start, app.indexOf('\n}\n', start) + 2); };

/** app.js's own api() and staleLogin(), with fetch and the loading screen replaced. */
function gameWith(fetchImpl) {
  const screens = [];
  const window = { bootScreen: (text, mode) => screens.push({ text, mode }) };
  const src = `let stale = '';\n${piece('function staleLogin(')}\n${piece('async function api(')}\nreturn api;`;
  const api = new Function('fetch', 'initData', 'DEV', 'qs', 'window', 'chrome', src)(fetchImpl, 'query_id=q1', false, new URLSearchParams(), window, () => {});
  return { api, screens };
}

test('the game: a day-old login takes the whole screen with «Закрыть игру», and nothing more is asked', async () => {
  let asked = 0;
  const { api, screens } = gameWith(async () => { asked++; return new Response(JSON.stringify({ error: STALE_LOGIN, stale: true }), { status: 401 }); });
  await assert.rejects(api('/api/tap', { chat: -1, n: 5 }), (e) => e.message === STALE_LOGIN && e.status === 401);
  assert.deepEqual(screens, [{ text: STALE_LOGIN, mode: 'close' }]);
  await assert.rejects(api('/api/state?chat=-1'), (e) => e.message === STALE_LOGIN, 'the poll every 30 s');
  await assert.rejects(api('/api/act', { chat: -1, kind: 'pet' }), (e) => e.message === STALE_LOGIN);
  assert.equal(asked, 1, 'no more requests to the server: they filled its log');
  assert.equal(screens.length, 1, 'the screen once');
});

test('the game: another 401 (no login at all) keeps the old way: words in a toast, the next request goes', async () => {
  let asked = 0;
  const { api, screens } = gameWith(async () => { asked++; return new Response(JSON.stringify({ error: 'Открой игру из Telegram' }), { status: 401 }); });
  await assert.rejects(api('/api/state?chat=-1'), (e) => e.message === 'Открой игру из Telegram');
  await assert.rejects(api('/api/state?chat=-1'));
  assert.equal(asked, 2);
  assert.deepEqual(screens, []);
});

test('the loading screen has a button that closes the app; the author\'s page stops asking too', () => {
  const boot = readFileSync(new URL('../public/boot.js', import.meta.url), 'utf8');
  assert.match(boot, /mode === 'close'/);
  assert.match(boot, /Закрыть игру/);
  assert.match(boot, /\.close\(\)/, 'Telegram.WebApp.close(): a reload keeps the old login');
  // its words took 4 lines on 320×568 and pushed the button under the edge (so did «Позвать ещё раз», by 3 px): the words
  // stand on the bottom now and grow upwards; a short one still starts at 78% of the height
  const index = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  assert.match(index, /\.boot-text \{[^}]*bottom: calc\(24px[^}]*min-height: calc\(22% - 24px/);
  assert.doesNotMatch(index, /\.boot-text \{[^}]*top: 78%/);
  const admin = readFileSync(new URL('../public/admin.js', import.meta.url), 'utf8');
  assert.match(admin, /data\.stale/);
  assert.match(admin, /if \(!stale && !document\.hidden/, 'the minute poll stops');
});
