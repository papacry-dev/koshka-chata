// What the cat does on her own in the room: a stroll, washing, a jump onto the windowsill, chasing the
// ball, a stretch after sleep, rolling over when stroked a lot. Drawing only: nothing here changes the game.
// Pure functions, so the timing can be tested without a browser. cat-live.js plays a plan, room.js picks it.

// Seconds of quiet between two moves, picked at random each time.
export const MOVE_GAP = [20, 40];
// A care reaction or a wish interrupts a move: she hurries home in this time.
export const RETURN = .35;
// Strokes in a row that make her roll over on her back.
export const ROLL_STROKES = 3, ROLL_WINDOW = 30;

const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => t * t * (3 - 2 * t);
const round = n => Math.round(n * 100) / 100;
const HOME = { x: 0, y: 0, sx: 1, sy: 1, r: 0 };
const WALK_SPEED = 120; // cat units a second, a light trot
// Strides a second; each stride the rig lifts a paw (cat-live.js) and she bounces off the floor.
export const STEPS = 2;
const BOUNCE = 6;

/** She moves on her own only awake, healthy, with nothing to ask and nobody busy with her. */
export function canMove(pet, pose, emotion = null) {
  return !!pet && !pet.sleeping && !(pet.health < 35) && ['idle', 'happy'].includes(pose) &&
    (emotion == null || emotion === 'love');
}

/** The pause before the next move, in seconds: 20 to 40. */
export function nextGap(random = Math.random) {
  return MOVE_GAP[0] + (MOVE_GAP[1] - MOVE_GAP[0]) * random();
}

/**
 * Which idle move to do. `room` says what is possible: `ball` when the ball lies on the rug (not hidden
 * behind the tray), `sill` when the windowsill is in reach. Never the same move twice in a row.
 */
export function pickMove(room = {}, last = null, random = Math.random) {
  const options = [['stroll', 3], ['wash', 3], ['jump', room.sill ? 2 : 0], ['chase', room.ball ? 2 : 0]]
    .filter(([kind, weight]) => weight > 0 && kind !== last);
  let roll = random() * options.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [kind, weight] of options) if ((roll -= weight) < 0) return kind;
  return options.at(-1)[0];
}

// A walk lasts whole strides, so she lands on her paws at the end of it.
const walkTime = d => Math.max(1, Math.round(Math.abs(d) / WALK_SPEED * 2 * STEPS)) / (2 * STEPS);

// A segment: the pose of the rig, its length and where the cat is at its end (cat units from home,
// x to the right, y down; sx, sy her size; r degrees). `arc` lifts a jump, `pivot` turns her round
// her middle instead of her paws, `ball` is where the ball goes at the start of the segment.
const seg = (pose, dur, to = {}, extra = {}) => ({ pose, dur, to, ...extra });

/**
 * A plan for one move. `room` comes from the room: `sill` {x, y, s} is where she sits on the windowsill
 * and how small she looks there, `ball` {x, y} where the ball lies, `reach` how far she may stroll.
 */
export function planMove(kind, room = {}, random = Math.random) {
  const segs = [];
  if (kind === 'stroll') {
    const dir = room.dir || (random() < .5 ? -1 : 1);
    const far = dir * clamp(room.reach ?? 90, 30, 110) * (.75 + .25 * random());
    segs.push(seg('walk', walkTime(far), { x: far }), seg('idle', 1.3, { x: far }), seg('walk', walkTime(far), { x: 0 }));
  } else if (kind === 'wash') {
    segs.push(seg('wash', 3.6));
  } else if (kind === 'stretch') {
    segs.push(seg('stretch', 2.6));
  } else if (kind === 'jump') {
    const { x, y, s } = room.sill;
    const up = { x, y, sx: s, sy: s };
    // Up there she looks out of the window for a while, then back at you before jumping down.
    segs.push(seg('crouch', .4), seg('leap', .55, up, { arc: 60 }), seg('crouch', .25, up),
      seg('idle', 1.6, up, { look: [-1, -.7] }), seg('idle', 1.1, up), seg('crouch', .35, up),
      seg('leap', .55, {}, { arc: 45 }), seg('crouch', .25));
  } else if (kind === 'chase') {
    const at = { x: room.ball.x - 95, y: clamp(room.ball.y, 0, 30), sx: 1.04, sy: 1.04 };
    const near = { ...at, x: at.x + 22 };
    segs.push(seg('walk', walkTime(at.x), at), seg('crouch', .3, at), seg('play', 1.1, at, { ball: 1 }),
      seg('walk', walkTime(22), near), seg('play', 1, near, { ball: 0 }), seg('walk', walkTime(near.x), {}));
  } else if (kind === 'roll') {
    // Over onto her back round her middle, so the top of the head rests on the rug and the paws go up.
    const back = { r: 180, sy: .8 };
    segs.push(seg('crouch', .25), seg('roll', .45, back, { pivot: true, arc: 22 }), seg('roll', 2.2, back, { pivot: true }),
      seg('roll', .45, { r: 360 }, { pivot: true, arc: 22 }), seg('crouch', .25));
  } else throw new RangeError('Unknown move ' + kind);
  return { kind, segs, total: round(segs.reduce((sum, s) => sum + s.dur, 0)) };
}

/** A short plan from wherever a frame left her back home, when something interrupts a move. */
export function planReturn(frame) {
  const { raw = HOME, pivot = false } = frame || {};
  // On her back she rolls on over round her middle; anywhere else she just hurries back.
  const to = pivot ? { r: raw.r > 180 ? 360 : 0 } : {};
  return { kind: 'return', segs: [{ pose: 'idle', dur: RETURN, from: raw, to, pivot }], total: RETURN };
}

/**
 * The frame of a plan at `t` seconds: the rig pose, where she is (root: translate in cat units,
 * then rotate and scale about her paws), which way she walks, where the ball is, and whether it is over.
 * `height` is how tall she is (paws to the top of the head), for turning round her middle.
 */
export function moveFrame(plan, t, height = 290) {
  let start = 0, from = { ...HOME, ...plan.segs[0].from }, ball = 0;
  for (let i = 0; i < plan.segs.length; i++) {
    const s = plan.segs[i], to = { ...HOME, ...s.to };
    if (s.ball != null) ball = s.ball;
    const end = start + s.dur;
    if (t < end || i === plan.segs.length - 1) {
      const u = clamp((t - start) / s.dur);
      const e = s.pose === 'leap' || s.pivot ? u : smooth(u);
      const root = {};
      for (const key of Object.keys(HOME)) root[key] = lerp(from[key], to[key], e);
      if (s.arc) root.y -= s.arc * 4 * u * (1 - u);
      if (s.pose === 'walk') root.y -= BOUNCE * Math.abs(Math.sin(2 * Math.PI * STEPS * u * s.dur));
      const raw = { ...root };
      if (s.pivot) {
        // Turn round her middle: shift so the point halfway up stays where it was.
        const a = root.r * Math.PI / 180, c = height / 2 * root.sy;
        root.x -= c * Math.sin(a);
        root.y += c * Math.cos(a) - c;
      }
      root.r %= 360;
      for (const key of Object.keys(root)) root[key] = round(root[key]) || 0;
      const dir = s.pose === 'walk' ? Math.sign(to.x - from.x) : 0;
      return { pose: s.pose, root, raw, pivot: !!s.pivot, dir, ball, look: s.look || null, done: t >= plan.total };
    }
    start = end;
    from = { ...to, r: to.r % 360 };
  }
}

/** How the root reads in CSS on an element with the box of the cat's SVG (400 × 370 units, paws at the origin). */
export function rootStyle({ x, y, sx, sy, r }) {
  return { translate: `${round(x / 4)}% ${round(y / 3.7)}%`, rotate: `${r}deg`, scale: `${sx} ${sy}` };
}
