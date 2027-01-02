// The players' news channel (DEV_CHANNEL): once a day at 20:00 game time the bot posts one digest of what went live.
// The lines live in src/news.json, each pull request adds its own. Channel posts stay: they are never given to
// game.rememberPost (the 3-hour clean-up of group chats) and do not count in the group's 4 a day (takePost).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { config, dayKey, localHour, DAY } from './config.js';
import { tg as telegram, getBotUsername, appLink } from './telegram.js';
import { log } from './log.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const NEWS_FILE = path.join(ROOT, 'src/news.json');
export const NEWS_HOUR = 20; // game time
export const MAX_PHOTOS = 2;
const CAPTION_MAX = 1024; // Telegram's limit for a photo caption
const RETRY_GAP = 10 * 60e3; // a failed post is tried again not sooner than this

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

export const loadNews = (file = NEWS_FILE) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** DEV_CHANNEL → chat_id: «@name» and «https://t.me/name» give «@name», a numeric id stays. A private invite link
 *  (t.me/+…) can not be a chat_id: null. */
export function channelId(link) {
  const s = String(link ?? '').trim();
  if (/^-?\d+$/.test(s)) return s;
  const m = /^(?:@|(?:https?:\/\/)?t\.me\/)?([A-Za-z][\w]{3,})\/?$/.exec(s);
  return m ? `@${m[1]}` : null;
}

/** The post: «🐾 Новое в Кошке чата · 2 января», a line per entry, and the game's link if there is one. */
export function digestText(entries, day, { link = '' } = {}) {
  const [, m, d] = day.split('-').map(Number);
  const lines = [`🐾 Новое в Кошке чата · ${d} ${MONTHS[m - 1]}`, '', ...entries.map((n) => `• ${n.text}`)];
  if (link) lines.push('', `👉 Играть: ${link}`);
  return lines.join('\n');
}

const posted = (db) => new Set(db.prepare('SELECT id FROM news_posted').all().map((r) => r.id));

/** Entries not posted yet whose day has come. */
export function pendingNews(db, entries = loadNews(), now = Date.now()) {
  const today = dayKey(now);
  const done = posted(db);
  return entries.filter((n) => n.day <= today && !done.has(n.id));
}

const kv = (db, k) => db.prepare('SELECT v FROM kv WHERE k = ?').get(k)?.v;
const setKv = (db, k, v) => db.prepare('INSERT INTO kv (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v').run(k, String(v));
const mark = (db, list, now) => {
  const put = db.prepare('INSERT OR IGNORE INTO news_posted (id, at) VALUES (?, ?)');
  for (const n of list) put.run(n.id, now);
};

async function send(tg, chatId, text, files) {
  const form = () => {
    const f = new FormData();
    f.append('chat_id', chatId);
    return f;
  };
  const caption = text.length <= CAPTION_MAX ? text : null; // too long for a caption: the photos go first, the words after
  if (files.length === 1) {
    const f = form();
    f.append('photo', new Blob([files[0].data], { type: 'image/jpeg' }), files[0].name);
    if (caption) f.append('caption', caption);
    await tg('sendPhoto', f);
  } else if (files.length > 1) {
    const f = form();
    const media = files.map((file, i) => ({ type: 'photo', media: `attach://p${i}`, ...(i === 0 && caption ? { caption } : {}) }));
    f.append('media', JSON.stringify(media));
    files.forEach((file, i) => f.append(`p${i}`, new Blob([file.data], { type: 'image/jpeg' }), file.name));
    await tg('sendMediaGroup', f);
  }
  if (!files.length || !caption) await tg('sendMessage', { chat_id: chatId, text, link_preview_options: { is_disabled: true } });
}

/**
 * Posts the day's digest into the channel when it is 20:00 or later and there is something new. One post a day;
 * a failed one is tried again in 10 minutes. Entries older than yesterday are not posted, only marked: the first
 * run must not dump the whole history. `store`: a Game or its db. Returns how many entries went out.
 */
export async function postNews(store, {
  tg = telegram, now = Date.now(), entries = loadNews(), channel = config.devChannel, root = ROOT,
  link = getBotUsername() ? appLink(null) : '',
} = {}) {
  const db = store.db ?? store;
  const chatId = channelId(channel);
  if (!chatId || localHour(now) < NEWS_HOUR) return 0;
  const today = dayKey(now);
  if (kv(db, 'news_day') === today) return 0;
  if (now - Number(kv(db, 'news_try') || 0) < RETRY_GAP) return 0;
  const waiting = pendingNews(db, entries, now);
  const fresh = dayKey(now - DAY);
  mark(db, waiting.filter((n) => n.day < fresh), now);
  const list = waiting.filter((n) => n.day >= fresh);
  if (!list.length) return 0;
  const files = [];
  for (const p of list.flatMap((n) => n.photos || []).slice(0, MAX_PHOTOS)) {
    try { files.push({ name: path.basename(p), data: fs.readFileSync(path.join(root, p)) }); } catch (err) { log.warn('news_photo', { err }); }
  }
  setKv(db, 'news_try', now);
  try {
    await send(tg, chatId, digestText(list, today, { link }), files);
  } catch (err) {
    log.error('news_post', { err });
    return 0;
  }
  mark(db, list, now);
  setKv(db, 'news_day', today);
  log.info('news_posted', { n: list.length, day: today });
  return list.length;
}
