import fs from 'node:fs';
import path from 'node:path';

// Minimal .env loader (no dependencies)
const envFile = path.resolve('.env');
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
  }
}

export const config = {
  botToken: process.env.BOT_TOKEN || '',
  publicUrl: (process.env.PUBLIC_URL || '').replace(/\/$/, ''),
  // постоянный адрес (страница-переадресация на Vercel) — для кнопок, которые живут дольше туннеля
  stableUrl: (process.env.STABLE_URL || '').replace(/\/$/, ''),
  appShortName: process.env.APP_SHORT_NAME || '',
  port: Number(process.env.PORT || 8080),
  tzOffset: Number(process.env.TZ_OFFSET || 5),
  hatchWarmers: Math.max(1, Number(process.env.HATCH_WARMERS || 2)),
  dev: process.env.DEV === '1',
  telemetry: process.env.TELEMETRY !== '0',
  feedbackAsk: process.env.FEEDBACK_ASK === '1', // weekly «как вам кошка?» in private chats
  devChannel: (process.env.DEV_CHANNEL || '').trim(), // ссылка на канал разработчика (кнопка «Подписаться на разработчика»)
  adminIds: (process.env.ADMIN_IDS || '').split(',').map(Number).filter(Number.isSafeInteger).filter(Boolean), // who sees /admin.html
  supportContact: process.env.SUPPORT_CONTACT || '', // @username для вопросов по оплате звёздами
  dbPath: process.env.DB_PATH || path.resolve('data/game.db'),
};

/** Daily ration of the bot's own posts into one chat (the cat mustn't flood the group). */
export const POSTS_PER_DAY = 4;
export const WANTS_PER_DAY = 3; // «мяу»: breakfast, a game or cuddles, dinner
// The cat answering people in the chat («кис-кис», «мяу», a reply to her) is not in the 4 a day,
// but one person chatting about her must not get a ping every few minutes.
export const CHAT_REPLY_GAP = 30 * 60 * 1000; // one pause for all her answers in a chat
export const CHAT_REPLIES_PER_DAY = 6;
export const NAME_REACT_GAP = 30 * 60 * 1000; // a ❤ on a message that mentions her name
export const EXTRA_PER_DAY = 1; // a prank, a gift, an «I'm hungry» alert, a new habit…
/**
 * How often the cat writes into a group: its admin picks in the app (chats.freq). The rationed posts a day per mode.
 * The cat still starts WANTS_PER_DAY «мяу» in every mode: those the chat does not hear live only in the game.
 * kind: 'always' (adoption, a move, illness, leaving) goes out in every mode.
 */
export const FREQ_MODES = {
  normal: { total: POSTS_PER_DAY, want: WANTS_PER_DAY, extra: EXTRA_PER_DAY },
  daily: { total: 1, want: 1, extra: 0 }, // the day's first «мяу»
  pause: { total: 0, want: 0, extra: 0 },
};

/** The litter tray isn't dirtied by the hour: the cat visits it ~3 times a day, each visit takes this much. */
export const POTTY_DIRT = 25;

// ---- time helpers (game-local time = UTC + tzOffset) ----
const H = 3600e3;
export const HOUR = H;
export const DAY = 24 * H;

function local(ts) { return new Date(ts + config.tzOffset * H); }
const pad = (n) => String(n).padStart(2, '0');

export function dayKey(ts = Date.now()) {
  const d = local(ts);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
export function monthKey(ts = Date.now()) {
  const d = local(ts);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}
/** Week key = local date of that week's Monday */
export function weekKey(ts = Date.now()) {
  const d = local(ts);
  const dow = (d.getUTCDay() + 6) % 7; // 0 = Monday
  const mon = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - dow));
  return `${mon.getUTCFullYear()}-${pad(mon.getUTCMonth() + 1)}-${pad(mon.getUTCDate())}`;
}
export function prevWeekKey(ts = Date.now()) { return weekKey(ts - 7 * DAY); }
export function prevMonthKey(ts = Date.now()) {
  const d = local(ts);
  const p = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 15));
  return `${p.getUTCFullYear()}-${pad(p.getUTCMonth() + 1)}`;
}
/** UTC timestamp when the current local week ends */
export function weekEndsAt(ts = Date.now()) {
  const [y, m, d] = weekKey(ts).split('-').map(Number);
  return Date.UTC(y, m - 1, d + 7) - config.tzOffset * H;
}
export function monthEndsAt(ts = Date.now()) {
  const [y, m] = monthKey(ts).split('-').map(Number);
  return Date.UTC(y, m, 1) - config.tzOffset * H;
}
export function localHour(ts = Date.now()) { return local(ts).getUTCHours(); }
