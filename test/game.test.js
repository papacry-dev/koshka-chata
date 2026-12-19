import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game, GameError } from '../src/game.js';
import { config, HOUR, DAY, prevWeekKey, prevMonthKey, weekKey } from '../src/config.js';
import { LIMITS } from '../public/shared.js';

function setup() {
  const sent = [];
  const game = new Game(openDb(':memory:'), { notify: (chat, text) => sent.push({ chat, text }) });
  const mk = (chatId, title = `Чат ${chatId}`) => {
    game.upsertChat(chatId, title);
    game.touchMember(chatId, { id: 1, first_name: 'Маша' });
    game.touchMember(chatId, { id: 2, first_name: 'Дима' });
    game.createPet(chatId, 1, { name: 'Пельмень', look: { shape: 'round' } });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chatId, i);
    return game.getPet(chatId);
  };
  return { game, sent, mk };
}

test('egg hatches only after enough distinct warmers', () => {
  const { game } = setup();
  game.upsertChat(-1, 'A');
  game.createPet(-1, 1, { random: true });
  assert.equal(game.warmEgg(-1, 1).hatched, config.hatchWarmers === 1);
  assert.throws(() => game.warmEgg(-1, 1), GameError);
  if (config.hatchWarmers === 2) assert.equal(game.warmEgg(-1, 2).hatched, true);
  assert.equal(game.getPet(-1).status, 'alive');
});

test('one pet per chat; per-user daily limits apply', () => {
  const { game, mk } = setup();
  mk(-1);
  assert.throws(() => game.createPet(-1, 1, {}), /уже есть/);
  for (let i = 0; i < LIMITS.play; i++) game.act(-1, 1, 'play');
  assert.throws(() => game.act(-1, 1, 'play'), /лимит/);
  game.act(-1, 2, 'play'); // another member still can
});

test('neglected pet gets sick, then leaves; chat can start over', () => {
  const { game, sent, mk } = setup();
  const pet = mk(-1);
  const t0 = Date.now();
  game.getPet(-1, t0 + 30 * HOUR);
  assert.ok(game.loadPet(-1).health < 100);
  assert.ok(sent.some((m) => m.text.includes('заболел')));
  game.getPet(-1, t0 + 6 * DAY);
  assert.equal(game.loadPet(-1), null);
  assert.ok(sent.some((m) => m.text.includes('ушёл')));
  game.createPet(-1, 1, { random: true });
  assert.notEqual(game.loadPet(-1).id, pet.id);
});

test('mini-game score goes to tournament; weekly results pay prizes', () => {
  const { game, mk } = setup();
  mk(-1, 'Альфа'); mk(-2, 'Бета');
  const db = game.db;
  const wk = prevWeekKey();
  db.prepare('INSERT INTO game_scores VALUES (?,?,?,?,?,1)').run(wk, -1, 1, 'catch', 500);
  db.prepare('INSERT INTO game_scores VALUES (?,?,?,?,?,1)').run(wk, -2, 1, 'catch', 300);
  const before = game.getPet(-1).coins;
  game.finalizeWeekIfNeeded();
  game.finalizeWeekIfNeeded(); // idempotent
  assert.equal(game.getPet(-1).coins, before + 300);
  assert.equal(db.prepare('SELECT rank FROM week_results WHERE chat_id = -2').get().rank, 2);

  const { sid } = game.startGame(-1, 1, 'power');
  db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 20e3, sid);
  const r = game.finishGame(1, sid, 999999);
  assert.ok(r.score <= 2000, 'score capped by play time');
  assert.equal(r.chatRank, 1);
  assert.throws(() => game.finishGame(1, sid, 10), GameError); // single use
});

test('top-5 players per game count for the chat', () => {
  const { game, mk } = setup();
  mk(-1);
  const ins = game.db.prepare('INSERT INTO game_scores VALUES (?,?,?,?,?,1)');
  for (let u = 1; u <= 7; u++) ins.run(weekKey(), -1, u, 'catch', 100);
  assert.equal(game.weekRanking()[0].score, 500);
});

test('fair: votes move elo, month results give medals', () => {
  const { game, mk } = setup();
  mk(-1); mk(-2); mk(-3);
  for (const c of [-1, -2, -3]) game.fairRegister(c);
  assert.throws(() => game.fairRegister(-1), /Уже/);
  const voter = 99;
  const { pair } = game.fairPair(-1, voter);
  assert.equal(pair.length, 2);
  assert.ok(!pair.some((p) => p.chat_id === -1), 'own chat is excluded');
  game.fairVote(-1, voter, pair[0].chat_id);
  const elo = game.db.prepare('SELECT elo FROM fair_entries WHERE chat_id = ?').get(pair[0].chat_id).elo;
  assert.ok(elo > 1000);

  game.db.prepare('UPDATE fair_entries SET month = ?').run(prevMonthKey());
  game.finalizeMonthIfNeeded();
  const res = game.db.prepare('SELECT * FROM fair_results ORDER BY rank').all();
  assert.equal(res.length, 3);
  assert.ok(game.getPet(res[0].chat_id).medals.some((m) => m.type === 'gold'));
});
