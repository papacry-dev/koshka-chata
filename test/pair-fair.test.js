// The monthly show in two leagues from January 2027 (the owner, 31.12: «в — своя выставка»), like the weekly tournament
// (test/pair-league.test.js): groups show their cats among groups, pairs «на двоих» among pairs. Places, «N-е из M», the
// «Кто милее?» pairs, the results, the awards and the coins are counted within the league. The coins are paid always, as in
// the tournament (the owner, 31.12: «как в турнире»); a pair show's medals only with PAIR_LEAGUE_MEDALS_MIN pairs. «Любовь чата» is
// counted as before (15 a person who cared, a pair reaches 30 at most): it only meets other pairs now.
// The December 2026 show is finalized on the 1st of January exactly as before: one list for everyone.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { isPairId } from '../src/util.js';
import { FAIR_LEAGUES_FROM, fairSplit, fairCategoryName, PAIR_LEAGUE_MEDALS_MIN, FAIR_WEIGHTS, g } from '../public/shared.js';
import { fairStatus, fairPrizes, leagueTabs } from '../public/games.js';
import { cardHTML } from '../public/cat-card.js';
import { objectLiteral } from '../scripts/check.js';

const DEC = '2026-12', JAN = '2027-01';
const noon = (y, m, d) => Date.UTC(y, m - 1, d, 12); // the same day in the game's time (TZ_OFFSET)
const IN_DEC = noon(2026, 12, 15), JAN_1 = noon(2027, 1, 1), IN_JAN = noon(2027, 1, 15), FEB_1 = noon(2027, 2, 1), IN_FEB = noon(2027, 2, 15);
const CHAT = /(^|[^а-яё])чат/i; // «чат», «чата»; not «клетчатка»

function world() {
  const sent = [];
  const game = new Game(openDb(':memory:'), { notify: (chat, text, opts = {}) => sent.push({ chat, text, opts }), edit: () => {}, react: () => {} });
  let groups = 0, people = 5000;
  const hatch = (chat, by, name, gender) => {
    game.createPet(chat, by, { name, gender });
    for (let i = 1; i <= config.hatchWarmers; i++) game.warmEgg(chat, by + i * 100000);
  };
  /** A group with its cat and its own player, who votes from it. */
  const group = (name, gender = 'f') => {
    const chat = -(++groups), user = ++people;
    game.upsertChat(chat, `Тестовая группа ${groups}`);
    game.touchMember(chat, { id: user, first_name: `Игрок ${user}` });
    hatch(chat, user, name, gender);
    return { chat, user, name, gender };
  };
  /** A pair «на двоих» by invitation, both people in it. */
  const pair = (name, gender = 'f') => {
    const a = { id: ++people, first_name: `Игрок ${people}` }, b = { id: ++people, first_name: `Игрок ${people}` };
    const { chat, invite } = game.createPair(a);
    game.joinPair(invite, b);
    hatch(chat, a.id, name, gender);
    return { chat, user: a.id, other: b.id, name, gender };
  };
  /** Signs the cats up for the show of that time's month; their joy falls in this order, so the first one leads. */
  const enter = (when, homes, top = 90) => homes.forEach((h, i) => {
    game.fairRegister(h.chat, when);
    game.db.prepare('UPDATE pets SET mood = ?, mood_sum = 0, stat_hours = 0 WHERE chat_id = ?').run(top - i * 5, h.chat);
  });
  /** Every pair of cats a person is shown until all are judged: [a, b] chat ids, one vote each. */
  const judgeAll = (home, user, opts) => {
    const seen = [];
    for (let i = 0; i < 29; i++) {
      const r = game.fairPair(home.chat, user, opts);
      if (!r.pair) return { seen, end: r };
      seen.push(r.pair.map((c) => c.chat_id));
      game.fairVote(home.chat, user, r.pair[0].chat_id);
    }
    return assert.fail('the pairs never end');
  };
  const rows = (month) => game.db.prepare('SELECT * FROM fair_results WHERE month = ?').all(month);
  const row = (month, home) => game.db.prepare('SELECT * FROM fair_results WHERE month = ? AND chat_id = ?').get(month, home.chat);
  const medals = (home, month) => game.getPet(home.chat).medals.filter((m) => m.period === month).map((m) => [m.type, m.label]);
  const coins = (homes) => homes.map((h) => game.getPet(h.chat).coins);
  /** What the bot sent about this home: a group's post, or the copies to each of the two of a pair. */
  const textsTo = (home) => sent.filter((m) => (m.opts.linkChat ?? m.chat) === home.chat).map((m) => m.text);
  return { game, sent, group, pair, enter, judgeAll, rows, row, medals, coins, textsTo };
}

/** The results post, word for word as the show has always written it; the pair league's own words from January. */
function resultText(pet, r, of, awards, coins, { love = 'Любовь чата', wait = '' } = {}) {
  const aw = awards.length ? `\n\nНаграды:\n${awards.join('\n')}` : '';
  return g(pet.gender, `🏆 Итоги кошачьей выставки!\n\n${pet.name} занял{|а} ${r.rank} место из ${of}\n✨ Красота: ${r.beauty}\n🐾 Грация: ${r.fitness}\n😸 Радость жизни: ${r.joy}\n💞 ${love}: ${r.friendship}\n⭐ Итог: ${r.total}${aw}${wait}\n\n+${coins} 🪙 в копилку. Новая выставка уже открыта — записывайтесь!`);
}

test(`the show is in two leagues from ${FAIR_LEAGUES_FROM}: December 2026 is the last one for everyone together`, () => {
  assert.equal(FAIR_LEAGUES_FROM, '2027-01');
  assert.deepEqual(['2026-11', DEC, JAN, '2027-02', '2028-01'].map(fairSplit), [false, false, true, true, true]);
});

test('December 2026 as before: groups and pairs in one list — places, «Кто милее?», results, medals, the post', () => {
  const { game, sent, group, pair, enter, judgeAll, rows, row, medals, coins, textsTo } = world();
  const p1 = pair('Персик', 'm'), p2 = pair('Ириска');
  const g1 = group('Мурка'), g2 = group('Барсик', 'm'), g3 = group('Пушок', 'm');
  const all = [p1, p2, g1, g2, g3];
  enter(IN_DEC, all); // the pairs lead

  const fg = game.fair(g1.chat, g1.user, IN_DEC), fp = game.fair(p2.chat, p2.user, IN_DEC);
  assert.equal(fg.month, DEC);
  assert.deepEqual([fg.split, fg.participants, fg.place], [false, 5, 3], 'the group is third of five, after two pairs');
  assert.deepEqual([fp.split, fp.participants, fp.place], [false, 5, 2]);

  const { seen, end } = judgeAll(g3, g3.user, { now: IN_DEC });
  assert.equal(end.allVoted, true);
  assert.equal(seen.length, 6, 'four other cats: every pair of them');
  assert.ok(seen.some(([a, b]) => isPairId(a) !== isPairId(b)), 'a pair cat meets a group cat');
  assert.equal(game.fairPair(g2.chat, g2.user, { league: 'pairs', now: IN_DEC }).league, null, 'no leagues to pick in December');

  game.db.prepare('UPDATE fair_entries SET elo = 1000, votes = 0').run(); // the order by joy only
  const before = coins(all);
  sent.length = 0;
  game.finalizeMonthIfNeeded(JAN_1);
  assert.deepEqual(rows(DEC).sort((a, b) => a.rank - b.rank).map((r) => r.chat_id), all.map((h) => h.chat), 'one ranking 1..5');
  const cats = ['beauty', 'fitness', 'joy', 'friendship'];
  assert.deepEqual(medals(p1, DEC).map(([t]) => t), ['gold', ...cats], 'the old labels, no league in them');
  assert.deepEqual(medals(p1, DEC)[0], ['gold', '🥇 Победитель выставки']);
  assert.deepEqual(medals(p1, DEC)[4], ['friendship', '💞 Самый любящий чат']);
  assert.deepEqual([medals(p2, DEC), medals(g1, DEC), medals(g2, DEC)], [[['silver', '🥈 Серебро выставки']], [['bronze', '🥉 Бронза выставки']], []]);
  assert.deepEqual(coins(all).map((c, i) => c - before[i]), [2050, 650, 450, 50, 50]);

  const pet = (h) => game.getPet(h.chat);
  assert.deepEqual(textsTo(p2), Array(2).fill(resultText(pet(p2), row(DEC, p2), 5, ['🥈 Серебро выставки'], 650)), 'both of the pair, the words of before');
  assert.deepEqual(textsTo(g1), [resultText(pet(g1), row(DEC, g1), 5, ['🥉 Бронза выставки'], 450)]);
  assert.deepEqual(textsTo(g3), [resultText(pet(g3), row(DEC, g3), 5, [], 50)]);
});

test('January 2027: a group is placed among groups, a pair among pairs', () => {
  const { game, group, pair, enter } = world();
  const pairs = [pair('Персик', 'm'), pair('Ириска'), pair('Снежок', 'm')];
  const groups = [group('Мурка'), group('Барсик', 'm'), group('Пушок', 'm'), group('Рыжик', 'm')];
  enter(IN_JAN, [...pairs, ...groups]); // the pairs have more joy: they still do not push the groups down
  const late = group('Соня');

  const f1 = game.fair(groups[0].chat, groups[0].user, IN_JAN);
  assert.deepEqual([f1.month, f1.split, f1.league, f1.participants, f1.place, f1.gapUp], [JAN, true, 'groups', 4, 1, null]);
  const f4 = game.fair(groups[3].chat, groups[3].user, IN_JAN);
  assert.deepEqual([f4.participants, f4.place], [4, 4], 'the last of four groups, not of seven homes');
  const p2 = game.fair(pairs[1].chat, pairs[1].user, IN_JAN);
  assert.deepEqual([p2.league, p2.participants, p2.place], ['pairs', 3, 2]);
  const p1 = game.fair(pairs[0].chat, pairs[0].user, IN_JAN);
  assert.ok(Math.abs(p2.gapUp - (p1.preview.total - p2.preview.total)) < 0.01, 'the points to the next pair up');
  const out = game.fair(late.chat, late.user, IN_JAN);
  assert.deepEqual([out.registered, out.participants], [false, 4], 'rivals of a group that is not in yet: the groups');
});

test('«Кто милее?» from January: two cats of one league — the home\'s own, or the other one the switch asks for', () => {
  const { game, group, pair, enter, judgeAll } = world();
  const groups = [group('Мурка'), group('Барсик', 'm'), group('Пушок', 'm'), group('Рыжик', 'm')];
  const pairs = [pair('Персик', 'm'), pair('Ириска'), pair('Снежок', 'm')];
  enter(IN_JAN, [...groups, ...pairs]);
  const groupsOnly = (seen) => seen.flat().every((id) => !isPairId(id));
  const pairsOnly = (seen) => seen.flat().every((id) => isPairId(id));

  const a = judgeAll(groups[0], groups[0].user, { now: IN_JAN });
  assert.deepEqual([a.seen.length, groupsOnly(a.seen), a.end.allVoted, a.end.league], [3, true, true, 'groups'], 'three other groups');
  const b = judgeAll(groups[0], groups[0].user, { league: 'pairs', now: IN_JAN });
  assert.deepEqual([b.seen.length, pairsOnly(b.seen), b.end.league], [3, true, 'pairs'], 'all three pairs, never with a group');
  const c = judgeAll(pairs[0], pairs[0].user, { now: IN_JAN });
  assert.deepEqual([c.seen.length, pairsOnly(c.seen), c.end.league], [1, true, 'pairs'], 'a pair\'s own league first, its own cat out');
  const d = judgeAll(pairs[0], pairs[0].user, { league: 'groups', now: IN_JAN });
  assert.deepEqual([d.seen.length, groupsOnly(d.seen)], [6, true], 'a pair may judge the groups too');

  const solo = game.fairPair(pairs[1].chat, pairs[1].other, { league: 'pairs', now: IN_JAN });
  assert.deepEqual(solo.pair.map((x) => x.chat_id).sort(), [pairs[0].chat, pairs[2].chat].sort());
  assert.equal(game.fairPair(groups[1].chat, groups[1].user, { league: 'cats', now: IN_JAN }).league, 'groups', 'an unknown league is the own one');
  // the vote moves the cats of one league only
  const elo = game.db.prepare('SELECT chat_id, elo FROM fair_entries WHERE month = ?').all(JAN);
  const sum = (pairs) => elo.filter((e) => isPairId(e.chat_id) === pairs).reduce((s, e) => s + e.elo, 0);
  assert.ok(Math.abs(sum(true) - 3000) < 1e-9 && Math.abs(sum(false) - 4000) < 1e-9, 'what a pair wins, another pair loses');
});

test('January results: each league its own places, awards, medals and coins', () => {
  const { game, sent, group, pair, enter, rows, row, medals, coins, textsTo } = world();
  const pairs = [pair('Персик', 'm'), pair('Ириска'), pair('Снежок', 'm'), pair('Зефирка'), pair('Уголёк', 'm')];
  const groups = [group('Мурка'), group('Барсик', 'm'), group('Пушок', 'm'), group('Рыжик', 'm')];
  enter(IN_JAN, [...pairs, ...groups]); // in one list the pairs would take every medal
  // people's favourites: enough votes for one cat in each league
  game.db.prepare('UPDATE fair_entries SET votes = 12 WHERE month = ? AND chat_id IN (?, ?)').run(JAN, groups[2].chat, pairs[3].chat);
  const homes = [...pairs, ...groups];
  const before = coins(homes);
  sent.length = 0;
  game.finalizeMonthIfNeeded(FEB_1);

  const rank = (h) => row(JAN, h).rank;
  assert.deepEqual(groups.map(rank), [1, 2, 3, 4]);
  assert.deepEqual(pairs.map(rank), [1, 2, 3, 4, 5]);
  assert.equal(rows(JAN).length, 9);

  const cats = (h) => [
    ['beauty', g(h.gender, '✨ {Красавчик|Красотка} месяца')], ['fitness', g(h.gender, '🐾 {Самый грациозный|Самая грациозная}')], ['joy', '😸 Душа компании'],
  ];
  assert.deepEqual(groups.map((h) => medals(h, JAN)), [
    [['gold', '🥇 Победитель выставки'], ...cats(groups[0]), ['friendship', '💞 Самый любящий чат']],
    [['silver', '🥈 Серебро выставки']], [['bronze', '🥉 Бронза выставки'], ['people', '❤️ Народный любимец']], [],
  ], 'the groups: the show they always had');
  assert.deepEqual(pairs.map((h) => medals(h, JAN)), [
    [['gold', '🥇 Победитель выставки пар'], ...cats(pairs[0]), ['friendship', '💞 Самый любящий дом']],
    [['silver', '🥈 Серебро выставки пар']], [['bronze', '🥉 Бронза выставки пар']], [['people', '❤️ Народный любимец']], [],
  ], 'the pairs: their own medals');
  assert.deepEqual(coins(homes).map((c, i) => c - before[i]), [2050, 650, 450, 300, 50, 2050, 650, 700, 50]);

  // the post: the league's own count and, for a pair, the pair's words
  const pet = (h) => game.getPet(h.chat);
  const pairAwards = ['🥇 Победитель выставки пар', '✨ Красавчик месяца', '🐾 Самый грациозный', '😸 Душа компании', '💞 Самый любящий дом'];
  assert.deepEqual(textsTo(pairs[0]), Array(2).fill(resultText(pet(pairs[0]), row(JAN, pairs[0]), '5 пар', pairAwards, 2050, { love: 'Любовь дома' })));
  assert.deepEqual(textsTo(pairs[4]), Array(2).fill(resultText(pet(pairs[4]), row(JAN, pairs[4]), '5 пар', [], 50, { love: 'Любовь дома' })));
  assert.deepEqual(textsTo(groups[1]), [resultText(pet(groups[1]), row(JAN, groups[1]), 4, ['🥈 Серебро выставки'], 650)]);
  for (const h of pairs) for (const t of textsTo(h)) { assert.doesNotMatch(t, CHAT, t); assert.doesNotMatch(t, /[{}|]/); }
  assert.equal(sent.length, groups.length + pairs.length * 2, 'one post a home, as before (no new posts)');
});

test(`a pair show of fewer than ${PAIR_LEAGUE_MEDALS_MIN} pairs: places and coins as everywhere (like the tournament); medals wait for more pairs`, () => {
  const { game, sent, group, pair, enter, row, medals, coins, textsTo } = world();
  const pairs = [pair('Персик', 'm'), pair('Ириска'), pair('Снежок', 'm'), pair('Зефирка')];
  const lone = group('Мурка');
  enter(IN_JAN, [...pairs, lone]);
  game.db.prepare('UPDATE fair_entries SET votes = 12 WHERE month = ? AND chat_id = ?').run(JAN, pairs[1].chat);
  const before = coins([...pairs, lone]);
  sent.length = 0;
  game.finalizeMonthIfNeeded(FEB_1);

  assert.deepEqual(pairs.map((h) => row(JAN, h).rank), [1, 2, 3, 4]);
  assert.deepEqual(pairs.map((h) => medals(h, JAN)), [[], [], [], []], 'four pairs: no medals');
  const got = coins(pairs).map((c, i) => c - before[i]);
  const paid = pairs.map((h) => 50 + JSON.parse(row(JAN, h).awards).reduce((a, x) => a + x.coins, 0));
  assert.deepEqual(got, paid, 'the coins of the places and the categories are paid');
  assert.ok(got[0] >= 1050, 'the first pair gets the 1000 of the first place');
  assert.ok(JSON.parse(row(JAN, pairs[0]).awards).some((a) => a.type === 'gold' && a.label === '🥇 Победитель выставки пар'));
  const [one, other] = textsTo(pairs[0]);
  assert.equal(one, other, 'both people of the pair read the same');
  assert.match(one, /\n\nПризы:\n🥇 Победитель выставки пар/, 'prizes, not «Награды»: no medal is kept');
  assert.ok(one.includes(`\n\n🏅 Медали — когда на выставке ${PAIR_LEAGUE_MEDALS_MIN} пар`));
  assert.ok(one.includes(`+${got[0]} 🪙 в копилку`));
  assert.match(one, /из 4 пар/);
  assert.match(one, /💞 Любовь дома: /);

  assert.deepEqual(medals(lone, JAN).map(([t]) => t), ['gold', 'beauty', 'fitness', 'joy', 'friendship'], 'a group wins even alone');
  assert.equal(game.getPet(lone.chat).coins - before[4], 2050);
  assert.match(textsTo(lone)[0], /Мурка заняла 1 место из 1\n/);
});

test('each month is finalized once, even after a restart', () => {
  const { game, group, pair, enter, rows, coins } = world();
  const homes = [pair('Персик', 'm'), pair('Ириска'), pair('Снежок', 'm'), pair('Зефирка'), pair('Уголёк', 'm'), group('Мурка'), group('Барсик', 'm')];
  enter(IN_JAN, homes);
  game.finalizeMonthIfNeeded(FEB_1);
  const paid = [coins(homes), homes.map((h) => game.getPet(h.chat).medals.length)];
  game.finalizeMonthIfNeeded(FEB_1);
  new Game(game.db, { notify: () => {} }).finalizeMonthIfNeeded(IN_FEB);
  assert.deepEqual([coins(homes), homes.map((h) => game.getPet(h.chat).medals.length)], paid);
  assert.equal(rows(JAN).length, homes.length);
});

test('the show tab: from February the winners of the own league; in January the December ones of everyone', () => {
  const { game, group, pair, enter } = world();
  const pairs = [pair('Персик', 'm'), pair('Ириска'), pair('Снежок', 'm'), pair('Зефирка'), pair('Уголёк', 'm')];
  const groups = [group('Мурка'), group('Барсик', 'm'), group('Пушок', 'm'), group('Рыжик', 'm')];
  enter(IN_DEC, [pairs[0], groups[0], pairs[1], groups[1]]);
  game.finalizeMonthIfNeeded(JAN_1);
  enter(IN_JAN, [...pairs, ...groups]);

  const jan = game.fair(groups[2].chat, groups[2].user, IN_JAN);
  assert.deepEqual([jan.prevMonth, jan.prevSplit], [DEC, false]);
  assert.deepEqual(jan.podium.map((r) => r.chat_id), [pairs[0].chat, groups[0].chat, pairs[1].chat], 'December: one podium');

  game.finalizeMonthIfNeeded(FEB_1);
  const fg = game.fair(groups[1].chat, groups[1].user, IN_FEB), fp = game.fair(pairs[3].chat, pairs[3].user, IN_FEB);
  assert.deepEqual([fg.prevMonth, fg.prevSplit], [JAN, true]);
  assert.deepEqual(fg.podium.map((r) => r.chat_id), groups.slice(0, 3).map((h) => h.chat), 'a group sees the groups\' podium');
  assert.deepEqual(fp.podium.map((r) => r.chat_id), pairs.slice(0, 3).map((h) => h.chat), 'a pair sees the pairs\' podium');
  assert.deepEqual([fg.myLast.rank, fp.myLast.rank], [2, 4], 'the place in the own league');
  assert.ok(fp.podium.every((r) => Array.isArray(r.awards) && r.look && typeof r.look === 'object'));
});

test('the cat card: «в январе 2-е из 5 пар»; December\'s place is of the one list', () => {
  const { game, group, pair, enter } = world();
  const pairs = [pair('Персик', 'm'), pair('Ириска'), pair('Снежок', 'm'), pair('Зефирка'), pair('Уголёк', 'm')];
  const groups = [group('Мурка'), group('Барсик', 'm'), group('Пушок', 'm'), group('Рыжик', 'm')];
  enter(IN_DEC, [...groups, ...pairs]);
  game.finalizeMonthIfNeeded(JAN_1);
  enter(IN_JAN, [...pairs, ...groups]);
  game.finalizeMonthIfNeeded(FEB_1);

  const shows = (h) => game.petCard(h.chat, h.user).fair.shows;
  assert.deepEqual(shows(pairs[1]), [{ month: JAN, rank: 2, of: 5, league: 'pairs' }, { month: DEC, rank: 6, of: 9, league: null }]);
  assert.deepEqual(shows(groups[3]), [{ month: JAN, rank: 4, of: 4, league: 'groups' }, { month: DEC, rank: 4, of: 9, league: null }]);

  const html = (show) => cardHTML(CARD_STATE, { ...CARD, fair: { entered: true, month: '2027-02', shows: [show] } });
  assert.match(html({ month: JAN, rank: 2, of: 5, league: 'pairs' }), /в январе 2-е из 5 пар/);
  assert.match(html({ month: JAN, rank: 3, of: 21, league: 'pairs' }), /в январе 3-е из 21 пары/);
  assert.match(html({ month: JAN, rank: 4, of: 4, league: 'groups' }), /в январе 4-е из 4</);
  assert.match(html({ month: DEC, rank: 6, of: 9, league: null }), /в декабре 6-е из 9</);
});

// ---- the screen: what a pair reads (public/games.js, the pieces app.js puts on the «Выставка» tab)
const both = (html) => ['m', 'f'].map((sex) => g(sex, html));
const words = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('the show card of a pair: «2-е из 3 пар», «Пар на выставке: 3»; a group and December as before', () => {
  const f = (over) => ({ split: true, league: 'pairs', registered: true, participants: 3, place: 2, gapUp: 2.4, ...over });
  assert.equal(words(fairStatus(f())), 'Сейчас 2-е из 3 пар Ещё 3 очка, и вы 1-е');
  assert.equal(words(fairStatus(f({ participants: 21, place: 1, gapUp: null }))), 'Сейчас 1-е из 21 пары Впереди всех! Держитесь 🔥');
  assert.equal(words(fairStatus(f({ participants: 1, place: 1, gapUp: null }))), 'Сейчас 1-е из 1 пары Пока без соперников');
  assert.equal(words(fairStatus(f({ registered: false, place: null }))), 'Ждём вас! Пар на выставке: 3');
  assert.equal(words(fairStatus(f({ place: null, participants: 80 }))), 'В игре Пар на выставке: 80');
  // a group, and a pair in the December show of everyone: the words of before
  for (const over of [{ league: 'groups' }, { split: false }]) {
    assert.equal(words(fairStatus(f({ ...over, participants: 9, place: 5, gapUp: 0.2 }))), 'Сейчас 5-е из 9 Ещё 1 очко, и вы 4-е');
    assert.equal(words(fairStatus(f({ ...over, registered: false, participants: 9, place: null }))), 'Ждём вас! Соперников: 9');
    assert.equal(words(fairStatus(f({ ...over, participants: 90, place: null }))), 'В игре Участников: 90');
  }
});

test('the show prizes of a league: the coins always, a pair show\'s medals from 5 pairs', () => {
  const groups = fairPrizes('groups', 1);
  for (const n of ['1000', '600', '400', 'по 250', '250', '50']) assert.ok(groups.includes(`<b>${n}</b>`), n);
  assert.deepEqual(both(words(groups)).map((s) => s.slice(s.indexOf('Медали'))), ['Медали остаются у кота навсегда', 'Медали остаются у кошки навсегда']);
  assert.equal(fairPrizes('pairs', 5), groups, 'five pairs: the same show');
  const few = fairPrizes('pairs', 3);
  assert.match(words(few), new RegExp(`Медали — когда на выставке ${PAIR_LEAGUE_MEDALS_MIN} пар$`));
  assert.doesNotMatch(few, /навсегда/);
  for (const n of ['1000', '600', '400', 'по 250', '250', '50']) assert.ok(few.includes(`<b>${n}</b>`), `${n}: paid with few pairs too`);
  assert.doesNotMatch(few, /wait/, 'nothing is pale: the coins are paid');
});

test('the switch «👥 Группы · 💞 Пары» of the show has its own action; «Любовь дома» for a pair', () => {
  assert.match(leagueTabs('pairs', 'fairLeague'), /class="league-tab on" [^>]*data-a="fairLeague" data-v="pairs"/);
  assert.match(leagueTabs('pairs', 'fairLeague'), /data-a="fairLeague" data-v="groups"[^>]*>👥 Группы</);
  assert.match(leagueTabs('groups'), /data-a="league" data-v="groups"/, 'the tournament\'s as before');
  assert.equal(fairCategoryName('friendship', true), 'Любовь дома');
  assert.equal(fairCategoryName('friendship'), 'Любовь чата');
  for (const k of ['beauty', 'fitness', 'joy']) assert.equal(fairCategoryName(k, true), fairCategoryName(k));
  assert.deepEqual(FAIR_WEIGHTS, { beauty: 0.3, fitness: 0.25, joy: 0.3, friendship: 0.15 }, 'the weights are the owner\'s');
});

test('the «Выставка» tab: the switch over «Кто милее?» only in a show of two leagues; a pair calls its половинка', () => {
  const src = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(src, /\$\{f\.split \? leagueTabs\(fairShown\(\), 'fairLeague'\) : ''\}\s*\$\{voteBlock\(\)\}/, 'December has no switch');
  assert.match(src, /\$\{fairStatus\(f\)\}/);
  assert.match(src, /\$\{fairPrizes\(f\.split \? f\.league : 'groups', f\.participants\)\}/, 'December\'s prizes are the common ones');
  assert.match(src, /fairLeague: \(v\) => \{[^\n]*S\.fairLeague = v; S\.pair = null;/, 'the switch brings a pair of the other league');
  assert.match(src, /if \(v === 'fair'\) \{[^}]*S\.fairLeague = null;/, 'the tab opens on the own league');
  const cards = objectLiteral(src, 'FAIR_CARDS');
  assert.deepEqual([cards.friendship.go, cards.friendship.pairGo], ['Позвать своих', 'Позвать половинку']);
});

// the smallest state and card cardHTML draws (see test/cat-card.test.js)
const CARD_STATE = {
  me: { id: 1 }, chat: { kind: 'pair', house: null }, favorites: [], clicker: { level: 1, total: 0, power: 1, pairX: 2 },
  pet: { name: 'Ириска', gender: 'f', stage: 2, breed: '', branch: '', traits: [], hunger: 70, mood: 60, clean: 80, energy: 50, health: 100,
    strength: 5, agility: 5, age: { days: 30, care: 70, size: 20 }, medals: [], items: [], equipped: {} },
};
const CARD = {
  today: '2027-02-15', adopted: { day: '2026-12-01', by: null }, came: null, moves: 0, house: null, did: {}, meows: { asked: 0, heard: 0 },
  games: [], mischiefs: 0, sweet: 0, tour: { rank: null, of: 0, league: 'pairs' }, grace: 10, rename: { can: false, note: '' },
};
