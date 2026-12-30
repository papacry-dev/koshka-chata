import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { g } from '../public/shared.js';

// After a move the toast names the cat that moved. 30% of pets are toms; toast() expands the forms by the pet of the
// open chat, and after the move that is the one who moved.
test('the move toast agrees with the gender: «Барсик переехал!», «Мурка переехала!»', () => {
  const src = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const text = src.match(/toast\(`🧳 \$\{pet\.name\} ([^`]+)`\)/)?.[1];
  assert.ok(text, 'the move toast is in handlers.move');
  assert.equal(g('m', text), 'переехал!');
  assert.equal(g('f', text), 'переехала!');
});
