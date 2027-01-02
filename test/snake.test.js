// «Кошачий паровозик» (GAMES.snake, first in «🧪 Лаборатория»; public/play/snake.js): the rules played in node. The rooms are well built, she walks and
// turns as a snake does, kittens join behind her, three of a fur run home, a bump scatters them, every edge of a room leads in
// at the other one, the boxes, the dog, the roof's pigeon, the door and the way out, the clock, and whole games by bots of three
// skills (what def.par is chosen from). The look's pure bits (public/play/snake-scene.js): each room's scene, the iris between
// rooms, the logo's size, the intro's road.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as snake from '../public/play/snake.js';
import { botGame } from './snake-bot.js';
import * as scene from '../public/play/snake-scene.js';

const {
  COLS, ROWS, DOOR_C, DURATION, PTS, ROOMS, DIZZY, ROOM_PAUSE, EXIT_SPEED, SPEED_UP, def, sfx, swipeDir, tapDir,
  newGame, turn, step, advance, lookAhead, gathered, triplePoints, speed, timeLeft, body, dist, openSides,
} = snake;
const GINGER = 0, GREY = 1, WHITE = 3;

/** A game in a room with no kittens of its own (none appear as she eats), no fish: the test lays out what it needs. */
function fresh(room = 0, seed = 1) {
  const s = newGame(seed, { room });
  s.kittens = []; s.fish = null; s.fishIn = 1e9;
  s.room = { ...s.room, kittens: 0 };
  return s;
}
const put = (s, c, r, fur) => { const k = { id: ++s.ids, c, r, fur }; s.kittens.push(k); return k; };
/** She starts toward d (from standing) and takes the first step. */
function start(s, d) { assert.ok(turn(s, d), `starts ${d}`); return step(s); }
const types = (ev) => ev.map((e) => e.type);
const at = (s) => [s.head.c, s.head.r];
/** Frames of 1/60 s until `until(s)` or `max` seconds. */
function run(s, until, max = 10) {
  const ev = [];
  for (let t = 0; t < max && !until(s); t += 1 / 60) ev.push(...advance(s, 1 / 60));
  return ev;
}

test('the rules card and the countdown: the contract, the sounds it plays are its own or the shell\'s', () => {
  assert.equal(def.name, 'Кошачий паровозик');
  assert.ok(def.rules.length <= 3 && def.how && def.desc.includes('4 комнаты'));
  assert.ok(def.par > 0);
  assert.ok(sfx.includes('toot') && sfx.includes('mew') && sfx.includes('chime'));
  assert.equal(new Set(sfx).size, sfx.length);
});

test('the rooms: things on the board and apart, every free cell reachable from the start, the door\'s doorstep and the boxes open', () => {
  assert.deepEqual(ROOMS.map((r) => r.id), ['kitchen', 'living', 'garden', 'roof']);
  ROOMS.forEach((R, ix) => {
    const s = newGame(3, { room: ix }), taken = new Set();
    for (const [kind, c, r, w = 1, h = 1] of R.things) {
      assert.ok(c >= 0 && r >= 0 && c + w <= COLS && r + h <= ROWS, `${R.id}: ${kind} on the board`);
      for (let y = r; y < r + h; y++) for (let x = c; x < c + w; x++) { assert.ok(!taken.has(`${x},${y}`), `${R.id}: ${kind} overlaps`); taken.add(`${x},${y}`); }
    }
    const free = (c, r) => c >= 0 && c < COLS && r >= 0 && r < ROWS && !taken.has(`${c},${r}`);
    assert.ok(free(...R.start), `${R.id}: the start is free`);
    assert.ok(free(DOOR_C, ROWS - 1), `${R.id}: the doorstep is free`);
    for (const [c, r] of R.boxes || []) {
      assert.ok(free(c, r), `${R.id}: a box on the floor`);
      for (const [dx, dy] of Object.values(snake.DIRS)) assert.ok(free(c + dx, r + dy), `${R.id}: out of the box (${c},${r}) every way`);
    }
    if (R.dog) for (let c = 0; c < COLS; c++) assert.ok(free(c, R.dog.r), `${R.id}: the dog's row is clear`);
    if (R.bird) {
      assert.ok(R.bird.c !== DOOR_C && R.bird.c !== R.start[0], `${R.id}: the pigeon's column is not the door's nor the start's`);
      for (let r = 0; r < ROWS; r++) assert.ok(free(R.bird.c, r), `${R.id}: the pigeon's column is clear`);
    }
    assert.equal(R.wrap, undefined, 'every room wraps now: the roof is not special in it');
    // all of the floor is one piece (over the edges too: every edge leads in at the other one)
    const seen = new Set([`${R.start[0]},${R.start[1]}`]), list = [R.start];
    for (let q = 0; q < list.length; q++) for (const [dx, dy] of Object.values(snake.DIRS)) {
      const c = (list[q][0] + dx + COLS) % COLS, r = (list[q][1] + dy + ROWS) % ROWS;
      if (free(c, r) && !seen.has(`${c},${r}`)) { seen.add(`${c},${r}`); list.push([c, r]); }
    }
    assert.equal(seen.size, COLS * ROWS - taken.size, `${R.id}: every free cell can be reached`);
    assert.ok(R.furs.every((f) => f >= 0 && f <= 4) && R.furs.length >= 3, `${R.id}: furs`);
    assert.equal(s.kittens.length, R.kittens, `${R.id}: kittens wait on the floor`);
    if (ix) { assert.ok(R.goal > ROOMS[ix - 1].goal && R.speed > ROOMS[ix - 1].speed, `${R.id}: more kittens and faster than the room before`); }
  });
});

test('she waits for the first swipe; walking, a turn waits for the next step, two at most, never straight back with kittens behind', () => {
  const s = fresh();
  assert.ok(s.waiting);
  assert.deepEqual(types(run(s, () => false, 1)).filter((t) => t === 'step'), [], 'standing until a swipe');
  assert.equal(turn(s, 'down'), true, 'standing, any free way');
  assert.deepEqual(types(step(s)), ['step']);
  assert.deepEqual(at(s), [5, 13]);
  step(s);
  assert.deepEqual(at(s), [5, 14]);
  assert.equal(turn(s, 'down'), false, 'the same way is not a turn');
  assert.equal(turn(s, 'up'), true, 'straight back: fine alone');
  assert.equal(turn(s, 'left'), true);
  assert.equal(turn(s, 'right'), false, 'two turns wait at most');
  step(s); step(s);
  assert.deepEqual(at(s), [4, 13], 'up, then left');
  put(s, 3, 13, GINGER);
  step(s);
  assert.equal(s.train.length, 1);
  assert.equal(turn(s, 'right'), false, 'with a kitten behind her, not straight back');
  assert.equal(turn(s, 'up'), true);
});

// The owner: «чуть медленнее, с мобильника неудобно играть». The pace about 30% below the first one (5 / 5.6 / 6.2 / 6.8 and
// 0.1 a kitten, in 90 s), tuned with the bots below.
test('the pace: a thumb on a phone keeps up — a step is longer than a reaction, the rooms a little faster each', () => {
  assert.deepEqual(ROOMS.map((R) => R.speed), [3.6, 4, 4.4, 4.8]);
  assert.equal(SPEED_UP, 0.05);
  assert.equal(DURATION, 120);
  const s = fresh(3);
  s.train = Array(20).fill(GREY);
  assert.equal(speed(s), 4.8 + 12 * 0.05, 'twelve kittens at most make her faster');
  assert.ok(1 / speed(s) > 0.18, 'the fastest step still longer than a quick reaction');
});

test('the finger: a swipe is its longer axis once past a few px, a tap turns her to its side of her way', () => {
  assert.equal(swipeDir(9, 2, 10), null, 'shorter than the threshold: not yet');
  assert.equal(swipeDir(11, -4, 10), 'right');
  assert.equal(swipeDir(-3, -12, 10), 'up');
  assert.equal(swipeDir(-14, 9, 10), 'left');
  assert.equal(swipeDir(5, 30, 10), 'down');
  assert.equal(tapDir(40, -10, 'up', true, 16), 'right', 'standing: toward the tap');
  assert.equal(tapDir(-5, -90, 'up', true, 16), 'up');
  assert.equal(tapDir(-40, -200, 'up', false, 16), 'left', 'walking up: the side of her');
  assert.equal(tapDir(8, -200, 'up', false, 16), null, 'on her way: no turn');
  assert.equal(tapDir(120, 30, 'left', false, 16), 'down', 'walking sideways: above or below');
  // two quick swipes between two steps are both taken, in their order; a third one waits no more
  const s = fresh();
  start(s, 'up');
  assert.ok(turn(s, 'left') && turn(s, 'down'));
  step(s); assert.deepEqual(at(s), [4, 11]);
  step(s); assert.deepEqual(at(s), [4, 12]);
});

test('a kitten she steps on joins right behind her; the train walks in her steps; her pace grows with it', () => {
  const s = fresh();
  put(s, 5, 11, GINGER); put(s, 5, 10, GREY);
  const pace = speed(s);
  const ev = start(s, 'up');
  assert.deepEqual(types(ev), ['step', 'eat']);
  assert.equal(ev[1].pts, PTS.kitten);
  assert.deepEqual(s.train, [GINGER]);
  assert.deepEqual(body(s).map((x) => [x.c, x.r]), [[5, 11], [5, 12]], 'the kitten is where she was');
  step(s);
  assert.deepEqual(s.train, [GREY, GINGER], 'the new one right behind her');
  step(s);
  assert.deepEqual(body(s).map((x) => [x.c, x.r]), [[5, 9], [5, 10], [5, 11]], 'they follow her steps');
  assert.equal(s.score, 20);
  assert.ok(speed(s) > pace);
});

test('three of a fur in a row behind her run home: points, a shorter train, a chain of clean triples is worth more', () => {
  const s = fresh();
  [11, 10, 9, 8, 7].forEach((r, i) => put(s, 5, r, [GINGER, GINGER, GINGER, GREY, GREY][i]));
  put(s, 6, 7, GREY);
  const evs = [start(s, 'up'), step(s), step(s)];
  assert.deepEqual(evs.map((e) => e.find((x) => x.type === 'eat').n), [1, 2, 3], 'a clean streak climbs');
  const tri = evs[2].find((x) => x.type === 'triple');
  assert.ok(tri, 'the third ginger: home');
  assert.equal(tri.pts, PTS.triple);
  assert.equal(s.train.length, 0);
  assert.equal(s.home, 3);
  assert.equal(gathered(s), 3);
  step(s); step(s);
  assert.ok(turn(s, 'right'));
  const ev = step(s);
  const t2 = ev.find((x) => x.type === 'triple');
  assert.equal(t2.chain, 2);
  assert.equal(t2.pts, triplePoints(2));
  assert.deepEqual([1, 2, 3, 5, 9].map(triplePoints), [30, 45, 60, 90, 90], 'a chain of five at most');
  assert.equal(s.score, 6 * PTS.kitten + 30 + 45);
  // another fur breaks the run and the chain
  put(s, 7, 7, WHITE); put(s, 8, 7, GINGER);
  step(s); const e = step(s).find((x) => x.type === 'eat');
  assert.deepEqual([e.n, s.chain], [1, 0], 'a kitten of another fur: the streak and the chain start over');
  assert.deepEqual(s.train, [GINGER, WHITE]);
});

test('a kitten of the fur behind her is always waiting on the floor', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const s = newGame(seed, { room: 3 });
    for (let i = 0; i < 400 && s.phase === 'play'; i++) {
      if (s.waiting) { const d = ['up', 'left', 'right', 'down'].find((x) => lookAhead(s, x).kind === 'go'); turn(s, d); }
      const k = s.kittens[i % s.kittens.length];
      const want = ['up', 'down', 'left', 'right'].find((d) => { const t = lookAhead(s, d); return t.kind === 'go' && Math.abs(t.c - k.c) + Math.abs(t.r - k.r) < Math.abs(s.head.c - k.c) + Math.abs(s.head.r - k.r); });
      if (want) turn(s, want);
      step(s);
      if (s.train.length) assert.ok(s.kittens.some((x) => x.fur === s.train[0]), `seed ${seed}: one of the fur behind her on the floor`);
      for (const x of s.kittens) {
        assert.ok(!s.blocked.has((x.r + 8) * 64 + x.c + 8) && x.r !== ROWS - 1 || x.c !== DOOR_C, 'not on a thing nor the doorstep');
        assert.ok(!body(s).some((b) => b.c === x.c && b.r === x.r), 'not under the train');
      }
      if (s.dizzy) { s.dizzy = 0; }
    }
  }
});

test('a bump: into a thing, her own train, the dog or the pigeon — she stays stunned, the kittens scatter over the floor to gather again', () => {
  // the rule changed on purpose (the owner, 2.01: «чтобы кот мог за границы уходить»): the room's walls are no bump any more,
  // its things are; what the wall checked here (stunned, a swipe that waits, a way refused) is checked on the table
  const wall = fresh();
  wall.head = { c: 5, r: 8 }; wall.trail = [{ c: 5, r: 8 }];
  start(wall, 'up');
  const ev = step(wall);
  assert.equal(ev[0].type, 'bump'); assert.equal(ev[0].kind, 'thing');
  assert.deepEqual(at(wall), [5, 7], 'she stays where she was');
  assert.ok(wall.waiting && wall.dizzy === DIZZY);
  assert.equal(turn(wall, 'up'), true, 'a swipe while stunned waits…');
  run(wall, (s) => s.dizzy === 0, DIZZY + 0.1);
  assert.ok(wall.waiting, '…and is dropped when it leads into the table again');
  assert.equal(turn(wall, 'up'), false, 'standing, a way into a thing is refused');
  assert.equal(turn(wall, 'left'), true);
  assert.equal(wall.dir, 'left');

  const thing = fresh();
  thing.head = { c: 5, r: 8 }; thing.trail = [{ c: 5, r: 8 }];
  const k = put(thing, 5, 7, GREY);
  start(thing, 'up');
  assert.equal(thing.kittens.includes(k), false);
  const b = step(thing)[0];
  assert.deepEqual([b.type, b.kind], ['bump', 'thing'], 'the table');
  assert.equal(b.lost.length, 1);
  assert.equal(thing.train.length, 0);
  assert.equal(thing.kittens.length, 1, 'the kitten is back on the floor');
  assert.ok(Math.abs(thing.kittens[0].c - 5) + Math.abs(thing.kittens[0].r - 8) >= 2, 'not right next to her');
  assert.equal(thing.streak, 0);

  // her own train: a loop of four kittens, then into its middle
  const self = fresh();
  self.head = { c: 2, r: 10 }; self.trail = [{ c: 2, r: 10 }];
  [[2, 9], [2, 8], [3, 8], [4, 8], [4, 9]].forEach(([c, r], i) => put(self, c, r, [GINGER, GREY, WHITE, GINGER, GREY][i]));
  start(self, 'up'); step(self);
  turn(self, 'right'); step(self); step(self);
  turn(self, 'down'); step(self);
  assert.equal(self.train.length, 5);
  turn(self, 'left'); step(self);
  turn(self, 'up');
  const sb = step(self)[0];
  assert.deepEqual([sb.type, sb.kind], ['bump', 'self']);
  assert.equal(self.kittens.length, 5, 'all five scattered, none lost');
  for (const x of self.kittens) assert.ok(Math.abs(x.c - 3) + Math.abs(x.r - 9) >= 2, 'not right next to her');

  // the dog
  const dog = fresh(2);
  dog.head = { c: 5, r: 9 }; dog.trail = [{ c: 5, r: 9 }];
  dog.dog.c = 5;
  assert.equal(turn(dog, 'up') && lookAhead(dog, 'up', { c: 5, r: 8 }).kind, 'dog');
  step(dog);
  const db = step(dog)[0];
  assert.deepEqual([db.type, db.kind], ['bump', 'dog']);
  assert.ok(dog.waiting);
  dog.dizzy = 0;
  assert.equal(turn(dog, 'up'), false, 'standing, not into the dog');

  // the roof's pigeon
  const bird = fresh(3), bc = ROOMS[3].bird.c;
  bird.head = { c: bc - 1, r: 12 }; bird.trail = [{ c: bc - 1, r: 12 }];
  bird.bird.r = 12;
  assert.equal(lookAhead(bird, 'right').kind, 'bird');
  assert.equal(turn(bird, 'right'), false, 'standing, not into the pigeon');
  bird.bird.r = 11;
  put(bird, bc - 1, 11, GREY);
  start(bird, 'up');
  bird.bird.r = 11; bird.bird.c = bc;
  turn(bird, 'right');
  const pb = step(bird)[0];
  assert.deepEqual([pb.type, pb.kind, pb.lost.length], ['bump', 'bird', 1]);
});

test('the tail steps on as she does: she may walk into its cell', () => {
  const s = fresh();
  s.head = { c: 1, r: 13 }; s.trail = [{ c: 1, r: 13 }];
  [[2, 13], [3, 13], [3, 12]].forEach(([c, r], i) => put(s, c, r, [GINGER, GREY, WHITE][i]));
  start(s, 'right'); step(s); turn(s, 'up'); step(s);
  assert.deepEqual(s.train, [WHITE, GREY, GINGER]);
  turn(s, 'left'); step(s);
  turn(s, 'down'); const ev = step(s);
  assert.deepEqual(types(ev), ['step'], 'into the cell the tail has just left');
  assert.deepEqual(at(s), [2, 13]);
});

test('the boxes: into one, out of the other the same way, the train after her', () => {
  const s = fresh(1);
  s.head = { c: 2, r: 4 }; s.trail = [{ c: 2, r: 4 }];
  put(s, 2, 3, GINGER);
  start(s, 'up');
  const ev = step(s);
  assert.deepEqual(types(ev), ['step', 'box']);
  assert.deepEqual(at(s), [8, 12], 'out of the other box');
  step(s);
  assert.deepEqual(at(s), [8, 11], 'on the same way');
  assert.deepEqual(body(s).map((x) => [x.c, x.r]), [[8, 11], [8, 12]], 'her kitten in the box after her');
  assert.equal(lookAhead(s, 'left', { c: 1, r: 2 }).kind, 'go');
});

// The owner, 2.01: «если уходит за границу влево, то появляется с правой стороны». Every room, all four edges.
test('every edge of every room leads in at the other one: she, her train after her, the steps between cells count so', () => {
  ROOMS.forEach((R, ix) => {
    const s = fresh(ix);
    const over = (from, d) => { const t = lookAhead(s, d, from); return [t.kind, t.c, t.r, t.edge]; };
    assert.deepEqual(over({ c: 0, r: 13 }, 'left'), ['go', COLS - 1, 13, true], `${R.id}: over the left edge, in at the right`);
    assert.deepEqual(over({ c: COLS - 1, r: 13 }, 'right'), ['go', 0, 13, true], `${R.id}: and back`);
    assert.deepEqual(over({ c: 0, r: 0 }, 'up'), ['go', 0, ROWS - 1, true], `${R.id}: over the top, in at the bottom`);
    assert.deepEqual(over({ c: 0, r: ROWS - 1 }, 'down'), ['go', 0, 0, true], `${R.id}: and back`);
    assert.equal(lookAhead(s, 'left', { c: 3, r: 13 }).edge, false, 'a step on the floor is not over an edge');
    assert.equal(dist(s, { c: 0, r: 0 }, { c: COLS - 1, r: ROWS - 1 }), 2, `${R.id}: corner to corner is two steps`);
    assert.equal(dist(s, { c: 1, r: 1 }, { c: 4, r: 5 }), 7);
  });
  // she and her kitten over the bottom edge (the door shut: its cell leads over the edge like any other), the train after her
  const s = fresh(0);
  s.head = { c: DOOR_C, r: ROWS - 2 }; s.trail = [{ c: DOOR_C, r: ROWS - 2 }];
  put(s, DOOR_C, ROWS - 1, GINGER);
  start(s, 'down');
  const ev = step(s);
  assert.deepEqual(at(s), [DOOR_C, 0], 'the shut door\'s cell: over the edge');
  const w = ev.find((e) => e.type === 'edge');
  assert.ok(w && w.first, 'the first time over an edge: the game says so');
  assert.deepEqual(body(s).map((x) => [x.c, x.r]), [[DOOR_C, 0], [DOOR_C, ROWS - 1]], 'her kitten on the other side');
  step(s);
  assert.deepEqual(body(s).map((x) => [x.c, x.r]), [[DOOR_C, 1], [DOOR_C, 0]], 'and after her over the edge');
  turn(s, 'left'); step(s); step(s); turn(s, 'up'); step(s);
  const again = step(s).find((e) => e.type === 'edge');
  assert.ok(again && !again.first, 'the next time: only once a game');
  assert.equal(s.stats.edges, 2);
  // the door open: out there, as before
  s.doorOpen = true;
  assert.equal(lookAhead(s, 'down', { c: DOOR_C, r: ROWS - 1 }).kind, 'door');
  assert.equal(lookAhead(s, 'down', { c: DOOR_C + 1, r: ROWS - 1 }).kind, 'go', 'beside the door: over the edge');
});

test('a kitten\'s spot: an edge is no wall, its sides over the edge are free', () => {
  const s = fresh(0);
  assert.equal(openSides(s, 0, 0), 4, 'a corner: four ways');
  assert.equal(openSides(s, COLS - 1, 7), 4);
  assert.equal(openSides(s, 9, 1), 3, 'under the stove: three');
  // a corner with a thing over the edge on both sides counts it as a thing
  const roof = fresh(3);
  assert.equal(openSides(roof, 0, 9), 3, 'beside the chimney');
  // kittens do come to the edges
  let edges = 0;
  for (let seed = 1; seed <= 30; seed++) for (const k of newGame(seed).kittens) if (k.c === 0 || k.r === 0 || k.c === COLS - 1 || k.r === ROWS - 1) edges++;
  assert.ok(edges > 0, 'kittens on the edge cells too');
});

test('the dog walks its row and turns back at whatever is in its way', () => {
  const s = fresh(2);
  assert.deepEqual([s.dog.c, s.dog.r], [0, 7]);
  run(s, () => false, 1 / 2.2 * 3 + 0.01);
  assert.equal(s.dog.c, 3);
  put(s, 5, 7, GREY); // a kitten on its row (one that ran off a train)
  run(s, () => false, 1 / 2.2 + 0.01);
  assert.equal(s.dog.c, 4);
  run(s, () => false, 1 / 2.2 + 0.01);
  assert.deepEqual([s.dog.c, s.dog.d], [3, -1], 'back the other way');
  s.kittens = [];
  run(s, () => s.dog.c === 0, 5);
  run(s, () => false, 1 / 2.2 + 0.01);
  assert.deepEqual([s.dog.c, s.dog.d], [COLS - 1, -1], 'over the edge, as she goes, and on');
});

test('the roof: a pigeon walks its column, over the top and the bottom edge, and turns back at what is in its way', () => {
  const s = fresh(3), B = ROOMS[3].bird;
  assert.ok(s.bird && !fresh(0).bird && !fresh(2).bird, 'only on the roof');
  assert.equal(s.bird.c, B.c);
  const r0 = s.bird.r, d0 = s.bird.d;
  run(s, () => false, 1 / B.speed + 0.01);
  assert.equal(s.bird.r, (r0 + d0 + ROWS) % ROWS);
  s.bird.r = 0; s.bird.d = -1; s.bird.t = 0;
  run(s, () => false, 1 / B.speed + 0.01);
  assert.deepEqual([s.bird.r, s.bird.d], [ROWS - 1, -1], 'over the top, in at the bottom');
  put(s, B.c, ROWS - 2, GREY);
  run(s, () => false, 1 / B.speed + 0.01);
  assert.deepEqual([s.bird.r, s.bird.d], [0, 1], 'a kitten in its way: back (over the edge again)');
  for (let seed = 1; seed <= 20; seed++) assert.ok(newGame(seed, { room: 3 }).kittens.every((k) => k.c !== B.c), 'no kitten waits in its column');
});

test('the door: enough kittens gathered, it opens; out she goes, a kitten out is points, the room × its number, and on', () => {
  const s = fresh();
  s.room = { ...s.room, goal: 3 };
  s.head = { c: 5, r: 10 }; s.trail = [{ c: 5, r: 10 }];
  put(s, 5, 11, GREY); put(s, 5, 12, WHITE); put(s, 5, 13, GINGER);
  start(s, 'down'); step(s);
  assert.equal(s.doorOpen, false);
  const ev = step(s);
  assert.ok(types(ev).includes('door'), 'three gathered: open');
  step(s);
  assert.deepEqual(at(s), [5, 14]);
  const out = step(s);
  assert.deepEqual(types(out), ['step', 'exit']);
  assert.equal(s.phase, 'exit');
  const before = s.score, clock = s.time;
  const walk = run(s, (x) => x.phase !== 'exit', 2);
  assert.deepEqual(walk.filter((e) => e.type === 'out').map((e) => e.fur), [GINGER, WHITE, GREY], 'out one by one, the first behind her first');
  const done = walk.find((e) => e.type === 'roomDone');
  assert.equal(done.pts, PTS.room);
  assert.equal(s.score - before, 3 * PTS.out + PTS.room);
  assert.equal(s.phase, 'room');
  assert.equal(s.time, clock, 'the clock waits while they walk out');
  assert.ok(walk.length && (3 + 1) / EXIT_SPEED < 1);
  const next = run(s, (x) => x.phase === 'play', ROOM_PAUSE + 0.1);
  assert.ok(types(next).includes('room'));
  assert.equal(s.room.id, 'living');
  assert.equal(s.time, clock);
  assert.ok(s.waiting && s.train.length === 0 && s.kittens.length === ROOMS[1].kittens && !s.doorOpen);
  assert.equal(s.basket, 3);
});

// The owner, on purpose: two minutes instead of 90 s (the walk is slower; DURATION - 50 below was 40).
test('the end: two minutes of play; the roof done sooner — every second left is points', () => {
  const s = newGame(9);
  const ev = run(s, (x) => x.phase === 'done', DURATION + 1);
  assert.deepEqual(types(ev).at(-1), 'timeUp');
  assert.equal(timeLeft(s), 0);
  assert.equal(turn(s, 'up'), false);
  assert.deepEqual(advance(s, 1), []);

  const roof = fresh(3);
  roof.room = { ...roof.room, goal: 1 };
  roof.time = 50;
  roof.head = { c: 5, r: 12 }; roof.trail = [{ c: 5, r: 12 }];
  put(roof, 5, 13, GREY);
  start(roof, 'down'); step(roof);
  const end = run(roof, (x) => x.phase === 'done', 3);
  const win = end.find((e) => e.type === 'win');
  assert.equal(win.pts, (DURATION - 50) * PTS.time);
  assert.ok(roof.win);
  assert.equal(roof.score, PTS.kitten + PTS.out + 4 * PTS.room + (DURATION - 50) * PTS.time);
});

test('the fish: now and then, for a few seconds, on a free cell far from her; eaten, points', () => {
  const s = newGame(4);
  turn(s, 'left');
  const ev = run(s, (x) => !!x.fish, 12);
  assert.ok(s.fish, 'a fish comes in the first seconds');
  const e = ev.find((x) => x.type === 'fish');
  assert.ok(e);
  s.waiting = true; // she stands: the fish is not eaten, it goes
  const gone = run(s, (x) => !x.fish, snake.FISH_LIFE + 0.1);
  assert.ok(types(gone).includes('fishGone'));
  assert.ok(s.fishIn >= 7, 'the next one later');
  const f = fresh();
  f.fish = { c: 5, r: 11, t: 3 };
  const got = start(f, 'up');
  assert.deepEqual(types(got), ['step', 'fishEat']);
  assert.equal(f.score, PTS.fish);
  assert.equal(f.train.length, 0, 'a fish is eaten, not a kitten in the train');
});

test('the same seed, the same game', () => {
  const a = botGame(snake, 77, { exitAsap: true, random: () => 0.5 }), b = botGame(snake, 77, { exitAsap: true, random: () => 0.5 });
  assert.equal(a.score, b.score);
  assert.deepEqual(a.stats, b.stats);
});

// def.par: the points of the plain way through the rooms (no triples, no fish, every kitten out of the door): over two rooms done,
// under three. A good hand gets the bigger fanfare once the garden is reached.
const plain = (rooms) => ROOMS.slice(0, rooms).reduce((a, R, i) => a + R.goal * (PTS.kitten + PTS.out) + PTS.room * (i + 1), 0);
test('par: past the kitchen and the living room, short of the garden done', () => {
  assert.deepEqual([plain(1), plain(2), plain(3), plain(4)], [240, 660, 1240, 2000]);
  assert.ok(def.par > plain(2) && def.par < plain(3), `${def.par}`);
});

// Bots of three skills, 30 games each. The strong one sees everything at once and never errs (no human does: it is the
// ceiling); the decent one turns a step late now and then and takes a wrong way sometimes; the weak one takes the nearest kitten,
// whatever its fur, and errs often. Bots play better than people (they never miss a swipe): only the order of them is checked.
test('whole games: they end within the two minutes of play, a better player scores more, triples and boxes come up in play', () => {
  const play = (o) => Array.from({ length: 30 }, (_, i) => {
    let x = (i + 1) * 7919;
    const random = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
    return botGame(snake, i + 1, { exitAsap: true, ...o, random });
  });
  const med = (games) => { const v = games.map((s) => s.score).sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
  const strong = play({}), decent = play({ late: 0.08, slip: 0.03 }), weak = play({ colours: false, late: 0.2, slip: 0.08 });
  for (const s of [...strong, ...decent, ...weak]) {
    assert.equal(s.phase, 'done');
    assert.ok(s.time <= DURATION);
    assert.ok(s.score > 0);
  }
  assert.ok(med(strong) > med(decent) && med(decent) > med(weak), `${med(strong)} > ${med(decent)} > ${med(weak)}`);
  assert.ok(weak.reduce((a, s) => a + s.stats.bumps, 0) > decent.reduce((a, s) => a + s.stats.bumps, 0), 'the weak one bumps more');
  assert.ok(strong.every((s) => s.stats.triples >= 3), 'triples come up in play');
  assert.ok(strong.filter((s) => s.stats.boxes >= 1).length >= 20, 'and the boxes, most games');
  assert.ok(strong.filter((s) => s.win).length >= 25, 'the roof can be done in time');
  const endMed = (games) => { const v = games.map((s) => s.time).sort((x, y) => x - y); return v[Math.floor(v.length / 2)]; };
  assert.ok(endMed(decent) > 80, `a decent game lasts longer than the first pace's 65 s: ${endMed(decent)}`);
  const slow = play({ colours: false, late: 0.2, slip: 0.08, lag: 0.2 }); // the weak one, a fifth of a second to react
  assert.ok(slow.filter((s) => s.stats.rooms >= 1).length >= 24, 'a slow thumb still gets through the kitchen, most games');
});

test('the scenes: every room has its own, and the day goes on with the rooms, into the night on the roof', () => {
  const times = ROOMS.map((R) => scene.SCENES[R.id]?.time);
  assert.deepEqual(times, ['morning', 'midday', 'afternoon', 'dusk']);
  for (const R of ROOMS) {
    const sc = scene.sceneOf(R.id);
    assert.ok(sc.n <= 24, `${R.id}: a few dozen drifting things at most`);
    assert.equal(sc.portal.length, 3);
  }
  assert.equal(scene.sceneOf('roof').dark, true, 'the roof is dark: its text and the HUD go light');
  assert.ok(scene.sceneOf('roof').hud);
  assert.equal(scene.sceneOf('nowhere'), scene.SCENES.kitchen);
});

test('the iris: it shuts at the end of the pause between rooms and opens on the new one', () => {
  const { irisAt, IRIS_CLOSE, IRIS_OPEN } = scene;
  assert.ok(IRIS_CLOSE < ROOM_PAUSE, 'the banner of the done room is seen first');
  assert.equal(irisAt('play', 0, Infinity), 1);
  assert.equal(irisAt('room', ROOM_PAUSE, Infinity), 1, 'the pause begins open');
  assert.equal(irisAt('room', IRIS_CLOSE, Infinity), 1);
  assert.ok(irisAt('room', IRIS_CLOSE / 2, Infinity) < 0.5);
  assert.equal(irisAt('room', 0, Infinity), 0, 'shut when the room changes');
  assert.equal(irisAt('play', 0, 0), 0, 'and it opens from there');
  const mid = irisAt('play', 0, IRIS_OPEN / 2);
  assert.ok(mid > 0.5 && mid < 1);
  assert.equal(irisAt('play', 0, IRIS_OPEN), 1);
  let k = -1; // opening never goes back
  for (let t = 0; t <= IRIS_OPEN; t += 20) { const v = irisAt('play', 0, t); assert.ok(v >= k); k = v; }
});

test('the logo: two lines where there is height, one line on a short screen, always inside the width and the gap', () => {
  const measure = (t, size) => t.length * size * 0.72; // about the width of heavy capitals
  const tall = scene.logoLayout(393, 48, 224, measure);
  assert.equal(tall.lines.length, 2);
  assert.deepEqual(tall.lines.map((l) => l.t), scene.LOGO);
  assert.ok(tall.lines[1].size > tall.lines[0].size, 'ПАРОВОЗИК is the big word');
  const short = scene.logoLayout(320, 48, 90, measure);
  assert.equal(short.lines.length, 1);
  for (const [W, top, bottom] of [[393, 48, 224], [320, 48, 90], [320, 48, 130], [700, 48, 400], [360, 48, 60]]) {
    const lay = scene.logoLayout(W, top, bottom, measure);
    assert.ok(lay.height <= bottom - top + 0.01, `${W}: fits the gap`);
    for (const l of lay.lines) {
      assert.ok(measure(l.t, l.size) <= W - 28 + 1, `${W}: ${l.t} fits the width`);
      assert.ok(l.y - l.size * 0.62 >= top - 1 && l.y + l.size * 0.62 <= bottom + 1, `${W}: ${l.t} is between ${top} and ${bottom}`);
    }
  }
});

test('the intro\'s road winds within its band and leans the way it goes', () => {
  const W = 393, y0 = 700, amp = 20;
  for (let x = -40; x <= W + 40; x += 7) {
    const p = scene.paradeAt(x, W, y0, amp), q = scene.paradeAt(x + 0.5, W, y0, amp);
    assert.ok(Math.abs(p.y - y0) <= amp + 1e-9);
    assert.ok(Math.abs(Math.tan(p.a) - (q.y - p.y) / 0.5) < 0.05, 'the lean is the slope');
  }
});
