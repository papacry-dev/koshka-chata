import test from 'node:test';
import assert from 'node:assert/strict';
import { getEventListeners } from 'node:events';
import { mountCat } from '../public/cat-live.js';

// Minimal SVG surface for the animation controller, without a browser dependency.
class Actor extends EventTarget {
  classList = { contains: name => name === 'cat-hit' };
  getBoundingClientRect() { return { left:0, top:0, width:400, height:370 }; }
  set innerHTML(markup) {
    this.parts = Array.from(markup.matchAll(/data-part="([^"]+)"/g), ([, part]) => {
      const attrs = new Map();
      return {
        dataset: { part },
        getAttribute: key => attrs.get(key),
        setAttribute: (key, value) => attrs.set(key, value),
        parentNode: { insertBefore(node, before) { node.nextElementSibling = before; } },
      };
    });
  }
  querySelectorAll() { return this.parts; }
  replaceChildren() { this.parts = []; }
  pointer(type, x, y) {
    this.dispatchEvent(Object.assign(new Event(type), {
      pointerId:1, isPrimary:true, button:0, clientX:x, clientY:y,
    }));
  }
}

test('one animation across updates, one stroke per drag, pause and teardown', t => {
  const host = new Actor();
  const media = Object.assign(new EventTarget(), { matches:false });
  const frames = new Map();
  let serial = 0, strokes = 0;
  const browser = {
    window: { matchMedia: () => media },
    document: { hidden:false },
    requestAnimationFrame(fn) { frames.set(++serial,fn); return serial; },
    cancelAnimationFrame(id) { frames.delete(id); },
  };
  for (const [key, value] of Object.entries(browser)) {
    const original = Object.getOwnPropertyDescriptor(globalThis,key);
    t.after(() => original ? Object.defineProperty(globalThis,key,original) : delete globalThis[key]);
    globalThis[key] = value;
  }
  function tick(time) {
    assert.equal(frames.size,1);
    const [[id,fn]] = frames;
    frames.delete(id);
    fn(time);
  }
  const pet = { look:{ pattern:'calico' }, stage:1 };
  const actor = mountCat(host, pet, { onStroke() { strokes++; }, onError:assert.fail });
  const parts = host.parts;
  const head = parts.find(el => el.dataset.part === 'head');
  tick(1);
  const start = head.getAttribute('transform');
  for (let i=0; i<10; i++) actor.update({ ...pet, mood:95 }, 'happy');
  assert.equal(host.parts,parts);
  tick(41);
  assert.notEqual(head.getAttribute('transform'),start);

  host.pointer('pointerdown',100,100);
  host.pointer('pointermove',102,170);
  host.pointer('pointercancel',102,170);
  assert.equal(strokes,0);
  for (let i=1; i<=2; i++) {
    host.pointer('pointerdown',130,140);
    host.pointer('pointermove',165,140);
    actor.update(pet,'pet');
    host.pointer('pointermove',104,140);
    host.pointer('pointerup',104,140);
    assert.equal(strokes,i);
  }
  actor.pause(true);
  assert.equal(frames.size,0);
  actor.pause(false);
  tick(1300);
  media.matches = true;
  media.dispatchEvent(new Event('change'));
  actor.update(pet,'sleep');
  assert.equal(frames.size,0);
  assert.equal(parts.find(el => el.dataset.part === 'lid0').getAttribute('visibility'),'visible');
  media.matches = false;
  media.dispatchEvent(new Event('change'));
  tick(1400);
  actor.destroy();
  assert.equal(frames.size,0);
  assert.equal(getEventListeners(media,'change').length,0);
  for (const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture','click']) {
    assert.equal(getEventListeners(host,type).length,0);
  }
});
