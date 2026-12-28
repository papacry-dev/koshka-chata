# Добавить вещь

`public/shared.js`, `ITEMS`: ключ с `kind`, `rarity`, `name`, `emoji`, `desc`, `price` (`coins` или `stars`;
без цены есть у всех), при желании `day` (с какого дня жизни в магазине).

| `kind` | обязательно | что ещё |
|---|---|---|
| `food` | `hunger` | `mood`, `health`, `energy`, `xp`, `pack`, `feast` применяются сами |
| `toy` | `mood`, `uses` (0 вечная) | `agility`, `strength` |
| `wear` | `slot`: `head`, `neck`, `face` | **нарисовать**: `case '<id>':` в `headItem`/`neckItem`/`faceItem` (`public/cat-live.js`) |

Гардероб V3 (960 вещей `<раздел>_<NN>_0<цвет>` и 50 игрушек `toy_NN`) не пишется в `ITEMS`: таблица для сервера
`src/wardrobe-v3-items.json` (`src/wardrobe-v3.js`), рисунок `public/wardrobe-v2/render.js`, примерочная `public/wardrobe-v2/shop.js`.
Продажу выключает `WARDROBE_V3=0`, выданные вещи при этом остаются.

Вещи-картинки (320 вещей `nb_<раздел>_<NN>` и 50 игрушек `nb_toy_<NN>`) стоят рядом с V3 в тех же разделах: таблица для сервера
`src/wardrobe-nb-items.json`, картинки, названия и место на кошке в `public/wardrobe-nb/` (`catalog.js`). Цена записана
в обоих файлах, `npm run check` сверяет их. В картинки для чата файл вставляет `src/picture.js`. Продажу выключает `WARDROBE_NB=0`.
| `tray` | `dirt` (меньше 1 пачкается реже) | |
| `boost` | `days` | эффект писать самому: `this.boostActive(pet, '<id>')`; `dirtMult` знает только `silica` |
| `home` | | эффект писать самому: `this.has(pet, '<id>')` в `applyDecay` или `mischief` |

Мебель, лотки и игрушки на сцене не рисуются, видны только в магазине. Цены и редкость согласуй с автором.

## Проверка
`npm run check`, затем тест в `test/game.test.js` (своя вещь за монеты вместо `bow`):
```js
test('new item: bought for coins and owned', () => {
  const { game, mk } = setup();
  const pet = mk(-1);
  pet.coins = 1000; game.savePet(pet);
  game.db.prepare('UPDATE pets SET hatched_at = ? WHERE id = ?').run(Date.now() - 60 * DAY, pet.id);
  game.buy(-1, 1, 'bow');
  assert.ok(game.getPet(-1).items.includes('bow')); // еда: inv, игрушка: toys
});
```
Для вещи за звёзды: `createPurchase` и `completePurchase`, пример в тесте «shop: …».
