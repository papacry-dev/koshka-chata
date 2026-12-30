import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The rules card on a game's countdown, 320 px phone: the icons wrapped into a second line in «Рыбный дождь»,
// «Прыжок» and «Мыши», and the 130 px card covered the cat's ears and the jump scale. Smaller insets and icons there,
// and the countdown with its card a little above the middle on every phone.
const css = fs.readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
const small = css.match(/@media \(max-width: 359px\) \{[^@]*\.game-rules[^@]*/)?.[0] ?? '';
const rule = (src, sel) => new RegExp(`(^|[}\\s])${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`).exec(src)?.[2] ?? '';

test('320 px: the rules card is wider and its icons smaller, so they stay in one line', () => {
  assert.match(rule(small, '.game-rules'), /max-width: calc\(100% - 16px\)/);
  assert.match(rule(small, '.game-rules'), /padding: 10px/);
  assert.match(rule(small, '.game-rules .items'), /gap: 6px/);
  assert.match(rule(small, '.game-rules .items span'), /font-size: 19px/);
  assert.match(rule(small, '.game-rules b'), /font-size: 15px/);
});

test('the countdown with the rules card sits a little above the middle', () => {
  assert.match(rule(css, '.game-center.intro'), /padding-bottom: 12vh/);
});
