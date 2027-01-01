import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The owner, 31.12: «позвать половинку не нажимается; нужно, чтобы чаты предлагалось выбрать». After a caress the app took
// the state of /api/warm, which had no links: «💌 Позвать половинку» then had no invite and fell to window.open of a test
// link, which Telegram's window ignores. Every state the app gets carries the links now, and the button always goes
// through Telegram's chat picker.
const server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

test('every state the server gives carries the links (the pair\'s invite, the home, the chat)', () => {
  assert.match(server, /const stateFor = \(c, user\) => \(\{ \.\.\.game\.state\(c, user\.id\), link: .*inviteLink: game\.isPair\(c\)/);
  assert.equal((server.match(/game\.state\(c, user\.id\)/g) || []).length, 1, 'only stateFor itself calls game.state');
});

test('«💌 Позвать половинку» opens Telegram\'s chat picker, also when the state had no invite yet', () => {
  // 1.01: the tap no longer waits for the server (the picker opens only right after a tap, test/pair-invite-fast.test.js)
  const body = app.slice(app.indexOf('  sharePair: () => {'), app.indexOf('  copyPair:'));
  assert.match(body, /if \(!link\) \{\s*\/\/[^\n]*\n\s*if \(tg\) api\(`\/api\/state\?chat=\$\{S\.chat\}`\)\.then\(\(st\) => \{ S\.state = st; render\(\); \}\)/, 'asks for the link once more, for the next tap');
  assert.match(body, /tg\.shareMessage\(id/, 'Telegram 8.0+: the card through the chat picker');
  assert.match(body, /if \(tg\?\.openTelegramLink\) tg\.openTelegramLink\(url\)/, 'older apps: t.me/share/url, the chat picker too');
  assert.doesNotMatch(body, /openTelegramLink && S\.state\.inviteLink/, 'no window.open inside Telegram');
  assert.match(app, /const pairLink = \(\) => S\.state\.inviteLink \|\| \(tg \? null :/, 'a test link only outside Telegram');
});
