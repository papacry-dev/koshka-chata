import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, DAY } from '../src/config.js';
import { GROW_DAYS } from '../public/shared.js';

const CHAT = -100777;
function setup() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  game.upsertChat(CHAT, 'Тест');
  for (const [id, first_name] of [[1, 'Аня'], [2, 'Дима'], [3, 'Лена']]) game.touchMember(CHAT, { id, first_name });
  game.createPet(CHAT, 1, { random: true });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(CHAT, 1 + (i % 3));
  const pet = game.getPet(CHAT);
  assert.equal(pet.status, 'alive');
  return { game, pet };
}
const log = (game, pet, user, kind, n, at = Date.now()) => {
  for (let i = 0; i < n; i++) {
    game.db.prepare(`INSERT INTO actions (pet_id, chat_id, user_id, kind, detail, day, month, created_at) VALUES (?, ?, ?, ?, NULL, 'd', 'm', ?)`)
      .run(pet.id, CHAT, user, kind, at);
  }
};

test('the gallery hangs the most caring person in the middle and the best at each kind of care beside', () => {
  const { game, pet } = setup();
  log(game, pet, 1, 'pet', 30); log(game, pet, 1, 'feed', 10);
  log(game, pet, 2, 'feed', 25);
  log(game, pet, 3, 'play', 12); log(game, pet, 3, 'litter', 2);
  const gal = game.gallery(CHAT, 1);
  const [heart, ...sides] = gal.portraits;
  assert.equal(heart.name, 'Аня');
  assert.equal(heart.award.kind, 'heart');
  assert.deepEqual(sides.map((p) => [p.name, p.award.kind]), [['Дима', 'feed'], ['Аня', 'pet']], 'three frames: one person may hang twice');
  assert.match(sides[0].award.line, /25/);
  const anya = gal.people.find((p) => p.name === 'Аня');
  assert.equal(anya.counts.pet, 30);
  assert.ok(anya.awards.some((a) => a.kind === 'pet'), 'Аня гладит больше всех');
  for (const p of gal.portraits) assert.doesNotMatch(p.award.title + p.award.line, /[{}|]/, 'no unexpanded gender forms');
});

test('«неделя» counts only the last seven days', () => {
  const { game, pet } = setup();
  log(game, pet, 2, 'feed', 50, Date.now() - 10 * DAY);
  log(game, pet, 3, 'feed', 5);
  assert.equal(game.gallery(CHAT, 1).portraits[0].name, 'Дима');
  assert.equal(game.gallery(CHAT, 1, { period: 'week' }).portraits[0].name, 'Лена');
});

test('pictures: one per stage reached, dated by the growth day, in the clothes worn when the cat grew', () => {
  const { game, pet } = setup();
  const t0 = pet.hatched_at;
  pet.equipped = { neck: 'scarf' };
  game.grow(pet, t0 + 3 * GROW_DAYS * DAY + 1000); // three weeks: подросток, then взрослая
  game.savePet(pet);
  const gal = game.gallery(CHAT, 1);
  assert.deepEqual(gal.photos.map((p) => p.stage), [1, 2, 3]);
  assert.deepEqual(gal.photos.map((p) => p.at), [t0, t0 + GROW_DAYS * DAY, t0 + 3 * GROW_DAYS * DAY]);
  assert.match(gal.photos[0].title, /^Котёнок /);
  assert.ok(gal.photos[0].title.endsWith(pet.name));
  assert.deepEqual(gal.photos[2].equipped, { neck: 'scarf' });
  pet.equipped = {};
  game.savePet(pet);
  assert.deepEqual(game.gallery(CHAT, 1).photos[2].equipped, { neck: 'scarf' }, 'the picture keeps its clothes');
  delete pet.counters.album[2];
  pet.equipped = { head: 'bow' };
  game.savePet(pet);
  assert.deepEqual(game.gallery(CHAT, 1).photos[1].equipped, { head: 'bow' }, 'a stage the album missed wears today\'s clothes');
});

test('nobody has cared yet: no portraits, still the kitten picture', () => {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  game.upsertChat(CHAT, 'Тест');
  game.touchMember(CHAT, { id: 9, first_name: 'Ира' });
  game.touchMember(CHAT, { id: 10, first_name: 'Оля' });
  game.createPet(CHAT, 9, { random: true });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(CHAT, 9 + (i % 2));
  const gal = game.gallery(CHAT, 9, { period: 'week' });
  assert.equal(gal.photos.length, 1);
  assert.equal(gal.portraits.length, 3, 'always three frames');
  assert.deepEqual(gal.portraits.slice(1).map((p) => [p.user_id, p.award.line]), [[null, 'Пока никто'], [null, 'Пока никто']]);
});

test('a portrait photo comes as a data: picture and is asked from Telegram once', async () => {
  const { avatar } = await import('../src/avatar.js');
  const calls = [];
  const api = async (method, params) => {
    calls.push(method);
    if (method === 'getUserProfilePhotos') return { photos: [[{ file_id: 'small', width: 160 }, { file_id: 'big', width: 640 }]] };
    return { file_path: `photos/${params.file_id}.jpg` };
  };
  const src = await avatar(4242, api, async (path) => Buffer.from(path));
  assert.equal(src, `data:image/jpeg;base64,${Buffer.from('photos/small.jpg').toString('base64')}`);
  assert.equal(await avatar(4242, api, async () => null), src);
  assert.deepEqual(calls, ['getUserProfilePhotos', 'getFile']);
  assert.equal(await avatar(4343, async () => ({ photos: [] })), null, 'no photo: the frame shows the first letter');
});

test('a kitten for two also gets three frames, the same person may hang twice', () => {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  const { chat, invite } = game.createPair({ id: 11, first_name: 'Маша' });
  game.joinPair(invite, { id: 12, first_name: 'Дима' });
  game.createPet(chat, 11, { random: true });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(chat, 11 + (i % 2));
  const pet = game.getPet(chat);
  for (let i = 0; i < 4; i++) game.db.prepare(`INSERT INTO actions (pet_id, chat_id, user_id, kind, day, month, created_at) VALUES (?, ?, 11, 'pet', 'd', 'm', ?)`).run(pet.id, chat, Date.now());
  game.db.prepare(`INSERT INTO actions (pet_id, chat_id, user_id, kind, day, month, created_at) VALUES (?, ?, 12, 'feed', 'd', 'm', ?)`).run(pet.id, chat, Date.now());
  const gal = game.gallery(chat, 11);
  assert.deepEqual(gal.portraits.map((p) => [p.award.kind, p.name]), [['heart', 'Маша'], ['feed', 'Дима'], ['pet', 'Маша']]);
});

test('only someone on the wall may put their own photo into the frame; it must be a small JPEG', () => {
  const { game, pet } = setup();
  log(game, pet, 2, 'feed', 5);
  const jpeg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString('base64');
  assert.throws(() => game.setPortraitPhoto(CHAT, 3, jpeg), /когда ваш портрет появится/);
  assert.throws(() => game.setPortraitPhoto(CHAT, 2, 'data:image/png;base64,AAAA'), /не подошло/);
  assert.throws(() => game.setPortraitPhoto(CHAT, 2, 'data:image/jpeg;base64,' + Buffer.from('hello').toString('base64')), /не фото/);
  assert.throws(() => game.setPortraitPhoto(CHAT, 2, 'data:image/jpeg;base64,' + 'A'.repeat(70000)), /не подошло/);
  game.setPortraitPhoto(CHAT, 2, jpeg, 1000);
  assert.equal(game.portraitPhoto(2), jpeg);
  assert.throws(() => game.setPortraitPhoto(CHAT, 2, jpeg, 2000), /Подождите/);
  game.setPortraitPhoto(CHAT, 2, null, 30000);
  assert.equal(game.portraitPhoto(2), null, 'back to the Telegram photo');
});

test('«поделиться в группе»: the heart of the home, any time (a double tap sends once), never for a kitten for two', () => {
  const { game, pet } = setup();
  log(game, pet, 2, 'feed', 9);
  const t = Date.now();
  assert.equal(game.galleryPostCheck(CHAT, t).heart.name, 'Дима');
  game.galleryPosted(CHAT, t);
  assert.throws(() => game.galleryPostCheck(CHAT, t + 5e3), /отправляется/, 'a double tap sends once');
  assert.ok(game.galleryPostCheck(CHAT, t + 60e3), 'no other limit');
  log(game, pet, 3, 'pet', 4);
  assert.equal(game.galleryPostCheck(CHAT, t + 120e3, { kind: 'pet' }).portrait.name, 'Лена', 'the open portrait is posted');
  assert.throws(() => game.galleryPostCheck(CHAT, t + 180e3, { kind: 'heart', period: 'week' }) && game.galleryPostCheck(CHAT, t + 180e3, { kind: 'play' }), /Нет такого портрета/);
  const { chat } = game.createPair({ id: 11, first_name: 'Маша' });
  assert.throws(() => game.galleryPostCheck(chat), /на двоих/);
});

test('a kitten for two shares its portrait to a chat of the player\'s choice: only posting to a group needs a group', () => {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  const { chat, invite } = game.createPair({ id: 11, first_name: 'Маша' });
  game.joinPair(invite, { id: 12, first_name: 'Петя' });
  game.createPet(chat, 11, { random: true });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(chat, 11 + (i % 2));
  const pet = game.getPet(chat);
  assert.equal(pet.status, 'alive');
  for (let i = 0; i < 6; i++) {
    game.db.prepare(`INSERT INTO actions (pet_id, chat_id, user_id, kind, detail, day, month, created_at) VALUES (?, ?, ?, 'feed', NULL, 'd', 'm', ?)`).run(pet.id, chat, 12, Date.now());
  }
  assert.throws(() => game.galleryPostCheck(chat), /на двоих/, 'the bot has no group to post to');
  const t = Date.now();
  assert.equal(game.galleryPostCheck(chat, t, { toGroup: false }).portrait.name, 'Петя');
  game.galleryPosted(chat, t);
  assert.throws(() => game.galleryPostCheck(chat, t + 5e3, { toGroup: false }), /отправляется/, 'a double tap sends once');
});

test('the GIF encoder writes a looping GIF that starts and ends right', async () => {
  const { encodeGIF } = await import('../src/gif.js');
  const w = 20, h = 10, f = (c) => Buffer.alloc(w * h * 4, c);
  const gif = encodeGIF([f(40), f(200), f(120)], w, h, 5);
  assert.equal(gif.subarray(0, 6).toString(), 'GIF89a');
  assert.equal(gif.readUInt16LE(6), w);
  assert.equal(gif.at(-1), 0x3b);
  assert.ok(gif.includes(Buffer.from('NETSCAPE2.0')));
});

test('the heart of the home names the house: only them, no links; the top shows «из дома»', () => {
  const { game, pet } = setup();
  log(game, pet, 2, 'feed', 9);
  assert.equal(game.canNameHouse(CHAT, 2), true);
  assert.equal(game.canNameHouse(CHAT, 1), false);
  assert.throws(() => game.setHouseName(CHAT, 1, 'Дом Ани'), /только сердце дома/);
  assert.throws(() => game.setHouseName(CHAT, 2, 'смотри t.me/xxx'), /Без ссылок/);
  assert.throws(() => game.setHouseName(CHAT, 2, 'А'), /от 2 до 24/);
  assert.equal(game.setHouseName(CHAT, 2, '  Тёплая   лежанка ').house, 'Тёплая лежанка');
  assert.equal(game.state(CHAT, 2).chat.house, 'Тёплая лежанка');
  assert.equal(game.state(CHAT, 2).me.canNameHouse, true);
  assert.equal(game.weekCats([{ chat_id: CHAT }]).get(CHAT).house, 'Тёплая лежанка');
  assert.equal(game.setHouseName(CHAT, 2, '').house, null);
});

// Designer idea 36 (2.01): the lower wall holds medals 🎮 🔔 🧶 🧹, so the server names the holder of each
// even when they are not among the first twelve people.
test('the wall medals: 🎮 🔔 🧶 🧹 with the holder and the count, also for someone outside the first twelve', () => {
  const { game, pet } = setup();
  for (let u = 10; u < 24; u++) { game.touchMember(CHAT, { id: u, first_name: `Игрок ${u}` }); log(game, pet, u, 'feed', 30 + u); }
  log(game, pet, 2, 'game', 28); log(game, pet, 1, 'want', 4);
  log(game, pet, 3, 'litter', 1);
  const gal = game.gallery(CHAT, 1);
  assert.deepEqual(gal.medals.map((m) => m.kind), ['game', 'want', 'play', 'litter']);
  assert.deepEqual(gal.medals.map((m) => [m.emoji, m.user_id, m.name, m.n]),
    [['🎮', 2, 'Дима', 28], ['🔔', 1, 'Аня', 4], ['🧶', null, null, 0], ['🧹', 3, 'Лена', 1]]);
  assert.ok(!gal.people.some((p) => p.user_id === 3), 'Лена is not among the twelve, her medal still hangs');
  assert.equal(gal.medals[0].title, 'Звезда мини-игр');
  assert.equal(game.gallery(CHAT, 1, { period: 'week' }).medals[0].n, 28);
});
