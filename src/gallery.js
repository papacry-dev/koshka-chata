// Галерея кошки: картины по возрастам (дата — день роста, наряд — какой был в тот день)
// и портреты людей с наградами за заботу. Считается по таблице actions этой кошки.
import { DAY } from './config.js';
import { fail } from './util.js';
import { STAGES, GROW_DAYS, g } from '../public/shared.js';

// Названия наград без рода человека: мы не знаем, кто он.
export const AWARDS = [
  { kind: 'feed', emoji: '🍗', title: 'Повар', unit: 'кормёжек' },
  { kind: 'pet', emoji: '🤲', title: 'Мастер почёсываний', unit: 'поглаживаний' },
  { kind: 'play', emoji: '🧶', title: 'Мастер игр', unit: 'игр' },
  { kind: 'want', emoji: '🔔', title: 'Слышит каждое «мяу»', unit: 'откликов на «мяу»' },
  { kind: 'litter', emoji: '🧹', title: 'Хранитель лотка', unit: 'уборок' },
  { kind: 'heal', emoji: '💊', title: 'Доктор', unit: 'лекарств' },
  { kind: 'game', emoji: '🎮', title: 'Звезда мини-игр', unit: 'мини-игр' },
];
const HEART = { kind: 'heart', emoji: '👑', title: 'Сердце дома', unit: 'дел для {кота|кошки}' };
const COUNTED = ['warm', ...AWARDS.map((a) => a.kind)];
const PEOPLE_MAX = 12;
const WALL = ['heart', 'feed', 'pet']; // centre, left, right
const MEDALS = ['game', 'want', 'play', 'litter']; // the four panels under the wall, left to right (designer idea 36, 2.01)
const PHOTO_MAX = 60000; // characters of the data: URL; a request body is at most 64 KB
const PHOTO_GAP = 15e3;
const POST_GAP = 20e3; // only against a double tap: the owner wants no other limit (2026-12-29)

/** When the cat reached a stage: stages follow the weekly growth days. */
export const stageAt = (pet, stage) => pet.hatched_at + STAGES[stage].grow * GROW_DAYS * DAY;

export function installGallery(Game) {
  Object.assign(Game.prototype, {
    gallery(chatId, userId, { period = 'all' } = {}, now = Date.now()) {
      const pet = this.getPet(chatId);
      if (!pet || pet.status !== 'alive') fail('Галерея откроется, когда котёнок выйдет из коробки');
      const since = period === 'week' ? now - 7 * DAY : 0;
      const rows = this.db.prepare(`SELECT a.user_id, a.kind, COUNT(*) AS n, MAX(m.name) AS name
        FROM actions a LEFT JOIN members m ON m.chat_id = ? AND m.user_id = a.user_id
        WHERE a.pet_id = ? AND a.created_at >= ? AND a.kind IN (${COUNTED.map(() => '?').join(', ')})
        GROUP BY a.user_id, a.kind`).all(chatId, pet.id, since, ...COUNTED);
      const byId = new Map();
      for (const r of rows) {
        const p = byId.get(r.user_id) ?? { user_id: r.user_id, name: r.name || 'Кто-то', counts: {}, total: 0, awards: [] };
        p.counts[r.kind] = r.n;
        p.total += r.n;
        byId.set(r.user_id, p);
      }
      const people = [...byId.values()].sort((a, b) => b.total - a.total || a.user_id - b.user_id);
      const line = (award, p, n) => g(pet.gender, `${p.name} · ${award.unit}: ${n}`);
      for (const a of AWARDS) {
        const best = people.reduce((top, p) => ((p.counts[a.kind] || 0) > (top?.counts[a.kind] || 0) ? p : top), null);
        if (best) best.awards.push({ kind: a.kind, emoji: a.emoji, title: a.title, line: line(a, best, best.counts[a.kind]) });
      }
      if (people[0]?.total > 0) people[0].awards.unshift({ kind: HEART.kind, emoji: HEART.emoji, title: HEART.title, line: line(HEART, people[0], people[0].total) });
      // Always three frames on the wall, also for a kitten for two: the heart of the home, who feeds, who strokes.
      // One person may hang in two frames. An empty frame waits for its first carer.
      const shown = WALL.map((kind) => {
        const p = people.find((x) => x.awards.some((w) => w.kind === kind));
        const meta = kind === 'heart' ? HEART : AWARDS.find((x) => x.kind === kind);
        if (!p) return { user_id: null, name: null, award: { kind, emoji: meta.emoji, title: meta.title, line: 'Пока никто' } };
        return { ...pick(p), award: p.awards.find((w) => w.kind === kind) };
      });
      const album = pet.counters.album || {};
      const photos = [];
      for (let s = 1; s <= pet.stage; s++) {
        photos.push({
          stage: s,
          at: stageAt(pet, s),
          title: g(pet.gender, `${STAGES[s].name} ${pet.name}`),
          // a stage the album missed (cats older than the gallery) shows the cat in today's clothes, never bare
          equipped: album[s]?.equipped ?? pet.equipped ?? {},
        });
      }
      return {
        period: period === 'week' ? 'week' : 'all',
        photos,
        portraits: shown,
        // who holds each medal, also when they are not among the first twelve people
        medals: MEDALS.map((kind) => {
          const a = AWARDS.find((x) => x.kind === kind);
          const p = people.find((x) => x.awards.some((w) => w.kind === kind));
          return { kind, emoji: a.emoji, title: a.title, user_id: p?.user_id ?? null, name: p?.name ?? null, n: p?.counts[kind] || 0 };
        }),
        people: people.slice(0, PEOPLE_MAX).map((p) => ({ ...pick(p), counts: p.counts, total: p.total, awards: p.awards })),
        units: Object.fromEntries([HEART, ...AWARDS].map((a) => [a.kind, { emoji: a.emoji, unit: g(pet.gender, a.unit) }])),
      };
    },

    /** The heart of the home (the centre of the wall, all time) may name the house; not for a kitten for two. */
    canNameHouse(chatId, userId) {
      if (!userId || this.isPair(chatId)) return false;
      const pet = this.getPet(chatId);
      if (!pet || pet.status !== 'alive') return false;
      return this.gallery(chatId, userId).portraits[0]?.user_id === userId;
    },
    /** «Дом «…»»: 2–24 letters, no links or @names (it is shown to other chats in the top). '' or null removes it. */
    setHouseName(chatId, userId, name) {
      if (!this.canNameHouse(chatId, userId)) fail('Назвать дом может только сердце дома — тот, кто в центре галереи');
      const clean = String(name ?? '').replace(/[\u0000-\u001f<>]/g, '').replace(/\s+/g, ' ').trim();
      if (clean && (clean.length < 2 || [...clean].length > 24)) fail('Название — от 2 до 24 букв');
      if (/https?:|www\.|t\.me|@\w|\.(ru|com|org|me|io)\b/i.test(clean)) fail('Без ссылок и @имён');
      this.db.prepare('UPDATE chats SET house = ? WHERE chat_id = ?').run(clean || null, chatId);
      return { ok: true, house: clean || null };
    },

    /** Only someone hanging on this chat's wall (all time or this week) may put their own photo into the frame. */
    onWall(chatId, userId) {
      return ['all', 'week'].some((period) => this.gallery(chatId, userId, { period }).portraits.some((p) => p.user_id === userId));
    },
    portraitPhoto(userId) {
      return this.db.prepare('SELECT image FROM portrait_photos WHERE user_id = ?').get(userId)?.image || null;
    },
    /** image: a small JPEG as a data: URL (the app shrinks the photo before sending). null puts the Telegram photo back. */
    setPortraitPhoto(chatId, userId, image, now = Date.now()) {
      if (!this.onWall(chatId, userId)) fail('Своё фото можно поставить, когда ваш портрет появится на стене');
      if (image == null) { this.db.prepare('DELETE FROM portrait_photos WHERE user_id = ?').run(userId); return { ok: true }; }
      const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(String(image));
      if (!m || image.length > PHOTO_MAX) fail('Фото не подошло: нужна картинка поменьше');
      const bytes = Buffer.from(m[1], 'base64');
      if (bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) fail('Это не фото');
      const last = this.db.prepare('SELECT updated_at FROM portrait_photos WHERE user_id = ?').get(userId)?.updated_at;
      if (last != null && now - last < PHOTO_GAP) fail('Подождите немного перед следующим фото');
      this.db.prepare(`INSERT INTO portrait_photos (user_id, image, updated_at) VALUES (?, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET image = excluded.image, updated_at = excluded.updated_at`).run(userId, image, now);
      return { ok: true };
    },

    /** «Поделиться в группе» from an open portrait: who hangs in that frame (heart · feed · pet), and is it not a double tap? */
    /** toGroup: the bot posts into the group; false: the player sends it to a chat of their choice (a pair has no group). */
    galleryPostCheck(chatId, now = Date.now(), { kind = 'heart', period = 'all', toGroup = true } = {}) {
      if (toGroup && this.isPair(chatId)) fail('У котёнка на двоих нет группы — поделитесь картиной');
      const pet = this.getPet(chatId);
      if (!pet || pet.status !== 'alive') fail('Нет кошки');
      const left = (pet.counters.galleryPostAt || 0) + POST_GAP - now;
      if (left > 0) fail('Уже отправляется, секунду');
      if (!WALL.includes(kind)) fail('Нет такого портрета');
      const portrait = this.gallery(chatId, null, { period }).portraits.find((p) => p.award.kind === kind);
      if (!portrait?.user_id) fail('В этой раме пока никого нет');
      return { pet, portrait, heart: portrait };
    },
    galleryPosted(chatId, now = Date.now()) {
      const pet = this.getPet(chatId);
      pet.counters.galleryPostAt = now;
      this.savePet(pet);
    },

    /** Remember how the cat looked on the day it reached a stage: the gallery shows that picture. */
    albumShot(pet) {
      const album = (pet.counters.album ??= {});
      album[pet.stage] = { equipped: JSON.parse(JSON.stringify(pet.equipped || {})) };
    },
  });
}

const pick = (p) => ({ user_id: p.user_id, name: p.name });
