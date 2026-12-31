// The author's statistics site (src/stats.js): periods by the game's days, the period before, who is new, what was paid,
// the kept days, and who may look.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config, HOUR, DAY, dayKey, monthKey } from '../src/config.js';
import { createTelemetry, pseudonym } from '../src/telemetry.js';
import { PAIR_BASE } from '../src/util.js';
import { parsePeriod, statsFor, statsRoute, statsViewer, statsToken, tokenUser, statsLink, forgetStats, dayStart, itemInfo } from '../src/stats.js';
import { statsMessage } from '../src/bot.js';
import { seedStats } from '../scripts/stats-seed.js';

/** Settings the tests need, put back afterwards: a made-up bot token and admin, the game's time zone UTC+5. */
function settings(t, over = {}) {
  const was = { botToken: config.botToken, adminIds: config.adminIds, tzOffset: config.tzOffset, dev: config.dev, publicUrl: config.publicUrl };
  Object.assign(config, { botToken: '123:test-token-for-stats', adminIds: [1001], tzOffset: 5, dev: false, publicUrl: 'https://example.org' }, over);
  t.after(() => Object.assign(config, was));
}

const at = (day, h, m = 0) => dayStart(day) + h * HOUR + m * 60e3; // the game's local time
const NOW = at('2026-12-31', 12); // 31.12, noon in the game
const GROUP = -1001, PAIR = PAIR_BASE - 1;

function base() {
  const db = openDb(':memory:');
  db.prepare('INSERT INTO chats (chat_id, title, created_at, kind) VALUES (?, ?, ?, ?)').run(GROUP, 'Тестовая группа', at('2026-12-01', 10), 'group');
  db.prepare('INSERT INTO chats (chat_id, title, created_at, kind) VALUES (?, ?, ?, ?)').run(PAIR, 'Мурка 💞 Барсик', at('2026-12-29', 10), 'pair');
  for (const [chat, id, name] of [[GROUP, 1001, 'Мурка'], [GROUP, 1002, 'Барсик'], [PAIR, 1003, 'Мурка'], [PAIR, 1004, 'Барсик'], [GROUP, 1005, 'Пушок']]) {
    db.prepare('INSERT INTO members (chat_id, user_id, name, last_seen) VALUES (?, ?, ?, ?)').run(chat, id, name, NOW);
  }
  const pet = (chat, name) => Number(db.prepare(`INSERT INTO pets (chat_id, status, name, look, created_at, hatched_at, updated_at) VALUES (?, 'alive', ?, '{}', ?, ?, ?)`)
    .run(chat, name, at('2026-12-01', 11), at('2026-12-01', 12), NOW).lastInsertRowid);
  const pets = { [GROUP]: pet(GROUP, 'Мурка'), [PAIR]: pet(PAIR, 'Барсик') };
  const act = (chat, user, kind, ts, detail = null) => db.prepare('INSERT INTO actions (pet_id, chat_id, user_id, kind, detail, day, month, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(pets[chat], chat, user, kind, detail, dayKey(ts), monthKey(ts), ts);
  const event = (name, ts, { user, chat, tag = null, n = null } = {}) => db.prepare('INSERT INTO events (at, name, uid, cid, tag, n) VALUES (?, ?, ?, ?, ?, ?)')
    .run(ts, name, user ? pseudonym(db, 'u', user) : null, chat ? pseudonym(db, 'c', chat) : null, tag, n);
  const pay = (id, user, item, stars, status, created, paid = null, chat = GROUP) => db.prepare('INSERT INTO purchases (id, chat_id, user_id, item, stars, status, created_at, paid_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, chat, user, item, stars, status, created, paid);
  return { db, act, event, pay, pets };
}

test('a period is days of the game: presets, own dates, nothing before the first day or after today', () => {
  const p = (q, first = '2026-11-01') => parsePeriod(q, { now: NOW, first });
  assert.deepEqual([p({ p: '7d' }).from, p({ p: '7d' }).to, p({ p: '7d' }).days], ['2026-12-25', '2026-12-31', 7]);
  assert.deepEqual(p({ p: '7d' }).prev, { from: '2026-12-18', to: '2026-12-24' });
  assert.deepEqual([p({ p: 'yesterday' }).from, p({ p: 'yesterday' }).prev.from], ['2026-12-30', '2026-12-29']);
  assert.deepEqual([p({ p: 'today' }).from, p({ p: 'today' }).to], ['2026-12-31', '2026-12-31']);
  const own = p({ from: '2026-12-20', to: '2026-12-10', s: 'pairs' });
  assert.deepEqual([own.preset, own.from, own.to, own.days, own.scope], ['custom', '2026-12-10', '2026-12-20', 11, 'pairs']);
  assert.deepEqual(own.prev, { from: '2026-11-29', to: '2026-12-09' });
  assert.equal(p({ from: '2026-12-30', to: '2027-03-01' }).to, '2026-12-31', 'not past today');
  assert.equal(p({ p: 'all' }).from, '2026-11-01');
  assert.equal(p({ p: 'all' }).prev, null);
  const young = p({ p: '90d' }, '2026-12-20'); // the game is younger than the period
  assert.deepEqual([young.from, young.prev], ['2026-12-20', null]);
  assert.deepEqual([p({ p: 'nonsense', s: 'cats' }).preset, p({ p: 'nonsense', s: 'cats' }).scope], ['7d', 'all']);
  assert.equal(p({ from: '2026-02-30', to: '2026-12-31' }).preset, '7d', 'not a real day');
});

test('days and hours follow TZ_OFFSET, not the server clock', async (t) => {
  settings(t);
  const { db, act } = base();
  act(GROUP, 1001, 'pet', at('2026-12-30', 23, 30)); // 18:30 UTC
  act(GROUP, 1001, 'feed', at('2026-12-31', 0, 30)); // 19:30 UTC of the 30th, but the game's 31st
  act(GROUP, 1001, 'feed', at('2026-12-31', 10, 15));
  const yesterday = await statsFor(db, { p: 'yesterday' }, { now: NOW });
  assert.equal(yesterday.cur.deeds, 1);
  const today = await statsFor(db, { p: 'today' }, { now: NOW });
  assert.equal(today.cur.deeds, 2);
  assert.equal(today.hours.deeds[0], 1);
  assert.equal(today.hours.deeds[10], 1);
  const week = await statsFor(db, { p: '7d' }, { now: NOW });
  assert.deepEqual(week.series.deeds.slice(-2), [1, 2]);
  assert.equal(week.hours, null, 'only a day is shown by hours');
});

test('the period before has the same length of time: today until noon against yesterday until noon', async (t) => {
  settings(t);
  const { db, act } = base();
  act(GROUP, 1001, 'pet', at('2026-12-30', 9));
  act(GROUP, 1001, 'pet', at('2026-12-30', 15)); // after noon: not in the comparison
  act(GROUP, 1001, 'pet', at('2026-12-31', 10));
  act(GROUP, 1001, 'pet', at('2026-12-24', 11)); // the last half day of the 7 days before
  act(GROUP, 1001, 'pet', at('2026-12-24', 13));
  const today = await statsFor(db, { p: 'today' }, { now: NOW });
  assert.deepEqual([today.cur.deeds, today.prev.deeds], [1, 1]);
  const week = await statsFor(db, { p: '7d' }, { now: NOW });
  assert.equal(week.cur.deeds, 3);
  assert.equal(week.prev.deeds, 1);
  assert.equal(week.period.partial, true);
});

test('newcomers are seen for the first time; who played before, by actions or by events, comes back', async (t) => {
  settings(t);
  const { db, act, event } = base();
  act(GROUP, 1001, 'pet', at('2026-12-20', 12)); // played before the week
  act(GROUP, 1001, 'pet', at('2026-12-28', 12));
  act(GROUP, 1002, 'feed', at('2026-12-27', 12)); // new on the 27th
  act(GROUP, 1002, 'feed', at('2026-12-28', 12)); // and the next day: back on day 1
  event('open', at('2026-12-29', 12), { user: 1003 }); // only opened the game: new as well
  event('open', at('2026-12-10', 12), { user: 1005 }); // opened long ago, taps now: back
  event('taps', at('2026-12-30', 12), { user: 1005, chat: GROUP, n: 40 });
  const s = await statsFor(db, { p: '7d' }, { now: NOW });
  assert.deepEqual([s.cur.players, s.cur.newcomers, s.cur.returning], [4, 2, 2]);
  assert.equal(s.series.newcomers[2], 1, 'the 27th');
  assert.equal(s.series.players[3], 2, 'the 28th: two people');
  assert.deepEqual(s.cur.d1, { cohort: 2, came: 1 });
  assert.equal(s.cur.taps, 40);
  assert.equal(s.cur.tappers, 1);
  assert.equal(s.cur.week, 4);
  // the pair's people only in «пары»; an opening without a chat counts only for everyone
  const pairs = await statsFor(db, { p: '7d', s: 'pairs' }, { now: NOW });
  assert.equal(pairs.cur.players, 0);
  const groups = await statsFor(db, { p: '7d', s: 'groups' }, { now: NOW });
  assert.equal(groups.cur.players, 3);
});

test('levels: gained by people («8», «8-10»), apart from the ones the game gave when the scale changed', async (t) => {
  settings(t);
  const { db, act } = base();
  act(GROUP, 1001, 'level', at('2026-12-29', 12), '5');
  act(GROUP, 1002, 'level', at('2026-12-30', 12), '6-8');
  act(PAIR, 0, 'level', at('2026-12-31', 3), '2-9'); // catchUpLevelRewards: user 0
  const s = await statsFor(db, { p: '7d' }, { now: NOW });
  assert.deepEqual([s.cur.levels, s.cur.giftLevels, s.cur.topLevel, s.cur.leveled], [4, 8, 9, 1]);
  assert.deepEqual(s.series.levels.slice(-3), [1, 3, 0]);
  assert.equal(s.cur.deeds, 0, 'a level is not a deed');
  assert.equal((await statsFor(db, { p: '7d', s: 'pairs' }, { now: NOW })).cur.giftLevels, 8);
});

test('Stars count only when paid, on the day of payment; coins at the shop price', async (t) => {
  settings(t);
  const { db, act, pay } = base();
  pay('p1', 1001, 'tunnel', 25, 'paid', at('2026-12-29', 10), at('2026-12-29', 10, 1));
  pay('p2', 1002, 'crown', 55, 'pending', at('2026-12-30', 10)); // never paid
  pay('p3', 1002, 'tree', 29, 'review', at('2026-12-30', 11), at('2026-12-30', 11, 1)); // paid, nothing given: to refund
  pay('p4', 1001, 'salmon', 15, 'paid', at('2026-12-20', 10), at('2026-12-20', 10, 1)); // before the week
  pay('p5', 1003, 'reveal:7', 5, 'paid', at('2026-12-31', 9), at('2026-12-31', 9, 1), PAIR);
  pay('p6', 1001, 'crown', 55, 'pending', at('2026-12-30', 12), at('2026-12-30', 12, 1)); // a time of payment, but not paid
  act(GROUP, 1001, 'buy', at('2026-12-28', 12), 'pouch');
  act(GROUP, 1002, 'buy', at('2026-12-28', 13), 'pouch');
  act(GROUP, 1002, 'buy', at('2026-12-29', 13), 'bed');
  const s = await statsFor(db, { p: '7d' }, { now: NOW });
  assert.deepEqual([s.cur.stars, s.cur.starBuys, s.cur.starBuyers, s.cur.refund, s.cur.refundStars, s.cur.unpaid], [30, 2, 2, 1, 29, 2]);
  assert.deepEqual(s.series.stars.slice(-3), [25, 0, 5]);
  assert.deepEqual([s.cur.coinBuys, s.cur.coins, s.cur.coinBuyers], [3, 15 * 2 + 90, 2]);
  assert.deepEqual(s.lists.starItems.map((it) => [it.name, it.sum]), [['Шуршащий тоннель', 25], ['Узнать, кто унёс', 5]]);
  assert.equal(s.lists.coinItems[0].name, 'Лежанка');
  assert.equal(s.lists.sections.find((x) => x.section.includes('Игрушки')).stars, 25);
  assert.equal((await statsFor(db, { p: '7d', s: 'groups' }, { now: NOW })).cur.stars, 25);
  assert.equal(itemInfo('no_such_thing').name, 'no_such_thing', 'an unknown id stays as it is');
  assert.deepEqual([itemInfo('jewel_moon').section, itemInfo('jewel_moon').stars], ['🎄 Ателье', 299], 'the atelier sets apart');
});

test('homes: new groups and pairs, the bot removed and back, cats; the top shows groups by title and pairs only by their cat', async (t) => {
  settings(t);
  const { db, act, event } = base();
  db.prepare('INSERT INTO chats (chat_id, title, created_at) VALUES (?, ?, ?)').run(-1002, 'Котоклуб', at('2026-12-30', 9));
  event('bot_removed', at('2026-12-29', 9), { chat: GROUP });
  event('bot_added', at('2026-12-30', 9), { chat: GROUP, tag: 'back' });
  event('bot_added', at('2026-12-30', 9), { chat: -1002, tag: 'new' });
  act(GROUP, 1001, 'pet', at('2026-12-30', 12));
  act(PAIR, 1003, 'pet', at('2026-12-30', 12));
  act(PAIR, 1004, 'play', at('2026-12-30', 13));
  const s = await statsFor(db, { p: '7d' }, { now: NOW });
  assert.deepEqual([s.cur.groups, s.cur.pairs, s.cur.removed, s.cur.readded, s.cur.live], [1, 1, 1, 1, 2]);
  assert.deepEqual(s.now, { groups: 2, pairs: 1, cats: 2, boxes: 0, subscribers: 0 });
  assert.deepEqual(s.lists.top.map((h) => [h.title, h.pair, h.people, h.cat.name]), [[null, true, 2, 'Барсик'], ['Тестовая группа', false, 1, 'Мурка']]);
  const dump = JSON.stringify(s);
  for (const secret of ['Мурка 💞', '1003', '1004', String(GROUP), 'tm_salt']) assert.ok(!dump.includes(secret), secret);
  const groups = await statsFor(db, { p: '7d', s: 'groups' }, { now: NOW });
  assert.deepEqual([groups.cur.groups, groups.cur.pairs, groups.now.pairs, groups.lists.top.length], [1, 0, 0, 1]);
});

test('a day that is over is counted once and kept; today is read again after the minute', async (t) => {
  settings(t);
  const { db, act } = base();
  act(GROUP, 1001, 'pet', at('2026-12-26', 12));
  assert.equal((await statsFor(db, { p: '7d' }, { now: NOW })).cur.deeds, 1);
  act(GROUP, 1001, 'pet', at('2026-12-26', 13)); // written into a day already counted (only DEV history does that)
  act(GROUP, 1001, 'pet', at('2026-12-31', 11));
  assert.equal((await statsFor(db, { p: '7d' }, { now: NOW + 30e3 })).cur.deeds, 1, 'the same minute: the same answer');
  assert.equal((await statsFor(db, { p: '7d' }, { now: NOW + 61e3 })).cur.deeds, 2, 'today again, the 26th from memory');
  forgetStats(db);
  assert.equal((await statsFor(db, { p: '7d' }, { now: NOW + 62e3 })).cur.deeds, 3);
});

test('only an admin sees the numbers: initData or a signed link of a day; anyone else gets 403', async (t) => {
  settings(t);
  const { db } = base();
  const signed = (user, authDate = Math.floor(Date.now() / 1000), token = config.botToken) => {
    const params = new URLSearchParams({ auth_date: String(authDate), query_id: 'q1', user: JSON.stringify(user) });
    const check = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}=${v}`).join('\n');
    params.set('hash', crypto.createHmac('sha256', crypto.createHmac('sha256', 'WebAppData').update(token).digest()).update(check).digest('hex'));
    return `tma ${params}`;
  };
  const get = (headers, now = Date.now()) => statsRoute(db, { headers, query: { p: '7d' }, now });
  assert.equal((await get({})).status, 403);
  assert.equal((await get({ authorization: signed({ id: 1002, first_name: 'Барсик' }) })).status, 403, 'not an admin');
  assert.equal((await get({ authorization: signed({ id: 1001, first_name: 'Мурка' }, undefined, 'another:token') })).status, 403, 'signed by another bot');
  assert.equal((await get({ 'x-dev-user': '1001:Мурка' })).status, 403, 'the DEV header only in DEV');
  const ok = await get({ authorization: signed({ id: 1001, first_name: 'Мурка' }) });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.period && ok.body.cur);

  const now = Date.now();
  const token = statsToken(1001, now);
  assert.match(token, /^1001\.\d+\.[\w-]{43}$/);
  assert.equal(statsToken(1002, now), null, 'no links for others');
  assert.equal((await get({ authorization: `Link ${token}` }, now)).status, 200);
  assert.equal(tokenUser(token, now + 23 * HOUR), 1001);
  assert.equal((await get({ authorization: `Link ${token}` }, now + 25 * HOUR)).status, 403, 'a day later');
  const [id, exp, sig] = token.split('.');
  assert.equal(tokenUser(`1002.${exp}.${sig}`, now), null, 'another id under the same signature');
  assert.equal(tokenUser(`${id}.${Number(exp) + 9999}.${sig}`, now), null, 'a longer life under the same signature');
  assert.equal(tokenUser(`${id}.${exp}.${sig.slice(0, -1)}${sig.at(-1) === 'A' ? 'B' : 'A'}`, now), null);
  config.adminIds = [];
  assert.equal(tokenUser(token, now), null, 'no longer an admin');
  config.adminIds = [1001];
  config.botToken = '456:a-new-token';
  assert.equal(tokenUser(token, now), null, 'a new bot token ends the old links');

  config.dev = true;
  assert.equal(statsViewer({ 'x-dev-user': '1001:Мурка' }), 1001);
  assert.equal(statsViewer({ 'x-dev-user': '1002:Барсик' }), null);
});

test('/stats in the admin\'s private chat: the page in Telegram and a browser link with its key after #', (t) => {
  settings(t);
  const m = statsMessage(1001);
  const [[here], [browser]] = m.reply_markup.inline_keyboard;
  assert.equal(here.web_app.url, 'https://example.org/stats.html');
  assert.match(browser.url, /^https:\/\/example\.org\/stats\.html#t=1001\.\d+\.[\w-]{43}$/);
  assert.match(m.text, /сутки/);
  assert.equal(statsLink(1002), null);
  const page = fs.readFileSync(new URL('../public/stats.html', import.meta.url), 'utf8');
  assert.match(page, /<meta name="robots" content="noindex/);
  assert.match(page, /<meta name="referrer" content="no-referrer">/);
});

test('a flood of new periods gets «подожди минутку», the ones counted already still answer', async (t) => {
  settings(t);
  const { db } = base();
  const day = (i) => dayKey(at('2026-12-01', 12) + i * DAY);
  let last;
  for (let i = 0; i <= 20; i++) last = await statsRoute(db, { headers: { authorization: `Link ${statsToken(1001, NOW)}` }, query: { from: day(i), to: day(i + 1) }, now: NOW });
  assert.equal(last.status, 429);
  const again = await statsRoute(db, { headers: { authorization: `Link ${statsToken(1001, NOW)}` }, query: { from: day(0), to: day(1) }, now: NOW });
  assert.equal(again.status, 200, 'kept for the minute');
});

test('the game records the bot coming back to a group and the golden paws', (t) => {
  settings(t);
  const db = openDb(':memory:');
  const game = createTelemetry(db, { enabled: true }).instrument(new Game(db, { notify: () => {} }));
  const names = () => db.prepare(`SELECT name, tag, n FROM events WHERE name IN ('bot_added', 'golden') ORDER BY id`).all().map((e) => `${e.name}:${e.tag ?? e.n}`);
  game.upsertChat(-100500, 'Тестовая группа');
  game.upsertChat(-100500, 'Тестовая группа'); // every message in the group: nothing new
  game.setBotActive(-100500, false);
  game.upsertChat(-100500, 'Тестовая группа');
  assert.deepEqual(names(), ['bot_added:new', 'bot_added:back']);
  game.touchMember(-100500, { id: 1001, first_name: 'Мурка' });
  game.createPet(-100500, 1001, {});
  for (let i = 0; i < config.hatchWarmers; i++) { game.touchMember(-100500, { id: 1001 + i, first_name: 'Барсик' }); game.warmEgg(-100500, 1001 + i); }
  game.tap(-100500, 1001, { n: 3, golden: true });
  game.tap(-100500, 1001, { n: 3, golden: true }); // too soon for another one
  assert.deepEqual(names(), ['bot_added:new', 'bot_added:back', 'golden:1']);
});

test('the made-up DEV history counts over every period without names of people', async (t) => {
  settings(t);
  const db = openDb(':memory:');
  seedStats(db, { days: 30, groups: 6, pairs: 2, people: 40, now: NOW });
  for (const p of ['today', 'yesterday', '7d', '30d', '90d', 'all']) {
    const s = await statsFor(db, { p }, { now: NOW });
    assert.equal(s.days.length, s.period.days, p);
    for (const list of Object.values(s.series)) assert.equal(list.length, s.period.days, p);
    assert.ok(!JSON.stringify(s).includes('Игрок'), p);
  }
  const month = await statsFor(db, { p: '30d' }, { now: NOW });
  assert.ok(month.cur.players > 10 && month.cur.newcomers > 0 && month.cur.levels > 0 && month.cur.stars > 0);
  assert.ok(month.lists.top.length > 0 && month.levels.length > 0);
});
