export class GameError extends Error {}
export const fail = (msg) => { throw new GameError(msg); };
export const clamp = (v, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, v));
export const pick = (a, rnd = Math.random) => a[Math.floor(rnd() * a.length)];
