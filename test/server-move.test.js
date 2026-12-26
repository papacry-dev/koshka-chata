import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from '../src/db.js';
import { backup } from '../scripts/backup.js';
import { buildFront } from '../scripts/vercel-front.js';

const temp = (t) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-')); t.after(() => fs.rmSync(d, { recursive: true })); return d; };

test('a backup of an open database holds the latest writes; old copies go, other files stay', (t) => {
  const dir = temp(t), file = path.join(dir, 'game.db'), out = path.join(dir, 'b');
  const db = openDb(file);
  fs.mkdirSync(out); fs.writeFileSync(path.join(out, 'game-notes.txt'), 'mine');
  let last;
  for (let i = 1; i <= 3; i++) {
    db.prepare('INSERT INTO kv (k, v) VALUES (?, ?)').run(`k${i}`, 'v');
    last = backup(file, out, 2, new Date(Date.UTC(2026, 0, i)));
  }
  const copy = new DatabaseSync(last, { readOnly: true });
  assert.equal(copy.prepare('SELECT COUNT(*) n FROM kv').get().n, db.prepare('SELECT COUNT(*) n FROM kv').get().n);
  copy.close(); db.close();
  assert.equal(fs.readdirSync(out).filter((f) => f.endsWith('.db')).length, 2);
  assert.ok(fs.existsSync(path.join(out, 'game-notes.txt')));
  assert.throws(() => backup(path.join(dir, 'missing.db'), out), /no database/);
});

test('the Vercel front has the game and sends only /api to the server, uncached', (t) => {
  const out = temp(t);
  buildFront('https://api.example.com', out);
  const c = JSON.parse(fs.readFileSync(path.join(out, 'vercel.json'), 'utf8'));
  assert.deepEqual(c.rewrites, [{ source: '/api/:path*', destination: 'https://api.example.com/api/:path*' }]);
  assert.ok(c.headers.at(-1).headers.some((h) => h.value === 'no-store'));
  assert.ok(fs.existsSync(path.join(out, 'public/index.html')));
  assert.throws(() => buildFront('http://api.example.com', out));
});
