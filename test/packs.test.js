import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { packErrors, readPacks, packItem, packsScript } from '../src/packs.js';
import { usePacks, packChoices } from '../public/packs.js';
import { takePack } from '../scripts/pack.js';
import { catSVG, POSES } from '../public/cat-live.js';
import { GEAR_FRAME } from '../public/wardrobe-v2/render.js';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';

const PNG = Buffer.from('89504e470d0a1a0a', 'hex');
const thing = (id, group, slot, game = {}) => ({ id, group, title: id, files: [`items/${id}.png`], game: { slot, box: [-73, -156, 146, 104], price: { coins: 30 }, ...game } });
const ITEMS = [
  thing('zz_hat', 'hats', 'head'), thing('zz_glasses', 'glasses', 'face', { box: [-93, -46, 186, 104], price: { stars: 5 } }),
  thing('zz_scarf', 'collars', 'neck', { box: [-67, 58, 134, 74] }), thing('zz_gem', 'jewelry', 'chest', { box: [-43, 76, 86, 74] }),
  { ...thing('zz_shirt', 'clothes', 'body', { box: [-85, -140, 176, 132], sleeves: { color: '#d8343c', trim: '#fff4ea' } }), files: ['items/zz_shirt.png', 'items/zz_cloth.png'] },
  thing('zz_vest', 'clothes', 'body', { box: [-85, -140, 176, 132] }), thing('zz_wings', 'backs', 'back', { box: [-181, -240, 372, 232] }),
  thing('zz_harness', 'leashes', 'leash', { box: [-76, -124, 158, 108] }),
  { ...thing('zz_ball', 'toys', 'toy', { mood: 10, action: 'roll' }) }];
const PACK = { r2up_pack: 1, title: 'Test', author: 'a', items: ITEMS };
const read = () => PNG;
const wearing = (...ids) => Object.fromEntries(ids.map((id) => { const x = ITEMS.find((i) => i.id === id); return [x.game.slot, id]; }));
const use = () => usePacks([{ id: 'zz', items: ITEMS }]);

test('packErrors: a good pack passes, each mistake is named', () => {
  assert.deepEqual(packErrors(PACK, 'zz', read), []);
  const bad = (change, words) => {
    const pack = structuredClone(PACK); change(pack.items[0], pack);
    assert.match(packErrors(pack, 'zz', read).join('\n'), words);
  };
  bad((x) => { x.id = 'hat'; }, /starts with zz_/);
  bad((x, p) => { p.items[1].id = x.id; }, /used twice/);
  bad((x) => { x.game.slot = 'body'; }, /does not belong/);
  bad((x) => { x.game.price = { coins: 31 }; }, /price/);
  bad((x) => { x.game.price = { coins: 30, stars: 5 }; }, /price/);
  bad((x) => { x.price = '30 звёзд'; }, /differ from game\.price/);
  bad((x) => { x.price = '60 монет'; }, /differ from game\.price/);
  bad((x) => { x.game.box = [-73, -1156, 146, 104]; }, /box/);
  bad((x) => { x.files = ['../../secret.png']; }, /files\[0\]/);
  bad((x) => { x.title = '<b>'; }, /title/);
  bad((x) => { x.game.box = [0, 0, 'a', 1]; }, /box/);
  assert.match(packErrors(PACK, 'zz', () => null).join('\n'), /PNG is missing/);
  assert.match(packErrors({}, 'zz', read)[0], /r2up_pack/);
});

test('the packs in the game are right, and the page gets them as a script', () => {
  assert.deepEqual(readPacks().errors, []);
  const sandbox = {}; new Function('globalThis', packsScript([{ id: 'zz', items: [{ ...ITEMS[0], title: '</script>' }] }]))(sandbox);
  assert.equal(sandbox.KOSHKA_PACKS[0].items[0].title, '</script>');
  assert.ok(!packsScript([{ id: 'zz', items: [{ title: '</script>' }] }]).includes('</script'));
});

test('a cat in things of a pack: every slot is drawn, in every pose and age', () => {
  use();
  const outfit = wearing('zz_hat', 'zz_glasses', 'zz_scarf', 'zz_gem', 'zz_shirt', 'zz_wings', 'zz_harness');
  for (const stage of [1, 2, 3, 4]) for (const breed of ['', 'sphynx', 'mainecoon']) for (const pose of POSES) {
    const svg = catSVG({ stage, breed, equipped: outfit }, pose);
    for (const id of Object.values(outfit)) assert.ok(svg.includes(`data-wear="${id}"`), `${id} ${stage} ${breed} ${pose}`);
    assert.ok(!/NaN|undefined/.test(svg), `${stage} ${breed} ${pose}`);
    assert.ok(svg.indexOf('data-part="wdBack"') < svg.indexOf('data-part="body"'), 'wings are behind the body');
    const [, scale] = /<g transform="scale\(([\d.]+)\)">/.exec(svg);
    assert.ok(191 * scale <= GEAR_FRAME.side + 1, 'wings stay in the picture');
  }
  assert.match(catSVG({ stage: 3, equipped: wearing('zz_shirt') }), /zz_cloth\.png[^]*data-part="wdSleeve-1"/);
  assert.doesNotMatch(catSVG({ stage: 3, equipped: wearing('zz_vest') }), /data-part="wdSleeve/);
  assert.match(catSVG({ stage: 3, equipped: wearing('zz_gem') }, 'sleep'), /data-part="chest" visibility="hidden"/);
});

test('a tall backpack makes the cat smaller, so its top stays in the picture', () => {
  use();
  usePacks([{ id: 'zz', items: [{ ...thing('zz_bag', 'backs', 'back', { box: [-130, -290, 260, 270] }) }] }]);
  for (const breed of ['', 'mainecoon']) for (const stage of [1, 2, 3, 4]) {
    const svg = catSVG({ stage, breed, equipped: { back: 'zz_bag' } });
    assert.ok(290 * Number(/<g transform="scale\(([\d.]+)\)">/.exec(svg)[1]) <= GEAR_FRAME.top, `${breed} ${stage}`);
  }
});

test('a kitten wears a smaller hat than an adult', () => {
  use();
  const k = (stage) => Number(/data-wear="zz_hat" transform="[^"]*scale\(([\d.]+)\)/.exec(catSVG({ stage, equipped: wearing('zz_hat') }))?.[1] ?? 1);
  assert.ok(k(1) < k(3));
});

test('buying: coins, a permanent toy, stars only for stars', () => {
  use();
  const game = new Game(openDb(':memory:'));
  game.upsertChat(-1, 'Т'); game.touchMember(-1, { id: 1, first_name: 'А' });
  game.createPet(-1, 1, { name: 'Мурка', look: {} });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
  const pet = game.getPet(-1); pet.coins = 100; game.savePet(pet);
  game.buy(-1, 1, 'zz_hat'); game.buy(-1, 1, 'zz_ball');
  assert.equal(game.getPet(-1).equipped.head, 'zz_hat');
  assert.equal(game.getPet(-1).toys.zz_ball, -1);
  assert.equal(game.getPet(-1).coins, 40);
  game.setToy(-1, 1, 'zz_ball');
  const awake = game.getPet(-1); Object.assign(awake, { sleep_until: 0, energy: 90, mood: 40 }); game.savePet(awake);
  game.act(-1, 1, 'play', { toy: 'zz_ball' });
  assert.ok(game.getPet(-1).mood > 45);
  assert.equal(game.getPet(-1).counters.activeToy, 'zz_ball');
  assert.throws(() => game.buy(-1, 1, 'zz_hat'), /Уже есть/);
  assert.throws(() => game.buy(-1, 1, 'zz_glasses'), /звёзды/);
  assert.throws(() => game.buy(-1, 1, 'zz_none'), /не продаётся/);
  assert.equal(packItem('zz_glasses').price.stars, 5);
  assert.equal(packChoices().length, ITEMS.length);
});

test('takePack: only the picked things, a second pick adds, the old ones stay as they were', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pack-')), from = path.join(tmp, 'from'), into = path.join(tmp, 'packs');
  fs.mkdirSync(path.join(from, 'items'), { recursive: true });
  for (const x of ITEMS) for (const f of x.files) fs.writeFileSync(path.join(from, f), PNG);
  const write = (items) => fs.writeFileSync(path.join(from, 'pack.json'), JSON.stringify({ ...PACK, items }));
  write(ITEMS);
  assert.deepEqual(takePack(from, ['zz_hat'], into).added, ['zz_hat']);
  assert.deepEqual(fs.readdirSync(path.join(into, 'zz/items')), ['zz_hat.png']);
  write(ITEMS.map((x) => ({ ...x, title: 'new' })));
  assert.deepEqual(takePack(from, ['zz_hat', 'zz_shirt'], into).added, ['zz_shirt']);
  const { packs, errors } = readPacks(into);
  assert.deepEqual(errors, []);
  assert.deepEqual(packs[0].items.map((x) => [x.id, x.title]), [['zz_hat', 'zz_hat'], ['zz_shirt', 'new']]);
  assert.throws(() => takePack(from, ['zz_nope'], into), /not in the pack/);
  fs.rmSync(tmp, { recursive: true });
});
