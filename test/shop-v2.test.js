import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, SHOP_TABS, itemEffects } from '../public/shared.js';

// The shop row says what a thing does in numbers of the «Кошка» screen, taken from ITEMS (no numbers of its own).
test('food: 🍗 satiety, 😸 mood, ❤️ health, ⚡ energy, the feast (no «опыт»: it grows nothing, idea 29)', () => {
  assert.deepEqual(itemEffects({ kind: 'food', hunger: 30, mood: 6 }), ['🍗 +30', '😸 +6']);
  assert.deepEqual(itemEffects({ kind: 'food', hunger: 0, mood: 40, energy: 20 }), ['😸 +40', '⚡ +20']);
  assert.deepEqual(itemEffects({ kind: 'food', hunger: 45, mood: 28, health: 12, xp: 20 }), ['🍗 +45', '😸 +28', '❤️ +12']);
  const { hunger, mood, health } = ITEMS.tuna;
  assert.deepEqual(itemEffects(ITEMS.tuna), [`🍗 +${hunger}`, `😸 +${mood}`, `❤️ +${health}`, '🎉 сутки праздник']);
  assert.deepEqual(itemEffects(ITEMS.kibble), [`🍗 +${ITEMS.kibble.hunger}`]);
});

// «20 раз», not «на 20 игр»: «игры» are the mini-games now, and a toy is not needed for them (designer 31.12, idea 22)
test('toys: mood, agility and strength, how many times a purchase plays', () => {
  assert.deepEqual(itemEffects({ kind: 'toy', mood: 15, agility: 0.2, uses: 20 }), ['😸 +15', '🐾 +0.2', '20 раз']);
  assert.deepEqual(itemEffects({ kind: 'toy', mood: 16, agility: 0.25, uses: 21 }), ['😸 +16', '🐾 +0.25', '21 раз']);
  assert.deepEqual(itemEffects({ kind: 'toy', mood: 9, uses: 3 }), ['😸 +9', '3 раза']);
  assert.deepEqual(itemEffects({ kind: 'toy', mood: 35, agility: 0.8, strength: 0.4, uses: 0 }), ['😸 +35', '🐾 +0.8', '💪 +0.4', 'навсегда']);
  assert.deepEqual(itemEffects(ITEMS.paper), [`😸 +${ITEMS.paper.mood}`]);
  assert.ok(itemEffects(ITEMS.mouse).includes(`${ITEMS.mouse.uses} раз`));
});

test('trays: how much less often the box needs cleaning; the filler also says for how long', () => {
  const tray = (dirt, days) => itemEffects({ kind: days ? 'boost' : 'tray', dirt, days });
  assert.deepEqual(tray(0.8), ['🧹 реже на 20%']);
  assert.deepEqual(tray(0.5), ['🧹 реже вдвое']);
  assert.deepEqual(tray(0.25), ['🧹 реже вчетверо']);
  assert.deepEqual(tray(0.6, 30), ['🧹 реже на 40%', 'на 30 дней']);
  assert.deepEqual(tray(0.6, 1), ['🧹 реже на 40%', 'на 1 день']);
  assert.deepEqual(itemEffects(ITEMS.tray), [], 'the plain tray changes nothing: its text is shown');
});

test('outfits name their place; furniture keeps its words', () => {
  assert.deepEqual(itemEffects(ITEMS.bow), ['на голову']);
  assert.deepEqual(itemEffects(ITEMS.bell), ['на шею']);
  assert.deepEqual(itemEffects(ITEMS.glasses), ['на мордочку']);
  assert.deepEqual(itemEffects(ITEMS.bed), []);
});

test('every thing on sale has a line under its name: numbers or its own words', () => {
  for (const [id, it] of Object.entries(ITEMS)) {
    assert.ok(itemEffects(it).length || it.desc, `ITEMS.${id}`);
    for (const fx of itemEffects(it)) assert.doesNotMatch(fx, /undefined|NaN/, `ITEMS.${id}: ${fx}`);
  }
});

test('shop tabs: the outfit tab is «Наряды», ids and order stay', () => {
  assert.deepEqual(SHOP_TABS.map((t) => t.kind), ['wear', 'food', 'toy', 'tray', 'home']);
  assert.deepEqual(SHOP_TABS.map((t) => t.name), ['Наряды', 'Еда', 'Игрушки', 'Лоток', 'Дом']);
  for (const t of SHOP_TABS) assert.ok(t.emoji);
});
