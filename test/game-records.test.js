// Records of the group inside every game (the owner, 31.12): «заходишь в какую-нибудь игру, а из этой же группы люди, у которых
// рекорд в этой игре». All time: each person's best over every week (game_scores keeps the old weeks), the first five and my
// own place under them. Seen on the countdown (who holds it), on the result sheet (the five) and in the list of games.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, weekKey, DAY } from '../src/config.js';
import { GAMES, PLAY_GAMES, g } from '../public/shared.js';
import { recordLine, recordSub, recordsCard, resultSheet, faceCache, fillAvatars } from '../public/games.js';

const weeksAgo = (n) => weekKey(Date.now() - n * 7 * DAY);
const NAMES = ['Аня', 'Боря', 'Вика', 'Гоша', 'Даша', 'Егор', 'Жора'];

function home() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  for (const chat of [-1, -2]) {
    game.upsertChat(chat, `Группа ${-chat}`);
    NAMES.forEach((first_name, i) => game.touchMember(chat, { id: i + 1, first_name }));
    game.createPet(chat, 1, { name: 'Пельмешка' });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chat, i);
  }
  const score = (chat, user, gm, best, week = weekKey()) =>
    game.db.prepare('INSERT OR REPLACE INTO game_scores (week, chat_id, user_id, game, best, plays) VALUES (?,?,?,?,?,1)').run(week, chat, user, gm, best);
  const play = (chat, user, gm, pts) => {
    const { sid } = game.startGame(chat, user, gm);
    game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 31e3, sid);
    return game.finishGame(user, sid, pts);
  };
  return { game, score, play };
}

// ---------------------------------------------------------------- the server
test('a record is the best of all the weeks, not only of this one', () => {
  const { game, score } = home();
  score(-1, 1, 'catch', 300, weeksAgo(3));
  score(-1, 1, 'catch', 500, weeksAgo(1));
  score(-1, 1, 'catch', 200);
  score(-1, 2, 'catch', 400);
  const r = game.gameRecords(-1, 2).catch;
  assert.deepEqual(r.top, [{ user_id: 1, name: 'Аня', best: 500 }, { user_id: 2, name: 'Боря', best: 400 }]);
  assert.deepEqual(r.me, { rank: 2, user_id: 2, name: 'Боря', best: 400 });
  assert.deepEqual(game.gameRecords(-1, 2).laser, { top: [], me: null }, 'nobody played it yet');
  assert.deepEqual(Object.keys(game.gameRecords(-1, 2)).sort(), Object.keys(PLAY_GAMES).sort(), 'no board for a retired game');
});

test('the first five, and my place when I am lower', () => {
  const { game, score } = home();
  [900, 800, 700, 600, 500, 400, 300].forEach((pts, i) => score(-1, i + 1, 'match3', pts, weeksAgo(i % 3)));
  const r = game.gameRecords(-1, 7).match3;
  assert.deepEqual(r.top.map((p) => [p.name, p.best]), [['Аня', 900], ['Боря', 800], ['Вика', 700], ['Гоша', 600], ['Даша', 500]]);
  assert.deepEqual(r.me, { rank: 7, user_id: 7, name: 'Жора', best: 300 });
  assert.equal(game.gameRecords(-1, 3).match3.me.rank, 3, 'in the five: my place too');
  assert.equal(game.gameRecords(-1, 99).match3.me, null, 'never played: no place');
});

test('another chat does not count; zero is no record', () => {
  const { game, score } = home();
  score(-2, 1, 'catch', 5000);
  score(-1, 2, 'catch', 0);
  score(-1, 3, 'catch', 100);
  const r = game.gameRecords(-1, 2).catch;
  assert.deepEqual(r.top.map((p) => p.user_id), [3]);
  assert.equal(r.me, null);
});

test('the same score: who reached it in an earlier week stands higher', () => {
  const { game, score } = home();
  score(-1, 2, 'laser', 300);
  score(-1, 5, 'laser', 300, weeksAgo(2));
  score(-1, 5, 'laser', 100);
  score(-1, 4, 'laser', 300);
  assert.deepEqual(game.gameRecords(-1, 1).laser.top.map((p) => p.user_id), [5, 2, 4]);
});

test('a pair «на двоих»: only its two people', () => {
  const { game, score } = home();
  const a = { id: 101, first_name: 'Ира' }, b = { id: 102, first_name: 'Олег' };
  const { chat, invite } = game.createPair(a);
  game.joinPair(invite, b);
  score(chat, 101, 'catch', 200);
  score(chat, 102, 'catch', 300, weeksAgo(1));
  score(-1, 101, 'catch', 999);
  const r = game.gameRecords(chat, 101).catch;
  assert.deepEqual(r.top.map((p) => [p.name, p.best]), [['Олег', 300], ['Ира', 200]]);
  assert.deepEqual(r.me, { rank: 2, user_id: 101, name: 'Ира', best: 200 });
});

test('the tournament, a started and a finished game carry the records; a new record of the group only above the old one', () => {
  const { game, score, play } = home();
  score(-1, 2, 'catch', 400, weeksAgo(2));
  const t = game.tournament(-1, 1);
  assert.deepEqual(Object.keys(t.records).sort(), Object.keys(PLAY_GAMES).sort());
  assert.deepEqual(t.records.catch.top, [{ user_id: 2, name: 'Боря', best: 400 }]);
  assert.equal(t.records.catch.me, null);
  assert.deepEqual(game.startGame(-1, 1, 'catch').records.top, [{ user_id: 2, name: 'Боря', best: 400 }], 'the countdown has it');

  const low = play(-1, 1, 'catch', 300);
  assert.equal(low.groupRecord, false);
  assert.deepEqual(low.records.me, { rank: 2, user_id: 1, name: 'Аня', best: 300 }, 'the place right after the game');
  assert.equal(play(-1, 3, 'catch', 400).groupRecord, false, 'the same score is no new record');
  const top = play(-1, 1, 'catch', 450);
  assert.equal(top.groupRecord, true);
  assert.deepEqual(top.records.top.map((p) => [p.user_id, p.best]), [[1, 450], [2, 400], [3, 400]]);
  assert.equal(play(-1, 1, 'catch', 500).groupRecord, true, 'beating one\'s own record of the group is a new one too');
  assert.equal(play(-1, 2, 'catch', 100).records.me.best, 400, 'a worse game keeps the old best');
  assert.equal(play(-1, 4, 'laser', 50).groupRecord, true, 'the first record of a game');
  assert.equal(play(-1, 5, 'laser', 0).groupRecord, false, 'zero is no record');
  assert.equal(play(-2, 6, 'catch', 499).groupRecord, true, 'another chat has records of its own');
});

// ---------------------------------------------------------------- the screens (pure HTML)
const rec = (over) => ({
  top: [{ user_id: 2, name: 'Аня', best: 1240 }, { user_id: 5, name: 'Боря', best: 980 }, { user_id: 1, name: 'Вика', best: 540 },
    { user_id: 7, name: 'Гоша', best: 300 }, { user_id: 9, name: '<b>Даша</b>', best: 120 }],
  me: { rank: 3, user_id: 1, name: 'Вика', best: 540 },
  ...over,
});
const both = (html) => ['m', 'f'].map((sex) => g(sex, html));

test('the countdown: the holder of the record with a face, «👑 Аня — 1240», mine when I am not first', () => {
  const line = recordLine(rec());
  assert.match(line, /^<div class="game-record">/);
  assert.match(line, /<span class="ava" data-ava="2" style="background:#[0-9a-f]{6}" aria-hidden="true">А<\/span>/);
  assert.match(line, /👑 Аня<\/span><b>— 1240<\/b>/);
  assert.match(line, /<span class="mine">у тебя 540<\/span>/);
  const mine = recordLine(rec({ me: { rank: 1, user_id: 2, name: 'Аня', best: 1240 } }));
  assert.match(mine, /👑 Ты<\/span><b>— 1240<\/b>/);
  assert.doesNotMatch(mine, /у тебя/);
  assert.doesNotMatch(recordLine(rec({ me: null })), /у тебя/, 'never played: only the holder');
  assert.equal(recordLine({ top: [], me: null }), '');
  assert.equal(recordLine(undefined), '');
  assert.match(recordLine({ top: [{ user_id: 3, name: '<i>x</i>', best: 10 }], me: null }), /&lt;i&gt;x&lt;\/i&gt;/);
  assert.match(recordLine({ top: [{ user_id: 3, name: '', best: 10 }], me: null }), />\?<\/span>/, 'no name: «?» in the circle');
});

test('the list of games: the face of who holds the record, then «👑 Аня 1240», small under the name (the owner: «давай все с фото»)', () => {
  assert.match(recordSub(rec()), /^<span class="game-crown"><span class="ava" data-ava="2" style="background:#[0-9a-f]{6}" aria-hidden="true">А<\/span>👑 <span class="who">Аня<\/span> 1240<\/span>$/,
    'the numbers as everywhere on the screen: 1240');
  assert.match(recordSub(rec({ me: { rank: 1, user_id: 2, name: 'Аня', best: 1240 } })), /data-ava="2"[^>]*>А<\/span>👑 <span class="who">Ты<\/span>/);
  assert.equal(recordSub({ top: [], me: null }), '');
  assert.equal(recordSub(undefined), '');
  assert.match(recordSub(rec({ top: [{ user_id: 9, name: '<b>x</b>', best: 5 }] })), /&lt;b&gt;x/);
});

test('faces: one request per person for the list, the countdown and the result; no photo or an error leaves the letter', async () => {
  const asked = [];
  const load = faceCache(async (id) => { asked.push(id); if (id === 7) throw new Error('Такого человека нет в этом чате'); return { 2: 'data:image/jpeg;base64,AAAA' }[id] || null; });
  globalThis.Image = class { set src(v) { this.url = v; this.complete = true; this.naturalWidth = 1; } get src() { return this.url; } };
  const face = (id) => ({ dataset: { ava: String(id) }, isConnected: true, textContent: 'А', kids: [], classList: { on: new Set(), add(c) { this.on.add(c); } }, append(x) { this.kids.push(x); } });
  // the list: Аня holds three games, Боря one, someone who left the chat one
  const list = [face(2), face(5), face(2), face(2), face(7)];
  fillAvatars({ querySelectorAll: () => list }, load);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, [2, 5, 7], 'Аня is asked once though she holds three records');
  for (const i of [0, 2, 3]) assert.equal(list[i].kids[0]?.src, 'data:image/jpeg;base64,AAAA');
  assert.ok(list[0].classList.on.has('photo') && list[0].textContent === '');
  assert.deepEqual([list[1].kids, list[1].textContent, list[4].kids, list[4].textContent], [[], 'А', [], 'А'], 'no photo, an error: the letter stays');
  // the countdown and the result after it: nothing asked again
  const countdown = [face(2)];
  fillAvatars({ querySelectorAll: () => countdown }, load);
  await new Promise((r) => setTimeout(r, 0));
  assert.deepEqual(asked, [2, 5, 7]);
  assert.equal(countdown[0].kids.length, 1);
  delete globalThis.Image;
});

test('the result: up to five with a face, place and points; me marked; me below the five on a row of my own', () => {
  const card = recordsCard(rec());
  assert.match(card, /<h4>🏆 Рекорды группы <small>за всё время<\/small><\/h4>/, 'all time: the week\'s record is the one above (idea 26)');
  assert.equal(card.match(/<li/g).length, 5);
  assert.match(card, /<li><span class="pos">👑<\/span><span class="ava" data-ava="2"[^>]*>А<\/span><span class="name">Аня<\/span><span class="sc">1240<\/span><\/li>/);
  assert.match(card, /<li class="me"><span class="pos">3<\/span><span class="ava" data-ava="1"[^>]*>В<\/span><span class="name">Вика<\/span><span class="sc">540<\/span><\/li>/);
  assert.match(card, /&lt;b&gt;Даша&lt;\/b&gt;/);
  assert.doesNotMatch(card, /Новый рекорд/);
  const low = recordsCard(rec({ me: { rank: 8, user_id: 4, name: 'Зоя', best: 60 } }));
  assert.equal(low.match(/<li/g).length, 6);
  assert.match(low, /<li class="me below"><span class="pos">8<\/span><span class="ava" data-ava="4"[^>]*>З<\/span><span class="name">Зоя<\/span><span class="sc">60<\/span><\/li><\/ol>/);
  assert.doesNotMatch(low, /<li class="me"><span class="pos">3/);
  assert.equal(recordsCard({ top: [], me: null }), '');
  assert.equal(recordsCard(undefined), '');
});

test('the result: a new record of the group is said; a pair has no group', () => {
  const first = rec({ me: { rank: 1, user_id: 2, name: 'Аня', best: 1240 } });
  assert.match(recordsCard(first, { fresh: true }), /<p class="rec-new">👑 Новый рекорд группы!<\/p>/);
  const pair = recordsCard({ top: [{ user_id: 1, name: 'Ира', best: 300 }, { user_id: 2, name: 'Олег', best: 200 }], me: { rank: 1, user_id: 1, name: 'Ира', best: 300 } }, { pairs: true, fresh: true });
  assert.match(pair, /<h4>🏆 Рекорды у вас <small>за всё время<\/small><\/h4>/);
  assert.match(pair, /👑 Новый рекорд у вас!/);
  assert.doesNotMatch(pair, /групп|чат/i);
});

const alive = { status: 'alive', traits: [] };
const done = (over) => ({ score: 540, best: 610, newRecord: false, rewards: { coins: 10, xp: 16, stat: 'agility', gain: 0.53, mood: 8, next: 600 }, chatRank: 4, chats: 9, chatWas: 4, chatGain: 0, ...over });

test('the result sheet shows the records card under the buttons: a short screen keeps both buttons in sight', () => {
  const h = resultSheet(done({ records: rec(), groupRecord: false }), 'catch', { left: 4, pet: alive });
  assert.match(h, /<p class="rs-chat">[^]*<p class="rs-left">[^]*data-x="share"[^]*<\/div>\s*<div class="rs-records">/);
  assert.doesNotMatch(resultSheet(done(), 'catch', { left: 4, pet: alive }), /rs-records/, 'no records: no card');
  const pair = resultSheet(done({ league: 'pairs', records: rec(), groupRecord: true }), 'catch', { left: 4, pet: alive });
  assert.match(pair, /Рекорды у вас/);
  for (const s of both(h)) assert.doesNotMatch(s, /[{}|]/, s);
});
