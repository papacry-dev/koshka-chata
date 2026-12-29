import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { serveStatic, unchanged } from '../src/static.js';

/** The game's way of serving public/, over a real socket, from a temporary folder. */
async function site(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-static-'));
  const root = path.join(dir, 'public');
  fs.mkdirSync(root);
  const server = http.createServer((req, res) => serveStatic(req, res, root, new URL(req.url, 'http://x').pathname));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  // a raw path: fetch would tidy «..» away
  const raw = (p) => new Promise((done, fail) => http.get(`${base}${p}`, (res) => { res.resume(); res.on('end', () => done(res.statusCode)); }).on('error', fail));
  return { dir, root, base, raw };
}

test('a second entry gets 304 with no body; a new version after a deploy comes in full', async (t) => {
  const { root, base } = await site(t);
  const file = path.join(root, 'app.js');
  fs.writeFileSync(file, 'one');
  fs.utimesSync(file, new Date(), new Date('2026-12-28T10:00:00Z'));

  const first = await fetch(`${base}/app.js`);
  assert.equal(first.status, 200);
  assert.equal(await first.text(), 'one');
  const etag = first.headers.get('etag');
  assert.match(etag, /^W\/"[0-9a-f]{20}"$/);
  assert.equal(first.headers.get('last-modified'), 'Mon, 28 Dec 2026 10:00:00 GMT');
  assert.equal(first.headers.get('cache-control'), 'no-cache', 'the browser asks on every entry, so a deploy shows at once');
  assert.match(first.headers.get('content-type'), /^text\/javascript/);

  const again = await fetch(`${base}/app.js`, { headers: { 'if-none-match': etag } });
  assert.equal(again.status, 304);
  assert.equal(await again.text(), '');
  assert.equal(again.headers.get('etag'), etag);
  assert.equal(again.headers.get('cache-control'), 'no-cache');

  // the same size, written anew by a deploy: only the time differs
  fs.writeFileSync(file, 'two');
  fs.utimesSync(file, new Date(), new Date('2026-12-29T10:00:00Z'));
  const deployed = await fetch(`${base}/app.js`, { headers: { 'if-none-match': etag } });
  assert.equal(deployed.status, 200);
  assert.equal(await deployed.text(), 'two');
  assert.notEqual(deployed.headers.get('etag'), etag);

  // a longer file with the very same time is new as well
  const etag2 = deployed.headers.get('etag');
  fs.writeFileSync(file, 'three');
  fs.utimesSync(file, new Date(), new Date('2026-12-29T10:00:00Z'));
  const longer = await fetch(`${base}/app.js`, { headers: { 'if-none-match': etag2 } });
  assert.equal(longer.status, 200);
  assert.equal(await longer.text(), 'three');

  // a build that gives every file one fixed date: the same size and the same time, other bytes — still a new version
  const etag3 = longer.headers.get('etag');
  fs.writeFileSync(file, 'tree!');
  fs.utimesSync(file, new Date(), new Date('2026-12-29T10:00:00Z'));
  const sameDate = await fetch(`${base}/app.js`, { headers: { 'if-none-match': etag3 } });
  assert.equal(sameDate.status, 200);
  assert.equal(await sameDate.text(), 'tree!');
  assert.notEqual(sameDate.headers.get('etag'), etag3);
});

test('HEAD gives the headers without a body and answers 304 the same way', async (t) => {
  const { root, base } = await site(t);
  fs.writeFileSync(path.join(root, 'index.html'), '<!doctype html>');
  const head = await fetch(`${base}/`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.match(head.headers.get('content-type'), /^text\/html/);
  assert.equal(await head.text(), '');
  const etag = head.headers.get('etag');
  assert.ok(etag);
  assert.equal((await fetch(`${base}/index.html`, { method: 'HEAD', headers: { 'if-none-match': etag } })).status, 304);
  assert.equal(await (await fetch(`${base}/`)).text(), '<!doctype html>', '/ is index.html');
});

test('404 for a missing file, a folder and anything outside public/', async (t) => {
  const { dir, root, base, raw } = await site(t);
  fs.mkdirSync(path.join(root, 'museum'));
  fs.writeFileSync(path.join(dir, 'secret.txt'), 'no');
  assert.equal((await fetch(`${base}/nope.js`)).status, 404);
  assert.equal((await fetch(`${base}/museum`)).status, 404);
  assert.equal((await fetch(`${base}/museum/nope.png`, { method: 'HEAD' })).status, 404);
  assert.equal(await raw('/..%2fsecret.txt'), 404);
  assert.equal(await raw('/../secret.txt'), 404);
});

test('If-None-Match: weak comparison, a list or «*»', () => {
  const tag = 'W/"3-19b6a1c0e00"';
  assert.equal(unchanged(tag, tag), true);
  assert.equal(unchanged('"3-19b6a1c0e00"', tag), true, 'a proxy may drop W/');
  assert.equal(unchanged('"x", W/"3-19b6a1c0e00"', tag), true);
  assert.equal(unchanged('*', tag), true);
  assert.equal(unchanged('W/"4-19b6a1c0e00"', tag), false);
  assert.equal(unchanged(undefined, tag), false);
  assert.equal(unchanged('', tag), false);
});
