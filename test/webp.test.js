import test from 'node:test';
import assert from 'node:assert/strict';
import { encodeWebP, unpremultiply, huffmanLengths } from '../src/webp.js';
import { stickerSVG, STICKER } from '../src/scene.js';
import { renderSticker } from '../src/picture.js';
import { randomLook } from '../public/shared.js';

const hasResvg = await import('@resvg/resvg-js').then(() => true, () => false);

test('webp: a RIFF/VP8L file with the right sizes', () => {
  const w = 5, h = 3;
  const rgba = new Uint8Array(w * h * 4).map((_, i) => (i % 4 === 3 ? (i < 20 ? 0 : 255) : (i * 37) % 256));
  const out = encodeWebP(rgba, w, h);
  assert.equal(out.toString('latin1', 0, 4), 'RIFF');
  assert.equal(out.readUInt32LE(4), out.length - 8);
  assert.equal(out.toString('latin1', 8, 16), 'WEBPVP8L');
  assert.equal(out[20], 0x2f);
  const bits = out.readUInt32LE(21);
  assert.equal((bits & 0x3fff) + 1, w);
  assert.equal(((bits >>> 14) & 0x3fff) + 1, h);
  assert.equal((bits >>> 28) & 1, 1, 'has alpha');
  assert.deepEqual(encodeWebP(rgba, w, h), out, 'same pixels, same file');
});

test('webp: every prefix code is a complete tree within its length limit', () => {
  for (const freq of [[5], [0, 0, 9], [1, 1, 1, 1, 1], Array.from({ length: 280 }, (_, i) => (i * 7919) % 1000), Array.from({ length: 300 }, (_, i) => 2 ** Math.min(i, 30))]) {
    const lengths = huffmanLengths(freq, 15);
    assert.ok(Math.max(...lengths) <= 15);
    const kraft = lengths.reduce((a, l) => a + (l ? 2 ** -l : 0), 0);
    assert.equal(kraft, 1, JSON.stringify(freq).slice(0, 40));
  }
});

test('webp: premultiplied pixels from resvg become straight alpha', () => {
  assert.deepEqual([...unpremultiply(Uint8Array.from([128, 64, 32, 128, 9, 9, 9, 0]))], [255, 128, 64, 128, 0, 0, 0, 0]);
});

test('the «мяу» sticker is the cat alone, square, without the room', () => {
  const pet = { status: 'alive', stage: 4, breed: 'mainecoon', branch: '', mood: 80, hunger: 80, health: 90, look: randomLook(() => 0.3), equipped: {} };
  const svg = stickerSVG(pet, { kind: 'want', want: 'play' });
  assert.match(svg, new RegExp(`width="${STICKER}" height="${STICKER}"`));
  assert.doesNotMatch(svg, /aura\)/, 'no square glow');
  assert.equal(stickerSVG(pet, { kind: 'want', want: 'play' }), svg, 'pure');
  assert.notEqual(stickerSVG({ ...pet, mood: 5 }, { kind: 'want', want: 'play' }), svg, 'a sad cat looks sad');
  assert.ok(stickerSVG(null, {}));
});

test('the sticker renders to a webp under Telegram\'s 512 KB', { skip: !hasResvg && 'no resvg' }, async () => {
  for (const stage of [1, 4]) {
    const pet = { status: 'alive', stage, breed: stage === 4 ? 'mainecoon' : '', branch: '', mood: 80, hunger: 80, health: 90, look: randomLook(() => 0.7), equipped: {}, sleeping: false };
    const webp = await renderSticker(stickerSVG(pet, { kind: 'want', want: 'food' }));
    assert.equal(webp.toString('latin1', 8, 16), 'WEBPVP8L');
    assert.ok(webp.length < 512 * 1024, `${webp.length} bytes`);
  }
});
