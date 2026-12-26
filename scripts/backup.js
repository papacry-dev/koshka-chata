// Safe copy of a live SQLite database: node scripts/backup.js <db> <folder> [how many to keep]
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function backup(file, dir, keep = 28, now = new Date()) {
  if (!fs.existsSync(file)) throw new Error(`no database: ${file}`);
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `game-${now.toISOString().replace(/[:.]/g, '-')}.db`);
  const db = new DatabaseSync(file);
  try {
    db.exec('PRAGMA busy_timeout = 10000');
    db.prepare('VACUUM INTO ?').run(out);
  } finally { db.close(); }
  fs.chmodSync(out, 0o600);
  const copy = new DatabaseSync(out, { readOnly: true });
  try {
    const { integrity_check: ok } = copy.prepare('PRAGMA integrity_check').get();
    if (ok !== 'ok') throw new Error(`broken copy: ${ok}`);
  } finally { copy.close(); }
  const old = fs.readdirSync(dir).filter((f) => /^game-[\dTZ-]+\.db$/.test(f)).sort().slice(0, -keep);
  for (const f of old) fs.unlinkSync(path.join(dir, f));
  return out;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const [file, dir, keep] = process.argv.slice(2);
  if (!file || !dir) { console.error('usage: node scripts/backup.js <db> <folder> [keep]'); process.exit(1); }
  console.log(backup(file, dir, Number(keep) || 28));
}
