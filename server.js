import http from 'node:http';
import path from 'node:path';
import { config } from './src/config.js';
import { openDb } from './src/db.js';
import { Game, GameError } from './src/game.js';
import { fail } from './src/util.js';
import { validateInitData, staleInitData, STALE_LOGIN, decodeChat, getBotUsername, appLink, inviteLink, boxLink } from './src/telegram.js';
import { createIO, startBot, verifyMembership, memberOf, checkGroupAdmin, isAdminStatus } from './src/bot.js';
import { tg } from './src/telegram.js';
import { log, captureConsole } from './src/log.js';
import { createTelemetry } from './src/telemetry.js';
import { adminStats, isAdmin } from './src/admin.js';
import { GIFT_NOW } from './src/gifts.js';
import { statsRoute, statsToken, forgetStats } from './src/stats.js';
import { createClientErrors, CLIENT_ERROR_LIMIT } from './src/client-error.js';
import { askFeedback } from './src/feedback.js';
import { sendLetters } from './src/broadcast.js';
import { postNews } from './src/news.js';
import { addWish, sortWishes, tellAdmins, wishMedia, sendWishMedia } from './src/wishes.js';
import { purrStats } from './src/clicker.js';
import { avatar } from './src/avatar.js';
import { serveStatic } from './src/static.js';
import { sceneSVG, petView } from './src/scene.js';
import { renderPNG } from './src/picture.js';
import { loveGIF } from './src/love-card.js';
import { boxGIF, SIZE as BOX_SIZE } from './src/box-card.js';
import { cardGIF, cardText, SIZE as CARD_SIZE } from './src/share-card.js';
import { g } from './public/shared.js';
import crypto from 'node:crypto';

const db = openDb();
const telemetry = createTelemetry(db);
captureConsole((tag) => telemetry.error(`server:${tag}`));
process.on('uncaughtExceptionMonitor', (err) => log.error('uncaught', { err }));
let game;
const io = createIO(() => game);
// DEV without a bot: remember what the bot would have posted, so the trial version can show it
const devLog = new Map();
if (config.dev && !config.botToken) {
  const keep = (chatId, text) => { const l = devLog.get(chatId) || []; l.unshift({ text, at: Date.now() }); devLog.set(chatId, l.slice(0, 40)); };
  const { notify, edit } = io;
  // a sticker has no words in the chat: show its buttons instead (an event's sticker has one, with the news)
  const shown = (text, opts) => (opts.sticker ? `🖼 стикер [${[...(opts.buttons || []).map((b) => b.text), opts.button && `🐾 ${opts.button}`, opts.link].filter(Boolean).join(' | ')}]`
    : opts.stickerButton ? `🖼 стикер [${opts.stickerButton}]` : text);
  // a pair's messages go to each of the two privately (linkChat is the pair): its home's log shows them, whose private chat first
  const home = (chatId, opts) => (opts.linkChat && opts.linkChat !== chatId ? [opts.linkChat, `💌 личка ${chatId}: `] : [chatId, '']);
  io.notify = (chatId, text, opts = {}) => { const [c, to] = home(chatId, opts); keep(c, to + shown(text, opts)); notify(chatId, text, opts); };
  io.edit = (chatId, messageId, text, opts = {}) => { const [c, to] = home(chatId, opts); keep(c, `✏️ ${to}${shown(text, opts)}`); edit(chatId, messageId, text, opts); };
  const { remove } = io;
  io.remove = (chatId, messageId) => { keep(chatId, '🗑 «мяу» убрано из чата'); remove(chatId, messageId); };
}
game = telemetry.instrument(new Game(db, io));
// levels reached without their coins and things (the 30-level scale of 29.12) get them once, quietly: the feed shows «🎁»
{ const cats = game.catchUpLevelRewards(); if (cats) log.info('level_rewards', { cats }); }
telemetry.purge();
// totals only (no chats or people): the author sets the tap level scale from them
const logPurrs = () => { try { log.info('purr_stats', purrStats(db)); } catch (err) { log.error('purr_stats', { err }); } };
logPurrs();
setInterval(logPurrs, 6 * 3600e3).unref();
setInterval(() => telemetry.purge(), 6 * 3600e3).unref();
if (config.botToken && config.feedbackAsk) {
  setInterval(() => askFeedback(game).catch((err) => log.error('feedback_ask', { err })), 10 * 60e3).unref();
}

if (config.botToken) {
  let sending = false; // one pass at a time: a long list must not start twice
  setInterval(() => {
    if (sending) return;
    sending = true;
    sendLetters(game).then((n) => n && log.info('letters_sent', { n })).catch((err) => log.error('letters', { err })).finally(() => { sending = false; });
  }, 60e3).unref();
}

// the day's news into the players' channel at 20:00 game time (src/news.json); channel posts are never cleaned up
if (config.botToken && config.devChannel) setInterval(() => postNews(game).catch((err) => log.error('news_post', { err })), 5 * 60e3).unref();
if (config.botToken) setInterval(() => tellAdmins(game).catch((err) => log.error('wishes_tell', { err })), 10 * 60e3).unref();

const PUBLIC = path.resolve('public');

function send(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(body));
}

const clientError = createClientErrors(telemetry);

/** Body as text, or null when over the limit (the rest is drained so the reply still reaches the client). */
async function readSmall(req, limit) {
  let size = 0;
  const chunks = [];
  for await (const c of req) {
    size += c.length;
    if (size > 64e3) break; // a flood: stop reading, the connection is dropped
    if (size <= limit) chunks.push(c);
  }
  return size > limit ? null : Buffer.concat(chunks).toString('utf8');
}

const WISH_BODY = 6e6; // a wish with 3 pictures and a voice of a minute, in base64 (src/wishes.js WISH_MEDIA)
async function readBody(req, limit = 64e3) {
  let size = 0;
  const chunks = [];
  for await (const c of req) { size += c.length; if (size > limit) throw new GameError('Слишком большой запрос'); chunks.push(c); }
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new GameError('Плохой JSON'); }
}

/** Identify the Telegram user from initData (or a fake user in DEV mode). */
function auth(req) {
  const h = req.headers.authorization || '';
  if (h.startsWith('tma ')) {
    const data = validateInitData(h.slice(4));
    if (data?.user?.id) return { user: data.user, startParam: data.start_param };
  }
  if (config.dev && req.headers['x-dev-user']) {
    const [id, ...name] = String(req.headers['x-dev-user']).split(':');
    if (/^\d+$/.test(id)) return { user: { id: Number(id), first_name: decodeURIComponent(name.join(':') || `Игрок ${id}`) }, startParam: req.headers['x-dev-start'] };
  }
  return null;
}

// tiny per-user rate limit
const hits = new Map();
function rateLimited(userId) {
  const now = Date.now();
  const h = hits.get(userId) || { t: now, n: 0 };
  if (now - h.t > 10e3) { h.t = now; h.n = 0; }
  h.n++;
  hits.set(userId, h);
  return h.n > 80;
}

const verified = new Map(); // `${chat}:${user}` -> expires
async function requireChat(chatIdRaw, user) {
  let chatId = Number(chatIdRaw);
  if (!Number.isSafeInteger(chatId) || chatId >= 0) throw new GameError('Не выбран чат');
  // a group that became a supergroup: its old buttons name the old id, the home answers under the new one (app.js loadState)
  chatId = game.movedTo(chatId) ?? chatId;
  let key = `${chatId}:${user.id}`;
  if ((verified.get(key) || 0) > Date.now()) return chatId;
  let ok = false;
  if (game.isPair(chatId)) {
    ok = game.isMember(chatId, user.id); // a pair is ours, not Telegram's: membership is by invitation
    if (!ok) { log.info('member_check', { pair: true }); throw new GameError('Это чужой котёнок на двоих'); }
  } else if (config.dev && !config.botToken) {
    if (!game.getChat(chatId)) game.upsertChat(chatId, `Тестовый чат ${String(-chatId).slice(-3)}`);
    ok = !!game.getChat(chatId).bot_active; // a group that removed the bot (POST /api/dev/bot) does not open, as in Telegram
    // DEV without a bot: everyone may try the admin's settings, unless POST /api/dev/admin took them away
    if (!game.admins.has(key)) game.rememberGroupAdmin(chatId, user.id, true);
  } else {
    const r = await memberOf(game, chatId, user);
    if (r.chatId !== chatId) { chatId = r.chatId; key = `${chatId}:${user.id}`; }
    ok = !!r.status;
    game.rememberGroupAdmin(chatId, user.id, isAdminStatus(r.status)); // the chip «how often the cat writes» (state.freq)
  }
  if (!ok) throw new GameError('Ты не участник этого чата (или бота там нет)');
  game.touchMember(chatId, user);
  verified.set(key, Date.now() + 30 * 60e3);
  return chatId;
}

const devRoutes = {
  'POST /api/dev/advance': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    const days = Math.max(0, Math.min(90, Number(body.days) || 1));
    const pet = game.getPet(c);
    if (!pet || pet.status !== 'alive') throw new GameError('Сначала приютите котёнка');
    const shift = days * 86400000;
    db.prepare('UPDATE pets SET hatched_at = hatched_at - ?, created_at = created_at - ?, last_moved_at = 0, sleep_until = 0, next_want_at = 0 WHERE id = ?').run(shift, shift, pet.id);
    const p = game.getPet(c);
    game.lifeTick(game.getChat(c), p, Date.now(), 12);
    return stateFor(c, user);
  },
  'POST /api/dev/meow': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    db.prepare(`UPDATE wants SET status = 'failed' WHERE chat_id = ? AND status = 'open'`).run(c);
    const pet = game.getPet(c);
    if (!pet || pet.status !== 'alive') throw new GameError('Сначала приютите котёнка');
    pet.sleep_until = 0; game.savePet(pet);
    game.spawnWant(game.getPet(c), body.kind || undefined);
    return stateFor(c, user);
  },
  'POST /api/dev/reset': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    db.prepare(`UPDATE pets SET status = 'gone', gone_at = ? WHERE chat_id = ? AND status != 'gone'`).run(Date.now(), c);
    db.prepare(`DELETE FROM pets WHERE chat_id = ? AND status = 'gone'`).run(c);
    db.prepare(`UPDATE wants SET status = 'failed' WHERE chat_id = ?`).run(c);
    return stateFor(c, user);
  },
  'POST /api/dev/coins': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    const pet = game.getPet(c);
    if (pet) { pet.coins += 300; game.savePet(pet); }
    return stateFor(c, user);
  },
  // V3 toys for the test cat: all 50, permanent, so the toy choice can be checked in DEV
  'POST /api/dev/v3toys': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    const pet = game.getPet(c);
    if (!pet || pet.status !== 'alive') throw new GameError('Сначала приютите котёнка');
    for (let i = 1; i <= 50; i++) game.grant(pet, `toy_${String(i).padStart(2, '0')}`);
    game.savePet(pet);
    return stateFor(c, user);
  },
  'GET /api/dev/log': async ({ user, q }) => { const c = await requireChat(q.chat, user); return { log: devLog.get(c) || [] }; },
  // this player stops being the group's admin (admin: false) or is one again: to see what the others see (the 🔔 chip, the card's «Переименовать»)
  'POST /api/dev/admin': async ({ user, body }) => { const c = await requireChat(body.chat, user); game.rememberGroupAdmin(c, user.id, body.admin !== false); return stateFor(c, user); },
  // the statistics page (public/stats.html) with made-up history: only on a DEV server without a bot, whose base is a fresh one
  'POST /api/dev/stats-seed': async ({ body }) => {
    if (config.botToken) fail('Выдуманная история только на DEV-сервере без бота');
    const { seedStats } = await import('./scripts/stats-seed.js');
    const made = seedStats(db, { days: Math.max(7, Math.min(120, Number(body.days) || 45)), seed: Number(body.seed) || 7 });
    forgetStats(db); // the days already counted have new rows now
    return made;
  },
  // the browser link /stats gives in the bot, for an admin of this DEV server (ADMIN_IDS)
  'GET /api/dev/stats-link': async ({ user }) => { const t = statsToken(user.id); if (!t) fail('Не админ: добавь свой id в ADMIN_IDS'); return { url: `/stats.html#t=${t}` }; },
  // the group removes the bot (active: false) or adds it back (true): «бота нет в группе» and «🗑 Удалить» in «Твои котики»
  'POST /api/dev/bot': async ({ user, body }) => {
    const c = Number(body.chat);
    if (game.isPair(c) || !game.isMember(c, user.id)) throw new GameError('Это не твоя группа');
    game.setBotActive(c, !!body.active);
    for (const k of verified.keys()) if (k.startsWith(`${c}:`)) verified.delete(k); // the next visit asks again, as in Telegram
    return { chats: game.userChats(user.id) };
  },
};

// Gallery pictures shared to a chat: Telegram fetches the photo by URL, so it lives here a short while under a random name.
const pics = new Map(); // token -> { data, type, at }
const PIC_TTL = 60 * 60e3;
const PIC_TYPES = { png: 'image/png', gif: 'image/gif' };
/** A picture for Telegram to fetch: returns its address (png or gif). */
function keepPic(data, type = 'png') {
  const now = Date.now();
  for (const [k, v] of pics) if (now - v.at > PIC_TTL || pics.size > 30) pics.delete(k);
  const token = crypto.randomBytes(18).toString('base64url');
  pics.set(token, { data, type, at: now });
  return `${config.publicUrl}/pic/${token}.${type}`;
}
const html = (t) => String(t).replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[ch]));
/** The words under the «heart of the home» loop: who shows it off (a link to them) and what the cat says. */
function loveCaption(user, pet, heart, kind) {
  const who = [user.first_name, user.last_name].filter(Boolean).join(' ') || 'Кто-то';
  return g(pet.gender, `📣 <b><a href="tg://user?id=${user.id}">${html(who)}</a></b> хвастается галереей!\n\n💛 ${html(pet.name)}: «${html(heart.name)}${{ heart: ', ты сердце моего дома!', feed: ' кормит меня вкуснее всех!', pet: ' гладит меня лучше всех!' }[kind]}»\n\nКто больше всех заботится, тот висит в галерее в золотой раме 🖼`);
}
const ruDate = (ts) => new Date(ts + config.tzOffset * 3600e3).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
// link opens this home; homeLink opens the game on one's own cats (for invitations to other chats)
const stateFor = (c, user) => ({ ...game.state(c, user.id), link: getBotUsername() ? appLink(c) : null, homeLink: getBotUsername() ? appLink(null) : null, inviteLink: game.isPair(c) && getBotUsername() ? inviteLink(game.getChat(c).invite) : null });

const routes = {
  'GET /api/me': async ({ user, startParam, q }) => ({
    user: { id: user.id, name: user.first_name },
    admin: isAdmin(user.id), // the author (ADMIN_IDS): «🧪 Лаборатория» in «Игры» (public/lab.js)
    startChat: decodeChat(startParam),
    goPair: startParam === 'newpair',
    invite: (() => { const code = /^p([\w-]{4,20})$/.exec(startParam || '')?.[1] || (config.dev ? q.invite : null); return code ? game.invitePreview(code, user.id) && { code, ...game.invitePreview(code, user.id) } : null; })(),
    chats: game.userChats(user.id),
    bot: getBotUsername(),
    channel: config.devChannel ? (config.devChannel.startsWith('http') ? config.devChannel : `https://t.me/${config.devChannel.replace(/^@/, '')}`) : null,
  }),
  // the author's page (public/admin.html): numbers only, for ids from ADMIN_IDS
  'GET /api/admin': async ({ user }) => {
    if (!isAdmin(user.id)) fail('Эта страница только для автора игры');
    return { ...adminStats(db), gift: game.giftCampaign() };
  },
  'POST /api/admin/wishes': async ({ user, body }) => {
    if (!isAdmin(user.id)) fail('Эта страница только для автора игры');
    sortWishes(db, body.ids, body.status);
    return { ...adminStats(db), gift: game.giftCampaign() };
  },
  // «🎁 Разослать»: the author's gift to every home, once (src/gifts.js); a second press sends nothing
  'POST /api/admin/gift': async ({ user, body }) => {
    if (!isAdmin(user.id)) fail('Эта страница только для автора игры');
    if (body.campaign !== GIFT_NOW) fail('Нет такого подарка');
    game.sendGift(GIFT_NOW);
    return { ...adminStats(db), gift: game.giftCampaign() };
  },
  // a wish: words, up to 3 pictures and a voice (src/wishes.js); the pictures and the voice go to the author in the bot's chat
  'POST /api/wish': async ({ user, body }) => {
    const chat = await requireChat(body.chat, user);
    const media = wishMedia(body);
    const id = addWish(db, { user: user.id, chat, text: body.text, media });
    if (config.botToken && (media.photos.length || media.voice)) sendWishMedia(id, String(body.text ?? '').trim(), media).catch((e) => log.warn('wish_media_failed', { err: e.message }));
    return { ok: true };
  },
  // «🗑 Удалить» in «Твои котики»: a group home one cannot get into leaves this person's list (game.hideHome). Telegram is
  // asked again rather than the 30-minute cache of requireChat; with the bot gone there is nothing to ask.
  'POST /api/chats/forget': async ({ user, body }) => {
    const c = Number(body.chat);
    if (!Number.isSafeInteger(c) || c >= 0) fail('Не выбран чат');
    const enters = !game.isPair(c) && !!game.getChat(c)?.bot_active && game.isMember(c, user.id) && !!(await verifyMembership(game, c, user));
    game.hideHome(c, user.id, { enters });
    verified.delete(`${c}:${user.id}`);
    return { chats: game.userChats(user.id) };
  },
  'POST /api/pair/create': async ({ user }) => game.createPair(user),
  // a nice card for the private chat: photo + «Открыть коробку» that opens the Mini App straight on the invite
  'POST /api/pair/share': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    const chat = game.getChat(c);
    if (!game.isPair(c) || !chat?.invite) fail('Это не котёнок на двоих');
    if (!config.publicUrl || !getBotUsername()) fail('Бот не запущен');
    const pet = game.getPet(c);
    const name = user.first_name || 'Кто-то';
    // the pink box that twitches with a heart flying out (a still photo when the picture cannot be drawn)
    const gif = await boxGIF(pet?.look || {}, { pair: true });
    const url = gif && keepPic(gif, 'gif');
    const media = url
      ? { type: 'gif', gif_url: url, thumbnail_url: url, gif_width: BOX_SIZE, gif_height: BOX_SIZE }
      : { type: 'photo', photo_url: `${config.publicUrl}/share.jpg`, thumbnail_url: `${config.publicUrl}/share.jpg`, photo_width: 640, photo_height: 360 };
    const r = await tg('savePreparedInlineMessage', {
      user_id: user.id,
      result: {
        ...media, id: `pair${c}${Date.now().toString(36)}`.slice(0, 60).replace(/-/g, 'm'),
        caption: `💞 ${name} зовёт тебя растить котёнка вместе!\nОн будет мяукать вам обоим 🐾`,
        reply_markup: { inline_keyboard: [[{ text: '📦 Открыть коробку', url: inviteLink(chat.invite) }]] },
      },
      allow_user_chats: true, allow_group_chats: false, allow_bot_chats: false, allow_channel_chats: false,
    });
    return { id: r.id };
  },
  // «Позвать»: the box that twitches, one line and one button, sent by the player to a chat of their choice (Telegram 8.0)
  'POST /api/box/share': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    const pet = game.getPet(c);
    if (!pet || pet.status !== 'egg') fail('Котёнок уже вылез из коробки');
    const pair = game.isPair(c);
    const caption = pair ? `💞 Котёнок «${pet.name}» ждёт нас двоих — загляни в коробку 🐾` : `🥺 К нашему чату прибился котёнок «${pet.name}»!`;
    const gif = await boxGIF(pet.look, { pair });
    if (!gif) fail('Картинка не нарисовалась, попробуй позже');
    if (!config.botToken) return { dev: `data:image/gif;base64,${gif.toString('base64')}`, caption };
    if (!config.publicUrl || !getBotUsername()) fail('Бот не запущен');
    const url = keepPic(gif, 'gif');
    const r = await tg('savePreparedInlineMessage', {
      user_id: user.id,
      result: {
        type: 'gif', id: `box${pet.id}${Date.now().toString(36)}`, gif_url: url, thumbnail_url: url, gif_width: BOX_SIZE, gif_height: BOX_SIZE, caption,
        reply_markup: { inline_keyboard: [[{ text: pair ? '📦 Открыть коробку' : '🤲 Приласкать', url: boxLink(c, pair ? game.getChat(c)?.invite : null) }]] },
      },
      allow_user_chats: true, allow_group_chats: true, allow_bot_chats: false, allow_channel_chats: false,
    });
    return { id: r.id };
  },
  // «Похвастаться», «Пригласить», «Зайди погладить»: the chat's cat, one line and one button, like the box above (Telegram 8.0).
  // A bare link got Telegram's big preview under it. The words come from the game, not from the player (src/share-card.js).
  'POST /api/share/card': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    const pet = game.getPet(c);
    if (!pet) fail('Здесь пока нет кошки');
    const kind = String(body.kind || '');
    const card = cardText(kind, {
      pet, title: game.getChat(c)?.title, chatLink: appLink(c), gamesLink: appLink(c, 'games'), homeLink: appLink(null),
      brag: kind === 'brag' ? game.bragFor(c, user.id, String(body.game || ''), body.score) : null,
    });
    if (!card) fail('Этим не поделиться');
    const gif = await cardGIF(petView(pet), { pair: game.isPair(c), game: kind === 'brag' ? String(body.game) : null });
    if (!gif) fail('Картинка не нарисовалась, попробуй позже');
    if (!config.botToken) return { dev: `data:image/gif;base64,${gif.toString('base64')}`, caption: card.caption, button: card.button.text };
    if (!config.publicUrl || !getBotUsername()) fail('Бот не запущен');
    const url = keepPic(gif, 'gif');
    const r = await tg('savePreparedInlineMessage', {
      user_id: user.id,
      result: {
        type: 'gif', id: `${kind}${pet.id}${Date.now().toString(36)}`, gif_url: url, thumbnail_url: url, gif_width: CARD_SIZE, gif_height: CARD_SIZE,
        caption: card.caption, reply_markup: { inline_keyboard: [[card.button]] },
      },
      allow_user_chats: true, allow_group_chats: true, allow_bot_chats: false, allow_channel_chats: false,
    });
    return { id: r.id };
  },
  'GET /api/gallery': async ({ user, q }) => game.gallery(await requireChat(q.chat, user), user.id, { period: q.period }),
  // a portrait: only of someone from this chat
  'GET /api/avatar': async ({ user, q }) => {
    const c = await requireChat(q.chat, user);
    const id = Number(q.user);
    if (!Number.isSafeInteger(id) || !game.isMember(c, id)) fail('Такого человека нет в этом чате');
    const own = game.portraitPhoto(id);
    return { src: own || await avatar(id), own: !!own };
  },
  // put one's own photo into one's frame (only when one hangs on the wall); image: null brings the Telegram photo back
  'POST /api/house': async ({ user, body }) => { const c = await requireChat(body.chat, user); game.setHouseName(c, user.id, body.name); return stateFor(c, user); },
  'POST /api/portrait': async ({ user, body }) => game.setPortraitPhoto(await requireChat(body.chat, user), user.id, body.image ?? null),
  // «Поделиться в группе»: the bot posts a short loop — the heart of the home and the cat nuzzling them
  'POST /api/gallery/post': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    const kind = String(body.kind || 'heart');
    const { pet, portrait: heart } = game.galleryPostCheck(c, Date.now(), { kind, period: body.period === 'week' ? 'week' : 'all' });
    const photo = game.portraitPhoto(heart.user_id) || await avatar(heart.user_id);
    const gif = await loveGIF(petView(pet), photo, { crown: kind === 'heart' });
    if (!gif) fail('Картинка не нарисовалась, попробуй позже');
    // the one who pressed the button is named first, as a link to them: they are showing it off
    const caption = loveCaption(user, pet, heart, kind);
    if (!config.botToken) { game.galleryPosted(c); return { ok: true, dev: `data:image/gif;base64,${gif.toString('base64')}`, caption }; }
    const form = new FormData();
    form.append('chat_id', String(c));
    form.append('animation', new Blob([gif], { type: 'image/gif' }), 'heart.gif');
    form.append('caption', caption);
    form.append('parse_mode', 'HTML');
    if (getBotUsername()) form.append('reply_markup', JSON.stringify({ inline_keyboard: [[{ text: '🖼 Открыть галерею', url: appLink(c) }]] }));
    const sent = await tg('sendAnimation', form);
    game.rememberPost(c, sent?.message_id); // leaves the group in 3 hours like the cat's posts (the owner, 31.12)
    game.galleryPosted(c);
    return { ok: true };
  },
  'POST /api/gallery/share': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    if (!config.publicUrl || !getBotUsername()) fail('Бот не запущен');
    const photo = game.gallery(c, user.id).photos.find((p) => p.stage === Number(body.stage));
    if (!photo) fail('Такой картины ещё нет');
    const pet = game.getPet(c);
    const view = { ...petView(pet), stage: photo.stage, equipped: photo.equipped, branch: photo.stage >= 2 ? pet.branch : null };
    const png = await renderPNG(sceneSVG(view, { kind: 'growth' }));
    if (!png) fail('Картина не нарисовалась, попробуй позже');
    const url = keepPic(png);
    const r = await tg('savePreparedInlineMessage', {
      user_id: user.id,
      result: {
        type: 'photo', id: `gal${pet.id}s${photo.stage}`, photo_url: url, thumbnail_url: url, photo_width: 1280, photo_height: 720,
        caption: `🖼 ${photo.title}, ${ruDate(photo.at)}\nИз галереи «Кошки чата» 🐾`,
        reply_markup: { inline_keyboard: [[{ text: '🐈 Завести свою кошку', url: appLink(null) }]] },
      },
      allow_user_chats: true, allow_group_chats: true, allow_bot_chats: false, allow_channel_chats: true,
    });
    return { id: r.id };
  },
  // the same loop sent by the player to a chat of their choice (Telegram 8.0 shareMessage): a pair has no group to post to
  'POST /api/gallery/share-portrait': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    const kind = String(body.kind || 'heart');
    const { pet, portrait: heart } = game.galleryPostCheck(c, Date.now(), { kind, period: body.period === 'week' ? 'week' : 'all', toGroup: false });
    const photo = game.portraitPhoto(heart.user_id) || await avatar(heart.user_id);
    const gif = await loveGIF(petView(pet), photo, { crown: kind === 'heart' });
    if (!gif) fail('Картинка не нарисовалась, попробуй позже');
    const caption = loveCaption(user, pet, heart, kind);
    if (!config.botToken) { game.galleryPosted(c); return { dev: `data:image/gif;base64,${gif.toString('base64')}`, caption }; }
    if (!config.publicUrl || !getBotUsername()) fail('Бот не запущен');
    const url = keepPic(gif, 'gif');
    const r = await tg('savePreparedInlineMessage', {
      user_id: user.id,
      result: {
        type: 'gif', id: `love${pet.id}${kind}${Date.now().toString(36)}`, gif_url: url, thumbnail_url: url, gif_width: 360, gif_height: 360,
        caption, parse_mode: 'HTML',
        // the people it reaches are not in this home: the button starts a cat of their own
        reply_markup: { inline_keyboard: [[{ text: '🐈 Завести свою кошку', url: appLink(null) }]] },
      },
      allow_user_chats: true, allow_group_chats: true, allow_bot_chats: false, allow_channel_chats: true,
    });
    game.galleryPosted(c);
    return { id: r.id };
  },
  'POST /api/pair/join': async ({ user, body }) => game.joinPair(String(body.code || ''), user),
  'GET /api/state': async ({ user, q }) => stateFor(await requireChat(q.chat, user), user),
  // how often the cat writes into the group: only its admin, asked from Telegram again rather than from the cache
  'POST /api/chat/freq': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    const admin = await checkGroupAdmin(c, user.id);
    game.rememberGroupAdmin(c, user.id, admin);
    const r = game.setChatFreq(c, String(body.mode || ''), { admin });
    return { ...r, state: stateFor(c, user) };
  },
  'POST /api/create': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    game.createPet(c, user.id, body);
    game.warmEgg(c, user.id); // whoever opened the box is the first to caress the kitten
    return stateFor(c, user);
  },
  'POST /api/restyle': async ({ user, body }) => { const c = await requireChat(body.chat, user); game.restyle(c, user.id, body); return stateFor(c, user); },
  // the cat's card (the name plate over the room): its life in numbers and whether this person may rename it
  'GET /api/pet/card': async ({ user, q }) => game.petCard(await requireChat(q.chat, user), user.id),
  // a new name for the adopted cat: whether one is the group's admin is asked from Telegram again, as for the 🔔 chip
  'POST /api/pet/rename': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    const admin = config.botToken ? await checkGroupAdmin(c, user.id) : game.groupAdmin(c, user.id);
    game.rememberGroupAdmin(c, user.id, admin);
    const r = game.renamePet(c, user.id, body.name, { admin });
    return { ...r, state: stateFor(c, user) };
  },
  'POST /api/warm': async ({ user, body }) => { const c = await requireChat(body.chat, user); const r = game.warmEgg(c, user.id); return { ...r, state: stateFor(c, user) }; },
  'POST /api/act': async ({ user, body }) => { const c = await requireChat(body.chat, user); const r = game.act(c, user.id, body.kind, body); return { ...r, state: stateFor(c, user) }; },
  'POST /api/tap': async ({ user, body }) => game.tap(await requireChat(body?.chat, user), user.id, { n: body.n, golden: body.golden }),
  'POST /api/tap/upgrade': async ({ user, body }) => game.clickUpgrade(await requireChat(body?.chat, user), user.id, body.id, body.level),
  'POST /api/buy': async ({ user, body }) => { const c = await requireChat(body.chat, user); const r = game.buy(c, user.id, body.item); return { ...r, state: stateFor(c, user) }; },
  'POST /api/want': async ({ user, body }) => { const c = await requireChat(body.chat, user); const r = game.respondWant(c, user.id, Number(body.id), { viaApp: true }); return { ...r, state: stateFor(c, user) }; },
  'GET /api/move/targets': async ({ user, q }) => { const c = await requireChat(q.chat, user); return { targets: game.moveTargets(c, user.id) }; },
  'POST /api/move': async ({ user, body }) => {
    const from = await requireChat(body.chat, user);
    const to = await requireChat(body.to, user);
    return game.movePet(from, to, user.id);
  },
  'POST /api/stars/invoice': async ({ user, body }) => {
    const c = await requireChat(body.chat, user);
    const p = game.createPurchase(c, user.id, String(body.item || ''));
    if (!config.botToken) { // DEV: no real payments — grant immediately
      game.completePurchase(p.id, 'dev', user.id, p.amount);
      return { devPaid: true, state: stateFor(c, user) };
    }
    const link = await tg('createInvoiceLink', { title: p.title, description: p.description, payload: p.id, currency: 'XTR', prices: [{ label: p.title, amount: p.amount }] });
    return { link };
  },
  // the box from the author: the first one opens it for the cat, anyone later sees it once (src/gifts.js)
  'POST /api/gift/open': async ({ user, body }) => { const c = await requireChat(body.chat, user); const r = game.openGift(c, user.id); return { ...r, state: stateFor(c, user) }; },
  'POST /api/toy': async ({ user, body }) => { const c = await requireChat(body.chat, user); game.setToy(c, user.id, body.toy ?? null); return stateFor(c, user); },
  'POST /api/equip': async ({ user, body }) => { const c = await requireChat(body.chat, user); game.equip(c, user.id, body.item, !!body.on); return stateFor(c, user); },
  'POST /api/game/start': async ({ user, body }) => game.startGame(await requireChat(body.chat, user), user.id, body.game),
  'POST /api/game/finish': async ({ user, body }) => game.finishGame(user.id, String(body.sid || ''), body.score),
  'GET /api/tournament': async ({ user, q }) => game.tournament(await requireChat(q.chat, user), user.id),
  'GET /api/fair': async ({ user, q }) => game.fair(await requireChat(q.chat, user), user.id),
  'POST /api/fair/register': async ({ user, body }) => { const c = await requireChat(body.chat, user); game.fairRegister(c); return game.fair(c, user.id); },
  // league: «👥 Группы · 💞 Пары» on the tab (from January 2027 a vote pair is of one league), the home's own by default
  'GET /api/fair/pair': async ({ user, q }) => game.fairPair(await requireChat(q.chat, user), user.id, { league: q.league }),
  'POST /api/fair/vote': async ({ user, body }) => { const c = await requireChat(body.chat, user); return game.fairVote(c, user.id, Number(body.winner)); },
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const started = Date.now();
  let route = null;
  if (url.pathname.startsWith('/api/')) {
    // the path only: the query carries names in DEV mode, headers carry initData
    res.on('finish', () => {
      if (url.pathname === '/api/tap' && res.statusCode === 200) return; // every second and a half from everyone
      const known = route || url.pathname === '/api/client-error';
      log.info('request', { route: known ? `${req.method} ${url.pathname}` : 'unknown', status: res.statusCode, ms: Date.now() - started });
    });
  }
  try {
    if (url.pathname === '/healthz') {
      db.prepare('SELECT 1').get();
      return send(res, 200, { ok: true, uptime: Math.round(process.uptime()) });
    }
    const pic = /^\/pic\/([\w-]{24})\.(png|gif)$/.exec(url.pathname);
    if (pic) {
      const hit = pics.get(pic[1]);
      if (!hit || hit.type !== pic[2]) { res.writeHead(404); return res.end('Not found'); }
      res.writeHead(200, { 'content-type': PIC_TYPES[hit.type], 'cache-control': 'public, max-age=3600' });
      return res.end(hit.data);
    }
    if (url.pathname === '/api/client-error' && req.method === 'POST') {
      const raw = await readSmall(req, CLIENT_ERROR_LIMIT);
      res.writeHead(clientError(raw, req.headers['cf-connecting-ip'] || req.socket.remoteAddress));
      return res.end();
    }
    // the author's statistics (public/stats.html): Telegram's initData or the browser link from /stats; 403 for anyone else
    if (url.pathname === '/api/stats' && req.method === 'GET') {
      route = 'stats';
      const r = await statsRoute(db, { headers: req.headers, query: Object.fromEntries(url.searchParams) });
      return send(res, r.status, r.body);
    }
    if (url.pathname.startsWith('/api/')) {
      route = routes[`${req.method} ${url.pathname}`] || (config.dev ? devRoutes[`${req.method} ${url.pathname}`] : null);
      if (!route) return send(res, 404, { error: 'Не найдено' });
      const a = auth(req);
      if (!a) {
        const h = req.headers.authorization || '';
        // a day-old login (the app stayed open): the game says to open it again and stops asking (public/app.js staleLogin)
        return send(res, 401, h.startsWith('tma ') && staleInitData(h.slice(4)) ? { error: STALE_LOGIN, stale: true } : { error: 'Открой игру из Telegram' });
      }
      if (rateLimited(a.user.id)) return send(res, 429, { error: 'Слишком быстро 🙂' });
      const body = req.method === 'POST' ? await readBody(req, url.pathname === '/api/wish' ? WISH_BODY : 64e3) : {};
      const result = await route({ ...a, body, q: Object.fromEntries(url.searchParams) });
      if (url.pathname === '/api/me') telemetry.open(a.user.id, decodeChat(a.startParam));
      return send(res, 200, result);
    }
    // static files: 304 while the browser's copy is current (src/static.js)
    serveStatic(req, res, PUBLIC, url.pathname);
  } catch (e) {
    if (e instanceof GameError) return send(res, 400, { error: e.message });
    log.error('http_500', { route: route ? `${req.method} ${url.pathname}` : 'static', err: e });
    telemetry.error(`server:http:${route ? url.pathname.replace(/\W+/g, '.') : 'static'}`);
    send(res, 500, { error: 'Ошибка сервера' });
  }
});

server.listen(config.port, () => {
  console.log(`Сервер: http://localhost:${config.port}${config.dev ? '  (DEV: открой в браузере с ?dev=1)' : ''}`);
  if (!config.botToken) {
    // without a bot, still run periodic jobs (results, reminders → console)
    setInterval(() => { try { game.tick(); } catch (e) { console.error('tick', e); } }, 60e3);
  }
});
startBot(game).catch((e) => { console.error('Бот не запустился:', e.message); });
