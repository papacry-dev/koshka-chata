import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';

// The owner, 31.12: the gift's old sound (two little bells and a chirp) was «минимальный и дурацкий» — «сделай звук
// подарка-волшебства». Of three made with earshot he chose the first: a magic swell, a burst of sparkles and a happy chord.
test('the gift opens with its own magic sound, loaded when the box appears', () => {
  for (const ext of ['webm', 'mp3']) assert.ok(statSync(new URL(`../public/sfx/gift.${ext}`, import.meta.url)).size > 10_000, `gift.${ext}`);
  const sfx = readFileSync(new URL('../public/sfx.js', import.meta.url), 'utf8');
  assert.match(sfx, /gift\(\) \{ play\('gift'/);
  assert.match(sfx, /giftReady\(\) \{ if \(ensure\(\)\) load\('gift'\); \}/);
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(app, /catSfx\.giftReady\(\);[^\n]*\n\s+const chat = S\.chat;\n\s+(import|lazy)\('\.\/gift\.js'\)/, 'the file starts loading before the overlay');
  const manifest = JSON.parse(readFileSync(new URL('../public/sfx/manifest.json', import.meta.url), 'utf8'));
  assert.ok(manifest.sounds.some((s) => s.name === 'gift'));
});
