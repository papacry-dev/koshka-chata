import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { clickRow, upgradeFx, upgradesSheet, needPurrs } from '../public/clicker.js';
import { CLICK_UPGRADES, TRAITS, g } from '../public/shared.js';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { IDLE_CAP } from '../src/clicker.js';
import { HOUR_MS } from '../src/util.js';

// «Улучшения чата» in numbers, like the shop: what an upgrade gives now → after buying one more level.
// The views are the server's own (state().clicker), so the numbers on the sheet are the game's numbers.
const T = Date.now();
function chat(purrs, levels = {}) {
  const game = new Game(openDb(':memory:'), { notify: () => {} });
  game.upsertChat(-1, 'Чат');
  for (const id of [1, 2]) game.touchMember(-1, { id, first_name: `U${id}` });
  game.createPet(-1, 1, { name: 'Луна', gender: 'f' });
  game.warmEgg(-1, 1); game.warmEgg(-1, 2);
  game.db.exec('DELETE FROM clicker; DELETE FROM clicker_users');
  game.saveClick({ ...game.clickRow(game.getPet(-1).id, T), purrs, total: 0, ...levels });
  return game;
}
const view = (game) => game.state(-1, 1).clicker;
/** What the player reads: no tags, a space the line does not break at is a space. */
const seen = (html) => [].concat(html).join(' · ').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
const bold = (chunks) => /<b>([^<]*)<\/b>/.exec(chunks[0])?.[1].replace(/\s/g, ' ');

test('each upgrade is one line of numbers: now → after buying', () => {
  const v = view(chat(90));
  assert.equal(seen(upgradeFx('paw', v)), '👆 +1 → +2 мурр за тап');
  assert.equal(seen(upgradeFx('stamina', v)), '300 → 400 тапов у каждого');
  assert.equal(seen(upgradeFx('motor', v)), '0 → 60 мурр в час без вас · копится до 3 ч');
  const w = view(chat(90, { paw: 5, stamina: 2, motor: 2 }));
  assert.equal(seen(upgradeFx('paw', w)), '👆 +6 → +7 мурр за тап');
  assert.equal(seen(upgradeFx('stamina', w)), '500 → 600 тапов у каждого');
  assert.equal(seen(upgradeFx('motor', w)), '120 → 180 мурр в час без вас · копится до 3 ч');
  assert.equal(bold(upgradeFx('paw', w)), '+7', 'the number after buying is the bold one');
});

test('the number after the arrow is what the server gives after buying', () => {
  for (const id of Object.keys(CLICK_UPGRADES)) {
    const game = chat(1e6, { paw: 3, stamina: 3, motor: 3 });
    const before = upgradeFx(id, view(game));
    const after = game.clickUpgrade(-1, 1, id, 3, T).clicker;
    assert.equal(seen(upgradeFx(id, after)).replace('👆 ', '').split(' → ')[0], bold(before), id);
  }
});

test('at the top level: only what it gives, no arrow and no price', () => {
  const max = Object.fromEntries(Object.entries(CLICK_UPGRADES).map(([id, up]) => [id, up.max]));
  const v = view(chat(1e6, max));
  assert.equal(seen(upgradeFx('paw', v)), `👆 +${1 + max.paw} мурр за тап`);
  assert.equal(seen(upgradeFx('stamina', v)), '1 300 тапов у каждого');
  assert.equal(seen(upgradeFx('motor', v)), '1 800 мурр в час без вас · копится до 3 ч');
  const html = upgradesSheet(v);
  assert.equal(html.match(/<span class="free">максимум<\/span>/g)?.length, 3);
  assert.doesNotMatch(html, /data-up|data-short|→/);
});

test('«копится до 3 ч» is the server cap on purring alone', () => {
  assert.match(seen(upgradeFx('motor', view(chat(0)))), new RegExp(`копится до ${IDLE_CAP / HOUR_MS} ч$`));
});

test('the sheet: shared purrs on top, then the rows; no phrases', () => {
  const html = upgradesSheet(view(chat(90)));
  assert.match(html, /^<h3>⬆️ Улучшения чата<\/h3><p class="up-sum">/);
  assert.equal(seen(/<p class="up-sum">(.*?)<\/p>/.exec(html)[1]), '💗 90 мурр — общие на весь чат');
  assert.doesNotMatch(html, /Сейчас|Каждый уровень|копите вместе|Пока сам/);
  for (const [id, up] of Object.entries(CLICK_UPGRADES)) assert.match(html, new RegExp(`${up.name} <small>ур\\. 0</small>`), id);
});

test('the price is a 44 px button; short of purrs it says how many more', () => {
  const html = upgradesSheet(view(chat(90)));
  // a direct child of the row: `.item2 > .btn` gives it the height
  assert.match(html, /<\/div><\/div><button class="btn small" data-up="paw">💗 50<\/button><\/div>/);
  assert.match(html, /<\/div><\/div><button class="btn small" data-up="stamina">💗 80<\/button><\/div>/);
  assert.match(html, /<\/div><\/div><button class="btn small secondary short" data-short="30">💗 120<small>ещё 30<\/small><\/button><\/div>/);
  assert.doesNotMatch(html, /data-up="motor"|disabled/);
  assert.match(fs.readFileSync(new URL('../public/style.css', import.meta.url), 'utf8'), /\.item2 > \.btn \{[^}]*min-height: 44px/);
});

test('short of purrs: the toast says how many and whom to tap', () => {
  assert.equal(g('m', needPurrs(30)), 'Не хватает 30 мурр — потапайте кота');
  assert.equal(g('f', needPurrs(30)), 'Не хватает 30 мурр — потапайте кошку');
});

test('who tapped most stays under the upgrades, names escaped', () => {
  const game = chat(0);
  game.tap(-1, 2, { n: 5 }, T);
  game.db.prepare('UPDATE members SET name = ? WHERE user_id = 2').run('<b>Боря</b>');
  const html = upgradesSheet(view(game));
  assert.ok(html.indexOf('🐾 Кто больше старался') > html.indexOf(CLICK_UPGRADES.motor.name));
  assert.match(html, /<span class="name">&#60;b&#62;Боря&#60;\/b&#62;<\/span><span class="sc">5<\/span>/);
  assert.doesNotMatch(html, /<b>Боря/);
});

// ⚡ is the cat's energy; with the same sign the person's taps read as the same number
test('the tap stock is 👆 taps, not the cat energy ⚡', () => {
  assert.match(clickRow(), /👆/);
  assert.doesNotMatch(clickRow(), /⚡/);
  const v = view(chat(0));
  for (const [id, up] of Object.entries(CLICK_UPGRADES)) assert.doesNotMatch(`${up.emoji} ${seen(upgradeFx(id, v))}`, /⚡|энерги/i, up.name);
  assert.doesNotMatch(TRAITS.sleepy.desc, /⚡/);
});
