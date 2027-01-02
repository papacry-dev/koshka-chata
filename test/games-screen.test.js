// The «Игры» screen (designer, round 3): the tournament card like the show's, records in one card, the rules card on the
// countdown, the result sheet with coin steps and the chat's gain. Numbers come from the game, nothing of its own.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, prevWeekKey, weekKey, DAY, HOUR } from '../src/config.js';
import { GAMES, GAME_COIN_STEPS, REWARDED_GAMES_PER_DAY, WEEK_PRIZES, WEEK_PRIZE_REST, g } from '../public/shared.js';
import { leftTime, tourStatus, rewardsLine, playerRows, rulesCard, coinLadder, gainText, chatLine, resultSheet, bragText, wholeGames, tourGo, gapLine } from '../public/games.js';

const both = (html) => ['m', 'f'].map((sex) => g(sex, html));
const noBraces = (html) => { for (const s of both(html)) assert.doesNotMatch(s, /[{}|]/, s); };

test('the week ends in days and hours, the last day in hours and minutes', () => {
  assert.equal(leftTime(5 * DAY), '5 дн 0 ч');
  assert.equal(leftTime(4 * DAY + 23 * HOUR + 59 * 60e3), '4 дн 23 ч');
  assert.equal(leftTime(3 * HOUR + 20 * 60e3), '3 ч 20 мин');
  assert.equal(leftTime(7 * 60e3 + 5e3), '7 мин');
  assert.equal(leftTime(-1), '0 мин');
});

test('tournament card: the place now and how far the next one; the leader sees the lead and no medal', () => {
  const top = [{ score: 5480 }, { score: 5040 }, { score: 3060 }];
  const fifth = tourStatus({ mine: { rank: 5, score: 2250, gapUp: 151 }, totalChats: 9, top });
  assert.match(fifth, /Сейчас/);
  assert.match(fifth, /5-е <span class="of">из 9<\/span>/);
  assert.match(fifth, /Ещё 151 очко, и вы 4-е/);
  assert.match(tourStatus({ mine: { rank: 2, gapUp: 3 }, totalChats: 2, top }), /Ещё 3 очка, и вы 1-е/);
  const leader = tourStatus({ mine: { rank: 1, score: 5480, gapUp: 0 }, totalChats: 9, top });
  assert.match(leader, /1-е <span class="of">из 9/);
  assert.match(leader, /Отрыв 440 очков/);
  assert.doesNotMatch(leader, /🥇|🏆|место|лидер/i, 'the week is not over: nothing looks like a win');
  assert.match(tourStatus({ mine: { rank: 1, gapUp: 0 }, totalChats: 1, top: [{ score: 10 }] }), /Пока без соперников/);
  assert.match(tourStatus({ mine: { rank: 1, gapUp: 0 }, totalChats: 3, top: [{ score: 10 }, { score: 10 }] }), /Поровну со 2-м/);
  const out = tourStatus({ mine: null, totalChats: 9, top });
  assert.match(out, /Ждём вас!/);
  assert.match(out, /Чатов в турнире: 9/);
});

test('under «Мои рекорды»: dots of the rewarded games left, coins from the first step; none left: tomorrow', () => {
  const three = rewardsLine(3);
  assert.equal(three.match(/<i class="on"><\/i>/g).length, 3);
  assert.equal(three.match(/<i[ >]/g).length, REWARDED_GAMES_PER_DAY);
  assert.match(three, new RegExp(`с наградой ещё 3 из ${REWARDED_GAMES_PER_DAY}`));
  assert.match(three, new RegExp(`🪙 монеты с ${GAME_COIN_STEPS[0].score} очков`));
  const none = rewardsLine(0);
  assert.equal(none.match(/<i class="on">/g), null);
  assert.match(none, /награды завтра/);
  assert.match(none, /очки идут в турнир/);
  assert.doesNotMatch(none, /монеты с/);
});

test('«Наши игроки»: the sum in a column, every record small under the name', () => {
  const zero = Object.fromEntries(Object.keys(GAMES).map((k) => [k, 0]));
  const rows = playerRows([
    { ...zero, user_id: 1, name: 'Аня', catch: 540, laser: 380 },
    { ...zero, user_id: 3, name: 'Вика Соколова-Длиннофамильная', laser: 610 },
  ], 1);
  assert.match(rows, /<li class="me"><span class="pos">1<\/span><span class="name">Аня<span class="lb-sub"><i>🐟 540<\/i> <i>🔴 380<\/i><\/span><\/span><span class="sc">920<\/span><\/li>/);
  assert.match(rows, /<span class="pos">2<\/span><span class="name">Вика Соколова-Длиннофамильная<span class="lb-sub"><i>🔴 610<\/i><\/span><\/span><span class="sc">610<\/span>/);
  assert.doesNotMatch(playerRows([{ ...zero, user_id: 2, name: '<b>x</b>', catch: 5 }], 1), /<b>x/);
  assert.match(playerRows([], 1), /Пока никто/);
});

// ---- idea 26 (designer 01.01, the owner: «делай, вливай»): where my points go to the chat, the rule of five shown by form
const zero = Object.fromEntries(Object.keys(GAMES).map((k) => [k, 0]));
const person = (user_id, name, rec = {}) => ({ ...zero, user_id, name, ...rec });

test('«Наши игроки»: a record below the five best of its game does not count for the chat and is struck through', () => {
  const six = [['Аня', 860], ['Вика', 610], ['Боря', 480], ['Лена', 420], ['Гоша Длиннофамильный', 300], ['Миша', 260]]
    .map(([name, pts], i) => person(i + 1, name, { catch: pts }));
  six[5].laser = 520;
  const rows = playerRows(six, 1);
  assert.equal(rows.match(/class="out"/g).length, 1, 'one record outside the five');
  assert.match(rows, /<span class="name">Миша<span class="lb-sub"><i class="out">🐟\u00a0260<\/i> <i>🔴\u00a0520<\/i><\/span><\/span><span class="sc">780<\/span>/);
  assert.match(rows, /<span class="name">Гоша Длиннофамильный<span class="lb-sub"><i>🐟\u00a0300<\/i><\/span>/, 'the fifth counts');
  assert.doesNotMatch(playerRows(six.slice(0, 5), 1), /class="out"/, 'five of ours: all count');
  // the five are of each game: a low record is out only where five are higher
  const mixed = [...six.slice(0, 5), person(6, 'Миша', { laser: 100 })];
  assert.doesNotMatch(playerRows(mixed, 1), /class="out"/);
});

test('«всё в зачёт»: a game I have not played this week and fewer than five of ours have; nobody played: no marks', () => {
  const players = [
    person(2, 'Боря', { catch: 700, laser: 300 }), person(3, 'Вика', { catch: 600, laser: 200 }), person(4, 'Гоша', { catch: 500, laser: 100 }),
    person(5, 'Лена', { catch: 400, laser: 50 }), person(6, 'Миша', { catch: 300 }), person(1, 'Аня'),
  ];
  const t = { players, myBest: players[5] };
  // catch: five of ours already there, my points would only push the fifth out; laser: four, mine go in whole; match3: nobody yet
  assert.deepEqual(wholeGames(t), ['match3', 'laser', 'tetris', 'blocks', 'snake', 'yarn', 'line'], 'the games that can be played (PLAY_GAMES)');
  assert.deepEqual(wholeGames(t, ['catch', 'laser']), ['laser'], 'of the games open to the cat only');
  assert.deepEqual(wholeGames({ ...t, myBest: { ...players[5], laser: 10 } }), ['match3', 'tetris', 'blocks', 'snake', 'yarn', 'line'], 'played once: only the gain goes in');
  // a game played for 0 holds no place: it is still whole
  assert.deepEqual(wholeGames({ players: [...players, person(7, 'Оля', { match3: 0 })], myBest: players[5] }), ['match3', 'laser', 'tetris', 'blocks', 'snake', 'yarn', 'line']);
  // every game so (nobody played yet, or only I have not and few others have): a mark on all of them says nothing
  assert.deepEqual(wholeGames({ players: [], myBest: zero }), []);
  assert.deepEqual(wholeGames({ players: [person(2, 'Боря', { catch: 100 })], myBest: zero }), []);
  assert.deepEqual(wholeGames({ players: [], myBest: zero }, ['catch', 'laser']), []);
});

test('the tournament card: «▶ 💎 В ряд · всё в зачёт», the whole game of the biggest par; not for the leader, not without marks', () => {
  const third = { mine: { rank: 3, gapUp: 151 } };
  assert.equal(tourGo(third, ['laser', 'match3', 'catch']),
    '<button class="btn secondary block tour-go" data-a="play" data-v="match3"><span aria-hidden="true">▶</span><span class="tg-name">💎 В ряд</span><span class="tg-free">· всё в зачёт</span></button>');
  assert.equal(GAMES.catch.par, GAMES.laser.par);
  assert.match(tourGo(third, ['catch', 'laser']), /data-v="catch"/, 'the same par: the first of the list');
  assert.match(tourGo(third, ['laser', 'catch']), /data-v="laser"[^]*🔴 Лазер/);
  assert.equal(tourGo({ mine: { rank: 1, gapUp: 0 } }, ['laser']), '', 'the leader');
  assert.equal(tourGo(third, []), '', 'no marks');
  assert.equal(tourGo({ mine: null }, ['laser']), '', 'not in the tournament');
  noBraces(tourGo(third, ['laser']));
});

test('the rule of five on the screen is the server\'s: the five best of each game count', () => {
  const src = fs.readFileSync(new URL('../src/game.js', import.meta.url), 'utf8');
  const ranking = src.slice(src.indexOf('weekRanking(week'), src.indexOf('bragFor('));
  assert.match(ranking, /WHERE g\.rn <= 5 GROUP BY g\.chat_id/);
  const six = [1, 2, 3, 4, 5, 6].map((i) => person(i, `Игрок ${i}`, { laser: 100 * i }));
  const me = person(1, 'Аня', { catch: 100 });
  assert.deepEqual(wholeGames({ players: six.slice(1), myBest: me }, ['laser', 'catch']), [], 'five others: mine would not go in whole');
  assert.deepEqual(wholeGames({ players: six.slice(2), myBest: me }, ['laser', 'catch']), ['laser'], 'four others: it would');
  assert.equal(playerRows(six, 1).match(/class="out"/g).length, 1, 'the sixth is out');
});

test('«Игры»: the card\'s button, «за неделю» under the sum, the marks and one tap per game come from these pieces (app.js)', () => {
  const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const tab = app.slice(app.indexOf('function gamesTab()'), app.indexOf('function topRow('));
  assert.match(tab, /const whole = wholeGames\(t, open\.map\(\(\[k\]\) => k\)\)/);
  assert.match(tab, /\$\{tourGo\(t, whole\)\}\s*<\/div>/, 'the button ends the tournament card');
  assert.match(tab, /<div class="fair-sum mg-sum"><b>\$\{mine\}<\/b><small>за неделю<\/small><\/div>/);
  assert.match(tab, /gameItem\(k, \{[^}]*whole: whole\.includes\(k\)/);
  const open = app.slice(app.indexOf('  gameOpen: (game) => {'), app.indexOf('  buy: (id)'));
  assert.match(open, /item\.querySelector\('\.gi-rec'\)\.setAttribute\('aria-expanded', on\)/, '«▾» says it is open, not the row that plays');
  assert.doesNotMatch(open, /\.game-row/);
  // a game played from its row and left with ✕ has set S.gameOpen with no redraw: «▾» of the open one still closes it
  assert.match(open, /const shown = \$app\.querySelector\('\.game-item\.open'\)\?\.dataset\.game \|\| null;\s*S\.gameOpen = shown === game \? null : game;/);
});

test('every game has a rules card; its numbers are the ones in the game code', () => {
  for (const [k, gm] of Object.entries(GAMES)) {
    assert.ok(Array.isArray(gm.rules) && gm.rules.length && gm.rules.every((r) => r.length === 2), `GAMES.${k}.rules`);
    assert.ok(gm.how && !/[.!]$/.test(gm.how), `GAMES.${k}.how`);
  }
  const src = fs.readFileSync(new URL('../public/games.js', import.meta.url), 'utf8');
  const body = (fn) => { const at = src.indexOf(`function ${fn}(`); assert.ok(at >= 0, fn); return src.slice(at, src.indexOf('\n}\n', at)); };
  // «Рыбный дождь»: a fish +10, a star +25, a cucumber −20
  assert.deepEqual(GAMES.catch.rules, [['🐟', '+10'], ['⭐', '+25'], ['🥒', '−20']]);
  assert.equal(GAMES.catch.how, 'Води пальцем где угодно');
  assert.match(body('catchGame'), /\(it\.type === 'star' \? 25 : 10\)/);
  assert.match(body('catchGame'), /type === 'bomb' \? '🥒'/);
  assert.match(body('catchGame'), /score = Math\.max\(0, score - 20\)/);
  // «Лазерная точка»: +10 a catch, ×2 from four in a row
  assert.deepEqual(GAMES.laser.rules, [['🔴', '+10'], ['4 подряд', '×2']]);
  assert.match(body('laserGame'), /const pts = 10 \* mult\(\)/);
  assert.match(body('laserGame'), /combo >= 4 \? 2 : 1/);
  // «Прыжок на шкаф»: the green zone +10, its centre +25, a miss costs one of three lives
  assert.deepEqual(GAMES.power.rules, [['🟩', '+10'], ['центр', '+25'], ['мимо', '−❤️']]);
  assert.match(body('powerGame'), /\(perfect \? 25 : 10\)/);
  assert.match(body('powerGame'), /lives = 3/);
  assert.match(body('powerGame'), /lives--/);
  // «Охота на мышей»: a mouse +10, the golden one +30, the dog −20
  assert.deepEqual(GAMES.mice.rules, [['🐭', '+10'], ['🐭⭐', '+30'], ['🐶', '−20']]);
  assert.match(body('miceGame'), /h\.kind === 'gold' \? 30 : 10/);
  assert.match(body('miceGame'), /score = Math\.max\(0, score - 20\)/);
  // «Кошачья память»: eight pairs, a mistake −25, the faster the more
  assert.deepEqual(GAMES.memory.rules, [['✨', '8 пар'], ['ошибка', '−25']]);
  assert.match(body('memoryGame'), /const FACES = \[('[^']+', ){7}'[^']+'\]/);
  assert.match(body('memoryGame'), /1200 - 12 \* el - 25 \* mistakes/);
});

test('the rules card: icons big, words small, a loss in red, how to play under it', () => {
  const c = rulesCard(GAMES.catch);
  assert.match(c, /<span>🐟<b>\+10<\/b><\/span><span>⭐<b>\+25<\/b><\/span><span class="bad">🥒<b>−20<\/b><\/span>/);
  assert.match(c, /<p class="how">👆 Води пальцем где угодно<\/p>/);
  assert.match(rulesCard(GAMES.power), /<span><small>центр<\/small><b>\+25<\/b><\/span><span class="bad"><small>мимо<\/small><b>−❤️<\/b><\/span>/);
  assert.match(rulesCard(GAMES.mice), /<span>🐭⭐<b>\+30<\/b><\/span>/);
  assert.match(rulesCard(GAMES.memory), /<span>✨<b>8 пар<\/b><\/span><span class="bad"><small>ошибка<\/small><b>−25<\/b><\/span>/);
  assert.equal(rulesCard(undefined), '');
});

test('coin steps: the reached one, the next one; a playful cat gets its +50% everywhere', () => {
  assert.deepEqual(coinLadder(130), { steps: GAME_COIN_STEPS, at: -1, next: GAME_COIN_STEPS[0] });
  assert.deepEqual(coinLadder(720).at, 2);
  assert.deepEqual(coinLadder(720).next, { score: 800, coins: 30 });
  assert.deepEqual(coinLadder(900), { steps: GAME_COIN_STEPS, at: 3, next: null });
  assert.deepEqual(coinLadder(400, 1.5).steps.map((s) => s.coins), [8, 15, 30, 45]);
  assert.equal(gainText(0.53), '+0.5');
  assert.equal(gainText(2.57), '+2.6');
  assert.equal(gainText(1), '+1');
  assert.equal(gainText(0.04), '');
});

test('the chat line: the place, what went to the tournament, or what the game added and from which place', () => {
  assert.equal(chatLine({ chatRank: 5, chats: 9, chatWas: 5, chatGain: 0, best: 540 }), 'Чат: <b>5-е</b> из 9 · в турнир идёт рекорд 540');
  assert.equal(chatLine({ chatRank: 4, chats: 9, chatWas: 5, chatGain: 80, best: 720 }), 'Чату <b>+80</b> · <b>4-е</b> из 9 <span class="up">▲ было 5-е</span>');
  assert.equal(chatLine({ chatRank: 4, chats: 9, chatWas: 4, chatGain: 30, best: 720 }), 'Чату <b>+30</b> · <b>4-е</b> из 9');
  assert.equal(chatLine({ chatRank: 9, chats: 9, chatWas: null, chatGain: 130, best: 130 }), 'Чату <b>+130</b> · <b>9-е</b> из 9');
  assert.equal(chatLine({ chatRank: 0 }), '');
});

const alive = { status: 'alive', traits: [] };
const done = (over) => ({ score: 130, best: 610, newRecord: false, rewards: { coins: 0, xp: 6, stat: 'agility', gain: 0.53, mood: 8, next: 200 }, chatRank: 4, chats: 9, chatWas: 4, chatGain: 0, ...over });

test('result: steps as tiles, the next one dashed, how far it is; no «+0 🪙»; the stat with one decimal', () => {
  const h = resultSheet(done(), 'laser', { left: 4, pet: alive });
  assert.match(h, /<h3>🔴 Лазерная точка<\/h3>/);
  assert.match(h, /<div class="result-big">130<\/div>/);
  assert.match(h, /рекорд недели <b>610<\/b>/);
  assert.match(h, /<span class="next"><b>🪙 5<\/b>200\+<\/span><span><b>🪙 10<\/b>400\+<\/span>/);
  assert.doesNotMatch(h, /class="got"|class="past"/);
  assert.match(h, /ещё 70 очков — и 🪙 5 за игру/);
  assert.doesNotMatch(h, /\+0 🪙|🪙 \+0|\+0\.53/);
  assert.match(h, /<span>\+0\.5 🐾 ловкости<\/span><span>\+8 😸<\/span>/); // no «опыт» (idea 29)
  assert.match(h, /Чат: <b>4-е<\/b> из 9 · в турнир идёт рекорд 610/);
  assert.match(h, /<i class="on"><\/i><i class="on"><\/i><i class="on"><\/i><i class="on"><\/i><i><\/i><i><\/i><\/span>с наградой ещё 4 из 6/);
  assert.match(h, /data-x="again">🔁 Ещё раз<\/button><button class="btn secondary" data-x="share">📣 Похвастаться/);
  noBraces(h);
});

test('result with a record: the bonus, the reached step filled, the chat moved up, rewards over for today', () => {
  const r = done({ score: 720, best: 720, newRecord: true, rewards: { coins: 30, xp: 21, stat: 'agility', gain: 2.57, mood: 8, next: 800 }, chatRank: 4, chatWas: 5, chatGain: 80 });
  const h = resultSheet(r, 'catch', { left: 0, pet: alive });
  assert.match(h, /🎉 Новый рекорд <span class="nw">недели · \+10 🪙<\/span>/);
  assert.match(h, /<span class="past"><b>🪙 5<\/b>200\+<\/span><span class="past"><b>🪙 10<\/b>400\+<\/span><span class="got"><b>🪙 20<\/b>600\+<\/span><span class="next"><b>🪙 30<\/b>800\+<\/span>/);
  assert.match(h, /ещё 80 очков — и 🪙 30 за игру/);
  assert.match(h, /<span class="coin">\+30 🪙<\/span><span>\+2\.6 🐾 ловкости<\/span>/);
  assert.match(h, /Чату <b>\+80<\/b> · <b>4-е<\/b> из 9 <span class="up">▲ было 5-е<\/span>/);
  assert.match(h, /награды завтра/);
  // the first game of the week is a record without the bonus
  const first = resultSheet({ ...r, rewards: { ...r.rewards, coins: 20 } }, 'catch', { left: 5, pet: alive });
  assert.match(first, /🎉 Новый рекорд недели<\/p>/);
  // the top step: nothing above it
  assert.match(resultSheet(done({ score: 900, rewards: { ...r.rewards, coins: 30 } }), 'catch', { left: 1, pet: alive }), /<span class="got"><b>🪙 30<\/b>800\+<\/span><\/div><p class="coin-next">высшая ступень 🎉<\/p>/);
});

test('result of a playful cat: its steps and its bonus add up to what it got', () => {
  const r = done({ score: 650, best: 650, newRecord: true, rewards: { coins: 45, xp: 19, stat: 'strength', gain: 1.2, mood: 8, next: 800 } });
  const h = resultSheet(r, 'mice', { left: 2, pet: { status: 'alive', traits: ['playful', 'neat'] } });
  assert.match(h, /<span class="got"><b>🪙 30<\/b>600\+<\/span><span class="next"><b>🪙 45<\/b>800\+<\/span>/);
  assert.match(h, /Новый рекорд <span class="nw">недели · \+15 🪙<\/span>/);
  assert.match(h, /\+45 🪙/);
  assert.match(h, /\+1\.2 💪 силы/);
});

test('no rewards: no steps; a kitten in the box past the day\'s games reads «награды завтра» like anyone (31.12)', () => {
  const none = resultSheet(done({ rewards: null }), 'catch', { left: 0, pet: alive });
  assert.doesNotMatch(none, /coin-steps|опыта/);
  assert.match(none, /Чат: <b>4-е<\/b>/);
  assert.match(none, /награды завтра/);
  const egg = resultSheet(done({ rewards: null }), 'catch', { left: 0, pet: { status: 'egg', traits: [] } });
  assert.match(egg, /награды завтра/);
  assert.doesNotMatch(egg, /копилк|начнутся, когда/, 'nothing went into the piggy bank');
});

test('«Похвастаться» says the same words for everyone', () => {
  const s = bragText({ score: 720, chatRank: 4, chats: 9 }, 'catch', 'Тестовый чат');
  assert.equal(s, '🐟 720 очков в игре «Рыбный дождь» за чат «Тестовый чат»! Мы на 4-м месте из 9. Побьёшь? 😏');
  assert.doesNotMatch(s, /набрал|[{}]/);
  assert.equal(bragText({ score: 1, chatRank: 1, chats: 1 }, 'laser', ''), '🔴 1 очко в игре «Лазерная точка»! Мы на 1-м месте из 1. Побьёшь? 😏');
});

// --- the server: what the result sheet needs, the numbers unchanged
function home() {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  for (const [chat, name] of [[-1, 'Альфа'], [-2, 'Бета'], [-3, 'Гамма'], [-4, 'Дельта']]) {
    game.upsertChat(chat, name);
    for (const id of [1, 2, 3]) game.touchMember(chat, { id, first_name: `Игрок ${id}` });
    game.createPet(chat, 1, { name });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chat, i);
  }
  const play = (chat, user, gm, score) => {
    const { sid } = game.startGame(chat, user, gm);
    game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 31e3, sid);
    return game.finishGame(user, sid, score);
  };
  return { game, play };
}

test('a finished game says what it added to the chat, the place before and the rewarded games left', () => {
  const { game, play } = home();
  game.db.prepare('INSERT INTO game_scores VALUES (?,?,?,?,?,1)').run(weekKey(), -2, 2, 'catch', 500);
  const a = play(-1, 1, 'catch', 300);
  assert.deepEqual([a.chatWas, a.chatRank, a.chats, a.chatGain, a.gamesLeft], [null, 2, 2, 300, REWARDED_GAMES_PER_DAY - 1]);
  const b = play(-1, 1, 'catch', 600);
  assert.deepEqual([b.chatWas, b.chatRank, b.chatGain, b.gamesLeft], [2, 1, 300, REWARDED_GAMES_PER_DAY - 2]);
  const c = play(-1, 1, 'laser', 0);
  assert.deepEqual([c.chatWas, c.chatRank, c.chatGain], [1, 1, 0]);
  const d = play(-1, 2, 'catch', 100);
  assert.equal(d.chatGain, 100, 'another player of the chat adds too');
  assert.equal(d.gamesLeft, REWARDED_GAMES_PER_DAY - 1, 'the limit is per player');
});

test('a finished game says how far the next place is, as the tournament card counts it; the leader its lead (idea 26)', () => {
  const { game, play } = home();
  const ins = game.db.prepare('INSERT INTO game_scores VALUES (?,?,?,?,?,1)');
  ins.run(weekKey(), -2, 2, 'catch', 900);
  ins.run(weekKey(), -3, 2, 'catch', 500);
  const a = play(-1, 1, 'catch', 300);
  assert.deepEqual([a.chatRank, a.chatGap, a.chatLead], [3, 201, 0], '500 − 300 + 1 to pass the 2nd');
  assert.equal(game.tournament(-1, 1).mine.gapUp, a.chatGap, 'the same number as «Ещё 201 очко, и вы 2-е»');
  const b = play(-1, 1, 'laser', 250);
  assert.deepEqual([b.chatRank, b.chatGap, b.chatLead], [2, 351, 0]);
  const c = play(-1, 2, 'laser', 700);
  assert.deepEqual([c.chatRank, c.chatGap, c.chatLead], [1, 0, 350], '1250 − 900');
  ins.run(weekKey(), -2, 3, 'laser', 350);
  const d = play(-1, 3, 'catch', 0);
  assert.deepEqual([d.chatRank, d.chatGap, d.chatLead], [2, 1, 0], 'level, and the other one stands higher: one point more passes it');
  // the result reads them under the chat line, next to «🔁 Ещё раз»
  assert.equal(gapLine(a), 'ещё 201 — и 2-е');
  assert.equal(gapLine(c), 'отрыв 350');
  assert.equal(gapLine(d), 'ещё 1 — и 1-е');
});

test('the result: under «Чату +300 · 3-е из 9» «ещё 41 — и 2-е», the leader «отрыв 710»; nothing alone or level', () => {
  assert.equal(gapLine({ chatRank: 3, chats: 9, chatGap: 41, chatLead: 0 }), 'ещё 41 — и 2-е');
  assert.equal(gapLine({ chatRank: 1, chats: 9, chatGap: 0, chatLead: 710 }), 'отрыв 710');
  assert.equal(gapLine({ chatRank: 1, chats: 1, chatGap: 0, chatLead: 0 }), '', 'alone in the league');
  assert.equal(gapLine({ chatRank: 1, chats: 3, chatGap: 0, chatLead: 0 }), '', 'level with the 2nd');
  assert.equal(gapLine({ chatRank: 0 }), '');
  const h = resultSheet(done({ score: 300, chatRank: 3, chatWas: 4, chatGain: 300, chatGap: 41 }), 'mice', { left: 4, pet: alive });
  assert.match(h, /<p class="rs-chat">Чату <b>\+300<\/b> · <b>3-е<\/b> из 9 <span class="up">▲ было 4-е<\/span><span class="rs-gap">ещё 41 — и 2-е<\/span><\/p>\s*<p class="rs-left">/);
  assert.match(h, /rs-gap[^]*data-x="again">🔁 Ещё раз/, 'next to «🔁 Ещё раз»');
  assert.match(resultSheet(done({ chatRank: 1, chatWas: 1, chatGain: 0, chatLead: 710 }), 'mice', { left: 4, pet: alive }),
    /<p class="rs-chat">Чат: <b>1-е<\/b> из 9 · в турнир идёт рекорд 610<span class="rs-gap">отрыв 710<\/span><\/p>/);
  assert.doesNotMatch(resultSheet(done({ chatRank: 1, chats: 1, chatGain: 0 }), 'mice', { left: 4, pet: alive }), /rs-gap/);
  noBraces(h);
});

test('the weekly prizes on the screen are the ones paid', () => {
  assert.deepEqual(WEEK_PRIZES, [300, 200, 100]);
  assert.equal(WEEK_PRIZE_REST, 20);
  const { game } = home();
  const ins = game.db.prepare('INSERT INTO game_scores VALUES (?,?,?,?,?,1)');
  [-1, -2, -3, -4].forEach((chat, i) => ins.run(prevWeekKey(), chat, 1, 'catch', 400 - i * 100));
  const coins = () => [-1, -2, -3, -4].map((c) => game.getPet(c).coins);
  const before = coins();
  game.finalizeWeekIfNeeded();
  assert.deepEqual(coins().map((c, i) => c - before[i]), [...WEEK_PRIZES, WEEK_PRIZE_REST]);
});
