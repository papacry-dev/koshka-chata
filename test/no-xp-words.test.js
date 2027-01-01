// Idea 29 (the owner, 1.01: «делай, вливай»): «опыт» was promised in every game's result («+17 опыта»), on food for ⭐ («Стейк
// лосося» +20, «Тунец блюфин» +50) and on «Чистюля», but it only adds up (src/game.js addXp): nothing shows it or grows from it. The
// word is gone from what players read; the numbers stay in the data, as the game still counts them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ITEMS, TRAITS, TRAIT_EFFECTS, itemEffects, g } from '../public/shared.js';
import { resultSheet } from '../public/games.js';

const XP = /опыт/i;

test('no shop row, food or trait speaks of «опыт»', () => {
  for (const [id, it] of Object.entries(ITEMS)) {
    for (const line of itemEffects(it)) assert.doesNotMatch(line, XP, `${id}: ${line}`);
    assert.doesNotMatch(g('f', it.desc || ''), XP, `${id}: ${it.desc}`);
  }
  for (const [id, t] of Object.entries(TRAITS)) assert.doesNotMatch(t.desc, XP, id);
  for (const [id, e] of Object.entries(TRAIT_EFFECTS)) assert.doesNotMatch(`${e.plus} ${e.minus}`, XP, id);
  assert.ok(ITEMS.salmon.xp > 0 && ITEMS.tuna.xp > 0, 'the numbers stay in the data');
});

test('the result of a game lists coins, purrs and strength, not «опыт»', () => {
  const r = { score: 130, best: 610, newRecord: false, rewards: { coins: 0, xp: 6, stat: 'agility', gain: 0.53, mood: 8, next: 200 }, chatRank: 4, chats: 9, chatBest: 610 };
  const h = resultSheet(r, 'laser', { left: 4, pet: { status: 'alive', traits: [] } });
  assert.doesNotMatch(h, XP);
  assert.match(h, /<span>\+0\.5 🐾 ловкости<\/span><span>\+8 😸<\/span>/);
});
