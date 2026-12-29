import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, HOUR } from '../src/config.js';
import { emotionFor } from '../public/cat-live.js';
import { surpriseNews } from '../public/room.js';

function setup() {
  const sent = [];
  const game = new Game(openDb(':memory:'), { notify: (chat, text, opts = {}) => sent.push({ chat, text, opts }), edit: () => {}, react: () => {} });
  game.upsertChat(-1, 'Чат');
  game.touchMember(-1, { id: 1, first_name: 'Маша' });
  game.touchMember(-1, { id: 2, first_name: 'Дима' });
  game.createPet(-1, 1, { name: 'Пельмень' });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
  const surprisedAt = () => game.state(-1, 1).pet.surprise_at;
  return { game, sent, surprisedAt };
}

test('a thing put on surprises the cat: bought (it goes on at once) or worn again; taking it off does not', () => {
  const { game, surprisedAt } = setup();
  assert.equal(surprisedAt(), 0, 'nothing has happened yet');
  const pet = game.getPet(-1);
  pet.coins = 500;
  game.savePet(pet);
  const t0 = Date.now();
  game.buy(-1, 1, 'bow');
  assert.ok(surprisedAt() >= t0, 'a bought thing is put on');

  const reset = () => { const p = game.getPet(-1); p.counters.surpriseAt = 0; game.savePet(p); };
  reset();
  game.equip(-1, 1, 'bow', false);
  assert.equal(surprisedAt(), 0, 'taken off: no surprise');
  game.equip(-1, 2, 'bow', true);
  assert.ok(surprisedAt() >= t0, 'put on again');
  reset();
  game.equip(-1, 2, 'bow', true);
  assert.equal(surprisedAt(), 0, 'it was already on: nothing new');
});

test('a gift she found surprises the cat; an old surprise is no news', () => {
  const { game, sent, surprisedAt } = setup();
  const now = Date.now();
  game.gift(game.getChat(-1), game.getPet(-1), now);
  assert.match(sent.at(-1).text, /подарок/);
  assert.equal(surprisedAt(), now);
  const pet = game.getPet(-1);
  pet.counters.surpriseAt = now - 4 * HOUR;
  game.savePet(pet);
  assert.equal(surprisedAt(), 0, 'hours later the room does not show it');
});

test('surprised: wide eyes for a moment, over every feeling but sleep and care', () => {
  const cat = (over = {}) => ({ mood: 70, hunger: 80, health: 90, clean: 90, surprised: true, ...over });
  assert.equal(emotionFor(cat()), 'surprised');
  for (const over of [{ health: 20 }, { offended: true }, { clean: 10 }, { hunger: 10 }, { mood: 99 }, { want: { kind: 'play' } }]) {
    assert.equal(emotionFor(cat(over)), 'surprised', JSON.stringify(over));
  }
  assert.equal(emotionFor(cat({ sleeping: true })), 'sleep');
  assert.equal(emotionFor(cat(), 'feed'), null, 'a care reaction shows as it is');
  assert.equal(emotionFor(cat({ surprised: false })), null);
});

test('the room shows a surprise once, the first time it sees it, and not to a sleeping cat', () => {
  const box = new Map();
  const store = { getItem: (k) => box.get(k) ?? null, setItem: (k, v) => box.set(k, v) };
  const pet = { id: 7, surprise_at: 1000 };
  assert.equal(surpriseNews({ ...pet, surprise_at: 0 }, store), false, 'nothing happened');
  assert.equal(surpriseNews({ ...pet, sleeping: true }, store), false, 'asleep: she sees it when she wakes up');
  assert.equal(surpriseNews(pet, store), true);
  assert.equal(surpriseNews(pet, store), false, 'once');
  assert.equal(surpriseNews({ ...pet, surprise_at: 2000 }, store), true, 'a new thing, a new surprise');
  assert.equal(surpriseNews({ ...pet, id: 8 }, store), true, 'another cat has its own news');
  const broken = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  assert.equal(surpriseNews({ id: 9, surprise_at: 5 }, broken), true, 'no storage: remembered in memory');
  assert.equal(surpriseNews({ id: 9, surprise_at: 5 }, broken), false);
});
