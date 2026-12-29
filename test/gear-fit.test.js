import test from 'node:test';
import assert from 'node:assert/strict';
import { catSVG, POSES } from '../public/cat-live.js';
import { BREEDS } from '../public/shared.js';
import { hatSize, GEAR_FRAME } from '../public/wardrobe-v2/render.js';

// Seven things at once from seven sections of the V3 wardrobe; a costume is checked separately.
const ALL = { head: 'hats_24_02', face: 'glasses_05_04', neck: 'collars_13_03', chest: 'jewelry_21_01',
  body: 'clothes_04_04', leash: 'leashes_08_03', back: 'backs_14_02' };
const nums = s => (s.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) || []).map(Number);
const outer = svg => Number(/<g transform="scale\(([\d.]+)\)">/.exec(svg)[1]);
const tf = (svg, part) => nums(new RegExp(`data-part="${part}"[^>]*transform="([^"]+)"`).exec(svg)[1]);
const wear = (svg, id) => nums(new RegExp(`data-wear="${id}" transform="([^"]+)"`).exec(svg)[1]);
// The hat's scale in the picture's units: the cat's size × her head × the hat on the head.
const hatScale = svg => outer(svg) * tf(svg, 'head')[3] * wear(svg, ALL.head)[2];

test('dressed, she keeps the size of her age and breed', () => {
  for (const breed of ['', 'british', 'siamese']) {
    const sizes = [1, 2, 3, 4].map(stage => outer(catSVG({ breed, stage, equipped: ALL })));
    assert.deepEqual(sizes, [...sizes].sort((a, b) => a - b), breed + ': a dressed kitten is smaller than a dressed adult');
    assert.ok(sizes[0] < sizes[2] * .93, breed + ': and visibly so ' + sizes);
    for (const stage of [1, 2, 3]) {
      assert.equal(outer(catSVG({ breed, stage, equipped: ALL })), outer(catSVG({ breed, stage })), `${breed} ${stage}: things do not shrink her`);
    }
  }
  for (const [breed, def] of Object.entries(BREEDS)) if (def.big) {
    assert.ok(outer(catSVG({ breed, stage: 3, equipped: ALL })) >= outer(catSVG({ stage: 3, equipped: ALL })), breed + ': a big breed stays big');
  }
});

test('a kitten wears a kitten-sized hat, a wise cat a big one', () => {
  for (const look of [{}, { ears: 'fold' }, { ears: 'lynx' }]) {
    const hats = [1, 2, 3, 4].map(stage => hatScale(catSVG({ stage, look, equipped: ALL })));
    assert.ok(hats[0] < hats[2] * .95, `${JSON.stringify(look)}: the kitten's hat is smaller: ${hats}`);
    // a wise cat in a tall hat may be drawn a touch smaller to keep the hat in the picture
    assert.ok(hats[0] < hats[1] && hats[1] < hats[2] && hats[3] >= hats[2] * .97, 'and they grow with her: ' + hats);
  }
  assert.equal(hatSize(.97), 1, 'an adult head is the measure');
  assert.ok(hatSize(1.1) < 1 && hatSize(1.21) < hatSize(1.1) && hatSize(.94) === 1);
  // the old hats grow the same way
  const old = stage => nums(/data-part="head"[^]*?<g transform="scale\(([\d.]+)\)"><g transform="translate\(0 -75\)/.exec(catSVG({ stage, equipped: { head: 'tophat' } }))?.[1] ?? '1')[0];
  assert.ok(old(1) < 1 && old(3) === 1);
});

test('nothing leaves the picture: a tall hat or a wide bag makes only the biggest cats a little smaller', () => {
  for (const breed of Object.keys(BREEDS)) for (const stage of [1, 2, 3, 4]) for (const branch of ['', 'sweet', 'sport']) {
    const svg = catSVG({ breed, stage, branch, equipped: ALL });
    const s = outer(svg), [, hy, , hs] = tf(svg, 'head'), [, y, size] = wear(svg, ALL.head);
    const top = -(hy + hs * (y - 124 * size)) * s;
    assert.ok(top <= GEAR_FRAME.top + 4, `${breed} ${stage} ${branch}: the hat top at ${top.toFixed(1)}`);
    const [bx, , , bsx] = tf(svg, 'wdBack'), [lx, , , lsx] = tf(svg, 'wdLeash');
    assert.ok((bx - 136 * bsx) * s >= -200 && (lx + 143 * lsx) * s <= 200, `${breed} ${stage} ${branch}: the bag and the leash stay in`);
    assert.ok(s <= outer(catSVG({ breed, stage, branch })) + 1e-9, 'never bigger than without things');
  }
});

test('layers back to front: clothes, the bag and its strap, the leash, the collar, glasses and hat', () => {
  for (const body of ['clothes_04_04', 'costumes_03_01', undefined]) { // this costume leaves the hat and the bag on
    const svg = catSVG({ stage: 3, equipped: { ...ALL, body } }, 'idle', 'l');
    const at = key => { const i = svg.indexOf(key); assert.ok(i > 0, key); return i; };
    const order = [body ? 'data-part="wdBody"' : null, 'data-part="wdBack"', 'data-part="wdPack"', 'data-part="wdLeash"',
      `data-wear="${ALL.neck}"`, `data-wear="${ALL.face}"`, `data-wear="${ALL.head}"`].filter(Boolean).map(at);
    assert.deepEqual(order, [...order].sort((a, b) => a - b), (body || 'no clothes') + ': ' + order);
    assert.ok(at('data-part="wdBack"') < at('data-part="leg-1"'), 'the forelegs stay in front of the bag');
    if (body) assert.ok(at('data-part="wdBack"') < at('data-part="wdShoulder-1"'), 'and so do the sleeves');
  }
});

test('in every pose the things sit on her: nothing hangs in the air', () => {
  const at = ([x, y, a, sx, sy], [u, v]) => {
    const r = a * Math.PI / 180;
    return [x + sx * u * Math.cos(r) - sy * v * Math.sin(r), y + sx * u * Math.sin(r) + sy * v * Math.cos(r)];
  };
  for (const stage of [1, 2, 3, 4]) for (const breed of ['', 'mainecoon', 'sphynx']) for (const pose of POSES) {
    const svg = catSVG({ breed, stage, equipped: ALL }, pose, 'f');
    const where = `${breed || 'plain'} ${stage} ${pose}`;
    const body = tf(svg, 'body');
    // (lying down the coat is a little taller than the body it covers: coatScale in cat-live.js)
    assert.deepEqual(tf(svg, 'wdBody').slice(0, 4), body.slice(0, 4), where + ': the clothes are on the body');
    for (const part of ['wdLeash', 'wdPack']) assert.deepEqual(tf(svg, part).slice(0, 3), body.slice(0, 3), `${where}: ${part} is fixed to the body`);
    // the middle of the bag (art -136…-17 × -124…-18 before wdBack) lies on the body, not beside it
    const [bx, by] = at(tf(svg, 'wdBack'), [-76, -71]);
    const [left] = at(body, [-110, -70]), [right] = at(body, [110, -70]), [, top] = at(body, [0, -150]);
    assert.ok(bx > left - 30 && bx < right + 30 && by > top - 30 && by < 10, `${where}: the bag at ${bx.toFixed(0)},${by.toFixed(0)}`);
  }
});
