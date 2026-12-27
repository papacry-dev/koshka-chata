import test from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../src/config.js';
import { shareAppButton } from '../src/bot.js';

test('the share button opens the Telegram chat picker with a link to the mini app', () => {
  const was = config.appShortName;
  config.appShortName = 'pet';
  try {
    const b = shareAppButton('MiniAiApp_bot');
    assert.match(b.text, /Поделиться приложением/);
    const u = new URL(b.url);
    assert.equal(u.origin + u.pathname, 'https://t.me/share/url');
    assert.equal(u.searchParams.get('url'), 'https://t.me/MiniAiApp_bot/pet');
    assert.ok(u.searchParams.get('text').length > 10);
    config.appShortName = '';
    assert.equal(new URL(shareAppButton('MiniAiApp_bot').url).searchParams.get('url'), 'https://t.me/MiniAiApp_bot');
  } finally { config.appShortName = was; }
});

test('the share card is sent and pinned once per person', async () => {
  const { pinShareCard } = await import('../src/bot.js');
  const { openDb } = await import('../src/db.js');
  const { Game } = await import('../src/game.js');
  const game = new Game(openDb(':memory:'));
  const calls = [];
  const api = async (method, params) => { calls.push({ method, params }); return { message_id: 77 }; };
  assert.equal(await pinShareCard(api, game, 555), true);
  assert.deepEqual(calls.map((c) => c.method), ['sendMessage', 'pinChatMessage']);
  assert.match(calls[0].params.text, /Как поделиться кошкой/);
  const urls = calls[0].params.reply_markup.inline_keyboard.flat().map((b) => b.url);
  assert.ok(urls.some((u) => /startgroup=cat/.test(u)), 'into a group');
  assert.ok(urls.some((u) => u.startsWith('https://t.me/share/url')), 'to friends');
  assert.equal(calls[1].params.message_id, 77);
  assert.equal(calls[1].params.disable_notification, true);
  assert.equal(await pinShareCard(api, game, 555), false, 'not again on the next /start');
  assert.equal(calls.length, 2);
  await pinShareCard(async (m, p) => { calls.push({ m }); if (m === 'pinChatMessage') throw new Error('no'); return { message_id: 1 }; }, game, 556);
  assert.equal(game.kvGet('share_pin:556'), '1', 'a refused pin does not break /start');
});
