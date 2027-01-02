import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { LAB_GAMES } from '../public/lab.js';
import { kit, fanfareTier, GAME_MODULES } from '../public/games.js';

// «🧪 Лаборатория» (the owner, 1.01: three new games «предложи, я поиграю, опробую, будем дорабатывать и включать потом»):
// the author plays new games in the usual shell before players see them; no server, no rewards, no records.
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

// A game out of the lab (GAME_MODULES, public/play/, 2.01) keeps the same contract: runGame takes it the lab's way.
const modules = Object.entries(GAME_MODULES).map(([id, p]) => ({ id, load: () => import(new URL(`../public/${p.slice(2)}`, import.meta.url)) }));

test('every game of the lab and of its own module keeps the contract: def for the rules card, its sounds in public/sfx, play(g) → { preview, start }', async () => {
  const ids = new Set();
  assert.ok(modules.length >= 3, 'the three out of the lab');
  for (const { id, load } of [...LAB_GAMES, ...modules]) {
    assert.match(id, /^[a-z][a-z0-9-]*$/, id);
    assert.ok(!ids.has(id), `${id} once`); ids.add(id);
    const m = await load();
    const d = m.def;
    assert.ok(d && typeof d.name === 'string' && d.name && d.emoji && d.desc && d.how, `${id}: def with name, emoji, desc, how`);
    assert.ok(Array.isArray(d.rules) && d.rules.length >= 1 && d.rules.length <= 3 && d.rules.every((r) => r.length === 2), `${id}: 1–3 rules of two`);
    assert.ok(Number.isFinite(d.par) && d.par > 0, `${id}: par`);
    assert.ok(Array.isArray(m.sfx), `${id}: sfx`);
    for (const s of m.sfx) for (const ext of ['webm', 'mp3']) assert.ok(existsSync(new URL(`../public/sfx/${s}.${ext}`, import.meta.url)), `${id}: public/sfx/${s}.${ext}`);
    assert.equal(typeof m.play, 'function', `${id}: play`);
  }
});

test('only the author sees the card; a lab game runs in the shell with its own play, rules and sounds, the end without the server', () => {
  const server = read('server.js'), app = read('public/app.js'), games = read('public/games.js');
  assert.match(server, /admin: isAdmin\(user\.id\),/, '/api/me says who the author is');
  assert.match(app, /function labCard\(\) \{\n  if \(!S\.me\?\.admin\) return '';/);
  assert.match(app, /lazy\('\.\/lab\.js'\)/, 'players never fetch public/lab.js: it loads for the author only');
  assert.doesNotMatch(app, /^import .*lab\.js/m);
  assert.match(app, /lab: \(id\) => startLab\(id\),/);
  const start = app.slice(app.indexOf('async function startLab('), app.indexOf('/** One row of the weekly top'));
  assert.doesNotMatch(start, /api\(/, 'no server: no rewards, no records, nothing counted');
  assert.match(start, /lab: \{ def: mod\.def, sfx: mod\.sfx \|\| \[\], play: mod\.play \}/);
  assert.match(games, /const play = opts\.lab\?\.play \|\| draw0;/);
  assert.match(games, /rulesCard\(opts\.lab\?\.def \|\| GAMES\[name\]\)/);
  assert.match(games, /if \(opts\.lab\) GAME_SFX\[name\] = opts\.lab\.sfx \|\| \[\];/, 'its sounds load the one way the games load theirs');
  assert.match(games, /canvas, sound, combo, clock, fanfare, kit \}\);/);
});

test('g.kit has the drawing pieces, and the fanfare knows a lab game\'s par', () => {
  for (const f of ['drawFace', 'peekCat', 'roundRect', 'drawFloaters', 'sparkle', 'shade', 'floorBand', 'pawPrint', 'bakeM3']) assert.equal(typeof kit[f], 'function', f);
  assert.equal(kit.M3_FURS.length, 5);
  assert.equal(fanfareTier(120, 'lab-x', undefined, 100), 1, 'over its par: the bigger fanfare');
  assert.equal(fanfareTier(80, 'lab-x', undefined, 100), 0);
  assert.equal(fanfareTier(0, 'lab-x', undefined, 100), -1);
  assert.equal(fanfareTier(1200, 'match3', undefined), 1, 'the games of GAMES keep their own par');
});
