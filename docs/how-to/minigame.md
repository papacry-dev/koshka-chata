# Добавить мини-игру

1. `public/shared.js`, `GAMES`: ключ с `name`, `emoji`, `desc`, `stat` (`agility` или `strength`),
   `day`, `par` (результат «на отлично»), `max` и `minSec` или `perSec` (защита от накрутки).
2. `public/games.js`: функция `myGame(g)`, возвращает `{ preview(), start() }`, в конце зовёт
   `g.finish(score)`. Образец: `catchGame`. Доступны `g.ctx`, `g.W`, `g.H`, `g.canvas`, `g.face`
   (мордочка этой кошки), `g.hudL`, `g.hudR`; цикл останавливай по `g.isStopped()`.
3. `public/games.js`, `runGame`: добавить в карту `draw0`. Без этого молча запустится «Рыбный дождь».

Карточка в приложении, турнир, награды и объявление об открытии появятся сами. Турнир суммирует очки всех
игр, поэтому держи `par`/`max` того же порядка, что у соседей.

## Проверка
`npm run check`, затем тест в `test/game.test.js` (свой ключ вместо `memory`):
```js
test('new game: locked while young, then scores', () => {
  const { game, mk } = setup();
  const pet = mk(-1);
  assert.throws(() => game.startGame(-1, 1, 'memory'), /мал/); // убрать, если day = 0
  game.db.prepare('UPDATE pets SET hatched_at = ? WHERE id = ?').run(Date.now() - 60 * DAY, pet.id);
  const { sid } = game.startGame(-1, 1, 'memory');
  game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 30e3, sid);
  assert.equal(game.finishGame(1, sid, 500).score, 500);
});
```
Сыграть руками в DEV: кнопка 🧪, «+30 дней», вкладка «Игры». Проверь пальцем на узком экране.
