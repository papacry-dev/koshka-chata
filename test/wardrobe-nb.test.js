import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { BREEDS } from '../public/shared.js';
import { catSVG, POSES } from '../public/cat-live.js';
import { floorToyId } from '../public/wardrobe-v2/toy-scene.js';
import { NB_TOY_IDS, isNb } from '../public/wardrobe-nb/art.js';
import { NB_ITEMS } from '../src/wardrobe-nb.js';
import { stickerSVG } from '../src/scene.js';
import { renderRGBA, renderSticker } from '../src/picture.js';

const CHAT = -100999;
const withDev = (on, fn) => { const was = config.dev; config.dev = on; try { return fn(); } finally { config.dev = was; } };
function setup() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  game.upsertChat(CHAT, 'Тест');
  for (const id of [1, 2]) game.touchMember(CHAT, { id, first_name: `Игрок ${id}` });
  game.createPet(CHAT, 1, { random: true, gender: 'f' });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(CHAT, 1 + (i % 2));
  const pet = game.getPet(CHAT);
  pet.coins = 1000; pet.energy = 100; pet.equipped = {};
  game.savePet(pet);
  return game;
}
const SET = { head: 'nb_hats_31', neck: 'nb_collars_31', chest: 'nb_jewelry_31', face: 'nb_glasses_31', body: 'nb_costumes_31', leash: 'nb_leashes_31', back: 'nb_backs_31' };

test('nb: every breed, stage and pose shows all seven things; the one-piece suit stays under both paws', () => {
  for (const breed of Object.keys(BREEDS)) for (let stage = 1; stage <= 4; stage++) for (const pose of POSES) {
    const svg = catSVG({ breed, stage, equipped: SET }, pose, 'nb');
    assert.equal((svg.match(/data-wear="nb_/g) || []).length, 7);
    assert.ok(!/NaN|Infinity|undefined|#@/.test(svg));
    const suit = svg.indexOf('data-wear="nb_costumes_31"');
    assert.ok(suit < svg.indexOf('data-part="leg-1"') && suit < svg.indexOf('data-part="leg1"'), pose);
    assert.match(svg, /data-part="bib"[^>]*visibility="hidden"/);
  }
});

test('nb: a wrong slot, a made-up id and an inherited key are not things', () => {
  assert.ok(isNb('nb_hats_01', 'head') && !isNb('nb_hats_01', 'body'));
  for (const id of ['nb_hats_41', 'nb_hats_00', 'constructor', 'nb_hats_01"><script>', null, 7]) {
    assert.ok(!isNb(id));
    assert.ok(!catSVG({ equipped: { head: id } }).includes('data-wear='));
  }
});

test('nb: pictures sent to the chat contain the thing itself', async (t) => {
  const pet = { stage: 3, health: 90, mood: 80, hunger: 80, look: {}, equipped: { body: 'nb_clothes_03' } };
  const dressed = await renderRGBA(catSVG(pet, 'idle'));
  if (!dressed) return t.skip('no resvg');
  const bare = await renderRGBA(catSVG({ ...pet, equipped: {} }, 'idle'));
  const red = ({ pixels }) => { let n = 0; for (let i = 0; i < pixels.length; i += 4) if (pixels[i] > 170 && pixels[i + 1] < 70 && pixels[i + 2] < 80 && pixels[i + 3] > 200) n++; return n; };
  assert.ok(red(dressed) > red(bare) + 2000, `${red(dressed)} vs ${red(bare)}`);
  assert.ok((await renderSticker(stickerSVG(pet))).length > 1000);
});

test('nb: coins and stars, a V3 costume covers the hat, WARDROBE_NB=0 stops sales and keeps bought things', () => withDev(false, () => {
  const game = setup();
  game.buy(CHAT, 1, 'nb_hats_01');
  assert.equal(game.getPet(CHAT).coins, 970);
  assert.equal(game.getPet(CHAT).equipped.head, 'nb_hats_01');
  assert.throws(() => game.buy(CHAT, 1, 'nb_hats_01'), /Уже есть/);
  assert.throws(() => game.buy(CHAT, 1, 'nb_hats_31'), /звёзды/);
  const p = game.createPurchase(CHAT, 1, 'nb_hats_31');
  assert.equal(p.amount, 99);
  assert.equal(game.checkPurchase(p.id, 1, 99), null);
  const pet = game.getPet(CHAT);
  pet.equipped = { body: 'costumes_01_01' }; game.savePet(pet);
  assert.throws(() => game.buy(CHAT, 1, 'nb_hats_02'), /Костюм закрывает/);
  assert.throws(() => game.equip(CHAT, 1, 'nb_hats_01', true), /Костюм закрывает/);
  const bare = game.getPet(CHAT);
  bare.equipped = {}; game.savePet(bare);
  process.env.WARDROBE_NB = '0';
  try {
    assert.throws(() => game.buy(CHAT, 1, 'nb_glasses_01'), /Скоро/);
    game.equip(CHAT, 1, 'nb_hats_01', true);
  } finally { delete process.env.WARDROBE_NB; }
}));

test('nb: a toy is bought once, lasts forever and lies at the paws', () => withDev(false, () => {
  const game = setup();
  game.buy(CHAT, 1, 'nb_toy_01');
  assert.throws(() => game.buy(CHAT, 1, 'nb_toy_01'), /Уже есть/);
  game.act(CHAT, 1, 'play', { toy: 'nb_toy_01' });
  const pet = game.getPet(CHAT);
  assert.equal(pet.toys.nb_toy_01, -1);
  assert.equal(floorToyId({ toys: pet.toys, activeToy: pet.counters.activeToy }, 'idle'), 'nb_toy_01');
  assert.equal(NB_TOY_IDS.length, 50);
  for (const id of NB_TOY_IDS) assert.ok(NB_ITEMS[id], id);
}));
