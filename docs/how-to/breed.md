# Добавить породу

1. `public/shared.js`, `BREEDS`: ключ с `tier` (`rare`, `veryrare`, `legendary`), `name`, `gen`
   (для «Метис …а»), `look` и, если крупная, `big`.
2. `look`: для каждого признака список допустимых значений из `LOOK` (`fur` может быть любым `#rrggbb`).
   Признак, которого нет, выпадет случайно.
3. Новый рисунок (форма ушей, узор), которого нет в `LOOK`: добавь значение в `LOOK` и `LOOK_LABELS`,
   нарисуй в `public/cat-live.js`. Оно станет доступно и в конструкторе.

Шанс задаёт класс (`BREED_TIERS`), а не порода: новая порода делит шанс класса с соседями. Шансы без
автора не менять.

## Проверка
`npm run check`, затем тест в `test/game.test.js` (свой ключ вместо `bengal`):
```js
test('new breed: rolls within its own look', async () => {
  const { BREEDS, breedInfo, rollBreed } = await import('../public/shared.js');
  assert.equal(breedInfo('bengal').title, BREEDS.bengal.name);
  for (let i = 0; i < 20000; i++) {
    const r = rollBreed();
    if (r.breed !== 'bengal') continue;
    for (const [k, opts] of Object.entries(BREEDS.bengal.look)) assert.ok(opts.includes(r.look[k]), k);
    return;
  }
  assert.fail('never rolled');
});
```
Глазами: в DEV открой коробку и жми «другая кошечка», пока не выпадет, или временно подставь породу локально.
