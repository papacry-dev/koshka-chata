// The cat's card (the owner, 31.12): «где написано „Рыжик“ можно было нажимать, а внутри статистика по Рыжику и кнопка
// „переименовать“». The name plate over the room opens it. An adopted cat gets a new name from the group's admins or the heart
// of the home, in a pair from both, once a day for the whole home; the feed tells who renamed, the chat hears nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { Game, GameError } from '../src/game.js';
import { config, HOUR, DAY, dayKey, weekKey } from '../src/config.js';
import { RENAME_GAP } from '../src/cat-card.js';
import { cardHTML, renameHTML, dayText } from '../public/cat-card.js';
import { TRAITS, TRAIT_EFFECTS, TRAIT_PERKS } from '../public/shared.js';

const CHAT = -100500;

function setup(t) {
  const was = config.hatchWarmers;
  config.hatchWarmers = 2; // as on the live server: two different people caress the kitten
  t.after(() => { config.hatchWarmers = was; });
  const sent = [];
  const game = new Game(openDb(':memory:'), { notify: (chat, text, opts = {}) => sent.push({ chat, text, opts }) });
  const group = (chatId, people = [[1, 'Аня'], [2, 'Боря'], [3, 'Вика']], title = 'Тестовая группа') => {
    game.upsertChat(chatId, title);
    for (const [id, first_name] of people) game.touchMember(chatId, { id, first_name });
  };
  const adopt = (chatId, { name = 'Рыжик', gender = 'm', by = [1, 2] } = {}) => {
    game.createPet(chatId, by[0], { name, gender, look: { fur: '#f39a4c' } });
    for (const id of by) game.warmEgg(chatId, id);
    const pet = game.getPet(chatId);
    assert.equal(pet.status, 'alive');
    return pet;
  };
  const act = (pet, user, kind, n = 1, detail = null) => {
    for (let i = 0; i < n; i++) {
      game.db.prepare(`INSERT INTO actions (pet_id, chat_id, user_id, kind, detail, day, month, created_at) VALUES (?, ?, ?, ?, ?, 'd', 'm', ?)`)
        .run(pet.id, pet.chat_id, user, kind, detail, Date.now());
    }
  };
  return { game, sent, group, adopt, act };
}

test('in a group the admins and the heart of the home may rename; the others see who can', (t) => {
  const { game, group, adopt, act } = setup(t);
  group(CHAT);
  const pet = adopt(CHAT);
  act(pet, 1, 'feed', 5); // Аня cares most: the heart of the home, the centre of the gallery
  game.rememberGroupAdmin(CHAT, 3, true); // Вика is an admin of the group in Telegram
  assert.equal(game.canNameHouse(CHAT, 1), true);
  assert.deepEqual([1, 2, 3].map((u) => game.renameRule(CHAT, u).can), [true, false, true]);
  const no = game.renameRule(CHAT, 2);
  assert.match(no.note, /админы группы и сердце дома/);
  assert.equal(no.at, undefined, 'who may, not when');
  assert.throws(() => game.renamePet(CHAT, 2, 'Огонёк'), (e) => e instanceof GameError && /админы группы/.test(e.message));
  assert.equal(game.getPet(CHAT).name, 'Рыжик');
  // the server asks Telegram again before renaming: Боря has just been made an admin
  assert.deepEqual(game.renamePet(CHAT, 2, 'Огонёк', { admin: true }), { ok: true, from: 'Рыжик', to: 'Огонёк' });
  assert.equal(game.getPet(CHAT).name, 'Огонёк');
});

test('one new name a day for the whole home, and it says when the next one can be', (t) => {
  const { game, group, adopt } = setup(t);
  group(CHAT);
  adopt(CHAT);
  game.rememberGroupAdmin(CHAT, 2, true);
  game.rememberGroupAdmin(CHAT, 3, true);
  const t0 = Date.now();
  game.renamePet(CHAT, 2, 'Огонёк', {}, t0);
  const soon = game.renameRule(CHAT, 3, {}, t0 + HOUR);
  assert.equal(soon.can, false);
  assert.equal(soon.at, t0 + RENAME_GAP);
  assert.match(soon.note, /раз в сутки.*через 23 ч/);
  assert.throws(() => game.renamePet(CHAT, 3, 'Уголёк', { admin: true }, t0 + HOUR), /через 23 ч/, 'another admin waits too: the day is the home\'s');
  assert.equal(RENAME_GAP, 24 * HOUR);
  assert.equal(game.renamePet(CHAT, 3, 'Уголёк', { admin: true }, t0 + RENAME_GAP).to, 'Уголёк');
  assert.equal(game.getPet(CHAT).name, 'Уголёк');
});

test('the name follows the box\'s rules: no <> or control characters, trimmed, 1–20 characters, not the same one', (t) => {
  const { game, group, adopt } = setup(t);
  group(CHAT);
  adopt(CHAT);
  game.rememberGroupAdmin(CHAT, 1, true);
  assert.throws(() => game.renamePet(CHAT, 1, '   '), /не может быть пустым/);
  assert.throws(() => game.renamePet(CHAT, 1, '<>\u0007'), /не может быть пустым/);
  assert.throws(() => game.renamePet(CHAT, 1, ' Рыжик '), /Это и так его имя/, 'a кот');
  assert.equal(game.renameRule(CHAT, 1).can, true, 'a refused name does not use up the day');
  assert.equal(game.renamePet(CHAT, 1, '  <b>Сэр\u0000 Мурлыка</b> Пушистый Третий ').to, 'bСэр Мурлыка/b Пушис');

  group(-2);
  adopt(-2, { name: 'Мурка', gender: 'f' });
  game.rememberGroupAdmin(-2, 1, true);
  assert.throws(() => game.renamePet(-2, 1, 'Мурка'), /Это и так её имя/, 'a кошка');
});

test('in a pair «на двоих» both may rename, once a day for the two of them', (t) => {
  const { game, adopt } = setup(t);
  const { chat, invite } = game.createPair({ id: 11, first_name: 'Ира' });
  game.joinPair(invite, { id: 12, first_name: 'Олег' });
  adopt(chat, { name: 'Персик', gender: 'f', by: [11, 12] });
  assert.equal(game.renameRule(chat, 11).can, true);
  assert.equal(game.renameRule(chat, 12).can, true);
  const t0 = Date.now();
  assert.equal(game.renamePet(chat, 12, 'Пончик', {}, t0).to, 'Пончик');
  assert.throws(() => game.renamePet(chat, 11, 'Булочка', {}, t0 + 2 * HOUR), /через 22 ч/);
  assert.equal(game.renamePet(chat, 11, 'Булочка', {}, t0 + DAY).to, 'Булочка');
});

test('the kitten in the box keeps its own renaming: anyone, any time; the card\'s rename is only for an adopted cat', (t) => {
  const { game, group } = setup(t);
  group(CHAT);
  game.createPet(CHAT, 1, { name: 'Пушок', gender: 'm', look: { fur: '#f39a4c' } });
  game.warmEgg(CHAT, 1);
  assert.equal(game.getPet(CHAT).status, 'egg');
  game.restyle(CHAT, 3, { name: '  <i>Тиша</i> ' });
  assert.equal(game.getPet(CHAT).name, 'iТиша/i', 'the same cleaning as before');
  game.restyle(CHAT, 2, { name: 'Кузя' });
  assert.equal(game.getPet(CHAT).name, 'Кузя', 'a second time at once: no daily limit in the box');
  assert.throws(() => game.restyle(CHAT, 2, { name: ' ' }), /не может быть пустым/);
  assert.equal(game.renameRule(CHAT, 1).can, false);
  assert.throws(() => game.renamePet(CHAT, 1, 'Барсик', { admin: true }), /в коробке/);
  assert.equal(game.state(CHAT, 1).feed.filter((f) => f.kind === 'rename').length, 0);
  game.warmEgg(CHAT, 2);
  assert.throws(() => game.restyle(CHAT, 1, { name: 'Барсик' }), /уже приютили/, 'after adoption the box\'s renaming is closed');
});

test('the feed tells who renamed and what the name was; nothing is posted to the chat', (t) => {
  const { game, sent, group, adopt } = setup(t);
  group(CHAT);
  adopt(CHAT);
  game.rememberGroupAdmin(CHAT, 1, true);
  const posts = sent.length, left = game.postsLeft(CHAT);
  game.renamePet(CHAT, 1, 'Огонёк');
  assert.equal(sent.length, posts, 'no message to the group');
  assert.deepEqual(game.postsLeft(CHAT), left, 'nothing taken from the day\'s posts');
  const line = game.state(CHAT, 2).feed[0];
  assert.equal(line.kind, 'rename');
  assert.equal(line.name, 'Аня');
  assert.deepEqual(JSON.parse(line.detail), { from: 'Рыжик', to: 'Огонёк' });
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /rename: \(d\) =>/, 'FEED_TEXT words it');
  assert.match(app, /f\.kind === 'rename' \? '✏️ ' : ''/, '«✏️ Аня переименовал(а): Рыжик → Огонёк»');
});

test('the card: the cat\'s life in numbers from its own records', (t) => {
  const { game, group, adopt, act } = setup(t);
  group(CHAT);
  const pet = adopt(CHAT);
  act(pet, 1, 'feed', 3); act(pet, 2, 'pet', 5); act(pet, 3, 'play', 2); act(pet, 1, 'litter');
  act(pet, 1, 'game', 1, 'catch:540'); act(pet, 2, 'game', 1, 'catch:700'); act(pet, 3, 'game', 1, 'laser:300');
  const want = (status) => game.db.prepare(`INSERT INTO wants (chat_id, pet_id, kind, text, status, created_at, expires_at) VALUES (?, ?, 'food', 'Мяу', ?, ?, ?)`)
    .run(CHAT, pet.id, status, Date.now(), Date.now() + HOUR);
  want('done'); want('done'); want('failed'); want('open');
  game.db.prepare('UPDATE pets SET mischiefs = 4 WHERE id = ?').run(pet.id);
  const card = game.petCard(CHAT, 1);
  assert.deepEqual([card.did.feed, card.did.pet, card.did.play, card.did.litter, card.did.warm], [3, 5, 2, 1, 2]);
  assert.deepEqual(card.games, [{ game: 'catch', n: 2, best: 700 }, { game: 'laser', n: 1, best: 300 }]);
  assert.deepEqual(card.meows, { asked: 3, heard: 2 }, 'the open «мяу» is not counted yet');
  assert.equal(card.mischiefs, 4);
  assert.deepEqual(card.adopted, { day: dayKey(pet.hatched_at), by: ['Аня', 'Боря'] });
  assert.equal(card.came, null);
  assert.equal(card.moves, 0);
  assert.equal(card.today, dayKey());
  assert.deepEqual(card.tour, { rank: null, of: 0, league: 'groups' }, 'nobody played this week');
  game.db.prepare('INSERT INTO game_scores (week, chat_id, user_id, game, best, plays) VALUES (?, ?, ?, ?, ?, 1)').run(weekKey(), -7, 9, 'catch', 900);
  game.db.prepare('INSERT INTO game_scores (week, chat_id, user_id, game, best, plays) VALUES (?, ?, ?, ?, ?, 1)').run(weekKey(), CHAT, 1, 'catch', 700);
  game.upsertChat(-7, 'Другая');
  assert.deepEqual(game.petCard(CHAT, 1).tour, { rank: 2, of: 2, league: 'groups' });
  assert.equal(card.fair.entered, false);
  game.fairRegister(CHAT);
  assert.equal(game.petCard(CHAT, 1).fair.entered, true);
  assert.ok(card.grace > 0 && card.grace <= 100, 'the show\'s «Грация» from strength, agility and health');
  assert.equal(card.rename.can, false, 'Аня is neither an admin nor the heart yet: Боря caressed as much and pets more');
  assert.equal(game.petCard(CHAT, 2).rename.can, true);
  assert.throws(() => game.petCard(-404, 1), GameError);
});

test('a cat carried in from another group does not tell its new home who took it in there', (t) => {
  const { game, group, adopt } = setup(t);
  group(CHAT);
  group(-2, [[1, 'Аня'], [5, 'Гоша']], 'Вторая группа');
  adopt(CHAT);
  game.addAffinity(CHAT, 1, 20);
  game.movePet(CHAT, -2, 1);
  const card = game.petCard(-2, 5);
  assert.equal(card.adopted.by, null);
  assert.equal(card.came, dayKey());
  assert.equal(card.moves, 1);
  assert.doesNotMatch(JSON.stringify(card), /Тестовая группа|Боря/, 'neither the old home\'s title nor its people');
});

// ---------- the card on the screen (public/cat-card.js: HTML only) ----------
const state = (over = {}) => ({
  me: { id: 1 },
  chat: { kind: 'group', house: null },
  pet: {
    name: 'Рыжик', gender: 'm', stage: 2, breed: 'mix:abyssin', branch: 'sweet', traits: ['cuddly', 'naughty'],
    hunger: 72, mood: 55, clean: 90, energy: 40, health: 100, strength: 12.4, agility: 8.1,
    age: { days: 12, care: 74, size: 18.8 }, medals: [{ type: 'cup', label: '🏆 Кубок недели', period: '2026-12-21' }],
    items: ['bed', 'hats_22_03'], equipped: { head: 'hats_22_03' },
  },
  favorites: [{ user_id: 1, name: 'Аня', affinity: 42 }, { user_id: 2, name: 'Боря & Ко', affinity: 17 }, { user_id: 3, name: 'Вика', affinity: 3 }],
  clicker: { level: 4, total: 73400, power: 5, pairX: 1 },
  ...over,
});
const card = (over = {}) => ({
  today: '2026-12-31', adopted: { day: '2026-12-19', by: ['Аня', 'Боря'] }, came: null, moves: 0, house: 'Тёплая лежанка',
  did: { feed: 124, play: 56, pet: 210, litter: 40, heal: 3, stars: 2, game: 48 }, meows: { asked: 36, heard: 31 },
  games: [{ game: 'catch', n: 30, best: 1240 }, { game: 'laser', n: 18, best: 600 }], mischiefs: 5, sweet: 7,
  tour: { rank: 3, of: 12, league: 'groups' }, fair: { entered: false, month: '2026-12', shows: [] }, grace: 38.3,
  rename: { can: true, note: 'Новое имя — раз в сутки' },
  ...over,
});

test('the card on the screen reads right for a кот and for a кошка', () => {
  const tom = cardHTML(state(), card());
  assert.doesNotMatch(tom, /[{}]/, 'every gender form is resolved');
  assert.match(tom, /<h3 class="cc-name">Рыжик<\/h3>/);
  assert.match(tom, /Кот · подросток · 12 дней/);
  assert.match(tom, /Метис абиссинца/);
  assert.match(tom, /Ласковый/);
  assert.match(tom, /Хулиган</);
  assert.match(tom, /Приютили 19 декабря: Аня и Боря/);
  assert.match(tom, /Дом «Тёплая лежанка»/);
  assert.match(tom, /<b>Трётся о ноги<\/b>/);
  assert.match(tom, /\+5 за тап<\/span> · <span class="nb">всего 73\s400 мурр/);
  assert.match(tom, /<b>4<\/b><small>ур.<\/small>/);
  assert.match(tom, /3-е/);
  assert.match(tom, /из 12/);
  assert.match(tom, /не записан</);
  assert.match(tom, /🏆 Кубок недели/);
  assert.match(tom, /31<\/b> из 36/);
  assert.match(tom, /🐟 1\s240/);
  assert.match(tom, /Боря &amp; Ко/, 'people\'s names are escaped');
  assert.match(tom, /🍰 7 деликатесов<\/span><span>💊 3 лекарства<\/span><span>⭐ 2 подарка за звёзды<\/span><span>😼 5 шалостей/);
  assert.match(tom, /<button class="btn secondary block cc-rename" data-x="rename">✏️ Переименовать<\/button>/);

  const she = cardHTML(state({ pet: { ...state().pet, name: 'Мурка', gender: 'f', stage: 4, traits: ['cuddly'], branch: '' } }), card({ fair: { entered: true, month: '2026-12', shows: [] } }));
  assert.doesNotMatch(she, /[{}]/);
  assert.match(she, /Мудрая кошка · 12 дней/, 'the old stage already says кошка');
  assert.match(she, /Ласковая/);
  assert.match(she, /записана/);
  assert.doesNotMatch(she, /Кот ·|Ласковый|записан</);
});

test('«🧬 Характер»: every trait says what it gives and what it takes, in the cat\'s gender; a branch is only the look', () => {
  assert.deepEqual(Object.keys(TRAIT_EFFECTS).sort(), Object.keys(TRAITS).sort(), 'every trait is explained');
  for (const [k, e] of Object.entries(TRAIT_EFFECTS)) assert.ok(e.plus && e.minus, k);
  assert.match(TRAIT_EFFECTS.cuddly.plus, new RegExp(`^\\+${TRAIT_PERKS.cuddlyCoins}`), 'the numbers come from TRAIT_PERKS');
  assert.match(TRAIT_EFFECTS.playful.plus, new RegExp(`${Math.round((TRAIT_PERKS.playfulGames - 1) * 100)}%`));
  assert.match(TRAIT_EFFECTS.sleepy.plus, new RegExp(`\\+${TRAIT_PERKS.sleepyEnergy} тапов`));
  const tom = cardHTML(state(), card());
  const box = tom.slice(tom.indexOf('cc-char'), tom.indexOf('🏅 Успехи'));
  assert.match(box, /🧬 Характер/);
  assert.match(box, /🥰 Ласковый<\/b><p class="plus">/);
  assert.match(box, /😈 Хулиган<\/b>.*Каждая 3-я шалость.*<p class="minus">.*Шалит вдвое чаще/s);
  assert.match(box, /Пухляш<\/b>.*Вырос на деликатесах\. Это только вид — на игру не влияет/s);
  const she = cardHTML(state({ pet: { ...state().pet, gender: 'f', traits: ['aloof'], branch: 'dandy' } }), card());
  assert.doesNotMatch(she, /[{}]/);
  assert.match(she, /благодарна вдвое/);
  assert.match(she, /Аристократка<\/b>.*Выросла в чистоте и ласке/s);
  const none = cardHTML(state({ pet: { ...state().pet, traits: [], branch: '' } }), card());
  assert.doesNotMatch(none, /🧬 Характер/, 'no block for a cat without traits and branch');
});

test('the card: a disabled «Переименовать» says who may, a cat from elsewhere hides who took it in, a pair\'s league', () => {
  const no = cardHTML(state(), card({ rename: { can: false, note: 'Новое имя дают админы группы и сердце дома' } }));
  assert.match(no, /data-x="rename" disabled>/);
  assert.match(no, /Новое имя дают админы группы и сердце дома/);
  const moved = cardHTML(state(), card({ adopted: { day: '2025-11-02', by: null }, came: '2026-12-25', moves: 1 }));
  assert.match(moved, /Приютили 2 ноября 2025</, 'another year is named');
  assert.match(moved, /У вас с 25 декабря/);
  assert.match(moved, /🧳 1 переезд</);
  assert.doesNotMatch(moved, /Аня и Боря/);
  const pair = cardHTML(state({ chat: { kind: 'pair', house: null } }), card({ house: null, tour: { rank: 1, of: 6, league: 'pairs' } }));
  assert.match(pair, /из 6 пар/);
  assert.doesNotMatch(pair, /Дом «/);
  const fresh = cardHTML(state({ favorites: [] }), card({ did: {}, meows: { asked: 0, heard: 0 }, games: [], mischiefs: 0, tour: { rank: null, of: 0, league: 'groups' } }));
  assert.doesNotMatch(fresh, /[{}]|undefined|NaN/);
  assert.match(fresh, /Ещё не играли/);
});

// «Кого больше всех любит» left «Кошка» (designer, 31.12, idea 16): the card's «💞 Любит больше всех» has the list, and now
// the footnote that was under it on «Кошка»: how the love grows and what it gives.
test('the card: under «Любит больше всех» how the love grows and that favourites get gifts more often', () => {
  for (const gender of ['m', 'f']) {
    const h = cardHTML(state({ pet: { ...state().pet, gender } }), card());
    const love = h.slice(h.indexOf('💞 Любит больше всех'));
    assert.match(love, /<\/ul>\s*<p class="cc-line cc-love-note"><span class="nb">💗 растёт от заботы и «мяу»<\/span> · <span class="nb">любимчикам чаще подарки 🎁<\/span><\/p>\s*<\/section>/);
    assert.doesNotMatch(h, /[{}]/);
  }
  const none = cardHTML(state({ favorites: [] }), card());
  assert.match(none, /Пока ни к кому не привязался: гладьте и откликайтесь на «мяу»/, 'a tom');
  assert.doesNotMatch(none, /любимчикам/, 'nobody loved yet: the line of how to begin is enough');
});

test('the rename sheet: the box\'s input, the rule, gender forms', () => {
  for (const [gender, word] of [['m', 'кота'], ['f', 'кошки']]) {
    const h = renameHTML({ name: 'Кот & Пёс', gender });
    assert.match(h, /<input class="name-input" id="newName" maxlength="20" value="Кот &amp; Пёс"/);
    assert.match(h, new RegExp(`aria-label="Новое имя ${word}"`));
    assert.match(h, /раз в сутки/);
    assert.doesNotMatch(h, /[{}]/);
  }
  assert.equal(dayText('2026-12-19', '2026-12-31'), '19 декабря');
  assert.equal(dayText('2025-01-01', '2026-12-31'), '1 января 2025');
});

test('the name plate over the room is a button that opens the card', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /<button class="room-identity" data-a="petCard" aria-haspopup="dialog">/);
  assert.match(app, /<span class="ri-more" aria-hidden="true">›<\/span><\/button>/);
  assert.match(app, /petCard: \(\) =>/);
  assert.match(app, /lazy\('\.\/cat-card\.js'\)/, 'loaded on the first tap (through lazy()), not on the way to the room');
});
