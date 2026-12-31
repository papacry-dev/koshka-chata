# Добавить вид «мяу»

1. `public/shared.js`, `WANTS`: ключ с `emoji`, `button`, `need` (сколько разных людей), `ttl` (минут),
   `done`, `texts` (с формами рода).
2. `src/life.js`: тот же ключ в `DONE_TEXT` и `FAIL_TEXT`. Без них падает тик.
3. `src/life.js`, `chooseWant`: вес в `weights`, иначе кошка никогда не попросит. Если зависит от возраста,
   то `this.hasHabit(pet, '…') ? вес : 0`.
4. `src/life.js`, `respondWant`: эффект в `switch` (что меняется у кошки). Если то же делается кнопкой в
   приложении, ещё пара в `wantFor` в `act()` (`src/game.js`). Если отвечать надо мини-игрой, как на `play`:
   `game: true` в `WANTS`, тогда кнопка в чате откроет «Игры», а отклик даст доигранная игра (`gameAnswersWant`).

Лимит остаётся прежним: новый вид делит те же 3 «мяу» в сутки. Первый и третий раз за день `lifeTick` отдаёт
еде, поэтому новый вид выпадает в основном во втором.

## Проверка
`npm run check`, затем тест в конец `test/game.test.js` (подставь свой ключ вместо `door`):
```js
test('new want: asked, answered, ignored', () => {
  const { game, mk } = setup();
  mk(-1);
  const w = game.spawnWant(game.getPet(-1), 'door');
  assert.doesNotMatch(w.text, /[{}]/);
  assert.equal(game.respondWant(-1, 2, w.id).done, true); // need > 1: ответить несколькими людьми
  game.spawnWant(game.getPet(-1), 'door');
  game.expireWants(Date.now() + 2 * HOUR);
  assert.equal(game.openWant(-1), null);
});
```
Вживую, при запущенном `PORT=8094 scripts/dev.sh` и принятой кошке (команды в скилле `cat-change`):
```bash
curl -s -H 'x-dev-user: 1:A' -d '{"chat":-100500,"kind":"door"}' http://localhost:8094/api/dev/meow
```
После 3 «мяу» за сутки новое не появится: перезапусти `scripts/dev.sh` (база будет свежая).
