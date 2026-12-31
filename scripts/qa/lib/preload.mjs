// Loaded into the DEV server with `node --import` by scripts/qa (never in the game itself):
// - QA_CLOCK_SHIFT_MS moves the server's clock (Date.now, new Date()) so a scenario can live through midnight, a new week,
//   a new month or the New Year without waiting;
// - every fetch() to a host other than this machine is refused and written to the log: a DEV server must not reach
//   Telegram or the live game.
const shift = Number(process.env.QA_CLOCK_SHIFT_MS || 0);
if (shift) {
  const RealDate = Date;
  const now = () => RealDate.now() + shift;
  class ShiftedDate extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(now()); }
    static now() { return now(); }
  }
  globalThis.Date = ShiftedDate;
}

const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    console.error(`[qa] blocked outbound fetch: ${url.protocol}//${url.hostname}${url.pathname.replace(/bot[^/]+/, 'bot…')}`);
    throw new TypeError('qa: outbound requests are blocked');
  }
  return realFetch(input, init);
};
