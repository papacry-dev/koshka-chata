import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { readFileSync } from 'node:fs';
import { setBotUsername, boxLink, encodeChat } from '../src/telegram.js';

setBotUsername('cat_bot');

// «Позвать половинку» on a kitten for two: the box goes out with a button. It used to open the home itself, and the
// half who had not come yet saw «Это чужой котёнок на двоих». A pair's button goes through the invite now.
test('the box a pair sends opens the invite; a group keeps its home', () => {
  assert.match(boxLink(-100500, null), new RegExp(`startapp=${encodeChat(-100500)}$`));
  assert.match(boxLink(-5000000000123, 'AbC123xy'), /startapp=pAbC123xy$/);
});

test('one invite serves both: the half who has not come gets the box, the one already in the pair lands at home', () => {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  const { chat, invite } = game.createPair({ id: 11, first_name: 'Маша' });
  assert.deepEqual(pick(game.invitePreview(invite, 12)), { chat, full: false, mine: false }, 'the half: «Маша зовёт тебя» → «Открыть коробку»');
  assert.deepEqual(pick(game.invitePreview(invite, 11)), { chat, full: false, mine: true }, 'the one who called: straight home');
  game.joinPair(invite, { id: 12, first_name: 'Дима' });
  assert.deepEqual(pick(game.invitePreview(invite, 12)), { chat, full: true, mine: true }, 'came, then pressed the box again: home');
  assert.equal(game.getChat(chat).invite, invite, 'the code stays with the home after the half came');
});

const pick = ({ chat, full, mine }) => ({ chat, full, mine });

test('the kitten for two calls the half with one button, no invite card on top; the old share sends the invite too', () => {
  const src = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const egg = src.slice(src.indexOf('function eggScreen()'), src.indexOf('function mainScreen()'));
  assert.ok(!egg.includes('pairInviteCard('), 'no second «позвать» card above the kitten');
  const call = src.slice(src.indexOf('function eggCall('), src.indexOf('function eggScreen()'));
  assert.match(call, /data-a="sharePair">💌 Позвать половинку/);
  assert.match(call, /data-a="copyPair">🔗 Скопировать ссылку-приглашение/);
  assert.match(src, /pair \? S\.state\.inviteLink : S\.state\.link/, 'Telegram before 8.0 shares the invite as well');
});
