import test from 'node:test';
import assert from 'node:assert/strict';
import { catSVG, emotionFor, EMOTIONS } from '../public/cat-live.js';
import { stickerSVG, sceneSVG } from '../src/scene.js';
import { randomLook } from '../public/shared.js';

const cat = (over = {}) => ({ status: 'alive', stage: 3, breed: '', branch: '', mood: 70, hunger: 80, health: 90, clean: 90, look: randomLook(() => 0.4), equipped: {}, ...over });

test('the cat shows the strongest feeling', () => {
  assert.equal(emotionFor(cat()), null, 'all fine: just the pose');
  assert.equal(emotionFor(cat({ clean: 10 })), 'disgust', 'a dirty tray');
  assert.equal(emotionFor(cat({ offended: true })), 'offended');
  assert.equal(emotionFor(cat({ offended: true, mood: 5 })), 'angry');
  assert.equal(emotionFor(cat({ hunger: 10 })), 'hungry');
  assert.equal(emotionFor(cat({ mood: 20 })), 'sad');
  assert.equal(emotionFor(cat({ health: 20, clean: 0 })), 'sick', 'sick beats everything but sleep');
  assert.equal(emotionFor(cat({ sleeping: true, health: 20 })), 'sleep');
  assert.equal(emotionFor(cat({ want: { kind: 'play' } })), 'want');
  assert.equal(emotionFor(cat({ mood: 99 })), 'love');
  assert.equal(emotionFor(cat({ clean: 10 }), 'feed'), null, 'a care reaction shows as it is');
});

test('every emotion draws a valid SVG with no text, for kittens and old cats', () => {
  for (const emo of Object.keys(EMOTIONS)) {
    for (const stage of [1, 4]) {
      const svg = catSVG(cat({ stage }), 'idle', 'x', emo);
      assert.doesNotMatch(svg, /NaN|undefined|<text/, emo);
      const ids = new Set([...svg.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
      for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) assert.ok(ids.has(ref), `${emo}: missing #${ref}`);
    }
  }
  assert.notEqual(catSVG(cat(), 'idle', 'x', 'angry'), catSVG(cat(), 'idle', 'x'), 'an emotion changes the drawing');
});

test('asking: the paw is drawn in front of the face', () => {
  const svg = catSVG(cat(), 'want', 'x');
  assert.ok(svg.indexOf('data-part="leg-1"') > svg.indexOf('data-part="head"'));
  const calm = catSVG(cat(), 'idle', 'x');
  assert.ok(calm.indexOf('data-part="leg-1"') < calm.indexOf('data-part="head"'));
});

test('the «мяу» sticker and chat pictures show the feeling', () => {
  const plain = stickerSVG(cat(), { kind: 'want', want: 'litter' });
  assert.notEqual(stickerSVG(cat({ clean: 5 }), { kind: 'want', want: 'litter' }), plain, 'a dirty tray: disgust');
  assert.equal(stickerSVG(cat(), { kind: 'want', want: 'litter' }), plain, 'pure');
  const ignored = (offended) => sceneSVG(cat({ offended }), { kind: 'ignored', want: 'play', hour: 12 });
  assert.notEqual(ignored(true), ignored(false), 'ignored and offended: «хмф»');
});
