import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

// The toast sits at `left: 50%`, so without its own width it only gets the right half of the screen:
// «Не хватает 15 🪙 — играйте в мини-игры…» broke into 5 lines on a 320 px phone. As wide as its text, up to 90%.
test('the toast is as wide as its text, up to 90% of the screen', () => {
  const css = fs.readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  const rule = /#toast \{([^}]*)\}/.exec(css)?.[1] ?? '';
  assert.match(rule, /(^|;)\s*width: max-content/);
  assert.match(rule, /max-width: 90%/);
});
