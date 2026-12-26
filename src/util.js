export class GameError extends Error {}
export const fail = (msg) => { throw new GameError(msg); };
export const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
// «Котёнок на двоих» lives in a virtual chat with an id far below any Telegram group id
export const PAIR_BASE = -8e15;
export const isPairId = (id) => Number(id) <= PAIR_BASE;
export const pick = (a, rnd = Math.random) => a[Math.floor(rnd() * a.length)];

export const HOUR_MS = 3600e3;
