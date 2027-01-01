// The owner, 31.12: «когда котик просит кушать или ещё что-нибудь, чтобы можно было на него перейти через ссылку в чате,
// которая скидывается вместе с оповещением». Under an open «мяу» sticker: the answer button as before, and a second row
// «🐾 Зайти к {коту|кошке}» that opens this home in the game (a pair's: the pair's home, from either private chat).
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { createIO } from '../src/bot.js';
import { encodeChat } from '../src/telegram.js';
import { stickerButtons } from '../src/life.js';

const idle = () => new Promise((r) => setTimeout(r, 20));
const keyboard = (c) => (typeof c.params.reply_markup === 'string' ? JSON.parse(c.params.reply_markup) : c.params.reply_markup).inline_keyboard;

function setup() {
  config.botToken = 'test';
  const calls = [];
  let mid = 0;
  let game;
  const state = { refuse: false }; // the group does not let the bot send stickers
  const io = createIO(() => game, {
    render: async () => Buffer.from('png'),
    sticker: async () => Buffer.from('webp'),
    wait: async () => {},
    api: async (method, params) => {
      calls.push({ method, params: params instanceof FormData ? Object.fromEntries(params) : params });
      if (state.refuse && method === 'sendSticker') throw Object.assign(new Error('sendSticker: Bad Request: not enough rights'), { code: 400 });
      return { message_id: ++mid };
    },
  });
  game = new Game(openDb(':memory:'), io);
  return { game, calls, state };
}

/** A fresh «мяу» of this kind (the day's message limit reset, an open one closed). */
function fresh(game, chat, kind) {
  game.db.prepare(`UPDATE wants SET status = 'failed' WHERE chat_id = ? AND status = 'open'`).run(chat);
  game.db.prepare('UPDATE chats SET post_n = 0, post_extra = 0, post_quiet = 0').run();
  return game.spawnWant(game.getPet(chat), kind);
}

function group(game, gender) {
  game.upsertChat(-1, 'Тестовая группа');
  for (const [id, first_name] of [[1, 'Маша'], [2, 'Дима'], [3, 'Боря']]) game.touchMember(-1, { id, first_name });
  game.createPet(-1, 1, { name: 'Мурка', gender });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
}

test('an open «мяу» sticker: the answer button, then «🐾 Зайти к кошке» opening this home; a tom «к коту»', async () => {
  for (const gender of ['f', 'm']) {
    const { game, calls } = setup();
    group(game, gender);
    await idle();
    calls.length = 0;
    const w = fresh(game, -1, 'food');
    await idle();
    assert.deepEqual(calls.map((c) => c.method), ['sendSticker']);
    const kb = keyboard(calls[0]);
    assert.equal(kb.length, 2, 'two rows');
    assert.equal(kb[0][0].callback_data, `w:${w.id}`, 'the answer in the chat stays first');
    assert.equal(kb[1].length, 1);
    assert.equal(kb[1][0].text, gender === 'f' ? '🐾 Зайти к кошке' : '🐾 Зайти к коту');
    assert.equal(kb[1][0].callback_data, undefined, 'a link, not an answer');
    assert.ok(kb[1][0].url.endsWith(`startapp=${encodeChat(-1)}`), kb[1][0].url);
  }
});

test('the link stays while people answer, and the finished «мяу» keeps its one «Спасибо» link', async () => {
  const { game, calls } = setup();
  group(game, 'f');
  await idle();
  calls.length = 0;
  const w = fresh(game, -1, 'cuddle');
  assert.ok(w.need > 1, 'a «мяу» for several people');
  await idle();
  calls.length = 0;
  game.respondWant(-1, 1, w.id);
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['editMessageReplyMarkup']);
  const kb = keyboard(calls[0]);
  assert.match(kb[0][0].text, new RegExp(`1/${w.need}$`));
  assert.equal(kb[1][0].text, '🐾 Зайти к кошке');
  assert.ok(kb[1][0].url.endsWith(`startapp=${encodeChat(-1)}`));

  calls.length = 0;
  for (let u = 2; u <= w.need; u++) game.respondWant(-1, u, w.id);
  await idle();
  const done = keyboard(calls.at(-1));
  assert.equal(done.length, 1, 'done: one row');
  assert.match(done[0][0].text, /Спасибо/);
});

test('a pair: the link in each private chat opens the pair\'s home', async () => {
  const { game, calls } = setup();
  const { chat, invite } = game.createPair({ id: 11, first_name: 'Маша' });
  game.joinPair(invite, { id: 12, first_name: 'Дима' });
  game.createPet(chat, 11, { name: 'Барсик', gender: 'm' });
  game.warmEgg(chat, 11); game.warmEgg(chat, 12);
  await idle();
  calls.length = 0;
  fresh(game, chat, 'food');
  await idle();
  assert.deepEqual(calls.map((c) => [c.method, Number(c.params.chat_id)]).sort(), [['sendSticker', 11], ['sendSticker', 12]]);
  for (const c of calls) {
    const kb = keyboard(c);
    assert.equal(kb[1][0].text, '🐾 Зайти к коту');
    assert.ok(kb[1][0].url.endsWith(`startapp=${encodeChat(chat)}`), kb[1][0].url);
  }
});

test('stickers refused: the «мяу» as text keeps both rows', async () => {
  const { game, calls, state } = setup();
  group(game, 'f');
  await idle();
  state.refuse = true;
  calls.length = 0;
  const w = fresh(game, -1, 'food');
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['sendSticker', 'sendMessage']);
  const kb = keyboard(calls[1]);
  assert.equal(kb[0][0].callback_data, `w:${w.id}`);
  assert.equal(kb[1][0].text, '🐾 Зайти к кошке');
});

test('the play «мяу» keeps its one link into «Игры»: it already opens the game', () => {
  const pet = { name: 'Мурка', gender: 'f' };
  const b = stickerButtons(pet, { id: 1, kind: 'play', need: 1, responders: [] }, 'open');
  assert.equal(b.button, undefined);
  assert.equal(b.linkTab, 'games');
});
