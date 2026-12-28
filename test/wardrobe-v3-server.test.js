import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { V3_ITEMS } from '../src/wardrobe-v3.js';

const CHAT = -100888;
function setup({ gender = 'f', dev = true, db = openDb(':memory:') } = {}) {
  const game = new Game(db, { notify: () => {}, edit: () => {}, react: () => {} });
  game.upsertChat(CHAT, 'Тест');
  for (const id of [1, 2]) game.touchMember(CHAT, { id, first_name: `Игрок ${id}` });
  game.createPet(CHAT, 1, { random: true, gender });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(CHAT, 1 + (i % 2));
  const pet = game.getPet(CHAT);
  pet.gender = gender; pet.coins = 1000; pet.energy = 100; pet.equipped = {};
  game.savePet(pet);
  return { game, db };
}
const withDev = (on, fn) => { const was = config.dev; config.dev = on; try { return fn(); } finally { config.dev = was; } };

test('the V3 catalogue: 960 wearables + 50 toys, nothing published, test prices only', () => {
  const all = Object.entries(V3_ITEMS);
  assert.equal(all.length, 1010);
  assert.equal(all.filter(([, x]) => x.kind === 'wear').length, 960);
  assert.equal(all.filter(([, x]) => x.kind === 'toy').length, 50);
  for (const [id, x] of all) {
    assert.equal(x.published, false, id);
    if (x.kind === 'wear') assert.ok([30, 60, 100, 180].includes(x.price.coins) || [5, 15, 29, 59, 99].includes(x.price.stars), id);
  }
  const wear = all.filter(([, x]) => x.kind === 'wear');
  assert.equal(wear.filter(([, x]) => x.price.coins).length, 160);
  assert.equal(wear.filter(([, x]) => x.gender === 'm').length, 96);
  assert.equal(wear.filter(([, x]) => x.gender === 'f').length, 96);
});

test('DEV: buying a V3 shirt takes the coins once and puts it on; a double tap does not charge twice', () => withDev(true, () => {
  const { game } = setup();
  game.buy(CHAT, 1, 'clothes_01_01');
  assert.throws(() => game.buy(CHAT, 2, 'clothes_01_01'), /Уже есть/);
  const pet = game.getPet(CHAT);
  assert.equal(pet.coins, 1000 - 30);
  assert.equal(pet.equipped.body, 'clothes_01_01');
  game.equip(CHAT, 1, 'clothes_01_01', false);
  assert.equal(game.getPet(CHAT).equipped.body, undefined);
}));

test('a male-only thing is refused to a female cat on the server, for buying and for wearing', () => withDev(true, () => {
  const { game } = setup({ gender: 'f' });
  assert.throws(() => game.buy(CHAT, 1, 'clothes_01_02'), /только для котов/);
  const pet = game.getPet(CHAT);
  pet.items.push('clothes_01_02'); game.savePet(pet);
  assert.throws(() => game.equip(CHAT, 1, 'clothes_01_02', true), /только для котов/);
  const tom = setup({ gender: 'm' }).game;
  tom.buy(CHAT, 1, 'clothes_01_02');
  assert.equal(tom.getPet(CHAT).equipped.body, 'clothes_01_02');
}));

test('a costume hides the hat but keeps it: taking the costume off brings the hat back; a covered slot cannot be bought', () => withDev(true, () => {
  const { game } = setup();
  game.buy(CHAT, 1, 'hats_01_01');
  game.buy(CHAT, 1, 'costumes_01_01');
  assert.ok(V3_ITEMS.costumes_01_01.covers.includes('head'));
  let pet = game.getPet(CHAT);
  assert.equal(pet.equipped.head, 'hats_01_01', 'still stored under the costume');
  assert.throws(() => game.buy(CHAT, 1, 'hats_01_03'), /Костюм закрывает/);
  assert.throws(() => game.equip(CHAT, 1, 'hats_01_01', true), /Костюм закрывает/);
  game.equip(CHAT, 1, 'costumes_01_01', false);
  pet = game.getPet(CHAT);
  assert.equal(pet.equipped.body, undefined);
  assert.equal(pet.equipped.head, 'hats_01_01');
}));

test('WARDROBE_V3=0 stops V3 sales outside DEV, but a thing already given can still be worn', () => {
  const { game } = withDev(true, () => setup());
  process.env.WARDROBE_V3 = '0';
  try {
    withDev(false, () => {
      assert.throws(() => game.buy(CHAT, 1, 'clothes_01_01'), /Скоро в продаже/);
      assert.throws(() => game.createPurchase(CHAT, 1, 'clothes_05_01'), /Скоро в продаже/);
      const pet = game.getPet(CHAT);
      pet.items.push('clothes_01_01'); game.savePet(pet);
      game.equip(CHAT, 1, 'clothes_01_01', true);
      assert.equal(game.getPet(CHAT).equipped.body, 'clothes_01_01');
    });
  } finally { delete process.env.WARDROBE_V3; }
  withDev(false, () => { game.buy(CHAT, 1, 'clothes_02_01'); assert.equal(game.getPet(CHAT).equipped.body, 'clothes_02_01', 'on sale for everyone by default'); });
});

test('things bought in the old wardrobe become the same V3 things once, fitting the cat', async () => {
  const { fromOldWardrobe } = await import('../src/wardrobe-v3.js');
  assert.equal(fromOldWardrobe('w_hats_03_2', 'f'), 'hats_03_02');
  assert.equal(fromOldWardrobe('w_clothes_01_2', 'm'), 'clothes_01_02');
  assert.notEqual(fromOldWardrobe('w_clothes_01_2', 'f'), 'clothes_01_02', 'that colour is for toms only');
  assert.equal(V3_ITEMS[fromOldWardrobe('w_clothes_01_2', 'f')].gender, 'any');
  assert.equal(fromOldWardrobe('bow', 'f'), null);
  const fs = await import('node:fs'), os = await import('node:os'), path = await import('node:path');
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wd3-')), 'game.db');
  const first = openDb(file);
  first.exec(`DELETE FROM kv WHERE k = 'wardrobe_v3_ids'`);
  const { game } = setup({ db: first });
  const pet = game.getPet(CHAT);
  pet.items = ['bow', 'w_clothes_01_2', 'w_hats_03_2']; pet.equipped = { body: 'w_clothes_01_2', head: 'bow' };
  game.savePet(pet);
  first.prepare(`INSERT INTO purchases (id, chat_id, user_id, item, stars, created_at) VALUES ('pold', ?, 1, 'w_clothes_05_1', 5, 0)`).run(CHAT);
  first.close();
  const db = openDb(file);
  const moved = new Game(db, { notify: () => {}, edit: () => {}, react: () => {} }).getPet(CHAT);
  const shirt = fromOldWardrobe('w_clothes_01_2', 'f');
  assert.deepEqual(moved.items, ['bow', shirt, 'hats_03_02']);
  assert.deepEqual(moved.equipped, { body: shirt, head: 'bow' });
  assert.equal(db.prepare(`SELECT item FROM purchases WHERE id = 'pold'`).get().item, 'clothes_05_01');
});

test('Stars: a repeated payment event, a wrong amount or payer, and another cat in the chat never grant twice or to the wrong cat', () => withDev(true, () => {
  const { game, db } = setup();
  const p = game.createPurchase(CHAT, 1, 'clothes_05_01');
  assert.equal(p.amount, 5);
  assert.ok(game.completePurchase(p.id, 'c1', 1, 5).got);
  assert.deepEqual(game.completePurchase(p.id, 'c1', 1, 5), { already: true });
  assert.equal(game.getPet(CHAT).items.filter((x) => x === 'clothes_05_01').length, 1);

  const wrong = game.createPurchase(CHAT, 1, 'clothes_06_01');
  assert.equal(game.completePurchase(wrong.id, 'c2', 1, wrong.amount + 1).review, 'mismatch');
  assert.ok(!game.getPet(CHAT).items.includes('clothes_06_01'));
  const other = game.createPurchase(CHAT, 1, 'clothes_06_01');
  assert.equal(game.completePurchase(other.id, 'c3', 2, other.amount).review, 'mismatch');

  const late = game.createPurchase(CHAT, 1, 'clothes_07_01');
  db.prepare(`UPDATE pets SET status = 'gone' WHERE chat_id = ?`).run(CHAT);
  game.createPet(CHAT, 2, { random: true });
  assert.equal(game.completePurchase(late.id, 'c4', 1, late.amount).review, 'pet');
  assert.equal(db.prepare('SELECT status, charge_id FROM purchases WHERE id = ?').get(late.id).status, 'review', 'kept for a refund');
}));

test('V3 toys: the chosen toy is played with, stays (permanent) and survives a restart', () => withDev(true, () => {
  const { game, db } = setup();
  const pet = game.getPet(CHAT);
  game.grant(pet, 'toy_07'); game.savePet(pet);
  assert.equal(game.getPet(CHAT).toys.toy_07, -1);
  assert.throws(() => game.setToy(CHAT, 1, 'toy_08'), /нет/);
  game.setToy(CHAT, 1, 'toy_07');
  const mood = game.getPet(CHAT).mood;
  game.act(CHAT, 1, 'play', { toy: 'toy_07' });
  assert.ok(game.getPet(CHAT).mood >= Math.min(100, mood));
  assert.equal(game.getPet(CHAT).toys.toy_07, -1);
  const again = new Game(db, { notify: () => {}, edit: () => {}, react: () => {} });
  assert.equal(again.state(CHAT, 1).pet.activeToy, 'toy_07');
  again.setToy(CHAT, 1, 'paper');
  assert.equal(again.state(CHAT, 1).pet.activeToy, null);
}));
