import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, DAY } from '../src/config.js';
import fs from 'node:fs';
import { ITEMS, g, plural, toyTimes } from '../public/shared.js';

test('the number agrees with the word: 1 игра, 3 игры, 5 игр', () => {
  const games = (n) => `${n} ${plural(n, 'игра', 'игры', 'игр')}`;
  assert.deepEqual([1, 2, 4, 5, 11, 12, 14, 19, 20, 21, 22, 25, 39, 101, 111, 112].map(games), [
    '1 игра', '2 игры', '4 игры', '5 игр', '11 игр', '12 игр', '14 игр', '19 игр', '20 игр', '21 игра', '22 игры', '25 игр',
    '39 игр', '101 игра', '111 игр', '112 игр',
  ]);
});

test('a toy description does not name a number: the remaining games stand next to it', () => {
  for (const [id, it] of Object.entries(ITEMS).filter(([, it]) => it.kind === 'toy')) {
    assert.doesNotMatch(it.desc, /\d/, `ITEMS.${id}.desc`);
  }
});

test('the tuna description speaks of a tom as a tom', () => {
  assert.match(g('m', ITEMS.tuna.desc), /сутки кот /);
  assert.match(g('f', ITEMS.tuna.desc), /сутки кошка /);
});

test('the Stars invoice opens the gender forms of the description', () => {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  for (const [chat, gender] of [[-1, 'm'], [-2, 'f']]) {
    game.upsertChat(chat, 'Чат');
    for (const id of [1, 2]) game.touchMember(chat, { id, first_name: `Игрок ${id}` });
    game.createPet(chat, 1, { name: 'Филя', look: { fur: '#f39a4c' }, gender });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chat, i);
    game.db.prepare('UPDATE pets SET hatched_at = ? WHERE chat_id = ?').run(Date.now() - 30 * DAY, chat);
    const { description } = game.createPurchase(chat, 1, 'tuna');
    assert.doesNotMatch(description, /[{|}]/);
    assert.match(description, gender === 'm' ? /сутки кот / : /сутки кошка /);
  }
});

// Designer 31.12 (idea 22): «на 20 игр», «ещё на 20 игр», «20 игр» read as mini-games, and the toys look like them (🔴 «Лазер»).
test('toys count times, not games: «20 раз» in the shop and the «Играть» sheet, «осталось 20» for a bought one', () => {
  const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /plural\([^)]*'игр'\)/, 'no toy counts in «игр» left on the screens');
  assert.match(app, /toy: 'Для «🧶 Играть»: с игрушкой веселее, и ловкость растёт'/);
  assert.match(app, /`осталось \$\{pet\.toys\[id\]\}`/);
  assert.deepEqual([1, 2, 5, 20, 21, 22].map(toyTimes), ['1 раз', '2 раза', '5 раз', '20 раз', '21 раз', '22 раза']);
});
