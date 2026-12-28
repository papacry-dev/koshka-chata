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
const PORTRAITS = 3;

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
      const shown = [];
      if (people[0]?.total > 0) {
        const award = { kind: HEART.kind, emoji: HEART.emoji, title: HEART.title, line: line(HEART, people[0], people[0].total) };
        people[0].awards.push(award);
        shown.push({ ...pick(people[0]), award });
      }
      const leaders = [];
      for (const a of AWARDS) {
        const best = people.reduce((top, p) => ((p.counts[a.kind] || 0) > (top?.counts[a.kind] || 0) ? p : top), null);
        if (!best) continue;
        const n = best.counts[a.kind];
        const award = { kind: a.kind, emoji: a.emoji, title: a.title, line: line(a, best, n) };
        best.awards.push(award);
        leaders.push({ p: best, n, award });
      }
      // beside the heart: the biggest leaders among other people, one frame per person
      for (const { p, award } of leaders.sort((a, b) => b.n - a.n)) {
        if (shown.length >= PORTRAITS) break;
        if (shown.some((s) => s.user_id === p.user_id)) continue;
        shown.push({ ...pick(p), award });
      }
      const album = pet.counters.album || {};
      const photos = [];
      for (let s = 1; s <= pet.stage; s++) {
        photos.push({
          stage: s,
          at: stageAt(pet, s),
          title: g(pet.gender, `${STAGES[s].name} ${pet.name}`),
          // a stage the album missed (cats older than the gallery) shows the cat as it is, or without clothes
          equipped: album[s]?.equipped ?? (s === pet.stage ? pet.equipped : {}),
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
