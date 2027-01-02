import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { GAME_SFX, GAME_MODULES, COMBO_TOP, comboVoice, fanfareTier, waveCombo, runGame } from '../public/games.js';
import { GAMES } from '../public/shared.js';

// The owner, 1.01: «Сделай звуки поинтереснее в играх… звуки достаточно скромные. Если с рыбками связан какой-то рыбий звук,
// если там с котиками, три в ряд с котиками что-то связано, эффекты там навали. Чем круче комбинация, тем круче звук.»
// Every game has sounds of its own (public/sfx/, made with earshot), one rule makes a streak sound bigger, the shell counts
// down, ticks, whistles and plays the fanfare; sfx.js mixes them on one bus.
const SFX = new URL('../public/sfx/', import.meta.url);
const src = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const games = src('games.js');
/** A top-level function of games.js, from its first line to the first line that is only «}». */
function body(name) {
  const from = games.search(new RegExp(`\\n(export )?function ${name}\\(`));
  assert.ok(from > 0, name);
  return games.slice(from, games.indexOf('\n}\n', from) + 2);
}
/** The sounds a piece of games.js plays by name: sound('x'…), g.sound('x'…), combo(n, 'x'…). */
const played = (code) => [...code.matchAll(/\bsound\('([\w-]+)'|\bcombo\([^']*?, '([\w-]+)'/g)].map((m) => m[1] || m[2]);
const GAME_FN = { match3: 'match3Game', catch: 'catchGame', laser: 'laserGame', power: 'powerGame', mice: 'miceGame', memory: 'memoryGame' };
const catNames = () => JSON.parse(src('sfx.js').match(/const NAMES = (\[[^\]]*\])/)[1].replaceAll("'", '"'));

test('games.js still imports in node (no browser API at its top level) and every game has its own sounds', () => {
  assert.equal(typeof runGame, 'function');
  // a game of its own module (GAME_MODULES) brings its sounds with it (test/game-lab.test.js checks them)
  const drawnHere = Object.keys(GAMES).filter((k) => !GAME_MODULES[k]);
  assert.deepEqual(Object.keys(GAME_FN).sort(), drawnHere.sort());
  assert.deepEqual(Object.keys(GAME_SFX).sort(), ['shell', ...drawnHere].sort());
});

test('a game plays only what loads as it opens (its list and the shell\'s), and plays all of its own list', () => {
  for (const [game, fn] of Object.entries(GAME_FN)) {
    const mine = played(body(fn)), loaded = new Set([...GAME_SFX[game], ...GAME_SFX.shell]);
    for (const n of mine) assert.ok(loaded.has(n), `${game} plays «${n}», which does not load with it`);
    for (const n of GAME_SFX[game]) assert.ok(mine.includes(n), `${game} loads «${n}» and never plays it`);
  }
  const shell = played(body('runGame'));
  for (const n of GAME_SFX.shell.filter((x) => !x.startsWith('fanfare'))) assert.ok(shell.includes(n), `the shell plays «${n}»`);
  assert.match(body('runGame'), /sound\(tier \? 'fanfare2' : 'fanfare'/);
});

test('every sound is in public/sfx as webm and mp3 and in the manifest; the games\' own are small', () => {
  const sfx = src('sfx.js');
  const direct = [...sfx.matchAll(/\b(?:play|load)\('([\w-]+)'/g)].map((m) => m[1]);
  const manifest = new Set(JSON.parse(readFileSync(new URL('manifest.json', SFX), 'utf8')).sounds.map((s) => s.name));
  const gameOwn = [...new Set(Object.values(GAME_SFX).flat())].filter((n) => !catNames().includes(n));
  const total = { webm: 0, mp3: 0 };
  for (const n of new Set([...catNames(), ...direct, ...Object.values(GAME_SFX).flat()])) {
    for (const ext of ['webm', 'mp3']) {
      const size = statSync(new URL(`${n}.${ext}`, SFX)).size;
      assert.ok(size > 500, `${n}.${ext}`);
      if (gameOwn.includes(n)) { assert.ok(size < 20_000, `${n}.${ext}: ${size} bytes`); total[ext] += size; }
    }
    assert.ok(manifest.has(n), `«${n}» in manifest.json`);
  }
  for (const ext of ['webm', 'mp3']) assert.ok(total[ext] < 200_000, `the games' sounds, ${ext}: ${total[ext]} bytes`);
  // the cat's sounds load on the first touch; a game's own wait until it opens
  for (const n of gameOwn) assert.ok(!catNames().includes(n), n);
});

test('«чем круче комбинация, тем круче звук»: a step up the pentatonic each hit, layers from 3, 5 and 8, then a ceiling', () => {
  let prev = null;
  for (let n = 1; n <= 40; n++) {
    const v = comboVoice(n);
    assert.ok([0, 2, 4, 7, 9, 12].includes(v.semi), `${n}: a note of the major pentatonic`);
    assert.equal(v.rate, 2 ** (v.semi / 12));
    if (prev) for (const k of ['semi', 'rate', 'vol', 'sparkle', 'chord', 'wow']) assert.ok(v[k] >= prev[k], `${n}: ${k} never drops`);
    prev = v;
  }
  assert.deepEqual(comboVoice(1), { n: 1, semi: 0, rate: 1, vol: 0.8, sparkle: false, chord: false, wow: false });
  assert.deepEqual([1, 2, 3, 4, 5, 6].map((n) => comboVoice(n).semi), [0, 2, 4, 7, 9, 12], 'a step higher each hit, to the octave');
  assert.deepEqual([2, 3].map((n) => comboVoice(n).sparkle), [false, true], 'sparkles from the 3rd');
  assert.deepEqual([4, 5].map((n) => comboVoice(n).chord), [false, true], 'a chord from the 5th');
  assert.deepEqual([7, 8].map((n) => comboVoice(n).wow), [false, true], '«вау» from the 8th');
  assert.equal(COMBO_TOP, 8);
  assert.deepEqual(comboVoice(COMBO_TOP), comboVoice(1000), 'the ceiling: nothing grows past it');
  assert.equal(comboVoice(1000).rate, 2, 'an octave at most');
  for (const bad of [0, -3, NaN, undefined]) assert.deepEqual(comboVoice(bad), comboVoice(1), `${bad}: as the first hit`);
});

test('«Котики в ряд»: a wave sounds as big as its step in the cascade and what goes off in it', () => {
  const wave = (k, ...kinds) => ({ k, blasts: kinds.map((kind) => ({ kind })) });
  assert.deepEqual([1, 2, 3, 9].map((k) => waveCombo(wave(k))), [1, 2, 3, 9], 'a plain row: its step');
  assert.equal(waveCombo(wave(1, 'row')), 2, 'a bomb goes off');
  assert.equal(waveCombo(wave(1, 'row', 'col', 'square', 'diag')), 3, 'bombs: two at most');
  assert.equal(waveCombo(wave(1, 'bombs', 'row', 'paint')), 3, 'two bombs swapped: both count, not the swap');
  assert.equal(waveCombo(wave(1, 'yarn')), 3, 'a ball: sparkles');
  assert.equal(waveCombo(wave(1, 'yarn', 'row', 'row', 'row')), 5, 'a ball with a bomb: the chord of meows');
  assert.equal(waveCombo(wave(1, 'all')), 5, 'two balls: the chord of meows');
  for (let k = 1; k < 6; k++) for (const kinds of [['row'], ['yarn'], ['all']]) assert.ok(waveCombo(wave(k, ...kinds)) > waveCombo(wave(k)), `${k} ${kinds}`);
});

test('the fanfare is bigger when the par is reached or a record is beaten, none without points', () => {
  const rec = (top, mine) => ({ top: top.map((best, i) => ({ user_id: i + 1, name: 'Игрок', best })), me: mine ? { rank: 2, user_id: 9, name: 'Игрок', best: mine } : null });
  const par = GAMES.catch.par;
  assert.equal(fanfareTier(0, 'catch', rec([900], 300)), -1);
  assert.equal(fanfareTier(250, 'catch', rec([900], 300)), 0, 'a small «та-да»');
  assert.equal(fanfareTier(par, 'catch', rec([900], 800)), 1, 'the par');
  assert.equal(fanfareTier(350, 'catch', rec([900], 300)), 1, 'my record of all time here');
  assert.equal(fanfareTier(900, 'catch', rec([900], 300)), 1, 'as much as the record is not a record (the par is)');
  assert.equal(fanfareTier(950, 'catch', rec([900], 300)), 2, 'the group\'s record: «вау»');
  assert.equal(fanfareTier(120, 'catch', rec([], null)), 2, 'nobody played here yet: the first score is the record');
  assert.equal(fanfareTier(120, 'catch', null), 0, 'records unknown: none claimed');
  assert.equal(fanfareTier(GAMES.match3.par - 1, 'match3', rec([9000], 5000)), 0);
});

test('the shell: 3-2-1 and «старт» after the sounds load (a moment at most), the last seconds tick, one way to the sounds', () => {
  const shell = body('runGame');
  assert.match(shell, /m\.preload\(\[\.\.\.GAME_SFX\.shell, \.\.\.\(GAME_SFX\[name\] \|\| \[\]\)\]\)/);
  assert.match(shell, /Promise\.all\(\[faceReady\(face\), sfxReady\]\)/);
  assert.match(shell, /wait: false/, 'a sound still loading is skipped, not played late');
  assert.equal(games.match(/import\('\.\/sfx\.js'\)/g).length, 1, 'match3 has no wrapper of its own any more');
  for (const fn of ['catchGame', 'laserGame', 'miceGame', 'memoryGame', 'match3Game']) assert.match(body(fn), /g\.clock\(/, `${fn} ticks`);
  assert.doesNotMatch(body('powerGame'), /g\.clock\(/, 'no clock in «Прыжок на шкаф»: lives');
});

// sfx.js in node on a pretend Web Audio: what it asks the browser to play
function fakeAudio() {
  const param = (value) => ({ value, set: [], setTargetAtTime(v, t) { this.set.push([v, t]); }, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} });
  const node = (extra) => ({ connect(n) { this.to = n; return n; }, ...extra });
  const fetched = [], hang = new Set();
  class Ctx {
    constructor() { this.currentTime = 0; this.state = 'running'; this.destination = node(); this.sources = []; Ctx.last = this; }
    resume() { return Promise.resolve(); }
    createDynamicsCompressor() { return (this.comp = node({ threshold: param(-24), knee: param(30), ratio: param(12), attack: param(0.003), release: param(0.25) })); }
    createGain() { return node({ gain: param(1) }); }
    createBufferSource() { const s = node({ playbackRate: param(1), start(t) { this.at = t; }, stop(t) { this.stopAt = t; } }); this.sources.push(s); return s; }
    decodeAudioData(b, ok) { ok({ duration: 0.5, url: b.url }); }
  }
  globalThis.window = { AudioContext: Ctx, addEventListener() {} };
  globalThis.localStorage = { v: {}, getItem(k) { return this.v[k] ?? null; }, setItem(k, v) { this.v[k] = String(v); } };
  globalThis.Audio = class { canPlayType() { return 'probably'; } };
  globalThis.fetch = (url) => { fetched.push(url); return hang.has(url) ? new Promise(() => {}) : Promise.resolve({ arrayBuffer: async () => ({ url }) }); };
  return { Ctx, fetched, hang };
}

test('sfx.js: one compressed bus, a few copies of a sound at most, a game\'s files on demand, the 🔊 switch as before', async () => {
  const { Ctx, fetched, hang } = fakeAudio();
  const sfx = await import('../public/sfx.js');
  hang.add('sfx/slow.webm');
  const t0 = Date.now();
  await sfx.preload(['blub', 'slow'], 60);
  assert.ok(Date.now() - t0 < 1000, 'a file that never comes holds the game a moment at most');
  const ctx = Ctx.last;
  assert.ok(fetched.includes('sfx/blub.webm') && fetched.includes('sfx/meow1.webm'), 'the game\'s file, and the cat\'s with the context');
  assert.deepEqual([ctx.comp.threshold.value, ctx.comp.ratio.value], [-8, 8]);
  assert.equal(ctx.comp.to.gain.value, 0.707, 'the compressor\'s make-up gain taken back');
  assert.equal(ctx.comp.to.to, ctx.destination);

  const p = await sfx.play('blub', { rate: 1.5, vol: 0.5, delay: 0.1 });
  assert.equal(p.src.to, p.gain);
  assert.equal(p.gain.to, ctx.comp, 'every sound goes through the bus');
  assert.deepEqual([p.src.playbackRate.value, p.gain.gain.value, p.src.at, p.src.buffer.url], [1.5, 0.5, 0.1, 'sfx/blub.webm']);
  // six at once with room for four: the two oldest give way, faded
  const five = [];
  for (let i = 0; i < 5; i++) five.push(await sfx.play('blub', { max: 4 }));
  for (const old of [p, five[0]]) assert.ok(old.src.stopAt !== undefined && old.gain.gain.set.length, 'an old copy stops, faded');
  assert.ok(five.slice(1).every((x) => x.src.stopAt === undefined), 'the four newest still sound');
  // gap: not again so soon
  assert.ok(await sfx.play('blub', { gap: 2500 }) === null);
  ctx.currentTime = 3;
  assert.ok(await sfx.play('blub', { gap: 2500 }));
  // wait: false — a file not in yet is skipped (and starts loading), not played late
  assert.equal(await sfx.play('woof', { wait: false }), null);
  assert.ok(fetched.includes('sfx/woof.webm'));
  await new Promise((r) => setTimeout(r, 0));
  assert.ok(await sfx.play('woof', { wait: false }), 'in on the next hit');
  // the cat's sounds still play as before (catSfx through play)
  const before = ctx.sources.length;
  sfx.catSfx.coin();
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(ctx.sources.at(-1).buffer.url, 'sfx/chirp.webm');
  assert.equal(ctx.sources.length, before + 1);
  // muted: nothing plays, nothing loads
  sfx.sound.on = false;
  const n = fetched.length;
  assert.equal(await sfx.play('blub'), null);
  await sfx.preload(['pew', 'boom']);
  assert.equal(fetched.length, n);
  delete globalThis.window; delete globalThis.localStorage; delete globalThis.Audio; delete globalThis.fetch;
});
