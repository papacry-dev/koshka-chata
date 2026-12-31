import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { ENERGY, ENERGY_REFILL, GOLDEN_PAUSE, GOLDEN_TAPS, MAX_BATCH, clickLevel, upgradeCost } from '../src/clicker.js';
import { CLICK_LEVELS, GAMES } from '../public/shared.js';

const T = Date.now();
const HOUR = 3600e3;
function setup() {
  const posts = [];
  const game = new Game(openDb(':memory:'), { notify: (...a) => posts.push(a) });
  game.upsertChat(-1, 'Чат');
  for (const id of [1, 2]) game.touchMember(-1, { id, first_name: `U${id}` });
  game.createPet(-1, 1, { name: 'Луна' });
  game.warmEgg(-1, 1); game.warmEgg(-1, 2);
  assert.equal(game.getPet(-1).status, 'alive');
  game.db.exec('DELETE FROM clicker; DELETE FROM clicker_users'); // forget the purrs for adopting: tests count from zero
  posts.length = 0;
  return { game, posts };
}
const rich = (game, purrs, total = purrs) => { game.saveClick({ ...game.clickRow(game.getPet(-1).id, T), purrs, total }); };
const drain = (game, user, now) => { for (let i = 0; i < ENERGY / MAX_BATCH; i++) game.tap(-1, user, { n: MAX_BATCH }, now); };

test('energy limits taps and refills in half an hour', () => {
  const { game } = setup();
  drain(game, 1, T);
  assert.equal(game.tap(-1, 1, { n: 10 }, T).taps, 0);
  assert.equal(game.tap(-1, 1, { n: MAX_BATCH }, T + ENERGY_REFILL / 10).taps, ENERGY / 10);
  assert.equal(game.tap(-1, 1, {}, T + 9 * ENERGY_REFILL).clicker.energy, ENERGY);
});

test('made-up numbers are refused and change nothing', () => {
  const { game } = setup();
  for (const n of [-5, 1.5, 1e9, MAX_BATCH + 1, '7', NaN, Infinity, null, [3]]) assert.throws(() => game.tap(-1, 1, { n }, T), /не бывает/);
  assert.throws(() => game.clickUpgrade(-1, 1, 'constructor', 0, T), /нет/);
  assert.equal(game.state(-1, 1).clicker.purrs, 0);
});

test('levels follow earned purrs, add power and survive spending', () => {
  const { game } = setup();
  CLICK_LEVELS.forEach((l, i) => { assert.equal(clickLevel(l.from), i + 1); if (i) assert.equal(clickLevel(l.from - 1), i); });
  const two = CLICK_LEVELS[1].from; // 21 050 since 31.12
  rich(game, two - 50);
  const up = game.tap(-1, 1, { n: 50 }, T).clicker;
  assert.deepEqual([up.level, up.power, up.next], [2, 2, CLICK_LEVELS[2].from]);
  const after = game.clickUpgrade(-1, 1, 'paw', 0, T).clicker;
  assert.deepEqual([after.level, after.power, after.purrs, after.total], [2, 3, two - upgradeCost('paw', 0), two], 'spending keeps the level');
});

test('an upgrade costs what the person saw, or is refused', () => {
  const { game } = setup();
  assert.throws(() => game.clickUpgrade(-1, 1, 'paw', 0, T), /Не хватает/);
  rich(game, 1000);
  game.clickUpgrade(-1, 1, 'paw', 0, T);
  assert.throws(() => game.clickUpgrade(-1, 2, 'paw', 0, T), /уже улучшил/);
  assert.equal(game.state(-1, 1).clicker.purrs, 1000 - upgradeCost('paw', 0));
  assert.equal(game.clickUpgrade(-1, 2, 'stamina', 0, T).clicker.energyMax, ENERGY + 100);
  rich(game, 1e12);
  for (let i = 1; i < 30; i++) game.clickUpgrade(-1, 1, 'paw', i, T);
  assert.throws(() => game.clickUpgrade(-1, 1, 'paw', 30, T), /некуда/);
});

test('the cat purrs on its own for three hours at most', () => {
  const { game } = setup();
  rich(game, 120);
  game.clickUpgrade(-1, 1, 'motor', 0, T);
  assert.equal(game.tap(-1, 1, {}, T + HOUR).idle, 60);
  assert.equal(game.tap(-1, 1, {}, T + HOUR).idle, 0);
  assert.equal(game.tap(-1, 1, {}, T + 50 * HOUR).idle, 180);
  // polling every second must not lose fractions
  let sum = 0;
  for (let i = 1; i <= 3600; i++) sum += game.tap(-1, 1, {}, T + 50 * HOUR + i * 1000).idle;
  assert.equal(sum, 60);
});

test('the golden paw has a pause on the server', () => {
  const { game } = setup();
  assert.equal(game.tap(-1, 1, { golden: true }, T).gold, GOLDEN_TAPS);
  assert.equal(game.tap(-1, 1, { golden: true }, T + GOLDEN_PAUSE - 1).gold, 0);
  assert.equal(game.tap(-1, 2, { golden: true }, T).gold, GOLDEN_TAPS);
  assert.ok(game.tap(-1, 1, { golden: true }, T + GOLDEN_PAUSE).gold > 0);
});

test('two people share the counter, not the energy; care, coins and the chat are untouched', () => {
  const { game, posts } = setup();
  const before = game.getPet(-1);
  const limits = game.limitsLeft(-1, 1);
  drain(game, 1, T);
  const v = game.tap(-1, 2, { n: 5 }, T);
  assert.equal(v.taps, 5);
  assert.equal(v.clicker.energy, ENERGY - 5);
  assert.deepEqual(v.clicker.top.map((x) => [x.name, x.taps, x.me]), [['U1', 300, 0], ['U2', 5, 1]]);
  const pet = game.getPet(-1);
  for (const k of ['coins', 'mood', 'hunger', 'xp']) assert.equal(pet[k], before[k]);
  assert.deepEqual(game.limitsLeft(-1, 1), limits);
  assert.equal(posts.length, 0);
});

test('a moved cat keeps its level but not the names of its former chat', () => {
  const { game } = setup();
  rich(game, 42000);
  game.tap(-1, 1, { n: 100 }, T);
  game.upsertChat(-2, 'Другой');
  game.touchMember(-2, { id: 1, first_name: 'U1' });
  game.db.prepare('UPDATE pets SET chat_id = -2 WHERE chat_id = -1').run();
  const v = game.state(-2, 1).clicker;
  assert.equal(v.level, 2);
  assert.deepEqual(v.top, []);
});

test('nobody can tap a kitten that is still in the box', () => {
  const game = new Game(openDb(':memory:'));
  game.upsertChat(-1, 'Чат');
  assert.throws(() => game.tap(-1, 1, { n: 1 }), /не приютили/);
});

test('care given before tapping existed becomes purrs once, for everyone who cared', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-')); t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = path.join(dir, 'g.db');
  let db = openDb(file);
  let game = new Game(db);
  game.upsertChat(-5, 'Чат');
  for (const id of [1, 2]) game.touchMember(-5, { id, first_name: `U${id}` });
  game.createPet(-5, 1, {}); game.warmEgg(-5, 1); game.warmEgg(-5, 2);
  game.act(-5, 1, 'pet'); game.act(-5, 2, 'pet'); game.act(-5, 2, 'pet');
  game.tap(-5, 1, { n: 7 });
  const before = game.state(-5, 1).clicker;
  db.exec(`DELETE FROM kv WHERE k = 'clicker_old_care'; UPDATE clicker_users SET care = 0; UPDATE clicker SET purrs = purrs - 50, total = total - 50`); db.close(); // as if the update had just arrived
  for (let i = 0; i < 2; i++) {
    db = openDb(file); game = new Game(db);
    const c = game.state(-5, 1).clicker;
    assert.equal(c.total, before.total); // two hugs of the box and three of the cat
    assert.equal(c.purrs, before.purrs);
    assert.deepEqual(c.top.map((x) => [x.name, x.taps]), [['U2', 30], ['U1', 27]]);
    assert.ok(game.state(-5, 2).clicker.energy > 299);
    db.close();
  }
  db = openDb(file); game = new Game(db);
  game.tap(-5, 2, { n: 1 });
  assert.equal(game.state(-5, 2).clicker.top[0].taps, 31); // a tap does not erase it
  db.close();
});

test('care and rewarded games raise the same level as taps', () => {
  const { game } = setup();
  const was = game.state(-1, 1).clicker.total;
  game.act(-1, 1, 'pet');
  assert.equal(game.state(-1, 1).clicker.total, was + 10);
  for (let i = 0; i < 8; i++) {
    const { sid } = game.startGame(-1, 2, Object.keys(GAMES)[0]);
    game.finishGame(2, sid, 0);
  }
  assert.equal(game.state(-1, 1).clicker.total, was + 10 + 60); // only the six rewarded games
  assert.equal(game.state(-1, 2).clicker.energy, ENERGY);
});

// The owner, 31.12: «мур за очки внутри игр давать нужно… столько же муров» — in «Котики в ряд», the laser and the rest.
test('a rewarded mini-game gives the cat as many purrs as points (at least 10), and the player\'s own count too', () => {
  const { game } = setup();
  const was = game.state(-1, 1).clicker.total;
  const play = (user, score) => {
    const { sid } = game.startGame(-1, user, 'catch');
    game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 61e3, sid);
    return game.finishGame(user, sid, score);
  };
  const r = play(2, 450);
  assert.equal(r.rewards.purrs, 450);
  assert.equal(game.state(-1, 1).clicker.total, was + 450);
  assert.equal(game.db.prepare('SELECT care FROM clicker_users WHERE chat_id = -1 AND user_id = 2').get().care, 450, 'the player\'s own count');
  assert.equal(play(2, 0).rewards.purrs, 10, 'a zero still gives what a game gave before');
  for (let i = 0; i < 4; i++) play(2, 100);
  const late = play(2, 300);
  assert.equal(late.rewards, null, 'the seventh game of the day: no coins, no purrs');
  assert.equal(game.state(-1, 1).clicker.total, was + 450 + 10 + 400);
});

test('one person in several chats: every chat keeps its own cat, level, energy and top', () => {
  const { game } = setup();
  game.upsertChat(-2, 'Другой');
  for (const id of [1, 3]) game.touchMember(-2, { id, first_name: `U${id}` });
  game.createPet(-2, 1, {}); game.warmEgg(-2, 1); game.warmEgg(-2, 3);
  const other = JSON.stringify([game.getPet(-2), game.state(-2, 1).clicker.total, game.state(-2, 1).clicker.top]);
  game.tap(-1, 1, { n: 100 }); game.tap(-1, 1, { n: 50 });
  game.act(-1, 1, 'pet');
  game.clickUpgrade(-1, 1, 'paw', 0);
  assert.equal(JSON.stringify([game.getPet(-2), game.state(-2, 1).clicker.total, game.state(-2, 1).clicker.top]), other);
  assert.equal(game.state(-2, 1).clicker.energy, ENERGY);
  assert.equal(game.state(-2, 1).clicker.upgrades.paw.level, 0);
  assert.ok(!game.state(-2, 1).clicker.top.some((x) => x.name === 'U2'));
  assert.notEqual(game.getPet(-1).id, game.getPet(-2).id);
});

test('purr stats are totals only and count cats by level', async () => {
  const { purrStats } = await import('../src/clicker.js');
  const { openDb } = await import('../src/db.js');
  const db = openDb(':memory:');
  const s0 = purrStats(db);
  assert.equal(s0.cats, 0);
  assert.equal(s0.avg, 0);
  for (const [i, total] of [[1, 50], [2, 25000], [3, 50000]]) { // levels 1, 2, 3 on the scale of 31.12
    db.prepare("INSERT INTO pets (chat_id, name, status, look, breed, created_at, updated_at) VALUES (?, 'А', 'alive', '{}', '', 0, 0)").run(-i);
    const id = db.prepare('SELECT id FROM pets WHERE chat_id = ?').get(-i).id;
    db.prepare('INSERT INTO clicker (pet_id, purrs, total, paw, stamina, motor, idle_at) VALUES (?, 0, ?, 0, 0, 0, 0)').run(id, total);
  }
  const s = purrStats(db);
  assert.equal(s.cats, 3);
  assert.equal(s.avg, 25017);
  assert.equal(s.max, 50000);
  assert.deepEqual(s.levels.slice(0, 4), [1, 1, 1, 0]);
  assert.ok(!JSON.stringify(s).includes('-1'), 'no chat ids');
});
