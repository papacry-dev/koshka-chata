import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, DAY } from '../src/config.js';
import { createTelemetry } from '../src/telemetry.js';
import { adminStats, isAdmin } from '../src/admin.js';

function setup() {
  const db = openDb(':memory:');
  const tm = createTelemetry(db, { enabled: true });
  const game = tm.instrument(new Game(db, { notify: () => {} }));
  game.upsertChat(-100500, 'Секретный чат');
  for (const [id, name] of [[1001, 'Маша'], [1002, 'Дима']]) game.touchMember(-100500, { id, first_name: name, username: `user_${id}` });
  game.createPet(-100500, 1001, { name: 'Пельмень', look: { fur: '#f39a4c' } });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(-100500, 1001 + i);
  return { db, game };
}

test('only ids from ADMIN_IDS are admins, and nobody by default', () => {
  const was = config.adminIds;
  assert.equal(isAdmin(1001), false);
  assert.equal(isAdmin(undefined), false);
  config.adminIds = [1001];
  try { assert.equal(isAdmin(1001), true); assert.equal(isAdmin(1002), false); } finally { config.adminIds = was; }
});

test('taps are added up in one row per hour, and a person counts once', () => {
  const { db, game } = setup();
  game.tap(-100500, 1001, { n: 5 });
  game.tap(-100500, 1001, { n: 7 });
  game.act(-100500, 1001, 'pet');
  assert.ok(db.prepare(`SELECT COUNT(*) n FROM events WHERE name = 'taps'`).get().n <= 2); // 2 if the hour has just changed
  const s = adminStats(db);
  const sum = (key) => s.days.slice(-2).reduce((a, d) => a + d[key], 0);
  assert.equal(sum('taps'), 12);
  assert.equal(s.days.at(-1).played <= 2, true);
  assert.equal(s.totals.cats, 1);
  assert.equal(s.totals.people, 2);
  assert.equal(s.cats[0].name, 'Пельмень');
  assert.ok(s.cats[0].visitors <= 2);
  assert.equal(s.week.people, 2);
  assert.equal(s.week.newcomers, 2);
  assert.equal(s.hours.reduce((a, n) => a + n, 0), s.days.reduce((a, d) => a + d.actions, 0));
  assert.equal(s.kinds.find((k) => k.kind === 'pet').n, 1);
});

test('the page gets no names of people, chats or ids', () => {
  const { db, game } = setup();
  game.act(-100500, 1001, 'pet');
  const dump = JSON.stringify(adminStats(db));
  for (const secret of ['Маша', 'Дима', 'Секретный', 'user_1001', '100500', ':1001,']) assert.ok(!dump.includes(secret), secret);
});

test('an empty base and old days do not break the numbers', () => {
  const s = adminStats(openDb(':memory:'));
  assert.equal(s.days.length, 14);
  assert.equal(s.totals.cats, 0);
  const { db, game } = setup();
  game.act(-100500, 1001, 'pet');
  assert.equal(adminStats(db, { now: Date.now() + 40 * DAY }).days.reduce((a, d) => a + d.actions, 0), 0);
});
