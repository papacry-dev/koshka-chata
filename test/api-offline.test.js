import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Found by the QA run (scripts/qa, 31.12): with the server restarting after an update, or with no network, any button of
// the game showed the browser's own words in the toast: «Failed to fetch» (Chrome, Android), «Load failed» (iPhone).
// api() now says it in the game's words; the error stays a TypeError, so the loading screen still tells «Нет связи с кошкой».
const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

/** app.js's own api(), with fetch replaced (a day-old login and its screen: test/stale-login.test.js). */
function apiWith(fetchImpl) {
  const start = app.indexOf('async function api(');
  const src = app.slice(start, app.indexOf('\n}\n', start) + 2);
  return new Function('fetch', 'initData', 'DEV', 'qs', `let stale = ''; const staleLogin = () => {};\n${src}\nreturn api;`)(fetchImpl, '', true, new URLSearchParams('uid=1&name=A'));
}

test('no answer at all: the game\'s words instead of «Failed to fetch» / «Load failed»', async () => {
  for (const browser of ['Failed to fetch', 'Load failed', 'NetworkError when attempting to fetch resource.']) {
    const api = apiWith(async () => { throw new TypeError(browser); });
    await assert.rejects(api('/api/act', { chat: -1, kind: 'pet' }), (e) => {
      assert.ok(e instanceof TypeError, 'still a TypeError: boot() shows «Нет связи с кошкой» by it');
      assert.match(e.message, /Нет связи/);
      assert.doesNotMatch(e.message, /[A-Za-z]/, `no browser words: «${e.message}»`);
      return true;
    });
  }
});

test('an answer of the game keeps its own words and status', async () => {
  const api = apiWith(async () => new Response(JSON.stringify({ error: 'Твой лимит на сегодня исчерпан' }), { status: 400 }));
  await assert.rejects(api('/api/act', {}), (e) => e.message === 'Твой лимит на сегодня исчерпан' && e.status === 400);
  const ok = apiWith(async () => new Response(JSON.stringify({ ok: 1 }), { status: 200 }));
  assert.deepEqual(await ok('/api/state?chat=-1'), { ok: 1 });
});

test('a proxy page instead of JSON (the server is starting) is not shown as code either', async () => {
  const api = apiWith(async () => new Response('<html>502 Bad Gateway</html>', { status: 502 }));
  await assert.rejects(api('/api/state?chat=-1'), (e) => /^[^A-Za-z]+$/.test(e.message) && e.status === 502);
});
