import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { sendLetters, LETTERS } from '../src/broadcast.js';

const letter = { id: 't1', at: 1000, until: 5000, html: '<b>Спасибо</b>' };

function setup() {
  const game = new Game(openDb(':memory:'));
  game.subscribe({ id: 11, first_name: 'A' });
  game.subscribe({ id: 12, first_name: 'B' });
  game.subscribe({ id: 13, first_name: 'C' });
  const calls = [];
  const tg = async (method, params) => {
    calls.push({ method, params });
    if (method === 'sendMessage' && params.chat_id === 13) throw Object.assign(new Error('blocked'), { code: 403 });
    return { message_id: 100 + params.chat_id };
  };
  return { game, calls, tg };
}

test('a letter goes once to every active subscriber, at its time, with the share buttons, and is pinned', async () => {
  const { game, calls, tg } = setup();
  const opts = { tg, letters: [letter], botName: 'MiniAiApp_bot', pause: 0 };
  assert.equal(await sendLetters(game, { ...opts, now: 999 }), 0, 'not before its time');
  assert.equal(await sendLetters(game, { ...opts, now: 6000 }), 0, 'not after its window');
  assert.equal(calls.length, 0);

  assert.equal(await sendLetters(game, { ...opts, now: 2000 }), 2);
  const sends = calls.filter((c) => c.method === 'sendMessage');
  assert.deepEqual(sends.map((c) => c.params.chat_id), [11, 12, 13]);
  assert.equal(sends[0].params.parse_mode, 'HTML');
  assert.equal(sends[0].params.text, '<b>Спасибо</b>');
  const urls = sends[0].params.reply_markup.inline_keyboard.flat().map((b) => b.url);
  assert.ok(urls.some((u) => /startgroup=cat/.test(u)), 'share buttons are on the letter');
  const pins = calls.filter((c) => c.method === 'pinChatMessage');
  assert.deepEqual(pins.map((c) => [c.params.chat_id, c.params.message_id, c.params.disable_notification]), [[11, 111, true], [12, 112, true]]);
  assert.equal(game.kvGet('share_pin:11'), '111', '/start will not pin the old card on top');
  assert.equal(game.db.prepare('SELECT active FROM subscribers WHERE user_id = 13').get().active, 0, 'blocked the bot');

  calls.length = 0;
  assert.equal(await sendLetters(game, { ...opts, now: 3000 }), 0, 'never twice');
  assert.equal(calls.length, 0);
});

test('the thank-you letter is due at 09:00 Tashkent on 28 December and is valid Telegram HTML', () => {
  const l = LETTERS.find((x) => x.id === 'thanks-2026-12');
  assert.equal(new Date(l.at).toISOString(), '2026-12-28T04:00:00.000Z');
  assert.ok(l.until > l.at);
  assert.match(l.html, /Спасибо, что играете/);
  assert.ok(!/<(?!\/?b>)/.test(l.html), 'only <b> tags');
  assert.ok(!/&(?![a-z]+;)/.test(l.html));
});
