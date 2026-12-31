// Product events in the same SQLite base. No texts, names or usernames; people and chats only as salted HMAC.
// Nothing here may break the game: every write is guarded, game methods are wrapped from the outside.
import crypto from 'node:crypto';
import { config, DAY, HOUR } from './config.js';
import { log } from './log.js';

export const RETENTION_DAYS = 90;
const OPEN_GAP = 10 * 60e3; // /api/me is re-read after pair actions: one «open» per 10 minutes
const ERRORS_PER_HOUR = 200;

/** Stable pseudonym of a person ('u') or a chat ('c'). The salt lives in kv. */
export function pseudonym(db, kind, id) {
  db.prepare(`INSERT OR IGNORE INTO kv (k, v) VALUES ('tm_salt', ?)`).run(crypto.randomBytes(32).toString('hex'));
  const salt = db.prepare(`SELECT v FROM kv WHERE k = 'tm_salt'`).get().v;
  return crypto.createHmac('sha256', salt).update(`${kind}:${id}`).digest('hex').slice(0, 16);
}

export function createTelemetry(db, { enabled = config.telemetry } = {}) {
  const opened = new Map();
  const tapRows = new Map(); // person + chat + hour -> event id: taps come every second and a half, one row an hour is enough
  const errorCounts = new Map(); // client and server have separate ceilings

  const safe = (fn) => {
    try { return fn(); } catch (err) { log.warn('telemetry_failed', { err }); return undefined; }
  };

  function track(name, { user, chat, tag, ref, n, at = Date.now() } = {}) {
    if (!enabled) return;
    safe(() => {
      // tags are short identifiers (action kind, item id, game): anything else could be someone's words
      const clean = tag == null ? null : /^[\w:.-]{1,60}$/.test(tag) ? String(tag) : 'other';
      db.prepare('INSERT INTO events (at, name, uid, cid, tag, ref, n) VALUES (?, ?, ?, ?, ?, ?, ?)').run(
        at, name, user ? pseudonym(db, 'u', user) : null, chat ? pseudonym(db, 'c', chat) : null,
        clean, ref ?? null, Number.isFinite(n) ? n : null);
    });
  }

  function open(user, chat) {
    const now = Date.now();
    if (now - (opened.get(user) || 0) < OPEN_GAP) return;
    if (opened.size > 10000) opened.clear();
    opened.set(user, now);
    track('open', { user, chat });
  }

  /** taps, golden paws: added up in one row per person, chat and hour */
  function hourly(name, user, chat, n) {
    if (!enabled || !n) return;
    const hour = Math.floor(Date.now() / HOUR);
    const key = `${name}:${hour}:${chat}:${user}`;
    const id = tapRows.get(key);
    if (id) { safe(() => db.prepare('UPDATE events SET n = n + ? WHERE id = ?').run(n, id)); return; }
    if (tapRows.size > 10000) tapRows.clear();
    safe(() => tapRows.set(key, db.prepare('INSERT INTO events (at, name, uid, cid, n) VALUES (?, ?, ?, ?, ?)')
      .run(Date.now(), name, pseudonym(db, 'u', user), pseudonym(db, 'c', chat), n).lastInsertRowid));
  }
  const taps = (user, chat, n) => hourly('taps', user, chat, n);

  function error(tag) {
    const key = `${tag.split(':')[0]}:${Math.floor(Date.now() / HOUR)}`;
    if (errorCounts.size > 20) errorCounts.clear();
    errorCounts.set(key, (errorCounts.get(key) || 0) + 1);
    if (errorCounts.get(key) <= ERRORS_PER_HOUR) track('error', { tag });
  }

  /** Drop everything older than the retention period (runs even with telemetry off). */
  function purge(now = Date.now()) {
    const before = now - RETENTION_DAYS * DAY;
    safe(() => db.prepare('DELETE FROM events WHERE at < ?').run(before));
    safe(() => db.prepare('DELETE FROM feedback WHERE created_at < ?').run(before));
  }

  /** Listen to the game by wrapping methods on this instance. Read-only towards the game state. */
  function instrument(game) {
    if (!enabled) return game;
    const wrap = (method, after, before) => {
      if (typeof game[method] !== 'function') return log.warn('telemetry_no_method', { method });
      const original = game[method].bind(game);
      game[method] = (...args) => {
        const memo = before && safe(() => before(...args));
        const result = original(...args);
        safe(() => after(result, args, memo));
        return result;
      };
    };
    const one = (sql, ...p) => db.prepare(sql).get(...p);

    wrap('logAction', (_, [pet, user, kind, detail]) => {
      const who = { user, chat: pet.chat_id };
      if (kind === 'buy') track('purchase', { ...who, tag: `coins:${detail}` });
      else if (kind === 'game') track('game_end', { ...who, tag: detail.split(':')[0], n: Number(detail.split(':')[1]) });
      else if (kind !== 'stars') track('action', { ...who, tag: kind });
    });
    wrap('completePurchase', (result, [payload]) => {
      if (!result || result.already) return;
      const p = one('SELECT chat_id, user_id, item, stars FROM purchases WHERE id = ?', payload);
      track('purchase', { user: p.user_id, chat: p.chat_id, tag: `stars:${p.item.split(':')[0]}`, n: p.stars });
    });
    // a «мяу» the chat did not hear (its admin made the cat quieter) stays out of the report's answer rate
    wrap('spawnWant', (w, [pet]) => { if (w) track(w.heard ? 'meow_sent' : 'meow_quiet', { chat: pet.chat_id, tag: w.kind, ref: w.id }); });
    wrap('respondWant', (_, [chat, user, id]) => {
      const w = one('SELECT id, kind, created_at, responders FROM wants WHERE id = ? OR (? IS NULL AND chat_id = ?) ORDER BY id DESC LIMIT 1', id ?? null, id ?? null, chat);
      if (w && JSON.parse(w.responders).length === 1) track('meow_first', { user, chat, tag: w.kind, ref: w.id, n: (Date.now() - w.created_at) / 60e3 });
    });
    wrap('expireWants', (_, args, rows) => {
      for (const w of rows || []) {
        if (one('SELECT status FROM wants WHERE id = ?', w.id)?.status === 'failed') track('meow_ignored', { chat: w.chat_id, tag: w.kind, ref: w.id });
      }
    }, (now = Date.now()) => db.prepare(`SELECT id, chat_id, kind FROM wants WHERE status = 'open' AND expires_at < ? AND responders = '[]'`).all(now));
    wrap('tap', (r, [chat, user]) => { taps(user, chat, r.taps); if (r.gold) hourly('golden', user, chat, 1); });
    wrap('startGame', (_, [chat, user, name]) => track('game_start', { user, chat, tag: name }));
    wrap('warmEgg', (r, [chat, user]) => { if (r.hatched) track('adopted', { user, chat }); });
    wrap('applyDecay', (_, [pet], was) => { if (was === 'alive' && pet.status === 'gone') track('cat_left', { chat: pet.chat_id }); }, (pet) => pet.status);
    wrap('setBotActive', (_, [chat, active], was) => { if (was && !active) track('bot_removed', { chat }); },
      (chat) => !!one('SELECT bot_active FROM chats WHERE chat_id = ?', chat)?.bot_active);
    // the bot came into a group: a new one, or back where it had been removed (upsertChat runs on every group message)
    wrap('upsertChat', (_, [chat], was) => { if (was && !was.active) track('bot_added', { chat, tag: was.known ? 'back' : 'new' }); },
      (chat) => { const c = one('SELECT bot_active FROM chats WHERE chat_id = ?', chat); return { known: !!c, active: !!c?.bot_active }; });
    wrap('migrateChat', (_, [from, to]) => db.prepare('UPDATE events SET cid = ? WHERE cid = ?').run(pseudonym(db, 'c', to), pseudonym(db, 'c', from)));
    return game;
  }

  return { enabled, track, open, error, purge, instrument };
}
