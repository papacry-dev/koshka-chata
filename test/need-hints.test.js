// The rings under the room (Сытость … Здоровье) open how to raise each (the owner, 1.01: «можно было нажимать и узнавать, как это
// поправить… не могу понять, как поправить ему здоровье»). What the hints promise is held to what the game does.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, HOUR } from '../src/config.js';
import { LIMITS, g } from '../public/shared.js';
import { NEEDS, CARE_NUMBERS, needSheet } from '../public/needs.js';

const MIN = 60e3;
const read = (file) => fs.readFileSync(new URL(`../public/${file}`, import.meta.url), 'utf8');
// inline tags glue, blocks part: «<b>+2 в час</b>, пока» reads «+2 в час, пока»
const words = (html) => html.replace(/<\/?(?:b|i|span)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const cat = (over = {}) => ({ name: 'Пельмень', gender: 'm', hunger: 50, mood: 50, clean: 50, energy: 50, health: 50, sleeping: false, ...over });
const limits = (over = {}) => ({ ...LIMITS, games: 6, ...over });
const sheet = (key, pet = {}, lim = {}, pair = false) => g(pet.gender || 'm', needSheet(key, { pet: cat(pet), lim: limits(lim), pair }));

function world() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {}, remove: () => {} });
  game.upsertChat(-1, 'Чат');
  for (const [id, first_name] of [[1, 'Маша'], [2, 'Дима'], [3, 'Оля']]) game.touchMember(-1, { id, first_name });
  game.createPet(-1, 1, { name: 'Пельмень' });
  for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(-1, i);
  return game;
}
/** The cat's health after `ms` of the game's clock from the given needs (no fountain). */
function healthAfter(needs, ms) {
  const game = world();
  const now = Date.now();
  const pet = game.getPet(-1);
  Object.assign(pet, { hunger: 90, mood: 90, clean: 90, energy: 90, health: 50, sleep_until: 0, items: [], ...needs, updated_at: now - ms });
  game.applyDecay(pet, now);
  return pet.health;
}

test('each of the five rings opens what raises it (+) and what lowers it (−), for a tom and a she-cat', () => {
  assert.deepEqual(NEEDS.map(([k]) => k), ['hunger', 'mood', 'clean', 'energy', 'health']);
  for (const [key, emoji, name] of NEEDS) for (const gender of ['m', 'f']) {
    const html = sheet(key, { gender });
    const text = words(html);
    assert.ok(text.startsWith(`${emoji} ${name} 50 из 100`), `${key}: the ring, the name and the value first: ${text.slice(0, 40)}`);
    assert.match(html, /class="plus"/, `${key}: what raises it`);
    assert.match(html, /class="minus"/, `${key}: what lowers it`);
    assert.doesNotMatch(text, /[{}|]/, `${key} ${gender}: every form opened`);
    assert.doesNotMatch(text, /[A-Za-z]/, `${key}: no Latin in the words`);
  }
  assert.match(sheet('energy', { gender: 'f' }), /кошка спит сама/);
  assert.match(sheet('energy', { gender: 'm' }), /кот спит сам,/);
  assert.equal(needSheet('weight', { pet: cat(), lim: limits(), pair: false }), '', 'an unknown ring opens nothing');
});

test('health: the medicine and its number, or why not now; a pair asks the other half', () => {
  const ill = sheet('health', { health: 5 }, { heal: 1 }, true);
  assert.match(ill, /data-do="act:heal"[^>]*>💊 Дать лекарство</);
  assert.match(words(ill), new RegExp(`Лекарство: \\+${CARE_NUMBERS.heal}`));
  assert.match(words(ill), new RegExp(`\\+${CARE_NUMBERS.regen} в час, пока сытость, настроение и лоток выше ${CARE_NUMBERS.wellAbove}`));
  assert.match(words(ill), new RegExp(`лоток ниже ${CARE_NUMBERS.sickBelow}`));
  assert.match(words(ill), /половинку/);
  assert.match(words(sheet('health', { health: 5 }, { heal: 1 }, false)), /других в чате/);

  const given = sheet('health', { health: 5 }, { heal: 0 }, true);
  assert.doesNotMatch(given, /data-do="act:heal"/, 'my medicine for today is given');
  assert.match(words(given), /уже дал\(а\).*половинку/);

  const well = sheet('health', { health: CARE_NUMBERS.healBelow }, { heal: 1 });
  assert.doesNotMatch(well, /data-do="act:heal"/, 'a well cat takes no medicine (the game refuses it)');
  assert.match(words(well), /Здоров/);
});

test('the care button of each ring, and none when it cannot be done now', () => {
  assert.match(sheet('hunger'), /data-do="act:feed"[^>]*>🍗 Покормить</);
  assert.doesNotMatch(sheet('hunger', { sleeping: true }), /data-do=/, 'a sleeping cat is not fed');
  assert.match(words(sheet('hunger', { sleeping: true })), /Спит/);
  assert.doesNotMatch(sheet('hunger', {}, { feed: 0 }), /data-do="act:feed"/);
  assert.match(words(sheet('hunger', {}, { feed: 0 })), /завтра/);
  assert.match(words(sheet('hunger')), new RegExp(`${LIMITS.feed} раз в день`));

  const mood = sheet('mood');
  assert.match(mood, /data-do="act:pet"[^>]*>🤲 Погладить</);
  assert.match(mood, /data-do="restGames"[^>]*>🎮 Мини-игры</);
  assert.match(words(mood), new RegExp(`${LIMITS.pet} раз в день`));
  assert.doesNotMatch(sheet('mood', {}, { pet: 0 }), /act:pet/);

  assert.match(sheet('clean', { clean: 40 }), /data-do="act:litter"[^>]*>🧹 Убрать лоток</);
  assert.doesNotMatch(sheet('clean', { clean: 90 }), /data-do=/, 'the game says the tray is clean already');
  assert.doesNotMatch(sheet('energy'), /data-do=/, 'energy comes back in sleep: nothing to press');
});

test('the numbers the hints say are what the game does', () => {
  const { heal, healBelow, sickBelow, wellAbove, regen } = CARE_NUMBERS;
  const game = world();
  let pet = game.getPet(-1);
  Object.assign(pet, { health: healBelow - 1 }); game.savePet(pet);
  game.act(-1, 1, 'heal');
  assert.equal(Math.round(game.getPet(-1).health), Math.min(100, healBelow - 1 + heal), `💊 gives +${heal}`);
  assert.equal(LIMITS.heal, 1, 'the hint says «одно в день»');
  pet = game.getPet(-1);
  Object.assign(pet, { health: 30 }); game.savePet(pet);
  assert.throws(() => game.act(-1, 1, 'heal'), /лимит/, 'one medicine a day for each');
  game.act(-1, 2, 'heal');
  assert.equal(Math.round(game.getPet(-1).health), 30 + heal, 'another one can');
  pet = game.getPet(-1);
  Object.assign(pet, { health: healBelow }); game.savePet(pet);
  assert.throws(() => game.act(-1, 3, 'heal'), /здоров/, `from ${healBelow} the cat is well`);

  assert.equal(Math.round(healthAfter({}, HOUR)), 50 + regen, `+${regen} an hour when all is fine`);
  assert.ok(healthAfter({ hunger: wellAbove + 0.5 }, MIN) > 50, `just above ${wellAbove}: health grows`);
  assert.equal(healthAfter({ hunger: wellAbove }, MIN), 50, `at ${wellAbove} it does not grow yet`);
  assert.equal(healthAfter({ hunger: sickBelow + 0.5 }, MIN), 50, `at ${sickBelow} and a bit it does not fall yet`);
  for (const need of ['hunger', 'mood', 'clean']) assert.ok(healthAfter({ [need]: sickBelow - 1 }, HOUR) < 50, `${need} below ${sickBelow} takes health`);
});

test('the app: a ring is a button that opens its sheet, and the sick banner says what its button does', () => {
  const app = read('app.js');
  assert.match(app, /class="need-ring" data-a="need" data-v="\$\{k\}"/, 'a ring is a button');
  for (const [key] of NEEDS) assert.match(app, new RegExp(`\\['${key}', `), `${key} ring`);
  assert.match(app, /need: \(k\) => guarded\(async \(\) => \{[\s\S]{0,400}lazy\('\.\/needs\.js'\)/, 'the sheet comes on the first tap');
  assert.match(app, /\[data-do\]/, 'the care button in the sheet does it');
  assert.doesNotMatch(app, /💊 \$\{lim\.heal\}\/\$\{LIMITS\.heal\}/, '«💊 1/1» read as «done»');
  assert.match(app, /'💊 Лечить'/);
  const css = read('room.css');
  assert.match(css, /button\.need-ring\s*\{[^}]*border: 0/, 'the button looks as the ring did');
  assert.match(css, /\.need-sheet/);
});
