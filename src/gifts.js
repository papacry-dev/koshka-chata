// The owner's gifts to the homes (31.12: «некоторые наборы мы просто подарим … в чат нужно будет послать сообщение
// "Для вашей кошечки/кота пришёл подарок", когда нажимаешь переносит в игру и подарок дарится»).
// The author sends a campaign from «Кошкин дом» (/admin), once: every home with a living cat whose bot is there gets one
// message with a button into the game; a home whose cat is on «🔕 молчать» gets no message (the owner, 31.12: «нет, только
// в игре»), its box waits in the game all the same. In the game a box waits for whoever comes first; opening it gives the things to
// the cat like bought ones (not put on). Whoever comes later sees once what was inside and who opened it, gets nothing twice.
import { tx } from './db.js';
import { HOUR, dayKey } from './config.js';
import { fail } from './util.js';
import { v3Item } from './wardrobe-v3.js';

/** items: what a cat (f) and a tom (m) get, atelier ids (public/wardrobe-v2/atelier.js). The ids live in the base. */
export const GIFTS = {
  ny2027: {
    title: 'Новогодний подарок',
    items: { f: ['winter_maiden', 'winter_fir'], m: ['winter_frost'] },
    text: '🎁 Для {вашего кота|вашей кошечки} пришёл подарок!', // the owner's words
    button: '🎁 Открыть подарок',
    // the owner, 1.01: «до конца января мы раздаём эти подарки… для новых пар до конца января это в подарок перепадает, а
    // потом уже нету»: a home that gets its living cat after «Разослать» finds the box in the game through this day
    newHomesUntil: '2027-01-31',
  },
};
export const GIFT_NOW = 'ny2027'; // the campaign the author's page offers
// The message leaves after the usual 3 hours like every post (the owner, 31.12: «автоудаление через 3 часа»); the box itself
// waits in the game for whoever comes first, so nobody misses it. Until 31.12 it waited 46 hours: releaseSentGifts.
const LATE_DAYS = 7; // someone who comes later sees who opened the box this long after the opening

const itemsFor = (campaign, gender) => GIFTS[campaign].items[gender === 'm' ? 'm' : 'f'];
const parse = (s) => { try { return JSON.parse(s || '[]'); } catch { return []; } };

export function installGifts(Game, { postHours }) {
  Object.assign(Game.prototype, {
    /** Homes that would get the campaign now: a living cat (not a box, not gone) in a home whose bot is there. */
    giftHomes(campaign = GIFT_NOW) {
      return this.db.prepare(`SELECT p.id, p.chat_id, p.gender, c.freq = 'pause' AS quiet FROM pets p JOIN chats c ON c.chat_id = p.chat_id
        WHERE p.status = 'alive' AND c.bot_active = 1
          AND NOT EXISTS (SELECT 1 FROM gifts g WHERE g.campaign = ? AND (g.chat_id = p.chat_id OR g.pet_id = p.id))
        ORDER BY p.id`).all(campaign);
    },

    /** For the author's page: what is inside, how many homes would get it (cats / toms), and after sending: sent, opened. */
    giftCampaign(campaign = GIFT_NOW) {
      const c = GIFTS[campaign];
      const sentAt = Number(this.kvGet(`gift_sent:${campaign}`)) || null;
      const homes = sentAt ? [] : this.giftHomes(campaign);
      const { sent, opened, silent } = this.db.prepare('SELECT COUNT(*) sent, COUNT(opened_at) opened, COALESCE(SUM(quiet), 0) silent FROM gifts WHERE campaign = ?').get(campaign);
      const names = (ids) => ids.map((id) => v3Item(id).name);
      return {
        id: campaign, title: c.title, text: c.text,
        items: { f: names(c.items.f), m: names(c.items.m) },
        homes: { f: homes.filter((h) => h.gender !== 'm').length, m: homes.filter((h) => h.gender === 'm').length, quiet: homes.filter((h) => h.quiet).length },
        sentAt, sent, opened, silent,
      };
    },

    /** «Разослать»: once per campaign. A second press (or a second tab) sends nothing and returns the numbers. */
    sendGift(campaign = GIFT_NOW, now = Date.now()) {
      const c = GIFTS[campaign];
      if (!c) fail('Нет такого подарка');
      const homes = tx(this.db, () => {
        if (this.kvGet(`gift_sent:${campaign}`)) return [];
        this.kvSet(`gift_sent:${campaign}`, String(now)); // marked before any message: a restart in between must not send twice
        const list = this.giftHomes(campaign);
        const add = this.db.prepare('INSERT OR IGNORE INTO gifts (campaign, chat_id, pet_id, items, sent_at, quiet) VALUES (?, ?, ?, ?, ?, ?)');
        for (const h of list) add.run(campaign, h.chat_id, h.id, JSON.stringify(itemsFor(campaign, h.gender)), now, h.quiet ? 1 : 0);
        return list;
      });
      // a rare event every home must know: past the day's ration (kind 'always'), through the bot's queue with its pauses
      for (const h of homes) {
        if (h.quiet) continue; // «🔕 молчать»: no message, the box waits in the game
        try {
          this.notify(h.chat_id, c.text, {
            kind: 'always', link: c.button, moment: { kind: 'gift' },
            onSent: (messageId, where) => this.giftMessage(campaign, h.chat_id, where ?? h.chat_id, messageId),
          });
        } catch (err) { console.error('gift notify', h.chat_id, err.message); }
      }
      return { ...this.giftCampaign(campaign), justSent: homes.length };
    },

    /** Where a gift's message lies (a pair: a copy in each private chat), so it can leave once the box is opened. */
    giftMessage(campaign, chatId, where, messageId) {
      const row = this.db.prepare('SELECT * FROM gifts WHERE campaign = ? AND chat_id = ?').get(campaign, chatId);
      if (!row) return;
      const messages = [...parse(row.messages), [where, messageId]];
      this.db.prepare('UPDATE gifts SET messages = ? WHERE campaign = ? AND chat_id = ?').run(JSON.stringify(messages), campaign, chatId);
      if (row.opened_at) this.releaseGiftPosts({ ...row, messages: JSON.stringify([[where, messageId]]) });
    },

    /** A gift's message leaves like any post of the cat, 3 hours after it was sent, or now if that is past. */
    releaseGiftPosts(row, now = Date.now()) {
      const at = Math.max(now, row.sent_at + postHours * HOUR);
      const shorten = this.db.prepare('UPDATE posts SET remove_at = MIN(remove_at, ?) WHERE chat_id = ? AND message_id = ?');
      for (const [where, id] of parse(row.messages)) shorten.run(at, where, id);
    },

    /** On start: messages of gifts sent while they waited 46 hours for the opening leave by the 3-hour rule as well. */
    releaseSentGifts(now = Date.now()) {
      for (const row of this.db.prepare(`SELECT sent_at, messages FROM gifts WHERE messages != '[]'`).all()) this.releaseGiftPosts(row, now);
    },

    /** A home that got its living cat after the campaign went out (a new pair or group, or a box that hatched since) gets the
     *  same box, waiting in the game with no message in the chat (the designer's idea 35, variant А), through the campaign's
     *  `newHomesUntil` in game time. Before «Разослать» nothing: the mailing itself finds the home. True if it gave one. */
    giftLate(pet, now = Date.now(), campaign = GIFT_NOW) {
      const c = GIFTS[campaign];
      if (!c?.newHomesUntil || !pet || pet.status !== 'alive' || dayKey(now) > c.newHomesUntil) return false;
      if (!this.kvGet(`gift_sent:${campaign}`)) return false;
      const waits = this.db.prepare(`SELECT 1 FROM chats c WHERE c.chat_id = ? AND c.bot_active = 1
        AND NOT EXISTS (SELECT 1 FROM gifts g WHERE g.campaign = ? AND (g.chat_id = c.chat_id OR g.pet_id = ?))`).get(pet.chat_id, campaign, pet.id);
      if (!waits) return false;
      this.db.prepare('INSERT OR IGNORE INTO gifts (campaign, chat_id, pet_id, items, sent_at, quiet) VALUES (?, ?, ?, ?, ?, 1)')
        .run(campaign, pet.chat_id, pet.id, JSON.stringify(itemsFor(campaign, pet.gender)), now);
      return true;
    },

    /** The newest gift of this cat that this person has not seen yet, for the game's overlay; null if none. */
    giftView(pet, userId, now = Date.now()) {
      if (!pet || pet.status !== 'alive') return null;
      this.giftLate(pet, now);
      const row = this.db.prepare(`SELECT g.*, EXISTS (SELECT 1 FROM gift_seen s WHERE s.campaign = g.campaign AND s.pet_id = g.pet_id AND s.user_id = ?) AS seen
        FROM gifts g WHERE g.pet_id = ? ORDER BY g.sent_at DESC LIMIT 1`).get(userId, pet.id);
      if (!row || row.seen || !GIFTS[row.campaign]) return null;
      if (row.opened_at && now - row.opened_at > LATE_DAYS * 24 * HOUR) return null;
      return {
        campaign: row.campaign, title: GIFTS[row.campaign].title, items: itemsFor(row.campaign, pet.gender),
        opened: !!row.opened_at, by: row.opened_at ? row.opened_name : null,
      };
    },

    /** POST /api/gift/open: the first person opens the box and the cat gets the things (not put on: «👗 Надеть» does that);
     *  anyone later only marks the reveal as seen. Idempotent: a second tap, a second phone, a retry grant nothing. */
    openGift(chatId, userId, now = Date.now()) {
      return tx(this.db, () => {
        const pet = this.getPet(chatId, now);
        if (!pet || pet.status !== 'alive') fail('Нет кошки');
        const row = this.db.prepare('SELECT * FROM gifts WHERE pet_id = ? ORDER BY sent_at DESC LIMIT 1').get(pet.id);
        if (!row || !GIFTS[row.campaign]) fail('Подарка нет');
        const items = itemsFor(row.campaign, pet.gender).filter((id) => v3Item(id));
        const first = !row.opened_at;
        if (first) {
          for (const id of items) if (!pet.items.includes(id)) pet.items.push(id);
          this.savePet(pet);
          const who = this.memberName(chatId, userId);
          this.db.prepare('UPDATE gifts SET opened_at = ?, opened_by = ?, opened_name = ? WHERE campaign = ? AND chat_id = ?')
            .run(now, userId, who, row.campaign, row.chat_id);
          this.logAction(pet, userId, 'gift', row.campaign);
          this.releaseGiftPosts(row, now);
        }
        this.db.prepare('INSERT OR IGNORE INTO gift_seen (campaign, pet_id, user_id, at) VALUES (?, ?, ?, ?)').run(row.campaign, pet.id, userId, now);
        return { first, items, by: first ? null : row.opened_name };
      });
    },
  });
}
