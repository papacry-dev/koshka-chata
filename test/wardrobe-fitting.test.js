import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { choices } from '../public/wardrobe-v2/preview-data.js';
import { POSES, headAnchor } from '../public/cat-live.js';
import { BREEDS, CLICK_REWARDS, CLICK_LEVELS, rewardLevel } from '../public/shared.js';
import { SECTIONS, FIT_POSES, nextPose, poseName, fittingTabs, tabOf, openTab, cardTag, rewardNote, rewardStrip, REWARD_HINT, coinsShort, playAsk, PLAY_ASK, tryOn, swapOf, zoomView, ZOOM, FACE, bottomOf, basketTotals, buyAllLabel, ATELIER_CHOICES } from '../public/wardrobe-v2/fitting.js';

// The fitting room of «Гардероб» as the designer drew it (round 4, idea 1): sections as a row of tabs,
// «✓ Моё» with every bought thing, a word instead of the price on a card, one pose chip for all 8 poses,
// the picked thing in a panel at the bottom. The pure part lives in public/wardrobe-v2/fitting.js.
const item = (id) => choices.find((x) => x.id === id);
const owner = (ids, toys = {}) => (x) => (x.slot === 'toy' ? toys[x.id] === -1 || toys[x.id] > 0 : ids.includes(x.id));
const view = (more = {}) => ({ eq: {}, under: null, toy: null, picked: null, showCart: false, ...more });

test('tabs: every section in a row, an emoji and a short word, the toys «скоро»; the sets first', () => {
  const catalog = [...ATELIER_CHOICES, ...choices];
  const tabs = fittingTabs(catalog, { has: () => false, equipped: {} });
  assert.deepEqual(tabs.map((t) => `${t.emoji} ${t.name}`),
    ['✨ Наборы', '🎩 Шапки', '👕 Одежда', '🎭 Костюмы', '👓 Очки', '🎀 Ошейники', '💍 Подвески', '🎒 На спину', '🦮 Поводки', '🧸 Игрушки']);
  assert.deepEqual(new Set(tabs.map((t) => t.id)), new Set(catalog.map((x) => tabOf(x.section))), 'a tab for every section of the catalogue');
  assert.deepEqual(tabs.filter((t) => t.soon).map((t) => t.id), ['toys']);
  assert.ok(tabs.every((t) => !t.dot && !t.count), 'nothing bought, nothing on: no «Моё», no dots');
  assert.equal(SECTIONS.length, 10);
});

// Idea 31 (designer round 10): «🎄 Новый год» and «💎 Драгоценная коллекция» are one tab «✨ Наборы» with two groups in it.
test('«✨ Наборы»: the New Year first, then the jewels; the old keys of both sections lead to it', () => {
  const sets = SECTIONS.find((s) => s.id === 'sets');
  assert.equal(SECTIONS[0], sets, 'the fitting room opens on the sets');
  assert.deepEqual(sets.groups.map((g) => [g.id, `${g.emoji} ${g.name}`]), [['winter', '🎄 Новый год'], ['jewels', '💎 Драгоценная коллекция']]);
  assert.deepEqual([...new Set(ATELIER_CHOICES.map((x) => x.section))], ['winter', 'jewels'], 'every set is in one of the groups, New Year sets first');
  for (const key of ['winter', 'jewels', 'sets']) assert.equal(tabOf(key), 'sets', key);
  assert.equal(tabOf('hats'), 'hats');
  const tabs = fittingTabs([...ATELIER_CHOICES, ...choices], { has: () => false, equipped: {} });
  assert.equal(openTab(undefined, tabs), 'sets');
  assert.equal(openTab('winter', tabs), 'sets', 'a remembered «Новый год» opens the sets');
  assert.equal(openTab('jewels', tabs), 'sets');
  assert.equal(openTab('collars', tabs), 'collars');
  assert.equal(openTab('mine', tabs), 'sets', '«Моё» is gone when nothing is bought');
  // a set on the cat puts the dot on «✨ Наборы»
  for (const body of ['winter_fir', 'jewel_moon']) {
    const worn = fittingTabs(ATELIER_CHOICES, { has: () => true, equipped: { body } });
    assert.deepEqual(worn.filter((t) => t.dot).map((t) => t.id), ['sets'], body);
  }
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
  assert.equal(tabs.length, 11);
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

// Idea 31: the panel of a set or a costume shows «вместо [👕] · скроет [🎩][👓][🎒]» with the pictures of the cat's own things,
// so the toast does not say it a second time.
test('a set or a costume: what it takes the place of and what it hides, in one row; no toast when the panel says it', () => {
  const worn = { back: 'backs_05_02', body: 'clothes_02_03', face: 'glasses_01_01', head: 'hats_02_01' };
  const set = ATELIER_CHOICES.find((x) => x.id === 'winter_cookie');
  assert.deepEqual(swapOf(set, worn), { instead: 'clothes_02_03', hides: ['hats_02_01', 'glasses_01_01', 'backs_05_02'] }, 'the hidden things from the head down');
  assert.equal(tryOn(view({ eq: worn }), set, worn).note, '', 'the panel names the hidden things: no toast');
  assert.equal(tryOn(view({ eq: worn }), set).note, 'Костюм временно закрывает часть аксессуаров.', 'a thing only tried on is hidden: the toast says it');
  const costume = item('costumes_01_01'); // covers the head and the back
  assert.deepEqual(swapOf(costume, worn), { instead: 'clothes_02_03', hides: ['hats_02_01', 'backs_05_02'] });
  assert.equal(tryOn(view({ eq: worn }), costume, worn).note, '');
  assert.deepEqual(swapOf(set, { body: 'clothes_02_03' }), { instead: 'clothes_02_03', hides: [] });
  assert.deepEqual(swapOf(set, { body: 'winter_cookie' }), { instead: null, hides: [] }, 'the set she wears');
  // a thing that is not a costume hides nothing itself: under a costume only «вместо»
  assert.deepEqual(swapOf(item('hats_05_01'), { body: 'costumes_01_01', head: 'hats_02_01', back: 'backs_05_02' }), { instead: 'hats_02_01', hides: [] });
  assert.deepEqual(swapOf(item('toy_05'), worn), { instead: null, hides: [] });
});

// Idea 31: the picture comes close to a hat, glasses, a collar or a pendant; the face stays in the frame. Heroes of the fitting room:
// 393 px wide phone (361×180) and 320 px (288×125), with the chip «👁 видно только вам» in the bottom left corner.
const HEROES = [{ width: 361, height: 180, avoid: { left: 8, top: 152, right: 155, bottom: 172 } }, { width: 288, height: 125, avoid: { left: 8, top: 97, right: 155, bottom: 117 } }];
const onScreen = (z, [x, y]) => [z.x + z.k * x, z.y + z.k * y];
/** A box in the head's units as px of the picture (the way zoomView reads headAnchor: catSVG's viewBox drawn to fit). */
const boxPx = (head, [x0, y0, x1, y1], { width, height }) => {
  const u = Math.min(width / 400, height / 370), h = (head.r / 100) * u, a = ((head.a || 0) * Math.PI) / 180;
  const at = (x, y) => [width / 2 + head.x * u + (x * Math.cos(a) - y * Math.sin(a)) * h, height / 2 + (head.y + 155) * u + (x * Math.sin(a) + y * Math.cos(a)) * h];
  return [at(x0, y0), at(x1, y0), at(x0, y1), at(x1, y1)];
};

test('the picture comes close: ×1,5 to a hat, ×1,8 to glasses, up to ×1,9 to a collar or a pendant; the rest shows the whole cat', () => {
  assert.deepEqual(Object.fromEntries(Object.entries(ZOOM).map(([slot, z]) => [slot, z.max])), { head: 1.5, face: 1.8, neck: 1.9, chest: 1.9 });
  const cat = { breed: 'bengal', stage: 3, equipped: {} };
  for (const { width, height } of HEROES) {
    const hero = { width, height };
    const k = (slot) => zoomView(slot, headAnchor(cat, 'idle'), hero)?.k;
    assert.deepEqual([k('head'), k('face'), k('neck')], [1.5, 1.8, 1.9], `${hero.width}: a grown cat`);
    assert.ok(k('chest') >= 1.8, `${hero.width}: a pendant ×${k('chest')}`);
    for (const slot of ['body', 'back', 'leash', 'toy']) assert.equal(zoomView(slot, headAnchor(cat, 'idle'), hero), null, `${slot}: the whole cat`);
  }
  assert.equal(zoomView('neck', headAnchor(cat, 'idle'), { width: 0, height: 0 }), null, 'not laid out yet: the whole cat');
  const play = headAnchor(cat, 'play');
  assert.ok(play.a > 5, `playing, the head tilts (${play.a}°), and the collar with it: the frame below counts the tilt`);
});

test('close up, the face and the thing stay in the frame, the thing above the chip, for every breed, age and pose', () => {
  for (const breed of Object.keys(BREEDS)) for (const stage of [1, 2, 3, 4]) for (const [pose] of FIT_POSES) for (const hero of HEROES) {
    const head = headAnchor({ breed, stage, equipped: {} }, pose);
    for (const [slot, { box, max }] of Object.entries(ZOOM)) {
      const z = zoomView(slot, head, hero), at = `${breed} ${stage} ${pose} ${hero.width} ${slot}`;
      assert.ok(z && z.k > 1 && z.k <= max, `${at}: ×${z?.k}`);
      for (const part of [box, FACE]) for (const p of boxPx(head, part, hero)) {
        const [x, y] = onScreen(z, p);
        assert.ok(x >= -0.5 && x <= hero.width + 0.5 && y >= -0.5 && y <= hero.height + 0.5, `${at}: ${part} at ${x.toFixed(1)},${y.toFixed(1)}`);
      }
      // the thing is not under the chip «видно только вам»
      const thing = boxPx(head, box, hero).map((p) => onScreen(z, p)), { avoid } = hero;
      const [l, r, t, b] = [Math.min(...thing.map((p) => p[0])), Math.max(...thing.map((p) => p[0])), Math.min(...thing.map((p) => p[1])), Math.max(...thing.map((p) => p[1]))];
      assert.ok(!(r > avoid.left && l < avoid.right && b > avoid.top + 0.5 && t < avoid.bottom), `${at}: under the chip, ${l.toFixed(0)}–${r.toFixed(0)} × ${t.toFixed(0)}–${b.toFixed(0)}`);
    }
  }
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

// Idea 32 (designer 01.01, the owner's softer variant): short of coins, the price on the card is grey, «Купить за …» stays grey,
// and once a fitting the cat asks to play over its picture; a tap on the ask closes the fitting room and opens «Игры».
// A tapping reward says how many purrs are left; a pair is not told to tap «всем чатом».
test('short of coins: only a thing for coins the cat cannot pay; a gift, a reward, a Stars thing are never short', () => {
  const hat = item('hats_02_01');
  assert.equal(hat.currency, 'coins');
  assert.equal(coinsShort(hat, hat.price - 1), true);
  assert.equal(coinsShort(hat, hat.price), false);
  const stars = ATELIER_CHOICES.find((x) => x.currency === 'XTR' && !x.gift);
  assert.equal(coinsShort(stars, 0), false);
  const gift = ATELIER_CHOICES.find((x) => x.gift);
  if (gift) assert.equal(coinsShort(gift, 0), false);
  const reward = item(CLICK_REWARDS[3][0]);
  assert.equal(coinsShort(reward, 0), false, 'a reward is not sold');
  assert.equal(coinsShort(null, 0), false);
});

test('the ask to play: once a fitting, only for a thing the cat cannot pay, gone with another pick', () => {
  assert.equal(PLAY_ASK, 'Мур! Хочу такую 😻 Поиграем?');
  const a = item('hats_02_01'), b = item('hats_02_02');
  let ask = { done: false, for: null };
  ask = playAsk(ask, a, false);
  assert.deepEqual(ask, { done: false, for: null }, 'enough coins: no ask');
  ask = playAsk(ask, a, true);
  assert.deepEqual(ask, { done: true, for: a.id }, 'the first thing short of coins: the cat asks');
  assert.equal(playAsk(ask, a, true).for, a.id, 'the same pick keeps it (a paint after a pose)');
  ask = playAsk(ask, b, true);
  assert.deepEqual(ask, { done: true, for: null }, 'another short thing: no second ask');
  assert.equal(playAsk(ask, a, true).for, null, 'back to the first one: still once');
  assert.equal(playAsk(ask, null, false).for, null);
});

test('a tapping reward: how many purrs are left, in real numbers; a pair hears no «всем чатом»', () => {
  assert.equal(rewardNote(3, 'm', true), '🏆 Награда за 3-й уровень тапов, не продаётся');
  assert.equal(rewardNote(3, 'f', true), '🏆 Награда за 3-й уровень тапов, не продаётся');
  assert.match(rewardNote(3, 'm', false), /Тапайте кота всем чатом!$/, 'a group keeps its line');
  const from = CLICK_LEVELS[2].from;
  assert.equal(rewardStrip(3, { level: 1, total: from - 41010 }), 'ур. 1 → 3 · ещё 41 010 мурр');
  assert.equal(rewardStrip(3, { level: 2, total: from - 5 }), 'ур. 2 → 3 · ещё 5 мурр');
  assert.equal(rewardStrip(3, { level: 3, total: from }), null, 'the level is there: no strip');
  assert.equal(rewardStrip(3, null), null, 'no clicker numbers: no strip');
  assert.equal(REWARD_HINT, 'мурр дают тапы и мини-игры');
});

test('the fitting room draws it: a grey price, the ask over the cat, the strip with its hint; app.js gives «Игры» and the taps', () => {
  const shop = readFileSync(new URL('../public/wardrobe-v2/shop.js', import.meta.url), 'utf8');
  assert.match(shop, /coinsShort\(/);
  assert.match(shop, /\.price\.short\{/, 'a grey price on the card');
  assert.match(shop, /PLAY_ASK/);
  assert.match(shop, /actions\.games/, 'the ask opens «Игры» through the game');
  assert.match(shop, /rewardStrip\(/);
  assert.match(shop, /REWARD_HINT/);
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const preview = app.slice(app.indexOf('previewWardrobe: ()'), app.indexOf('pickChat: (v)'));
  assert.match(preview, /games: \(\) =>/);
  assert.match(preview, /clicker: \(\) =>/);
  assert.match(preview, /pair: inPair\(\)/);
});
