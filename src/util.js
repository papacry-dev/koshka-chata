export class GameError extends Error {}
export const fail = (msg) => { throw new GameError(msg); };
export const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
// «Котёнок на двоих» lives in a virtual chat with an id far below any Telegram group id
export const PAIR_BASE = -8e15;
export const isPairId = (id) => Number(id) <= PAIR_BASE;
/** The weekly tournament's league of a home: groups play groups, pairs «на двоих» play pairs. */
export const LEAGUES = ['groups', 'pairs'];
export const leagueOf = (id) => (isPairId(id) ? 'pairs' : 'groups');
/** « AND chat_id <= PAIR_BASE»: a WHERE of one league's homes by their id column; no league, no condition. */
export const leagueSql = (col, league) => (league ? ` AND ${col} ${league === 'pairs' ? '<=' : '>'} ${PAIR_BASE}` : '');
// people's words for an agent or a report: one quoted line each, so they cannot look like a part of the text around
export const quote = (text, max = 300) => JSON.stringify(String(text).replace(/[\p{Cc}\p{Cf}\u2028\u2029]+/gu, ' ').slice(0, max));
export const pick = (a, rnd = Math.random) => a[Math.floor(rnd() * a.length)];
/** A cat's name as the box and the card keep it: no control characters or <>, trimmed, at most 20 characters ('' if nothing is left). */
export const cleanName = (raw) => String(raw ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 20);

export const HOUR_MS = 3600e3;
