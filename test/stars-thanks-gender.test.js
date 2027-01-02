// Designer 31.12 (idea 24): after paying ⭐ the bot wrote «Подарок уже у кошки» to a кот as well.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, DAY } from '../src/config.js';
import { paidText } from '../src/bot.js';

function home(gender) {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  game.upsertChat(-1, 'Тест');
  for (const id of [1, 2]) game.touchMember(-1, { id, first_name: `Игрок ${id}` });
  game.createPet(-1, 1, { random: true, gender });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(-1, 1 + (i % 2));
  game.db.prepare('UPDATE pets SET gender = ?, hatched_at = ? WHERE chat_id = -1').run(gender, Date.now() - 30 * DAY);
  return game;
}

for (const [gender, word] of [['m', 'у кота'], ['f', 'у кошки']]) {
  test(`the thanks after a Stars payment speaks of the pet in its gender: ${word}`, () => {
    const game = home(gender);
    const p = game.createPurchase(-1, 2, 'tray_smart');
    const r = game.completePurchase(p.id, 'ch1', 2, p.amount);
    assert.equal(r.gender, gender);
    assert.equal(paidText(r), `⭐ Спасибо! Подарок уже ${word} 😻`);
  });
}

test('a payment that needs review keeps its refund text', () => {
  assert.match(paidText({ review: 'pet' }), /paysupport/);
});
