// «Твои котики»: a group home one cannot get into (the bot was removed from the group, or Telegram does not let this
// person in) gets «🗑 Удалить». It leaves only this person's list: the cat, the chat and the other people stay, and getting
// in again brings it back. Never a pair «на двоих»: one is in one by invitation.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { openDb } from '../src/db.js';
import { Game, GameError } from '../src/game.js';
import { config } from '../src/config.js';
import { homeRow } from '../public/shared.js';

/** As on the live server: a kitten stays when two different people caressed it. */
function newGame(t, db = openDb(':memory:')) {
  const was = config.hatchWarmers;
  config.hatchWarmers = 2;
  t.after(() => { config.hatchWarmers = was; });
  const game = new Game(db);
  const row = (userId, chatId) => game.userChats(userId).find((c) => c.chat_id === chatId);
  const group = (chatId, title, ids = [1, 2]) => {
    game.upsertChat(chatId, title);
    for (const id of ids) game.touchMember(chatId, { id, first_name: ['', 'Аня', 'Боря'][id] });
  };
  // the owner's case: a kitten in the box caressed once of two, then the group removed the bot
  const kitten = (chatId) => {
    group(chatId, 'Тестовая группа');
    game.createPet(chatId, 1, { name: 'Мурка', gender: 'f', random: true });
    game.warmEgg(chatId, 1);
  };
  return { game, row, group, kitten };
}

test('userChats: a group whose bot is gone says so (the box still «1 из 2»); a live group and a pair do not', (t) => {
  const { game, row, kitten } = newGame(t);
  kitten(-1);
  assert.equal(row(1, -1).botGone, false);
  game.setBotActive(-1, false);
  assert.equal(row(1, -1).botGone, true);
  assert.deepEqual(row(1, -1).egg, { need: 2, have: 1, mine: true });
  game.upsertChat(-1, 'Тестовая группа'); // the bot is added back
  assert.equal(row(1, -1).botGone, false);
  const { chat } = game.createPair({ id: 1, first_name: 'Аня' });
  game.setBotActive(chat, false); // a pair has no bot of its own to remove: never «gone»
  assert.equal(row(1, chat).botGone, false);
});

test('hideHome: the home leaves only this person\'s list; nothing is deleted', (t) => {
  const { game, row, kitten } = newGame(t);
  kitten(-1);
  game.setBotActive(-1, false);
  const count = () => ['pets', 'chats', 'members', 'actions'].map((table) => game.db.prepare(`SELECT COUNT(*) n FROM ${table}`).get().n);
  const before = count();
  game.hideHome(-1, 1);
  assert.equal(row(1, -1), undefined, 'gone from Аня\'s list');
  assert.equal(row(2, -1).botGone, true, 'Боря still sees it');
  assert.deepEqual(count(), before);
  assert.equal(game.getPet(-1).status, 'egg');
  assert.equal(game.eggWarmers(game.getPet(-1)).length, 1, 'her caress still counts');
  assert.ok(game.isMember(-1, 1));
  game.hideHome(-1, 1);
  assert.equal(row(1, -1), undefined, 'twice is the same');
});

test('hideHome: only a home one cannot get into — the bot is gone or Telegram says no; never a pair', (t) => {
  const { game, row, group, kitten } = newGame(t);
  kitten(-1);
  assert.throws(() => game.hideHome(-1, 1, { enters: true }), (e) => e instanceof GameError && /открывается/.test(e.message));
  assert.ok(row(1, -1), 'a home one can open stays');
  game.hideHome(-1, 1, { enters: false }); // Аня left the group: Telegram does not let her in
  assert.equal(row(1, -1), undefined);
  group(-2, 'Барсик и компания');
  game.setBotActive(-2, false);
  game.hideHome(-2, 2, { enters: true }); // the bot is gone: that is enough
  assert.equal(row(2, -2), undefined);
  const { chat, invite } = game.createPair({ id: 1, first_name: 'Аня' });
  game.joinPair(invite, { id: 2, first_name: 'Боря' });
  assert.throws(() => game.hideHome(chat, 1), GameError);
  assert.ok(row(1, chat));
});

test('getting into the home again brings it back to the list, first', (t) => {
  const { game, row, group, kitten } = newGame(t);
  kitten(-1);
  group(-2, 'Барсик и компания');
  game.setBotActive(-1, false);
  game.hideHome(-1, 1);
  game.upsertChat(-1, 'Тестовая группа'); // the group adds the bot back
  assert.equal(row(1, -1), undefined, 'hidden until Аня comes in');
  // she opens the game from the group (server.js requireChat) or writes there (bot.js): both touch the member
  game.touchMember(-1, { id: 1, first_name: 'Аня' });
  assert.equal(row(1, -1).botGone, false);
  assert.deepEqual(game.userChats(1).map((c) => c.chat_id), [-1, -2]);
});

test('an older database gets members.hidden_at = 0: every home stays in the list', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-'));
  t.after(() => fs.rmSync(dir, { recursive: true }));
  const file = path.join(dir, 'game.db');
  const old = openDb(file);
  old.exec('ALTER TABLE members DROP COLUMN hidden_at'); // as before this change
  old.prepare('INSERT INTO chats (chat_id, title, created_at, bot_active) VALUES (-1, ?, 1, 0), (-2, ?, 1, 1)').run('Тестовая группа', 'Барсик и компания');
  old.prepare(`INSERT INTO members (chat_id, user_id, name, last_seen) VALUES (-1, 1, 'Аня', 2), (-2, 1, 'Аня', 1)`).run();
  old.close();
  const { game } = newGame(t, openDb(file));
  assert.deepEqual(game.db.prepare('SELECT chat_id, hidden_at FROM members ORDER BY chat_id').all().map((r) => ({ ...r })),
    [{ chat_id: -2, hidden_at: 0 }, { chat_id: -1, hidden_at: 0 }]);
  assert.deepEqual(game.userChats(1).map((c) => [c.chat_id, c.botGone]), [[-1, true], [-2, false]]);
  game.db.close();
});

// the reason under the name is bound with no-break spaces; the checks read them as spaces
const home = (c) => {
  const r = homeRow({ chat_id: -1, kind: 'group', title: 'Тестовая группа', house: null, pet_name: null, status: null, stage: null,
    gender: null, want: null, egg: null, people: null, moved: null, botGone: false, ...c });
  return { ...r, sub: r.sub.replace(/\u00a0/g, ' ') };
};

test('row: without the bot it says so and offers «🗑 Удалить» in place of what waits there', () => {
  const kitten = { pet_name: 'Мурка', status: 'egg', stage: 0, gender: 'f', egg: { need: 2, have: 1, mine: true } };
  assert.deepEqual(home(kitten), { title: 'Тестовая группа', sub: 'Мурка в коробке', pill: { cls: 'wait', text: '🤲 1 из 2' } });
  assert.deepEqual(home({ ...kitten, botGone: true }), { title: 'Тестовая группа', sub: 'Мурка в коробке · бота нет в группе', pill: null, del: true });
  // it did not open just now (the person left the group, or the bot's removal was missed): the reason is in the toast
  assert.deepEqual(home({ ...kitten, shut: true }), { title: 'Тестовая группа', sub: 'Мурка в коробке · не открывается', pill: null, del: true });
  const cat = { pet_name: 'Барсик', status: 'alive', stage: 3, gender: 'm', house: 'Тёплая лежанка', want: { kind: 'food', need: 1, have: 0, mine: false } };
  assert.deepEqual(home({ ...cat, botGone: true }), { title: 'Тестовая группа', sub: 'Барсик · взрослый · бота нет в группе', pill: null, del: true },
    'no «Мяу!» nobody can answer, no house name');
  assert.equal(home({ botGone: true }).sub, 'Кто-то шуршит в коробке · бота нет в группе');
  assert.equal(home({ moved: { name: 'Барсик', gender: 'm', at: 1 }, shut: true }).sub, 'Барсика унесли · не открывается');
  // on a narrow screen the line breaks before the reason, never inside it
  assert.match(homeRow({ title: 'Офис', pet_name: 'Мурка', status: 'egg', botGone: true }).sub, / · бота\u00a0нет\u00a0в\u00a0группе$/);
  assert.match(homeRow({ title: 'Офис', pet_name: 'Мурка', status: 'egg', shut: true }).sub, / · не\u00a0открывается$/);
});

test('row: a pair never gets «🗑 Удалить»', () => {
  const pair = { kind: 'pair', title: 'Аня 💞 Боря', people: 2, pet_name: 'Мурка', status: 'alive', stage: 2, gender: 'f' };
  for (const flag of [{ botGone: true }, { shut: true }]) {
    assert.deepEqual(home({ ...pair, ...flag }), { title: 'Аня 💞 Боря', sub: 'Мурка · подросток', pill: null });
  }
});

test('the «🗑 Удалить» button is 44 px or more to tap', () => {
  const css = fs.readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  const rule = /(^|\n)\.home-del \{([^}]*)\}/.exec(css)?.[2] || '';
  for (const prop of ['min-height', 'min-width']) assert.ok(Number(new RegExp(`${prop}: (\\d+)px`).exec(rule)?.[1]) >= 44, `${prop}: ${rule}`);
});
