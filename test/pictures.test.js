import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, HOUR } from '../src/config.js';
import { BREEDS, ITEMS, LOOK, randomLook } from '../public/shared.js';
import { sceneSVG, petView, MOMENTS, WANT_KINDS } from '../src/scene.js';
import { renderPNG, CACHE_MAX } from '../src/picture.js';
import { createIO, sendCard, editCard } from '../src/bot.js';
import { CLEAR_AFTER, eventButton } from '../src/life.js';

const hasResvg = await import('@resvg/resvg-js').then(() => true, () => false);

const cat = (over = {}) => ({
  status: 'alive', stage: 3, branch: '', breed: '', mood: 70, hunger: 80, health: 90,
  look: randomLook(() => 0.4), equipped: {}, sleeping: false, ...over,
});

function checkSVG(svg, label) {
  assert.doesNotMatch(svg, /NaN|undefined|\[object|<text/, label);
  assert.doesNotMatch(svg, /\p{Extended_Pictographic}/u, label);
  const ids = new Set([...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.has(ref), `${label}: missing #${ref}`);
  const stack = [];
  for (const [, close, tag, self] of svg.matchAll(/<(\/?)([a-zA-Z]+)[^<>]*?(\/?)>/g)) {
    if (self) continue;
    if (close) assert.equal(stack.pop(), tag, label);
    else stack.push(tag);
  }
  assert.deepEqual(stack, [], label);
}

const allMoments = () => MOMENTS.flatMap((kind) => {
  if (['want', 'answered', 'ignored'].includes(kind)) return WANT_KINDS.map((want) => ({ kind, want, have: 1 }));
  return kind === 'moved' ? [{ kind }, { kind, away: true }] : [{ kind }];
});

/** n-th variant of a breed's own look; without a pedigree — every value of every customiser option in turn. */
function lookOf(breed, n) {
  const own = BREEDS[breed]?.look || {};
  return Object.fromEntries(Object.entries(LOOK).map(([k, all]) => {
    const options = own[k] || all;
    return [k, options[n % options.length]];
  }));
}

test('every moment draws a valid SVG for every breed and stage', () => {
  const wear = Object.entries(ITEMS).filter(([, it]) => it.kind === 'wear');
  const breeds = ['', ...Object.keys(BREEDS), 'mix:siamese'];
  let n = 0;
  for (const breed of breeds) {
    for (const stage of [0, 1, 2, 3, 4]) {
      for (const moment of allMoments()) {
        const [id, it] = wear[n % wear.length];
        const pet = cat({ breed, look: lookOf(breed, n), stage, status: stage ? 'alive' : 'egg', equipped: { [it.slot]: id }, branch: ['', 'sweet', 'sport', 'dandy', 'punk'][n % 5] });
        checkSVG(sceneSVG(pet, { ...moment, hour: n % 24 }), `${breed} ${stage} ${JSON.stringify(moment)}`);
        n++;
      }
    }
  }
  checkSVG(sceneSVG(null, { kind: 'box', hour: 3 }), 'no cat');
  checkSVG(sceneSVG(null), 'no moment');
});

test('the picture is pure and shows this cat at this moment', () => {
  const pet = cat({ stage: 4, breed: 'mainecoon' });
  const a = sceneSVG(pet, { kind: 'want', want: 'food', hour: 12 });
  assert.equal(sceneSVG(pet, { kind: 'want', want: 'food', hour: 12 }), a);
  for (const other of [
    sceneSVG(pet, { kind: 'want', want: 'food', hour: 23 }),
    sceneSVG(pet, { kind: 'answered', want: 'food', hour: 12 }),
    sceneSVG({ ...pet, equipped: { head: 'crown' } }, { kind: 'want', want: 'food', hour: 12 }),
    sceneSVG({ ...pet, mood: 5 }, { kind: 'want', want: 'food', hour: 12 }),
  ]) assert.notEqual(other, a);
});

function setup(api, { render = async () => Buffer.from('png'), sticker = async () => Buffer.from('webp') } = {}) {
  config.botToken = 'test';
  const calls = [];
  let mid = 0;
  let game;
  const io = createIO(() => game, {
    render,
    sticker,
    wait: async () => {},
    api: async (method, params) => {
      const p = params instanceof FormData ? Object.fromEntries(params) : params;
      calls.push({ method, params: p });
      await api?.(method, p, calls);
      return { message_id: ++mid };
    },
  });
  game = new Game(openDb(':memory:'), io);
  return { game, io, calls };
}
const idle = () => new Promise((r) => setTimeout(r, 20));
const tgError = (code, message, parameters) => Object.assign(new Error(message), { code, parameters });

function adopt(game, chatId = -1) {
  game.upsertChat(chatId, 'A');
  game.touchMember(chatId, { id: 1, first_name: 'Маша' });
  game.touchMember(chatId, { id: 2, first_name: 'Дима' });
  game.createPet(chatId, 1, { name: 'Пельмень', look: { fur: '#f39a4c' } });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chatId, i);
  return game.getPet(chatId);
}

test('«мяу» goes out as a sticker with its answer button and a link to the cat; the answer changes only the buttons', async () => {
  const { game, calls } = setup();
  const pet = adopt(game);
  await idle();
  calls.length = 0;
  const w = game.spawnWant(pet, 'food');
  await idle();
  assert.equal(calls[0].method, 'sendSticker');
  assert.ok(calls[0].params.sticker instanceof Blob);
  assert.equal(calls[0].params.sticker.type, 'image/webp');
  assert.equal(calls[0].params.caption, undefined, 'a sticker has no words under it');
  const kb = JSON.parse(calls[0].params.reply_markup).inline_keyboard;
  // the owner, 31.12: the «мяу» in the chat also opens the cat (meow-open-link.test.js has the rest)
  assert.equal(kb.length, 2, 'the answer, then «🐾 Зайти к …» on its own row');
  assert.equal(kb[0][0].callback_data, `w:${w.id}`);
  assert.match(kb[0][0].text, /Пельмень просит есть/);
  assert.match(kb[1][0].text, /^🐾 Зайти к (коту|кошке)$/);
  assert.ok(kb[1][0].url, 'a link into the game');
  const r = game.respondWant(-1, 2, w.id);
  assert.match(r.said, /Пельмень: /, 'the cat\'s words go to the toast of whoever tapped');
  await idle();
  assert.deepEqual(calls.slice(1).map((c) => c.method), ['editMessageReplyMarkup']);
  const done = calls[1].params.reply_markup.inline_keyboard;
  assert.match(done[0][0].text, /Спасибо, Дима/);
  assert.ok(done[0][0].url, 'after the answer the button leads into the game');
});

test('an answered «мяу» sticker leaves the chat a minute later; old photos stay', async () => {
  const { game, calls } = setup();
  const pet = adopt(game);
  const w = game.spawnWant(pet, 'food');
  await idle();
  game.respondWant(-1, 2, w.id);
  await idle();
  calls.length = 0;
  game.clearAnsweredWants(Date.now() + 30e3);
  await idle();
  assert.deepEqual(calls, [], 'the thanks stays for a minute');
  game.clearAnsweredWants(Date.now() + CLEAR_AFTER + 1000);
  await idle();
  assert.deepEqual(calls.map((c) => [c.method, c.params.chat_id]), [['deleteMessage', -1]]);
  game.clearAnsweredWants(Date.now() + 5 * 60e3);
  await idle();
  assert.equal(calls.length, 1, 'deleted once');

  // a photo «мяу» from before stickers is never deleted
  const pet2 = adopt(game, -2);
  const w2 = game.spawnWant(pet2, 'food');
  await idle();
  game.db.prepare('UPDATE wants SET messages = ? WHERE id = ?').run(JSON.stringify([{ c: -2, m: 9, p: 1 }]), w2.id);
  game.respondWant(-2, 2, w2.id);
  calls.length = 0;
  game.clearAnsweredWants(Date.now() + 5 * 60e3);
  await idle();
  assert.ok(!calls.some((c) => c.method === 'deleteMessage'));
});

const copies = (game, id) => JSON.parse(game.db.prepare('SELECT messages FROM wants WHERE id = ?').get(id).messages);

test('a «мяу» nobody answered leaves the chat; the cat stays offended', async () => {
  const { game, calls } = setup();
  const pet = adopt(game);
  const w = game.spawnWant(pet, 'play');
  await idle();
  const [sent] = copies(game, w.id);
  calls.length = 0;
  game.expireWants(Date.now() + 3 * HOUR);
  await idle();
  assert.deepEqual(calls.map((c) => [c.method, c.params.chat_id, c.params.message_id]), [['deleteMessage', -1, sent.m]], 'deleted, not edited');
  assert.equal(copies(game, w.id)[0].d, 1);
  assert.ok(game.loadPet(-1).offended_until > Date.now(), 'the cat is still offended');
  assert.equal(game.db.prepare('SELECT status FROM wants WHERE id = ?').get(w.id).status, 'failed');
  calls.length = 0;
  game.expireWants(Date.now() + 4 * HOUR);
  game.clearAnsweredWants(Date.now() + 4 * HOUR);
  await idle();
  assert.deepEqual(calls, [], 'deleted once');
});

test('a «мяу» someone came to stays: its button says there were too few', async () => {
  const { game, calls } = setup();
  const pet = adopt(game);
  const w = game.spawnWant(pet, 'cuddle');
  game.respondWant(-1, 2, w.id);
  await idle();
  calls.length = 0;
  game.expireWants(Date.now() + 3 * HOUR);
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['editMessageReplyMarkup']);
  assert.match(calls[0].params.reply_markup.inline_keyboard[0][0].text, /Не набралось/);
});

test('an unanswered text «мяу» goes too; one older than Telegram lets delete is edited instead', async () => {
  const { game, calls } = setup();
  const pet = adopt(game);
  const w = game.spawnWant(pet, 'food');
  await idle();
  game.db.prepare('UPDATE wants SET messages = ? WHERE id = ?').run(JSON.stringify([{ c: -1, m: 7 }]), w.id); // stickers were refused
  calls.length = 0;
  game.expireWants(Date.now() + 3 * HOUR);
  await idle();
  assert.deepEqual(calls.map((c) => [c.method, c.params.message_id]), [['deleteMessage', 7]]);

  const old = game.spawnWant(game.getPet(-1), 'play');
  await idle();
  const t = Date.now() - 48 * HOUR;
  game.db.prepare('UPDATE wants SET created_at = ?, expires_at = ? WHERE id = ?').run(t, t + 40 * 60e3, old.id);
  calls.length = 0;
  game.expireWants();
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['editMessageReplyMarkup']);
  assert.match(calls[0].params.reply_markup.inline_keyboard[0][0].text, /Никто не пришёл/);
});

test('kitten for two: an unanswered «мяу» leaves both private chats', async () => {
  const { game, calls } = setup();
  const { chat, invite } = game.createPair({ id: 11, first_name: 'Маша' });
  game.joinPair(invite, { id: 12, first_name: 'Дима' });
  game.createPet(chat, 11, { random: true });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(chat, 11 + (i % 2));
  const w = game.spawnWant(game.getPet(chat), 'play');
  await idle();
  const sent = copies(game, w.id);
  assert.deepEqual(sent.map((m) => m.c).sort(), [11, 12]);
  calls.length = 0;
  game.expireWants(Date.now() + 3 * HOUR);
  await idle();
  assert.deepEqual(calls.map((c) => [c.method, c.params.chat_id, c.params.message_id]).sort(), sent.map((m) => ['deleteMessage', m.c, m.m]).sort());
});

const buttonsOf = (call) => JSON.parse(call.params.reply_markup).inline_keyboard;

test('an event is one message, as a «мяу»: the cat\'s sticker with one button that says what happened', async () => {
  const { game, calls } = setup();
  adopt(game);
  await idle();
  calls.length = 0;
  const left = game.postsLeft(-1);
  game.gift(game.getChat(-1), game.getPet(-1), Date.now());
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['sendSticker'], 'one message: no words, no big picture');
  assert.equal(calls[0].params.sticker.type, 'image/webp');
  assert.equal(calls[0].params.caption, undefined);
  const kb = buttonsOf(calls[0]);
  assert.equal(kb.length, 1, 'one button');
  assert.match(kb[0][0].text, /^🎁 (Маша|Дима), это тебе: /);
  assert.ok(kb[0][0].url, 'it opens the game');
  assert.deepEqual(game.postsLeft(-1), { ...left, total: left.total - 1, extra: left.extra - 1 }, 'one post of the limit');

  calls.length = 0;
  game.grow(game.getPet(-1), Date.now() + 5 * 86400e3 + 60e3);
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['sendSticker']);
  assert.match(buttonsOf(calls[0])[0][0].text, /^🎉 Пельмень теперь подросток/);
});

test('an event without a sticker (refused, or no pictures) is the usual card with all its words', async () => {
  const api = async (method) => { if (method === 'sendSticker') throw tgError(400, 'Bad Request: not enough rights to send stickers to the chat'); };
  const { game, calls } = setup(api);
  adopt(game);
  await idle();
  calls.length = 0;
  game.grow(game.getPet(-1), Date.now() + 5 * 86400e3 + 60e3);
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['sendSticker', 'sendPhoto']);
  assert.match(calls[1].params.caption, /Уже 5 дн\., теперь .* см/);
  assert.match(buttonsOf(calls[1])[0][0].text, /Посмотреть/, 'the card keeps its own button');

  const bare = setup(null, { sticker: async () => null });
  adopt(bare.game);
  await idle();
  bare.calls.length = 0;
  bare.game.gift(bare.game.getChat(-1), bare.game.getPet(-1), Date.now());
  await idle();
  assert.deepEqual(bare.calls.map((c) => c.method), ['sendPhoto']);
  assert.match(bare.calls[0].params.caption, /подарок/);
});

test('429 on an event: the sticker is tried again; a refused one is not', async () => {
  let fail = [tgError(429, 'Too Many Requests', { retry_after: 1 })];
  const one = setup(async (method) => { if (method === 'sendSticker') { const e = fail.shift(); if (e) throw e; } });
  adopt(one.game);
  await idle();
  one.calls.length = 0;
  one.game.gift(one.game.getChat(-1), one.game.getPet(-1), Date.now());
  await idle();
  assert.deepEqual(one.calls.map((c) => c.method), ['sendSticker', 'sendSticker']);

  const two = setup(async (method) => {
    if (method === 'sendSticker') throw tgError(400, 'Bad Request: not enough rights to send stickers to the chat');
    if (method === 'sendPhoto') { const e = fail.shift(); if (e) throw e; }
  });
  adopt(two.game);
  await idle();
  fail = [tgError(429, 'Too Many Requests', { retry_after: 1 })]; // for the gift's card, not the adoption's
  two.calls.length = 0;
  two.game.gift(two.game.getChat(-1), two.game.getPet(-1), Date.now());
  await idle();
  assert.deepEqual(two.calls.map((c) => c.method), ['sendSticker', 'sendPhoto', 'sendPhoto']);
});

test('growth, a gift, illness and a move: a sticker with a short line, for a кот and a кошка; other news stay cards', () => {
  for (const gender of ['m', 'f']) {
    const sent = [];
    const game = new Game(openDb(':memory:'), { notify: (c, t, o) => sent.push(o), edit: () => {} });
    game.upsertChat(-1, 'A');
    game.touchMember(-1, { id: 1, first_name: 'Маша', last_name: 'Иванова' });
    game.touchMember(-1, { id: 2, first_name: 'Дима' });
    game.createPet(-1, 1, { name: 'Пельмень', look: { fur: '#f39a4c' }, gender });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
    const t0 = Date.now();
    const pet = game.getPet(-1);
    game.grow(pet, t0 + 5 * 86400e3 + 60e3);
    game.grow(pet, t0 + 10 * 86400e3 + 60e3);
    game.announceUnlocks(game.getPet(-1), t0 + 7 * 86400e3 + 60e3); // «взрослеет»: a new habit between growth days
    game.db.prepare('UPDATE chats SET post_n = 0, post_extra = 0').run();
    game.gift(game.getChat(-1), game.getPet(-1), t0);
    game.upsertChat(-2, 'Дача');
    game.touchMember(-2, { id: 1, first_name: 'Маша' });
    game.addAffinity(-1, 1, 50);
    game.movePet(-1, -2, 1);
    const p = game.getPet(-2);
    p.health = 30;
    game.savePet(p);
    game.getPet(-2, Date.now() + 60e3);
    assert.deepEqual(sent.filter((o) => !o.stickerButton).map((o) => o.moment.kind), ['adopted']);
    const lines = sent.filter((o) => o.stickerButton).map((o) => o.stickerButton);
    const [a, b] = gender === 'm' ? ['', 'Кота'] : ['ла', 'Кошку'];
    assert.equal(lines.length, 7);
    assert.equal(lines[0], '🎉 Пельмень теперь подросток — посмотреть');
    assert.match(lines[1], new RegExp(`^📏 Пельмень подрос${a} на [\\d.]+ см( — посмотреть)?$`), 'over 40 letters: the news without «посмотреть»');
    assert.equal(lines[2], '🐾 Пельмень взрослеет — посмотреть');
    assert.match(lines[3], /^🎁 (Маша|Дима), это тебе: \S+ [а-яё -]+$/, 'first name only, the thing without its story');
    assert.equal(lines[4], `🧳 ${b} Пельмень унесли — узнать, кто`);
    assert.equal(lines[5], '📦 Пельмень теперь у вас — познакомиться');
    assert.equal(lines[6], `🤒 Пельмень заболел${gender === 'm' ? '' : 'а'} — вылечить`);
    for (const l of lines) assert.ok([...l].length <= 40 && !/[{}]/.test(l), l);
  }
});

test('a long name keeps the news and drops what to do', () => {
  assert.equal(eventButton('🤒 Пельмень заболел', 'вылечить'), '🤒 Пельмень заболел — вылечить');
  assert.equal(eventButton('🤒 Принцесса Анастасия заболела', 'вылечить'), '🤒 Принцесса Анастасия заболела');
});

test('no sticker rights: the «мяу» is one line of text with the same button', async () => {
  const api = async (method) => { if (method === 'sendSticker') throw tgError(400, 'Bad Request: not enough rights to send stickers to the chat'); };
  const { game, calls } = setup(api);
  const pet = adopt(game);
  await idle();
  calls.length = 0;
  const w = game.spawnWant(pet, 'cuddle');
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['sendSticker', 'sendMessage']);
  assert.match(calls[1].params.text, /Пельмень: /);
  assert.match(calls[1].params.reply_markup.inline_keyboard[0][0].text, /0\/3/);
  calls.length = 0;
  game.respondWant(-1, 2, w.id);
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['editMessageText'], 'a text copy is edited as text');
});

test('an old photo «мяу» is still edited as a photo', async () => {
  const { game, calls } = setup();
  const pet = adopt(game);
  const w = game.spawnWant(pet, 'food');
  await idle();
  game.db.prepare('UPDATE wants SET messages = ? WHERE id = ?').run(JSON.stringify([{ c: -1, m: 7, p: 1 }]), w.id);
  calls.length = 0;
  game.respondWant(-1, 2, w.id);
  await idle();
  assert.equal(calls[0].method, 'editMessageMedia');
  assert.match(JSON.parse(calls[0].params.media).caption, /Дима/);
});

test('an old text message is still edited as text', async () => {
  const { game, calls } = setup();
  const pet = adopt(game);
  const w = game.spawnWant(pet, 'food');
  await idle();
  game.db.prepare('UPDATE wants SET messages = ? WHERE id = ?').run(JSON.stringify([{ c: -1, m: 7 }]), w.id);
  calls.length = 0;
  game.respondWant(-1, 2, w.id);
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['editMessageText']);
});

test('no picture, long caption or refused photo: the message goes out as text', async () => {
  const api = async (method) => { if (method === 'sendPhoto') throw tgError(400, 'sendPhoto: Bad Request: not enough rights to send photos to the chat'); };
  const calls = [];
  const call = async (method, params) => { calls.push(method); await api(method); return { message_id: 1, params }; };
  const png = Buffer.from('png');
  assert.equal((await sendCard(call, png, { chat_id: -1, text: 'мяу' })).photo, false);
  assert.deepEqual(calls.splice(0), ['sendPhoto', 'sendMessage']);
  await sendCard(call, null, { chat_id: -1, text: 'мяу' });
  await sendCard(call, png, { chat_id: -1, text: 'я'.repeat(1025) });
  assert.deepEqual(calls.splice(0), ['sendMessage', 'sendMessage']);
  // a network error: the photo may have arrived, so no second message
  await assert.rejects(sendCard(async () => { throw new Error('timeout'); }, png, { chat_id: -1, text: 'мяу' }), /timeout/);
});

test('a photo message without a new picture gets a new caption, cut to the limit', async () => {
  const calls = [];
  await editCard(async (m, p) => calls.push([m, p]), null, { chat_id: -1, message_id: 1, text: 'я'.repeat(2000), photo: true });
  assert.equal(calls[0][0], 'editMessageCaption');
  assert.equal(calls[0][1].caption.length, 1024);
  calls.length = 0;
  await editCard(async (m) => { calls.push(m); if (m === 'editMessageMedia') throw tgError(400, 'Bad Request: not enough rights'); }, Buffer.from('p'), { chat_id: -1, message_id: 1, text: 'x', photo: true });
  assert.deepEqual(calls, ['editMessageMedia', 'editMessageCaption']);
});

test('a failed render does not lose the message', async () => {
  const { game, calls } = setup(null, { render: async () => { throw new Error('boom'); } });
  adopt(game);
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['sendMessage']);
});

test('429 is retried, a migrated chat is followed, a kicked bot is switched off', async () => {
  let fail = [tgError(429, 'Too Many Requests', { retry_after: 1 }), tgError(400, 'upgraded', { migrate_to_chat_id: -100 })];
  let renders = 0;
  const { game, calls } = setup(async () => { const e = fail.shift(); if (e) throw e; }, { render: async () => { renders++; return Buffer.from('png'); } });
  adopt(game);
  await idle();
  assert.deepEqual(calls.map((c) => [c.method, c.params.chat_id]), [['sendPhoto', '-1'], ['sendPhoto', '-1'], ['sendPhoto', '-100']]);
  assert.equal(renders, 1);
  assert.ok(game.getChat(-100));

  calls.length = 0;
  fail = [tgError(403, 'Forbidden: bot was kicked'), tgError(403, 'Forbidden: bot was kicked')];
  game.notify(-100, 'ещё', { kind: 'always' });
  await idle();
  assert.deepEqual(calls.map((c) => c.method), ['sendPhoto', 'sendMessage']);
  assert.equal(game.getChat(-100).bot_active, 0);
});

test('game messages carry the cat and the moment, even when she is already gone', () => {
  const sent = [];
  const game = new Game(openDb(':memory:'), { notify: (c, t, o) => sent.push(o), edit: () => {} });
  adopt(game);
  const t0 = Date.now();
  for (let h = 1; h < 6 * 24 && game.loadPet(-1); h++) game.getPet(-1, t0 + h * HOUR);
  assert.deepEqual(sent.map((o) => o.moment.kind), ['adopted', 'sick', 'gone']);
  for (const o of sent) assert.equal(o.pet.look.fur, '#f39a4c');
  assert.equal(petView(null), null);
});

test('PNG is 1280×720, cached, and the cache is bounded', { skip: !hasResvg && '@resvg/resvg-js is not installed' }, async () => {
  const svg = sceneSVG(cat(), { kind: 'gift', hour: 12 });
  const png = await renderPNG(svg);
  assert.equal(png.readUInt32BE(16), 1280);
  assert.equal(png.readUInt32BE(20), 720);
  assert.equal(await renderPNG(svg), png);
  for (let i = 0; i < CACHE_MAX; i++) await renderPNG(`${svg}${' '.repeat(i + 1)}`);
  assert.notEqual(await renderPNG(svg), png);
  assert.equal(await renderPNG('<svg'), null);
});

test('the opened box stays two hours with «🧶 Поиграть», then goes away; a box nobody opened stays', async () => {
  const { game, calls } = setup();
  // an edit with a new picture goes as a form: the id is a string there and the caption sits in «media»
  const id = (c) => String(c.params.message_id);
  const caption = (c) => c.params.caption ?? JSON.parse(c.params.media || '{}').caption;
  const keyboard = (c) => (typeof c.params.reply_markup === 'string' ? JSON.parse(c.params.reply_markup) : c.params.reply_markup);
  const gone = (n) => calls.some((c) => c.method === 'deleteMessage' && id(c) === String(n));
  game.upsertChat(-6, 'Группа');
  game.rememberBoxCard(-6, 21, true);
  game.rememberBoxMessages(-6, [22, 23]); // someone's /start and the box shown again
  game.expireBoxCards(Date.now() + 100 * 3600e3);
  await idle();
  assert.equal(calls.length, 0, 'the invitation stays until someone opens the box');
  const t = Date.now();
  game.createPet(-6, 1, { name: 'Мурка', random: true });
  await idle();
  assert.ok(gone(22) && gone(23), 'the extra boxes go at once');
  assert.ok(!gone(21));
  const edit = calls.find((c) => id(c) === '21');
  assert.ok(edit && /^editMessage/.test(edit.method), 'the welcome card is edited, not deleted');
  assert.match(caption(edit), /Коробку открыли, а там котёнок «Мурка»/);
  assert.equal(keyboard(edit).inline_keyboard[0][0].text, '🧶 Поиграть с котёнком «Мурка»');
  calls.length = 0;
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-6, i);
  game.expireBoxCards(t + 3600e3);
  await idle();
  assert.ok(!gone(21), 'still there after an hour, also when the kitten stays');
  assert.ok(!calls.some((c) => id(c) === '21' && /^editMessage/.test(c.method)), 'edited once');
  game.expireBoxCards(t + 2 * 3600e3 + 1000);
  await idle();
  assert.ok(gone(21), 'gone after two hours');
  calls.length = 0;
  game.expireBoxCards(t + 5 * 3600e3);
  await idle();
  assert.equal(calls.length, 0, 'removed once');
});

test('opening the box clears the welcome boxes and the /start under them', async () => {
  const { game, calls } = setup();
  game.upsertChat(-5, 'Группа');
  game.rememberBoxMessages(-5, [11]); // the welcome card
  game.rememberBoxMessages(-5, [12, 13]); // someone's /start and the box shown again
  await idle();
  assert.equal(calls.length, 0);
  game.createPet(-5, 1, { random: true });
  await idle();
  assert.deepEqual(calls.map((c) => [c.method, c.params.message_id]), [['deleteMessage', 11], ['deleteMessage', 12], ['deleteMessage', 13]]);
  calls.length = 0;
  game.rememberBoxMessages(-5, [14]); // /cat while the kitten waits for warmers
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-5, i);
  await idle();
  assert.ok(calls.some((c) => c.method === 'deleteMessage' && c.params.message_id === 14), 'cleared when the kitten stays too');
});
