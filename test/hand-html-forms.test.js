import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { g } from '../public/shared.js';

// Found by the QA run (scripts/qa, 31.12): «🧳 Отнести в другую группу» → a group → the sheet said «Точно унести
// {кота|кошку} в «…»?». The sheet's second screen was written straight into innerHTML, past openSheet()'s g(), so the
// braces stayed. Any HTML the client puts on the page by hand must expand the forms itself.
const dir = new URL('../public/', import.meta.url);
const files = readdirSync(dir).filter((f) => f.endsWith('.js'));

/** Each `x.innerHTML = …;` statement of a source: the text from `=` to its `;` outside the template literals. */
function htmlAssignments(src) {
  const out = [];
  for (const m of src.matchAll(/\.innerHTML\s*=\s*/g)) {
    let i = m.index + m[0].length, ticks = 0, depth = 0;
    for (; i < src.length; i++) {
      const c = src[i];
      if (c === '\\') { i++; continue; }
      if (c === '`') ticks++;
      else if (ticks % 2 === 0) {
        if (c === '(' || c === '{' || c === '[') depth++;
        else if (c === ')' || c === '}' || c === ']') depth--;
        else if ((c === ';' || c === '\n') && depth <= 0) break;
      }
    }
    out.push({ line: src.slice(0, m.index).split('\n').length, value: src.slice(m.index + m[0].length, i) });
  }
  return out;
}

test('HTML written by hand expands the {кот|кошка} forms', () => {
  const bad = [];
  for (const f of files) {
    for (const a of htmlAssignments(readFileSync(new URL(f, dir), 'utf8'))) {
      if (/\{[^{}|$`]*\|[^{}|`]*\}/.test(a.value) && !/^(g|say)\(/.test(a.value.trim())) bad.push(`${f}:${a.line}: ${a.value.slice(0, 70)}`);
    }
  }
  assert.deepEqual(bad, []);
});

test('the move confirmation names a tom and a cat right', () => {
  const src = readFileSync(new URL('app.js', dir), 'utf8');
  const html = src.match(/<h3>Точно унести ([^<]*?) в «/)?.[1];
  assert.ok(html, 'the confirmation is in handlers.moveCat');
  assert.equal(g('m', html), 'кота');
  assert.equal(g('f', html), 'кошку');
  const stmt = htmlAssignments(src).find((a) => a.value.includes('Точно унести'));
  assert.match(stmt.value.trim(), /^g\(/, 'expanded with g()');
});
