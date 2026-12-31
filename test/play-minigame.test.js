// The play «мяу» is answered by a mini-game (the owner, 31.12: «обязательно должен сыграть в мини-игру. На выбор»):
// its button in the chat opens the game on «Игры», any game finished in the home answers it, a toy or a button does not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { createIO } from '../src/bot.js';
import { encodeChat, decodeChat } from '../src/telegram.js';
import { stickerButtons } from '../src/life.js';
import * as voice from '../src/voice.js';
import { GAMES, WANTS, WANT_COINS, TRAITS, g } from '../public/shared.js';
import { resultSheet, wantLine } from '../public/games.js';
import { chatOfStart, tabOfStart, startHints, earlyChat } from '../public/boot-chat.js';

function setup({ gender = 'f' } = {}) {
  const sent = [];
  const edits = [];
  let mid = 100;
  const game = new Game(openDb(':memory:'), {
    notify: (chat, text, opts = {}) => { sent.push({ chat, text, opts }); opts.onSent?.(++mid, chat); },
    edit: (chat, messageId, text, opts = {}) => edits.push({ chat, messageId, text, opts }),
    react: () => {},
    remove: () => {},
  });
  const mk = (chat = -1) => {
    game.upsertChat(chat, 'Тестовая группа');
    game.touchMember(chat, { id: 1, first_name: 'Маша' });
    game.touchMember(chat, { id: 2, first_name: 'Дима' });
    game.createPet(chat, 1, { name: 'Пельмень', gender, look: { fur: '#f39a4c' } });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chat, i);
    return game.getPet(chat);
  };
  const pair = () => {
    const { chat, invite } = game.createPair({ id: 11, first_name: 'Маша' });
    game.joinPair(invite, { id: 12, first_name: 'Дима' });
    game.createPet(chat, 11, { name: 'Барсик', gender, random: true });
    game.warmEgg(chat, 11); game.warmEgg(chat, 12);
    return chat;
  };
  return { game, sent, edits, mk, pair };
}

/** A new «мяу» of this kind: the open one is dropped, the day's ration starts over. */
function fresh(game, chat, kind = 'play') {
  game.db.prepare(`UPDATE wants SET status = 'failed' WHERE chat_id = ? AND status = 'open'`).run(chat);
  game.db.prepare('UPDATE chats SET post_n = 0, post_extra = 0, post_quiet = 0').run();
  return game.spawnWant(game.getPet(chat), kind);
}
/** A game played for `secs` seconds (the session is moved back in time) and finished with `score`. */
function play(game, chat, user, name, score, secs) {
  const { sid } = game.startGame(chat, user, name);
  game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - secs * 1000, sid);
  return game.finishGame(user, sid, score);
}
const enough = (name) => (GAMES[name].minSec || 10) + 1; // «Прыжок на шкаф» has no minimum time, its points are capped by perSec

test('the toy in the room and the button in the chat no longer answer the play «мяу»', () => {
  const { game, mk } = setup();
  mk();
  const w = fresh(game, -1);
  const r = game.act(-1, 1, 'play');
  assert.equal(r.want, undefined, 'the toy is care, not the answer');
  assert.equal(game.openWant(-1).id, w.id);
  assert.throws(() => game.respondWant(-1, 2, w.id), /мини-игру/, 'an old button in the chat says how to answer');
  assert.throws(() => game.respondWant(-1, 2, w.id, { viaApp: true }), /мини-игру/, 'and so does an old app');
  assert.deepEqual(game.openWant(-1).responders, []);
  assert.equal(game.state(-1, 2).pet.want.id, w.id, 'the banner still waits');
});

test('a finished mini-game answers it, whichever game: the «мяу» rewards, the message edited', () => {
  const { game, edits, mk } = setup();
  mk();
  for (const name of Object.keys(GAMES)) {
    const w = fresh(game, -1);
    const coins = game.getPet(-1).coins;
    const r = play(game, -1, 2, name, 120, enough(name));
    assert.equal(r.score, 120, name);
    assert.equal(r.want?.done, true, name);
    assert.ok(r.want.coins >= WANT_COINS, name);
    assert.equal(game.getPet(-1).coins - coins, (r.rewards?.coins || 0) + r.want.coins, `${name}: the game's coins and the «мяу»'s`);
    assert.equal(game.openWant(-1), null, name);
    const row = game.db.prepare('SELECT status, responders FROM wants WHERE id = ?').get(w.id);
    assert.equal(row.status, 'done');
    assert.deepEqual(JSON.parse(row.responders).map((x) => x.name), ['Дима']);
    assert.match(edits.at(-1).text, /Откликнулись: Дима/, `${name}: the message says who came`);
  }
  // the next game has no «мяу» to answer
  assert.equal(play(game, -1, 1, 'catch', 300, 31).want, undefined);
});

test('a quit at once does not answer: shorter than minSec, or no points in «Прыжок на шкаф»', () => {
  const { game, mk } = setup();
  mk();
  const w = fresh(game, -1);
  let r = play(game, -1, 2, 'catch', 500, 3);
  assert.equal(r.score, 0, 'the anti-cheat as before');
  assert.deepEqual(r.want, { waits: true }, 'the sheet says the cat still waits');
  r = play(game, -1, 2, 'memory', 400, GAMES.memory.minSec - 3);
  assert.deepEqual(r.want, { waits: true });
  assert.equal(game.openWant(-1).id, w.id);
  assert.deepEqual(game.openWant(-1).responders, []);
  r = play(game, -1, 2, 'catch', 0, GAMES.catch.minSec + 1);
  assert.equal(r.want.done, true, 'zero points, but the whole game was played');

  fresh(game, -1);
  r = play(game, -1, 1, 'power', 0, 20);
  assert.deepEqual(r.want, { waits: true }, 'three misses, not one jump');
  r = play(game, -1, 1, 'power', 35, 20);
  assert.equal(r.want.done, true);

  // the «мяу» time is out (the minute tick has not closed it yet): the game is just a game
  const late = fresh(game, -1);
  game.db.prepare('UPDATE wants SET expires_at = ? WHERE id = ?').run(Date.now() - 1000, late.id);
  assert.equal(play(game, -1, 2, 'laser', 300, 31).want, undefined);
});

test('other «мяу» are as they were: a game does not answer them, care and buttons do', () => {
  const { game, mk } = setup();
  mk();
  fresh(game, -1, 'food');
  assert.equal(play(game, -1, 2, 'mice', 300, 31).want, undefined);
  assert.equal(game.openWant(-1).kind, 'food');
  assert.equal(game.act(-1, 2, 'feed').want.done, true, 'feeding in the app answers it');

  const c = fresh(game, -1, 'cuddle');
  play(game, -1, 1, 'mice', 300, 31);
  assert.deepEqual(game.openWant(-1).responders, []);
  assert.equal(game.respondWant(-1, 1, c.id).done, false);
  assert.equal(game.respondWant(-1, 2, c.id).done, false);

  const d = fresh(game, -1, 'door');
  assert.equal(game.respondWant(-1, 2, d.id).done, true, 'the chat button answers the rest');
});

test('kitten for two: the play «мяу» comes to both, a game by either answers it, both private copies are edited', () => {
  const { game, sent, edits, pair } = setup({ gender: 'm' });
  const chat = pair();
  const n = sent.length;
  const w = fresh(game, chat);
  assert.equal(w.need, 1);
  const copies = sent.slice(n);
  assert.deepEqual(copies.map((m) => m.chat).sort(), [11, 12]);
  for (const m of copies) {
    assert.equal(m.opts.linkChat, chat);
    assert.equal(m.opts.linkTab, 'games', 'the button opens «Игры» of the pair');
    assert.equal(m.opts.buttons, undefined, 'no answer button');
    assert.equal(m.opts.link, '🎮 Барсик зовёт в мини-игру');
  }
  assert.equal(game.act(chat, 11, 'play').want, undefined);
  const r = play(game, chat, 12, 'match3', 900, GAMES.match3.minSec + 1);
  assert.equal(r.want.done, true);
  assert.deepEqual(edits.slice(-2).map((e) => e.chat).sort(), [11, 12], 'both private chats');
  for (const e of edits.slice(-2)) {
    assert.match(e.text, /Откликнулись: Дима/);
    assert.equal(e.opts.linkChat, chat);
  }
  assert.equal(play(game, chat, 11, 'catch', 300, 31).want, undefined, 'answered once for the pair');
});

test('the chat gets a sticker with one button into «Игры»: a group and both private chats of a pair', async () => {
  config.botToken = 'test';
  const calls = [];
  let mid = 0;
  let game;
  let refuse = false; // the group does not let the bot send stickers
  const io = createIO(() => game, {
    render: async () => Buffer.from('png'),
    sticker: async () => Buffer.from('webp'),
    wait: async () => {},
    api: async (method, params) => {
      calls.push({ method, params: params instanceof FormData ? Object.fromEntries(params) : params });
      if (refuse && method === 'sendSticker') throw Object.assign(new Error('sendSticker: Bad Request: not enough rights'), { code: 400 });
      return { message_id: ++mid };
    },
  });
  game = new Game(openDb(':memory:'), io);
  const idle = () => new Promise((r) => setTimeout(r, 20));
  const keyboard = (c) => (typeof c.params.reply_markup === 'string' ? JSON.parse(c.params.reply_markup) : c.params.reply_markup).inline_keyboard;

  game.upsertChat(-1, 'Тестовая группа');
  game.touchMember(-1, { id: 1, first_name: 'Маша' });
  game.touchMember(-1, { id: 2, first_name: 'Дима' });
  game.createPet(-1, 1, { name: 'Мурка', gender: 'f', look: { fur: '#f39a4c' } });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
  await idle();
  calls.length = 0;
  fresh(game, -1);
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['sendSticker']);
  const kb = keyboard(calls[0]);
  assert.equal(kb.length, 1);
  assert.equal(kb[0].length, 1, 'one button');
  assert.equal(kb[0][0].text, '🎮 Мурка зовёт в мини-игру');
  assert.equal(kb[0][0].callback_data, undefined, 'it does not answer, it opens the game');
  assert.match(kb[0][0].url, /[?&]startapp=g1-games$/);
  assert.equal(decodeChat(kb[0][0].url.split('startapp=')[1]), -1, 'the server reads the home');

  // answered by a game: the button thanks and opens the home
  calls.length = 0;
  play(game, -1, 2, 'catch', 300, 31);
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['editMessageReplyMarkup']);
  const done = calls[0].params.reply_markup.inline_keyboard;
  assert.match(done[0][0].text, /Спасибо, Дима/);
  assert.match(done[0][0].url, /[?&]startapp=g1$/);

  // a pair: the sticker in each private chat, the button opens the pair's «Игры»
  const { chat, invite } = game.createPair({ id: 11, first_name: 'Маша' });
  game.joinPair(invite, { id: 12, first_name: 'Дима' });
  game.createPet(chat, 11, { name: 'Барсик', gender: 'm', random: true });
  game.warmEgg(chat, 11); game.warmEgg(chat, 12);
  await idle();
  calls.length = 0;
  fresh(game, chat);
  await idle();
  assert.deepEqual(calls.map((c) => [c.method, Number(c.params.chat_id)]).sort(), [['sendSticker', 11], ['sendSticker', 12]]);
  for (const c of calls) {
    const [[b]] = keyboard(c);
    assert.equal(b.text, '🎮 Барсик зовёт в мини-игру');
    assert.ok(b.url.endsWith(`startapp=${encodeChat(chat, 'games')}`), b.url);
  }

  // stickers refused: the «мяу» goes as text, the cat's words with the same one button
  refuse = true;
  calls.length = 0;
  const w = fresh(game, -1);
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['sendSticker', 'sendMessage']);
  assert.equal(calls[1].params.text, `🐈 Мурка: ${w.text}`);
  const [[b]] = keyboard(calls[1]);
  assert.equal(b.text, '🎮 Мурка зовёт в мини-игру');
  assert.match(b.url, /[?&]startapp=g1-games$/);
  config.botToken = '';
});

test('texts for a tomcat and a cat: the request lines, the button, the result sheet', () => {
  for (const gender of ['m', 'f']) {
    const { game, sent, mk } = setup({ gender });
    const pet = mk();
    const w = fresh(game, -1);
    assert.doesNotMatch(sent.at(-1).text, /[{}|]/);
    assert.equal(sent.at(-1).opts.link, '🎮 Пельмень зовёт в мини-игру');
    assert.doesNotMatch(w.text, /[{}|]/);
    // every play line at every age and for every trait, in a group and in a pair (no «чат» there)
    for (const stage of [1, 2, 3, 4]) {
      for (const t of Object.keys(TRAITS)) {
        for (const pairHome of [false, true]) {
          for (const line of voice.wantGroups('play', { ...pet, stage, traits: [t] }, { pair: pairHome }).flat()) {
            const s = g(gender, line);
            assert.doesNotMatch(s, /[{}|]/, line);
            if (pairHome) assert.doesNotMatch(s, /(^|[^а-яё])чат/i, line);
          }
        }
      }
    }
    for (const line of voice.ZOOMIES) assert.doesNotMatch(g(gender, line), /[{}|]/, line);
    // the sticker's button and the result sheet
    assert.equal(stickerButtons(pet, w, 'open').link, '🎮 Пельмень зовёт в мини-игру');
    const sheet = g(gender, resultSheet({ score: 300, best: 300, newRecord: true, rewards: null, want: { done: true, coins: 10 } }, 'catch', { pet: { name: 'Пельмень', gender } }));
    assert.match(sheet, gender === 'm' ? /😻 Пельмень доволен: поиграли!/ : /😻 Пельмень довольна: поиграли!/);
    assert.match(sheet, /\+10 🪙/);
    assert.match(g(gender, wantLine({ done: true, coins: 10 })), gender === 'm' ? /Он доволен/ : /Она довольна/);
    assert.match(g(gender, wantLine({ waits: true }, { name: 'Пельмень' })), /Пельмень ещё ждёт/);
    assert.equal(wantLine(undefined), '', 'no «мяу», nothing on the sheet');
  }
  assert.match(WANTS.play.button, /^🎮 Сыграть в мини-игру$/, 'the banner in the app');
});

test('a start link may name a tab: «g…-games» opens the home on «Игры»', () => {
  const G = -100500;
  assert.equal(encodeChat(G, 'games'), 'g100500-games');
  for (const p of ['g100500-games', 'g100500-fair', 'g100500-x', 'g100500-', 'g100500-Games', 'g100500-games-1', 'g100500_games', encodeChat(-8000000000000001, 'games')]) {
    assert.equal(chatOfStart(p), decodeChat(p), p);
  }
  assert.equal(chatOfStart('g100500-games'), G);
  assert.equal(tabOfStart('g100500-games'), 'games');
  assert.equal(tabOfStart('g100500'), null);
  assert.equal(tabOfStart('g100500-x'), null, 'an unknown tab: the home, as it opens');
  assert.equal(chatOfStart('g100500-x'), G);
  assert.equal(tabOfStart('pabcd'), null);
  // the home is asked for early as with any «g…» link; DEV stands for the link with ?start
  assert.equal(earlyChat({ start: 'g100500-games', chat: null, last: null, mine: false }), G);
  assert.equal(startHints({ search: '?dev=1&start=g100500-games', dev: true }).start, 'g100500-games');
  assert.equal(startHints({ search: '?start=g100500-games' }).start, '', 'no DEV: ?start means nothing');
});
