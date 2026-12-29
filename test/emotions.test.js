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

test('event stickers: proud growth, a surprised gift, illness, sad to leave and surprised in a new home', () => {
  const plain = stickerSVG(cat(), { kind: 'want', want: 'play' });
  const bang = /#ff9f1c/, bandage = /#9aa3b5/;
  const tears = (svg) => (svg.match(/#8cddff/g) || []).length; // every cat has one hidden tear; a sad face adds two streams
  for (const re of [bang, bandage]) assert.doesNotMatch(plain, re, 'the «мяу» sticker has none of these');
  const growth = stickerSVG(cat(), { kind: 'growth' });
  const gift = stickerSVG(cat(), { kind: 'gift' });
  const sick = stickerSVG(cat({ health: 30 }), { kind: 'sick' });
  const away = stickerSVG(cat(), { kind: 'moved', away: true });
  const arrived = stickerSVG(cat(), { kind: 'moved' });
  assert.notEqual(growth, plain, 'proud, not asking');
  assert.doesNotMatch(growth, bang);
  assert.match(gift, bang, '«!!»: look what I found');
  assert.match(sick, bandage);
  assert.ok(tears(away) > tears(plain), 'tears');
  assert.match(arrived, bang, 'a new place');
  assert.match(stickerSVG(cat({ sleeping: true }), { kind: 'growth' }), /#5d66b8/, 'grows in her sleep: z z z');
  for (const svg of [growth, gift, sick, away, arrived]) {
    assert.doesNotMatch(svg, /NaN|undefined|<text/);
    assert.match(svg, /width="512" height="512"/);
  }
  assert.equal(stickerSVG(cat(), { kind: 'gift' }), gift, 'pure');
  const frame = (svg) => svg.match(/viewBox="([^"]*)"/)[1];
  assert.equal(frame(gift), frame(plain), 'an average cat: the frame of a «мяу»');
  const big = cat({ stage: 4, breed: 'mainecoon' });
  const [x, y, size] = frame(stickerSVG(big, { kind: 'gift' })).split(' ').map(Number);
  assert.ok(size > 340 && y < -385 && x < -170, 'a big old cat: room for her ears and «!!»');
  assert.equal(frame(stickerSVG(big, { kind: 'want', want: 'play' })), '-170 -385 340 340', 'the «мяу» sticker is as it was');
});
