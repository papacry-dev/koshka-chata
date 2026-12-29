import test from 'node:test';
import assert from 'node:assert/strict';
import { AGES, catSVG, POSES } from '../public/cat-live.js';
import { BREEDS } from '../public/shared.js';

const [, kitten, teen, adult, wise] = AGES;
const nums = s => (s.match(/-?\d+(?:\.\d+)?/g) || []).map(Number);
const head = svg => nums(/data-part="head" transform="([^"]+)"/.exec(svg)[1]);
const outer = svg => nums(/<g transform="scale\(([\d.]+)\)">/.exec(svg)[1])[0];

test('each age reads at a glance: a big-headed kitten, a leggy teenager, a broad wise cat', () => {
  assert.ok(kitten.head > teen.head && kitten.head > adult.head + .2, 'a kitten is mostly head');
  assert.ok(kitten.eyes > 1.1 && kitten.paw > 1, 'with big eyes and big paws');
  assert.ok(kitten.leg < .85 && kitten.tail < .8, 'on short legs, with a short tail');
  assert.ok(teen.leg > 1.1 && teen.legW < .9 && teen.width === Math.min(...AGES.slice(1).map(a => a.width)), 'a teenager is all legs and slim');
  assert.ok(teen.tail > 1, 'with a long tail');
  assert.deepEqual([adult.head, adult.eyes, adult.leg, adult.legW, adult.paw, adult.tail], [.97, 1, 1, 1, 1, 1], 'an adult is the measure');
  assert.ok(wise.width > adult.width && wise.height > adult.height, 'a wise cat is broad');
  const scales = AGES.slice(1).map(a => a.scale);
  assert.deepEqual(scales, [...scales].sort((a, b) => a - b), 'and they keep growing');
});

test('only a wise cat gets grey on the muzzle, brows and a calm, half-lowered gaze', () => {
  for (const stage of [1, 2, 3, 4]) {
    const svg = catSVG({ stage, look: { fur: '#2e2a2b' } }, 'idle', 'a');
    const wise = stage === 4;
    assert.equal(svg.includes('clip-path="url(#cat-a-calm)"'), wise, 'calm lids, stage ' + stage);
    assert.equal(svg.includes('id="cat-a-calm"'), wise);
    assert.equal(svg.includes('fill="#e4e0e6"'), wise, 'grey muzzle, stage ' + stage);
    assert.equal((svg.match(/stroke="#f4f0f2"/g) || []).length, wise ? 2 : 0, 'two grey brows');
  }
  // the lids blink and shut with the eye: they are inside the blinking part
  const svg = catSVG({ stage: 4 }, 'sleep', 'b');
  assert.match(svg, /data-part="blink0" visibility="hidden"><g clip-path="url\(#cat-b-calm\)">/);
});

test('the head is biggest on a kitten and the breed still sets the size', () => {
  const sizes = [1, 2, 3, 4].map(stage => head(catSVG({ stage }))[3]);
  assert.ok(sizes[0] === Math.max(...sizes), 'a kitten has the biggest head for her body: ' + sizes);
  for (const [breed, def] of Object.entries(BREEDS)) if (def.big) for (const stage of [1, 4]) {
    assert.ok(outer(catSVG({ breed, stage })) > outer(catSVG({ stage })), `${breed} ${stage}: a big breed is bigger`);
  }
  assert.ok(outer(catSVG({ stage: 1 })) < outer(catSVG({ stage: 4 })), 'and a kitten is smaller than a wise cat');
});

test('every age draws legs, paws and tail in every pose without broken numbers', () => {
  for (const stage of [1, 2, 3, 4]) for (const pose of POSES) {
    const svg = catSVG({ stage, look: { pattern: 'tabby' } }, pose, 'p');
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/, `${stage} ${pose}`);
    const age = AGES[stage];
    if (age.leg !== 1) assert.ok(svg.includes(`scale(${age.legW} ${age.leg})`), 'legs: ' + stage);
    if (age.tail !== 1) assert.ok(svg.includes(`scale(${age.tail}) translate(-49 29)`), 'tail: ' + stage);
  }
});
