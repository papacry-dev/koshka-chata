// «Кошачий паровозик» (🧪 Лаборатория, public/lab/snake.js): the rules played in node. The rooms are well built, she walks and
// turns as a snake does, kittens join behind her, three of a fur run home, a bump scatters them, the boxes, the dog, the roof's
// edges, the door and the way out, the clock, and whole games by bots of three skills (what def.par is chosen from).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as snake from '../public/lab/snake.js';
import { botGame } from './lab-snake-bot.js';

const {
  COLS, ROWS, DOOR_C, DURATION, PTS, ROOMS, DIZZY, ROOM_PAUSE, EXIT_SPEED, def, sfx,
  newGame, turn, step, advance, lookAhead, gathered, triplePoints, speed, timeLeft, body,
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

test('the lab card and the countdown: the contract, the sounds it plays are its own or the shell\'s', () => {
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
    // all of the floor is one piece
    const seen = new Set([`${R.start[0]},${R.start[1]}`]), list = [R.start];
    for (let q = 0; q < list.length; q++) for (const [dx, dy] of Object.values(snake.DIRS)) {
      let c = list[q][0] + dx; const r = list[q][1] + dy;
      if (R.wrap) c = (c + COLS) % COLS;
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

test('a bump: into a wall, a thing, her own train or the dog — she stays stunned, the kittens scatter over the floor to gather again', () => {
  const wall = fresh();
  start(wall, 'down'); step(wall);
  const ev = step(wall);
  assert.equal(ev[0].type, 'bump'); assert.equal(ev[0].kind, 'wall');
  assert.deepEqual(at(wall), [5, 14], 'she stays where she was');
  assert.ok(wall.waiting && wall.dizzy === DIZZY);
  assert.equal(turn(wall, 'down'), true, 'a swipe while stunned waits…');
  run(wall, (s) => s.dizzy === 0, DIZZY + 0.1);
  assert.ok(wall.waiting, '…and is dropped when it leads into the wall again');
  assert.equal(turn(wall, 'down'), false, 'standing, a way into the wall is refused');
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

test('the boxes: into one, out of the other the same way, the train after her; the roof: over one edge, in at the other', () => {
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

  const roof = fresh(3);
  roof.head = { c: 1, r: 12 }; roof.trail = [{ c: 1, r: 12 }];
  start(roof, 'left'); step(roof);
  assert.deepEqual(at(roof), [10, 12], 'over the left edge: the right one');
  step(roof);
  assert.deepEqual(at(roof), [9, 12]);
  assert.equal(lookAhead(fresh(0), 'left', { c: 0, r: 3 }).kind, 'wall', 'a room has walls');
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

test('the end: 90 seconds of play; the roof done sooner — every second left is points', () => {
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
  assert.equal(win.pts, 40 * PTS.time);
  assert.ok(roof.win);
  assert.equal(roof.score, PTS.kitten + PTS.out + 4 * PTS.room + 40 * PTS.time);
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
  assert.deepEqual([plain(1), plain(2), plain(3), plain(4)], [220, 580, 1080, 1720]);
  assert.ok(def.par > plain(2) && def.par < plain(3), `${def.par}`);
});

// Bots of three skills, 30 games each. The strong one sees everything at once and never errs (no human does: it is the
// ceiling); the decent one turns a step late now and then and takes a wrong way sometimes; the weak one takes the nearest kitten,
// whatever its fur, and errs often. Bots play better than people (they never miss a swipe): only the order of them is checked.
test('whole games: they end within 90 s of play, a better player scores more, triples and boxes come up in play', () => {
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
});
