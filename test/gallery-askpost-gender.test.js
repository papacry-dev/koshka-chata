import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { g } from '../public/shared.js';

// «📣 В группу» asks before posting: the picture is of the pet, a tom is «с котом» (30% of pets are toms).
test('the «📣 В группу» question names the pet by gender', () => {
  const src = readFileSync(new URL('../public/gallery.js', import.meta.url), 'utf8');
  const phrase = src.match(/Бот пришлёт картинку с [^.'`]+\./)?.[0];
  assert.ok(phrase, 'the question is in askPost()');
  assert.equal(g('m', phrase), 'Бот пришлёт картинку с котом.');
  assert.equal(g('f', phrase), 'Бот пришлёт картинку с кошкой.');
  assert.match(src, /say\('Бот пришлёт картинку с \{котом\|кошкой\}\.'\)/, 'the forms are expanded by say()');
});
