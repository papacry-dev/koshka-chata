import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The owner, 31.12 (a screenshot): «Failed to fetch dynamically imported module: …/gallery.js» instead of the gallery. An
// update restarts the server for a minute; a part loaded on demand failed then, and the browser keeps such a failure until
// the page reloads. Every part the app loads on demand goes through lazy(): one more try with a fresh address, then a quiet
// reload (at most once in 30 s), and never the browser's words on the screen.
const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

test('every part loaded on demand goes through lazy()', () => {
  const direct = [...app.matchAll(/\bimport\((['`])\.\//g)].map((m) => app.slice(m.index - 30, m.index + 40));
  assert.deepEqual(direct.filter((s) => !s.includes('async function lazy') && !/return await import\(/.test(s)), [], 'no bare import() of a module');
  for (const mod of ['room.js', 'gift.js', 'wardrobe-v2/shop.js', 'cat-card.js', 'gallery.js']) assert.match(app, new RegExp(`lazy\\('\\./${mod.replace('.', '\\.')}'\\)`), mod);
});

test('lazy(): a second try with a fresh address, then a reload at most once in 30 s, with the game\'s own words', () => {
  const body = app.slice(app.indexOf('async function lazy('), app.indexOf('\n}\n', app.indexOf('async function lazy(')));
  assert.match(body, /import\(`\$\{path\}\?retry=\$\{Date\.now\(\)\}`\)/);
  assert.match(body, /sessionStorage/);
  assert.match(body, /30e3/);
  assert.match(body, /location\.reload\(\)/);
  assert.match(body, /Игра обновилась/);
});
