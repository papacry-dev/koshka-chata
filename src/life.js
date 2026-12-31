// «Живая кошка»: желания с «мяу» в чате, сон, шалости, подарки, реакции на сообщения.
import { tx } from './db.js';
import { HOUR, DAY, dayKey, WANTS_PER_DAY, POTTY_DIRT, CHAT_REPLY_GAP, CHAT_REPLIES_PER_DAY, NAME_REACT_GAP } from './config.js';
import { WANTS, ITEMS, g, WANT_COINS, TRAIT_PERKS } from '../public/shared.js';
import { fail, clamp, pick, GameError, isPairId } from './util.js';
import * as voice from './voice.js';

const MIN = 60e3;
export const CLEAR_AFTER = MIN; // how long «✅ Спасибо» stays under an answered «мяу» sticker
const DELETABLE = 47 * HOUR; // Telegram lets a bot delete its own messages for 48 hours

const FAIL_TEXT = {
  food: ['Не дождал{ся|ась} и съел{|а} цветок с подоконника 🌱', '{Ушёл голодным|Ушла голодная}. Смотрит с укором.', 'Сам{|а} открыл{|а} шкаф с кормом. Теперь корм везде.'],
  play: ['Поиграл{ сам|а сама} с собой. С вашими наушниками 🎧', 'Никто не поиграл… {Лёг|Легла} грустить.', 'Устроил{|а} тыгыдык в одиночку. Минус ваза.'],
  cuddle: ['Не набралось любви. {Ушёл|Ушла} обижаться под диван.', 'Никто не погладил. Запомнил{|а} всех.'],
  litter: ['Сходил{|а} в тапки. Сами виноваты 😾', '{Нашёл|Нашла} новое место для туалета. Вам не понравится.'],
  sleep: ['Уснул{|а} на клавиатуре: ыыыыыыыыыыыыыы', 'Задремал{|а} прямо посреди коридора. Осторожно, не наступите!'],
  door: ['Так и не пустили. Будет орать ночью.', 'Отвернул{ся|ась} от двери. {Ему|Ей} уже и не надо было 🙄'],
  stuck: ['Спустил{ся сам|ась сама}. Со шторой вместе.', 'Сидит на шкафу и презирает вас сверху.'],
  praise: ['Никто не оценил. Носок спрятан под диван навсегда.', 'Обидел{ся|ась}: шедевр остался без аплодисментов.'],
};
const DONE_TEXT = {
  food: ['Ням-ням! Мрр 😻', 'Съел{|а} всё и вылизал{|а} миску до блеска ✨'],
  play: ['Тыгыдык! Счастлив{|а} 😸', 'Поймал{|а}! Горд{ый|ая} собой 🐾'],
  cuddle: ['Мурчит как трактор 😻', 'Растёк{ся|лась} лужицей от счастья 💞'],
  litter: ['Чисто! Сразу же сходил{|а} туда снова 🙃', 'Лоток сияет, {кот доволен|кошка довольна} ✨'],
  sleep: ['Свернул{ся|ась} клубочком и сопит 💤', 'Спит, накрывшись хвостиком 💤'],
  door: ['{Вышел|Вышла}, посмотрел{|а} по сторонам… и вернул{ся|ась} 🙄', 'Сидит на балконе и считает голубей 🐦'],
  stuck: ['Спасен{|а}! Через 5 минут залез{|ла} обратно 🙃', '{Слез|Слезла} и делает вид, что так и задумано 😼'],
  praise: ['Сияет от гордости 🌟', 'Принимает овации с достоинством {короля|королевы} 👑'],
};
const GIFTS = ['🐭 мышку (игрушечную, к счастью)', '🧦 носок, пропавший неделю назад', '🦎 живую ящерицу', '🍬 фантик от конфеты', '🪶 голубиное пёрышко', '🐞 божью коровку (живую, отпустите её)', '🔑 чьи-то ключи', '🌿 листик с прогулки'];

function wantMessage(pet, w, status, thanks = '') {
  return g(pet.gender, wantMessageRaw(pet, w, status, thanks));
}
function wantMessageRaw(pet, w, status, thanks) {
  const def = WANTS[w.kind];
  const names = w.responders.map((r) => r.name);
  let t = `🐈 ${pet.name}: ${w.text}`;
  if (status === 'open') {
    if (w.need > 1) t += `\n\nОткликнулись ${names.length}/${w.need}${names.length ? `: ${names.join(', ')}` : ''}`;
    return t;
  }
  // a pair is two people: its cat never thanks «три пары рук»
  const ending = (lines) => pick(isPairId(pet.chat_id) ? voice.forPair(lines) : lines);
  if (status === 'done') return `${t}\n\n✅ Откликнулись: ${names.join(', ')}\n${def.emoji} ${ending([...DONE_TEXT[w.kind], ...voice.MORE_DONE[w.kind]])}${thanks}`;
  // someone did come: thank them instead of saying nobody cared
  if (names.length) return `${t}\n\n😿 Откликнулись: ${names.join(', ')}. Нужно было ${w.need}, в этот раз не набралось.\nСпасибо, что пришли 💛`;
  return `${t}\n\n😿 Никто не откликнулся. ${ending([...FAIL_TEXT[w.kind], ...voice.MORE_FAIL[w.kind]])}`;
}

/** Under an open «мяу» (sticker or text), on a row of its own after the answer: opens this home in the game. The owner, 31.12:
 *  «когда котик просит кушать или ещё что-нибудь, чтобы можно было на него перейти через ссылку в чате». markup() adds «🐾 ». */
export const OPEN_CAT = 'Зайти к {коту|кошке}';

/** The buttons under a «мяу» sticker: the request itself while it's open, with a link to the cat under it, then how it ended
 *  (a link into the game). A «мяу» answered by a mini-game (WANTS[kind].game) has no answer button: its one button opens
 *  the game on «Игры». */
export function stickerButtons(pet, w, status) {
  const def = WANTS[w.kind];
  const names = w.responders.map((r) => r.name);
  const who = names.length > 2 ? `${names.slice(0, 2).join(', ')} и ещё ${names.length - 2}` : names.join(' и ');
  if (status === 'open') {
    const emoji = def.button.split(' ')[0];
    const text = g(pet.gender, `${emoji} ${pet.name} ${def.ask}${w.need > 1 ? ` · ${names.length}/${w.need}` : ''}`);
    return def.game ? { link: text, linkTab: 'games' } : { buttons: [{ text, data: `w:${w.id}` }], button: g(pet.gender, OPEN_CAT) };
  }
  if (status === 'done') return { link: `✅ Спасибо, ${who}!` };
  if (status === 'moved') return { link: g(pet.gender, '🧳 {Кота|Кошку} унесли в другую группу') };
  return { link: names.length ? '😿 Не набралось. Помириться' : '😿 Никто не пришёл. Помириться' };
}

/** An event's sticker (growth, a gift, illness, a move) has one button: what happened, then what to do, if it fits. */
export const EVENT_BUTTON_MAX = 40;
export const eventButton = (line, action) => (action && [...`${line} — ${action}`].length <= EVENT_BUTTON_MAX ? `${line} — ${action}` : line);

export function installLife(Game) {
  Object.assign(Game.prototype, {
    openWant(chatId) {
      const w = this.db.prepare(`SELECT * FROM wants WHERE chat_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1`).get(chatId);
      if (!w) return null;
      return { ...w, need: this.wantNeed(chatId, w.need), responders: JSON.parse(w.responders) };
    },

    /** A kitten for two has only two people: a «мяу» never waits for a third. */
    wantNeed(chatId, need) {
      return this.isPair(chatId) ? Math.min(need, 2) : need;
    },

    /** A «мяу» line this chat hasn't heard for two weeks (history = the wants table). */
    freshLine(pet, groups, now = Date.now()) {
      const rows = this.db.prepare('SELECT text, MAX(created_at) at FROM wants WHERE chat_id = ? AND created_at > ? GROUP BY text')
        .all(pet.chat_id, now - voice.NO_REPEAT_DAYS * DAY);
      return voice.chooseLine(groups, pet.gender, new Map(rows.map((r) => [r.text, r.at])), this.rnd);
    },

    /** «Выручает уже N-й раз»: only on the 3rd, 5th and every 10th answer of this person to this cat. */
    regularThanks(pet, responders) {
      const count = this.db.prepare(`SELECT COUNT(*) n FROM actions WHERE chat_id = ? AND user_id = ? AND kind = 'want' AND pet_id = ?`);
      for (const r of responders) {
        const n = count.get(pet.chat_id, r.id, pet.id).n;
        if (n === 3 || n === 5 || (n && n % 10 === 0)) return `\nЭто уже ${n}-й раз, когда ${r.name} приходит на помощь 💞`;
      }
      return '';
    },

    /** Is this group message a reply to something the cat said? */
    isReplyToCat(chatId, pet, reply) {
      if (!reply?.from?.is_bot) return false;
      if ((reply.text || reply.caption || '').includes(pet.name)) return true;
      return this.db.prepare('SELECT messages FROM wants WHERE chat_id = ? ORDER BY id DESC LIMIT 10').all(chatId)
        .some((row) => JSON.parse(row.messages || '[]').some((m) => m.c === chatId && m.m === reply.message_id));
    },

    /** Pick what the cat wants right now (weights depend on needs and character). */
    chooseWant(pet) {
      const tr = (t, k) => (this.trait(pet, t) ? k : 1);
      const weights = {
        food: pet.hunger < 55 ? 3 * tr('glutton', 1.8) : 0.25 * tr('glutton', 2),
        litter: this.litterDue(pet) ? 3 * tr('neat', 2) : 0,
        sleep: pet.energy < 35 ? 3 * tr('sleepy', 1.5) : 0,
        play: (pet.mood < 60 ? 2 : 1.3) * tr('playful', 2) * (pet.energy < 20 ? 0.2 : 1),
        cuddle: 1.1 * tr('cuddly', 2.2),
        door: this.hasHabit(pet, 'door') ? 0.6 : 0,
        stuck: this.hasHabit(pet, 'door') ? 0.3 : 0,
        praise: this.hasHabit(pet, 'gifts') ? 0.45 : 0,
      };
      let total = Object.values(weights).reduce((a, b) => a + b, 0);
      let r = this.rnd() * total;
      for (const [k, v] of Object.entries(weights)) { r -= v; if (r <= 0) return k; }
      return 'play';
    },

    /** The tray asks for cleaning once it's been used ~3 times, and the cat reminds about it at most once a day. */
    litterDue(pet, now = Date.now()) {
      return pet.clean <= 100 - 3 * POTTY_DIRT * this.dirtMult(pet, now) + 1 && pet.counters.litterAskDay !== dayKey(now);
    },

    /** A «мяу»: up to WANTS_PER_DAY a day. The chat hears it if the admin's mode lets it (chats.freq), else only the game shows it. */
    spawnWant(pet, kind = this.chooseWant(pet), now = Date.now(), lines = null) {
      if (this.wantsLeft(pet.chat_id, now) <= 0) return null;
      if (kind === 'litter') { pet.counters.litterAskDay = dayKey(now); this.savePet(pet); }
      const def = WANTS[kind];
      const need = this.wantNeed(pet.chat_id, def.need);
      const text = this.freshLine(pet, lines || voice.wantGroups(kind, pet, { pair: this.isPair(pet.chat_id) }), now);
      const info = this.db.prepare(`INSERT INTO wants (chat_id, pet_id, kind, text, need, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?)`)
        .run(pet.chat_id, pet.id, kind, text, need, now, now + def.ttl * MIN);
      const id = Number(info.lastInsertRowid);
      const w = { id, kind, text, need, responders: [] };
      const heard = this.notify(pet.chat_id, wantMessage(pet, w, 'open'), {
        kind: 'want',
        pet,
        moment: { kind: 'want', want: kind, have: 0 },
        // a quiet sticker with one button; its words go to the button and to the toast of whoever taps it
        sticker: true,
        ...stickerButtons(pet, w, 'open'),
        onSent: (messageId, sentChat, photo, sticker) => {
          const row = this.db.prepare('SELECT messages FROM wants WHERE id = ?').get(id);
          const msgs = JSON.parse(row?.messages || '[]');
          msgs.push({ c: sentChat ?? pet.chat_id, m: messageId, ...(photo && { p: 1 }), ...(sticker && { s: 1 }) });
          this.db.prepare('UPDATE wants SET message_id = COALESCE(message_id, ?), messages = ? WHERE id = ?').run(messageId, JSON.stringify(msgs), id);
        },
      });
      // no message in the chat: the banner in the game is all; answering and expiry work the same
      if (!heard) this.tally(pet.chat_id, 'quiet', now);
      w.heard = heard;
      return w;
    },

    /**
     * Someone answered the «мяу» (button in the chat, or the same action in the app). One answered by a mini-game
     * (WANTS[kind].game: the play «мяу») only by a game finished in the app, viaGame (gameAnswersWant): its old buttons
     * in the chat and an old app say how.
     */
    respondWant(chatId, userId, wantId, { viaApp = false, viaGame = false } = {}) {
      return tx(this.db, () => {
        const w = this.openWant(chatId);
        if (!w || (wantId && w.id !== Number(wantId))) fail('Уже не актуально — передумали 🐈');
        if (Date.now() > w.expires_at) fail('Опоздали… уже обиделись 😾');
        if (WANTS[w.kind].game && !viaGame) fail('🎮 Сыграй со мной в мини-игру! Любую, на вкладке «Игры»');
        if (w.responders.some((r) => r.id === userId)) fail(this.isPair(chatId) ? 'Ты уже откликнулся(ась) — позови половинку!' : 'Ты уже откликнулся(ась) — нужен кто-то ещё из чата!');
        const pet = this.getPet(chatId);
        if (!pet || pet.status !== 'alive') fail('Кошки нет');
        const name = this.memberName(chatId, userId);
        w.responders.push({ id: userId, name });
        const first = w.responders.length === 1;
        const aloof = this.trait(pet, 'aloof') ? 2 : 1;
        // every responder gets a share of love
        this.addAffinity(chatId, userId, first ? 8 : 5);
        const coins = WANT_COINS + (this.trait(pet, 'cuddly') ? TRAIT_PERKS.cuddlyCoins : 0) + (this.trait(pet, 'chatty') ? TRAIT_PERKS.chattyCoins : 0);
        pet.coins += coins;
        this.addXp(pet, 5);
        if (w.kind === 'cuddle' || w.kind === 'praise') pet.mood = clamp(pet.mood + 5 * aloof);
        this.logAction(pet, userId, `want`, w.kind);
        const done = w.responders.length >= w.need;
        if (done) {
          const now = Date.now();
          if (!viaApp) {
            switch (w.kind) {
              case 'food': this.applyFood(pet, ITEMS.kibble); pet.mood = clamp(pet.mood + 5); if (this.trait(pet, 'glutton')) pet.coins += TRAIT_PERKS.gluttonCoins; break;
              case 'play': pet.mood = clamp(pet.mood + 15 * aloof); pet.energy = clamp(pet.energy - 8); pet.agility = clamp(pet.agility + 0.2); break;
              case 'litter': pet.clean = 100; pet.counters.wash = (pet.counters.wash || 0) + 1; this.neatBonus(pet); break;
              default: break;
            }
          }
          switch (w.kind) {
            case 'cuddle': case 'praise': pet.mood = clamp(pet.mood + 10 * aloof); break;
            case 'sleep': pet.sleep_until = now + 2 * HOUR; pet.energy = clamp(pet.energy + 10); pet.mood = clamp(pet.mood + 5 * aloof); break;
            case 'door': pet.mood = clamp(pet.mood + 10 * aloof); break;
            case 'stuck': pet.mood = clamp(pet.mood + 12 * aloof); this.addXp(pet, 10); break;
            default: if (viaApp) pet.mood = clamp(pet.mood + 5 * aloof); break;
          }
          pet.offended_until = 0;
          this.db.prepare(`UPDATE wants SET responders = ?, status = 'done', closed_at = ? WHERE id = ?`).run(JSON.stringify(w.responders), now, w.id);
        } else {
          this.db.prepare('UPDATE wants SET responders = ? WHERE id = ?').run(JSON.stringify(w.responders), w.id);
        }
        this.savePet(pet);
        const status = done ? 'done' : 'open';
        if (w.message_id || w.messages !== '[]') {
          const moment = done ? { kind: 'answered', want: w.kind } : { kind: 'want', want: w.kind, have: w.responders.length };
          this.editWant(w, wantMessage(pet, w, status, done ? this.regularThanks(pet, w.responders) : ''), done ? { button: 'Открыть игру', pet, moment } : { buttons: [{ text: WANTS[w.kind].button, data: `w:${w.id}` }], button: g(pet.gender, OPEN_CAT), pet, moment }, stickerButtons(pet, w, status));
        }
        const left = w.need - w.responders.length;
        return { done, left, coins, said: g(pet.gender, `🐈 ${pet.name}: ${w.text}`), toast: done ? `${WANTS[w.kind].emoji} Спасибо! +${WANT_COINS} 🪙 в копилку` : `Записано! Нужно ещё ${left}` };
      });
    },

    /**
     * A mini-game finished in this home answers the cat's play «мяу» (WANTS.play.game; the owner, 31.12: «обязательно должен
     * сыграть в мини-игру»), whichever game it was. played: it lasted the anti-cheat's minimum (finishGame), so a quit at
     * once does not count. rewarded: one of the day's rewarded games, it already gave the cat its play (mood, energy, a
     * stat); past them the «мяу» gives the play the chat button used to give. Returns what the result sheet says: the
     * answer ({ done, coins, … }), { waits: true } when this game was too short, null when no such «мяу» waits for this person.
     */
    gameAnswersWant(chatId, userId, { played, rewarded }) {
      const w = this.openWant(chatId);
      if (!w || !WANTS[w.kind]?.game || Date.now() > w.expires_at || w.responders.some((r) => r.id === userId)) return null;
      if (!played) return { waits: true };
      try {
        return this.respondWant(chatId, userId, w.id, { viaApp: rewarded, viaGame: true });
      } catch (e) {
        if (!(e instanceof GameError)) console.error('game want', e);
        return null; // the game itself is counted already: its sheet just says nothing about the «мяу»
      }
    },

    expireWants(now = Date.now()) {
      const rows = this.db.prepare(`SELECT * FROM wants WHERE status = 'open' AND expires_at < ?`).all(now);
      for (const row of rows) {
        const w = { ...row, need: this.wantNeed(row.chat_id, row.need), responders: JSON.parse(row.responders) };
        tx(this.db, () => {
          this.db.prepare(`UPDATE wants SET status = 'failed', closed_at = ? WHERE id = ?`).run(now, w.id);
          const pet = this.getPet(w.chat_id, now);
          if (!pet || pet.status !== 'alive' || pet.id !== w.pet_id) return;
          pet.mood = clamp(pet.mood - (this.trait(pet, 'aloof') ? 5 : 10));
          pet.offended_until = now + 2 * HOUR;
          if (w.kind === 'sleep') pet.sleep_until = now + 90 * MIN;
          if (w.kind === 'litter') pet.mood = clamp(pet.mood - 5);
          this.savePet(pet);
          // nobody came: the «мяу» leaves the chat. Someone did: it stays and thanks them
          if (!w.responders.length && now - w.created_at < DELETABLE && this.removeWant(w)) return;
          this.editWant(w, wantMessage(pet, w, 'failed'), { button: 'Помириться', pet, moment: { kind: 'ignored', want: w.kind } }, stickerButtons(pet, w, 'failed'));
        });
      }
    },

    /**
     * Delete the copies of a «мяу» from the chat (a pair has one in each private chat), each once: it gets d:1.
     * keep(copy) leaves a copy where it is. Returns whether anything was deleted.
     */
    removeWant(w, keep = () => false) {
      let msgs = [];
      try { msgs = JSON.parse(w.messages || '[]'); } catch { /* old rows */ }
      if (!msgs.length && w.message_id) msgs = [{ c: w.chat_id, m: w.message_id }];
      let changed = false;
      for (const m of msgs) {
        if (m.d || keep(m)) continue;
        this.remove(m.c, m.m);
        m.d = 1;
        changed = true;
      }
      if (changed) this.db.prepare('UPDATE wants SET messages = ? WHERE id = ?').run(JSON.stringify(msgs), w.id);
      return changed;
    },

    /**
     * An answered «мяу» sticker leaves the chat a minute later («✅ Спасибо, …» is seen, then the chat is clean).
     * Only sticker copies: old photo «мяу» stay. Telegram lets a bot delete its own messages for 48 hours.
     */
    clearAnsweredWants(now = Date.now()) {
      const rows = this.db.prepare(`SELECT id, chat_id, messages FROM wants WHERE status = 'done' AND closed_at BETWEEN ? AND ? AND messages LIKE '%"s":1%'`)
        .all(now - DELETABLE, now - CLEAR_AFTER);
      for (const w of rows) this.removeWant(w, (m) => !m.s);
    },

    /** Called every minute for each live cat: sleep, wants, mischief, gifts. */
    lifeTick(chat, pet, now, hourLocal) {
      const daytime = hourLocal >= 9 && hourLocal < 23;
      const open = this.openWant(chat.chat_id);

      // --- age: weekly growth, new habits and games
      const before = JSON.stringify(pet.counters);
      this.grow(pet, now);
      this.announceUnlocks(pet, now);
      if (JSON.stringify(pet.counters) !== before || pet.stage !== this.loadPet(chat.chat_id)?.stage) this.savePet(pet);

      // --- habits with a schedule: morning alarm, evening zoomies (once a day each)
      const today = dayKey(now);
      const c = pet.counters;
      if (!open && hourLocal === 9 && c.alarmDay !== today && this.hasHabit(pet, 'alarm', now) && this.wantsLeft(chat.chat_id, now) > 0) {
        c.alarmDay = today;
        if (now < pet.sleep_until) pet.sleep_until = now; // the alarm clock wakes up first
        pet.next_want_at = now + (240 + this.rnd() * 60) * MIN; // this is the breakfast «мяу»
        this.savePet(pet);
        this.spawnWant(pet, 'food', now, [voice.ALARM]);
        return;
      }
      if (!open && hourLocal === 22 && c.zoomDay !== today && now >= pet.sleep_until && this.hasHabit(pet, 'zoomies', now) && this.wantsLeft(chat.chat_id, now) > 0) {
        c.zoomDay = today;
        pet.next_want_at = Math.max(pet.next_want_at, now + 240 * MIN);
        this.savePet(pet);
        this.spawnWant(pet, 'play', now, [voice.ZOOMIES]);
        return;
      }
      const asleep = now < pet.sleep_until;

      // --- a sleepy cat wakes up rested and shares it: +energy for everyone's taps, once per nap
      if (!asleep && pet.sleep_until && c.wokeAt !== pet.sleep_until && this.trait(pet, 'sleepy')) {
        c.wokeAt = pet.sleep_until;
        this.boostTapEnergy(pet, TRAIT_PERKS.sleepyEnergy, now);
        this.savePet(pet);
      }

      // --- sleep: cats nap a lot, mostly at night
      if (!asleep && !open && now - pet.sleep_until > 45 * MIN) {
        const night = hourLocal >= 1 && hourLocal < 8;
        let p = night ? 0.03 : 0.0025;
        if (pet.energy < 40) p *= 3;
        if (this.trait(pet, 'sleepy')) p *= 1.6;
        if (this.rnd() < p) {
          let dur;
          if (night) {
            const hoursTo8 = (8 - hourLocal + 24) % 24;
            dur = hoursTo8 * HOUR - (now % HOUR) + this.rnd() * HOUR;
          } else dur = (40 + this.rnd() * 110) * MIN * (this.trait(pet, 'sleepy') ? 1.3 : 1);
          pet.sleep_until = now + dur;
          this.savePet(pet); // naps are quiet: the app shows where she sleeps, the chat isn't pinged
          return;
        }
      }
      if (asleep || !daytime) return;

      // --- «мяу»: the cat asks for something
      if (!open && now >= pet.next_want_at) {
        // first want after a quiet night/creation shouldn't fire the very same minute for every chat
        if (pet.next_want_at === 0) { pet.next_want_at = now + this.rnd() * 30 * MIN; this.savePet(pet); return; }
        // ≤ WANTS_PER_DAY a day, 4–5 h apart: breakfast, a game or cuddles, dinner
        const wantsToday = this.db.prepare('SELECT COUNT(*) n FROM wants WHERE chat_id = ? AND created_at > ?').get(chat.chat_id, now - 14 * HOUR).n;
        // the morning's first «мяу» comes at a random time, not at 9:00 sharp in every chat
        if (!wantsToday && hourLocal === 9 && now - pet.next_want_at > HOUR) { pet.next_want_at = now + this.rnd() * 75 * MIN; this.savePet(pet); return; }
        if (wantsToday < WANTS_PER_DAY) {
          let kind = this.chooseWant(pet);
          if (wantsToday !== 1) kind = 'food'; // feeding twice a day is the backbone
          else if (this.litterDue(pet, now)) kind = 'litter'; // the midday «мяу» is the tray's, once it's been used 3 times
          else if (kind === 'food' && pet.hunger >= 40) kind = 'play';
          this.spawnWant(pet, kind, now);
        }
        let gap = (240 + this.rnd() * 60) * MIN;
        if (this.trait(pet, 'aloof')) gap *= 1.15;
        if (this.trait(pet, 'chatty')) gap *= 0.9;
        pet.next_want_at = now + gap;
        this.savePet(pet);
        return;
      }

      // --- mischief when bored or offended
      if (!open && this.hasHabit(pet, 'mischief', now) && (pet.mood < 40 || now < pet.offended_until) && now - pet.last_mischief > 5 * HOUR) {
        let p = 1 / 45;
        if (this.trait(pet, 'naughty')) p *= 2;
        if (this.has(pet, 'tree')) p *= 0.3;
        if (this.rnd() < p && this.canPost(chat.chat_id, 'extra', now)) { this.mischief(chat, pet, now); return; }
      }

      // --- gifts when happy
      if (this.hasHabit(pet, 'gifts', now) && pet.mood > 80 && now - pet.last_gift > 8 * HOUR && this.rnd() < 1 / 120 && this.canPost(chat.chat_id, 'extra', now)) this.gift(chat, pet, now);
    },

    mischief(chat, pet, now) {
      const members = this.activeMembers(chat.chat_id);
      const who = members.length ? pick(members, this.rnd).name : 'кого-то';
      const options = [
        { t: `☕ ${pet.name} медленно, глядя в глаза, столкнул{|а} со стола кружку. ${who}, это была твоя.`, coins: 10 },
        { t: `🔌 ${pet.name} перегрыз{|ла} провод от зарядки. ${who}, сочувствуем.`, coins: 10 },
        { t: `🥣 ${pet.name} опрокинул{|а} миску и {разнёс|разнесла} корм по всей кухне.`, coins: 5 },
        { t: `🪴 ${pet.name} выкопал{|а} цветок из горшка. Земля везде.`, coins: 5 },
        { t: `🧻 ${pet.name} размотал{|а} весь рулон туалетной бумаги. Гордится.`, coins: 5 },
      ];
      if (!this.has(pet, 'scratcher') && !this.has(pet, 'tree')) options.push({ t: `🛋 ${pet.name} подрал{|а} диван. Когтеточки-то нет!`, coins: 15 });
      if (pet.clean < 40) options.push({ t: `🩴 ${pet.name} сходил{|а} в тапки. ${who}, в твои. Надо было убирать лоток 😾`, coins: 0 });
      const m = pick(options, this.rnd);
      const loss = Math.min(pet.coins, m.coins);
      pet.coins -= loss;
      pet.last_mischief = now;
      pet.mischiefs = (pet.mischiefs || 0) + 1;
      let found = '';
      if (this.trait(pet, 'naughty') && pet.mischiefs % TRAIT_PERKS.naughtyEvery === 0) {
        if (this.rnd() < 0.5) {
          const [lo, hi] = TRAIT_PERKS.naughtyCoins;
          const add = lo + Math.floor(this.rnd() * (hi - lo + 1));
          pet.coins += add;
          found = `\nЗато под диваном нашлось +${add} 🪙`;
        } else { this.grant(pet, 'mouse'); found = '\nЗато под диваном нашлась 🐭 мышка-погремушка!'; }
      }
      this.savePet(pet);
      this.notify(chat.chat_id, `${m.t}\n«${voice.own('mischief', pet, this.rnd)}»${loss ? `\n\nРемонт: −${loss} 🪙 из копилки` : ''}${found ? (loss ? '' : '\n') + found : ''}\n\n{Ему|Ей} скучно или обидно. Поиграйте и погладьте {его|её}.`, { button: 'Помириться', pet, moment: { kind: 'mischief' } });
    },

    gift(chat, pet, now) {
      const members = this.activeMembers(chat.chat_id);
      if (!members.length) return;
      // weighted by how much the cat loves each person
      const total = members.reduce((a, m) => a + Math.max(1, m.affinity), 0);
      let r = this.rnd() * total;
      let to = members[0];
      for (const m of members) { r -= Math.max(1, m.affinity); if (r <= 0) { to = m; break; } }
      let extra = '';
      if (this.rnd() < 0.1) { this.grant(pet, 'mouse'); extra = '\nА ещё нашлась новая 🐭 мышка-погремушка!'; }
      pet.coins += 10;
      pet.last_gift = now;
      this.surprise(pet, now);
      this.savePet(pet);
      this.addAffinity(chat.chat_id, to.user_id, 3);
      const what = pick(GIFTS, this.rnd);
      // the button: first name, the thing without its story («🎁 Маша, это тебе: 🧦 носок»)
      const button = eventButton(`🎁 ${to.name.split(' ')[0]}, это тебе: ${what.replace(/\s*[(,].*$/, '')}`);
      this.notify(chat.chat_id, `🎁 ${pet.name} {принёс|принесла} подарок! ${to.name}, это тебе: ${what}.\n«${voice.own('gift', pet, this.rnd)}»\n\nЭто знак большой любви 💞 (+10 🪙)${extra}`, { pet, moment: { kind: 'gift' }, stickerButton: button });
    },

    /** May the cat answer someone in the chat now? One pause for every kind of answer, and a daily cap. Takes the slot. */
    takeChatReply(pet, now = Date.now()) {
      const c = pet.counters;
      const today = dayKey(now);
      if (c.replyDay !== today) { c.replyDay = today; c.replyN = 0; }
      if (now - (c.chatReplyAt || 0) < CHAT_REPLY_GAP || c.replyN >= CHAT_REPLIES_PER_DAY) return false;
      c.chatReplyAt = now;
      c.replyN += 1;
      this.savePet(pet);
      return true;
    },

    /** Group messages: «кис-кис», «мяу», the cat's name; chatter lifts her mood a little. */
    onChatMessage(chatId, msg = {}) {
      const chat = this.getChat(chatId);
      if (!chat) return;
      const now = Date.now();
      const hour = Math.floor(now / HOUR);
      let bonus = chat.chatter_hour === hour ? chat.chatter_bonus : 0;
      const pet = this.getPet(chatId);
      if (bonus < 10) {
        bonus += 0.5;
        this.db.prepare('UPDATE chats SET chatter_hour = ?, chatter_bonus = ? WHERE chat_id = ?').run(hour, bonus, chatId);
        if (pet?.status === 'alive') { pet.mood = clamp(pet.mood + 0.5); this.savePet(pet); }
      }
      if (pet?.status !== 'alive' || !msg.text) return;
      const text = msg.text.toLowerCase();
      const user = msg.from;
      const uname = user ? this.memberName(chatId, user.id) : 'кто-то';
      const asleep = now < pet.sleep_until;

      if (/(^|[^а-яё])(к[иы]с[ь]?[\s,-]*к[иы]с|кс[\s-]*кс)/.test(text)) {
        if (!this.takeChatReply(pet, now)) return;
        let t;
        if (asleep) t = `💤 ${pet.name} спит и только {повёл|повела} ухом`;
        else if (now < pet.offended_until) t = `😾 ${pet.name} услышал{|а}, но демонстративно отвернул{ся|ась}. Обижается.`;
        else {
          t = `${voice.variant(voice.KIS, { uname, name: pet.name }, this.rnd)}\n«${voice.own('kis', pet, this.rnd)}»`;
          pet.mood = clamp(pet.mood + 3);
          this.savePet(pet);
          if (user) this.addAffinity(chatId, user.id, 2);
        }
        this.notify(chatId, t, { replyTo: msg.message_id, moment: { kind: asleep ? 'sleep' : now < pet.offended_until ? 'ignored' : 'call' } });
        return;
      }
      if (/^\s*м+я+у+/.test(text)) {
        const chance = this.trait(pet, 'chatty') ? 0.8 : 0.35;
        if (asleep || this.rnd() > chance || !this.takeChatReply(pet, now)) return;
        const back = this.rnd() < 0.5 ? voice.own('meow', pet, this.rnd) : voice.variant(voice.MEOW_BACK, {}, this.rnd);
        this.notify(chatId, back, { replyTo: msg.message_id, moment: { kind: 'call' } });
        return;
      }
      // someone answered the cat's own message
      if (this.isReplyToCat(chatId, pet, msg.reply_to_message)) {
        if (!this.takeChatReply(pet, now)) return;
        const answer = asleep ? `💤 ${pet.name} спит и только {повёл|повела} ухом`
          : this.rnd() < 0.5 ? voice.own('reply', pet, this.rnd) : voice.variant(voice.REPLY, {}, this.rnd);
        this.notify(chatId, answer, { replyTo: msg.message_id, moment: { kind: asleep ? 'sleep' : 'call' } });
        return;
      }
      // habit: walks over the keyboard and «types» into the chat
      if (!asleep && this.hasHabit(pet, 'keyboard', now) && now - (pet.counters.kbAt || 0) > 4 * HOUR && this.rnd() < 0.04 && this.canPost(chatId, 'extra', now)) {
        pet.counters.kbAt = now;
        this.savePet(pet);
        const keys = 'фывапролджэйцукенгшщзхъячсмитьбю';
        const junk = Array.from({ length: 8 + Math.floor(this.rnd() * 14) }, () => keys[Math.floor(this.rnd() * keys.length)]).join('');
        this.notify(chatId, `${junk}

🐾 (${pet.name} прош{ёлся|лась} по клавиатуре)`, { replyTo: msg.message_id, kind: 'extra', moment: { kind: 'keyboard' } });
        return;
      }
      const name = pet.name.toLowerCase();
      if (name.length >= 3 && text.includes(name.slice(0, Math.max(3, name.length - 1))) && now - chat.last_react > NAME_REACT_GAP) {
        this.db.prepare('UPDATE chats SET last_react = ? WHERE chat_id = ?').run(now, chatId);
        this.react(chatId, msg.message_id, asleep ? '😴' : pick(['❤', '😍', '👀', '🥰'], this.rnd));
      }
    },
  });
}

