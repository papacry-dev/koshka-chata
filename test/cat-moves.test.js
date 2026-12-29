import test from 'node:test';
import assert from 'node:assert/strict';
import { canMove, nextGap, pickMove, planMove, planReturn, moveFrame, rootStyle, MOVE_GAP, RETURN } from '../public/cat-moves.js';
import { catSVG, mountCat, MOVE_POSES, POSES, poseFor } from '../public/cat-live.js';
import { moveRoom } from '../public/room.js';

const room = { reach: 90, sill: { x: -120, y: -210, s: .42 }, ball: { x: 150, y: 20 } };
const KINDS = ['stroll', 'wash', 'stretch', 'jump', 'chase', 'roll'];
const frames = plan => Array.from({ length: Math.ceil(plan.total * 30) + 1 }, (_, i) => moveFrame(plan, i / 30));
const home = ({ x, y, sx, sy, r }) => Math.abs(x) < .01 && Math.abs(y) < .01 && sx === 1 && sy === 1 && r === 0;

test('she moves on her own only awake, healthy, calm, and once in 20 to 40 s', () => {
  const cat = { mood: 60, hunger: 80, health: 90, clean: 80 };
  assert.ok(canMove(cat, poseFor(cat)));
  assert.ok(canMove({ ...cat, mood: 90 }, 'happy', 'love'), 'content, even in love');
  assert.ok(!canMove({ ...cat, sleeping: true }, 'sleep'), 'not in her sleep');
  assert.ok(!canMove({ ...cat, health: 20 }, 'sick'), 'not when she is ill');
  assert.ok(!canMove({ ...cat, health: 30 }, 'idle'), 'not when she is ill, whatever the pose');
  for (const pose of ['eat', 'play', 'pet', 'litter', 'want', 'hungry', 'sad']) assert.ok(!canMove(cat, pose), pose);
  assert.ok(!canMove(cat, 'idle', 'surprised') && !canMove(cat, 'idle', 'disgust'));
  assert.deepEqual(MOVE_GAP, [20, 40]);
  assert.equal(nextGap(() => 0), 20);
  assert.equal(nextGap(() => .999999).toFixed(3), '40.000');
});

test('an idle move: never the same twice running, a jump only with a sill, a chase only with the ball', () => {
  const seen = new Set();
  for (let i = 0; i < 100; i++) {
    const random = () => i / 100;
    for (const last of [null, ...KINDS]) {
      const kind = pickMove({ sill: true, ball: true }, last, random);
      assert.notEqual(kind, last);
      seen.add(kind);
    }
    assert.ok(!['jump', 'chase'].includes(pickMove({}, null, random)), 'nothing to jump on, no ball');
  }
  assert.deepEqual([...seen].sort(), ['chase', 'jump', 'stroll', 'wash']);
});

test('every move starts and ends at home, stays finite and takes a few seconds', () => {
  for (const kind of KINDS) {
    for (const random of [() => .1, () => .9]) {
      const plan = planMove(kind, room, random);
      assert.ok(plan.total >= 2 && plan.total <= 7, `${kind}: ${plan.total} s`);
      const all = frames(plan);
      assert.ok(home(all[0].root), kind + ' starts at home');
      assert.ok(home(all.at(-1).root) && all.at(-1).done, kind + ' ends at home');
      for (const { root, pose } of all) {
        assert.ok(POSES.includes(pose), pose);
        for (const value of Object.values(root)) assert.ok(Number.isFinite(value), kind);
        assert.ok(Math.abs(root.x) <= 200 && root.y <= 40 && root.y >= -330, `${kind}: stays in the room`);
      }
      for (const value of Object.values(rootStyle(all[5].root))) assert.doesNotMatch(value, /NaN|undefined/);
    }
  }
});

test('the moves do what they say', () => {
  const sitting = frames(planMove('jump', room)).filter(f => f.pose === 'idle');
  assert.ok(sitting.length && sitting.every(f => f.root.x === -120 && f.root.y === -210 && f.root.sx === .42), 'up on the sill, smaller');
  assert.ok(sitting.some(f => f.look?.[0] < 0), 'looks out of the window');
  const stroll = frames(planMove('stroll', room, () => .1));
  assert.ok(Math.min(...stroll.map(f => f.root.x)) < -60, 'a stroll goes somewhere');
  assert.ok(stroll.filter(f => f.pose === 'walk').every(f => f.dir !== 0), 'walking, she looks where she goes');
  const chase = frames(planMove('chase', room));
  assert.ok(chase.some(f => f.ball === 1) && chase.at(-1).ball === 0, 'the ball rolls off and comes back');
  assert.ok(Math.max(...chase.map(f => f.root.x)) > 40, 'she runs to the ball');
  const roll = frames(planMove('roll', room));
  const back = roll.filter(f => f.root.r === 180);
  assert.ok(back.length > 30, 'on her back for a while');
  assert.ok(back.every(f => f.root.y < -150), 'turned round her middle: the head on the rug, the paws up');
  assert.ok(roll.every(f => f.root.r >= 0 && f.root.r < 360));
});

test('interrupted anywhere, she is home in a moment, on her back she rolls on over', () => {
  for (const kind of KINDS) for (const frame of frames(planMove(kind, room)).filter((_, i) => i % 7 === 3)) {
    const back = planReturn(frame);
    assert.equal(back.total, RETURN);
    const end = moveFrame(back, RETURN);
    assert.ok(home(end.root) && end.done, `${kind}: home after an interruption`);
    if (frame.root.r) assert.ok(moveFrame(back, RETURN / 2).pivot, 'rolls round her middle');
  }
});

test('the room: the sill is up and to the left, the ball to the right, nothing measured, nothing to do', () => {
  const boxes = {
    cat: { left: -4, top: 105, width: 400, height: 370 },
    art: { left: 0, top: 0, right: 393, width: 393, height: 560 },
    ball: { left: 290, top: 430, width: 78, height: 78 },
    name: { bottom: 100 },
  };
  const r = moveRoom(boxes, 330);
  assert.ok(r.sill.x < -60 && r.sill.y < -150 && r.sill.s >= .34 && r.sill.s <= .55, JSON.stringify(r.sill));
  assert.ok(r.ball.x > 80 && r.ball.y > 0);
  assert.ok(r.reach > 40);
  assert.equal(moveRoom({ ...boxes, ball: null }, 330).ball, null, 'the ball is behind the tray');
  assert.deepEqual(moveRoom({ ...boxes, cat: { width: 0 } }, 330), {}, 'the room is not laid out yet');
});

test('the rig: each move pose draws a complete cat, dressed or not', () => {
  const equipped = { body: 'clothes_04_04', neck: 'collars_13_03', back: 'backs_14_02', leash: 'leashes_08_03', head: 'hats_24_02', face: 'glasses_05_04' };
  for (const pose of MOVE_POSES) for (const pet of [{ stage: 1 }, { stage: 4, breed: 'mainecoon', equipped }]) {
    const svg = catSVG(pet, pose, 'm');
    assert.doesNotMatch(svg, /NaN|undefined|Infinity/, pose);
    if (pet.equipped) {
      const read = key => svg.match(new RegExp(`data-part="${key}" transform="([^"]+)"`))?.[1];
      const place = key => read(key).replace(/scale\(([-\d.]+) /, 'scale(');
      assert.equal(read('wdBody'), read('body'), pose + ': the suit sits on the body');
      assert.equal(place('wdLeash'), place('body'), pose + ': the leash is hooked to the body (its width has a cap)');
    }
  }
  const wash = catSVG({ stage: 3 }, 'wash', 'w');
  assert.ok(wash.indexOf('data-part="leg-1"') > wash.indexOf('data-part="head"'), 'washing, the paw is in front of the face');
});

test('playing a move: the actor is carried and comes back, taps still land, reduced motion stays put', t => {
  const media = Object.assign(new EventTarget(), { matches: false });
  const queue = new Map();
  let serial = 0;
  const browser = {
    window: { matchMedia: () => media }, document: { hidden: false },
    requestAnimationFrame(fn) { queue.set(++serial, fn); return serial; },
    cancelAnimationFrame(id) { queue.delete(id); },
  };
  for (const [key, value] of Object.entries(browser)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
    globalThis[key] = value;
  }
  let parts = [];
  const host = new class extends EventTarget {
    style = {};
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
  const seen = [], ended = [];
  const pet = { stage: 2, equipped: { body: 'clothes_04_04' } };
  const actor = mountCat(host, pet, { onStroke() {}, onError: assert.fail, onMove: f => seen.push(f), onMoveEnd: k => ended.push(k) });
  let time = 0;
  const tick = n => { for (let i = 0; i < n; i++) { const [[id, fn]] = queue; queue.delete(id); fn(time += 1000 / 30); } };
  tick(2);
  assert.ok(actor.height() > 200 && actor.height() < 420);
  const plan = planMove('jump', room);
  assert.ok(actor.move(plan) && actor.moving());
  tick(40);
  assert.match(host.style.translate, /^-?\d/, 'carried over the room');
  assert.match(host.style.scale, /^0\.\d+ 0\.\d+$/, 'smaller up on the sill');
  actor.update(pet, 'idle');
  assert.ok(actor.moving(), 'a plain update does not cut a move short');
  actor.stop();
  tick(Math.ceil(RETURN * 30) + 2);
  assert.ok(!actor.moving() && host.style.translate === '' && host.style.scale === '', 'home again');
  assert.deepEqual(ended, ['return']);
  assert.equal(seen.at(-1), null);
  actor.move(planMove('wash', room));
  tick(Math.ceil(3.6 * 30) + 3);
  assert.deepEqual(ended, ['return', 'wash']);
  media.matches = true;
  media.dispatchEvent(new Event('change'));
  assert.equal(actor.move(planMove('stroll', room)), false, 'reduced motion: she stays where she is');
  actor.destroy();
});
