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
        people: people.slice(0, PEOPLE_MAX).map((p) => ({ ...pick(p), counts: p.counts, total: p.total, awards: p.awards })),
        units: Object.fromEntries([HEART, ...AWARDS].map((a) => [a.kind, { emoji: a.emoji, unit: g(pet.gender, a.unit) }])),
      };
    },

    /** Remember how the cat looked on the day it reached a stage: the gallery shows that picture. */
    albumShot(pet) {
      const album = (pet.counters.album ??= {});
      album[pet.stage] = { equipped: JSON.parse(JSON.stringify(pet.equipped || {})) };
    },
  });
}

const pick = (p) => ({ user_id: p.user_id, name: p.name });
