// One-off letters from the author to everyone who has written to the bot, in private chats only.
// Each letter carries the share buttons and is pinned instead of the old share card. Sent once per person.
import { tg as telegram, getBotUsername } from './telegram.js';
import { shareCard } from './bot.js';
import { log } from './log.js';

const HOUR = 3600e3;

export const LETTERS = [
  {
    id: 'thanks-2026-12',
    at: Date.UTC(2026, 11, 28, 4, 0), // 09:00 in Tashkent (UTC+5)
    until: Date.UTC(2026, 11, 28, 16, 0), // not later than 21:00 there: nobody gets it at night
    html: '<b>🐾 Спасибо, что играете в «Кошку чата»!</b>\n\n'
      + 'Вы кормите, гладите и балуете своих кошек — мы это видим и ценим.\n\n'
      + '✨ Скоро большое обновление.\n\n'
      + '🎁 Первые 100 наших пользователей не останутся без эксклюзивного подарка 💛',
  },
];

/** Sends the letters that are due to the people who have not got them yet. Returns how many went out. */
export async function sendLetters(game, { tg = telegram, now = Date.now(), letters = LETTERS, botName = getBotUsername(), pause = 60 } = {}) {
  const { db } = game;
  let sent = 0;
  for (const letter of letters) {
    if (now < letter.at || now > (letter.until ?? letter.at + 12 * HOUR)) continue;
    const card = shareCard(botName);
    const people = db.prepare('SELECT user_id FROM subscribers WHERE active = 1 ORDER BY created_at').all();
    for (const { user_id: id } of people) {
      const key = `letter:${letter.id}:${id}`;
      if (game.kvGet(key)) continue;
      game.kvSet(key, '1'); // marked before sending: a restart in between must not send twice
      try {
        const m = await tg('sendMessage', { chat_id: id, text: letter.html, parse_mode: 'HTML', reply_markup: card.reply_markup });
        sent++;
        await tg('pinChatMessage', { chat_id: id, message_id: m.message_id, disable_notification: true }).catch(() => {});
        game.kvSet(`share_pin:${id}`, String(m.message_id)); // /start will not send the old card on top
      } catch (err) {
        if (err.code === 403) db.prepare('UPDATE subscribers SET active = 0 WHERE user_id = ?').run(id);
        else log.warn('letter_failed', { err });
      }
      if (pause) await new Promise((r) => setTimeout(r, pause));
    }
  }
  return sent;
}
