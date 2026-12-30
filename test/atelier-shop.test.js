import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { v3Item, ATELIER, coveredSlots } from '../src/wardrobe-v3.js';
import { atelierItems, ATELIER_GIFTS } from '../public/wardrobe-v2/atelier.js';

// «Зимнее ателье», the owner's decision of 31.12: 12 sets, Stars only, three of them are the New Year gift and never sold.
const PRICES = {
  winter_maiden: null, winter_cookie: 99, winter_fir: null, winter_frost: null, winter_guard: 99, winter_stag: 99,
  jewel_moon: 299, jewel_peacock: 299, jewel_rose: 299, jewel_dragon: 299, jewel_king: 299, jewel_sun: 299,
};
const GENDER = {
  winter_maiden: 'f', winter_cookie: 'f', winter_fir: 'f', winter_frost: 'm', winter_guard: 'm', winter_stag: 'm',
  jewel_moon: 'f', jewel_peacock: 'f', jewel_rose: 'f', jewel_dragon: 'm', jewel_king: 'm', jewel_sun: 'm',
};

const CHAT = -100777;
function setup(gender = 'f') {
  const sent = [];
  const game = new Game(openDb(':memory:'), { notify: (chat, text) => sent.push({ chat, text }), edit: () => {}, react: () => {} });
  game.upsertChat(CHAT, 'Тестовая группа');
  for (const id of [1, 2]) game.touchMember(CHAT, { id, first_name: id === 1 ? 'Мурка' : 'Барсик' });
  game.createPet(CHAT, 1, { random: true, gender });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(CHAT, 1 + (i % 2));
  const pet = game.getPet(CHAT);
  pet.gender = gender; pet.coins = 5000; pet.equipped = {};
  game.savePet(pet);
  return { game, sent };
}

test('the atelier catalogue: 12 permanent ids, their genders, the owner\'s prices, nothing for coins', () => {
  assert.deepEqual(atelierItems.map((x) => x.id), Object.keys(PRICES));
  assert.deepEqual(ATELIER_GIFTS, ['winter_maiden', 'winter_fir', 'winter_frost']);
  for (const [id, stars] of Object.entries(PRICES)) {
    const x = v3Item(id);
    assert.equal(x, ATELIER[id]);
    assert.equal(x.gender, GENDER[id], id);
    assert.equal(x.slot, 'body');
    assert.equal(x.kind, 'wear');
    assert.deepEqual([...x.covers].sort(), ['back', 'chest', 'face', 'head', 'leash', 'neck']);
    if (stars) { assert.deepEqual(x.price, { stars }, id); assert.equal(x.gift, false); } else { assert.equal(x.price, null, id); assert.equal(x.gift, true); }
    assert.equal(x.price?.coins, undefined, 'never for coins');
  }
  assert.equal(v3Item('__proto__'), null);
  assert.equal(v3Item('winter_unknown'), null);
  assert.deepEqual([...coveredSlots({ body: 'jewel_king' })].sort(), ['back', 'chest', 'face', 'head', 'leash', 'neck']);
});

test('Stars: the invoice charges the owner\'s price, refuses the other gender and the gift sets', () => {
  const cat = setup('f').game;
  assert.equal(cat.createPurchase(CHAT, 1, 'winter_cookie').amount, 99);
  assert.equal(cat.createPurchase(CHAT, 1, 'jewel_rose').amount, 299);
  assert.throws(() => cat.createPurchase(CHAT, 1, 'jewel_king'), /только для котов/);
  for (const id of ['winter_maiden', 'winter_fir', 'winter_frost']) assert.throws(() => cat.createPurchase(CHAT, 1, id), /подарок, его не купить/);
  assert.throws(() => cat.buy(CHAT, 1, 'jewel_moon'), /за звёзды/, 'no coins');
  assert.throws(() => cat.buy(CHAT, 1, 'winter_maiden'), /подарок/);
  const tom = setup('m').game;
  assert.equal(tom.createPurchase(CHAT, 1, 'winter_stag').amount, 99);
  assert.equal(tom.createPurchase(CHAT, 1, 'jewel_sun').amount, 299);
  assert.throws(() => tom.createPurchase(CHAT, 1, 'jewel_moon'), /только для кошек/);
});

test('a paid set is granted once and put on; it hides the hat but keeps it; a covered slot is refused', () => {
  const { game } = setup('f');
  game.grant(game.getPet(CHAT), 'hats_01_01');
  let pet = game.getPet(CHAT);
  pet.items.push('hats_01_01'); pet.equipped.head = 'hats_01_01'; game.savePet(pet);
  const p = game.createPurchase(CHAT, 2, 'jewel_peacock');
  assert.equal(game.checkPurchase(p.id, 2, 299), null);
  assert.equal(game.checkPurchase(p.id, 2, 99), 'Покупка устарела, попробуйте ещё раз', 'the amount is the server\'s');
  game.completePurchase(p.id, 'charge-1', 2, 299);
  assert.deepEqual(game.completePurchase(p.id, 'charge-1', 2, 299), { already: true });
  pet = game.getPet(CHAT);
  assert.equal(pet.equipped.body, 'jewel_peacock');
  assert.equal(pet.equipped.head, 'hats_01_01', 'stays under the set');
  assert.equal(pet.items.filter((id) => id === 'jewel_peacock').length, 1);
  assert.throws(() => game.createPurchase(CHAT, 2, 'jewel_peacock'), /Уже есть/);
  assert.throws(() => game.equip(CHAT, 1, 'hats_01_01', true), /Костюм закрывает/);
  game.equip(CHAT, 1, 'jewel_peacock', false);
  pet = game.getPet(CHAT);
  assert.equal(pet.equipped.body, undefined);
  assert.equal(pet.equipped.head, 'hats_01_01', 'the hat comes back');
});

test('a set of the other gender cannot be put on even if it is in the things', () => {
  const { game } = setup('m');
  const pet = game.getPet(CHAT);
  pet.items.push('winter_maiden'); game.savePet(pet);
  assert.throws(() => game.equip(CHAT, 1, 'winter_maiden', true), /только для кошек/);
});
