import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { channelId, digestText, pendingNews, postNews, loadNews, NEWS_HOUR } from '../src/news.js';

const H = 3600e3;
// game-local wall clock → UTC timestamp (TZ_OFFSET, not the server's clock)
const at = (day, hour, min = 0) => Date.parse(`${day}T00:00:00Z`) + (hour - config.tzOffset) * H + min * 60e3;

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cat news '));
fs.mkdirSync(path.join(root, 'public/news'), { recursive: true });
for (const f of ['a.jpg', 'b.jpg', 'c.jpg']) fs.writeFileSync(path.join(root, 'public/news', f), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

function setup() {
  const db = openDb(':memory:');
  const calls = [];
  let failWith = null;
  const tg = async (method, params) => {
    const p = params instanceof FormData ? Object.fromEntries([...params.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : `<file ${v.name}>`])) : params;
    calls.push({ method, params: p });
    if (failWith) throw failWith;
    return method === 'sendMediaGroup' ? [{ message_id: 1 }, { message_id: 2 }] : { message_id: 1 };
  };
  const post = (entries, now, extra = {}) => postNews(db, { tg, now, entries, channel: '@koshka_news', root, link: 'https://t.me/cat_bot/app', ...extra });
  return { db, calls, post, fail: (e) => { failWith = e; } };
}

const e = (id, day, photos) => ({ id, day, text: `новость ${id}`, ...(photos ? { photos } : {}) });

test('channel id: @name as is, t.me links become @name, a private invite or nothing gives null', () => {
  assert.equal(channelId('@koshka_news'), '@koshka_news');
  assert.equal(channelId('https://t.me/koshka_news'), '@koshka_news');
  assert.equal(channelId('http://t.me/koshka_news/'), '@koshka_news');
  assert.equal(channelId('t.me/koshka_news'), '@koshka_news');
  assert.equal(channelId('  koshka_news '), '@koshka_news');
  assert.equal(channelId('-1001234567890'), '-1001234567890');
  assert.equal(channelId('https://t.me/+AbCdEf123'), null);
  assert.equal(channelId(''), null);
  assert.equal(channelId(undefined), null);
});

test('digest: a dated title, one bullet per entry, the game link last; no link, no last line', () => {
  const text = digestText([e('x', '2027-01-02'), e('y', '2027-01-02')], '2027-01-02', { link: 'https://t.me/cat_bot/app' });
  assert.equal(text, '🐾 Новое в Кошке чата · 2 января\n\n• новость x\n• новость y\n\n👉 Играть: https://t.me/cat_bot/app');
  assert.equal(digestText([e('x', '2027-03-15')], '2027-03-15'), '🐾 Новое в Кошке чата · 15 марта\n\n• новость x');
});

test('the real news file loads, and today\'s digest is short enough to be a photo caption', () => {
  const news = loadNews();
  assert.ok(news.length > 0);
  const day = news.at(-1).day;
  const text = digestText(news.filter((n) => n.day === day), day, { link: 'https://t.me/cat_bot/app' });
  assert.ok(text.length <= 1024, `${text.length} chars`);
});

test('pending: not posted yet and not from the future', () => {
  const { db } = setup();
  const list = [e('old', '2027-01-01'), e('now', '2027-01-02'), e('later', '2027-01-03')];
  assert.deepEqual(pendingNews(db, list, at('2027-01-02', 12)).map((n) => n.id), ['old', 'now']);
});

test('posts once at 20:00 game time: not before, not twice the same day, nothing without new entries', async () => {
  const { db, calls, post } = setup();
  const list = [e('a', '2027-01-02')];
  assert.equal(await post(list, at('2027-01-02', NEWS_HOUR - 1, 59)), 0, 'not before 20:00');
  assert.equal(calls.length, 0);
  assert.equal(await post(list, at('2027-01-02', 20, 1)), 1);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, 'sendMessage');
  assert.equal(calls[0].params.chat_id, '@koshka_news');
  assert.match(calls[0].params.text, /^🐾 Новое в Кошке чата · 2 января\n\n• новость a/);
  // a later PR the same evening waits for tomorrow
  const more = [...list, e('b', '2027-01-02')];
  assert.equal(await post(more, at('2027-01-02', 22)), 0, 'one post a day');
  assert.equal(calls.length, 1);
  assert.equal(await post(more, at('2027-01-03', 20, 5)), 1, 'tomorrow it goes');
  assert.match(calls[1].params.text, /• новость b/);
  assert.doesNotMatch(calls[1].params.text, /новость a/);
  assert.equal(await post(more, at('2027-01-04', 20, 5)), 0, 'nothing new: nothing sent');
  assert.equal(calls.length, 2);
  assert.equal(await post(more, at('2027-01-04', 20, 5)), 0);
});

test('the first run does not dump old history: older than yesterday is marked quietly', async () => {
  const { db, calls, post } = setup();
  const list = [e('ancient', '2026-12-20'), e('before', '2026-12-31'), e('yesterday', '2027-01-01'), e('today', '2027-01-02')];
  assert.equal(await post(list, at('2027-01-02', 20)), 2);
  assert.equal(calls.length, 1);
  assert.doesNotMatch(calls[0].params.text, /ancient|before/);
  assert.match(calls[0].params.text, /новость yesterday\n• новость today/);
  assert.deepEqual(pendingNews(db, list, at('2027-01-03', 21)), [], 'the old ones count as posted');
});

test('only old entries: nothing is sent, they are just marked', async () => {
  const { db, calls, post } = setup();
  const list = [e('ancient', '2026-12-20')];
  assert.equal(await post(list, at('2027-01-02', 20)), 0);
  assert.equal(calls.length, 0);
  assert.deepEqual(pendingNews(db, list, at('2027-01-02', 21)), []);
});

test('a Telegram error marks nothing; the next try waits 10 minutes, then it goes', async () => {
  const { db, calls, post, fail } = setup();
  const lines = [];
  const { log } = await import('../src/log.js');
  log.sink = (l) => lines.push(JSON.parse(l));
  try {
    const list = [e('a', '2027-01-02')];
    fail(Object.assign(new Error('sendMessage: Bad Request: chat not found'), { code: 400 }));
    assert.equal(await post(list, at('2027-01-02', 20)), 0);
    assert.equal(pendingNews(db, list, at('2027-01-02', 20)).length, 1, 'not marked');
    assert.ok(lines.some((l) => l.level === 'error' && l.event === 'news_post'));
    fail(null);
    assert.equal(await post(list, at('2027-01-02', 20, 5)), 0, 'no spam loop: 10 minutes between tries');
    assert.equal(calls.length, 1);
    assert.equal(await post(list, at('2027-01-02', 20, 11)), 1);
    assert.equal(calls.length, 2);
    assert.ok(lines.some((l) => l.event === 'news_posted' && l.n === 1 && l.day === '2027-01-02'));
  } finally { log.sink = null; }
});

test('one photo: sendPhoto with the caption', async () => {
  const { calls, post } = setup();
  await post([e('a', '2027-01-02', ['public/news/a.jpg'])], at('2027-01-02', 20));
  assert.deepEqual(calls.map((c) => c.method), ['sendPhoto']);
  assert.equal(calls[0].params.chat_id, '@koshka_news');
  assert.equal(calls[0].params.photo, '<file a.jpg>');
  assert.match(calls[0].params.caption, /^🐾 Новое/);
});

test('two or more photos: one media group of two, the caption on the first', async () => {
  const { calls, post } = setup();
  await post([e('a', '2027-01-02', ['public/news/a.jpg', 'public/news/b.jpg']), e('b', '2027-01-02', ['public/news/c.jpg'])], at('2027-01-02', 20));
  assert.deepEqual(calls.map((c) => c.method), ['sendMediaGroup']);
  const media = JSON.parse(calls[0].params.media);
  assert.equal(media.length, 2, 'never more than 2');
  assert.match(media[0].caption, /• новость a\n• новость b/);
  assert.equal(media[1].caption, undefined);
  assert.equal(calls[0].params[media[0].media.replace('attach://', '')], '<file a.jpg>');
  assert.equal(calls[0].params[media[1].media.replace('attach://', '')], '<file b.jpg>');
});

test('a text longer than a caption: the photos first, then the words as a message', async () => {
  const { calls, post } = setup();
  const long = { id: 'long', day: '2027-01-02', text: 'мяу '.repeat(300), photos: ['public/news/a.jpg'] };
  await post([long], at('2027-01-02', 20));
  assert.deepEqual(calls.map((c) => c.method), ['sendPhoto', 'sendMessage']);
  assert.equal(calls[0].params.caption, undefined);
  assert.match(calls[1].params.text, /мяу мяу/);
});

test('a photo file gone missing does not block the words', async () => {
  const { calls, post } = setup();
  assert.equal(await post([e('a', '2027-01-02', ['public/news/none.jpg'])], at('2027-01-02', 20)), 1);
  assert.deepEqual(calls.map((c) => c.method), ['sendMessage']);
});

test('channel posts never leave: nothing goes to rememberPost, and no channel means no post', async () => {
  const db = openDb(':memory:');
  const game = new Game(db);
  let remembered = 0;
  game.rememberPost = () => { remembered++; };
  const calls = [];
  const tg = async (method) => { calls.push(method); return { message_id: 7 }; };
  const list = [e('a', '2027-01-02', ['public/news/a.jpg'])];
  assert.equal(await postNews(game, { tg, now: at('2027-01-02', 20), entries: list, channel: '', root }), 0, 'no channel');
  assert.equal(calls.length, 0);
  assert.equal(await postNews(game, { tg, now: at('2027-01-02', 20), entries: list, channel: 'https://t.me/koshka_news', root }), 1);
  assert.equal(remembered, 0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM posts').get().n, 0, 'not in the 3-hour list');
});
