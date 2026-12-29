import test from 'node:test';
import assert from 'node:assert/strict';
import { ambientFx, petBurst, tapBurst } from '../public/room.js';
import { headAnchor, poseFor, emotionFor, POSES } from '../public/cat-live.js';
import { BREEDS } from '../public/shared.js';

const cat = (over = {}) => ({ stage: 3, mood: 60, hunger: 80, clean: 80, health: 90, ...over });
const fx = pet => ambientFx(pet, poseFor(pet), emotionFor(pet));

test('quiet effects follow the state: sparkles content, sweat hungry, a smell over a dirty tray', () => {
  assert.deepEqual(fx(cat()), { sparkle: false, sweat: false, stink: false }, 'all fine, nothing over her');
  assert.equal(fx(cat({ mood: 80 })).sparkle, true, 'content');
  assert.equal(fx(cat({ mood: 99 })).sparkle, true, 'in love: hearts in the eyes and sparkles');
  assert.equal(ambientFx(cat({ mood: 80 }), 'happy', 'surprised').sparkle, false, 'surprised: a different face');
  assert.equal(fx(cat({ hunger: 10 })).sweat, true);
  assert.equal(fx(cat({ hunger: 10, clean: 5 })).sweat, true, 'still hungry behind a face of disgust');
  assert.equal(fx(cat({ hunger: 10, health: 20 })).sweat, false, 'sick: the sick face has its own drop');
  assert.equal(fx(cat({ clean: 25 })).stink, true);
  assert.equal(fx(cat({ clean: 26 })).stink, false);
  const asleep = cat({ sleeping: true, mood: 90, hunger: 10, clean: 10 });
  assert.deepEqual(fx(asleep), { sparkle: false, sweat: false, stink: true }, 'asleep: only the tray still smells');
  assert.equal(ambientFx(cat({ mood: 90 }), poseFor(cat({ mood: 90 }), 'feed')).sparkle, false, 'busy eating');
});

test('stroking: hearts, and notes as well when she purrs; nothing in her sleep', () => {
  const kinds = pet => petBurst(pet).map(([kind]) => kind).sort().join();
  assert.equal(kinds(cat({ mood: 50 })), 'heart,heart,heart');
  assert.equal(kinds(cat({ mood: 90 })), 'heart,heart,note,note');
  assert.deepEqual(petBurst(cat({ sleeping: true })), []);
  for (const mood of [50, 90]) for (const [, x, y, delay, sway] of petBurst(cat({ mood }))) {
    assert.ok(Math.abs(x) > .5 && Math.abs(x) <= 1.1, 'by the ears, round the speech bubble');
    assert.ok(y < 0 && y > -1, 'from the head, not from the paws');
    assert.ok(delay >= 0 && delay < 700, 'all of it within the stroke');
    assert.equal(Math.sign(x), sway, 'drifts outwards');
  }
});

test('a tap: one heart or note from the head, never in her sleep', () => {
  assert.equal(tapBurst(cat({ sleeping: true })), null);
  assert.equal(tapBurst(cat({ mood: 50 }), () => .2)[0], 'heart');
  assert.equal(tapBurst(cat({ mood: 90 }), () => .7)[0], 'note');
  const [, left] = tapBurst(cat(), () => .1), [, right] = tapBurst(cat(), () => .9);
  assert.ok(left < 0 && right > 0, 'either side of the head');
});

test('the head anchor sits over the paws and follows pose, age and breed', () => {
  for (const breed of Object.keys(BREEDS)) for (const stage of [1, 2, 3, 4]) for (const pose of POSES) {
    const { x, y, r } = headAnchor({ breed, stage }, pose);
    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(r), `${breed} ${stage} ${pose}`);
    assert.ok(y < -40 && y > -340 && Math.abs(x) < 120 && r > 50 && r < 160, `${breed} ${stage} ${pose}: inside the picture`);
  }
  assert.ok(headAnchor(cat(), 'eat').y > headAnchor(cat(), 'idle').y + 60, 'eating, the head is down at the bowl');
  assert.ok(headAnchor({ breed: 'mainecoon', stage: 4 }).y < headAnchor({ stage: 1 }).y, 'a big old cat is taller than a kitten');
  assert.deepEqual(headAnchor(cat(), 'nonsense'), headAnchor(cat(), 'idle'));
});
