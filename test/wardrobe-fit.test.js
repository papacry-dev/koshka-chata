import test from 'node:test';
import assert from 'node:assert/strict';
import { catSVG, mountCat, POSES } from '../public/cat-live.js';
import { BREEDS } from '../public/shared.js';
import { collarCurve, COLLAR_WRAP } from '../public/wardrobe-v2/render.js';

// A collar goes round the neck: under the chin, with the head, in every pose and
// in every frame between poses. It used to hang level on the chest in «Игра».
const nums = s => (s.match(/-?\d+(?:\.\d+)?(?:e-?\d+)?/g) || []).map(Number);
const neckOf = svg => /data-part="neck"[^>]*transform="([^"]+)"/.exec(svg)?.[1];

function checkNeck(transform, where) {
  const [x, , angle, sx] = nums(transform);
  assert.equal(x, 0, where + ': the collar is not pushed sideways off the chin');
  assert.equal(angle, 0, where + ': the collar turns with the head, not against it');
  assert.ok(sx > .65 && sx < 1.25, where + ': the collar keeps the width of the neck');
}

test('a V3 collar wraps the neck behind the chin in every pose, breed and stage', () => {
  const equipped = { neck: 'collars_03_02' };
  for (const breed of Object.keys(BREEDS)) for (const stage of [1, 2, 3, 4]) for (const branch of ['', 'sport', 'sweet'])
    for (const pose of POSES) {
      const svg = catSVG({ breed, stage, branch, gender: 'm', equipped }, pose, 'fit');
      const where = [breed, stage, branch, pose].join(' ');
      checkNeck(neckOf(svg), where);
      const head = svg.indexOf('data-part="head"'), neck = svg.indexOf('data-part="neck"');
      const outline = svg.indexOf('clip-path="url(#cat-fit-face)"');
      assert.ok(head < neck && neck < outline, where + ': the collar is drawn behind the face');
      assert.equal((svg.match(/<use href="#cat-fit-wd-neck-art"/g) || []).length, COLLAR_WRAP.strips, where);
    }
});

test('the wrapped collar is one continuous band that rises toward the ends', () => {
  const { half, strips } = COLLAR_WRAP;
  let prev = collarCurve(-half);
  for (let i = 1; i <= strips; i++) {
    const next = collarCurve(-half + 2 * half * i / strips);
    assert.ok(next[0] > prev[0], 'strips keep their order');
    prev = next;
  }
  const [cx, cy] = collarCurve(0), [ex, ey] = collarCurve(half);
  assert.ok(Math.abs(cx) < 1e-9 && Math.abs(cy) < 1e-9, 'the front of the collar stays under the chin');
  assert.ok(ey < -5 && ex < half, 'the ends go up and round, behind the cheeks');
  const svg = catSVG({ equipped: { neck: 'collars_11_02' } }, 'play', 'w');
  const matrices = [...svg.matchAll(/<g transform="matrix\(([^)]+)\)"><g clip-path="url\(#cat-w-wd-neck-cut(\d+)\)"/g)];
  assert.equal(matrices.length, strips);
  // Neighbouring strips meet at the same point, so there is no gap or step.
  for (let i = 1; i < strips; i++) {
    const x = -half + 2 * half * i / strips;
    const at = m => { const [a, b, , d, e, f] = nums(m[1]); return [a * x + e, b * x + f]; };
    const [x0, y0] = at(matrices[i - 1]), [x1, y1] = at(matrices[i]);
    assert.ok(Math.abs(x0 - x1) < .02 && Math.abs(y0 - y1) < .02, 'seam ' + i);
  }
});

test('the collar follows the head in the frames between poses too', t => {
  const media = Object.assign(new EventTarget(), { matches: false });
  const frames = new Map();
  let serial = 0;
  const browser = {
    window: { matchMedia: () => media }, document: { hidden: false },
    requestAnimationFrame(fn) { frames.set(++serial, fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
  };
  for (const [key, value] of Object.entries(browser)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
    globalThis[key] = value;
  }
  let parts = [];
  const host = new class extends EventTarget {
    set innerHTML(markup) {
      parts = Array.from(markup.matchAll(/data-part="([^"]+)"/g), ([, part]) => {
        const attrs = new Map();
        return { dataset: { part }, getAttribute: k => attrs.get(k), setAttribute: (k, v) => attrs.set(k, v),
          parentNode: { insertBefore(node, before) { node.nextElementSibling = before; } } };
      });
    }
    querySelectorAll() { return parts; }
    replaceChildren() { parts = []; }
  }();
  const pet = { breed: 'british', stage: 3, equipped: { neck: 'collars_03_02', chest: 'jewelry_05_02', back: 'backs_01_01' } };
  const actor = mountCat(host, pet, { onStroke() {}, onError: assert.fail, prefix: 'm' });
  let time = 0;
  const neck = () => parts.find(p => p.dataset.part === 'neck').getAttribute('transform');
  for (const pose of ['play', 'want', 'eat', 'sleep', 'happy', 'pet', 'litter', 'idle']) {
    actor.update(pet, pose);
    for (let i = 0; i < 40; i++) {
      const [[id, fn]] = frames;
      frames.delete(id);
      fn(time += 40);
      checkNeck(neck(), pose + ' frame ' + i);
      const tf = key => nums(parts.find(p => p.dataset.part === key).getAttribute('transform'));
      const [bx, , , bsx] = tf('wdBack'), [dx, , , span] = tf('body');
      assert.ok(bx - 17 * bsx <= dx + 86 * span + 6, pose + ' frame ' + i + ': the bag does not slide past the rump');
    }
  }
  actor.destroy();
});

// A back item hangs on the flank while sitting. Lying down or eating it rests on the
// back, over the body, and does not slide past the rump onto the tail.
const attr = (svg, part) => nums(new RegExp(`data-part="${part}"[^>]*transform="([^"]+)"`).exec(svg)[1]);
function checkBack(back, body, where) {
  const at = ([x, y, a, sx, sy], [u, v]) => {
    const r = a * Math.PI / 180;
    return [x + sx * u * Math.cos(r) - sy * v * Math.sin(r), y + sx * u * Math.sin(r) + sy * v * Math.cos(r)];
  };
  // The art of a back item spans x -136…-17 and y -124…-18 before wdBack (see piece()).
  const [right] = at(back, [-17, -71]), [mid, midY] = at(back, [-77, -71]);
  const [rump] = at(body, [86, -40]), [, top] = at(body, [0, -141]);
  assert.ok(right <= rump + 6, `${where}: the bag ends ${Math.round(right - rump)} past the rump`);
  assert.ok(mid > body[0] - 20, `${where}: the bag stays on the back, not in front of the face`);
  assert.ok(midY > top - 45 && midY < 0, `${where}: the bag sits on the back, not above it`);
}
test('lying down or eating, a back item rests on the back and not on the tail', () => {
  for (const breed of Object.keys(BREEDS)) for (const stage of [1, 2, 3, 4]) for (const branch of ['', 'sport', 'sweet'])
    for (const id of ['backs_01_01', 'backs_14_03', 'backs_22_01'])
      for (const equipped of [{ back: id }, { back: id, body: 'clothes_08_02' }]) for (const pose of ['eat', 'sleep']) {
        const svg = catSVG({ breed, stage, branch, gender: 'f', equipped }, pose, 'b');
        checkBack(attr(svg, 'wdBack'), attr(svg, 'body'), [breed, stage, branch, id, equipped.body || '', pose].join(' '));
      }
});
