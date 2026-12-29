// Numbers for the author's page. No people's names and no chat titles: cats, counts and the wishes of the players.
import { config, DAY, HOUR, dayKey } from './config.js';
import { pseudonym } from './telemetry.js';
import { petView } from './scene.js';
import { clickLevel } from './clicker.js';
import { listWishes, wishTask } from './wishes.js';

export const isAdmin = (id) => config.adminIds.includes(Number(id));

const parse = (row) => ({ ...row, look: JSON.parse(row.look), equipped: JSON.parse(row.equipped) });

export function adminStats(db, { now = Date.now(), days = 14 } = {}) {
  const keys = Array.from({ length: days }, (_, i) => dayKey(now - (days - 1 - i) * DAY));
  const byDay = new Map(keys.map((day) => [day, { opened: new Set(), played: new Set(), actions: 0, taps: 0 }]));
  const kinds = new Map();
  const today = keys.at(-1);
  const visitors = new Map(); // chat pseudonym -> who came to this cat today
  const visit = (cid, person) => { if (!visitors.has(cid)) visitors.set(cid, new Set()); visitors.get(cid).add(person); };
  const week = new Set(keys.slice(-7));

  const ids = new Map(); // events know people only by pseudonym, actions by id: bring both to one form
  const uid = (id) => ids.get(id) ?? ids.set(id, pseudonym(db, 'u', id)).get(id);
  for (const a of db.prepare(`SELECT day, kind, user_id, chat_id, COUNT(*) n FROM actions WHERE day >= ? GROUP BY day, kind, user_id, chat_id`).all(keys[0])) {
    const d = byDay.get(a.day);
    if (!d) continue;
    d.played.add(uid(a.user_id));
    d.actions += a.n;
    if (a.day === today) visit(pseudonym(db, 'c', a.chat_id), uid(a.user_id));
    if (week.has(a.day)) kinds.set(a.kind, (kinds.get(a.kind) || 0) + a.n);
  }

  const hours = Array(24).fill(0);
  for (const r of db.prepare('SELECT CAST(created_at / ? + ? AS INTEGER) % 24 h, COUNT(*) n FROM actions WHERE day >= ? GROUP BY h').all(HOUR, config.tzOffset, keys.at(-7))) hours[r.h] = r.n;
  const games = db.prepare(`SELECT substr(detail, 1, instr(detail, ':') - 1) game, COUNT(*) n FROM actions
    WHERE kind = 'game' AND detail LIKE '%:%' AND day >= ? GROUP BY game ORDER BY n DESC`).all(keys.at(-7));
  const newcomers = db.prepare('SELECT COUNT(*) n FROM (SELECT MIN(day) first FROM actions GROUP BY user_id) WHERE first >= ?').get(keys.at(-7)).n;

  let stars = 0;
  const meow = { answered: 0, ignored: 0 };
  const errors = { server: 0, client: 0 };
  const events = db.prepare('SELECT at, name, uid, cid, tag, n FROM events WHERE at > ? AND at <= ?').all(now - (days + 1) * DAY, now);
  for (const e of events) {
    const day = dayKey(e.at);
    const d = byDay.get(day);
    if (!d) continue;
    if (e.name === 'open') d.opened.add(e.uid);
    if (e.name === 'taps') { d.taps += e.n; d.played.add(e.uid); if (day === today) visit(e.cid, e.uid); }
    if (!week.has(day)) continue;
    if (e.name === 'meow_first') meow.answered++;
    if (e.name === 'meow_ignored') meow.ignored++;
    if (e.name === 'purchase' && e.tag?.startsWith('stars:')) stars += e.n || 0;
    if (e.name === 'error') errors[e.tag?.startsWith('client:') ? 'client' : 'server']++;
  }
  const people = (list) => list.reduce((all, day) => all.union(byDay.get(day).played), new Set()).size;
  const since = (name) => { const at = db.prepare('SELECT MIN(at) at FROM events WHERE name = ?').get(name).at; return at ? dayKey(at) : null; };

  const pets = db.prepare(`SELECT p.*, COALESCE(c.total, 0) purrs, COALESCE(c.floor, 0) click_floor FROM pets p JOIN chats h ON h.chat_id = p.chat_id
    LEFT JOIN clicker c ON c.pet_id = p.id WHERE p.status != 'gone' ORDER BY p.status, purrs DESC, p.id`).all().map(parse);
  const wishes = listWishes(db);
  const count = (sql) => db.prepare(sql).get().n;
  return {
    now,
    since: { opened: since('open'), taps: since('taps') },
    totals: {
      cats: pets.filter((p) => p.status === 'alive').length,
      boxes: pets.filter((p) => p.status === 'egg').length,
      gone: count(`SELECT COUNT(*) n FROM pets WHERE status = 'gone'`),
      people: count('SELECT COUNT(DISTINCT user_id) n FROM members'),
      chats: count('SELECT COUNT(*) n FROM chats WHERE bot_active = 1'),
    },
    days: keys.map((day) => { const d = byDay.get(day); return { day, opened: d.opened.size, played: d.played.size, actions: d.actions, taps: d.taps }; }),
    kinds: [...kinds].sort((a, b) => b[1] - a[1]).map(([kind, n]) => ({ kind, n })),
    week: { people: people(keys.slice(-7)), before: people(keys.slice(-14, -7)), newcomers, stars },
    hours, games, meow, errors,
    cats: pets.slice(0, 60).map((p) => ({
      ...petView(p, now), name: p.name, clean: p.clean, visitors: visitors.get(pseudonym(db, 'c', p.chat_id))?.size || 0, level: clickLevel(p.purrs, p.click_floor),
      days: p.hatched_at ? Math.floor((now - p.hatched_at) / DAY) : 0,
    })),
    wishes, task: wishTask(wishes),
    ratings: { ...db.prepare('SELECT COUNT(*) n, AVG(rating) avg FROM feedback WHERE rating IS NOT NULL AND created_at > ? AND created_at <= ?').get(now - 7 * DAY, now) },
  };
}
