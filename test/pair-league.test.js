// The weekly tournament in two leagues (the owner, 30.12): groups play groups, pairs «на двоих» play pairs. The same points,
// the same prizes in each league; pair medals only in a week with at least PAIR_LEAGUE_MEDALS_MIN pairs, coins always.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, prevWeekKey, weekKey } from '../src/config.js';
import { isPairId } from '../src/util.js';
import { topText } from '../src/bot.js';
import { WEEK_PRIZES, WEEK_PRIZE_REST, PAIR_LEAGUE_MEDALS_MIN, leagueMedals, g } from '../public/shared.js';
import { tourStatus, chatLine, bragText, resultSheet, leagueTabs, leaguePrizes, gapLine, wholeGames, playerRows } from '../public/games.js';
import { readFileSync } from 'node:fs';

const NAMES = ['Аня', 'Боря', 'Вика', 'Гоша', 'Даша', 'Егор', 'Жора', 'Зоя', 'Ира', 'Костя', 'Лиза', 'Миша', 'Нина', 'Олег'];

function setup() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  let uid = 1000, groupId = 0;
  const hatch = (chat, by, name, gender) => {
    game.createPet(chat, by, { name, gender });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chat, by + i * 100000);
  };
  /** A group with its cat and one player; returns the chat id. */
  const group = (name, gender = 'f') => {
    const chat = -(++groupId);
    game.upsertChat(chat, `Группа ${name}`);
    game.touchMember(chat, { id: 1, first_name: 'Игрок' });
    hatch(chat, 1, name, gender);
    return chat;
  };
  /** A pair «на двоих» by invitation, both people in it; returns { chat, a, b }. */
  const pair = (name, gender = 'f') => {
    const a = { id: ++uid, first_name: NAMES[(uid - 1001) % NAMES.length] }, b = { id: ++uid, first_name: NAMES[(uid - 1001) % NAMES.length] };
    const { chat, invite } = game.createPair(a);
    game.joinPair(invite, b);
    hatch(chat, a.id, name, gender);
    return { chat, a: a.id, b: b.id };
  };
  const score = (chat, pts, wk = weekKey(), user = 1, gm = 'catch') =>
    game.db.prepare('INSERT OR REPLACE INTO game_scores VALUES (?,?,?,?,?,1)').run(wk, chat, user, gm, pts);
  const play = (chat, user, gm, pts) => {
    const { sid } = game.startGame(chat, user, gm);
    game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 31e3, sid);
    return game.finishGame(user, sid, pts);
  };
  return { game, group, pair, score, play };
}

test('the weekly top: groups play groups, pairs play pairs', () => {
  const { game, group, pair, score } = setup();
  const g1 = group('Пельмешка'), g2 = group('Тимофей', 'm');
  const p1 = pair('Персик', 'm'), p2 = pair('Ириска');
  score(g1, 500); score(g2, 300); score(p1.chat, 900, weekKey(), p1.a); score(p2.chat, 100, weekKey(), p2.a);

  const tg = game.tournament(g2, 1);
  assert.equal(tg.league, 'groups');
  assert.deepEqual(tg.top.map((r) => r.chat_id), [g1, g2], 'a pair with more points is not in the group top');
  assert.deepEqual([tg.mine.rank, tg.totalChats, tg.mine.gapUp, tg.mine.ahead], [2, 2, 201, 'Пельмешка']);

  const tp = game.tournament(p2.chat, p2.a);
  assert.equal(tp.league, 'pairs');
  assert.deepEqual(tp.top.map((r) => r.chat_id), [p1.chat, p2.chat]);
  assert.deepEqual([tp.mine.rank, tp.totalChats, tp.mine.gapUp, tp.mine.ahead], [2, 2, 801, 'Персик']);
  assert.ok(tp.top.every((r) => isPairId(r.chat_id)));

  // the other league is there for the «👥 Группы · 💞 Пары» toggle, with its own places
  assert.deepEqual(tg.leagues.groups, { top: tg.top, total: 2 });
  assert.deepEqual(tg.leagues.pairs.top.map((r) => [r.rank, r.chat_id, r.cat]), [[1, p1.chat, 'Персик'], [2, p2.chat, 'Ириска']]);
  assert.equal(tg.leagues.pairs.total, 2);
  assert.deepEqual(tp.leagues.groups.top.map((r) => [r.rank, r.chat_id]), [[1, g1], [2, g2]]);
  assert.ok(tp.leagues.groups.top[0].pet.look, 'a picture to tell cats apart');

  // a pair's title is its people's names: only the pair itself gets it
  assert.equal(tp.top[1].title, game.getChat(p2.chat).title);
  for (const t of [tg, tp]) assert.ok(!JSON.stringify(t).includes(game.getChat(p1.chat).title), 'another pair title never leaves the server');
  assert.ok(!JSON.stringify(tg).includes('Группа Пельмешка'), 'another group title never leaves the server');
  assert.ok(!JSON.stringify(tp).includes('Группа'), 'a pair sees no group titles');
});

test('a pair does not push a group down: «вас обогнали» comes from the own league only', () => {
  const { game, group, pair, score } = setup();
  const g1 = group('Барсик', 'm'), g2 = group('Мурка');
  score(g1, 300); score(g2, 100);
  assert.equal(game.tournament(g1, 1).overtaken, null);
  const p = pair('Соня');
  score(p.chat, 5000, weekKey(), p.a);
  const t = game.tournament(g1, 1);
  assert.equal(t.mine.rank, 1, 'still the first group');
  assert.equal(t.overtaken, null);
  score(g2, 400);
  assert.deepEqual(game.tournament(g1, 1).overtaken, { by: 'Мурка', from: 1, to: 2 });
  // the pair is alone in its league: nobody to overtake it
  assert.deepEqual([game.tournament(p.chat, p.a).mine.rank, game.tournament(p.chat, p.a).totalChats], [1, 1]);
});

test('after a game: the place, «из M» and «▲ было» are counted in the own league', () => {
  const { game, group, pair, score, play } = setup();
  const g1 = group('Кекс', 'm'), g2 = group('Луна');
  const p1 = pair('Персик', 'm'), p2 = pair('Ириска');
  score(g1, 2000); score(g2, 1500); score(p1.chat, 700, weekKey(), p1.a);

  const a = play(p2.chat, p2.a, 'catch', 300);
  assert.equal(a.league, 'pairs');
  assert.deepEqual([a.chatWas, a.chatRank, a.chats, a.chatGain], [null, 2, 2, 300], 'second of two pairs, not fourth of four homes');
  const b = play(p2.chat, p2.b, 'laser', 500);
  assert.deepEqual([b.chatWas, b.chatRank, b.chats, b.chatGain], [2, 1, 2, 500], 'the second person of the pair adds too');

  const c = play(g2, 1, 'laser', 100);
  assert.equal(c.league, 'groups');
  assert.deepEqual([c.chatRank, c.chats], [2, 2], 'pairs are not counted among the groups');
});

test('after a game a pair reads how far the next pair is, or its lead over the 2nd pair; groups do not count (idea 26)', () => {
  const { group, pair, score, play } = setup();
  const g1 = group('Кекс', 'm');
  const p1 = pair('Персик', 'm'), p2 = pair('Ириска');
  score(g1, 5000); score(p1.chat, 700, weekKey(), p1.a);
  const a = play(p2.chat, p2.a, 'catch', 300);
  assert.deepEqual([a.chatRank, a.chats, a.chatGap, a.chatLead], [2, 2, 401, 0], 'the pair above, not the group');
  const b = play(p2.chat, p2.b, 'laser', 500);
  assert.deepEqual([b.chatRank, b.chatGap, b.chatLead], [1, 0, 100]);
  assert.equal(gapLine(a), 'ещё 401 — и 1-е');
  assert.equal(gapLine(b), 'отрыв 100');
  const h = resultSheet(b, 'laser', { left: 4, pet: { status: 'alive', traits: [] } });
  assert.match(h, /<p class="rs-chat">Паре <b>\+500<\/b> · <b>1-е<\/b> из 2 пар <span class="up">▲ было 2-е<\/span><span class="rs-gap">отрыв 100<\/span><\/p>/);
  assert.match(h, /🏆 Рекорды у вас <small>за всё время<\/small>/);
  noBraces(h);
});

test('the week ends in each league: its top three get 300/200/100 and medals, the rest 20', () => {
  const { game, group, pair, score } = setup();
  const wk = prevWeekKey();
  const groups = ['Раз', 'Два', 'Три', 'Четыре'].map((n) => group(n));
  const pairs = ['Пять', 'Шесть', 'Семь', 'Восемь', 'Девять'].map((n) => pair(n));
  groups.forEach((c, i) => score(c, 400 - i * 100, wk));
  pairs.forEach((p, i) => score(p.chat, 5000 - i * 100, wk, p.a)); // pairs score more: they still do not take the groups' places
  const coins = (cs) => cs.map((c) => game.getPet(c).coins);
  const pc = pairs.map((p) => p.chat);
  const [g0, p0] = [coins(groups), coins(pc)];
  game.finalizeWeekIfNeeded();

  assert.deepEqual(coins(groups).map((c, i) => c - g0[i]), [...WEEK_PRIZES, WEEK_PRIZE_REST]);
  assert.deepEqual(coins(pc).map((c, i) => c - p0[i]), [...WEEK_PRIZES, WEEK_PRIZE_REST, WEEK_PRIZE_REST]);
  const medals = (c) => game.getPet(c).medals.map((m) => [m.type, m.label, m.period]);
  assert.deepEqual(groups.map(medals), [[['cup', '🏆 Кубок недели', wk]], [['week2', '🥈 Серебро недели', wk]], [['week3', '🥉 Бронза недели', wk]], []]);
  assert.deepEqual(pc.map(medals), [[['cup', '🏆 Кубок недели пар', wk]], [['week2', '🥈 Серебро недели пар', wk]], [['week3', '🥉 Бронза недели пар', wk]], [], []]);

  // week_results keep the place in the own league
  const rank = (c) => game.db.prepare('SELECT rank FROM week_results WHERE week = ? AND chat_id = ?').get(wk, c).rank;
  assert.deepEqual(groups.map(rank), [1, 2, 3, 4]);
  assert.deepEqual(pc.map(rank), [1, 2, 3, 4, 5]);
  assert.deepEqual({ ...game.tournament(pc[1], pairs[1].a).lastWeek }, { rank: 2, score: 4900 });
  assert.deepEqual({ ...game.tournament(groups[0], 1).lastWeek }, { rank: 1, score: 400 });
});

test(`pair medals only in a week with ${PAIR_LEAGUE_MEDALS_MIN} pairs or more; coins always`, () => {
  assert.equal(PAIR_LEAGUE_MEDALS_MIN, 5);
  assert.deepEqual([leagueMedals('groups', 1), leagueMedals('pairs', 4), leagueMedals('pairs', 5)], [true, false, true]);
  const { game, group, pair, score } = setup();
  const wk = prevWeekKey();
  const lone = group('Одна');
  score(lone, 10, wk);
  const pairs = ['А', 'Б', 'В', 'Г'].map((n) => pair(n));
  pairs.forEach((p, i) => score(p.chat, 400 - i * 100, wk, p.a));
  const before = pairs.map((p) => game.getPet(p.chat).coins);
  game.finalizeWeekIfNeeded();
  assert.deepEqual(pairs.map((p, i) => game.getPet(p.chat).coins - before[i]), [...WEEK_PRIZES, WEEK_PRIZE_REST]);
  assert.deepEqual(pairs.map((p) => game.getPet(p.chat).medals), [[], [], [], []], 'four pairs: no medals');
  assert.deepEqual(game.getPet(lone).medals.map((m) => m.type), ['cup'], 'a group wins its cup even alone');
});

test('the same week is paid once, even after a restart', () => {
  const { game, group, pair, score } = setup();
  const wk = prevWeekKey();
  const c = group('Кубок');
  const pairs = ['А', 'Б', 'В', 'Г', 'Д'].map((n) => pair(n));
  score(c, 100, wk);
  pairs.forEach((p, i) => score(p.chat, 500 - i * 10, wk, p.a));
  const homes = [c, ...pairs.map((p) => p.chat)];
  const snap = () => homes.map((h) => { const p = game.getPet(h); return [p.coins, p.medals.length]; });
  game.finalizeWeekIfNeeded();
  const paid = snap();
  game.finalizeWeekIfNeeded();
  new Game(game.db, { notify: () => {}, edit: () => {}, react: () => {} }).finalizeWeekIfNeeded();
  assert.deepEqual(snap(), paid);
  assert.equal(game.db.prepare('SELECT COUNT(*) n FROM week_results WHERE week = ?').get(wk).n, homes.length);
});

test('/top in a group: the group league only, no pair cats', () => {
  const { game, group, pair, score } = setup();
  const groups = Array.from({ length: 12 }, (_, i) => group(`Кот${i + 1}`, 'm'));
  groups.forEach((c, i) => score(c, 1200 - i * 100));
  const p = pair('Парочка');
  score(p.chat, 99999, weekKey(), p.a);
  const t = game.tournament(groups[11], 1);
  assert.ok(t.top.every((r) => !isPairId(r.chat_id)));
  const text = topText(t);
  assert.doesNotMatch(text, /Парочка|99999/);
  assert.match(text, /^🏆 Топ кошек этой недели\n\n🥇 Кот1 — 1200\n/);
  assert.match(text, /\n…\n12\. Вы — 100$/, 'the twelfth of twelve groups, not of thirteen homes');
});

// ---- the screen: what a pair reads
const both = (html) => ['m', 'f'].map((sex) => g(sex, html));
const noBraces = (html) => { for (const s of both(html)) assert.doesNotMatch(s, /[{}|]/, s); };
const top = [{ score: 5480 }, { score: 5040 }];

test('the tournament card of a pair: «2-е из 6 пар», «Пар в турнире»', () => {
  assert.match(tourStatus({ league: 'pairs', mine: { rank: 2, gapUp: 3 }, totalChats: 6, top }), /2-е <span class="of">из 6 пар<\/span>.*Ещё 3 очка, и вы 1-е/s);
  assert.match(tourStatus({ league: 'pairs', mine: { rank: 1, gapUp: 0 }, totalChats: 1, top: [{ score: 10 }] }), /1-е <span class="of">из 1 пары<\/span>.*Пока без соперников/s);
  assert.match(tourStatus({ league: 'pairs', mine: { rank: 3, gapUp: 5 }, totalChats: 21, top }), /из 21 пары/);
  assert.match(tourStatus({ league: 'pairs', mine: null, totalChats: 6, top }), /Пар в турнире: 6/);
  // a group as before
  assert.match(tourStatus({ league: 'groups', mine: { rank: 5, gapUp: 151 }, totalChats: 9, top }), /5-е <span class="of">из 9<\/span>/);
  assert.match(tourStatus({ league: 'groups', mine: null, totalChats: 9, top }), /Чатов в турнире: 9/);
});

test('after a game a pair reads «Паре +80 · 2-е из 6 пар»', () => {
  assert.equal(chatLine({ league: 'pairs', chatRank: 2, chats: 6, chatWas: 3, chatGain: 80, best: 720 }), 'Паре <b>+80</b> · <b>2-е</b> из 6 пар <span class="up">▲ было 3-е</span>');
  assert.equal(chatLine({ league: 'pairs', chatRank: 5, chats: 9, chatWas: 5, chatGain: 0, best: 540 }), 'Пара: <b>5-е</b> из 9 пар · в турнир идёт рекорд 540');
  assert.equal(chatLine({ league: 'groups', chatRank: 4, chats: 9, chatWas: 5, chatGain: 80, best: 720 }), 'Чату <b>+80</b> · <b>4-е</b> из 9 <span class="up">▲ было 5-е</span>');
  const r = { score: 130, best: 610, newRecord: false, rewards: null, league: 'pairs', chatRank: 2, chats: 6, chatWas: 2, chatGain: 0 };
  const egg = resultSheet(r, 'catch', { left: 5, pet: { status: 'egg', traits: [] } });
  assert.doesNotMatch(egg, /чат/i, 'a pair\'s kitten in the box: pairs, not chats');
  assert.match(egg, /Пара: <b>2-е<\/b> из 6 пар/);
  noBraces(egg);
});

test('«Похвастаться» from a pair: the place among pairs, no names of the two', () => {
  const s = bragText({ score: 720, chatRank: 2, chats: 6, league: 'pairs' }, 'catch', 'Аня 💞 Боря');
  assert.equal(s, '🐟 720 очков в игре «Рыбный дождь»! Мы на 2-м месте из 6 пар. Побьёшь? 😏');
  assert.equal(bragText({ score: 720, chatRank: 4, chats: 9, league: 'groups' }, 'catch', 'Тестовый чат'),
    '🐟 720 очков в игре «Рыбный дождь» за чат «Тестовый чат»! Мы на 4-м месте из 9. Побьёшь? 😏');
});

test('the toggle «👥 Группы · 💞 Пары»: the shown league is on', () => {
  const html = leagueTabs('pairs');
  assert.match(html, /<button class="league-tab" [^>]*data-a="league" data-v="groups"[^>]*>👥 Группы<\/button>/);
  assert.match(html, /<button class="league-tab on" [^>]*aria-selected="true"[^>]*data-a="league" data-v="pairs"[^>]*>💞 Пары<\/button>/);
  assert.match(leagueTabs('groups'), /class="league-tab on"[^>]*data-v="groups"/);
});

test('the prizes of the shown league: the same coins, pair medals only from 5 pairs', () => {
  const tiles = WEEK_PRIZES.map((n) => `<b>${n}</b>`);
  const words = (html) => html.replace(/<[^>]+>/g, '');
  const groups = leaguePrizes('groups', 2);
  for (const t of tiles) assert.ok(groups.includes(t));
  assert.match(words(groups), new RegExp(`и медаль навсегда · остальным чатам по ${WEEK_PRIZE_REST} 🪙`));
  assert.match(words(leaguePrizes('pairs', 5)), new RegExp(`и медаль навсегда · остальным парам по ${WEEK_PRIZE_REST} 🪙`));
  const few = leaguePrizes('pairs', 4);
  for (const t of tiles) assert.ok(few.includes(t), 'coins go to pairs always');
  assert.match(words(few), new RegExp(`и медаль, когда в лиге 5 пар · остальным парам по ${WEEK_PRIZE_REST} 🪙`));
  assert.doesNotMatch(few, /навсегда/);
});

test('«всё в зачёт» of a pair: every game I have not played this week (two of us never fill the five)', () => {
  const zero = { match3: 0, catch: 0, laser: 0 };
  const me = { ...zero, user_id: 1, name: 'Аня', catch: 480, laser: 410 };
  const half = { ...zero, user_id: 5, name: 'Дима', catch: 620, match3: 980 };
  assert.deepEqual(wholeGames({ players: [half, me], myBest: me }), ['match3', 'tetris', 'blocks', 'snake', 'yarn', 'line'], 'Дима played it, the five are not full: mine go in whole');
  assert.deepEqual(wholeGames({ players: [half], myBest: zero }), [], 'I played nothing: every game so, no marks');
  assert.doesNotMatch(playerRows([half, me], 1), /class="out"/, 'nothing struck through: both records count');
});

test('the weekly top of the pairs: no «👥2» on every row; the groups keep how many played', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const row = app.slice(app.indexOf('function topRow('), app.indexOf('const MEDAL_ICON'));
  assert.match(row, /^function topRow\(r, pairs = false\)/);
  assert.match(row, /\$\{pairs \? '' : `<span class="muted">👥\$\{r\.players\}<\/span>`\}/);
  const tab = app.slice(app.indexOf('function gamesTab()'), app.indexOf('function topRow('));
  assert.match(tab, /lg\.top\.map\(\(r\) => topRow\(r, shown === 'pairs'\)\)/, 'the league shown, not the home\'s own');
});
