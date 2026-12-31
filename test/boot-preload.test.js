// The game opens faster when index.html names every module on the way to the cat in the room (<link rel="modulepreload">):
// the browser asks for them at once instead of finding each one only after it has read the module that imports it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const PUBLIC = new URL('../public/', import.meta.url);
const read = (file) => fs.readFileSync(new URL(file, PUBLIC), 'utf8');

/** Modules a module needs before it runs (import … from, export … from, import '…'), as paths from public/. */
function staticImports(file) {
  const found = read(file).matchAll(/^\s*(?:import|export)\b[^;]*?\bfrom\s*['"](\.{1,2}\/[^'"]+)['"]|^\s*import\s*['"](\.{1,2}\/[^'"]+)['"]/gm);
  return [...found].map((m) => path.posix.normalize(path.posix.join(path.posix.dirname(file), m[1] || m[2])));
}
function withImports(files, out = new Set()) {
  for (const file of files) if (!out.has(file)) { out.add(file); withImports(staticImports(file), out); }
  return out;
}
// app.js and what it imports run before the first screen; startRoom() then imports room.js for the cat in the room.
// Other import() (the fitting room, the gallery) wait for a tap and are not on the way.
const onTheWay = () => withImports(['app.js', 'room.js']);
const preloaded = () => [...read('index.html').matchAll(/<link rel="modulepreload" href="([^"]+)">/g)].map((m) => m[1]);

test('the way to the cat in the room: app.js, what it imports, and room.js', () => {
  assert.match(read('app.js'), /lazy\('\.\/room\.js'\)/, 'startRoom() imports the room (through lazy(): a retry after a failed load)');
  const way = onTheWay();
  for (const file of ['shared.js', 'cat-live.js', 'cat-moves.js', 'wardrobe-v2/render.js', 'wardrobe-v2/toy-scene.js']) assert.ok(way.has(file), file);
  assert.ok(!way.has('gallery.js') && !way.has('wardrobe-v2/shop.js'), 'what waits for a tap is not on the way');
});

test('index.html preloads every module on the way to the cat in the room, and only them', () => {
  const links = preloaded(), way = onTheWay();
  assert.equal(new Set(links).size, links.length, 'each module once');
  assert.deepEqual([...way].filter((file) => !links.includes(file)), [], 'found only after the module that imports it is read');
  assert.deepEqual(links.filter((file) => !way.has(file)), [], 'not needed at start: it takes the slow network from the cat');
  for (const file of links) assert.ok(fs.statSync(new URL(file, PUBLIC)).isFile(), `${file} exists`);
});
