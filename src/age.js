// Возраст: «день роста» каждые GROW_DAYS дней, стадии по возрасту, привычки, которые появляются со временем.
import { DAY } from './config.js';
import * as voice from './voice.js';
import { STAGES, BRANCHES, HABITS, GAMES, ITEMS, GROW_DAYS, stageForGrowth, g, habitName } from '../public/shared.js';
import { eventButton } from './life.js';

const START_SIZE = 10; // см
// [для группы, для пары «на двоих»] там, где группе говорится о чате: у пары его нет
const FORTUNES = [
  ['Сегодня кто-то в чате найдёт то, что давно потерял (под диваном).', 'Сегодня кто-то из вас найдёт то, что давно потерял (под диваном).'],
  'День удачный для вкусняшек. Особенно для моих.',
  'Тот, кто первым откликнется на «мяу», будет счастлив до вечера.', 'Звёзды говорят: пора убрать лоток.',
  'Сегодня не время для резких движений. Время для сна.',
  ['Кто-то напишет в чат то, что всех рассмешит.', 'Кто-то из вас напишет то, что рассмешит обоих.'],
  'Вас ждёт приятный сюрприз. Возможно, в тапке.',
  ['Хороший день, чтобы обыграть соседний чат в турнире.', 'Хороший день, чтобы обыграть соседнюю пару в турнире.'],
];

export function installAge(Game) {
  Object.assign(Game.prototype, {
    ageDays(pet, now = Date.now()) {
      if (!pet?.hatched_at) return 0;
      return Math.max(0, (now - pet.hatched_at) / DAY);
    },
    hasHabit(pet, id, now = Date.now()) {
      const h = HABITS.find((x) => x.id === id);
      return !!h && this.ageDays(pet, now) >= h.day;
    },
    gameUnlocked(pet, game, now = Date.now()) {
      return this.ageDays(pet, now) >= (GAMES[game]?.day ?? Infinity);
    },

    /** Weekly growth: size grows (more with good care), the stage follows the age. */
    grow(pet, now = Date.now()) {
      if (pet.status !== 'alive' || !pet.hatched_at) return false;
      const periods = Math.floor(this.ageDays(pet, now) / GROW_DAYS);
      const c = pet.counters;
      c.grown ??= 0;
      c.size ??= START_SIZE;
      if (c.grown >= periods) return false;
      const startedAt = c.grown;
      while (c.grown < periods) {
        c.grown += 1;
        const care = c.wk_h > 0 ? c.wk_sum / c.wk_h : 60; // 0..100: average of mood, health, hunger during the week
        const base = c.grown <= 3 ? 4 : c.grown <= 8 ? 2 : 0.4;
        const cm = Math.round(base * (0.5 + care / 100) * 10) / 10;
        c.size = Math.round((c.size + cm) * 10) / 10;
        c.wk_sum = 0; c.wk_h = 0;
        const oldStage = pet.stage;
        pet.stage = Math.max(pet.stage, stageForGrowth(c.grown));
        let t = `${voice.variant(voice.GROWTH_HEAD, { name: pet.name, cm }, this.rnd)}\n«${voice.own('growth', pet, this.rnd)}»\n\nУже ${c.grown * GROW_DAYS} дн., теперь ${c.size} см.`;
        t += care >= 70 ? ' Отличный уход, растёт крепк{им|ой} 💪' : care >= 45 ? '' : ' Забота ускорит рост 🌱';
        if (pet.stage !== oldStage) {
          this.albumShot(pet); // the gallery picture of this stage
          t += `\n\n🎉 Теперь {он|она} — ${STAGES[pet.stage].name.toLowerCase()}!`;
          if (pet.stage === 2 && !pet.branch) {
            pet.branch = this.pickBranch(pet);
            const b = BRANCHES[pet.branch];
            if (pet.branch) t += ` По характеру — ${b.emoji} ${b.name} (${b.desc.toLowerCase()}).`;
          }
        }
        const dayNow = c.grown * GROW_DAYS;
        c.seenDay = Math.max(c.seenDay || 0, dayNow); // the weekly message already lists what opened this week
        const prevDay = dayNow - GROW_DAYS;
        const habits = HABITS.filter((h) => h.day > prevDay && h.day <= dayNow);
        const games = Object.values(GAMES).filter((gm) => gm.day > prevDay && gm.day <= dayNow);
        if (habits.length) t += `\n\n✨ Новые привычки:\n${habits.map((h) => `${h.emoji} ${habitName(h, this.isPair(pet.chat_id))}`).join('\n')}`;
        if (games.length) t += `\n\n🎮 Открылась мини-игра: ${games.map((gm) => `${gm.emoji} ${gm.name}`).join(', ')}`;
        const items = Object.values(ITEMS).filter((it) => it.day > prevDay && it.day <= dayNow);
        if (items.length) t += `\n\n🛍 В магазине появилось: ${items.map((it) => `${it.emoji} ${it.name}`).join(', ')}`;
        if (c.grown > startedAt + 3) continue; // after a long downtime don't spam the chat with every missed week
        const news = pet.stage !== oldStage ? `🎉 ${pet.name} теперь ${STAGES[pet.stage].name.toLowerCase()}` : `📏 ${pet.name} подрос{|ла} на ${cm} см`;
        this.notify(pet.chat_id, g(pet.gender, t), { button: 'Посмотреть', kind: 'always', pet, moment: { kind: 'growth' }, stickerButton: eventButton(g(pet.gender, news), 'посмотреть') }); // once in 5 days
      }
      return true;
    },

    /** Habits and games unlocked between weekly growth days (e.g. day 3, 10) get their own little announcement. */
    announceUnlocks(pet, now = Date.now()) {
      const day = Math.floor(this.ageDays(pet, now));
      const c = pet.counters;
      c.seenDay ??= 0;
      if (day <= c.seenDay) return;
      const items = [
        ...HABITS.filter((h) => h.day > c.seenDay && h.day <= day && h.day % GROW_DAYS !== 0).map((h) => `✨ Новая привычка: ${h.emoji} ${habitName(h, this.isPair(pet.chat_id))}`),
        ...Object.values(GAMES).filter((gm) => gm.day > c.seenDay && gm.day <= day && gm.day % GROW_DAYS !== 0).map((gm) => `🎮 Открылась мини-игра: ${gm.emoji} ${gm.name}`),
      ];
      const newItems = Object.values(ITEMS).filter((it) => it.day > c.seenDay && it.day <= day && it.day % GROW_DAYS !== 0);
      if (newItems.length) items.push(`🛍 В магазине появилось: ${newItems.map((it) => `${it.emoji} ${it.name}`).join(', ')}`);
      if (items.length && !this.canPost(pet.chat_id, 'extra', now)) return; // no free post today — tell tomorrow
      c.seenDay = day;
      if (items.length) this.notify(pet.chat_id, g(pet.gender, `🐾 ${pet.name} взрослеет!\n\n${items.join('\n')}`), { button: 'Посмотреть', pet, moment: { kind: 'growth' }, stickerButton: eventButton(`🐾 ${pet.name} взрослеет`, 'посмотреть') });
    },

    fortune(pair = false) {
      const f = FORTUNES[Math.floor(this.rnd() * FORTUNES.length)];
      return Array.isArray(f) ? f[pair ? 1 : 0] : f;
    },

    ageInfo(pet, now = Date.now()) {
      const days = this.ageDays(pet, now);
      const c = pet.counters;
      const nextGrow = pet.hatched_at ? pet.hatched_at + (Math.floor(days / GROW_DAYS) + 1) * GROW_DAYS * DAY : null;
      return {
        days: Math.floor(days), size: c.size ?? START_SIZE, weeks: c.grown ?? 0,
        nextGrowAt: nextGrow, weekProgress: (days % GROW_DAYS) / GROW_DAYS,
        care: c.wk_h > 0 ? Math.round(c.wk_sum / c.wk_h) : null,
      };
    },
  });
}

