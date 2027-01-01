import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { addWish, listWishes, wishMedia, sendWishMedia, handleWishChat, WISH_MEDIA } from '../src/wishes.js';

// The owner, 1.01: «можно ли там высылать скриншоты, фотографии и голосом проблему описывать? Если нет — сделай, чтоб было
// удобно». A wish from the game brings up to 3 pictures and a voice; the author gets them in the bot's private chat, silently,
// with the wish's number and words and never the person's name. Where the game cannot use the microphone, «🎤 Голосом»
// opens the chat with the bot: a voice or a picture there within 15 minutes is a wish as well.
const png = (n = 10) => `data:image/png;base64,${Buffer.alloc(n, 7).toString('base64')}`;
const voice = (type = 'audio/webm;codecs=opus', n = 20) => `data:${type};base64,${Buffer.alloc(n, 3).toString('base64')}`;
const fakeTg = (fail = {}) => {
  const calls = [];
  return { calls, tg: async (method, params) => { calls.push({ method, params }); if (fail[method]) throw Object.assign(new Error(fail[method]), { code: 400 }); return { message_id: 1 }; } };
};

test('the game\'s attachments are checked: up to 3 pictures of the usual kinds, one voice, each within its size', () => {
  const m = wishMedia({ photos: [png(), png(), png()], voice: voice() });
  assert.equal(m.photos.length, 3);
  assert.equal(m.photos[0].type, 'image/png');
  assert.equal(m.voice.type, 'audio/webm');
  assert.deepEqual(wishMedia({}), { photos: [], voice: null });
  assert.throws(() => wishMedia({ photos: [png(), png(), png(), png()] }), /Не больше 3/);
  assert.throws(() => wishMedia({ photos: ['data:text/html;base64,PGI+'] }), /вложение/i);
  assert.throws(() => wishMedia({ photos: [png(WISH_MEDIA.photoBytes + 1)] }), /слишком большое/);
  assert.throws(() => wishMedia({ voice: voice('audio/webm', WISH_MEDIA.voiceBytes + 1) }), /слишком большое/);
});

test('a wish may be only a picture or a voice; the list says what came with it', () => {
  const db = openDb(':memory:');
  const a = addWish(db, { user: 1, chat: -5, text: '  ', media: wishMedia({ photos: [png(), png()], voice: voice() }) });
  const b = addWish(db, { user: 1, chat: -5, text: 'кнопка не жмётся', media: wishMedia({ photos: [png()] }) });
  assert.ok(a > 0 && b > a, 'the ids of the wishes');
  assert.deepEqual(listWishes(db).map((w) => w.text), ['кнопка не жмётся [📷]', '[📷×2 🎤]']);
  assert.throws(() => addWish(db, { user: 1, chat: -5, text: ' ', media: wishMedia({}) }), /пару слов/);
});

test('the author gets the pictures as one album and the voice, silently, with the number and the words', async () => {
  const { calls, tg } = fakeTg();
  await sendWishMedia(7, 'кнопка не жмётся', wishMedia({ photos: [png(), png()], voice: voice('audio/mp4') }), { tg, admins: [42] });
  assert.deepEqual(calls.map((c) => c.method), ['sendMediaGroup', 'sendVoice']);
  const album = calls[0].params, media = JSON.parse(album.get('media'));
  assert.equal(album.get('chat_id'), '42');
  assert.equal(album.get('disable_notification'), 'true');
  assert.deepEqual(media.map((x) => x.media), ['attach://p0', 'attach://p1']);
  assert.equal(media[0].caption, '💡 Пожелание №7: кнопка не жмётся');
  assert.ok(album.get('p1') instanceof Blob);
  assert.equal(calls[1].params.get('voice').type, 'audio/mp4');
  assert.equal(calls[1].params.get('disable_notification'), 'true');

  const one = fakeTg();
  await sendWishMedia(8, '', wishMedia({ photos: [png()] }), { tg: one.tg, admins: [42, 43] });
  assert.deepEqual(one.calls.map((c) => [c.method, c.params.get('chat_id'), c.params.get('caption')]), [['sendPhoto', '42', '💡 Пожелание №8'], ['sendPhoto', '43', '💡 Пожелание №8']]);
});

test('a voice Telegram will not take as a voice (webm) goes as a file', async () => {
  const { calls, tg } = fakeTg({ sendVoice: 'Bad Request: wrong file type' });
  await sendWishMedia(9, 'голосом', wishMedia({ voice: voice() }), { tg, admins: [42] });
  assert.deepEqual(calls.map((c) => c.method), ['sendVoice', 'sendDocument']);
  assert.equal(calls[1].params.get('caption'), '💡 Пожелание №9: голосом');
  assert.match(calls[1].params.get('document').name, /\.webm$/);
});

test('«🎤 Голосом» in the chat with the bot: after /start wish a voice or a picture is a wish, copied to the author', async () => {
  const db = openDb(':memory:');
  const game = { db };
  const { calls, tg } = fakeTg();
  const t0 = Date.parse('2027-01-01T12:00:00Z');
  const msg = (extra) => ({ message: { message_id: 50, from: { id: 1001, first_name: 'Гость' }, chat: { id: 1001, type: 'private' }, ...extra } });
  assert.equal(await handleWishChat(game, msg({ voice: { file_id: 'v0' } }), { tg, admins: [42], now: t0 }), false, 'not asked for: no auto-replies');
  assert.equal(await handleWishChat(game, msg({ text: '/start wish' }), { tg, admins: [42], now: t0 }), true);
  assert.match(calls.at(-1).params.text, /голосовое или пришли скриншот/);
  calls.length = 0;
  assert.equal(await handleWishChat(game, msg({ voice: { file_id: 'v1' }, caption: 'не открывается кот' }), { tg, admins: [42], now: t0 + 60e3 }), true);
  const copy = calls.find((c) => c.method === 'copyMessage');
  assert.deepEqual({ to: copy.params.chat_id, from: copy.params.from_chat_id, id: copy.params.message_id, silent: copy.params.disable_notification }, { to: 42, from: 1001, id: 50, silent: true });
  assert.match(copy.params.caption, /^💡 Пожелание №1: не открывается кот$/);
  assert.match(calls.at(-1).params.text, /Передано автору/);
  assert.deepEqual(listWishes(db).map((w) => w.text), ['не открывается кот [🎤 голосовое]']);
  assert.equal(await handleWishChat(game, msg({ photo: [{ file_id: 'p' }] }), { tg, admins: [42], now: t0 + 16 * 60e3 }), false, 'after 15 minutes the chat is quiet again');
});

test('the game sends pictures and a voice; no microphone in the app: the chat with the bot', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(app, /accept="image\/\*"/);
  assert.match(app, /new MediaRecorder\(/);
  assert.match(app, /\?start=wish/);
  assert.match(app, /api\('\/api\/wish', \{ chat: S\.chat, text: inp\.value, photos: att\.photos, voice: att\.voice\?\.data \}\)/);
  assert.match(server, /wishMedia\(body\)/);
  assert.match(server, /sendWishMedia\(/);
  assert.match(server, /readBody\(req, url\.pathname === '\/api\/wish' \? WISH_BODY : 64e3\)/);
  const bot = readFileSync(new URL('../src/bot.js', import.meta.url), 'utf8');
  assert.match(bot, /if \(await handleWishChat\(game, u\)\) return;/);
});
