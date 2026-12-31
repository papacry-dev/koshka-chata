import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { GOLDEN_TAPS, purrStats } from '../src/clicker.js';
import { HOUR_MS, PAIR_BASE } from '../src/util.js';
import { CLICK_LEVELS, CLICK_REWARDS, CLICK_REWARD_COINS, GAMES, PAIR_PURRS, g } from '../public/shared.js';
import { upgradeFx, powerText } from '../public/clicker.js';

// «На двоих» (the owner, 30.12, option «а»): in a pair a tap, the golden paw and care give the cat twice the purrs; the motor
// is as everywhere and the level scale is one. People's own counts («Кто больше старался») stay counts of acts.
const T = Date.now();

/** A group (-1) and a pair, each with an adopted cat of this gender; both counters start from zero. */
function world(gender = 'f', db = openDb(':memory:')) {
  const sent = [];
  const game = new Game(db, { notify: (...a) => sent.push(a), edit: (...a) => sent.push(a), react: () => {}, remove: () => {} });
  game.upsertChat(-1, 'Чат');
  for (const id of [1, 2]) game.touchMember(-1, { id, first_name: `U${id}` });
  game.createPet(-1, 1, { name: 'Луна', gender });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(-1, 1 + i);
  const { chat: pair, invite } = game.createPair({ id: 11, first_name: 'U11' });
  game.joinPair(invite, { id: 12, first_name: 'U12' });
  game.createPet(pair, 11, { name: 'Пух', gender });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(pair, 11 + i);
  assert.equal(game.getPet(-1).status, 'alive');
  assert.equal(game.getPet(pair).status, 'alive');
  game.db.exec('DELETE FROM clicker; DELETE FROM clicker_users'); // forget the purrs for adopting: count from zero
  sent.length = 0;
  return { game, pair, sent };
}
const setClick = (game, chat, fields) => game.saveClick({ ...game.clickRow(game.getPet(chat).id, T), ...fields });
const counter = (game, chat) => { const c = game.clickRow(game.getPet(chat).id, T); return [c.purrs, c.total]; };
/** What the player reads: no tags, a space the line does not break at is a space. */
const seen = (html) => [].concat(html).join(' · ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const bold = (chunks) => /<b>([^<]*)<\/b>/.exec(chunks[0])?.[1].replace(/\s/g, ' ');

test('a pair tap gives twice the purrs of a group tap at the same level, to purrs and to total', () => {
  assert.equal(PAIR_PURRS, 2);
  const { game, pair } = world();
  for (const chat of [-1, pair]) setClick(game, chat, { purrs: 42100, total: 42100 }); // level 2: 2 purrs a tap
  const inGroup = game.tap(-1, 1, { n: 10 }, T).clicker;
  const inPair = game.tap(pair, 11, { n: 10 }, T).clicker;
  assert.deepEqual([inGroup.level, inPair.level], [2, 2], 'the same level: one scale for everyone');
  assert.deepEqual(counter(game, -1), [42120, 42120]);
  assert.deepEqual(counter(game, pair), [42140, 42140]);
  assert.deepEqual([inGroup.power, inGroup.pairX], [2, 1]);
  assert.deepEqual([inPair.power, inPair.pairX], [4, 2], 'the view gives the power a pair really taps with');
  // the screen counts unsent taps as purrs + n × power (public/clicker.js): the server must give the same
  for (const [chat, user] of [[-1, 2], [pair, 12]]) {
    const v = game.state(chat, user).clicker;
    assert.equal(game.tap(chat, user, { n: 7 }, T).clicker.purrs, v.purrs + 7 * v.power);
  }
});

test('the golden paw in a pair is worth twice as much', () => {
  const { game, pair } = world();
  assert.equal(game.tap(-1, 1, { golden: true }, T).gold, GOLDEN_TAPS);
  assert.equal(game.tap(pair, 11, { golden: true }, T).gold, 2 * GOLDEN_TAPS);
  assert.deepEqual(counter(game, pair), [2 * GOLDEN_TAPS, 2 * GOLDEN_TAPS]);
});

test('care and rewarded games give a pair cat twice the purrs', () => {
  const { game, pair } = world();
  game.act(-1, 1, 'pet');
  game.act(pair, 11, 'pet');
  assert.deepEqual(counter(game, -1), [10, 10]);
  assert.deepEqual(counter(game, pair), [20, 20]);
  const { sid } = game.startGame(pair, 12, Object.keys(GAMES)[0]);
  game.finishGame(12, sid, 0);
  assert.deepEqual(counter(game, pair), [40, 40]);
  const next = game.startGame(pair, 12, 'catch');
  game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 61e3, next.sid);
  assert.equal(game.finishGame(12, next.sid, 300).rewards.purrs, 600, 'the points of a game, twice in a pair');
  assert.deepEqual(counter(game, pair), [640, 640]);
});

test('the motor purrs the same in a pair and in a group', () => {
  const { game, pair } = world();
  for (const [chat, user] of [[-1, 1], [pair, 11]]) {
    setClick(game, chat, { purrs: 120, total: 0 });
    game.clickUpgrade(chat, user, 'motor', 0, T);
    const r = game.tap(chat, user, {}, T + HOUR_MS);
    assert.equal(r.idle, 60);
    assert.equal(r.clicker.total, 60);
  }
});

test('people keep counting acts: their taps and care are not doubled', () => {
  const { game, pair } = world();
  game.tap(pair, 11, { n: 30 }, T);
  game.act(pair, 12, 'pet');
  const rows = game.db.prepare('SELECT user_id, taps, care FROM clicker_users WHERE chat_id = ? ORDER BY user_id').all(pair);
  assert.deepEqual(rows.map((r) => [r.user_id, r.taps, r.care]), [[11, 30, 0], [12, 0, 10]]);
  assert.deepEqual(game.state(pair, 11).clicker.top.map((x) => [x.name, x.taps]), [['U11', 30], ['U12', 10]]);
  assert.deepEqual(counter(game, pair), [80, 80], 'while the cat got 30 × 2 + 20');
});

test('the screen shows what a pair really gets: «+14 за тап · 💞 ×2», «+14 → +16 мурр за тап», the level-up power', () => {
  for (const gender of ['m', 'f']) {
    const { game, pair } = world(gender);
    for (const chat of [-1, pair]) setClick(game, chat, { purrs: 1e6, total: 0, paw: 6 }); // level 1 + 6 = 7 a tap
    const inGroup = game.state(-1, 1).clicker, inPair = game.state(pair, 11).clicker;
    assert.equal(g(gender, powerText(inGroup)), '+7 за тап', gender);
    assert.equal(g(gender, powerText(inPair)), '+14 за тап · 💞 ×2', gender);
    assert.equal(g(gender, seen(upgradeFx('paw', inGroup))), '👆 +7 → +8 мурр за тап', gender);
    assert.equal(g(gender, seen(upgradeFx('paw', inPair))), '👆 +14 → +16 мурр за тап', gender);
    for (const id of ['stamina', 'motor']) assert.equal(seen(upgradeFx(id, inPair)), seen(upgradeFx(id, inGroup)), `${id}: as in a group`);
    // the bold number is what the paw gives after buying
    const promised = bold(upgradeFx('paw', inPair));
    const after = game.clickUpgrade(pair, 11, 'paw', 6, T).clicker;
    assert.equal(seen(upgradeFx('paw', after)).replace('👆 ', '').split(' → ')[0], promised);
    // a new level: «теперь +N за тап» and the «+N» over the cat come from view.power
    setClick(game, pair, { total: CLICK_LEVELS[1].from - 1 });
    const up = game.tap(pair, 11, { n: 1 }, T).clicker;
    assert.equal(up.level, 2);
    assert.equal(up.power, (2 + 7) * 2);
    assert.equal(g(gender, powerText(up)), '+18 за тап · 💞 ×2');
  }
});

/** A pair for two more people with an adopted cat; returns its chat id. */
function anotherPair(game, a, b, gender = 'm') {
  const { chat, invite } = game.createPair({ id: a, first_name: `U${a}` });
  game.joinPair(invite, { id: b, first_name: `U${b}` });
  game.createPet(chat, a, { name: 'Кекс', gender });
  return chat;
}

test('30.12 once: all an alive pair cat purred counts once more; groups, gone cats and boxes keep theirs', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-')); t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = path.join(dir, 'g.db');
  let db = openDb(file);
  const { game, pair } = world('f', db);
  const gone = anotherPair(game, 21, 22);
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(gone, 21 + i);
  const box = anotherPair(game, 31, 32); // still in the box: not alive
  const ids = { group: game.getPet(-1).id, pair: game.getPet(pair).id, gone: game.getPet(gone).id, box: game.getPet(box).id };
  setClick(game, -1, { purrs: 500, total: 1000 });
  setClick(game, pair, { purrs: 300, total: 1000 });
  setClick(game, gone, { purrs: 0, total: 1000 });
  setClick(game, box, { purrs: 20, total: 20 });
  db.prepare(`UPDATE pets SET status = 'gone', gone_at = ? WHERE id = ?`).run(T, ids.gone);
  db.exec(`DELETE FROM kv WHERE k = 'pair_purrs_x2'`); db.close(); // as if the update had just arrived
  for (let start = 1; start <= 2; start++) { // the second start changes nothing
    db = openDb(file);
    const row = (id) => ({ ...db.prepare('SELECT purrs, total FROM clicker WHERE pet_id = ?').get(id) });
    assert.deepEqual(row(ids.pair), { purrs: 1300, total: 2000 }, `start ${start}: + total to both`);
    assert.deepEqual(row(ids.group), { purrs: 500, total: 1000 });
    assert.deepEqual(row(ids.gone), { purrs: 0, total: 1000 });
    assert.deepEqual(row(ids.box), { purrs: 20, total: 20 });
    assert.equal(db.prepare(`SELECT v FROM kv WHERE k = 'pair_purrs_x2'`).get().v, '1', 'how many cats were doubled');
    db.close();
  }
});

test('after the doubling the new levels pay once at start and quietly; the next start pays nothing', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-')); t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = path.join(dir, 'g.db');
  let db = openDb(file);
  const built = world('m', db);
  const pair = built.pair;
  // both at level 2 with its reward given (the catch-up of 29.12); the pair doubles to 80 000: level 4 (scale of 31.12)
  for (const chat of [-1, pair]) setClick(built.game, chat, { purrs: 40000, total: 40000, rewarded: 2 });
  const coins = { group: built.game.getPet(-1).coins, pair: built.game.getPet(pair).coins };
  db.exec(`DELETE FROM kv WHERE k = 'pair_purrs_x2'`); db.close();
  const feed = (game) => game.db.prepare(`SELECT detail FROM actions WHERE kind = 'level' AND pet_id = ?`).all(game.getPet(pair).id).map((a) => a.detail);
  for (let start = 1; start <= 2; start++) {
    db = openDb(file);
    const sent = [];
    const game = new Game(db, { notify: (...a) => sent.push(a), edit: (...a) => sent.push(a), react: () => {}, remove: () => {} });
    assert.equal(game.catchUpLevelRewards(), start === 1 ? 1 : 0, `start ${start}: only the pair cat, only once`);
    assert.equal(game.catchUpLevelRewards(), 0);
    const cat = game.getPet(pair);
    assert.equal(cat.coins, coins.pair + 2 * CLICK_REWARD_COINS, 'levels 3 and 4');
    for (const id of CLICK_REWARDS[3]) assert.ok(cat.items.includes(id), id);
    assert.equal(game.getPet(-1).coins, coins.group);
    const v = game.state(pair, 11).clicker;
    assert.deepEqual([v.level, v.total, v.purrs], [4, 80000, 80000]);
    assert.deepEqual(feed(game), ['3-4'], 'one «🎁» line in the feed');
    assert.deepEqual(sent, [], 'no messages to the chat or to the two');
    db.close();
  }
});

test('purr stats have a line for pairs: cats, their median and people who tap; no ids', () => {
  const db = openDb(':memory:');
  const cat = (chat, total, status = 'alive') => {
    db.prepare("INSERT INTO pets (chat_id, name, status, look, breed, created_at, updated_at) VALUES (?, 'А', ?, '{}', '', 0, 0)").run(chat, status);
    const id = db.prepare('SELECT id FROM pets WHERE chat_id = ? ORDER BY id DESC').get(chat).id;
    db.prepare('INSERT INTO clicker (pet_id, purrs, total, paw, stamina, motor, idle_at) VALUES (?, 0, ?, 0, 0, 0, 0)').run(id, total);
    return id;
  };
  const tapper = (id, chat, user, taps, care = 0) => db.prepare(`INSERT INTO clicker_users (pet_id, chat_id, user_id, energy, energy_at, taps, golden_at, care)
    VALUES (?, ?, ?, 0, 0, ?, 0, ?)`).run(id, chat, user, taps, care);
  assert.deepEqual(purrStats(db).pairs, { cats: 0, median: 0, taps_people: 0 });
  const group = cat(-1, 100);
  const [a, b] = [cat(PAIR_BASE - 1, 50), cat(PAIR_BASE - 2, 70)];
  cat(PAIR_BASE - 3, 5000);
  cat(PAIR_BASE - 4, 9999, 'gone');
  tapper(group, -1, 1, 9);
  tapper(a, PAIR_BASE - 1, 11, 5);
  tapper(a, PAIR_BASE - 1, 12, 0, 10); // only cared
  tapper(b, PAIR_BASE - 2, 13, 1);
  const s = purrStats(db);
  assert.deepEqual(s.pairs, { cats: 3, median: 70, taps_people: 2 });
  assert.equal(s.cats, 4, 'the totals above still count every alive cat');
  assert.ok(!JSON.stringify(s).includes('-800'), 'no chat ids');
});
