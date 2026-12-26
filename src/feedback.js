// What people tell us on purpose: /feedback and (off by default) a weekly question in private chats.
// The author is kept only as a salted HMAC, enough for «/feedback delete».
import { config, DAY, localHour } from './config.js';
import { tg as telegram, getBotUsername } from './telegram.js';
import { pseudonym } from './telemetry.js';
import { log } from './log.js';
import { g } from '../public/shared.js';

const MAX_LEN = 1000;
const PER_DAY = 5;
const WEEK = 7 * DAY;

const save = (db, { user, chat, text = null, rating = null, source, now = Date.now() }) =>
  db.prepare('INSERT INTO feedback (uid, cid, text, rating, source, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(pseudonym(db, 'u', user), chat ? pseudonym(db, 'c', chat) : null, text, rating, source, now);

/** Handles /feedback and the rating buttons. Returns false for any other update. */
export async function handleFeedbackUpdate(game, u, { tg = telegram, botName = getBotUsername() } = {}) {
  const q = u.callback_query;
  if (q) {
    const m = /^fb:(1|2|3|never)$/.exec(q.data || '');
    if (!m) return false;
    await answerRating(game.db, q, m[1], tg);
    return true;
  }
  const msg = u.message;
  const cmd = /^\/feedback(?:@(\w+))?(?=\s|$)/i.exec(msg?.text || '');
  if (!cmd || !msg.from || msg.from.is_bot) return false;
  if (cmd[1] && botName && cmd[1].toLowerCase() !== botName.toLowerCase()) return false;

  const { db } = game;
  const gender = game.getChat(msg.chat.id) ? db.prepare(`SELECT gender FROM pets WHERE chat_id = ? AND status != 'gone' ORDER BY id DESC LIMIT 1`).get(msg.chat.id)?.gender : undefined;
  const text = msg.text.slice(cmd[0].length).trim().slice(0, MAX_LEN);
  const uid = pseudonym(db, 'u', msg.from.id);
  let reply;
  if (/^(delete|удалить)$/i.test(text)) {
    const n = db.prepare('DELETE FROM feedback WHERE uid = ?').run(uid).changes;
    reply = n ? `🐾 Стёрла лапкой все твои отзывы (${n}).` : '🐾 А стирать нечего: твоих отзывов у меня нет.';
    if (gender === 'm') reply = reply.replace('Стёрла', 'Стёр');
  } else if (!text) {
    reply = '🐾 Напиши после команды, что думаешь: /feedback хочу новую игрушку';
  } else if (db.prepare(`SELECT COUNT(*) n FROM feedback WHERE uid = ? AND source = 'cmd' AND created_at > ?`).get(uid, Date.now() - DAY).n >= PER_DAY) {
    reply = '😽 На сегодня я всё запомнила. Приходи завтра!';
    if (gender === 'm') reply = reply.replace('запомнила', 'запомнил');
  } else {
    save(db, { user: msg.from.id, chat: msg.chat.id, text, source: 'cmd' });
    reply = g(gender, '😻 Мрр, запомнил{|а}! Передам тому, кто меня растит.\nСтереть свои отзывы: /feedback delete');
  }
  await tg('sendMessage', { chat_id: msg.chat.id, text: reply, reply_parameters: { message_id: msg.message_id, allow_sending_without_reply: true } });
  return true;
}

async function answerRating(db, q, answer, tg) {
  const chat = q.message?.chat;
  const sub = chat?.type === 'private' && db.prepare('SELECT fb_asked_at FROM subscribers WHERE user_id = ?').get(q.from.id);
  let text = 'Уже не актуально';
  if (sub && answer === 'never') {
    db.prepare('UPDATE subscribers SET fb_never = 1 WHERE user_id = ?').run(q.from.id);
    text = 'Хорошо, больше не спрошу 🐾';
  } else if (sub?.fb_asked_at) {
    // one rating per question: a second tap replaces the first
    db.prepare(`DELETE FROM feedback WHERE uid = ? AND source = 'weekly' AND created_at >= ?`).run(pseudonym(db, 'u', q.from.id), sub.fb_asked_at);
    save(db, { user: q.from.id, rating: Number(answer), source: 'weekly', now: Math.max(Date.now(), sub.fb_asked_at) });
    text = 'Спасибо! Мрр 😻 Словами: /feedback';
  }
  await tg('answerCallbackQuery', { callback_query_id: q.id }).catch(() => {});
  if (q.message) await tg('editMessageText', { chat_id: chat.id, message_id: q.message.message_id, text }).catch(() => {});
}

/** Ask a few subscribers who are due. Private chats only, daytime only, at most once a week each. */
export async function askFeedback(game, { tg = telegram, now = Date.now(), enabled = config.feedbackAsk, batch = 20 } = {}) {
  const hour = localHour(now);
  if (!enabled || hour < 11 || hour >= 20) return 0;
  const { db } = game;
  const due = db.prepare('SELECT user_id FROM subscribers WHERE active = 1 AND fb_never = 0 AND created_at <= ? AND fb_asked_at <= ? LIMIT ?')
    .all(now - WEEK, now - WEEK, batch);
  let sent = 0;
  for (const { user_id: id } of due) {
    // marked before sending: a restart in between must not ask twice
    db.prepare('UPDATE subscribers SET fb_asked_at = ? WHERE user_id = ?').run(now, id);
    try {
      await tg('sendMessage', {
        chat_id: id,
        text: '🐾 Как вам кошка? Спрашиваю раз в неделю и только здесь, в личке.',
        reply_markup: { inline_keyboard: [
          [{ text: '1 · так себе', callback_data: 'fb:1' }, { text: '2 · нормально', callback_data: 'fb:2' }, { text: '3 · люблю', callback_data: 'fb:3' }],
          [{ text: 'Больше не спрашивать', callback_data: 'fb:never' }],
        ] },
      });
      sent++;
    } catch (err) {
      if (err.code === 403) db.prepare('UPDATE subscribers SET active = 0 WHERE user_id = ?').run(id);
      else log.warn('feedback_ask_failed', { err });
    }
    await new Promise((r) => setTimeout(r, 60));
  }
  return sent;
}
