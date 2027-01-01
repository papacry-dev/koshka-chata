import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { ITEMS } from '../public/shared.js';

// The designer's idea 34 (1.01, the owner: «заливай»): the feed said «купил(а) 🎁» and «подарил(а) ⭐ 🎁» for every wardrobe
// thing (the client's ITEMS does not know the V3 wardrobe), while the bot's message in the chat names it. The server now
// gives such a row a label: the thing's emoji and its model's name, without the colour.
const CHAT = -100778;
function setup(gender = 'f') {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  game.upsertChat(CHAT, 'Тестовая группа');
  for (const id of [1, 2]) game.touchMember(CHAT, { id, first_name: id === 1 ? 'Аня' : 'Боря' });
  game.createPet(CHAT, 1, { random: true, gender });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(CHAT, 1 + (i % 2));
  const pet = game.getPet(CHAT);
  pet.gender = gender; pet.coins = 5000; pet.equipped = {};
  game.savePet(pet);
  return game;
}
const row = (game, kind) => game.state(CHAT, 1).feed.find((f) => f.kind === kind);

test('a wardrobe thing bought for coins: the feed row names it, the emoji and the model without the colour', () => {
  const game = setup();
  game.buy(CHAT, 1, 'glasses_01_01'); // «Кругозор · Пломбир»
  const r = row(game, 'buy');
  assert.equal(r.detail, 'glasses_01_01');
  assert.equal(r.label, '👓 Кругозор');
});

test('a Stars gift is named too; a set has no colour, so its whole name stays', () => {
  const game = setup();
  game.logAction(game.getPet(CHAT), 2, 'stars', 'jewel_rose');
  assert.equal(row(game, 'stars').label, '💎 Алмазная роза');
  game.logAction(game.getPet(CHAT), 2, 'stars', 'hats_03_02');
  const hat = game.state(CHAT, 1).feed[0];
  assert.equal(hat.kind, 'stars');
  assert.match(hat.label, /^🎩 [^·]+$/, 'a hat: its emoji and the model name only');
});

test('an old shop thing keeps its emoji from the client (no label), an unknown id stays as it was', () => {
  const game = setup();
  const [id] = Object.entries(ITEMS).find(([, x]) => x.kind === 'food' && x.price?.coins && !x.day);
  game.buy(CHAT, 1, id);
  assert.equal(row(game, 'buy').label, undefined);
  game.logAction(game.getPet(CHAT), 2, 'stars', 'no_such_thing');
  assert.equal(game.state(CHAT, 1).feed[0].label, undefined);
});

test('the app shows the label in the feed and keeps it in one piece', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  for (const kind of ['buy', 'stars', 'play']) assert.match(app, new RegExp(`\\b${kind}: \\(d, f\\) => \`[^\`]*\\$\\{thing\\(d, f\\)\\}`), kind);
  assert.match(app, /FEED_TEXT\[f\.kind\]\?\.\(f\.detail, f\)/, 'the row goes to the text');
  assert.match(app, /const thing = \(d, f\) => \(f\?\.label \? `<span class="thing">\$\{esc\(f\.label\)\}<\/span>`/, 'escaped, in a span');
  const css = readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  assert.match(css, /\.feed \.thing \{ white-space: nowrap; \}/);
});
