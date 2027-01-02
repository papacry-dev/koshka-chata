import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, DAY, HOUR } from '../src/config.js';
import * as voice from '../src/voice.js';
import { HABITS, WANTS, TRAITS, LIMITS, habitName, g } from '../public/shared.js';
import { upgradesSheet } from '../public/clicker.js';
import { objectLiteral } from '../scripts/check.js';

// A pair «на двоих» has no group chat: the home is for two, every «мяу» comes to each of them privately. So the game does
// not say «чат» to them, it says «в личку», «вам», «половинка», «дом» (the designer's idea 14, 30.12). A group keeps its words.
const CHAT = /(^|[^а-яё])чат/i; // «чат», «чата», «чатом»; not «клетчатка» or «впечатлений»

function world() {
  const sent = [];
  let mid = 100;
  const game = new Game(openDb(':memory:'), {
    notify: (chat, text, opts = {}) => { sent.push({ chat, text, opts }); opts.onSent?.(++mid, chat); },
    edit: () => {}, react: () => {},
  });
  return { game, sent };
}

/** The same two people (11 and 12) in two homes: the pair «Аня 💞 Дима» and the group -1, a kitten in the box in each. */
function homes(gender) {
  const { game, sent } = world();
  const { chat: pair, invite } = game.createPair({ id: 11, first_name: 'Аня' });
  game.joinPair(invite, { id: 12, first_name: 'Дима' });
  game.upsertChat(-1, 'Офис');
  for (const [id, first_name] of [[11, 'Аня'], [12, 'Дима']]) game.touchMember(-1, { id, first_name });
  for (const chat of [pair, -1]) game.createPet(chat, 11, { name: 'Пуговка', gender });
  sent.length = 0;
  return { game, sent, pair };
}
const adopt = (game, chat) => { for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(chat, 11 + i); };
/** What the bot sent: to the pair (a copy to each of the two, privately) and to the group. */
const toPair = (sent, pair) => sent.filter((m) => m.opts.linkChat === pair).map((m) => m.text);
const toGroup = (sent) => sent.filter((m) => m.chat === -1).map((m) => m.text);
const errorOf = (fn) => { try { fn(); } catch (e) { return e.message; } return assert.fail('no error'); };

test('habits: a pair reads «в личку», «вас», «вам»; a group keeps «чат»', () => {
  const pair = Object.fromEntries(HABITS.map((h) => [h.id, habitName(h, true)]));
  assert.equal(pair.meow, 'Мяукает в личку, когда что-то нужно');
  assert.equal(pair.alarm, 'Будит вас по утрам: «Мяу! Завтрак!»');
  assert.equal(pair.keyboard, 'Ходит по клавиатуре и «пишет» вам');
  assert.equal(pair.fortune, 'Мудрость: предсказание вам на неделю');
  for (const h of HABITS) assert.doesNotMatch(habitName(h, true), CHAT, h.id);
  const group = Object.fromEntries(HABITS.map((h) => [h.id, habitName(h, false)]));
  assert.equal(group.meow, 'Мяукает в чат, когда что-то нужно');
  assert.equal(group.alarm, 'Будит чат по утрам: «Мяу! Завтрак!»');
  assert.equal(group.keyboard, 'Ходит по клавиатуре и «пишет» в чат');
  assert.equal(group.fortune, 'Мудрость: предсказание для чата на неделю');
  for (const h of HABITS) assert.equal(habitName(h), h.name, `${h.id}: a group's by default`);
});

test('the growth news in private lists new habits in the pair\'s words, on a tom and on a she-cat', () => {
  for (const gender of ['m', 'f']) {
    const { game, sent, pair } = homes(gender);
    for (const chat of [pair, -1]) {
      adopt(game, chat);
      const pet = game.getPet(chat);
      for (let day = 5; day <= 45; day += 5) game.grow(pet, pet.hatched_at + day * DAY + HOUR);
    }
    const p = toPair(sent, pair).join('\n'), gr = toGroup(sent).join('\n');
    for (const t of ['⏰ Будит вас по утрам', '⌨️ Ходит по клавиатуре и «пишет» вам', '🔮 Мудрость: предсказание вам на неделю']) assert.ok(p.includes(t), `${gender}: ${t}`);
    for (const t of ['⏰ Будит чат по утрам', '⌨️ Ходит по клавиатуре и «пишет» в чат', '🔮 Мудрость: предсказание для чата на неделю']) assert.ok(gr.includes(t), `${gender}: ${t}`);
    assert.doesNotMatch(p, CHAT);
    assert.doesNotMatch(p, /[{}|]/);
  }
});

test('adopted: «Теперь она — ваша кошка» to the two of a pair, «кошка этого чата» to a group', () => {
  for (const [gender, mine, chats] of [['m', 'Теперь он — ваш кот 🐈', 'Теперь он — кот этого чата 🐈'], ['f', 'Теперь она — ваша кошка 🐈', 'Теперь она — кошка этого чата 🐈']]) {
    const { game, sent, pair } = homes(gender);
    adopt(game, pair); adopt(game, -1);
    const p = toPair(sent, pair);
    assert.equal(p.length, 2, 'a copy to each of the two');
    for (const t of p) { assert.ok(t.includes(mine), t); assert.doesNotMatch(t, CHAT); }
    assert.ok(toGroup(sent)[0].includes(chats), toGroup(sent)[0]);
  }
});

test('the box reminder: «ждёт, что вы его приютите» to a pair, «что чат его приютит» to a group', () => {
  const { game, pair } = homes('f');
  const remind = (chat) => game.dailyReport(game.getChat(chat), game.getPet(chat), Date.now());
  const n = config.hatchWarmers;
  assert.equal(remind(pair), `🥺 Бездомный котёнок Пуговка всё ещё ждёт, что вы его приютите! Нужно, чтобы его приласкали ${n} разных человека.`);
  assert.equal(remind(-1), `🥺 Бездомный котёнок Пуговка всё ещё ждёт, что чат его приютит! Нужно, чтобы его приласкали ${n} разных человека.`);
});

test('warming the kitten twice: «позови половинку» in a pair', { skip: config.hatchWarmers < 2 && 'one caress adopts' }, () => {
  const { game, pair } = homes('m');
  game.warmEgg(pair, 11); game.warmEgg(-1, 11);
  assert.equal(errorOf(() => game.warmEgg(pair, 11)), 'Ты уже приласкал(а) котёнка — позови половинку!');
  assert.equal(errorOf(() => game.warmEgg(-1, 11)), 'Ты уже приласкал(а) котёнка — позови друзей из чата!');
});

test('answering the same «мяу» twice: «позови половинку» in a pair', () => {
  const { game, pair } = homes('f');
  for (const chat of [pair, -1]) {
    adopt(game, chat);
    const w = game.spawnWant(game.getPet(chat), 'cuddle');
    game.respondWant(chat, 11, w.id);
  }
  assert.equal(errorOf(() => game.respondWant(pair, 11)), 'Ты уже откликнулся(ась) — позови половинку!');
  assert.equal(errorOf(() => game.respondWant(-1, 11)), 'Ты уже откликнулся(ась) — нужен кто-то ещё из чата!');
});

test('other things a pair may read: the care limit, a delicacy, a second box, the upgrade race, a payment', () => {
  const { game, sent, pair } = homes('f');
  for (const chat of [pair, -1]) {
    adopt(game, chat);
    for (let i = 0; i < LIMITS.pet; i++) game.act(chat, 11, 'pet');
  }
  assert.equal(errorOf(() => game.act(pair, 11, 'pet')), 'Твой лимит на сегодня исчерпан — дай позаботиться половинке 😉');
  assert.equal(errorOf(() => game.act(-1, 11, 'pet')), 'Твой лимит на сегодня исчерпан — дай позаботиться другим из чата 😉');

  sent.length = 0;
  for (const chat of [pair, -1]) {
    const pet = game.getPet(chat);
    Object.assign(pet, { hunger: 50, sleep_until: 0, inv: { shrimp: 1 } });
    game.savePet(pet);
    game.act(chat, 12, 'feed', { food: 'shrimp' });
  }
  assert.deepEqual(toPair(sent, pair), Array(2).fill('🍤 Дима → Пуговка: Королевские креветки! Мурчит на весь дом 😻'));
  assert.deepEqual(toGroup(sent), ['🍤 Дима → Пуговка: Королевские креветки! Мурчит на весь чат 😻']);

  assert.equal(errorOf(() => game.createPet(pair, 12, { random: true })), 'У вас уже есть питомец');
  assert.equal(errorOf(() => game.createPet(-1, 12, { random: true })), 'У этого чата уже есть питомец');

  assert.equal(errorOf(() => game.clickUpgrade(pair, 11, 'paw', 5)), 'Половинка уже улучшила, цена новая');
  assert.equal(errorOf(() => game.clickUpgrade(-1, 11, 'paw', 5)), 'Кто-то из чата уже улучшил, цена новая');

  game.db.exec('DELETE FROM pets');
  const order = game.db.prepare('INSERT INTO purchases (id, chat_id, user_id, item, stars, created_at) VALUES (?, ?, 11, ?, 6, ?)');
  order.run('p', pair, 'shrimp', Date.now()); order.run('g', -1, 'shrimp', Date.now());
  assert.equal(game.checkPurchase('p', 11, 6), 'У вас сейчас нет кошки');
  assert.equal(game.checkPurchase('g', 11, 6), 'У чата сейчас нет кошки');
});

test('gone to the neighbour: the pair keeps {him|her} «в вашей памяти», a group «в памяти чата»', () => {
  for (const [gender, mine, chats] of [['m', 'Он останется в вашей памяти.', 'Он останется в памяти чата.'], ['f', 'Она останется в вашей памяти.', 'Она останется в памяти чата.']]) {
    const { game, sent, pair } = homes(gender);
    for (const chat of [pair, -1]) {
      adopt(game, chat);
      const t0 = Date.now();
      for (let h = 1; h < 8 * 24 && game.loadPet(chat); h++) game.getPet(chat, t0 + h * HOUR);
    }
    const gone = (texts) => texts.filter((t) => t.startsWith('💔'));
    assert.equal(gone(toPair(sent, pair)).length, 2);
    for (const t of gone(toPair(sent, pair))) { assert.ok(t.includes(mine), t); assert.doesNotMatch(t, CHAT); }
    assert.ok(gone(toGroup(sent))[0].includes(chats));
  }
});

test('the weekly fortune: a pair never hears of a chat, a group keeps its lines', () => {
  const { game, pair } = homes('f');
  const all = (pairs) => new Set(Array.from({ length: 100 }, (_, k) => { game.rnd = () => (k + 0.5) / 100; return game.fortune(pairs); }));
  const mine = all(true), chats = all(false);
  assert.equal(mine.size, chats.size);
  for (const f of mine) assert.doesNotMatch(f, CHAT);
  assert.ok(mine.has('Хороший день, чтобы обыграть соседнюю пару в турнире.'));
  assert.ok(chats.has('Хороший день, чтобы обыграть соседний чат в турнире.'));
  assert.ok(chats.has('Кто-то напишет в чат то, что всех рассмешит.'));

  adopt(game, pair);
  const pet = game.getPet(pair);
  pet.hatched_at -= 46 * DAY; game.savePet(pet);
  for (let k = 0; k < 100; k++) {
    game.rnd = () => (k + 0.5) / 100;
    const report = game.dailyReport(game.getChat(pair), game.getPet(pair), Date.now());
    assert.match(report, /🔮 Предсказание недели: /);
    assert.doesNotMatch(report, CHAT);
  }
});

test('a pair\'s «мяу» never speaks of the chat; a group\'s still may', () => {
  const cat = { gender: 'f', traits: Object.keys(TRAITS) };
  for (const kind of Object.keys(WANTS)) {
    for (const stage of [1, 2, 4]) {
      const lines = voice.wantGroups(kind, { ...cat, stage }, { pair: true }).flat();
      assert.ok(lines.length >= 3, `${kind} ${stage}`);
      for (const l of lines) assert.doesNotMatch(l, CHAT, `${kind} ${stage}`);
    }
  }
  assert.ok(voice.wantGroups('cuddle', { ...cat, stage: 2, traits: ['cuddly'] }).flat().includes('Обнимите меня всем чатом.'));
  assert.ok(voice.wantGroups('food', { ...cat, stage: 2 }).flat().includes('Мрр. Угостите хвостик из вашего чата.'));
});

test('the upgrades sheet: a pair\'s purrs are «общие на двоих»', () => {
  const { game, pair } = homes('m');
  adopt(game, pair); adopt(game, -1);
  const seen = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  const mine = upgradesSheet(game.state(pair, 11).clicker, true);
  assert.match(mine, /^<h3>⬆️ Улучшения<\/h3>/);
  assert.match(seen(mine), /💗 \d+ мурр — общие на двоих/);
  assert.doesNotMatch(seen(mine), CHAT);
  const chats = upgradesSheet(game.state(-1, 11).clicker);
  assert.match(chats, /^<h3>⬆️ Улучшения чата<\/h3>/);
  assert.match(seen(chats), /💗 \d+ мурр — общие на весь чат/);
});

test('the screens: a pair reads «Лента дома», «на двоих», «половинка»; a group keeps its words', () => {
  const src = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const { group, pair } = objectLiteral(src, 'HOME_WORDS');
  assert.deepEqual(Object.keys(pair), Object.keys(group));
  for (const sex of ['m', 'f']) {
    for (const [k, t] of Object.entries(pair)) { assert.doesNotMatch(g(sex, t), CHAT, k); assert.doesNotMatch(g(sex, t), /[{}|]/, k); }
  }
  assert.deepEqual([group.feed, pair.feed], ['📜 Лента чата', '📜 Лента дома']);
  // under the «мяу» after my own answer: the half has it in private already, nobody to call (the designer's idea 18, 31.12)
  assert.deepEqual([group.call, pair.call], ['Позови чат!', 'ждём половинку']);
  // whose coins: the shop's card «🎮 Монетки за игры» says it now (test/shop-earn.test.js, designer 31.12 idea 21)
  assert.deepEqual(['m', 'f'].map((s) => g(s, pair.stars)), ['⭐ Звёзды — подарок коту от тебя, половинка увидит 💛', '⭐ Звёзды — подарок кошке от тебя, половинка увидит 💛']);
  assert.deepEqual(['m', 'f'].map((s) => g(s, group.stars)), ['⭐ Звёзды — подарок коту от тебя, чат увидит 💛', '⭐ Звёзды — подарок кошке от тебя, чат увидит 💛']);
  assert.deepEqual(['m', 'f'].map((s) => g(s, pair.adopted)), ['🏠 Приютили! Теперь это ваш кот', '🏠 Приютили! Теперь это ваша кошка']);
  assert.deepEqual(['m', 'f'].map((s) => g(s, group.adopted)), ['🏠 Приютили! Теперь это кот чата', '🏠 Приютили! Теперь это кошка чата']);
  // the screens take these words from the table: the group's words are not written anywhere else
  for (const t of Object.values(group)) assert.equal(src.split(t).length, 2, `«${t}» outside HOME_WORDS`);
  // the habits card names a habit for this home
  assert.match(/function habitsCard[\s\S]*?\n\}/.exec(src)[0], /habitName\(h, inPair\(\)\)[\s\S]*habitName\(h, inPair\(\)\)/);
});
