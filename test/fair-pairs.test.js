import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, DAY } from '../src/config.js';

function setup(n) {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  for (let i = 1; i <= n; i++) {
    const c = -i;
    game.upsertChat(c, `Чат ${i}`);
    game.touchMember(c, { id: 1000 + i, first_name: 'А' });
    game.touchMember(c, { id: 2000 + i, first_name: 'Б' });
    game.createPet(c, 1000 + i, { random: true });
    game.warmEgg(c, 1000 + i); game.warmEgg(c, 2000 + i);
    for (let k = 3; k <= config.hatchWarmers; k++) game.warmEgg(c, k * 10000 + i);
    game.fairRegister(c);
  }
  return game;
}
const key = (pair) => pair.map((c) => c.chat_id).sort().join(':');

test('the same pair never comes back to the same voter', () => {
  const game = setup(5); // the voter's own chat -1 is out: 4 cats → 6 pairs
  const voter = 1001;
  const seen = new Set();
  for (let i = 0; i < 6; i++) {
    const { pair } = game.fairPair(-1, voter);
    assert.ok(pair, `pair ${i + 1}`);
    assert.notEqual(pair[0].chat_id, pair[1].chat_id);
    assert.ok(!seen.has(key(pair)), `repeated ${key(pair)}`);
    seen.add(key(pair));
    game.fairVote(-1, voter, pair[0].chat_id);
  }
  const end = game.fairPair(-1, voter);
  assert.equal(end.pair, null);
  assert.equal(end.allVoted, true, 'every pair is judged: say so');
  assert.ok(game.fairPair(-1, 2001).pair, 'another person still has pairs');
});

test('only cats that are still here take part', () => {
  const game = setup(4);
  // chat -2: the cat left; chat -3: the bot was removed
  game.db.prepare("UPDATE pets SET status = 'gone', gone_at = ? WHERE chat_id = -2").run(Date.now() - DAY);
  game.setBotActive(-3, false);
  const { pair } = game.fairPair(-1, 1001);
  assert.equal(pair, null, 'one cat left: no pair');
  const game2 = setup(5);
  game2.db.prepare("UPDATE pets SET status = 'gone', gone_at = ? WHERE chat_id = -2").run(Date.now() - DAY);
  for (let i = 0; i < 10; i++) {
    const p = game2.fairPair(-1, 1001).pair;
    assert.ok(p.every((c) => c.chat_id !== -2), 'a cat that is gone is not shown');
  }
});

test('a pair cannot be voted twice', () => {
  const game = setup(3);
  const { pair } = game.fairPair(-1, 1001);
  game.fairVote(-1, 1001, pair[0].chat_id);
  game.pendingPairs.set(1001, { month: game.db.prepare('SELECT month FROM fair_entries LIMIT 1').get().month, a: pair[1].chat_id, b: pair[0].chat_id, exp: Date.now() + 60e3 });
  assert.throws(() => game.fairVote(-1, 1001, pair[1].chat_id), /уже/i);
});

test('the show tells how many points are left to the next place', () => {
  const game = setup(3);
  [40, 60, 90].forEach((mood, i) => game.db.prepare('UPDATE pets SET mood = ?, mood_sum = 0, stat_hours = 0 WHERE chat_id = ?').run(mood, -(i + 1)));
  const [last, second, first] = [-1, -2, -3].map((c) => game.fair(c, 1001));
  assert.deepEqual([last.place, second.place, first.place], [3, 2, 1]);
  assert.ok(Math.abs(last.gapUp - (second.preview.total - last.preview.total)) < 0.01);
  assert.equal(first.gapUp, null);
});
