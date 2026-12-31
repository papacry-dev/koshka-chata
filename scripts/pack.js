// Takes things from a pack folder into the game:
//   node scripts/pack.js <folder with pack.json> [id id …]     no ids: every thing of the pack
// Adds to what the game already has from this pack. A thing already in the game is never replaced: players own it.
import fs from 'node:fs';
import path from 'node:path';
import { PACKS_DIR, packErrors } from '../src/packs.js';

export function takePack(from, ids = [], into = PACKS_DIR) {
  const pack = JSON.parse(fs.readFileSync(path.join(from, 'pack.json'), 'utf8'));
  const unknown = ids.filter((id) => !pack.items.some((x) => x.id === id));
  if (unknown.length) throw new Error(`not in the pack: ${unknown.join(', ')}`);
  const name = String(pack.items[0]?.id).split('_')[0], dir = path.join(into, name);
  const have = fs.existsSync(path.join(dir, 'pack.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'pack.json'), 'utf8')).items : [];
  const old = new Set(have.map((x) => x.id));
  const taken = pack.items.filter((x) => (!ids.length || ids.includes(x.id)) && !old.has(x.id)).map(({ preview, ...x }) => x); // the game needs no previews
  const read = (file) => { try { return fs.readFileSync(path.join(from, file)); } catch { return null; } };
  const errors = packErrors({ ...pack, items: taken }, name, read);
  if (errors.length) throw new Error(errors.join('\n'));
  fs.mkdirSync(path.join(dir, 'items'), { recursive: true });
  for (const x of taken) for (const file of x.files) fs.writeFileSync(path.join(dir, file), read(file));
  const { items, ...head } = pack;
  const rows = [...have, ...taken].map((x) => JSON.stringify(x)).join(',\n');
  fs.writeFileSync(path.join(dir, 'pack.json'), `${JSON.stringify(head).slice(0, -1)},"items":[\n${rows}\n]}\n`);
  return { dir, added: taken.map((x) => x.id), total: have.length + taken.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const [from, ...ids] = process.argv.slice(2);
  if (!from) { console.error('usage: node scripts/pack.js <folder with pack.json> [id …]'); process.exit(1); }
  const { dir, added, total } = takePack(from, ids);
  console.log(`${dir}: +${added.length}, ${total} in the game`);
}
