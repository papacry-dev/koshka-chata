// Every check of scripts/check.js must fail on a spoiled example. Fixtures only: deploy/update.sh runs this on the server.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { checkSyntax, checkForms, checkData, checkSecrets, checkNews } from '../scripts/check.js';
import * as shared from '../public/shared.js';

const root = new URL('..', import.meta.url);
const read = (f) => fs.readFileSync(new URL(f, root), 'utf8');
const sources = Object.fromEntries(['src/game.js', 'src/life.js', 'src/age.js', 'public/cat-live.js', 'public/games.js'].map((f) => [f, read(f)]));
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'cat check '));
const has = (errors, re) => assert.ok(errors.some((e) => re.test(e)), `expected ${re} in:\n${errors.join('\n')}`);

test('syntax: a broken file fails, a good one passes', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'ok.mjs'), 'export const a = 1;\n');
  fs.writeFileSync(path.join(dir, 'bad.mjs'), 'export const a = ;\n');
  has(checkSyntax([path.join(dir, 'ok.mjs'), path.join(dir, 'bad.mjs')]), /bad\.mjs.*SyntaxError/);
  assert.deepEqual(checkSyntax([path.join(dir, 'ok.mjs')]), []);
});

test('forms: broken «{м|ж}» fails in quotes and nested templates; code braces and `|` do not', () => {
  for (const bad of ["'поел{а}'", "'поел|а}'", "'поел{|а'", "'{a|b|c}'", 'x(`${ok ? `{кот|кошка` : ""}`)']) {
    assert.equal(checkForms({ 'a.js': `const t = ${bad};` }).length, 1, bad);
  }
  const good = "const t = `${a}|${b} поел{|а}`; const r = /['{]/g; // it's {broken\nconst j = JSON.parse(x || '{}'); const sql = `-- кто ответил: [{id, name}]`; const u = a / 2 + '/{кот|кошка}';";
  assert.deepEqual(checkForms({ 'a.js': good }), []);
});

test('data: each broken link between tables and code is reported', () => {
  const spoil = (change, re, src = {}) => {
    const data = structuredClone(Object.fromEntries(Object.entries(shared).filter(([, v]) => typeof v !== 'function')));
    change(data);
    has(checkData(data, { ...sources, ...src }), re);
  };
  spoil((d) => { d.ITEMS.kibble.rarity = 'x'; }, /ITEMS\.kibble: unknown rarity/);
  spoil((d) => { d.ITEMS.cap = { kind: 'wear', slot: 'head', rarity: 'rare', name: 'Кепка', emoji: '🧢' }; }, /ITEMS\.cap: not drawn/);
  spoil((d) => { delete d.ITEMS.fountain; }, /missing item «fountain»/);
  spoil((d) => { d.WANTS.bath = { ...d.WANTS.door }; }, /WANTS\.bath: no FAIL_TEXT/);
  spoil((d) => { delete d.WANTS.door; }, /missing want «door»/);
  spoil((d) => { d.HABITS.push({ id: 'late', day: 1, name: 'x', emoji: 'x' }); }, /keep the list sorted/);
  spoil((d) => { d.HABITS = d.HABITS.filter((h) => h.id !== 'gifts'); }, /missing habit «gifts»/);
  spoil((d) => { d.GAMES.knot = { ...d.GAMES.catch }; }, /GAMES\.knot: not in runGame/);
  spoil((d) => { delete d.GAMES.memory; }, /draws a missing game «memory»/);
  spoil((d) => { delete d.GAMES.laser.rules; }, /GAMES\.laser: rules/);
  spoil((d) => { d.GAMES.mice.rules = [['🐭', 10]]; }, /GAMES\.mice: rules/);
  spoil((d) => { d.BREEDS.bengal.look.ears = ['round']; }, /BREEDS\.bengal: bad value in look\.ears/);
});

test('secrets: tracked .env and tokens fail, the example file and untracked files pass', () => {
  const dir = tmp();
  const token = ['123456789', 'A'.repeat(35)].join(':'); // assembled so this file holds no token
  fs.writeFileSync(path.join(dir, '.env.example'), 'BOT_TOKEN=\nPUBLIC_URL=https://example.com\n');
  fs.writeFileSync(path.join(dir, '.env'), 'PORT=1\n');
  fs.writeFileSync(path.join(dir, 'a.js'), `const url = 'https://api.telegram.org/bot${token}/getMe';\n`);
  fs.writeFileSync(path.join(dir, 'b.sh'), ['VERCEL_TOKEN', 'x'.repeat(24)].join('=') + '\n');
  const git = (...a) => execFileSync('git', ['-C', dir, ...a], { stdio: 'pipe' });
  git('init', '-q');
  assert.deepEqual(checkSecrets(dir), []);
  git('add', '.env.example');
  assert.deepEqual(checkSecrets(dir), []);
  git('add', '-f', '.env', 'a.js', 'b.sh');
  const errors = checkSecrets(dir);
  has(errors, /^\.env: \.env must not/);
  has(errors, /^a\.js:1:/);
  has(errors, /^b\.sh:1:/);
  assert.equal(errors.length, 3);
});

test('news: a good list passes; repeated ids, bad days, empty words, missing or too many photos fail', () => {
  const exists = (p) => p === 'public/news/a.jpg';
  const ok = { id: 'n1', day: '2027-01-02', text: 'новое', photos: ['public/news/a.jpg'] };
  assert.deepEqual(checkNews([ok, { id: 'n2', day: '2027-01-03', text: 'ещё' }], exists), []);
  has(checkNews({}, exists), /must be a list/);
  has(checkNews([ok, { ...ok }], exists), /n1: id repeats/);
  has(checkNews([{ ...ok, day: '2027-02-30' }], exists), /real YYYY-MM-DD/);
  has(checkNews([{ ...ok, day: '2.01' }], exists), /real YYYY-MM-DD/);
  has(checkNews([{ ...ok, text: '  ' }], exists), /text is empty/);
  has(checkNews([{ ...ok, id: 'a b' }], exists), /id must be/);
  has(checkNews([{ ...ok, photos: ['public/news/b.jpg'] }], exists), /b\.jpg: no such file/);
  has(checkNews([{ ...ok, photos: ['shots/a.png'] }], () => true), /must be public\/news/);
  has(checkNews([{ ...ok, photos: ['public/news/a.jpg', 'public/news/a.jpg', 'public/news/a.jpg'] }], exists), /at most 2/);
});
