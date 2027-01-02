// A player of «Кошачий паровозик» (public/play/snake.js) for the tests and the browser check: not a test itself (npm test runs
// *.test.js). botTurn(s, api, o) is the way to go now or null; api is the game's module (the browser passes window.__snake.api),
// the function uses nothing else, so the browser check can send its source as it is.
// o.colours: go for kittens of the fur behind her (triples), else the nearest one; o.exitAt: kittens in the train that send her
// to the open door (o.exitAsap: as soon as it opens; it goes anyway when time runs short). A player's mistakes, a chance each
// step: o.late (the turn she wanted comes a step late) and o.slip (a random free way).
export function botTurn(s, api, o = {}) {
  const { COLS, ROWS, DOOR_C, DIRS, OPP, lookAhead, dist } = api;
  if (s.phase !== 'play') return null;
  const colours = o.colours !== false, exitAt = o.exitAt ?? 6, rnd = o.random || Math.random;
  const n = s.train.length, front = s.train[0];
  const at = (c, r) => r * COLS + c;
  const bodyIx = new Map();
  for (let i = 1; i <= n; i++) bodyIx.set(at(s.trail[i].c, s.trail[i].r), i);
  const near = (a, b, n) => { const x = Math.abs(a - b); return Math.min(x, n - x) <= 1; }; // the dog and the pigeon walk over the edges
  const dogNear = (c, r) => (s.dog && r === s.dog.r && near(c, s.dog.c, COLS)) || (s.bird && c === s.bird.c && near(r, s.bird.r, ROWS));
  const kitAt = new Map(s.kittens.map((k) => [at(k.c, k.r), k]));
  const wrong = (k) => colours && n > 0 && k.fur !== front;
  const dirs = Object.keys(DIRS).filter((d) => s.waiting || !n || d !== OPP[s.dir]);
  /** A step from `cell` at depth t: where it lands, or null when it is a bump (her own train steps on as she walks). */
  const next = (cell, d, t) => {
    const x = lookAhead(s, d, cell);
    if (x.kind === 'door') return { c: x.c, r: x.r, door: true };
    if (x.kind !== 'go' && x.kind !== 'self') return null;
    if (dogNear(x.c, x.r)) return null;
    const i = bodyIx.get(at(x.c, x.r));
    if (i !== undefined && i < n && t + 1 <= n - i) return null;
    return { c: x.c, r: x.r };
  };
  // the shortest ways from her head: the first step of each cell's way
  const first = new Map(), depth = new Map(), queue = [];
  const start = { c: s.head.c, r: s.head.r };
  for (const d of dirs) {
    const x = next(start, d, 0);
    if (!x || x.door) { if (x?.door) first.set('door', d); continue; }
    const id = at(x.c, x.r);
    if (first.has(id)) continue;
    first.set(id, d); depth.set(id, 1);
    const k = kitAt.get(id);
    if (!(k && wrong(k))) queue.push(x); // a kitten of another fur is a goal at most, not a way through
  }
  for (let q = 0; q < queue.length; q++) {
    const cell = queue[q], id0 = at(cell.c, cell.r), t = depth.get(id0);
    for (const d of Object.keys(DIRS)) {
      const x = next(cell, d, t);
      if (!x) continue;
      if (x.door) { if (!first.has('door')) { first.set('door', first.get(id0)); depth.set('door', t + 1); } continue; }
      const id = at(x.c, x.r);
      if (first.has(id)) continue;
      first.set(id, first.get(id0)); depth.set(id, t + 1);
      const k = kitAt.get(id);
      if (!(k && wrong(k))) queue.push(x);
    }
  }
  // where to: the open door, the fish while it lasts, the best kitten
  const goals = [];
  const left = api.DURATION - s.time;
  if (s.doorOpen && first.has('door') && (n >= exitAt || left < 12 || (s.home + n >= s.room.goal && o.exitAsap))) goals.push({ id: 'door', cost: -100 });
  if (s.fish && first.has(at(s.fish.c, s.fish.r))) {
    const t = depth.get(at(s.fish.c, s.fish.r));
    if (t / api.speed(s) < s.fish.t - 0.3) goals.push({ id: at(s.fish.c, s.fish.r), cost: t - 3 });
  }
  for (const k of s.kittens) {
    const id = at(k.c, k.r);
    if (!first.has(id)) continue;
    goals.push({ id, cost: depth.get(id) + (wrong(k) ? 8 : colours && n && k.fur === front ? -3 : 0) });
  }
  if (s.doorOpen && first.has('door') && !goals.some((x) => x.id !== 'door')) goals.push({ id: 'door', cost: 0 });
  goals.sort((a, b) => a.cost - b.cost);
  // room to turn around after the first step: the cells she can reach then (her train a wall, the tail excepted)
  const room = (d) => {
    const x = next(start, d, 0);
    if (!x) return -1;
    if (x.door) return 999;
    const seen = new Set([at(x.c, x.r)]), list = [x];
    for (let q = 0; q < list.length && list.length < 60; q++) {
      for (const dd of Object.keys(DIRS)) {
        const y = lookAhead(s, dd, list[q]);
        if (y.kind !== 'go' && y.kind !== 'self') continue;
        const id = at(y.c, y.r), i = bodyIx.get(id);
        if (seen.has(id) || (i !== undefined && i < n - 1) || (y.c === start.c && y.r === start.r) || dogNear(y.c, y.r)) continue;
        seen.add(id); list.push(y);
      }
    }
    return list.length;
  };
  const need = Math.min(n + 4, 24);
  const safe = dirs.filter((d) => room(d) >= need);
  if (rnd() < (o.slip || 0)) { const ok = dirs.filter((d) => room(d) > 0); if (ok.length) return ok[Math.floor(rnd() * ok.length)]; }
  if (!s.waiting && rnd() < (o.late || 0)) return s.dir;
  for (const gl of goals) { const d = first.get(gl.id); if (safe.includes(d)) return d; }
  let best = null, size = -1;
  for (const d of (safe.length ? safe : dirs)) { const r = room(d); if (r > size || (r === size && d === s.dir)) { best = d; size = r; } }
  return best;
}

/** Plays a whole game with the bot in frames of dt, deciding once a step (just before it); returns the state at its end.
 *  o.lag: a person's reaction, seconds between seeing and the swipe landing (each time 0.7–1.3 of it). A person looks ahead:
 *  the swipe is meant for the next step and made `lag` before it; a step shorter than the reaction and it lands a step late
 *  (the faster she walks, the more of them do). */
export function botGame(api, seed, o = {}, dt = 1 / 60) {
  const s = api.newGame(seed), rnd = o.random || Math.random;
  let guard = 0, pending = null, clock = 0, lag = 0, seen = null;
  while (s.phase !== 'done' && guard++ < 200000) {
    clock += dt;
    if (pending && clock >= pending.at) { if (s.phase === 'play') api.turn(s, pending.d); pending = null; }
    if (o.lag && !lag) lag = o.lag * (0.7 + 0.6 * rnd());
    // once a step (s.trail[0] is a new cell each step), as late as the swipe still lands before it
    const due = s.waiting ? s.dizzy === 0 : !s.queue.length && seen !== s.trail[0] && s.stepAcc + (lag + 2 * dt) * api.speed(s) >= 1;
    if (s.phase === 'play' && due && !pending) {
      seen = s.trail[0];
      const d = botTurn(s, api, o);
      if (d && (s.waiting || d !== s.dir)) { if (o.lag) { pending = { d, at: clock + lag }; lag = 0; } else api.turn(s, d); }
    }
    api.advance(s, dt);
  }
  return s;
}
