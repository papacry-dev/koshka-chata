import test from 'node:test';
import assert from 'node:assert/strict';
import { boxFrameSVG, boxGIF, FRAMES } from '../src/box-card.js';

const look = { fur: '#f39a4c', pattern: 'tabby', eyes: '#58c46b' };

test('«Позвать»: the box rests, then rustles; no words in the picture (the server has no fonts)', () => {
  const frames = Array.from({ length: FRAMES }, (_, i) => boxFrameSVG(look, i));
  for (const f of frames) {
    assert.match(f, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" width="320" height="320"/);
    assert.match(f, /#c99b67/, 'the cardboard box is drawn');
    assert.doesNotMatch(f, /<text/);
    assert.doesNotMatch(f, /class="pet egg/, 'the box is placed in the frame, not as the game\'s animated picture');
  }
  assert.match(frames[0], /rotate\(0 100 198\)/, 'at rest at first');
  assert.match(frames[11], /rotate\(7 100 198\)/, 'then it twitches');
  assert.match(frames[11], /width="230" height="253"/, 'the box is drawn large');
  assert.notEqual(frames[0], frames[12]);
});

test('for two the box is pink and a heart flies out; the group box has no hearts', () => {
  const heart = /M0 -6C6 -15 18 -7 9 3/;
  assert.ok(Array.from({ length: FRAMES }, (_, i) => boxFrameSVG(look, i, { pair: true })).some((f) => heart.test(f)));
  assert.ok(Array.from({ length: FRAMES }, (_, i) => boxFrameSVG(look, i)).every((f) => !heart.test(f)));
  assert.match(boxFrameSVG(look, 0, { pair: true }), /#ffd6e2/);
});

test('the loop is a small GIF, drawn once per look', async (t) => {
  const gif = await boxGIF(look);
  if (!gif) return t.skip('no renderer here (@resvg/resvg-js is optional)');
  assert.equal(gif.subarray(0, 6).toString(), 'GIF89a');
  assert.ok(gif.length < 1e6, `Telegram takes a GIF by link up to 1 MB: ${gif.length}`);
  assert.equal(await boxGIF(look), gif, 'the same look comes from the cache');
  assert.notEqual(await boxGIF(look, { pair: true }), gif);
});
