import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, DAY } from '../src/config.js';
import { ITEMS } from '../public/shared.js';
import { catSVG } from '../public/cat-live.js';
import * as wardrobe from '../public/wardrobe.js';
import { checkWardrobe } from '../scripts/check.js';

const { SECTIONS, SECTION_MODELS, PRICES, WARDROBE, buildWardrobe, wardrobeId, parseWardrobeId, wardrobeSVG } = wardrobe;
const pal = (n) => ({ name: { m: `цвет${n}`, f: `цвет${n}а`, n: `цвет${n}о`, pl: `цвет${n}ы` }, base: '#111', light: '#222', dark: '#333', ink: '#444', accent: '#555', accentInk: '#666' });
const fake = (name, over = {}) => ({ name, gender: 'm', colors: [1, 2, 3, 4, 5].map(pal), draw: (c, u) => `<g id="${u}x" fill="${c.base}"/>`, ...over });
const full = () => Object.fromEntries(Object.keys(SECTIONS).map((s) => [s, Array.from({ length: 24 }, (_, i) => fake(`${s}${i + 1}`))]));

test('wardrobe ids: 960 when every model exists, stable, models × colours while art is missing', () => {
  const all = buildWardrobe(full());
  const ids = Object.keys(all);
  assert.equal(ids.length, 960);
  const expected = Object.keys(SECTIONS).flatMap((s) => Array.from({ length: 24 }, (_, i) => [1, 2, 3, 4, 5].map((c) => `w_${s}_${String(i + 1).padStart(2, '0')}_${c}`)).flat());
  assert.deepEqual(ids.sort(), expected.sort());
  assert.deepEqual(buildWardrobe(full()), all, 'the same art gives the same ids');
  assert.equal(all.w_hats_03_2.name, 'hats3 · цвет2');
  assert.deepEqual(parseWardrobeId('w_hats_03_2'), { section: 'hats', model: 3, color: 2 });
  for (const bad of ['w_hats_3_2', 'w_nope_01_1', 'bow', '', undefined, 'w_hats_01_1"><script>']) assert.equal(parseWardrobeId(bad), null, bad);

  // art in progress: fewer models, a broken entry does not shift the ids after it
  const some = buildWardrobe({ clothes: [fake('a'), null, fake('c', { gender: 'f' })], hats: [fake('h', { colors: [pal(1), pal(2)] })] });
  assert.deepEqual(Object.keys(some).sort(), ['w_clothes_01_1', 'w_clothes_01_2', 'w_clothes_01_3', 'w_clothes_01_4', 'w_clothes_01_5',
    'w_clothes_03_1', 'w_clothes_03_2', 'w_clothes_03_3', 'w_clothes_03_4', 'w_clothes_03_5', 'w_hats_01_1', 'w_hats_01_2']);
  assert.equal(some.w_clothes_03_1.name, 'c · цвет1а', 'colour agrees with the gender of the model');
  assert.deepEqual(buildWardrobe({}), {});

  // the real art: every model × colour, all in ITEMS
  const count = Object.values(SECTION_MODELS).reduce((n, list) => n + list.reduce((k, m) => k + Math.min(5, m.colors.length), 0), 0);
  assert.equal(Object.keys(WARDROBE).length, count);
  for (const [id, it] of Object.entries(WARDROBE)) assert.equal(ITEMS[id], it, id);
});

test('wardrobe prices: models 01–04 for coins, then five tiers of stars', () => {
  assert.deepEqual(PRICES.slice(0, 4), [{ coins: 30 }, { coins: 60 }, { coins: 100 }, { coins: 180 }]);
  assert.deepEqual(PRICES.slice(4).map((p) => p.stars), [5, 5, 5, 5, 15, 15, 15, 15, 29, 29, 29, 29, 59, 59, 59, 59, 99, 99, 99, 99]);
  const all = buildWardrobe(full());
  for (const s of Object.keys(SECTIONS)) {
    for (let n = 1; n <= 24; n++) for (let c = 1; c <= 5; c++) assert.deepEqual(all[wardrobeId(s, n, c)].price, PRICES[n - 1]);
  }
  assert.equal(all.w_costumes_01_1.rarity, 'uncommon');
  assert.equal(all.w_costumes_24_5.rarity, 'legendary');
  assert.equal(all.w_clothes_01_1.slot, all.w_costumes_01_1.slot, 'clothes and costumes share a slot');
});

function setup() {
  const game = new Game(openDb(':memory:'), { notify: (c, t, o = {}) => o.onSent?.(1, c), edit: () => {}, react: () => {} });
  game.upsertChat(-1, 'A');
  game.touchMember(-1, { id: 1, first_name: 'Маша' });
  game.touchMember(-1, { id: 2, first_name: 'Дима' });
  game.createPet(-1, 1, { name: 'Пельмень', look: { fur: '#f39a4c' } });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
  const pet = game.getPet(-1);
  pet.coins = 1000;
  game.savePet(pet);
  game.db.prepare('UPDATE pets SET hatched_at = ? WHERE chat_id = -1').run(Date.now() - 60 * DAY);
  return game;
}
/** Shop items as if all art were done and no model a draft; ITEMS is restored afterwards. */
function withFullWardrobe(fn) {
  const saved = Object.fromEntries(Object.keys(ITEMS).filter((id) => id.startsWith('w_')).map((id) => [id, ITEMS[id]]));
  Object.assign(ITEMS, buildWardrobe(full()));
  try { return fn(); } finally {
    for (const id of Object.keys(ITEMS)) if (id.startsWith('w_')) delete ITEMS[id];
    Object.assign(ITEMS, saved);
  }
}

test('wardrobe shop: buy for coins and stars, clothes and costumes replace each other, slots are independent', () => withFullWardrobe(() => {
  const game = setup();
  game.buy(-1, 1, 'w_clothes_02_3');
  let pet = game.getPet(-1);
  assert.equal(pet.coins, 1000 - 60);
  assert.equal(pet.equipped.body, 'w_clothes_02_3', 'a bought thing is put on');
  assert.throws(() => game.buy(-1, 1, 'w_clothes_02_3'), /Уже есть/);
  assert.throws(() => game.buy(-1, 1, 'w_clothes_05_1'), /звёзды/);

  game.buy(-1, 1, 'w_costumes_01_1');
  assert.equal(game.getPet(-1).equipped.body, 'w_costumes_01_1', 'a costume takes the clothes off');
  game.equip(-1, 1, 'w_clothes_02_3', true);
  assert.equal(game.getPet(-1).equipped.body, 'w_clothes_02_3', 'and the clothes take the costume off');
  game.equip(-1, 1, 'w_costumes_01_1', false);
  assert.equal(game.getPet(-1).equipped.body, 'w_clothes_02_3', 'taking off what is not worn changes nothing');

  for (const id of ['w_hats_01_1', 'w_glasses_01_1', 'w_jewelry_01_1', 'w_collars_01_1', 'w_leashes_01_1', 'w_backs_01_1', 'bow']) game.buy(-1, 1, id);
  pet = game.getPet(-1);
  assert.deepEqual(pet.equipped, { body: 'w_clothes_02_3', head: 'bow', face: 'w_glasses_01_1', chest: 'w_jewelry_01_1', neck: 'w_collars_01_1', leash: 'w_leashes_01_1', back: 'w_backs_01_1' });
  game.equip(-1, 1, 'w_hats_01_1', true);
  assert.equal(game.getPet(-1).equipped.head, 'w_hats_01_1', 'old and new hats share the head');
  assert.throws(() => game.equip(-1, 1, 'w_hats_02_1', true), /Сначала купите/);

  const p = game.createPurchase(-1, 2, 'w_backs_24_5');
  assert.equal(p.amount, 99);
  assert.ok(p.title.length <= 32);
  assert.equal(game.checkPurchase(p.id, 2, p.amount), null);
  game.completePurchase(p.id, 'ch1', 2, p.amount);
  pet = game.getPet(-1);
  assert.ok(pet.items.includes('w_backs_24_5'));
  assert.equal(pet.equipped.back, 'w_backs_24_5');
}));

test('a placeholder (draft) is not for sale outside DEV', () => {
  const draft = Object.keys(WARDROBE).find((id) => WARDROBE[id].draft && WARDROBE[id].price.coins);
  if (!draft) return; // all art is done
  const game = setup();
  const dev = config.dev;
  try {
    config.dev = false;
    assert.throws(() => game.buy(-1, 1, draft), /Скоро/);
    config.dev = true;
    game.buy(-1, 1, draft);
    assert.ok(game.getPet(-1).items.includes(draft));
  } finally { config.dev = dev; }
});

test('every wardrobe drawing is a string and shows on the cat in every pose', () => {
  const pet = { look: { fur: '#f39a4c', pattern: 'tabby' }, stage: 3 };
  for (const [id, it] of Object.entries(WARDROBE)) {
    const svg = wardrobeSVG(id, 'u-');
    assert.equal(typeof svg, 'string');
    assert.ok(svg.length > 20, id);
    const cat = catSVG({ ...pet, equipped: { [it.slot]: id } }, 'idle', 't');
    assert.ok(cat.includes(wardrobeSVG(id, `cat-t-w${it.slot === 'head' ? 'h' : it.slot === 'face' ? 'f' : it.slot === 'neck' ? 'n' : it.slot.slice(0, 2)}`)), id);
  }
  const all = Object.fromEntries(Object.values(SECTIONS).map(({ slot }) => [slot, Object.keys(WARDROBE).find((id) => WARDROBE[id].slot === slot)]));
  for (const stage of [1, 2, 3, 4]) for (const pose of ['idle', 'sleep', 'eat', 'want', 'play', 'pet', 'litter', 'sad']) {
    const svg = catSVG({ ...pet, stage, equipped: all }, pose, 'x');
    assert.doesNotMatch(svg, /NaN|undefined/);
    for (const part of ['wear-back', 'wear-body', 'wear-leash', 'wear-chest']) assert.match(svg, new RegExp(`data-part="${part}" transform="`), part);
  }
});

test('an unknown or broken wardrobe id does not break the cat', () => {
  const pet = { look: { fur: '#9a9a9a' } };
  const plain = catSVG({ ...pet, equipped: {} });
  const odd = { head: 'w_hats_99_9', face: 'w_nope_01_1', neck: 'w_collars_01_7', body: 'w_clothes_24_5', chest: '"><script>', back: null, leash: 42 };
  if (!SECTION_MODELS.clothes[23]) assert.equal(catSVG({ ...pet, equipped: odd }), plain);
  assert.doesNotThrow(() => catSVG({ ...pet, equipped: odd }, 'sleep'));
  assert.ok(!catSVG({ ...pet, equipped: odd }).includes('<script'));
  assert.equal(wardrobeSVG('w_hats_99_9'), '');
});

test('npm run check: the real art passes, a broken model is reported, missing art is only a note', () => {
  const real = checkWardrobe(wardrobe);
  assert.deepEqual(real.errors, []);
  const models = {
    ...Object.fromEntries(Object.keys(SECTIONS).map((s) => [s, []])),
    hats: [
      fake('ok'),
      fake('few colours', { colors: [pal(1)] }),
      fake('throws', { draw: () => { throw new Error('boom'); } }),
      fake('stranger id', { draw: (c) => '<g id="mine"/><rect fill="url(#other)"/>' }),
      fake('bad gender', { gender: 'x' }),
    ],
  };
  const mock = { ...wardrobe, SECTION_MODELS: models, wardrobeSVG: (id, uid) => { const w = parseWardrobeId(id); return models[w.section][w.model - 1].draw(models[w.section][w.model - 1].colors[w.color - 1], uid); } };
  const { errors, notes } = checkWardrobe(mock);
  const has = (re) => assert.ok(errors.some((e) => re.test(e)), `${re} in\n${errors.join('\n')}`);
  has(/MODELS\[1\].*exactly 5 colours, has 1/);
  has(/MODELS\[2\].*draw throws: boom/);
  has(/MODELS\[3\].*id «mine» must start with uid/);
  has(/MODELS\[3\].*refers to #other/);
  has(/MODELS\[4\].*gender/);
  assert.ok(!errors.some((e) => /MODELS\[0\]/.test(e)));
  assert.ok(notes.some((n) => /^hats: 5\/24 models, 19 missing/.test(n)));
  assert.ok(notes.some((n) => /^clothes: 0\/24 models, 24 missing/.test(n)));
});
