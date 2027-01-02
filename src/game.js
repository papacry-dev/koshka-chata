import crypto from 'node:crypto';
import { tx } from './db.js';
import {
  config, HOUR, DAY, dayKey, localHour, WANTS_PER_DAY, FREQ_MODES, POTTY_DIRT, monthKey, weekKey, prevWeekKey, prevMonthKey, weekEndsAt, monthEndsAt,
} from './config.js';
import {
  ITEMS, TRAITS, LIMITS, REWARDED_GAMES_PER_DAY, CARE_KINDS, CARE_PURRS, BRANCHES, GAMES, PLAY_GAMES, gamePoints, GAME_POINTS_MAX, FAIR_WEIGHTS, WEEK_PRIZES, WEEK_PRIZE_REST, leagueMedals,
  sanitizeLook, randomLook, randomName, randomGender, isStockName, rollBreed, breedInfo, g, gameCoins, nextCoinStep, TRAIT_PERKS, rewardLevel,
  fairSplit, fairCategoryName, PAIR_LEAGUE_MEDALS_MIN, plural,
} from '../public/shared.js';

import { GameError, fail, clamp, pick, isPairId, PAIR_BASE, LEAGUES, leagueOf, leagueSql, cleanName } from './util.js';
import { installLife, eventButton } from './life.js';
import * as voice from './voice.js';
import { installTravel } from './travel.js';
import { installAge } from './age.js';
import { installPairs } from './pairs.js';
import { installClicker } from './clicker.js';
import { installGallery } from './gallery.js';
import { installCatCard } from './cat-card.js';
import { petView } from './scene.js';
import { v3Item, v3OnSale, coveredSlots, fitsGender } from './wardrobe-v3.js';
import { installGifts } from './gifts.js';
import { log } from './log.js';

/** Old shop items, then the V3 wardrobe (its ids never clash with ITEMS). */
const itemOf = (id) => (Object.hasOwn(ITEMS, id) ? ITEMS[id] : v3Item(id));
/** A feed row about a wardrobe thing the client's ITEMS does not know gets its name, as the bot's message has it: «👓 Кругозор»
 *  (the model, no colour; the designer's idea 34). Old shop things keep the client's emoji. */
const FEED_THINGS = new Set(['buy', 'stars', 'play']);
const WORLD_TOP = 10; // «🌍 Лучшие во всех чатах»: how many people a game shows
const WORLD_TTL = 5 * 60e3; // the board of all chats is rebuilt after a game ends, else at most this often
// weekRanking's SQL for gamePoints: a game with a scale counts its best over the scale, at most GAME_POINTS_MAX
const TOUR_POINTS = `CASE g.game ${Object.entries(GAMES).filter(([, d]) => d.scale > 1)
  .map(([k, d]) => `WHEN '${k}' THEN MIN(${GAME_POINTS_MAX}, g.best / ${d.scale})`).join(' ')} ELSE g.best END`;
const feedRow = (f) => {
  if (!FEED_THINGS.has(f.kind) || Object.hasOwn(ITEMS, f.detail)) return f;
  const item = v3Item(f.detail);
  return item ? { ...f, label: `${item.emoji} ${item.name.split(' · ')[0]}` } : f;
};

export { GameError };
const BOX_CARD_HOURS = 2; // the opened box stays in the group with «🧶 Поиграть» (the owner, 27.12)
export const POST_HOURS = 3; // every post of the cat leaves the chat 3 hours later (the owner, 30.12)
const DELETABLE_HOURS = 47; // Telegram lets a bot delete its own messages for 48 hours
// the one line the chat gets when its admin changes how often the cat writes (setChatFreq)
const FREQ_LINES = {
  normal: (name) => `🔔 ${name} снова пишет в чат`,
  daily: (name) => `🌙 ${name} будет писать раз в день`,
  pause: (name) => `🔕 ${name} будет молчать в чате — зовите {его|её} в игре`,
};
const FREQ_LINE_EDIT = 30 * 60e3; // a change within this time edits the line instead of adding another
const JSON_FIELDS = ['look', 'counters', 'items', 'equipped', 'medals', 'prev_stats', 'inv', 'toys', 'boosts', 'traits'];
const MUTABLE = ['status', 'name', 'look', 'hatched_at', 'gone_at', 'updated_at', 'hunger', 'mood', 'clean', 'energy',
  'health', 'sleep_until', 'xp', 'stage', 'branch', 'strength', 'agility', 'coins', 'counters', 'items', 'equipped',
  'medals', 'stat_month', 'mood_sum', 'clean_sum', 'stat_hours', 'prev_stats', 'alerted_sick',
  'inv', 'toys', 'boosts', 'traits', 'offended_until', 'next_want_at', 'last_mischief', 'mischiefs', 'last_gift', 'last_nap_post', 'last_moved_at', 'gender', 'breed'];

// The room shows a surprise (a thing put on, a gift found) to whoever looks first within these hours.
const SURPRISE_FRESH = 3 * HOUR;

// Needs decay per hour (awake / asleep). clean = чистота лотка.
const DECAY = {
  awake: { hunger: 4, mood: 1.8, energy: 4, potty: 1 / 5.5 }, // mood: 3 «мяу» a day + a little play in the app keep her happy
  asleep: { hunger: 1.5, mood: 0, energy: -25, potty: 0.04 },
};


export class Game {
  /**
   * @param {object} io notify(chatId, text, {button, buttons, replyTo, onSent}) · edit(chatId, messageId, text, {buttons, button}) · react(chatId, messageId, emoji) · remove(chatId, messageId)
   */
  constructor(db, { notify = () => {}, edit = () => {}, react = () => {}, remove = () => {}, rnd = Math.random } = {}) {
    this.db = db;
    // texts may contain gender forms «поел{|а}» — resolve them for the chat's cat
    const genderOf = (chatId) => this.db.prepare(`SELECT gender FROM pets WHERE chat_id = ? ORDER BY (status != 'gone') DESC, id DESC LIMIT 1`).get(chatId)?.gender;
    const pairMembers = (chatId) => this.db.prepare('SELECT user_id FROM members WHERE chat_id = ?').all(chatId).map((r) => r.user_id);
    // what the message's picture shows: the cat as it is right now + the moment (see scene.js)
    const picture = (chatId, { pet, moment, ...opts }) => ({
      ...opts, pet: petView(pet ?? this.loadPet(chatId)), moment: { ...(moment || { kind: 'home' }), hour: localHour() },
    });
    // Unprompted posts are rationed: ≤ POSTS_PER_DAY a day per chat (wants ≤ WANTS_PER_DAY, the rest ≤ EXTRA_PER_DAY),
    // less when the group's admin made the cat quieter (FREQ_MODES).
    // kind: 'always' — rare events people caused or must know (adoption, move, illness); 'want' — «мяу»;
    // default 'extra' — everything else. A reply to someone's message (replyTo) without a kind is free.
    // plain: one line of text without the cat's picture.
    // Every post leaves the chat POST_HOURS later (removeOldPosts): the base remembers where it lies, a pair's copies
    // in each private chat, so a restart of the server forgets nothing.
    // No exceptions: the owner's gift leaves after 3 hours too (31.12), its box waits in the game.
    const posted = (chatId, onSent) => (messageId, sentChat, ...rest) => {
      this.rememberPost(sentChat ?? chatId, messageId);
      onSent?.(messageId, sentChat, ...rest);
    };
    this.notify = (chatId, text, opts = {}) => {
      const kind = opts.kind ?? (opts.replyTo ? 'always' : 'extra');
      if (kind !== 'always' && !this.takePost(chatId, kind)) return false;
      const t = voice.fit(g(opts.gender ?? genderOf(chatId), text));
      const out = { ...picture(chatId, opts), onSent: posted(chatId, opts.onSent) };
      // a pair has no group chat: every message goes to both people privately
      if (isPairId(chatId)) for (const u of pairMembers(chatId)) notify(u, t, { ...out, replyTo: undefined, linkChat: chatId });
      else notify(chatId, t, out);
      return true;
    };
    this.edit = (chatId, messageId, text, opts = {}) => edit(chatId, messageId, voice.fit(g(opts.gender ?? genderOf(chatId), text)), picture(chatId, opts));
    /** Edit every copy of a «мяу» message (a pair has two). A sticker copy keeps its picture and gets `forSticker` buttons. */
    this.editWant = (w, text, opts = {}, forSticker = {}) => {
      let msgs = [];
      try { msgs = JSON.parse(w.messages || '[]'); } catch { /* old rows */ }
      if (!msgs.length && w.message_id) msgs = [{ c: w.chat_id, m: w.message_id }];
      const t = voice.fit(g(opts.gender ?? genderOf(w.chat_id), text));
      const out = picture(w.chat_id, opts);
      // p: that copy was sent as a photo, s: as a sticker
      for (const { c, m, p, s } of msgs) {
        if (s) edit(c, m, t, { ...out, button: undefined, buttons: undefined, ...forSticker, sticker: true, linkChat: w.chat_id });
        else edit(c, m, t, { ...out, photo: !!p, linkChat: w.chat_id });
      }
    };
    this.react = react;
    // quiet: someone else's message (a /cat, a card sent via the bot): only an admin bot may delete it, a refusal is no news
    this.remove = (chatId, messageId, opts = {}) => {
      this.db.prepare('DELETE FROM posts WHERE chat_id = ? AND message_id = ?').run(chatId, messageId); // gone: not again at 3 h
      remove(chatId, messageId, opts);
    };
    this.rnd = rnd;
    this.pendingPairs = new Map(); // userId -> {month, a, b, exp}
    this.admins = new Map(); // `${chat}:${user}` -> an admin of the group in Telegram; server.js fills it on each membership check
    this.releaseGiftPosts && this.releaseSentGifts(); // gift messages sent to wait 46 hours leave by the 3-hour rule too (31.12)
  }

  // ------------------------------------------------------------------ chats & members
  /** Pressed Start in the bot's private chat → gets news there. Returns true for a first-time subscriber. */
  subscribe(user, source = '') {
    if (!user?.id || user.is_bot) return false;
    const name = [user.first_name, user.last_name].filter(Boolean).join(' ').slice(0, 60);
    const had = this.db.prepare('SELECT active FROM subscribers WHERE user_id = ?').get(user.id);
    if (had) { this.db.prepare('UPDATE subscribers SET active = 1, name = ? WHERE user_id = ?').run(name, user.id); return !had.active; }
    this.db.prepare('INSERT INTO subscribers (user_id, name, source, created_at) VALUES (?, ?, ?, ?)').run(user.id, name, String(source).slice(0, 32), Date.now());
    return true;
  }

  upsertChat(chatId, title) {
    this.db.prepare(`INSERT INTO chats (chat_id, title, created_at) VALUES (?, ?, ?)
      ON CONFLICT(chat_id) DO UPDATE SET title = excluded.title, bot_active = 1`).run(chatId, title || 'Чат', Date.now());
  }
  getChat(chatId) { return this.db.prepare('SELECT * FROM chats WHERE chat_id = ?').get(chatId); }
  /** Group upgraded to supergroup: Telegram gives it a new id. */
  migrateChat(oldId, newId) {
    this.noteMove(oldId, newId);
    tx(this.db, () => {
      if (this.getChat(newId)) this.db.prepare('DELETE FROM chats WHERE chat_id = ?').run(newId);
      for (const t of ['chats', 'members', 'pets', 'actions', 'game_sessions', 'game_scores', 'week_results', 'fair_entries', 'fair_results', 'wants', 'purchases', 'clicker_users', 'gifts']) {
        this.db.prepare(`UPDATE OR IGNORE ${t} SET chat_id = ? WHERE chat_id = ?`).run(newId, oldId);
      }
      // posts: the ids are the old group's, in the new chat they would be other people's messages. Forget them
      this.db.prepare('DELETE FROM posts WHERE chat_id = ?').run(oldId);
    });
  }

  /** Old buttons in a group that became a supergroup still name its old id (the pinned post, a «мяу»): where the home is now.
   *  Kept while the server runs; after a restart Telegram tells again (verifyMembership). */
  noteMove(oldId, newId) { (this.moves ||= new Map()).set(oldId, newId); }
  movedTo(chatId) { return this.moves?.get(chatId); }

  setBotActive(chatId, active) { this.db.prepare('UPDATE chats SET bot_active = ? WHERE chat_id = ?').run(active ? 1 : 0, chatId); }

  /** Someone is in the home: they opened it (membership checked), wrote in the group or pressed its button. A home they
   *  removed from «Твои котики» (hideHome) comes back. */
  touchMember(chatId, user) {
    const name = [user.first_name, user.last_name].filter(Boolean).join(' ').slice(0, 40) || 'Без имени';
    this.db.prepare(`INSERT INTO members (chat_id, user_id, name, username, last_seen) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(chat_id, user_id) DO UPDATE SET name = excluded.name, username = excluded.username, last_seen = excluded.last_seen, hidden_at = 0`)
      .run(chatId, user.id, name, user.username || null, Date.now());
  }
  /** «🗑 Удалить» in «Твои котики»: a group home one cannot get into leaves this person's list. Only when the bot is gone
   *  from the group, or Telegram does not let them in right now (`enters`, asked by server.js). The cat, the chat and the
   *  others stay; getting in again brings it back (touchMember). Never a pair: one is in it by invitation. */
  hideHome(chatId, userId, { enters = false } = {}, now = Date.now()) {
    if (this.isPair(chatId)) fail('Дом на двоих так не удалить');
    if (this.getChat(chatId)?.bot_active && enters) fail('Этот дом открывается, удалять не нужно 🐾');
    this.db.prepare('UPDATE members SET hidden_at = ? WHERE chat_id = ? AND user_id = ?').run(now, chatId, userId);
  }
  isMember(chatId, userId) {
    return !!this.db.prepare('SELECT 1 FROM members WHERE chat_id = ? AND user_id = ?').get(chatId, userId);
  }
  /** «Твои котики»: the person's homes, the last visited first, with what waits there (homeRow in public/shared.js words it).
   *  botGone: the bot was removed from the group, the home does not open (its row offers «🗑 Удалить», hideHome). */
  userChats(userId, now = Date.now()) {
    return this.db.prepare(`SELECT c.chat_id, c.title, c.kind, c.house, c.bot_active, p.id AS pet_id, p.name AS pet_name, p.look, p.status, p.stage, p.gender, p.breed
      FROM members m JOIN chats c ON c.chat_id = m.chat_id
      LEFT JOIN pets p ON p.chat_id = c.chat_id AND p.status != 'gone'
      WHERE m.user_id = ? AND m.hidden_at = 0 ORDER BY m.last_seen DESC`).all(userId)
      .map(({ pet_id: petId, bot_active: bot, ...r }) => ({
        ...r, look: r.look ? JSON.parse(r.look) : null, botGone: r.kind !== 'pair' && !bot,
        canNameHouse: this.canNameHouse(r.chat_id, userId), ...this.homeNews(r, petId, userId, now),
      }));
  }
  /** What waits in a home: an open «мяу» and whether this person answered it, the kitten's caresses, the people of a pair
   *  (1: the half has not come), the cat carried away last while the home has none since (not one who left for the neighbour). */
  homeNews(r, petId, userId, now = Date.now()) {
    const w = r.status === 'alive' ? this.openWant(r.chat_id) : null;
    const warmers = r.status === 'egg' ? this.eggWarmers({ id: petId }) : null;
    const moved = r.status ? null : this.db.prepare(`SELECT p.name, p.gender, m.created_at AS at FROM pet_moves m JOIN pets p ON p.id = m.pet_id
      WHERE m.from_chat = ? ORDER BY m.id DESC LIMIT 1`).get(r.chat_id);
    const gone = moved ? this.db.prepare(`SELECT MAX(gone_at) AS at FROM pets WHERE chat_id = ? AND status = 'gone'`).get(r.chat_id).at : null;
    return {
      want: w && w.expires_at > now ? { kind: w.kind, need: w.need, have: w.responders.length, mine: w.responders.some((x) => x.id === userId) } : null,
      egg: warmers && { need: config.hatchWarmers, have: warmers.length, mine: warmers.some((x) => x.user_id === userId) },
      people: r.kind === 'pair' ? this.pairMembers(r.chat_id).length : null,
      moved: moved && !(gone > moved.at) ? { name: moved.name, gender: moved.gender, at: moved.at } : null,
    };
  }
  memberName(chatId, userId) {
    return this.db.prepare('SELECT name FROM members WHERE chat_id = ? AND user_id = ?').get(chatId, userId)?.name || 'Кто-то';
  }
  addAffinity(chatId, userId, amount) {
    this.db.prepare('UPDATE members SET affinity = affinity + ? WHERE chat_id = ? AND user_id = ?').run(amount, chatId, userId);
  }
  favorites(chatId, limit = 3) {
    return this.db.prepare('SELECT user_id, name, affinity FROM members WHERE chat_id = ? AND affinity >= 1 ORDER BY affinity DESC LIMIT ?').all(chatId, limit)
      .map((r) => ({ ...r, affinity: Math.round(r.affinity) }));
  }
  /** Members seen recently — candidates for gifts / mischief stories. */
  activeMembers(chatId, days = 7) {
    return this.db.prepare('SELECT user_id, name, affinity FROM members WHERE chat_id = ? AND last_seen > ?').all(chatId, Date.now() - days * DAY);
  }

  // ------------------------------------------------------------------ pets: load/save/decay
  loadPet(chatId) {
    const row = this.db.prepare(`SELECT * FROM pets WHERE chat_id = ? AND status != 'gone' ORDER BY id DESC LIMIT 1`).get(chatId);
    if (!row) return null;
    const pet = { ...row };
    for (const f of JSON_FIELDS) pet[f] = JSON.parse(pet[f]);
    return pet;
  }

  /** Load the chat's current pet with time-based decay applied (and persisted). */
  getPet(chatId, now = Date.now()) {
    const pet = this.loadPet(chatId);
    if (!pet) return null;
    if (pet.status === 'alive' && now - pet.updated_at > 1000) {
      this.applyDecay(pet, now);
      this.savePet(pet);
    }
    return pet;
  }

  savePet(pet) {
    const vals = MUTABLE.map((f) => (JSON_FIELDS.includes(f) ? JSON.stringify(pet[f]) : pet[f]));
    this.db.prepare(`UPDATE pets SET ${MUTABLE.map((f) => `${f} = ?`).join(', ')} WHERE id = ?`).run(...vals, pet.id);
  }

  say(pet, text) { return g(pet?.gender, text); }

  /** Today in the chat: rationed posts (n, of them extra), «мяу» only the game shows (quiet), and the admin's mode. */
  postTally(chatId, now = Date.now()) {
    const c = this.db.prepare('SELECT post_day, post_n, post_extra, post_quiet, freq FROM chats WHERE chat_id = ?').get(chatId);
    const fresh = !c || c.post_day !== dayKey(now);
    const mode = Object.hasOwn(FREQ_MODES, c?.freq ?? '') ? c.freq : 'normal';
    return fresh ? { n: 0, extra: 0, quiet: 0, mode } : { n: c.post_n, extra: c.post_extra, quiet: c.post_quiet, mode };
  }

  /** How many rationed posts the chat has left today: { total, want, extra }. The ration is the mode's (FREQ_MODES). */
  postsLeft(chatId, now = Date.now()) {
    const { n, extra, mode } = this.postTally(chatId, now);
    const lim = FREQ_MODES[mode];
    const total = lim.total - n;
    return { total, want: Math.min(total, lim.want - (n - extra)), extra: Math.min(total, lim.extra - extra) };
  }

  canPost(chatId, kind = 'extra', now = Date.now()) { return this.postsLeft(chatId, now)[kind] > 0; }

  takePost(chatId, kind = 'extra', now = Date.now()) {
    if (!this.canPost(chatId, kind, now)) return false;
    this.tally(chatId, kind, now);
    return true;
  }

  /** Counts a post ('want' | 'extra') or a «мяу» kept only in the game ('quiet') in today's tally. */
  tally(chatId, kind, now = Date.now()) {
    const day = dayKey(now);
    this.db.prepare(`UPDATE chats SET post_n = CASE WHEN post_day = ? THEN post_n ELSE 0 END + ?,
      post_extra = CASE WHEN post_day = ? THEN post_extra ELSE 0 END + ?,
      post_quiet = CASE WHEN post_day = ? THEN post_quiet ELSE 0 END + ?, post_day = ? WHERE chat_id = ?`)
      .run(day, kind === 'quiet' ? 0 : 1, day, kind === 'extra' ? 1 : 0, day, kind === 'quiet' ? 1 : 0, day, chatId);
  }

  /** «Мяу» the cat may still start today: WANTS_PER_DAY whatever the chat hears (those it doesn't live only in the game). */
  wantsLeft(chatId, now = Date.now()) {
    const { n, extra, quiet } = this.postTally(chatId, now);
    return WANTS_PER_DAY - (n - extra) - quiet;
  }

  // ------------------------------------------------------------------ how often the cat writes into the group
  chatFreq(chatId) { return this.postTally(chatId).mode; }

  /** server.js remembers who is an admin of the group in Telegram at each membership check (getChatMember). */
  rememberGroupAdmin(chatId, userId, admin) { this.admins.set(`${chatId}:${userId}`, !!admin); }
  groupAdmin(chatId, userId) { return this.admins.get(`${chatId}:${userId}`) === true; }

  /** For the chip on the cat's screen: the mode, today's rationed posts and the mode's ration; only an admin may change it. */
  freqView(chatId, userId, now = Date.now()) {
    if (this.isPair(chatId)) return null; // two people, no group: nothing to make quieter
    const { n, mode } = this.postTally(chatId, now);
    return { mode, sent: n, limit: FREQ_MODES[mode].total, admin: this.groupAdmin(chatId, userId) };
  }

  /**
   * The group's admin picks how often the cat writes into the chat (FREQ_MODES). The chat gets one line about it outside
   * the ration; another change within FREQ_LINE_EDIT edits that line instead of adding one. `admin` is checked by the caller
   * (server.js asks Telegram). Returns { changed, said }: said is the line as the chat reads it.
   */
  setChatFreq(chatId, mode, { admin = false, now = Date.now() } = {}) {
    if (this.isPair(chatId)) fail('Котёнок на двоих пишет только вам двоим');
    if (!admin) fail('Менять может только админ группы');
    if (!Object.hasOwn(FREQ_MODES, mode)) fail('Нет такого режима');
    if (!this.getChat(chatId)) fail('Чат не найден');
    if (this.chatFreq(chatId) === mode) return { changed: false, said: null };
    this.db.prepare('UPDATE chats SET freq = ? WHERE chat_id = ?').run(mode, chatId);
    const pet = this.loadPet(chatId);
    const text = FREQ_LINES[mode](pet?.name || 'Кошка');
    const key = `freq_line:${chatId}`;
    let last = null;
    try { last = JSON.parse(this.kvGet(key)); } catch { /* none yet */ }
    if (last?.id && now - last.at < FREQ_LINE_EDIT) this.edit(chatId, last.id, text, { button: 'Открыть игру', plain: true });
    else {
      this.notify(chatId, text, {
        kind: 'always', plain: true, button: 'Открыть игру',
        onSent: (id) => this.kvSet(key, JSON.stringify({ id, at: now })),
      });
    }
    return { changed: true, said: this.say(pet, text) };
  }
  has(pet, itemId) { return pet.items.includes(itemId); }
  /** Something new on her or a gift she found: wide eyes in the room for whoever looks next (see surpriseNews in room.js). */
  surprise(pet, now = Date.now()) { pet.counters.surpriseAt = now; }
  trait(pet, t) { return pet.traits.includes(t); }
  /** A tidy cat pays for a clean litter box. */
  neatBonus(pet) {
    if (!this.trait(pet, 'neat')) return false;
    pet.coins += TRAIT_PERKS.neatCoins;
    this.addXp(pet, TRAIT_PERKS.neatXp);
    return true;
  }
  boostActive(pet, id, t = Date.now()) { return (pet.boosts[id] || 0) > t; }

  /** How fast the litter box gets dirty (best tray × active filler). */
  dirtMult(pet, t = Date.now()) {
    let m = 1;
    for (const id of pet.items) if (ITEMS[id]?.kind === 'tray') m = Math.min(m, ITEMS[id].dirt);
    if (this.boostActive(pet, 'silica', t)) m *= ITEMS.silica.dirt;
    return m;
  }

  applyDecay(pet, now) {
    let t = Math.max(pet.updated_at, now - 30 * DAY);
    while (t < now && pet.status === 'alive') {
      const step = Math.min(HOUR, now - t);
      const h = step / HOUR;
      let asleep = t < pet.sleep_until;
      const r = asleep ? DECAY.asleep : DECAY.awake;
      const feast = this.boostActive(pet, 'feast', t) ? 0.25 : 1;
      const tired = pet.energy < 15 ? 1.5 : 1;
      let moodRate = r.mood * tired * feast;
      if (this.has(pet, 'window')) moodRate *= 0.8;
      if (this.has(pet, 'tree')) moodRate *= 0.85;
      if (this.trait(pet, 'neat') && pet.clean < 40 && !asleep) moodRate += 1.5;
      if (t < pet.offended_until) moodRate += 1;
      const hungerRate = r.hunger * feast * (this.trait(pet, 'glutton') ? 1.3 : 1);
      let energyRate = r.energy;
      if (!asleep && this.trait(pet, 'playful')) energyRate *= 1.25;
      if (asleep && this.has(pet, 'bed')) energyRate *= 1.3;

      pet.hunger = clamp(pet.hunger - hungerRate * h);
      pet.mood = clamp(pet.mood - moodRate * h);
      // ~3 visits a day (100 → 75 → 50 → 25): cleaning once a day is enough
      pet.counters.potty = (pet.counters.potty || 0) + r.potty * h;
      while (pet.counters.potty >= 1) {
        pet.counters.potty -= 1;
        pet.clean = clamp(pet.clean - POTTY_DIRT * this.dirtMult(pet, t));
      }
      pet.energy = clamp(pet.energy - energyRate * h);

      // exhausted cat falls asleep wherever she is
      if (!asleep && pet.energy < 8) { pet.sleep_until = t + step + 2 * HOUR; asleep = true; }

      const low = [pet.hunger, pet.mood, pet.clean].filter((v) => v < 15).length;
      if (low) pet.health = clamp(pet.health - 1.2 * low * h); // full neglect → gone in ~2–3 days
      else if (Math.min(pet.hunger, pet.mood, pet.clean) > 40) pet.health = clamp(pet.health + (this.has(pet, 'fountain') ? 4 : 2) * h);
      if (pet.mood < 25) pet.counters.neglect = (pet.counters.neglect || 0) + h;

      // monthly averages for the show
      const m = monthKey(t);
      if (pet.stat_month !== m) {
        if (pet.stat_month && pet.stat_hours > 0) {
          pet.prev_stats = { month: pet.stat_month, mood: pet.mood_sum / pet.stat_hours, clean: pet.clean_sum / pet.stat_hours };
        }
        pet.stat_month = m; pet.mood_sum = 0; pet.clean_sum = 0; pet.stat_hours = 0;
      }
      pet.counters.wk_sum = (pet.counters.wk_sum || 0) + ((pet.mood + pet.health + pet.hunger) / 3) * h;
      pet.counters.wk_h = (pet.counters.wk_h || 0) + h;
      pet.mood_sum += pet.mood * h;
      pet.clean_sum += pet.clean * h;
      pet.stat_hours += h;

      if (pet.health <= 0) {
        pet.status = 'gone';
        pet.gone_at = t + step;
        this.db.prepare(`UPDATE wants SET status = 'failed', closed_at = ? WHERE pet_id = ? AND status = 'open'`).run(now, pet.id);
        this.notify(pet.chat_id, `💔 ${pet.name} слишком долго жил{|а} без заботы и {ушёл|ушла} к соседке, которая {его|её} кормит...\n\n{Он|Она} останется в ${this.isPair(pet.chat_id) ? 'вашей памяти' : 'памяти чата'}. Возьмите нового котёнка — и в этот раз заботьтесь вместе!`, { button: 'Взять котёнка', kind: 'always', pet, moment: { kind: 'gone' } });
      }
      t += step;
    }
    pet.updated_at = now;
    if (pet.status === 'alive') {
      if (pet.health < 35 && !pet.alerted_sick) {
        pet.alerted_sick = 1;
        this.notify(pet.chat_id, `${voice.variant(voice.SICK_HEAD, { name: pet.name }, this.rnd)}\n«${voice.own('sick', pet, this.rnd)}»\n\nКаждый может раз в день дать лекарство. Нужно несколько разных людей, чтобы вылечить.`, { button: 'Вылечить', kind: 'always', pet, moment: { kind: 'sick' }, stickerButton: eventButton(this.say(pet, `🤒 ${pet.name} заболел{|а}`), 'вылечить') });
      } else if (pet.health > 60) pet.alerted_sick = 0;
    }
  }

  // ------------------------------------------------------------------ creation & the box
  /** The bot's box cards (and the /start or /cat that asked for them) go away once the box is opened. */
  rememberBoxMessages(chatId, ids) {
    const kept = JSON.parse(this.kvGet(`box_msgs:${chatId}`) || '[]');
    kept.push(...ids.filter(Boolean));
    this.kvSet(`box_msgs:${chatId}`, JSON.stringify(kept.slice(-30)));
  }

  clearBoxMessages(chatId) {
    const kept = JSON.parse(this.kvGet(`box_msgs:${chatId}`) || '[]');
    if (!kept.length) return;
    this.db.prepare('DELETE FROM kv WHERE k = ?').run(`box_msgs:${chatId}`);
    for (const id of kept) this.remove(chatId, id, { quiet: true }); // someone else's /start goes only if the bot is an admin
  }

  /** The welcome card with the box. Once the box is opened it stays two more hours with «🧶 Поиграть», so the next person
   *  in the chat notices the kitten (the owner, 27.12), and then goes away (expireBoxCards). */
  rememberBoxCard(chatId, id, photo) {
    if (id) this.kvSet(`box_card:${chatId}`, JSON.stringify({ id, photo: !!photo }));
  }
  playBoxCard(chatId, now = Date.now()) {
    let card = null;
    try { card = JSON.parse(this.kvGet(`box_card:${chatId}`)); } catch {}
    const pet = this.loadPet(chatId);
    if (!card?.id || card.until || !pet) return;
    this.kvSet(`box_card:${chatId}`, JSON.stringify({ ...card, until: now + BOX_CARD_HOURS * HOUR }));
    // «котёнок … он»: the word is masculine for a kitten of either sex, as in «Позвать»; the name stays as it is (no case endings)
    this.edit(chatId, card.id, `📦 Коробку открыли, а там котёнок «${pet.name}»!\nПриласкайте его всем чатом, чтобы он остался 🐾`,
      { photo: card.photo, link: `🧶 Поиграть с котёнком «${pet.name}»` });
  }
  expireBoxCards(now = Date.now()) {
    for (const { k, v } of this.db.prepare(`SELECT k, v FROM kv WHERE k LIKE 'box_card:%'`).all()) {
      let card = null;
      try { card = JSON.parse(v); } catch {}
      if (card?.until && card.until > now) continue;
      if (!card?.until && card?.id) continue; // the box is not opened yet: the invitation stays
      this.db.prepare('DELETE FROM kv WHERE k = ?').run(k);
      if (card?.id) this.remove(Number(k.slice('box_card:'.length)), card.id);
    }
  }

  /** A message in a chat that leaves it `hours` later (removeOldPosts). Everything the bot writes into a chat comes here:
   *  the cat's posts (notify), the answers to /cat, /top, /help, /feedback, the gallery's post. foreign: a player's own message
   *  sent via the bot (a card «Похвастаться», «Позвать»): Telegram lets the bot delete it only as an admin of the group. */
  rememberPost(chatId, messageId, { hours = POST_HOURS, foreign = false, now = Date.now() } = {}) {
    if (!chatId || !messageId) return;
    this.db.prepare('INSERT OR IGNORE INTO posts (chat_id, message_id, remove_at, foreign_msg) VALUES (?, ?, ?, ?)')
      .run(chatId, messageId, now + hours * HOUR, foreign ? 1 : 0);
  }

  /** The posts leave the chat POST_HOURS after they were sent (the owner, 30.12 and 31.12: «автоудаление через 3 часа»).
   *  Not here: the pinned card in the bot's private chat, and the box card until the box is opened (expireBoxCards).
   *  A post the bot can no longer delete (sent more than 48 hours ago: the server was off) is only forgotten.
   *  The log line `posts_removed` says how many went; a refusal of Telegram is logged by the bot's queue (src/bot.js). */
  removeOldPosts(now = Date.now()) {
    const due = this.db.prepare('SELECT chat_id, message_id, remove_at, foreign_msg FROM posts WHERE remove_at <= ?').all(now);
    let n = 0, forgotten = 0;
    for (const p of due) {
      if (now - p.remove_at < (DELETABLE_HOURS - POST_HOURS) * HOUR) { this.remove(p.chat_id, p.message_id, { quiet: !!p.foreign_msg }); n++; }
      else { this.db.prepare('DELETE FROM posts WHERE chat_id = ? AND message_id = ?').run(p.chat_id, p.message_id); forgotten++; }
    }
    if (due.length) log.info('posts_removed', { n, forgotten });
  }

  createPet(chatId, userId, { name, look, random, gender } = {}) {
    this.clearBoxMessages(chatId);
    const made = tx(this.db, () => {
      if (this.loadPet(chatId)) fail(this.isPair(chatId) ? 'У вас уже есть питомец' : 'У этого чата уже есть питомец');
      // from the box comes a random kitten (maybe a rare breed); a hand-made one has no breed
      const rolled = random || !look ? rollBreed(this.rnd) : { breed: '', look: sanitizeLook(look) };
      const finalLook = rolled.look;
      const finalGender = gender === 'm' || gender === 'f' ? gender : randomGender(this.rnd);
      let finalName = cleanName(name);
      if (!finalName) finalName = randomName(this.rnd, finalGender);
      const keys = Object.keys(TRAITS);
      const t1 = pick(keys, this.rnd);
      let t2 = pick(keys, this.rnd);
      while (t2 === t1) t2 = pick(keys, this.rnd);
      const now = Date.now();
      this.db.prepare(`INSERT INTO pets (chat_id, name, look, created_by, created_at, updated_at, stat_month, traits, gender, breed)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(chatId, finalName, JSON.stringify(finalLook), userId, now, now, monthKey(now), JSON.stringify([t1, t2]), finalGender, rolled.breed);
      this.logAction(this.loadPet(chatId), userId, 'create');
      return this.loadPet(chatId);
    });
    this.playBoxCard(chatId);
    return made;
  }

  /** «Приютить»: котёнок остаётся в чате, когда его приласкают несколько разных людей. */
  warmEgg(chatId, userId) {
    return tx(this.db, () => {
      const pet = this.loadPet(chatId);
      if (!pet || pet.status !== 'egg') fail('Котёнок уже приютился');
      const already = this.db.prepare(`SELECT 1 FROM actions WHERE pet_id = ? AND user_id = ? AND kind = 'warm'`).get(pet.id, userId);
      if (already) fail(this.isPair(chatId) ? 'Ты уже приласкал(а) котёнка — позови половинку!' : 'Ты уже приласкал(а) котёнка — позови друзей из чата!');
      this.logAction(pet, userId, 'warm');
      this.addAffinity(chatId, userId, 5);
      const warmers = this.eggWarmers(pet);
      if (warmers.length >= config.hatchWarmers) {
        const now = Date.now();
        Object.assign(pet, { status: 'alive', stage: 1, hatched_at: now, updated_at: now, next_want_at: now + 40 * 60e3 });
        this.clearBoxMessages(chatId);
        Object.assign(pet.counters, { size: 10, grown: 0, seenDay: 0, wk_sum: 0, wk_h: 0 });
        this.savePet(pet);
        const tr = pet.traits.map((k) => `${TRAITS[k].emoji} ${TRAITS[k].name}`).join(', ');
        const bi = breedInfo(pet.breed);
        const breedLine = ['rare', 'veryrare', 'legendary'].includes(bi.tier) ? `\n🏅 Порода: ${bi.title} — ${bi.name.toLowerCase()}${bi.tier === 'legendary' ? ', встречается 1 раз из 100!' : '!'}` : bi.tier === 'mix' ? `\n🧬 ${bi.title}` : '';
        const whose = this.isPair(chatId) ? '{он — ваш кот|она — ваша кошка}' : '{он — кот|она — кошка} этого чата';
        this.notify(chatId, `🏠 ${pet.name} теперь дома!\n«${voice.own('hatched', pet, this.rnd)}»\n\nТеперь ${whose} 🐈${breedLine}\nХарактер: ${tr}\n\nЖдите «мяу» и откликайтесь кнопкой. Кормите, играйте, убирайте лоток: у каждого свой лимит заботы в день.`, { button: 'Познакомиться', kind: 'always', moment: { kind: 'adopted' } });
        return { hatched: true };
      }
      return { hatched: false, warmers: warmers.length, need: config.hatchWarmers };
    });
  }

  /** Before the kitten is adopted, anyone in the chat can rename it or swap its looks (after: renamePet in cat-card.js). */
  restyle(chatId, userId, { name, look, random, gender } = {}) {
    const pet = this.loadPet(chatId);
    if (!pet || pet.status !== 'egg') fail('Котёнка уже приютили — внешность больше не меняется');
    if (random) {
      const r = rollBreed(this.rnd);
      pet.look = r.look;
      pet.breed = r.breed;
      pet.gender = randomGender(this.rnd);
      if (name === undefined) pet.name = randomName(this.rnd, pet.gender);
    } else if (look) { pet.look = sanitizeLook(look); pet.breed = ''; }
    if ((gender === 'm' || gender === 'f') && gender !== pet.gender) {
      // a stock name of the other gender follows the switch: Мурка → Барсик
      if (name === undefined && isStockName(pet.name, pet.gender)) pet.name = randomName(this.rnd, gender);
      pet.gender = gender;
    }
    if (name !== undefined) {
      const n = cleanName(name);
      if (!n) fail('Имя не может быть пустым');
      pet.name = n;
    }
    this.savePet(pet);
    return { ok: true };
  }

  eggWarmers(pet) {
    return this.db.prepare(`SELECT a.user_id, m.name FROM actions a LEFT JOIN members m ON m.chat_id = a.chat_id AND m.user_id = a.user_id
      WHERE a.pet_id = ? AND a.kind = 'warm' ORDER BY a.id`).all(pet.id);
  }

  // ------------------------------------------------------------------ care actions
  logAction(pet, userId, kind, detail = null) {
    const now = Date.now();
    this.db.prepare(`INSERT INTO actions (pet_id, chat_id, user_id, kind, detail, day, month, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(pet.id, pet.chat_id, userId, kind, detail, dayKey(now), monthKey(now), now);
    if (CARE_KINDS.includes(kind)) this.creditCare(pet, userId, now);
  }

  usedToday(chatId, userId, kind) {
    return this.db.prepare(`SELECT COUNT(*) n FROM actions WHERE chat_id = ? AND user_id = ? AND day = ? AND kind = ?`)
      .get(chatId, userId, dayKey(), kind).n;
  }

  limitsLeft(chatId, userId) {
    const left = {};
    for (const [k, max] of Object.entries(LIMITS)) left[k] = Math.max(0, max - this.usedToday(chatId, userId, k));
    left.games = Math.max(0, REWARDED_GAMES_PER_DAY - this.usedToday(chatId, userId, 'game'));
    return left;
  }

  /** Effects of a food item on the pet (shared by app feeding and want responses). */
  applyFood(pet, food) {
    pet.hunger = clamp(pet.hunger + food.hunger);
    if (food.mood) pet.mood = clamp(pet.mood + food.mood);
    if (food.health) pet.health = clamp(pet.health + food.health);
    if (food.energy) pet.energy = clamp(pet.energy + food.energy);
    if (food.xp) this.addXp(pet, food.xp);
    if (food.feast) pet.boosts.feast = Date.now() + DAY;
  }

  act(chatId, userId, kind, opts = {}) {
    const res = tx(this.db, () => {
      const pet = this.getPet(chatId);
      if (!pet) fail('Питомца нет');
      if (pet.status !== 'alive') fail('Котёнка ещё не приютили');
      const now = Date.now();
      const asleep = now < pet.sleep_until;
      if (asleep && (kind === 'feed' || kind === 'play')) fail(`${pet.name} спит 😴 Тсс!`);
      if (LIMITS[kind] !== undefined && this.usedToday(chatId, userId, kind) >= LIMITS[kind]) {
        fail(`Твой лимит на сегодня исчерпан — дай позаботиться ${this.isPair(chatId) ? 'половинке' : 'другим из чата'} 😉`);
      }
      let detail = null;
      let msg = '';
      let affinity = 2;
      let announce = null;
      switch (kind) {
        case 'feed': {
          const id = opts.food || 'kibble';
          const food = ITEMS[id];
          if (!food || food.kind !== 'food') fail('Неизвестная еда');
          if (id !== 'kibble' && !(pet.inv[id] > 0)) fail('Этого нет в запасах — загляните в магазин');
          const delicacy = !['common', 'uncommon'].includes(food.rarity);
          if (pet.hunger > 92 && !delicacy) fail(this.say(pet, `${pet.name} сыт{|а} и отворачивается 🙅 (а вот от деликатеса не откажется)`));
          if (id !== 'kibble') { pet.inv[id] -= 1; if (!pet.inv[id]) delete pet.inv[id]; }
          this.applyFood(pet, food);
          if (delicacy) {
            pet.counters.sweet = (pet.counters.sweet || 0) + 1;
            affinity = 4;
            announce = `${food.emoji} ${this.memberName(chatId, userId)} → ${pet.name}: ${food.name}! ${food.feast ? 'Сегодня праздник 🎉' : `Мурчит на весь ${this.isPair(chatId) ? 'дом' : 'чат'} 😻`}`;
          }
          detail = id;
          msg = `${food.emoji} Ням! Мрр`;
          if (this.trait(pet, 'glutton')) { pet.coins += TRAIT_PERKS.gluttonCoins; msg += ` +${TRAIT_PERKS.gluttonCoins} 🪙`; }
          break;
        }
        case 'play': {
          const id = opts.toy || 'paper';
          const toy = itemOf(id);
          if (!toy || toy.kind !== 'toy') fail('Неизвестная игрушка');
          if (id !== 'paper' && !pet.toys[id]) fail('Этой игрушки нет — загляните в магазин');
          if (toy.originPack === 'wardrobe-v2') pet.counters.activeToy = id; // the floor shows it at the paws, also after a restart
          if (pet.energy < 12) fail(this.say(pet, `${pet.name} устал{|а} и хочет спать`));
          pet.mood = clamp(pet.mood + toy.mood);
          pet.energy = clamp(pet.energy - 8);
          if (toy.agility) pet.agility = clamp(pet.agility + toy.agility * (1 - pet.agility / 110));
          if (toy.strength) pet.strength = clamp(pet.strength + toy.strength * (1 - pet.strength / 110));
          msg = `${toy.emoji} Тыгыдык!`;
          if (pet.toys[id] > 0) {
            pet.toys[id] -= 1;
            if (pet.toys[id] === 0) { delete pet.toys[id]; msg = `${toy.emoji} ${toy.name}: разодрана в клочья 🙀 Нужна новая!`; }
          }
          detail = id;
          break;
        }
        case 'pet': {
          if (asleep) {
            if (this.rnd() < 0.25) { pet.sleep_until = now; pet.mood = clamp(pet.mood - 5); msg = '😾 Разбудили! Ну и зачем?'; affinity = -1; }
            else { pet.mood = clamp(pet.mood + 3); msg = '💤 Мурчит во сне'; }
          } else if (now < pet.offended_until && this.rnd() < 0.5) {
            msg = '😼 Отвернул{ся|ась}. Ещё обижается — попробуй ещё раз';
            affinity = 1;
          } else if (this.trait(pet, 'aloof') && (pet.counters.aloofPets = (pet.counters.aloofPets || 0) + 1) % TRAIT_PERKS.aloofTurnEvery === 0) {
            // «Независимый» (the owner, 31.12): every third stroke he turns away, no mood for it
            msg = '😼 Отвернул{ся|ась}: {он|она} сам{|а} решает, когда {его|её} гладить';
            affinity = 1;
          } else {
            pet.mood = clamp(pet.mood + (this.trait(pet, 'cuddly') ? 8 : 5));
            pet.offended_until = 0;
            msg = pick(['😻 Мурррр', '🐾 Трётся о руку', '😽 Подставил{|а} пузико… это ловушка!', '💞 Замурчал{|а} как трактор'], this.rnd);
          }
          break;
        }
        case 'litter':
          if (pet.clean > 85) fail('Лоток и так чистый ✨');
          pet.clean = 100;
          pet.counters.wash = (pet.counters.wash || 0) + 1;
          msg = '🧹 Лоток сияет!';
          if (this.neatBonus(pet)) msg += ` +${TRAIT_PERKS.neatCoins} 🪙`;
          break;
        case 'heal':
          if (pet.health >= 70) fail(this.say(pet, `${pet.name} здоров{|а}!`));
          pet.health = clamp(pet.health + 20);
          msg = '💊 Стало лучше';
          break;
        default:
          fail('Неизвестное действие');
      }
      this.addXp(pet, 5);
      this.savePet(pet);
      this.logAction(pet, userId, kind, detail);
      this.addAffinity(chatId, userId, affinity);
      if (announce) this.notify(chatId, announce, { moment: { kind: 'answered', want: 'food' } });
      return { msg: this.say(pet, msg) };
    });
    // Doing the thing the cat is meowing about answers her «мяу». Not a toy for the play «мяу»: a mini-game answers it (finishGame).
    const wantFor = { feed: 'food', pet: 'cuddle', litter: 'litter' }[kind];
    if (wantFor) {
      const w = this.openWant(chatId);
      if (w && w.kind === wantFor) {
        try { const r = this.respondWant(chatId, userId, w.id, { viaApp: true }); res.want = r; } catch { /* already responded etc. */ }
      }
    }
    return res;
  }

  /** Опыт копится, но расти кошку заставляет только возраст (см. age.js). */
  addXp(pet, amount) {
    pet.xp += amount;
  }

  pickBranch(pet) {
    const c = pet.counters;
    const scores = { sweet: (c.sweet || 0) * 1.2, sport: (c.sport || 0) * 0.8, dandy: (c.wash || 0) * 0.8, punk: (c.neglect || 0) / 5 };
    const [best, val] = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
    return val >= 4 ? best : '';
  }

  // ------------------------------------------------------------------ shop
  /** Put a bought item into the cat's stuff. Returns a short description. */
  grant(pet, itemId) {
    const item = itemOf(itemId);
    switch (item.kind) {
      case 'food': pet.inv[itemId] = (pet.inv[itemId] || 0) + (item.pack || 1); return `${item.emoji} ${item.name} ×${item.pack || 1}`;
      case 'toy':
        if (item.uses === 0) pet.toys[itemId] = -1;
        else if (pet.toys[itemId] !== -1) pet.toys[itemId] = (pet.toys[itemId] || 0) + item.uses;
        return `${item.emoji} ${item.name}`;
      case 'boost': pet.boosts[itemId] = Math.max(Date.now(), pet.boosts[itemId] || 0) + item.days * DAY; return `${item.emoji} ${item.name}`;
      default:
        if (!pet.items.includes(itemId)) pet.items.push(itemId);
        if (item.kind === 'wear') { pet.equipped[item.slot] = itemId; this.surprise(pet); }
        return `${item.emoji} ${item.name}`;
    }
  }

  /** Can this item be bought right now (permanent things only once)? */
  checkBuyable(pet, itemId, currency) {
    const item = itemOf(itemId);
    if (item?.gift) fail('🎁 Это подарок, его не купить'); // the owner's New Year gift (src/gifts.js)
    if (!item || !item.price) fail('Это не продаётся');
    if (rewardLevel(itemId)) fail(`Это награда за ${rewardLevel(itemId)}-й уровень тапов — её не купить`);
    if (item.originPack === 'wardrobe-v2') {
      if (!v3OnSale()) fail('Скоро в продаже');
      if (!fitsGender(item, pet)) fail(item.gender === 'm' ? 'Эта вещь только для котов' : 'Эта вещь только для кошек');
      if (item.kind === 'wear' && item.slot !== 'body' && coveredSlots(pet.equipped).includes(item.slot)) fail('Костюм закрывает это место — сначала снимите костюм');
    }
    if (item.draft && !config.dev) fail('Скоро в продаже'); // a wardrobe placeholder: its art will change
    if (currency === 'coins' && !item.price.coins) fail('Это покупается за звёзды ⭐');
    if (currency === 'stars' && !item.price.stars) fail('Это покупается за монетки');
    if (item.day && this.ageDays(pet) < item.day) fail(this.say(pet, `Появится, когда {котик|кошечка} подрастёт (с ${item.day}-го дня)`));
    if (['wear', 'home', 'tray'].includes(item.kind) && pet.items.includes(itemId)) fail('Уже есть');
    if (item.kind === 'toy' && item.uses === 0 && pet.toys[itemId] === -1) fail('Уже есть');
    return item;
  }

  buy(chatId, userId, itemId) {
    return tx(this.db, () => {
      const pet = this.getPet(chatId);
      if (!pet || pet.status !== 'alive') fail('Нет кошки');
      const item = this.checkBuyable(pet, itemId, 'coins');
      if (pet.coins < item.price.coins) fail('Не хватает монет — играйте в мини-игры и откликайтесь на «мяу»!');
      pet.coins -= item.price.coins;
      const got = this.grant(pet, itemId);
      this.savePet(pet);
      this.logAction(pet, userId, 'buy', itemId);
      return { ok: true, got };
    });
  }

  equip(chatId, userId, itemId, on) {
    const pet = this.getPet(chatId);
    if (!pet || pet.status !== 'alive') fail('Нет кошки');
    const item = itemOf(itemId);
    if (!item || item.kind !== 'wear') fail('Нет такого наряда');
    if (!pet.items.includes(itemId)) fail('Сначала купите');
    if (on && item.originPack === 'wardrobe-v2') {
      if (!fitsGender(item, pet)) fail(item.gender === 'm' ? 'Эта вещь только для котов' : 'Эта вещь только для кошек');
      if (item.slot !== 'body' && coveredSlots(pet.equipped).includes(item.slot)) fail('Костюм закрывает это место — сначала снимите костюм');
    }
    if (on) {
      if (pet.equipped[item.slot] !== itemId) this.surprise(pet);
      pet.equipped[item.slot] = itemId;
    } else if (pet.equipped[item.slot] === itemId) delete pet.equipped[item.slot];
    this.savePet(pet);
    return { ok: true };
  }

  /** The toy the cat plays with (kept on the server, so it survives a restart). null = the free paper ball. */
  setToy(chatId, userId, toyId) {
    const pet = this.getPet(chatId);
    if (!pet || pet.status !== 'alive') fail('Нет кошки');
    if (toyId == null || toyId === 'paper') delete pet.counters.activeToy;
    else {
      const item = itemOf(toyId);
      if (!item || item.kind !== 'toy') fail('Неизвестная игрушка');
      if (!(pet.toys[toyId] === -1 || pet.toys[toyId] > 0)) fail('Этой игрушки нет — загляните в магазин');
      pet.counters.activeToy = toyId;
    }
    this.savePet(pet);
    return { ok: true, activeToy: pet.counters.activeToy || null };
  }

  // ------------------------------------------------------------------ Telegram Stars
  createPurchase(chatId, userId, itemId) {
    const rv = /^reveal:(\d+)$/.exec(itemId);
    if (rv) return this.createRevealPurchase(chatId, userId, Number(rv[1]));
    const pet = this.loadPet(chatId);
    if (!pet || pet.status === 'gone') fail('Нет кошки');
    const item = this.checkBuyable(pet, itemId, 'stars');
    const id = `p${crypto.randomBytes(9).toString('hex')}`;
    this.db.prepare('INSERT INTO purchases (id, chat_id, user_id, item, stars, created_at, pet_id) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .run(id, chatId, userId, itemId, item.price.stars, Date.now(), pet.id);
    return {
      id, amount: item.price.stars,
      title: `${item.name}`.slice(0, 32),
      description: `${item.emoji} ${item.name} для ${pet.name} (${this.getChat(chatId)?.title || 'чат'}). ${g(pet.gender, item.desc || '')}`.slice(0, 255),
    };
  }

  /** pre_checkout_query: is this invoice still valid? Returns error text or null. */
  checkPurchase(payload, userId, amount) {
    const p = this.db.prepare('SELECT * FROM purchases WHERE id = ?').get(payload);
    if (!p || p.status !== 'pending' || p.user_id !== userId || p.stars !== amount) return 'Покупка устарела, попробуйте ещё раз';
    if (p.item.startsWith('reveal:')) return null;
    const pet = this.loadPet(p.chat_id);
    if (!pet) return this.isPair(p.chat_id) ? 'У вас сейчас нет кошки' : 'У чата сейчас нет кошки';
    try { this.checkBuyable(pet, p.item, 'stars'); } catch (e) { return e.message; }
    return null;
  }

  /** successful_payment: grant the item (idempotent). */
  completePurchase(payload, chargeId, userId, amount) {
    return tx(this.db, () => {
      const p = this.db.prepare('SELECT * FROM purchases WHERE id = ?').get(payload);
      if (!p) { console.error('payment for unknown purchase', payload, chargeId); return null; }
      if (p.status === 'paid' || p.status === 'review') return { already: true };
      // Money arrived but the order does not match (payer, amount) or its cat is gone / another cat lives here now:
      // keep the payment tied to this order for a refund, grant nothing to anyone.
      const review = (why) => {
        console.error('payment needs review', payload, why);
        this.db.prepare(`UPDATE purchases SET status = 'review', charge_id = ?, paid_at = ? WHERE id = ?`).run(chargeId, Date.now(), payload);
        return { review: why };
      };
      if (p.user_id !== userId || p.stars !== amount) return review('mismatch');
      if (!p.item.startsWith('reveal:')) {
        const cat = this.loadPet(p.chat_id);
        if (!cat || cat.status === 'gone' || (p.pet_id != null && cat.id !== p.pet_id)) return review('pet');
      }
      this.db.prepare(`UPDATE purchases SET status = 'paid', charge_id = ?, paid_at = ? WHERE id = ?`).run(chargeId, Date.now(), payload);
      if (p.item.startsWith('reveal:')) {
        this.db.prepare('INSERT OR IGNORE INTO pet_reveals (user_id, move_id, created_at) VALUES (?, ?, ?)').run(p.user_id, Number(p.item.slice(7)), Date.now());
        return { revealed: true };
      }
      const pet = this.loadPet(p.chat_id);
      if (!pet) { console.error('paid but no pet', payload); return { noPet: true }; }
      if (pet.status === 'alive') this.applyDecay(pet, Date.now());
      const got = this.grant(pet, p.item);
      this.savePet(pet);
      this.logAction(pet, p.user_id, 'stars', p.item);
      this.addAffinity(p.chat_id, p.user_id, 10);
      this.notify(p.chat_id, `⭐ Подарок от щедрого человека!\n${this.memberName(p.chat_id, p.user_id)} → ${pet.name}: ${got} 💛`, { button: 'Посмотреть', kind: 'always', moment: { kind: 'purchase' } });
      return { got, gender: pet.gender };
    });
  }

  // ------------------------------------------------------------------ mini-games & tournament
  startGame(chatId, userId, game) {
    if (!GAMES[game]) fail('Нет такой игры');
    if (GAMES[game].retired) fail('Этой игры больше нет. Откройте «Игры» заново');
    const pet = this.getPet(chatId);
    if (!pet || pet.status === 'gone') fail('Сначала приютите котёнка');
    // while the kitten waits in the box, the first games are already playable
    if (!this.gameUnlocked(pet, game)) fail(this.say(pet, `${pet.name} ещё мал{|а} для этой игры — откроется на ${GAMES[game].day}-й день`));
    const sid = crypto.randomBytes(12).toString('hex');
    this.db.prepare('INSERT INTO game_sessions (sid, chat_id, user_id, game, started_at) VALUES (?, ?, ?, ?, ?)')
      .run(sid, chatId, userId, game, Date.now());
    this.db.prepare('DELETE FROM game_sessions WHERE started_at < ?').run(Date.now() - DAY);
    return { sid, records: this.gameRecords(chatId, userId, [game])[game] }; // the countdown: who holds the record here
  }

  finishGame(userId, sid, rawScore) {
    let home, played;
    const res = tx(this.db, () => {
      const s = this.db.prepare('SELECT * FROM game_sessions WHERE sid = ?').get(sid);
      if (!s || s.user_id !== userId || s.finished) fail('Игровая сессия не найдена');
      this.db.prepare('UPDATE game_sessions SET finished = 1 WHERE sid = ?').run(sid);
      const elapsed = (Date.now() - s.started_at) / 1000;
      let score = Math.max(0, Math.floor(Number(rawScore) || 0));
      // light anti-cheat: plausible score for the time played
      const def = GAMES[s.game];
      if (def.minSec && elapsed < def.minSec) score = 0;
      if (def.perSec) score = Math.min(score, Math.floor(elapsed * def.perSec));
      score = Math.min(score, def.max);
      // a game, not a quit at once (for the play «мяу»): by the same measures, as long as minSec, or points perSec let through
      played = def.minSec ? elapsed >= def.minSec : score > 0;

      const chatId = s.chat_id;
      home = chatId;
      const week = weekKey();
      const league = leagueOf(chatId); // a pair's place is among pairs: «Паре +80 · 2-е из 6 пар»
      const before = this.weekRanking(week, league); // for the result sheet: «Чату +80 · 4-е из 9 ▲ было 5-е»
      const wasIdx = before.findIndex((r) => r.chat_id === chatId);
      const prev = this.db.prepare('SELECT best FROM game_scores WHERE week = ? AND chat_id = ? AND user_id = ? AND game = ?')
        .get(week, chatId, userId, s.game);
      const groupBest = this.db.prepare('SELECT MAX(best) AS best FROM game_scores WHERE chat_id = ? AND game = ?').get(chatId, s.game).best || 0;
      this.db.prepare(`INSERT INTO game_scores (week, chat_id, user_id, game, best, plays) VALUES (?, ?, ?, ?, ?, 1)
        ON CONFLICT(week, chat_id, user_id, game) DO UPDATE SET best = MAX(best, excluded.best), plays = plays + 1`)
        .run(week, chatId, userId, s.game, score);
      const newRecord = !prev || score > prev.best;

      const pet = this.getPet(chatId);
      let rewards = null;
      // the kitten in the box too (the owner, 31.12: «пока ждём — игра не работает»): coins into its piggy bank, purrs,
      // a stat; no mood or tiredness, it has no needs yet
      const inBox = pet?.status === 'egg';
      if ((pet?.status === 'alive' || inBox) && this.usedToday(chatId, userId, 'game') < REWARDED_GAMES_PER_DAY) {
        const perf = Math.min(1, score / GAMES[s.game].par);
        const stat = GAMES[s.game].stat;
        const gain = +(3 * perf * (1 - pet[stat] / 110)).toFixed(2);
        const pts = gamePoints(s.game, score); // the common scale: a game with GAMES.scale pays by its points over the scale (shared.js gamePoints)
        const coins = Math.round(gameCoins(pts, !!prev && score > prev.best) * (this.trait(pet, 'playful') ? TRAIT_PERKS.playfulGames : 1));
        const xp = Math.min(25, 3 + Math.floor(pts / 40));
        pet[stat] = clamp(pet[stat] + gain);
        if (!inBox) {
          pet.mood = clamp(pet.mood + 8);
          pet.energy = clamp(pet.energy - 6);
        }
        pet.coins += coins;
        pet.counters.sport = (pet.counters.sport || 0) + 1;
        this.addAffinity(chatId, userId, 1);
        this.addXp(pet, xp);
        this.savePet(pet);
        // as many purrs as points (the owner, 31.12: «столько же муров»), at least what a game gave before; a pair twice
        const credited = this.creditCare(pet, userId, Date.now(), Math.max(CARE_PURRS, pts));
        rewards = { coins, xp, stat, gain, mood: inBox ? 0 : 8, next: nextCoinStep(pts) && nextCoinStep(pts) * (GAMES[s.game].scale || 1), purrs: credited.purrs, level: credited.level ? credited.level.to : null };
      }
      if (pet) this.logAction(pet, userId, 'game', `${s.game}:${score}`);

      const after = this.weekRanking(week, league);
      // no «вас обогнали» posts in other chats: unsolicited competitive pings make groups kick the bot
      const myRank = after.findIndex((r) => r.chat_id === chatId) + 1;
      const best = Math.max(score, prev?.best || 0);
      return {
        score, best, newRecord, rewards, league, chatRank: myRank, chats: after.length,
        chatWas: wasIdx + 1 || null, chatGain: (after[myRank - 1]?.score || 0) - (before[wasIdx]?.score || 0),
        // «ещё 41 — и 2-е» under it, counted as the tournament card's gapUp; the leader's «отрыв 710» over the 2nd
        chatGap: myRank > 1 ? after[myRank - 2].score - after[myRank - 1].score + 1 : 0,
        chatLead: myRank === 1 && after[1] ? after[0].score - after[1].score : 0,
        gamesLeft: Math.max(0, REWARDED_GAMES_PER_DAY - this.usedToday(chatId, userId, 'game')),
        // the result sheet: the group's records with this game in them; above everyone's best of all time is a new one
        records: this.gameRecords(chatId, userId, [s.game])[s.game], groupRecord: score > groupBest,
        world: (this._world = null, this.worldRecords(userId, [s.game])[s.game]), // everyone's, with this game in it
      };
    });
    // the cat's play «мяу» waits for a game: this one answers it. After the game's own transaction, as act() does with care
    const want = this.gameAnswersWant(home, userId, { played, rewarded: !!res.rewards });
    return want ? { ...res, want } : res;
  }

  /**
   * Records of every chat and pair together (the owner, 2.01: «вне зависимости от чата… именно игрока, не кошечку»): a person's
   * best in a game over all their homes and weeks, the first ten and the viewer's own place. Only the name and the points go
   * out: no user ids or photos of people from other chats. The board is built once and kept until a game ends (finishGame).
   * { [game]: { top: [{ name, best, me? }], me: { rank, best } | null, players } }
   */
  worldRecords(userId, games = Object.keys(PLAY_GAMES)) {
    const board = this.worldBoard();
    return Object.fromEntries(games.map((k) => {
      const all = board[k] || [];
      const at = all.findIndex((p) => p.user_id === userId);
      return [k, {
        top: all.slice(0, WORLD_TOP).map((p) => (p.user_id === userId ? { name: p.name, best: p.best, me: true } : { name: p.name, best: p.best })),
        me: at >= 0 ? { rank: at + 1, best: all[at].best } : null,
        players: all.length,
      }];
    }));
  }

  worldBoard() {
    if (this._world && Date.now() - this._world.at < WORLD_TTL) return this._world.by;
    const rows = this.db.prepare(`SELECT s.game, s.user_id, s.best,
        (SELECT m.name FROM members m WHERE m.user_id = s.user_id ORDER BY m.last_seen DESC LIMIT 1) AS name FROM (
        SELECT game, user_id, best, week, ROW_NUMBER() OVER (PARTITION BY game, user_id ORDER BY best DESC, week) AS rn
        FROM game_scores WHERE best > 0) s
      WHERE s.rn = 1 ORDER BY s.game, s.best DESC, s.week, s.user_id`).all();
    const by = {};
    for (const r of rows) (by[r.game] ||= []).push({ user_id: r.user_id, name: r.name || 'Игрок', best: r.best });
    this._world = { at: Date.now(), by };
    return by;
  }

  /**
   * Records of the group (or the pair) in each game, all time: every person's best over all the weeks (game_scores keeps
   * them), the first five and the viewer's own place. On the same score who reached it in an earlier week stands higher.
   * Zero is no record. { [game]: { top: [{ user_id, name, best }], me: { rank, user_id, name, best } | null } }
   */
  gameRecords(chatId, userId, games = Object.keys(PLAY_GAMES)) {
    const out = Object.fromEntries(games.map((k) => [k, { top: [], me: null }]));
    const rows = this.db.prepare(`SELECT s.game, s.user_id, s.best, m.name FROM (
        SELECT game, user_id, best, week, ROW_NUMBER() OVER (PARTITION BY game, user_id ORDER BY best DESC, week) AS rn
        FROM game_scores WHERE chat_id = ? AND best > 0) s
      LEFT JOIN members m ON m.chat_id = ? AND m.user_id = s.user_id
      WHERE s.rn = 1 ORDER BY s.game, s.best DESC, s.week, s.user_id`).all(chatId, chatId);
    const places = {};
    for (const r of rows) {
      const rec = out[r.game];
      if (!rec) continue;
      const rank = places[r.game] = (places[r.game] || 0) + 1;
      const p = { user_id: r.user_id, name: r.name || 'Игрок', best: r.best };
      if (rank <= 5) rec.top.push(p);
      if (r.user_id === userId) rec.me = { rank, ...p };
    }
    return out;
  }

  /**
   * Chat tournament score = sum of the 5 best players' weekly records in each game, each on the common scale (gamePoints:
   * a game with GAMES.scale its best over the scale, GAME_POINTS_MAX at most; the old games as they are). One league at a time: groups
   * play groups, pairs «на двоих» play pairs (two people never reach a group's five; the owner, 30.12).
   */
  weekRanking(week = weekKey(), league = 'groups') {
    return this.db.prepare(`SELECT g.chat_id, c.title, SUM(${TOUR_POINTS}) AS score, COUNT(DISTINCT g.user_id) AS players
      FROM (SELECT chat_id, user_id, game, best, ROW_NUMBER() OVER (PARTITION BY chat_id, game ORDER BY best DESC) rn
            FROM game_scores WHERE week = ? AND chat_id ${league === 'pairs' ? '<=' : '>'} ?) g
      JOIN chats c ON c.chat_id = g.chat_id
      WHERE g.rn <= 5 GROUP BY g.chat_id ORDER BY score DESC, g.chat_id`).all(week, PAIR_BASE);
  }

  /** «Похвастаться» (src/share-card.js): the card's numbers from the game's own records, not the player's word. The score is
   *  the one shown on the result sheet when it is no higher than this person's best of the week, else that best. */
  bragFor(chatId, userId, gameId, claimed) {
    if (!GAMES[gameId]) fail('Нет такой игры');
    const week = weekKey();
    const row = this.db.prepare('SELECT best FROM game_scores WHERE week = ? AND chat_id = ? AND user_id = ? AND game = ?').get(week, chatId, userId, gameId);
    if (!row) fail('Сначала сыграй — потом похвастаешься');
    const n = Number(claimed);
    const score = Number.isInteger(n) && n >= 0 && n <= row.best ? n : row.best;
    const league = leagueOf(chatId);
    const ranking = this.weekRanking(week, league);
    return { game: gameId, score, league, chatRank: ranking.findIndex((r) => r.chat_id === chatId) + 1, chats: ranking.length };
  }

  /** The weekly top of the chat's own league (places, «вас обогнали», /top) and the other league's top for the toggle. */
  tournament(chatId, userId) {
    const week = weekKey();
    const league = leagueOf(chatId), other = LEAGUES.find((l) => l !== league);
    const rankings = Object.fromEntries(LEAGUES.map((l) => [l, this.weekRanking(week, l)]));
    const ranking = rankings[league];
    const idx = ranking.findIndex((r) => r.chat_id === chatId);
    const players = this.db.prepare(`SELECT g.user_id, m.name, g.game, g.best FROM game_scores g
      LEFT JOIN members m ON m.chat_id = g.chat_id AND m.user_id = g.user_id
      WHERE g.week = ? AND g.chat_id = ? ORDER BY g.best DESC`).all(week, chatId);
    const byUser = {};
    for (const p of players) {
      byUser[p.user_id] ??= { user_id: p.user_id, name: p.name || 'Игрок', ...Object.fromEntries(Object.keys(GAMES).map((k) => [k, 0])) };
      byUser[p.user_id][p.game] = p.best;
    }
    const lastWeek = this.db.prepare('SELECT rank, score FROM week_results WHERE week = ? AND chat_id = ?').get(prevWeekKey(), chatId);
    const passer = idx >= 0 ? this.overtakenBy(chatId, userId, week, ranking, idx) : null;
    const shown = [...ranking.slice(0, 10), ranking[idx - 1], ranking[idx], passer && ranking[passer.at]].filter(Boolean);
    const cats = this.weekCats(shown);
    const row = (names) => (r, i) => ({
      rank: i + 1, chat_id: r.chat_id, cat: names.get(r.chat_id).cat, house: names.get(r.chat_id).house, pet: names.get(r.chat_id).pet, score: r.score, players: r.players,
      ...(r.chat_id === chatId ? { title: r.title } : {}),
    });
    const top = ranking.slice(0, 10).map(row(cats));
    const otherTop = rankings[other].slice(0, 10); // its cats are told apart among themselves: they never stand in one list with ours
    return {
      week, endsAt: weekEndsAt(), league,
      top,
      mine: idx >= 0 ? { rank: idx + 1, score: ranking[idx].score, gapUp: idx > 0 ? ranking[idx - 1].score - ranking[idx].score + 1 : 0, ahead: idx > 0 ? cats.get(ranking[idx - 1].chat_id).cat : null } : null,
      overtaken: passer && { by: cats.get(ranking[passer.at].chat_id).cat, from: passer.from, to: idx + 1 },
      totalChats: ranking.length,
      leagues: {
        [league]: { top, total: ranking.length },
        [other]: { top: otherTop.map(row(this.weekCats(otherTop))), total: rankings[other].length },
      },
      players: Object.values(byUser).sort((a, b) => Object.keys(GAMES).reduce((acc, k) => acc + gamePoints(k, b[k]) - gamePoints(k, a[k]), 0)),
      myBest: byUser[userId] || Object.fromEntries(Object.keys(GAMES).map((k) => [k, 0])),
      records: this.gameRecords(chatId, userId), // «👑 Аня 1240» under each game: the group's records of all time
      world: this.worldRecords(userId), // «🌍 Лучшие во всех чатах»: people of every chat and pair
      lastWeek,
    };
  }

  /**
   * Cats stand in for chats in the weekly top: another chat's title never leaves the server.
   * Same names get the breed, then a number, so «Пельмешка» and «Пельмешка» stay two different cats.
   */
  weekCats(rows) {
    const out = new Map();
    for (const r of rows) {
      if (out.has(r.chat_id)) continue;
      const p = this.loadPet(r.chat_id);
      out.set(r.chat_id, { name: p?.name || 'Без кошки', cat: p?.name || 'Без кошки', breed: p?.breed, house: this.getChat(r.chat_id)?.house || null, pet: p && { look: p.look, stage: p.stage, gender: p.gender, status: p.status, branch: p.branch, equipped: p.equipped } });
    }
    const tally = (key) => [...out.values()].reduce((m, c) => m.set(key(c), (m.get(key(c)) || 0) + 1), new Map());
    const names = tally((c) => c.name);
    for (const c of out.values()) if (names.get(c.name) > 1) c.cat = `${c.name} · ${breedInfo(c.breed).title.toLowerCase()}`;
    const labels = tally((c) => c.cat), seen = new Map();
    for (const c of out.values()) {
      if (labels.get(c.cat) < 2) continue;
      const n = (seen.get(c.cat) || 0) + 1;
      seen.set(c.cat, n);
      if (n > 1) c.cat += ` №${n}`;
    }
    return out;
  }

  /** Who pushed this chat down since this player last looked at the top this week (each player sees it once). */
  overtakenBy(chatId, userId, week, ranking, idx) {
    const key = `top_seen:${chatId}:${userId}`;
    let last = null;
    try { last = JSON.parse(this.kvGet(key)); } catch {}
    this.kvSet(key, JSON.stringify({ week, rank: idx + 1, ahead: ranking.slice(0, idx).map((r) => r.chat_id) }));
    if (!last || last.week !== week || idx + 1 <= last.rank) return null;
    for (let i = idx - 1; i >= 0; i--) if (!last.ahead.includes(ranking[i].chat_id)) return { at: i, from: last.rank };
    return null;
  }

  /**
   * The week's end, each league by itself: its top three get WEEK_PRIZES and a medal, the rest WEEK_PRIZE_REST. Pairs get
   * their medals only in a week with enough pairs (leagueMedals), the coins always. week_results keeps the place in the league.
   */
  finalizeWeekIfNeeded() {
    const week = prevWeekKey();
    if (this.kvGet('week_done') === week) return;
    // the same kinds in both leagues (their icons: MEDAL_ICON in app.js), the pairs' ones named for pairs
    const labels = {
      groups: ['🏆 Кубок недели', '🥈 Серебро недели', '🥉 Бронза недели'],
      pairs: ['🏆 Кубок недели пар', '🥈 Серебро недели пар', '🥉 Бронза недели пар'],
    };
    tx(this.db, () => {
      if (this.kvGet('week_done') === week) return;
      this.kvSet('week_done', week);
      for (const league of LEAGUES) {
        const ranking = this.weekRanking(week, league);
        const medals = leagueMedals(league, ranking.length);
        ranking.forEach((r, i) => {
          this.db.prepare('INSERT OR IGNORE INTO week_results (week, chat_id, rank, score) VALUES (?, ?, ?, ?)').run(week, r.chat_id, i + 1, r.score);
          const pet = this.getPet(r.chat_id);
          const prize = WEEK_PRIZES[i] || WEEK_PRIZE_REST;
          if (pet?.status === 'alive') {
            pet.coins += prize;
            if (i < 3 && medals) pet.medals.push({ type: ['cup', 'week2', 'week3'][i], label: labels[league][i], period: week });
            this.savePet(pet);
          }
          // no group post: results and the prize are shown in the app (see no-chat-spam)
        });
      }
    });
  }

  // ------------------------------------------------------------------ monthly fair
  // From the January 2027 show (FAIR_LEAGUES_FROM in shared.js) groups and pairs «на двоих» each have a show of their own,
  // like the weekly tournament: places, «N-е из M», the «Кто милее?» pairs, the results, the awards and the coins are
  // counted within the league (the owner, 31.12). December 2026 and before: one show for everyone, finalized as it was.

  /** The show's league of a home in that month; null while the show was one for everyone. */
  fairLeague(month, chatId) { return fairSplit(month) ? leagueOf(chatId) : null; }

  /** The month's entries: of one league, or all of them (league null). */
  fairEntries(month, league = null) {
    return this.db.prepare(`SELECT * FROM fair_entries WHERE month = ?${leagueSql('chat_id', league)}`).all(month);
  }

  fairRegister(chatId, now = Date.now()) {
    const pet = this.getPet(chatId);
    if (!pet || pet.status !== 'alive') fail('Сначала приютите котёнка');
    const month = monthKey(now);
    const exists = this.db.prepare('SELECT 1 FROM fair_entries WHERE month = ? AND chat_id = ?').get(month, chatId);
    if (exists) fail('Уже записаны!');
    this.db.prepare('INSERT INTO fair_entries (month, chat_id, pet_id, registered_at) VALUES (?, ?, ?, ?)').run(month, chatId, pet.id, Date.now());
    return { ok: true };
  }

  friendship(chatId, month) {
    const n = this.db.prepare(`SELECT COUNT(DISTINCT user_id) n FROM actions WHERE chat_id = ? AND month = ?`).get(chatId, month).n;
    return clamp(n * 15);
  }

  /** Scores 0..100 for each fair category. */
  fairScores(pet, entry, month) {
    let moodAvg = pet.mood, cleanAvg = pet.clean;
    if (pet.stat_month === month && pet.stat_hours > 0) { moodAvg = pet.mood_sum / pet.stat_hours; cleanAvg = pet.clean_sum / pet.stat_hours; }
    else if (pet.prev_stats?.month === month) { moodAvg = pet.prev_stats.mood; cleanAvg = pet.prev_stats.clean; }
    const outfit = clamp(Object.keys(pet.equipped).length * 34);
    const popular = clamp(50 + ((entry?.elo ?? 1000) - 1000) / 4);
    const s = {
      beauty: 0.5 * popular + 0.3 * cleanAvg + 0.2 * outfit,
      fitness: 0.7 * clamp((pet.strength + pet.agility) / 2) + 0.3 * pet.health,
      joy: moodAvg,
      friendship: this.friendship(pet.chat_id, month),
    };
    s.total = Object.entries(FAIR_WEIGHTS).reduce((acc, [k, w]) => acc + s[k] * w, 0);
    for (const k of Object.keys(s)) s[k] = Math.round(s[k] * 10) / 10;
    return s;
  }

  /** The «Выставка» tab. From FAIR_LEAGUES_FROM (split) the place, «из M» and, once that show was split, last month's podium are of the home's league. */
  fair(chatId, userId, now = Date.now()) {
    const month = monthKey(now), split = fairSplit(month), league = leagueOf(chatId);
    const entry = this.db.prepare('SELECT * FROM fair_entries WHERE month = ? AND chat_id = ?').get(month, chatId);
    const pet = this.getPet(chatId);
    const entries = this.fairEntries(month, this.fairLeague(month, chatId));
    let preview = null, place = null, gapUp = null;
    if (entry && pet?.status === 'alive') {
      preview = this.fairScores(pet, entry, month);
      if (entries.length <= 60) {
        const totals = entries.map((e) => {
          if (e.chat_id === chatId) return preview.total;
          const p = this.getPet(e.chat_id);
          return p?.status === 'alive' ? this.fairScores(p, e, month).total : 0;
        });
        const ahead = totals.filter((t) => t > preview.total);
        place = ahead.length + 1;
        if (ahead.length) gapUp = Math.round((Math.min(...ahead) - preview.total) * 10) / 10; // points to the next place up
      }
    }
    const prev = prevMonthKey(now), prevSplit = fairSplit(prev);
    const podium = (lg) => this.db.prepare(`SELECT * FROM fair_results WHERE month = ?${leagueSql('chat_id', lg)} ORDER BY rank LIMIT 3`).all(prev)
      .map((r) => ({ ...r, look: JSON.parse(r.look), awards: JSON.parse(r.awards) }));
    return {
      month, endsAt: monthEndsAt(now), registered: !!entry, participants: entries.length,
      preview, place, gapUp, league, split,
      votesToday: this.db.prepare('SELECT COUNT(*) n FROM fair_votes WHERE user_id = ? AND day = ?').get(userId, dayKey(now)).n,
      votesMax: 30,
      myLast: this.db.prepare('SELECT * FROM fair_results WHERE month = ? AND chat_id = ?').get(prev, chatId) || null,
      podium: podium(prevSplit ? league : null),
      prevMonth: prev, prevSplit,
    };
  }

  /**
   * «Кто милее?»: two cats of other chats. Only cats that are still here (the same live cat that signed up, the bot
   * still in the chat), and never a pair this person has already judged this month. From FAIR_LEAGUES_FROM both cats are of
   * one league: the home's own, or the other one the tab's switch asks for (`league`); a pair's cat never meets a group's.
   */
  fairPair(chatId, userId, { league, now = Date.now() } = {}) {
    const month = monthKey(now);
    const shown = fairSplit(month) ? (LEAGUES.includes(league) ? league : leagueOf(chatId)) : null;
    const myChats = this.db.prepare('SELECT chat_id FROM members WHERE user_id = ?').all(userId).map((r) => r.chat_id);
    const exclude = new Set([chatId, ...myChats]);
    const pool = this.db.prepare(`SELECT e.chat_id FROM fair_entries e
        JOIN pets p ON p.id = e.pet_id AND p.chat_id = e.chat_id AND p.status = 'alive'
        JOIN chats c ON c.chat_id = e.chat_id AND c.bot_active = 1
        WHERE e.month = ?${leagueSql('e.chat_id', shown)}`).all(month)
      .map((r) => r.chat_id).filter((id) => !exclude.has(id));
    if (pool.length < 2) return { pair: null, league: shown };
    const pairKey = (x, y) => (x < y ? `${x}:${y}` : `${y}:${x}`);
    const judged = new Set(this.db.prepare('SELECT a, b FROM fair_votes WHERE month = ? AND user_id = ?').all(month, userId).map((v) => pairKey(v.a, v.b)));
    let found = null;
    for (let i = 0; i < 60 && !found; i++) { // many cats: a random pair is almost always new
      const x = pick(pool, this.rnd), y = pick(pool, this.rnd);
      if (x !== y && !judged.has(pairKey(x, y))) found = [x, y];
    }
    if (!found) {
      const open = [];
      for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) if (!judged.has(pairKey(pool[i], pool[j]))) open.push([pool[i], pool[j]]);
      if (!open.length) return { pair: null, allVoted: true, league: shown };
      found = this.rnd() < 0.5 ? pick(open, this.rnd) : pick(open, this.rnd).slice().reverse();
    }
    const [a, b] = found;
    this.pendingPairs.set(userId, { month, a, b, exp: Date.now() + 10 * 60e3 });
    const card = (id) => {
      const p = this.getPet(id);
      return p && { chat_id: id, name: p.name, gender: p.gender, breed: p.breed, look: p.look, stage: p.stage, branch: p.branch, equipped: p.equipped, mood: p.mood, clean: p.clean, health: p.health, medals: p.medals };
    };
    const ca = card(a), cb = card(b);
    if (!ca || !cb) return { pair: null, league: shown };
    return { pair: [ca, cb], league: shown };
  }

  fairVote(chatId, userId, winner) {
    return tx(this.db, () => {
      const p = this.pendingPairs.get(userId);
      if (!p || p.exp < Date.now() || (winner !== p.a && winner !== p.b)) fail('Пара устарела, обновите');
      this.pendingPairs.delete(userId);
      const done = this.db.prepare('SELECT 1 FROM fair_votes WHERE month = ? AND user_id = ? AND ((a = ? AND b = ?) OR (a = ? AND b = ?))').get(p.month, userId, p.a, p.b, p.b, p.a);
      if (done) fail('За эту пару ты уже голосовал(а)');
      const day = dayKey();
      const n = this.db.prepare('SELECT COUNT(*) n FROM fair_votes WHERE user_id = ? AND day = ?').get(userId, day).n;
      if (n >= 30) fail('На сегодня всё — 30 голосов. Возвращайся завтра!');
      const loser = winner === p.a ? p.b : p.a;
      const get = (id) => this.db.prepare('SELECT elo FROM fair_entries WHERE month = ? AND chat_id = ?').get(p.month, id);
      const ew = get(winner)?.elo, el = get(loser)?.elo;
      if (ew === undefined || el === undefined) fail('Участник выбыл');
      const exp = 1 / (1 + 10 ** ((el - ew) / 400));
      const K = 24;
      this.db.prepare('UPDATE fair_entries SET elo = elo + ?, votes = votes + 1 WHERE month = ? AND chat_id = ?').run(K * (1 - exp), p.month, winner);
      this.db.prepare('UPDATE fair_entries SET elo = elo - ?, votes = votes + 1 WHERE month = ? AND chat_id = ?').run(K * (1 - exp), p.month, loser);
      this.db.prepare('INSERT INTO fair_votes (month, user_id, day, a, b, winner, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(p.month, userId, day, p.a, p.b, winner, Date.now());
      // judging is rewarded: +1 coin to the voter's chat
      const pet = this.getPet(chatId);
      if (pet?.status === 'alive') { pet.coins += 1; this.savePet(pet); }
      return { ok: true, votesToday: n + 1 };
    });
  }

  /** The month's end: December 2026 and before one show for everyone, from FAIR_LEAGUES_FROM each league by itself. */
  finalizeMonthIfNeeded(now = Date.now()) {
    const month = prevMonthKey(now);
    if (this.kvGet('fair_done') === month) return;
    tx(this.db, () => {
      if (this.kvGet('fair_done') === month) return;
      this.kvSet('fair_done', month);
      const rows = [];
      for (const e of this.fairEntries(month)) {
        const pet = this.getPet(e.chat_id);
        if (!pet || pet.id !== e.pet_id || pet.status !== 'alive') continue;
        rows.push({ e, pet, s: this.fairScores(pet, e, month) });
      }
      if (!fairSplit(month)) this.fairResults(month, null, rows);
      else for (const league of LEAGUES) this.fairResults(month, league, rows.filter((r) => leagueOf(r.e.chat_id) === league));
    });
  }

  /**
   * One show's results (league null: the show of everyone): places, awards, coins, medals, fair_results and the post to each
   * home. Coins always, as in the tournament; a pair show gives its medals only with PAIR_LEAGUE_MEDALS_MIN pairs (leagueMedals).
   */
  fairResults(month, league, rows) {
    if (!rows.length) return;
    const pairs = league === 'pairs', medals = leagueMedals(league, rows.length);
    rows.sort((a, b) => b.s.total - a.s.total);
    const awards = new Map(rows.map((r) => [r.e.chat_id, []]));
    const give = (chat, type, label, coins) => awards.get(chat).push({ type, label: g(rows.find((r) => r.e.chat_id === chat)?.pet.gender, label), coins });
    // the coins of places and categories always, like the tournament's (the owner, 31.12: «как в турнире»); the medals
    // of a pair show only with PAIR_LEAGUE_MEDALS_MIN pairs (medals)
    // the same kinds in both shows (their icons: MEDAL_ICON in app.js), the pairs' places named for pairs
    (pairs ? ['🥇 Победитель выставки пар', '🥈 Серебро выставки пар', '🥉 Бронза выставки пар'] : ['🥇 Победитель выставки', '🥈 Серебро выставки', '🥉 Бронза выставки']).forEach((label, i) => {
      if (rows[i]) give(rows[i].e.chat_id, ['gold', 'silver', 'bronze'][i], label, [1000, 600, 400][i]);
    });
    const catLabels = { beauty: '✨ {Красавчик|Красотка} месяца', fitness: '🐾 {Самый грациозный|Самая грациозная}', joy: '😸 Душа компании', friendship: pairs ? '💞 Самый любящий дом' : '💞 Самый любящий чат' };
    for (const [cat, label] of Object.entries(catLabels)) {
      const best = [...rows].sort((a, b) => b.s[cat] - a.s[cat])[0];
      give(best.e.chat_id, cat, label, 250);
    }
    const fav = [...rows].filter((r) => r.e.votes >= 10).sort((a, b) => b.e.elo - a.e.elo)[0];
    if (fav) give(fav.e.chat_id, 'people', '❤️ Народный любимец', 250);
    // the pair's own words: «из 5 пар», «Любовь дома», and why there are no medals yet
    const of = pairs ? `${rows.length} ${plural(rows.length, 'пары', 'пар', 'пар')}` : rows.length;
    const wait = medals ? '' : `\n\n🏅 Медали — когда на выставке ${PAIR_LEAGUE_MEDALS_MIN} ${plural(PAIR_LEAGUE_MEDALS_MIN, 'пара', 'пары', 'пар')}`;
    rows.forEach((r, i) => {
      const list = awards.get(r.e.chat_id);
      const coins = 50 + list.reduce((a, x) => a + x.coins, 0);
      r.pet.coins += coins;
      if (medals) for (const a of list) r.pet.medals.push({ type: a.type, label: a.label, period: month });
      this.savePet(r.pet);
      this.db.prepare(`INSERT OR REPLACE INTO fair_results (month, chat_id, pet_id, pet_name, look, beauty, fitness, joy, friendship, total, rank, awards)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(month, r.e.chat_id, r.pet.id, r.pet.name, JSON.stringify(r.pet.look),
        r.s.beauty, r.s.fitness, r.s.joy, r.s.friendship, r.s.total, i + 1, JSON.stringify(list));
      const aw = list.length ? `\n\n${medals ? 'Награды' : 'Призы'}:\n${list.map((a) => a.label).join('\n')}` : '';
      this.notify(r.e.chat_id, `🏆 Итоги кошачьей выставки!\n\n${r.pet.name} занял{|а} ${i + 1} место из ${of}\n✨ Красота: ${r.s.beauty}\n🐾 Грация: ${r.s.fitness}\n😸 Радость жизни: ${r.s.joy}\n💞 ${fairCategoryName('friendship', pairs)}: ${r.s.friendship}\n⭐ Итог: ${r.s.total}${aw}${wait}\n\n+${coins} 🪙 в копилку. Новая выставка уже открыта — записывайтесь!`, { button: 'На выставку', kind: 'always', pet: r.pet, moment: { kind: 'fair' } });
    });
  }


  // ------------------------------------------------------------------ state for the Mini App
  state(chatId, userId) {
    const chat = this.getChat(chatId);
    const pet = this.getPet(chatId);
    const feed = this.db.prepare(`SELECT a.kind, a.detail, a.created_at, a.user_id, m.name FROM actions a
      LEFT JOIN members m ON m.chat_id = a.chat_id AND m.user_id = a.user_id
      WHERE a.chat_id = ? ORDER BY a.id DESC LIMIT 15`).all(chatId).map(feedRow);
    const memorial = this.db.prepare(`SELECT name, look, created_at, gone_at, stage FROM pets WHERE chat_id = ? AND status = 'gone' ORDER BY id DESC LIMIT 5`)
      .all(chatId).map((p) => ({ ...p, look: JSON.parse(p.look) }));
    const now = Date.now();
    const out = {
      chat: chat && { id: chat.chat_id, title: chat.title, house: chat.house || null, kind: chat.kind, invite: chat.kind === 'pair' ? chat.invite : null, members: chat.kind === 'pair' ? this.pairMembers(chatId).map((m) => m.name) : null },
      me: { id: userId, limits: this.limitsLeft(chatId, userId), canNameHouse: this.canNameHouse(chatId, userId) },
      pet: null, feed, memorial, now, stars: !!config.botToken || config.dev,
      departed: this.departedCats(chatId, userId),
      freq: chat ? this.freqView(chatId, userId, now) : null,
    };
    if (pet) {
      const w = this.openWant(chatId);
      // a pair's «мяу» for both of them: who it still waits for, so the banner names the circles (wantBanner, the designer's
      // idea 18). A group's, or one that one answer closes, waits for nobody in particular
      const waitingFor = w && w.need > 1 && this.isPair(chatId)
        ? this.pairMembers(chatId).filter((m) => !w.responders.some((r) => r.id === m.user_id)).map((m) => ({ id: m.user_id, name: m.name }))
        : null;
      out.pet = {
        id: pet.id, name: pet.name, gender: pet.gender, breed: pet.breed, status: pet.status, look: pet.look, stage: pet.stage, branch: pet.branch,
        hunger: pet.hunger, mood: pet.mood, clean: pet.clean, energy: pet.energy, health: pet.health,
        sleeping: now < pet.sleep_until, sleep_until: pet.sleep_until,
        offended: now < pet.offended_until,
        surprise_at: now - (pet.counters.surpriseAt || 0) < SURPRISE_FRESH ? pet.counters.surpriseAt : 0,
        xp: pet.xp, age: this.ageInfo(pet, now),
        strength: pet.strength, agility: pet.agility, coins: pet.coins,
        items: pet.items, equipped: pet.equipped, medals: pet.medals,
        inv: pet.inv, toys: pet.toys, traits: pet.traits, activeToy: pet.counters.activeToy || null,
        boosts: Object.fromEntries(Object.entries(pet.boosts).filter(([, v]) => v > now)),
        dirt: this.dirtMult(pet, now),
        created_at: pet.created_at, hatched_at: pet.hatched_at,
        want: w && { id: w.id, kind: w.kind, text: w.text, need: w.need, responders: w.responders.map((r) => r.name), expires_at: w.expires_at, mine: w.responders.some((r) => r.id === userId), ...(waitingFor && { waitingFor }) },
      };
      if (pet.status === 'egg') {
        const ws = this.eggWarmers(pet);
        out.egg = { warmers: ws.map((x) => x.name || 'Кто-то'), need: config.hatchWarmers, iWarmed: ws.some((x) => x.user_id === userId),
          purrs: this.clickRow(pet.id, Date.now()).purrs }; // the games' purrs wait in the kitten's piggy bank with its coins
      }
      out.favorites = this.favorites(chatId);
      if (pet.status === 'alive') {
        out.history = this.petHistory(pet, userId);
        out.move = this.moveCheck(pet, userId, now);
        out.clicker = this.clickerView(pet, chatId, userId, now);
        out.gift = this.giftView(pet, userId, now); // a box from the author waits here (src/gifts.js)
      }
    }
    return out;
  }

  // ------------------------------------------------------------------ periodic jobs (run every minute)
  tick(now = Date.now()) {
    this.finalizeWeekIfNeeded();
    this.finalizeMonthIfNeeded();
    this.expireWants(now);
    this.clearAnsweredWants(now);
    this.expireBoxCards(now);
    this.removeOldPosts(now);
    const chats = this.db.prepare('SELECT * FROM chats WHERE bot_active = 1').all();
    const hourLocal = new Date(now + config.tzOffset * HOUR).getUTCHours();
    const daytime = hourLocal >= 9 && hourLocal < 23;
    for (const chat of chats) {
      const pet = this.getPet(chat.chat_id, now);
      if (!pet) continue;
      if (pet.status === 'alive') {
        this.lifeTick(chat, pet, now, hourLocal);
        if (daytime && now >= pet.sleep_until && now - chat.last_hungry_alert > 6 * HOUR && !this.openWant(chat.chat_id) && this.canPost(chat.chat_id, 'extra', now)) {
          let text = null;
          if (pet.health < 25) text = `🤒 ${pet.name} совсем плох{|а}... Срочно нужен ветеринар — откройте игру и дайте лекарство!`;
          else if (pet.hunger < 15) text = `🥺 ${pet.name} очень голодн{ый|ая} и уже не мяукает, а просто лежит у миски...`;
          if (text) {
            this.db.prepare('UPDATE chats SET last_hungry_alert = ? WHERE chat_id = ?').run(now, chat.chat_id);
            this.notify(chat.chat_id, text, { button: 'Помочь', moment: { kind: pet.health < 25 ? 'sick' : 'hungry' } });
          }
        }
      }
      const today = dayKey(now);
      if (hourLocal >= 10 && chat.last_report_day !== today) {
        this.db.prepare('UPDATE chats SET last_report_day = ? WHERE chat_id = ?').run(today, chat.chat_id);
        this.db.prepare('UPDATE members SET affinity = affinity * 0.97 WHERE chat_id = ?').run(chat.chat_id);
        // the «доброе утро» summary goes out once a week (Monday), the box reminder — once ever
        const monday = new Date(now + config.tzOffset * HOUR).getUTCDay() === 1;
        let report = null;
        if (pet.status === 'egg') {
          if (!chat.egg_reminded && now - pet.created_at > 20 * HOUR) {
            this.db.prepare('UPDATE chats SET egg_reminded = 1 WHERE chat_id = ?').run(chat.chat_id);
            report = this.dailyReport(chat, pet, now);
          }
        } else if (pet.status === 'alive' && monday) report = this.dailyReport(chat, pet, now);
        if (report) this.notify(chat.chat_id, report, { button: 'Открыть', moment: { kind: pet.status === 'egg' ? 'box' : 'report' } });
      }
    }
  }

  dailyReport(chat, pet, now) {
    const weekAgo = dayKey(now - 7 * DAY);
    if (pet.status === 'egg') {
      return `🥺 Бездомный котёнок ${pet.name} всё ещё ждёт, что ${this.isPair(chat.chat_id) ? 'вы его приютите' : 'чат его приютит'}! Нужно, чтобы его приласкали ${config.hatchWarmers} разных человека.`;
    }
    const rows = this.db.prepare(`SELECT a.user_id, m.name, COUNT(*) n FROM actions a
      LEFT JOIN members m ON m.chat_id = a.chat_id AND m.user_id = a.user_id
      WHERE a.chat_id = ? AND a.day >= ? AND a.day < ? GROUP BY a.user_id ORDER BY n DESC`).all(chat.chat_id, weekAgo, dayKey(now));
    const missed = this.db.prepare(`SELECT name FROM members WHERE chat_id = ? AND last_seen < ? AND last_seen > ? ORDER BY affinity DESC LIMIT 3`)
      .all(chat.chat_id, now - 3 * DAY, now - 30 * DAY).map((r) => r.name);
    const wants = this.db.prepare(`SELECT status, COUNT(*) n FROM wants WHERE chat_id = ? AND created_at >= ? AND created_at < ? GROUP BY status`)
      .all(chat.chat_id, now - 7 * DAY, now);
    const wDone = wants.find((w) => w.status === 'done')?.n || 0;
    const wFail = wants.find((w) => w.status === 'failed')?.n || 0;
    const bar = (v) => (v > 70 ? '🟢' : v > 35 ? '🟡' : '🔴');
    const asked = wDone + wFail;
    const head = asked
      ? `☀️ ${pet.name}: за неделю откликнулись ${wFail ? `на ${wDone} «мяу» из ${asked}` : `на все «мяу», их было ${asked} 😻`}`
      : voice.variant(voice.WEEKLY_HEAD, { name: pet.name }, this.rnd);
    let t = `${head}\n«${voice.own('weekly', pet, this.rnd)}»\n\n${bar(pet.hunger)} Сытость ${Math.round(pet.hunger)}  ${bar(pet.mood)} Настроение ${Math.round(pet.mood)}\n${bar(pet.clean)} Лоток ${Math.round(pet.clean)}  ${bar(pet.health)} Здоровье ${Math.round(pet.health)}`;
    if (rows.length) t += `\n\n👑 Главный заботник недели: ${rows[0].name || 'Кто-то'} (${rows[0].n} дел)\nЗаботились: ${rows.length} чел.`;
    else t += `\n\nЗа неделю никто не заходил... 😔`;
    const fav = this.favorites(chat.chat_id, 1)[0];
    if (fav) t += `\n\n💞 Любимый человек: ${fav.name} 😻`;
    if (this.hasHabit(pet, 'fortune', now)) t += `\n\n🔮 Предсказание недели: ${this.fortune(this.isPair(chat.chat_id))}`;
    if (missed.length) t += `\n\n🥲 Скучаю по: ${missed.join(', ')}`;
    return voice.fit(g(pet.gender, t));
  }

  kvGet(k) { return this.db.prepare('SELECT v FROM kv WHERE k = ?').get(k)?.v ?? null; }
  kvSet(k, v) { this.db.prepare('INSERT OR REPLACE INTO kv (k, v) VALUES (?, ?)').run(k, v); }
}

installLife(Game);
installTravel(Game);
installAge(Game);
installPairs(Game);
installClicker(Game);
installGallery(Game);
installGifts(Game, { postHours: POST_HOURS });
installCatCard(Game);
