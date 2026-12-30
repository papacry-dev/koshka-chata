import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { choices } from '../public/wardrobe-v2/preview-data.js';
import { POSES } from '../public/cat-live.js';
import { CLICK_REWARDS, rewardLevel } from '../public/shared.js';
import { SECTIONS, FIT_POSES, nextPose, poseName, fittingTabs, cardTag, rewardNote, tryOn, bottomOf, basketTotals, buyAllLabel, ATELIER_CHOICES } from '../public/wardrobe-v2/fitting.js';

// The fitting room of «Гардероб» as the designer drew it (round 4, idea 1): sections as a row of tabs,
// «✓ Моё» with every bought thing, a word instead of the price on a card, one pose chip for all 8 poses,
// the picked thing in a panel at the bottom. The pure part lives in public/wardrobe-v2/fitting.js.
const item = (id) => choices.find((x) => x.id === id);
const owner = (ids, toys = {}) => (x) => (x.slot === 'toy' ? toys[x.id] === -1 || toys[x.id] > 0 : ids.includes(x.id));
const view = (more = {}) => ({ eq: {}, under: null, toy: null, picked: null, showCart: false, ...more });

test('tabs: every section in a row, an emoji and a short word, the toys «скоро»; the New Year sets first', () => {
  const catalog = [...ATELIER_CHOICES, ...choices];
  const tabs = fittingTabs(catalog, { has: () => false, equipped: {} });
  assert.deepEqual(tabs.map((t) => `${t.emoji} ${t.name}`),
    ['🎄 Новый год', '💎 Драгоценная коллекция', '🎩 Шапки', '👕 Одежда', '🎭 Костюмы', '👓 Очки', '🎀 Ошейники', '💍 Подвески', '🎒 На спину', '🦮 Поводки', '🧸 Игрушки']);
  assert.deepEqual(new Set(tabs.map((t) => t.id)), new Set(catalog.map((x) => x.section)), 'a tab for every section of the catalogue');
  assert.deepEqual(tabs.filter((t) => t.soon).map((t) => t.id), ['toys']);
  assert.ok(tabs.every((t) => !t.dot && !t.count), 'nothing bought, nothing on: no «Моё», no dots');
  assert.equal(SECTIONS.length, 11);
});

test('atelier sets: one card each, Stars or «🎁 Подарок»; trying one on keeps the shirt under it', () => {
  assert.equal(ATELIER_CHOICES.length, 12);
  for (const x of ATELIER_CHOICES) assert.ok(x.gift ? x.price === null : x.currency === 'XTR' && [99, 299].includes(x.price), x.id);
  assert.deepEqual(cardTag(['winter_maiden'], { gift: true }), { kind: 'gift', text: '🎁 Подарок' });
  assert.deepEqual(cardTag(['winter_maiden'], { gift: true, mine: () => true }), { kind: 'my', text: '✓ моё' });
  assert.equal(cardTag(['jewel_moon'], {}), null, 'a paid set shows its price');
  const set = ATELIER_CHOICES.find((x) => x.id === 'jewel_moon');
  const on = tryOn(view({ eq: { body: 'clothes_01_01', head: 'hats_01_01' } }), set);
  assert.equal(on.eq.body, 'jewel_moon');
  assert.equal(on.under, 'clothes_01_01');
  assert.equal(on.note, 'Костюм временно закрывает часть аксессуаров.');
  const hat = choices.find((x) => x.id === 'hats_02_01');
  const back = tryOn(on, hat);
  assert.deepEqual(back.eq, { body: 'clothes_01_01', head: 'hats_02_01' }, 'a hat takes the set off, the shirt comes back');
  assert.equal(back.note, 'Костюм снят на время примерки.');
});

test('«✓ Моё N» comes first with the bought things of every section; a dot on a section with something on the cat', () => {
  const bought = ['hats_02_01', 'clothes_02_03', 'collars_01_02', 'glasses_01_01', 'backs_05_02'];
  const equipped = { head: 'hats_02_01', body: 'clothes_02_03', back: 'backs_05_02', neck: 'bow' }; // the bow is from the old shop
  const tabs = fittingTabs(choices, { has: owner(bought), equipped });
  assert.deepEqual(tabs[0], { id: 'mine', emoji: '✓', name: 'Моё', count: 5 });
  assert.equal(tabs.length, 12);
  assert.deepEqual(tabs.filter((t) => t.dot).map((t) => t.id), ['hats', 'clothes', 'backs']);
  assert.ok(!tabs[0].dot, '«Моё» has the number, not the dot');
  // a toy the cat has is hers too; a thing of the other gender is not in this catalogue and not counted
  const toys = fittingTabs(choices, { has: owner([], { toy_01: -1, toy_02: 0 }), equipped: {} });
  assert.equal(toys[0].count, 1);
  const forHer = choices.filter((x) => x.gender !== 'm');
  assert.equal(fittingTabs(forHer, { has: owner(['collars_21_03', 'hats_02_01']), equipped: {} })[0].count, 1);
});

test('a card says «на ней» / «на нём», «в 🛒», «✓ моё» or «скоро» instead of the price', () => {
  const ctx = { on: ['hats_02_01', 'clothes_02_03'], cart: ['hats_05_02'], mine: (id) => ['hats_02_01', 'clothes_02_03', 'hats_03_01'].includes(id) };
  assert.deepEqual(cardTag(['hats_02_01', 'hats_02_02'], { ...ctx, gender: 'f' }), { kind: 'on', text: 'на ней' });
  assert.deepEqual(cardTag(['hats_02_01', 'hats_02_02'], { ...ctx, gender: 'm' }), { kind: 'on', text: 'на нём' });
  assert.deepEqual(cardTag(['hats_05_01', 'hats_05_02'], ctx), { kind: 'cart', text: 'в 🛒' });
  assert.deepEqual(cardTag(['hats_03_01', 'hats_03_02'], ctx), { kind: 'my', text: '✓ моё' });
  assert.equal(cardTag(['hats_04_01', 'hats_04_02'], ctx), null, 'a new thing keeps its price');
  assert.deepEqual(cardTag(['toy_07'], { ...ctx, toy: true }), { kind: 'soon', text: 'скоро' });
  assert.deepEqual(cardTag(['toy_07'], { ...ctx, mine: () => true, toy: true }), { kind: 'my', text: '✓ моё' });
  // what is on her outranks the basket and «моё»: one word per card
  assert.equal(cardTag(['hats_02_01', 'hats_05_02'], ctx).kind, 'on');
  assert.equal(cardTag(['hats_03_01', 'hats_05_02'], ctx).kind, 'cart');
});

test('the pose chip goes through all 8 poses and comes back to «Покой»', () => {
  const names = [];
  let pose = 'idle';
  for (let i = 0; i < FIT_POSES.length; i++) { names.push(poseName(pose)); pose = nextPose(pose); }
  assert.equal(pose, 'idle');
  assert.deepEqual(names, ['Покой', 'Просьба', 'Радость', 'Игра', 'Еда', 'Сон', 'Ласка', 'Лоток']);
  for (const [key] of FIT_POSES) assert.ok(POSES.includes(key), `the cat can draw «${key}»`);
  assert.equal(nextPose('nonsense'), 'idle');
  assert.equal(poseName('nonsense'), 'Покой');
});

test('a thing for tapping is not sold, and the line names a tom as a tom (idea 4)', () => {
  assert.equal(rewardNote(3, 'm'), '🏆 Награда за 3-й уровень тапов, не продаётся. Тапайте кота всем чатом!');
  assert.equal(rewardNote(3, 'f'), '🏆 Награда за 3-й уровень тапов, не продаётся. Тапайте кошку всем чатом!');
  for (const [level, ids] of Object.entries(CLICK_REWARDS)) for (const id of ids) assert.match(rewardNote(rewardLevel(id), 'm'), new RegExp(`за ${level}-й .*кота`));
  const shop = readFileSync(new URL('../public/wardrobe-v2/shop.js', import.meta.url), 'utf8');
  assert.doesNotMatch(shop, /Тапайте кошку/, 'the fitting room has no she-cat-only line for a tom');
});

test('trying on: a hat under a costume takes the costume off for a while, the shirt under it comes back', () => {
  const start = view({ eq: { body: 'clothes_02_03' } });
  const costume = tryOn(start, item('costumes_01_01')); // covers the head and the back
  assert.deepEqual(costume.eq, { body: 'costumes_01_01' });
  assert.equal(costume.under, 'clothes_02_03');
  assert.equal(costume.picked.id, 'costumes_01_01');
  const hat = tryOn(costume, item('hats_02_01'));
  assert.deepEqual(hat.eq, { body: 'clothes_02_03', head: 'hats_02_01' });
  assert.equal(hat.under, null);
  assert.equal(hat.note, 'Костюм снят на время примерки.');
  assert.deepEqual(start.eq, { body: 'clothes_02_03' }, 'the look before stays as it was');
});

test('trying on: a costume says once that it hides things, a toy goes by the paws', () => {
  const hidden = tryOn(view({ eq: { head: 'hats_02_01', back: 'backs_05_02' } }), item('costumes_01_01'));
  assert.equal(hidden.note, 'Костюм временно закрывает часть аксессуаров.');
  assert.equal(tryOn(hidden, item('leashes_03_01')).note, '', 'nothing new is hidden: no second word about it');
  assert.equal(tryOn(view(), item('costumes_03_01')).note, '', 'a costume that hides nothing says nothing');
  const toy = tryOn(view({ eq: { head: 'hats_02_01' } }), item('toy_05'));
  assert.equal(toy.toy.id, 'toy_05');
  assert.equal(toy.picked.id, 'toy_05');
  assert.deepEqual(toy.eq, { head: 'hats_02_01' });
});

test('the bottom: the picked thing in a panel, the basket bar only when nothing is picked', () => {
  const at = (more) => bottomOf({ picked: null, showCart: false, cartSize: 0, canBuy: true, preset: false, ...more });
  assert.deepEqual(at({}), { panel: null, bar: false });
  assert.deepEqual(at({ cartSize: 2 }), { panel: null, bar: true });
  assert.deepEqual(at({ picked: item('hats_02_01'), cartSize: 2 }), { panel: 'item', bar: false }, 'the number of the basket is on «+🛒»');
  assert.deepEqual(at({ showCart: true, cartSize: 2 }), { panel: 'cart', bar: false }, 'the open basket closes with its own ✕');
  assert.deepEqual(at({ picked: item('hats_02_01'), canBuy: false }), { panel: null, bar: false }, 'no buying, no panel');
  assert.deepEqual(at({ showCart: true, cartSize: 2, preset: true }), { panel: null, bar: false }, 'a gallery look has no basket');
});

// Idea 5 (round 4): the open basket has its own ✕, picking any thing closes it, «Купить всё» names every sum.
const byName = (name) => choices.find((x) => x.name === name);
const words = ([head, sums]) => (head + sums.join('')).replaceAll('\u00a0', ' ');

test('«Купить всё» names both sums when the basket has both currencies, one sum when one', () => {
  const kiosk = byName('Газетный киоск · Пломбир'), run = byName('Пробежка · Какао'), pier = byName('На причале · Пломбир');
  assert.deepEqual([kiosk.price, kiosk.currency, run.price, run.currency], [30, 'coins', 5, 'XTR']);
  const total = (...things) => basketTotals(things.map((x) => x.id), (id) => choices.find((x) => x.id === id));
  assert.deepEqual(total(kiosk, run), { coins: 30, XTR: 5 });
  assert.equal(words(buyAllLabel(total(kiosk, run))), 'Купить всё · 30 🪙 + 5 ⭐');
  assert.equal(words(buyAllLabel(total(kiosk, pier))), 'Купить всё · 130 🪙');
  assert.equal(words(buyAllLabel(total(run))), 'Купить всё · 5 ⭐');
  assert.equal(words(buyAllLabel({})), 'Купить всё');
  // the sums are drawn by the caller (shop.js: the coin and star pictures) and stay together on one line
  const [head, sums] = buyAllLabel({ coins: 30, XTR: 5 }, (n, c) => ({ n, c }));
  assert.equal(head, 'Купить\u00a0всё\u00a0· ');
  assert.deepEqual(sums, [{ n: 30, c: 'coins' }, ' + ', { n: 5, c: 'XTR' }]);
});

test('picking any thing closes the open basket: the panel of the thing comes with «Купить» and «+🛒»', () => {
  const open = view({ showCart: true });
  for (const id of ['hats_02_01', 'costumes_01_01', 'toy_05']) {
    const next = tryOn(open, item(id));
    assert.equal(next.showCart, false, id);
    assert.deepEqual(bottomOf({ picked: next.picked, showCart: next.showCart, cartSize: 2, canBuy: true, preset: false }), { panel: 'item', bar: false }, id);
  }
  const shop = readFileSync(new URL('../public/wardrobe-v2/shop.js', import.meta.url), 'utf8');
  assert.match(shop, /aria-label','Скрыть корзину'/, 'the head of the open basket has its ✕');
});
