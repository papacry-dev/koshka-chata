# Добавить привычку

1. `public/shared.js`, `HABITS`: `{ id, day, emoji, name }`. Список держи отсортированным по `day`.
   Говорит о чате: добавь `pair`, текст для пары «на двоих» (чата у неё нет, «мяу» приходит в личку). Его берёт `habitName`.
2. Поведение: там, где оно случается, `this.hasHabit(pet, '<id>', now)`. Обычно `lifeTick` (по расписанию
   или случаю) или `onChatMessage` (реакция на чат) в `src/life.js`. Без этого привычка только строчка в списке.
3. Пишет в чат: сначала `this.canPost(chatId, 'extra', now)` (для «мяу» `this.wantsLeft(chatId, now) > 0`: оно живёт
   в игре, даже если админ сделал кошку тише), потом отметка «уже было» в `pet.counters`, `savePet` и
   `notify`/`spawnWant`. Своего лимита привычка не получает.

Объявление «Новая привычка» и карточка в приложении появятся сами.

## Проверка
`npm run check`, затем тест в `test/game.test.js` (свой id и день вместо `keyboard`, 20):
```js
test('new habit: appears on its day', () => {
  const { game, mk } = setup();
  const pet = mk(-1);
  const born = pet.hatched_at;
  assert.equal(game.hasHabit(pet, 'keyboard', born + 19 * DAY), false);
  assert.equal(game.hasHabit(pet, 'keyboard', born + 20 * DAY), true);
});
```
Само поведение проверяй отдельным тестом: `game.rnd = () => 0`, нужный `hourLocal` в `lifeTick`, смотри `sent`.
