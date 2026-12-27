import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, prevWeekKey, weekKey } from '../src/config.js';

function setup() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  const mk = (chatId, title, name, breed = '') => {
    game.upsertChat(chatId, title);
    game.touchMember(chatId, { id: 1, first_name: 'Маша' });
    game.touchMember(chatId, { id: 2, first_name: 'Дима' });
    game.createPet(chatId, 1, { name });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chatId, i);
    game.db.prepare('UPDATE pets SET breed = ? WHERE chat_id = ?').run(breed, chatId);
  };
  const score = (chatId, pts, wk = weekKey()) =>
    game.db.prepare('INSERT OR REPLACE INTO game_scores VALUES (?,?,?,?,?,1)').run(wk, chatId, 1, 'catch', pts);
  return { game, mk, score };
}

test('weekly top shows cats, and only my own chat keeps its title', () => {
  const { game, mk, score } = setup();
  mk(-1, 'Секретный чат', 'Пельмешка');
  mk(-2, 'Мой чат', 'Мурка');
  score(-1, 500); score(-2, 300);
  const t = game.tournament(-2, 1);
  assert.equal(t.top[0].cat, 'Пельмешка');
  assert.equal(t.top[0].title, undefined, 'another chat title never leaves the server');
  assert.ok(!JSON.stringify(t).includes('Секретный'));
  assert.equal(t.top[1].title, 'Мой чат');
  assert.ok(t.top[0].pet.look, 'a picture to tell cats apart');
  assert.equal(t.mine.gapUp, 201);
  assert.equal(t.mine.ahead, 'Пельмешка');
});

test('same names are told apart by breed, then by number', () => {
  const { game, mk, score } = setup();
  mk(-1, 'A', 'Пельмешка', 'siamese');
  mk(-2, 'B', 'Пельмешка');
  mk(-3, 'C', 'Пельмешка');
  mk(-4, 'D', 'Мурка');
  score(-1, 400); score(-2, 300); score(-3, 200); score(-4, 100);
  const cats = game.tournament(-4, 1).top.map((r) => r.cat);
  assert.equal(new Set(cats).size, 4, cats.join(' / '));
  assert.match(cats[0], /^Пельмешка · /);
  assert.match(cats[2], /№2/);
  assert.equal(cats[3], 'Мурка', 'a unique name stays short');
});

test('a player hears once who overtook their cat', () => {
  const { game, mk, score } = setup();
  mk(-1, 'A', 'Барсик');
  mk(-2, 'B', 'Мурка');
  score(-1, 100); score(-2, 300);
  assert.equal(game.tournament(-2, 1).overtaken, null);
  game.tournament(-2, 2);
  assert.equal(game.tournament(-1, 3).overtaken, null, 'nobody new ahead');
  score(-1, 500);
  const t = game.tournament(-2, 1);
  assert.deepEqual(t.overtaken, { by: 'Барсик', from: 1, to: 2 });
  assert.equal(game.tournament(-2, 1).overtaken, null, 'shown once');
  assert.equal(game.tournament(-2, 2).overtaken?.by, 'Барсик', 'each player sees it for themselves');
  assert.equal(game.tournament(-1, 3).overtaken, null, 'moving up is not «overtaken»');
});

test('weekly prize medals go to the first three cats', () => {
  const { game, mk, score } = setup();
  mk(-1, 'A', 'Раз'); mk(-2, 'B', 'Два'); mk(-3, 'C', 'Три'); mk(-4, 'D', 'Четыре');
  const wk = prevWeekKey();
  score(-1, 400, wk); score(-2, 300, wk); score(-3, 200, wk); score(-4, 100, wk);
  game.finalizeWeekIfNeeded();
  const medals = (c) => game.getPet(c).medals.map((m) => m.type);
  assert.deepEqual(medals(-1), ['cup']);
  assert.deepEqual(medals(-2), ['week2']);
  assert.deepEqual(medals(-3), ['week3']);
  assert.deepEqual(medals(-4), []);
});

test('exhibition vote cards do not show other chats titles', () => {
  const { game, mk } = setup();
  mk(-1, 'Секрет1', 'Раз'); mk(-2, 'Секрет2', 'Два'); mk(-3, 'Мой', 'Три');
  for (const c of [-1, -2, -3]) game.fairRegister(c);
  const { pair } = game.fairPair(-3, 99);
  assert.ok(!JSON.stringify(pair).includes('Секрет'));
});
