// Idea 27 (the owner, 1.01: «делай, вливай»): after a game «Игры» dropped the tournament (S.tour = null) — «Загрузка турнира...»,
// the page shrank and its scroll went to 0, the row just played and its «▶ Играть» out of sight; every visit to «Игры» began with an
// empty screen. Now the tournament on screen stays until the fresh one comes, and the played row stays where it was.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const css = fs.readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');

/** loadTour() of app.js with a server, a screen and a chat of the test's own. */
function tours() {
  const src = app.slice(app.indexOf('let tourLoading = null;'), app.indexOf('\n}\n', app.indexOf('function loadTour()')) + 3);
  const asked = [], answers = [];
  const api = (path) => { asked.push(path); return new Promise((ok) => answers.push(ok)); };
  const S = { chat: -100500, tab: 'games', tour: { week: 'old' } };
  let drawn = 0;
  const loadTour = new Function('api', 'S', 'render', 'toast', `${src}; return loadTour;`)(api, S, () => { drawn++; }, () => {});
  return { loadTour, S, asked, answer: (i, t) => answers[i](t), drawn: () => drawn };
}

test('the old tournament stays on screen while the fresh one comes, asked once', async () => {
  const t = tours();
  const p = t.loadTour();
  t.loadTour();
  assert.deepEqual(t.asked, ['/api/tournament?chat=-100500'], 'one request while one is on the way');
  assert.deepEqual(t.S.tour, { week: 'old' }, 'nothing is dropped meanwhile');
  t.answer(0, { week: 'new' });
  await p;
  assert.deepEqual(t.S.tour, { week: 'new' });
  assert.equal(t.drawn(), 1);
  t.loadTour();
  assert.equal(t.asked.length, 2, 'the next visit asks again');
});

test('a chat left while its tournament came: the answer is dropped, the new chat asks its own', async () => {
  const t = tours();
  const p = t.loadTour();
  t.S.chat = -100600; t.S.tour = null; // another home: the switch resets the tournament, as before
  const q = t.loadTour();
  assert.deepEqual(t.asked, ['/api/tournament?chat=-100500', '/api/tournament?chat=-100600']);
  t.answer(0, { week: 'of the old chat' });
  await p;
  assert.equal(t.S.tour, null, 'not the other home\'s tournament');
  t.answer(1, { week: 'of this chat' });
  await q;
  assert.deepEqual(t.S.tour, { week: 'of this chat' });
});

test('«Игры» and the end of a game refresh the tournament instead of dropping it; a chat switch still drops it', () => {
  const tab = app.slice(app.indexOf('  tab: (v) => {'), app.indexOf('\n', app.indexOf('  tab: (v) => {')));
  assert.doesNotMatch(tab, /S\.tour = null/);
  assert.match(tab, /if \(v === 'games'\) \{ S\.league = null; if \(S\.tour\) loadTour\(\); \}/);
  const end = app.slice(app.indexOf('    onEnd: async (score) => {'), app.indexOf('\nboot();'));
  assert.doesNotMatch(end, /S\.tour = null/);
  // the played row's «▶ Играть» (not the row: an open row can be taller than the screen) in sight now and again once the fresh
  // tournament has grown its records (t173: it went under the tab bar)
  assert.match(end, /const inSight = \(\) => \{ if \(S\.tab === 'games' && S\.gameOpen === game\) \$app\.querySelector\(`\.game-item\[data-game="\$\{game\}"\] \.gp-play`\)\?\.scrollIntoView\(\{ block: 'nearest' \}\); \};\n\s*inSight\(\);\n\s*loadTour\(\)\.then\(inSight\);/);
  assert.match(css, /\.game-item, \.gp-play \{ scroll-margin-bottom: calc\(var\(--tabbar\)/, 'the button clears the tab bar');
  assert.ok((app.match(/S\.tour = S\.fair = S\.pair = null/g) || []).length >= 3, 'moving to another home starts its tournament afresh');
});
