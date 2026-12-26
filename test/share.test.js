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
