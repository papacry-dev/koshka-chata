// The author's statistics site (public/stats.html, GET /api/stats): what happened in the game over a period of local days
// (TZ_OFFSET), next to the period of the same length just before it. Counts only: no people's names, ids or words leave
// this file. Groups are shown by their title in the top of homes (it is the author's own page); a pair only by its cat,
// because a pair's title is the two people's names.
// Every query is bounded by time and runs on an index (src/db.js). A day that is over does not change: its numbers are
// counted once and kept in memory, so a period reads the base only for today. The answer for a period is kept a minute.
// Who may look: an id from ADMIN_IDS, by Telegram's initData or by a browser link the bot gives on /stats (24 hours).
import crypto from 'node:crypto';
import { config, DAY, HOUR, dayKey } from './config.js';
import { pseudonym, RETENTION_DAYS } from './telemetry.js';
import { validateInitData } from './telegram.js';
import { isAdmin } from './admin.js';
import { clickLevel } from './clicker.js';
import { v3Item } from './wardrobe-v3.js';
import { PAIR_BASE } from './util.js';
import { ITEMS, SHOP_TABS, GAMES, CLICK_LEVELS } from '../public/shared.js';

// ---------- days of the game ----------
const tzMs = () => Math.round(config.tzOffset * HOUR);
/** When this local day ('2026-12-31') starts, in UTC ms. */
export const dayStart = (day) => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) - tzMs(); };
export const shiftDay = (day, n) => dayKey(dayStart(day) + n * DAY);
/** Days by number, the same number the queries below give a row (DN). */
const dayNum = (day) => Math.round((dayStart(day) + tzMs()) / DAY);
const numOf = (ts) => Math.floor((ts + tzMs()) / DAY);
const startOf = (dn) => dn * DAY - tzMs();
const dayOf = (dn) => new Date(dn * DAY).toISOString().slice(0, 10);
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && dayKey(dayStart(s)) === s;
/** SQL: the local day's number of a timestamp column. tzMs is a whole number from the config, not from a request. */
const DN = (col) => `CAST((${col} + ${tzMs()}) / ${DAY} AS INTEGER)`;

// ---------- the period ----------
const PRESET_DAYS = { today: 1, yesterday: 1, '7d': 7, '30d': 30, '90d': 90 };
export const PRESETS = [...Object.keys(PRESET_DAYS), 'all'];
export const SCOPES = ['all', 'groups', 'pairs'];
const inScope = (scope, chatId) => scope === 'all' || (scope === 'pairs') === (chatId <= PAIR_BASE);
const scopeSql = (scope, col = 'chat_id') => (scope === 'groups' ? `AND ${col} > ${PAIR_BASE}` : scope === 'pairs' ? `AND ${col} <= ${PAIR_BASE}` : '');

/**
 * The period of a request: p = today | yesterday | 7d | 30d | 90d | all, or from & to (YYYY-MM-DD, both days included);
 * s = all | groups | pairs. Nothing before the game's first day and nothing after today. prev is the period of the same
 * length just before, null for «всё время» and when it would lie before the game.
 */
export function parsePeriod(q = {}, { now = Date.now(), first = null } = {}) {
  const today = dayKey(now);
  const start = first && first < today ? first : today;
  const scope = SCOPES.includes(q.s) ? q.s : 'all';
  let preset = PRESETS.includes(q.p) ? q.p : '7d';
  let from, to;
  if (isDay(q.from) && isDay(q.to)) {
    preset = 'custom';
    [from, to] = q.from <= q.to ? [q.from, q.to] : [q.to, q.from];
  } else if (preset === 'all') {
    [from, to] = [start, today];
  } else {
    to = preset === 'yesterday' ? shiftDay(today, -1) : today;
    from = shiftDay(to, 1 - PRESET_DAYS[preset]);
  }
  if (to > today) to = today;
  if (from < start) from = start;
  if (from > to) from = to;
  const days = dayNum(to) - dayNum(from) + 1;
  const prev = preset === 'all' || from <= start ? null : { from: shiftDay(from, -days), to: shiftDay(from, -1) };
  return { preset, scope, from, to, days, today, first: start, prev };
}

// ---------- people and chats as the events know them (salted HMAC, src/telemetry.js) ----------
const states = new WeakMap(); // db -> what is kept between requests
function stateOf(db) {
  let st = states.get(db);
  if (!st) {
    pseudonym(db, 'u', 0); // makes the salt if the base has none yet
    const salt = db.prepare(`SELECT v FROM kv WHERE k = 'tm_salt'`).get().v;
    const hmac = (kind, id) => crypto.createHmac('sha256', salt).update(`${kind}:${id}`).digest('hex').slice(0, 16);
    st = { hmac, users: new Map(), chats: new Map(), rev: new Map(), memberRow: 0, days: new Map(), cache: new Map(), pending: new Map(), runs: [] };
    states.set(db, st);
  }
  return st;
}
/** Forget the kept days (DEV: the made-up history was written into days that are over). */
export function forgetStats(db) { const st = stateOf(db); st.days.clear(); st.cache.clear(); }

function context(db) {
  const st = stateOf(db);
  const user = (id) => { let p = st.users.get(id); if (!p) { p = st.hmac('u', id); st.users.set(id, p); } return p; };
  // everyone the game knows, for people who only opened or tapped in a period: did they do anything long ago
  for (const r of db.prepare('SELECT rowid AS r, user_id FROM members WHERE rowid > ? ORDER BY rowid').all(st.memberRow)) {
    st.memberRow = r.r;
    st.rev.set(user(r.user_id), r.user_id);
  }
  const chats = new Map(), byCid = new Map();
  for (const c of db.prepare('SELECT chat_id, kind, title, house FROM chats').all()) {
    chats.set(c.chat_id, c);
    if (!st.chats.has(c.chat_id)) st.chats.set(c.chat_id, st.hmac('c', c.chat_id));
    byCid.set(st.chats.get(c.chat_id), c.chat_id);
  }
  return {
    st, user, chats,
    userOf: (p) => st.rev.get(p),
    chatOf: (cid) => byCid.get(cid),
    /** an event's chat in the scope; an event without a chat only counts for «все» */
    cidIn: (scope, cid) => scope === 'all' || (cid != null && inScope(scope, byCid.get(cid) ?? 0)),
  };
}

// ---------- one day: counts, and the sets that make «different people» over many days ----------
const add = (map, key, n = 1) => map.set(key, (map.get(key) || 0) + n);
const levelsIn = (detail) => { const [lo, hi = lo] = String(detail).split('-').map(Number); return Number.isFinite(hi - lo) ? hi - lo + 1 : 0; };
const topLevel = (detail) => Number(String(detail).split('-').at(-1)) || 0;
const SUMS = ['subscribers', 'groups', 'pairs', 'removed', 'readded', 'boxes', 'adopted', 'gone', 'moves', 'levels', 'giftLevels',
  'taps', 'golden', 'stars', 'starBuys', 'refund', 'refundStars', 'coinBuys', 'coins', 'deeds', 'votes', 'ratings', 'ratingSum', 'wishes'];
const SETS = ['people', 'live', 'leveled', 'tappers', 'starBuyers', 'coinBuyers', 'voters'];
const MAPS = ['kinds', 'levelsByChat', 'tapsByChat', 'starsByChat'];
function emptyDay() {
  const d = { topLevel: 0, ids: new Map(), items: new Map(), games: new Map(), homes: new Map(), minutes: [] };
  for (const k of SUMS) d[k] = 0;
  for (const k of SETS) d[k] = new Set();
  for (const k of MAPS) d[k] = new Map();
  return d;
}
const home = (d, chat) => { let h = d.homes.get(chat); if (!h) d.homes.set(chat, (h = { people: new Set(), deeds: 0 })); return h; };
const item = (d, cur, id) => { const k = `${cur}:${id}`; let it = d.items.get(k); if (!it) d.items.set(k, (it = { id, cur, n: 0, sum: 0, buyers: new Set() })); return it; };

/** The days of [a, b) by number. */
function readDays(db, ctx, scope, a, b) {
  const days = new Map();
  const D = (dn) => { let d = days.get(dn); if (!d) days.set(dn, (d = emptyDay())); return d; };
  const S = scopeSql(scope);
  const range = 'created_at >= ? AND created_at < ?';

  // actions: who did what where, in one pass over the covering index
  for (const r of db.prepare(`SELECT ${DN('created_at')} dn, kind, user_id, chat_id, COUNT(*) n FROM actions
    WHERE ${range} AND user_id != 0 ${S} GROUP BY dn, kind, user_id, chat_id`).all(a, b)) {
    const d = D(r.dn), p = ctx.user(r.user_id), h = home(d, r.chat_id);
    d.people.add(p); d.ids.set(p, r.user_id); d.live.add(r.chat_id); h.people.add(p);
    if (r.kind === 'level') continue; // levels are counted from their detail below
    d.deeds += r.n; add(d.kinds, r.kind, r.n); h.deeds += r.n;
  }
  // levels «8» or «8-10». user 0 is the game itself: the scale of levels changed (29.12, 31.12), nobody tapped for them
  for (const r of db.prepare(`SELECT ${DN('created_at')} dn, user_id, pet_id, chat_id, detail FROM actions
    WHERE ${range} AND kind = 'level' ${S}`).all(a, b)) {
    const d = D(r.dn), n = levelsIn(r.detail);
    d.topLevel = Math.max(d.topLevel, topLevel(r.detail));
    if (!r.user_id) { d.giftLevels += n; continue; }
    d.levels += n; d.leveled.add(r.pet_id); add(d.levelsByChat, r.chat_id, n);
  }
  for (const r of db.prepare(`SELECT ${DN('created_at')} dn, substr(detail, 1, instr(detail, ':') - 1) game, user_id, COUNT(*) n,
    SUM(CAST(substr(detail, instr(detail, ':') + 1) AS INTEGER)) score FROM actions
    WHERE ${range} AND kind = 'game' AND detail LIKE '%:%' ${S} GROUP BY dn, game, user_id`).all(a, b)) {
    const g = D(r.dn).games;
    let x = g.get(r.game);
    if (!x) g.set(r.game, (x = { n: 0, sum: 0, players: new Set() }));
    x.n += r.n; x.sum += r.score || 0; x.players.add(r.user_id);
  }
  // 🪙 the shop, at today's prices (a purchase keeps no price)
  for (const r of db.prepare(`SELECT ${DN('created_at')} dn, user_id, detail, COUNT(*) n FROM actions
    WHERE ${range} AND kind = 'buy' ${S} GROUP BY dn, user_id, detail`).all(a, b)) {
    const d = D(r.dn), sum = (itemInfo(r.detail).coins || 0) * r.n, it = item(d, 'coins', r.detail);
    d.coinBuys += r.n; d.coins += sum; d.coinBuyers.add(r.user_id);
    it.n += r.n; it.sum += sum; it.buyers.add(r.user_id);
  }
  // ⭐ by the day of payment. review: paid but nothing was given (the cat changed), the stars go back
  for (const r of db.prepare(`SELECT ${DN('paid_at')} dn, chat_id, user_id, item, stars, status FROM purchases
    WHERE status IN ('paid', 'review') AND paid_at >= ? AND paid_at < ? ${S}`).all(a, b)) {
    const d = D(r.dn);
    if (r.status === 'review') { d.refund++; d.refundStars += r.stars; continue; }
    const it = item(d, 'stars', r.item.startsWith('reveal:') ? 'reveal' : r.item);
    d.stars += r.stars; d.starBuys++; d.starBuyers.add(r.user_id); add(d.starsByChat, r.chat_id, r.stars);
    it.n++; it.sum += r.stars; it.buyers.add(r.user_id);
  }
  // events: opening the game, taps, golden paws, the bot coming and going
  for (const r of db.prepare(`SELECT ${DN('at')} dn, name, uid, cid, tag, SUM(n) n, COUNT(*) k FROM events
    WHERE name IN ('open', 'taps', 'golden', 'bot_added', 'bot_removed') AND at >= ? AND at < ? GROUP BY dn, name, uid, cid, tag`).all(a, b)) {
    if (!ctx.cidIn(scope, r.cid)) continue;
    const d = D(r.dn), chat = ctx.chatOf(r.cid);
    if (r.name === 'open' || r.name === 'taps') { if (r.uid) d.people.add(r.uid); }
    if (r.name === 'taps') {
      d.taps += r.n || 0;
      if (r.uid) d.tappers.add(r.uid);
      if (chat != null) { d.live.add(chat); add(d.tapsByChat, chat, r.n || 0); if (r.uid) home(d, chat).people.add(r.uid); }
    } else if (r.name === 'golden') d.golden += r.n || 0;
    else if (r.name === 'bot_removed') d.removed += r.k;
    else if (r.name === 'bot_added' && r.tag === 'back') d.readded += r.k;
  }
  for (const r of db.prepare(`SELECT ${DN('at')} dn, cid, n FROM events WHERE name = 'meow_first' AND at >= ? AND at < ?`).all(a, b)) {
    if (r.n != null && ctx.cidIn(scope, r.cid)) D(r.dn).minutes.push(r.n);
  }
  // homes, cats and moves: small tables
  for (const r of db.prepare(`SELECT ${DN('created_at')} dn, kind, COUNT(*) n FROM chats WHERE ${range} GROUP BY dn, kind`).all(a, b)) {
    const pair = r.kind === 'pair';
    if (inScope(scope, pair ? PAIR_BASE : -1)) D(r.dn)[pair ? 'pairs' : 'groups'] += r.n;
  }
  const at = (ts) => ts != null && ts >= a && ts < b;
  for (const p of db.prepare('SELECT chat_id, created_at, hatched_at, gone_at, status FROM pets WHERE created_at < ? AND (created_at >= ? OR hatched_at >= ? OR gone_at >= ?)').all(b, a, a, a)) {
    if (!inScope(scope, p.chat_id)) continue;
    if (at(p.created_at)) D(numOf(p.created_at)).boxes++;
    if (at(p.hatched_at)) D(numOf(p.hatched_at)).adopted++;
    if (p.status === 'gone' && at(p.gone_at)) D(numOf(p.gone_at)).gone++;
  }
  for (const r of db.prepare(`SELECT ${DN('created_at')} dn, COUNT(*) n FROM pet_moves WHERE ${range} ${scopeSql(scope, 'from_chat')} GROUP BY dn`).all(a, b)) D(r.dn).moves += r.n;
  // people, not homes: pressing Start in the bot, voting at the show, what they tell
  for (const r of db.prepare(`SELECT ${DN('created_at')} dn, COUNT(*) n FROM subscribers WHERE ${range} GROUP BY dn`).all(a, b)) D(r.dn).subscribers += r.n;
  for (const r of db.prepare(`SELECT ${DN('created_at')} dn, user_id, COUNT(*) n FROM fair_votes WHERE ${range} GROUP BY dn, user_id`).all(a, b)) {
    const d = D(r.dn); d.votes += r.n; d.voters.add(r.user_id);
  }
  for (const r of db.prepare(`SELECT ${DN('created_at')} dn, COUNT(rating) n, SUM(rating) s, COUNT(text) w FROM feedback WHERE ${range} GROUP BY dn`).all(a, b)) {
    const d = D(r.dn); d.ratings += r.n; d.ratingSum += r.s || 0; d.wishes += r.w;
  }
  return days;
}

const KEEP_DAYS = 1500; // kept days over all three scopes: a few megabytes at most
const DAYS_AT_ONCE = 2; // days read in one go before the game gets its turn
const nextTurn = () => new Promise((resolve) => setImmediate(resolve));

/** The days of [a, b): those that are over from memory (counted once), the rest from the base. A long stretch is read a
 *  couple of days at a time, and the game gets its turn in between. */
async function daysOf(db, ctx, scope, a, b) {
  const out = new Map();
  if (b <= a) return out;
  const kept = ctx.st.days;
  const key = (dn) => `${scope}:${dn}`;
  const first = numOf(a), last = numOf(b - 1);
  const missing = [];
  for (let dn = first; dn <= last; dn++) {
    if (startOf(dn) < a || startOf(dn + 1) > b) continue; // a part of a day: read below
    if (kept.has(key(dn))) out.set(dn, kept.get(key(dn)));
    else missing.push(dn);
  }
  for (let i = 0; i < missing.length;) {
    let j = i;
    while (j + 1 < missing.length && missing[j + 1] === missing[j] + 1 && j - i < DAYS_AT_ONCE - 1) j++;
    const got = readDays(db, ctx, scope, startOf(missing[i]), startOf(missing[j] + 1));
    for (let k = i; k <= j; k++) {
      const d = got.get(missing[k]) || emptyDay();
      kept.set(key(missing[k]), d);
      out.set(missing[k], d);
    }
    i = j + 1;
    if (i < missing.length) await nextTurn();
  }
  for (const k of kept.keys()) { if (kept.size <= KEEP_DAYS) break; kept.delete(k); }
  // the edges that are not whole days: today until now, the day before the period until the same hour
  for (const dn of new Set([first, last])) {
    const lo = Math.max(a, startOf(dn)), hi = Math.min(b, startOf(dn + 1));
    if (lo === startOf(dn) && hi === startOf(dn + 1)) continue;
    out.set(dn, readDays(db, ctx, scope, lo, hi).get(dn) || emptyDay());
  }
  return out;
}

/** Days added up: sums, the sets joined (one person on three days is one person), the lists and the homes. */
function sum(days) {
  const t = emptyDay();
  for (const d of days) {
    for (const k of SUMS) t[k] += d[k];
    for (const k of SETS) for (const v of d[k]) t[k].add(v);
    for (const k of MAPS) for (const [key, n] of d[k]) add(t[k], key, n);
    for (const [p, id] of d.ids) t.ids.set(p, id);
    t.topLevel = Math.max(t.topLevel, d.topLevel);
    for (const [k, it] of d.items) { const x = item(t, it.cur, it.id); x.n += it.n; x.sum += it.sum; for (const b of it.buyers) x.buyers.add(b); }
    for (const [g, x] of d.games) {
      let y = t.games.get(g);
      if (!y) t.games.set(g, (y = { n: 0, sum: 0, players: new Set() }));
      y.n += x.n; y.sum += x.sum; for (const p of x.players) y.players.add(p);
    }
    for (const [chat, h] of d.homes) { const y = home(t, chat); y.deeds += h.deeds; for (const p of h.people) y.people.add(p); }
    for (const m of d.minutes) t.minutes.push(m);
  }
  return t;
}

/** Of these people, the ones the game saw before `a`: actions of all time, the events it still keeps. */
function seenBefore(db, ctx, people, ids, a) {
  const seen = new Set();
  const known = [];
  for (const p of people) { const id = ids.get(p) ?? ctx.userOf(p); if (id != null) known.push(id); }
  if (known.length) {
    for (const r of db.prepare('SELECT DISTINCT user_id FROM actions WHERE user_id IN (SELECT value FROM json_each(?)) AND created_at < ?').all(JSON.stringify(known), a)) seen.add(ctx.user(r.user_id));
  }
  const rest = [...people].filter((p) => !seen.has(p));
  if (rest.length) {
    for (const r of db.prepare('SELECT DISTINCT uid FROM events WHERE uid IN (SELECT value FROM json_each(?)) AND at < ?').all(JSON.stringify(rest), a)) seen.add(r.uid);
  }
  return seen;
}

/** «мяу» and unpaid invoices change after their day (answered, paid later): read for the period every time, small tables. */
function settling(db, scope, a, b) {
  const t = { meows: 0, meowsDone: 0, meowsHalf: 0, meowsIgnored: 0 };
  for (const r of db.prepare(`SELECT status, responders != '[]' answered, COUNT(*) n FROM wants
    WHERE created_at >= ? AND created_at < ? ${scopeSql(scope)} GROUP BY status, answered`).all(a, b)) {
    t.meows += r.n;
    if (r.status === 'done') t.meowsDone += r.n;
    else if (r.status === 'failed') t[r.answered ? 'meowsHalf' : 'meowsIgnored'] += r.n;
  }
  t.unpaid = db.prepare(`SELECT COUNT(*) n FROM purchases WHERE status = 'pending' AND created_at >= ? AND created_at < ? ${scopeSql(scope)}`).get(a, b).n;
  return t;
}

/** The numbers of the period [a, b) whose days are dnFrom..dnTo: totals, and who was new in it. The days are read from
 *  readFrom on (earlier for «за 30 дней»), only the period's are counted. */
async function totals(db, ctx, scope, a, b, dnFrom, dnTo, readFrom = a) {
  const days = await daysOf(db, ctx, scope, readFrom, b);
  const t = sum([...days].filter(([dn]) => dn >= dnFrom && dn <= dnTo).map(([, d]) => d));
  const seen = seenBefore(db, ctx, t.people, t.ids, a);
  const firstDay = new Map(); // newcomer -> the day they came
  for (const [dn, d] of [...days].sort((x, y) => x[0] - y[0])) {
    if (dn < dnFrom || dn > dnTo) continue;
    for (const p of d.people) if (!seen.has(p) && !firstDay.has(p)) firstDay.set(p, dn);
  }
  const minutes = t.minutes.sort((x, y) => x - y);
  const flat = {
    players: t.people.size, newcomers: firstDay.size, returning: t.people.size - firstDay.size,
    live: t.live.size, leveled: t.leveled.size, tappers: t.tappers.size, starBuyers: t.starBuyers.size, coinBuyers: t.coinBuyers.size, voters: t.voters.size,
    topLevel: t.topLevel, plays: t.kinds.get('game') || 0,
    meowMinutes: minutes.length ? Math.round(minutes[minutes.length >> 1]) : null,
    rating: t.ratings ? Math.round((t.ratingSum / t.ratings) * 10) / 10 : null,
    ...Object.fromEntries(SUMS.filter((k) => k !== 'ratingSum').map((k) => [k, t[k]])),
    ...settling(db, scope, a, b),
  };
  return { flat, t, days, firstDay };
}

/** One day by hours (today, yesterday): read straight from the base, it is one day of rows. */
function hoursOf(db, ctx, scope, a, b) {
  const H = (col) => `CAST(((${col} + ${tzMs()}) % ${DAY}) / ${HOUR} AS INTEGER)`;
  const S = scopeSql(scope);
  const zero = () => Array(24).fill(0);
  const people = Array.from({ length: 24 }, () => new Set());
  const out = { players: zero(), deeds: zero(), levels: zero(), taps: zero(), golden: zero(), stars: zero(), homes: zero(), coinBuys: zero(), live: zero() };
  const live = Array.from({ length: 24 }, () => new Set());
  for (const r of db.prepare(`SELECT ${H('created_at')} h, kind, user_id, chat_id, COUNT(*) n FROM actions
    WHERE created_at >= ? AND created_at < ? AND user_id != 0 ${S} GROUP BY h, kind, user_id, chat_id`).all(a, b)) {
    people[r.h].add(ctx.user(r.user_id));
    live[r.h].add(r.chat_id);
    if (r.kind !== 'level') out.deeds[r.h] += r.n;
    if (r.kind === 'buy') out.coinBuys[r.h] += r.n;
  }
  for (const r of db.prepare(`SELECT ${H('created_at')} h, detail FROM actions WHERE created_at >= ? AND created_at < ? AND kind = 'level' AND user_id != 0 ${S}`).all(a, b)) out.levels[r.h] += levelsIn(r.detail);
  for (const r of db.prepare(`SELECT ${H('at')} h, name, uid, cid, SUM(n) n FROM events WHERE name IN ('open', 'taps', 'golden') AND at >= ? AND at < ? GROUP BY h, name, uid, cid`).all(a, b)) {
    if (!ctx.cidIn(scope, r.cid)) continue;
    if (r.name !== 'golden' && r.uid) people[r.h].add(r.uid);
    if (r.name === 'taps') { out.taps[r.h] += r.n || 0; const chat = ctx.chatOf(r.cid); if (chat != null) live[r.h].add(chat); }
    if (r.name === 'golden') out.golden[r.h] += r.n || 0;
  }
  for (const r of db.prepare(`SELECT ${H('paid_at')} h, SUM(stars) n FROM purchases WHERE status = 'paid' AND paid_at >= ? AND paid_at < ? ${S} GROUP BY h`).all(a, b)) out.stars[r.h] += r.n;
  for (const r of db.prepare(`SELECT ${H('created_at')} h, kind, COUNT(*) n FROM chats WHERE created_at >= ? AND created_at < ? GROUP BY h, kind`).all(a, b)) {
    if (inScope(scope, r.kind === 'pair' ? PAIR_BASE : -1)) out.homes[r.h] += r.n;
  }
  people.forEach((set, h) => { out.players[h] = set.size; });
  live.forEach((set, h) => { out.live[h] = set.size; });
  return out;
}

// ---------- what was bought ----------
const TAB = Object.fromEntries(SHOP_TABS.map((t) => [t.kind, `${t.emoji} ${t.name}`]));
/** name, emoji, the shop's section and price of an item id as purchases and actions keep it; unknown ids stay as they are */
export function itemInfo(id) {
  if (id === 'reveal' || String(id).startsWith('reveal:')) return { name: 'Узнать, кто унёс', emoji: '🕵️', section: '🧳 Переезды', stars: null, coins: null };
  const it = Object.hasOwn(ITEMS, id) ? ITEMS[id] : v3Item(id);
  if (!it) return { name: String(id), emoji: '🎁', section: '🎁 Другое', stars: null, coins: null };
  const section = it.collection === 'atelier' ? '🎄 Ателье' : it.originPack === 'wardrobe-v2' ? (it.kind === 'toy' ? TAB.toy : '👘 Гардероб')
    : it.kind === 'boost' ? TAB.tray : TAB[it.kind] || '🎁 Другое';
  return { name: it.name, emoji: it.emoji, section, stars: it.price?.stars ?? null, coins: it.price?.coins ?? null };
}

// ---------- the answer ----------
/** The game's first day: when its first home appeared (chats is a small table). */
function firstDay(db) {
  const at = db.prepare('SELECT MIN(created_at) at FROM chats').get().at;
  return at ? dayKey(at) : null;
}
const since = (db, name) => { const at = db.prepare('SELECT MIN(at) at FROM events WHERE name = ?').get(name).at; return at ? dayKey(at) : null; };

async function compute(db, period, now) {
  const ctx = context(db);
  const { scope } = period;
  const dnFrom = dayNum(period.from), dnTo = dayNum(period.to), today = numOf(now);
  const a = dayStart(period.from);
  const b = Math.min(startOf(dnTo + 1), now);
  // the period, and 29 days back from its end for «за 30 дней»
  const cur = await totals(db, ctx, scope, a, b, dnFrom, dnTo, Math.min(a, startOf(dnTo - 29)));
  const up = (from, to) => { const all = new Set(); for (const [dn, d] of cur.days) if (dn >= from && dn <= to) for (const p of d.people) all.add(p); return all.size; };
  cur.flat.week = up(dnTo - 6, dnTo);
  cur.flat.month = up(dnTo - 29, dnTo);
  // did the newcomers come back the next day and a week later: only days that are over count
  const after = await daysOf(db, ctx, scope, startOf(dnTo + 1), Math.min(startOf(dnTo + 8), startOf(today)));
  const active = (dn) => (dn <= dnTo ? cur.days.get(dn) : after.get(dn))?.people;
  const back = (n) => {
    let cohort = 0, came = 0;
    for (const [p, dn] of cur.firstDay) {
      if (dn + n >= today) continue;
      cohort++;
      if (active(dn + n)?.has(p)) came++;
    }
    return { cohort, came };
  };
  cur.flat.d1 = back(1);
  cur.flat.d7 = back(7);
  cur.flat.dau = Math.round(([...cur.days].filter(([dn]) => dn >= dnFrom && dn <= dnTo).reduce((s, [, d]) => s + d.people.size, 0) / period.days) * 10) / 10;

  let prev = null;
  if (period.prev) {
    // the same length of time: today until now is held against the day before until the same hour
    const pa = dayStart(period.prev.from);
    prev = (await totals(db, ctx, scope, pa, pa + (b - a), dayNum(period.prev.from), dayNum(period.prev.to))).flat;
  }

  const days = Array.from({ length: period.days }, (_, i) => dayOf(dnFrom + i));
  const at = (dn) => cur.days.get(dn);
  const newOn = new Map();
  for (const dn of cur.firstDay.values()) add(newOn, dn);
  const series = {
    players: (dn) => at(dn)?.people.size || 0, newcomers: (dn) => newOn.get(dn) || 0, subscribers: (dn) => at(dn)?.subscribers || 0,
    homes: (dn) => (at(dn) ? at(dn).groups + at(dn).pairs : 0), live: (dn) => at(dn)?.live.size || 0, removed: (dn) => at(dn)?.removed || 0,
    adopted: (dn) => at(dn)?.adopted || 0, levels: (dn) => at(dn)?.levels || 0, taps: (dn) => at(dn)?.taps || 0, golden: (dn) => at(dn)?.golden || 0,
    stars: (dn) => at(dn)?.stars || 0, coinBuys: (dn) => at(dn)?.coinBuys || 0, deeds: (dn) => at(dn)?.deeds || 0,
  };
  const { t } = cur;

  const named = [...t.items.values()].map(({ buyers, ...it }) => {
    const info = itemInfo(it.id);
    return { ...it, buyers: buyers.size, name: info.name, emoji: info.emoji, section: info.section };
  });
  const topItems = (cur) => named.filter((it) => it.cur === cur).sort((x, y) => y.sum - x.sum || y.n - x.n).slice(0, 12);
  const sections = new Map();
  for (const it of named) {
    const s = sections.get(it.section) || { section: it.section, stars: 0, coins: 0, n: 0 };
    s[it.cur] += it.sum;
    s.n += it.n;
    sections.set(it.section, s);
  }
  // the homes where most went on: people, then deeds, then taps
  const pet = db.prepare(`SELECT p.name, p.look, p.gender, p.status, p.stage, p.breed, COALESCE(c.total, 0) total, COALESCE(c.floor, 0) floor
    FROM pets p LEFT JOIN clicker c ON c.pet_id = p.id WHERE p.chat_id = ? ORDER BY (p.status != 'gone') DESC, p.id DESC LIMIT 1`);
  const top = [...t.homes].map(([chat, h]) => ({ chat, people: h.people.size, deeds: h.deeds, taps: t.tapsByChat.get(chat) || 0, levels: t.levelsByChat.get(chat) || 0, stars: t.starsByChat.get(chat) || 0 }))
    .sort((x, y) => y.people - x.people || y.deeds - x.deeds || y.taps - x.taps).slice(0, 10)
    .map(({ chat, ...h }) => {
      const c = ctx.chats.get(chat), p = pet.get(chat), pair = chat <= PAIR_BASE;
      return {
        ...h, pair,
        title: pair ? null : c?.house || c?.title || 'Группа', // a pair's title is its people's names
        cat: p ? { name: p.name, look: JSON.parse(p.look), gender: p.gender, status: p.status, stage: p.stage, breed: p.breed, level: clickLevel(p.total, p.floor) } : null,
      };
    });

  // now, not over the period: homes with the bot, cats and their levels
  const nowCounts = {
    groups: scope === 'pairs' ? 0 : db.prepare(`SELECT COUNT(*) n FROM chats WHERE kind = 'group' AND bot_active = 1`).get().n,
    pairs: scope === 'groups' ? 0 : db.prepare(`SELECT COUNT(*) n FROM chats c WHERE kind = 'pair' AND (SELECT COUNT(*) FROM members m WHERE m.chat_id = c.chat_id) >= 2`).get().n,
    cats: 0, boxes: 0, subscribers: db.prepare('SELECT COUNT(*) n FROM subscribers WHERE active = 1').get().n,
  };
  const levels = new Map();
  for (const p of db.prepare(`SELECT p.status, COALESCE(c.total, 0) total, COALESCE(c.floor, 0) floor FROM pets p
    LEFT JOIN clicker c ON c.pet_id = p.id WHERE p.status IN ('alive', 'egg') ${scopeSql(scope, 'p.chat_id')}`).all()) {
    if (p.status === 'egg') { nowCounts.boxes++; continue; }
    nowCounts.cats++;
    add(levels, clickLevel(p.total, p.floor));
  }
  const highest = Math.max(0, ...levels.keys());
  const firstEvent = db.prepare('SELECT MIN(at) at FROM events').get().at;
  return {
    at: now,
    period: { ...period, until: b, partial: b < startOf(dnTo + 1) },
    days, cur: cur.flat, prev,
    series: Object.fromEntries(Object.entries(series).map(([k, f]) => [k, days.map((_, i) => f(dnFrom + i))])),
    hours: period.days === 1 ? hoursOf(db, ctx, scope, a, b) : null, // a day is shown by hours
    lists: {
      kinds: [...t.kinds].map(([kind, n]) => ({ kind, n })).sort((x, y) => y.n - x.n),
      games: [...t.games].map(([game, x]) => ({ game, name: GAMES[game]?.name || game, emoji: GAMES[game]?.emoji || '🎮', n: x.n, players: x.players.size, avg: Math.round(x.sum / x.n) }))
        .sort((x, y) => y.n - x.n),
      starItems: topItems('stars'), coinItems: topItems('coins'),
      sections: [...sections.values()].sort((x, y) => y.stars - x.stars || y.coins - x.coins),
      top,
    },
    now: nowCounts,
    levels: Array.from({ length: highest }, (_, i) => ({ level: i + 1, name: CLICK_LEVELS[i]?.name || '', n: levels.get(i + 1) || 0 })),
    // where a number starts: events are kept keepDays days, golden paws and «бота вернули» are counted from this version
    since: { events: firstEvent ? dayKey(firstEvent) : null, taps: since(db, 'taps'), golden: since(db, 'golden'), readded: since(db, 'bot_added'), opens: since(db, 'open') },
    keepDays: RETENTION_DAYS,
    tz: config.tzOffset,
  };
}

export class Busy extends Error {}
const CACHE_MS = 60e3;
const RUNS_PER_MINUTE = 20; // a new period reads its days: a flood of periods must not hold up the game

/** The page's numbers for a request's period (see parsePeriod). The same period within a minute is not counted again. */
export async function statsFor(db, q = {}, { now = Date.now(), limit = false } = {}) {
  const st = stateOf(db);
  const period = parsePeriod(q, { now, first: firstDay(db) });
  const key = `${period.from}|${period.to}|${period.scope}|${period.today}`;
  const hit = st.cache.get(key);
  if (hit && now - hit.at >= 0 && now - hit.at < CACHE_MS) return hit.data;
  if (st.pending.has(key)) return st.pending.get(key);
  if (limit) {
    st.runs = st.runs.filter((at) => now - at < 60e3);
    if (st.runs.length >= RUNS_PER_MINUTE) throw new Busy('busy');
    st.runs.push(now);
  }
  const job = compute(db, period, now).then((data) => {
    st.cache.delete(key);
    st.cache.set(key, { at: now, data });
    for (const k of st.cache.keys()) { if (st.cache.size <= 24) break; st.cache.delete(k); }
    return data;
  }).finally(() => st.pending.delete(key));
  st.pending.set(key, job);
  return job;
}

// ---------- who may look ----------
export const LINK_HOURS = 24;
let devKey = null;
/** The key of browser links: from the bot's token, so a new token ends all old links. Without a bot only DEV has links. */
function linkKey() {
  if (config.botToken) return crypto.createHmac('sha256', 'stats-link').update(config.botToken).digest();
  return config.dev ? (devKey ??= crypto.randomBytes(32)) : null;
}
const sign = (key, body) => crypto.createHmac('sha256', key).update(body).digest('base64url');

/** «<admin id>.<expires, unix s>.<signature>», or null for anyone who is not an admin. */
export function statsToken(userId, now = Date.now()) {
  const key = linkKey();
  if (!key || !isAdmin(userId)) return null;
  const body = `${Number(userId)}.${Math.floor((now + LINK_HOURS * HOUR) / 1000)}`;
  return `${body}.${sign(key, body)}`;
}

/** The admin a link was given to, or null: forged, expired, or the id is no longer in ADMIN_IDS. */
export function tokenUser(token, now = Date.now()) {
  const m = /^(\d{1,16})\.(\d{1,12})\.([\w-]{43})$/.exec(String(token ?? ''));
  const key = linkKey();
  if (!m || !key) return null;
  const want = Buffer.from(sign(key, `${m[1]}.${m[2]}`));
  const got = Buffer.from(m[3]);
  if (want.length !== got.length || !crypto.timingSafeEqual(want, got)) return null;
  if (Number(m[2]) * 1000 <= now) return null;
  return isAdmin(m[1]) ? Number(m[1]) : null;
}

/** The browser link for /stats: the token rides in the #fragment, which browsers never send to a server. */
export function statsLink(userId, now = Date.now()) {
  const t = statsToken(userId, now);
  return t && config.publicUrl ? `${config.publicUrl}/stats.html#t=${t}` : null;
}

/** The admin looking at the page, or null. Authorization: «tma <initData>» in Telegram, «Link <token>» in a browser;
 *  DEV also takes x-dev-user like the rest of the game. */
export function statsViewer(headers = {}, now = Date.now()) {
  const h = String(headers.authorization || '');
  let id = null;
  if (h.startsWith('tma ')) id = validateInitData(h.slice(4))?.user?.id ?? null;
  else if (h.startsWith('Link ')) id = tokenUser(h.slice(5), now);
  else if (config.dev && headers['x-dev-user']) id = Number(/^(\d+)/.exec(String(headers['x-dev-user']))?.[1]) || null;
  return id != null && isAdmin(id) ? Number(id) : null;
}

/** GET /api/stats: { status, body }. Anyone but an admin gets 403 before anything is counted. */
export async function statsRoute(db, { headers = {}, query = {}, now = Date.now() } = {}) {
  if (!statsViewer(headers, now)) return { status: 403, body: { error: 'Эта страница только для автора игры' } };
  try {
    return { status: 200, body: await statsFor(db, query, { now, limit: true }) };
  } catch (e) {
    if (e instanceof Busy) return { status: 429, body: { error: 'Слишком часто. Подожди минутку 🙂' } };
    throw e;
  }
}
