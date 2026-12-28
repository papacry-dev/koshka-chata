# Добавить вещь

`public/shared.js`, `ITEMS`: ключ с `kind`, `rarity`, `name`, `emoji`, `desc`, `price` (`coins` или `stars`;
без цены есть у всех), при желании `day` (с какого дня жизни в магазине).

| `kind` | обязательно | что ещё |
|---|---|---|
| `food` | `hunger` | `mood`, `health`, `energy`, `xp`, `pack`, `feast` применяются сами |
| `toy` | `mood`, `uses` (0 вечная) | `agility`, `strength` |
| `wear` | `slot`: `head`, `neck`, `face` | **нарисовать**: `case '<id>':` в `headItem`/`neckItem`/`faceItem` (`public/cat-live.js`) |

Гардероб (960 вещей `w_<раздел>_<NN>_<цвет>`) не пишется в `ITEMS` руками: модель добавляется в
`public/wear/<раздел>.js` (контракт в шапке файла), цены по номеру модели в `PRICES` (`public/wardrobe.js`).
Посмотреть: `node scripts/wardrobe-preview.mjs <раздел>` → `shots/wardrobe-<раздел>.png`.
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
