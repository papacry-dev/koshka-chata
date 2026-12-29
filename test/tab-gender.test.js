import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { g } from '../public/shared.js';

// 30% of pets are toms: the bottom tab of the pet screen says «Кот» for them (render() expands the forms).
test('the pet tab is named by gender: «Кот» for a tom, «Кошка» for a she-cat', () => {
  const src = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const label = src.match(/\['pet', '🐈', '([^']+)'\]/)?.[1];
  assert.ok(label, 'the pet tab is in mainScreen()');
  assert.equal(g('m', label), 'Кот');
  assert.equal(g('f', label), 'Кошка');
});
