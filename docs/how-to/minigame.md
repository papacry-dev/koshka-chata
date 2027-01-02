# Добавить мини-игру

1. `public/shared.js`, `GAMES`: ключ с `name`, `emoji`, `desc`, `stat` (`agility` или `strength`),
   `day`, `par` (результат «на отлично»), `max` и `minSec` или `perSec` (защита от накрутки).
2. `public/games.js`: функция `myGame(g)`, возвращает `{ preview(), start() }`, в конце зовёт
   `g.finish(score)`. Образец: `catchGame`. Доступны `g.ctx`, `g.W`, `g.H`, `g.canvas`, `g.face`
   (мордочка этой кошки), `g.hudL`, `g.hudR`; цикл останавливай по `g.isStopped()`.
3. `public/games.js`, `runGame`: добавить в карту `draw0`. Без этого молча запустится «Рыбный дождь».

Другой путь: игра своим модулем (`public/play/<id>.js`, как вышедшие из «🧪 Лаборатории» «Котопад», «Котики
на пледе», «Кошачий паровозик»). Модуль отдаёт `def`, `sfx` и `play(g)`, а в `public/games.js` его путь пишут в
`GAME_MODULES` вместо `draw0`. Модуль грузится, только когда игру открыли, и свои звуки приносит сам.

Карточка в приложении, турнир, награды и объявление об открытии появятся сами. Турнир суммирует очки всех
игр, поэтому держи `par`/`max` того же порядка, что у соседей. Если очки игры другого размера, задай `scale`:
в турнир, монеты, мурры и опыт идёт `очки / scale`, но не больше `GAME_POINTS_MAX` (`gamePoints` в `shared.js`).
Рекорды остаются в очках самой игры.

## Проверка
`npm run check`, затем тест в `test/game.test.js` (свой ключ вместо `mygame`):
```js
test('new game: locked while young, then scores', () => {
  const { game, mk } = setup();
  const pet = mk(-1);
  assert.throws(() => game.startGame(-1, 1, 'mygame'), /мал/); // убрать, если day = 0
  game.db.prepare('UPDATE pets SET hatched_at = ? WHERE id = ?').run(Date.now() - 60 * DAY, pet.id);
  const { sid } = game.startGame(-1, 1, 'mygame');
  game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 30e3, sid);
  assert.equal(game.finishGame(1, sid, 500).score, 500);
});
```
Убрать игру из меню: `retired: true` в её `GAMES` (ключ не удалять, он записан в базе). Списки и меню идут по
`PLAY_GAMES`, поиск по id по `GAMES`.

Сыграть руками в DEV: кнопка 🧪, «+30 дней», вкладка «Игры». Проверь пальцем на узком экране.
