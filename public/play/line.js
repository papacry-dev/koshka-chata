// «Одной лапкой», a game of «Игры» (GAMES.line; the owner, 2.01: «линии соединить между точками… в кошачьем виде»). A figure of
// stars and lines over the night roofs: draw it all in one stroke, from star to star, every line once, with a paw along a
// golden thread. Every figure is a cat's picture (a head, a fish, a paw, a mouse…): done, the rest of the picture lights up,
// its name shows, and it stays up in the sky as a small constellation. The clock: 60 seconds, every figure done gives more
// (fewer as the round goes on), the figures grow from 5 lines to 16, the sky goes from dusk to the northern lights.
// The figures and the rules: ./line-figure.js (test/line.test.js plays them in node, bots too). The look: ./line-art.js.
import {
  START_SEC, FIG_SEC, LINE_PTS, CLEAN_MULT, MIN_GAP, CLEAR, figSec, newRound, figureDone, timeLeft, roundScore, touch, undo, restart,
  strokeEnd, isDone, isStuck, goodStarts, makeFigure,
} from './line-figure.js';
import {
  STAGES, stageOf, bakeSky, bakeStars, bakeLogo, addMemo, makeTwinkles, drawTwinkles, drawMeteor, drawButton, drawPill, sparkleAt, FONT,
} from './line-art.js';

export const def = {
  name: 'Одной лапкой', emoji: '⭐',
  desc: `Проведи лапкой всю фигуру из звёзд одной линией, не проходя линию дважды. На часах ${START_SEC} с, каждая фигура добавляет секунды, без ошибок — очки ×${CLEAN_MULT}.`,
  rules: [['линия', `+${LINE_PTS}`], ['без ошибок', `×${CLEAN_MULT}`], ['фигура', `до +${FIG_SEC} с`]],
  how: 'Веди пальцем от звезды к звезде',
  par: 3000,
};
/** Its own sounds (public/sfx/), loaded as it opens; the shell's (count, tick, sparkle, chord, wow, fanfare…) come anyway. */
export const sfx = ['line-star', 'line-pick', 'line-undo', 'line-stuck', 'line-done', 'swoosh', 'mew', 'ding', 'harp'];

/** How far the figure keeps from the screen's sides: an edge star out of Android's back-gesture zone (about 24–32 px), where a
 *  stroke started at the edge could close the game (designer, 2.01, idea 37). The sky and the roofs stay the whole width. */
export const edgePad = (W) => Math.max(36, W * 0.1);

const TAU = Math.PI * 2;
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (p) => 1 - (1 - clamp(p, 0, 1)) ** 3;
const haptic = (t = 'light') => { try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t); } catch {} };
const hapticN = (t) => { try { window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(t); } catch {} };
/** The thread's notes over a figure: the major pentatonic up an octave and a half, the last line always the top. */
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19];
const BASE_RATE = 0.74;
const PARTS = 48; // sparks on the screen at most
const NEXT_MS = 1250; // a figure done: the celebration, then the next one (the clock waits)
const HINT_MS = 4500; // nothing started for this long: the good stars pulse
const THREAD = '#ffc95e';
/** Said once a round, when it first happens. */
const NOTES = {
  odd: 'Эта фигура начинается не с любой звезды',
  stuck: 'Тупик! ↶ шаг назад или ⟲ заново',
};

export function play(g) {
  const { peekCat } = g.kit;
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const dev = typeof location !== 'undefined' && /[?&]dev\b/.test(location.search);
  const seed = (Math.random() * 2 ** 31) >>> 0;
  let R = newRound(seed);
  let phase = 'wait', t0 = 0, last = 0, el = 0, paused = 0, pauseAt = 0, shown = 0, ended = false;
  let finger = null, parts = [], floaters = [], memos = [], steps = [], notes = [], said = new Set();
  let pops = new Map(), drawn = [], bad = null, stuckAt = 0, idleAt = 0, happyUntil = 0, pawUp = 0, done = null, appear = 0, restarted = false;
  let sky = null, skyOld = null, skyFade = 0, stage = 0, stars = null, twinkles = null, meteor = null, nextMeteor = 0, intro = null, ilast = 0, lastL = null;
  let press = null; // a button held: 'undo' | 'restart'
  const log = dev ? [] : null; // DEV: what it played, for a test

  const sound = (id, o) => { log?.push({ t: Math.round(performance.now()), id, rate: o?.rate }); g.sound(id, o); };
  const later = (ms, fn) => steps.push({ at: performance.now() + ms, fn });
  const note = (k) => { if (said.has(k)) return; said.add(k); notes.push({ t: NOTES[k], t0: performance.now(), d: 2600 }); };

  // ---- where everything is: the HUD, the small constellations done, the figure's name, the sky with the figure, the sill
  function layout() {
    const { W, H } = g, top = 46;
    if (lastL && lastL.W === W && lastL.H === H) return lastL;
    const sill = Math.round(clamp(H * 0.15, 92, 132)), sillY = H - sill, roofY = sillY;
    const memoY = top + 14, nameY = top + 66, boxTop = top + 92, boxBot = sillY - 30, pad = edgePad(W);
    const s = Math.floor(Math.min(W - 2 * pad, boxBot - boxTop));
    const fx = Math.round((W - s) / 2), fy = Math.round(boxTop + (boxBot - boxTop - s) / 2);
    const R0 = clamp(s * 0.043, 11, 17); // a star's size on the screen
    const hit = Math.min(36, Math.max(22, MIN_GAP * s * 0.5)); // a tap finds the star this near
    const dragHit = Math.min(hit * 0.85, CLEAR * s * 0.95); // a finger dragged along takes a star only this near (no star too near a line)
    const br = clamp(sill * 0.24, 22, 28), cat = clamp(sill * 0.36, 28, 42);
    const mr = clamp(W * 0.06, 16, 26), moon = { x: W - mr * 2.2, y: clamp((nameY + 30 + fy) / 2, nameY + 14 + mr, fy + mr * 0.5), r: mr };
    lastL = { W, H, top, sill, sillY, roofY, memoY, nameY, s, fx, fy, R0, hit, dragHit, cat, catX: W / 2, catY: H - cat * 0.35, moon,
      undo: { x: br + 18, y: sillY + sill * 0.5, r: br }, restart: { x: W - br - 18, y: sillY + sill * 0.5, r: br } };
    sky = null; stars = null; twinkles = null;
    return lastL;
  }
  const starXY = (L, i, fig = R.fig) => ({ x: L.fx + fig.pts[i][0] * L.s, y: L.fy + fig.pts[i][1] * L.s });
  /** Where the k-th constellation done sits among the small ones at the top: a row, a second under it, then again in between. */
  function memoSpot(L, k) {
    const gap = 40, n = Math.max(3, Math.floor((L.W - 80) / gap)), row = Math.floor(k / n) % 2, layer = Math.floor(k / (2 * n)) % 2, i = k % n;
    return { x: (L.W - (n - 1) * gap) / 2 + i * gap + (layer ? gap / 2 : 0), y: L.memoY + row * 24 + (layer ? 4 : 0), s: 22 };
  }
  function art(L) {
    if (!sky) {
      sky = bakeSky(L, STAGES[stage], dpr);
      memos.forEach((m, k) => { const sp = memoSpot(L, k); addMemo(sky, dpr, m, sp.x, sp.y, sp.s); });
    }
    if (!stars) stars = bakeStars(L.R0, dpr);
    if (!twinkles) twinkles = makeTwinkles(L);
  }
  function paintHud() {
    for (const e of [g.hudL, g.hudR]) { e.style.color = '#fff'; e.style.textShadow = '0 1px 4px rgba(0,0,0,.55)'; }
    const x = g.canvas.parentElement?.querySelector('.game-close');
    if (x) { x.style.color = '#fff'; x.style.background = 'rgba(255,255,255,.18)'; }
  }

  // ---- the finger
  const canvasXY = (e) => { const r = g.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  function starAt(L, p, rad) {
    let best = -1, bd = rad;
    R.fig.pts.forEach((_, i) => { const q = starXY(L, i), d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = i; } });
    return best;
  }
  const onButton = (b, p) => Math.hypot(p.x - b.x, p.y - b.y) < b.r + 10;
  const playing = () => phase === 'play' && !done && !ended && !g.isStopped();
  /** The finger came onto star d: the rules say what it does (line-figure.js touch), the screen answers. */
  function reach(L, d, tap) {
    const s = R.stroke, before = strokeEnd(s), res = touch(s, d), now = performance.now();
    idleAt = now;
    if (res === 'start') {
      sound('line-pick', { vol: 0.6, rate: 1 });
      pop(d, now, 1); haptic('light');
    } else if (res === 'line') {
      const n = s.passed.length, q = R.fig.lines > 1 ? (n - 1) / (R.fig.lines - 1) : 1, semi = SCALE[Math.round(q * (SCALE.length - 1))];
      sound('line-star', { rate: BASE_RATE * 2 ** (semi / 12), vol: 0.75 + q * 0.2 });
      drawn.push({ e: s.passed[n - 1], from: before, t0: now });
      pop(d, now, 1 + q * 0.4); burst(L, d, 6 + Math.round(q * 6)); haptic('light');
      pawUp = 1;
      if (isDone(s)) figureOver(L, now);
      else if (isStuck(s)) { stuckAt = now; sound('line-stuck', { vol: 0.7 }); hapticN('error'); note('stuck'); }
    } else if (res === 'back') {
      sound('line-undo', { vol: 0.55, rate: 1.1 });
      drawn = drawn.filter((x) => s.used[x.e]); stuckAt = 0; haptic('light');
    } else if (tap && res !== 'same') {
      if (!s.passed.length) { // nothing drawn yet: a tap on another star moves the start there (free)
        undo(s); touch(s, d); sound('line-pick', { vol: 0.6, rate: 1.06 }); pop(d, now, 1);
      } else { bad = { i: d, t0: now }; sound('line-pick', { vol: 0.5, rate: 0.62 }); hapticN('warning'); }
    }
  }
  /** A finger dragged from a to b: every star along the way, in order (a fast swipe skips none). */
  function sweep(L, a, b) {
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (L.dragHit * 0.5)));
    for (let k = 1; k <= n && playing(); k++) {
      const p = { x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }, d = starAt(L, p, L.dragHit);
      if (d < 0) { finger.on = -1; continue; }
      if (d === finger.on) continue;
      finger.on = d;
      if (d !== strokeEnd(R.stroke)) reach(L, d, false);
    }
  }
  function pressButton(kind) {
    const s = R.stroke, now = performance.now();
    if (kind === 'undo') {
      if (!s.path.length) return;
      undo(s); drawn = drawn.filter((x) => s.used[x.e]); stuckAt = 0; idleAt = now;
      sound('line-undo', { vol: 0.6 }); haptic('light');
    } else {
      if (!s.path.length) return;
      const had = s.passed.length;
      restart(s); drawn = []; stuckAt = 0; idleAt = now; restarted = true;
      sound('swoosh', { vol: 0.5, rate: 1.15 }); haptic('medium');
      if (had) for (const i of R.fig.pts.keys()) if (Math.random() < 0.5) burst(layout(), i, 1);
    }
  }
  g.canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!playing() || finger) return;
    const L = layout(), p = canvasXY(e);
    if (onButton(L.undo, p)) { press = 'undo'; pressButton('undo'); return; }
    if (onButton(L.restart, p)) { press = 'restart'; pressButton('restart'); return; }
    finger = { id: e.pointerId, x: p.x, y: p.y, on: -1 };
    g.canvas.setPointerCapture?.(e.pointerId);
    const d = starAt(L, p, L.hit);
    if (d >= 0) { finger.on = d; reach(L, d, true); }
  });
  g.canvas.addEventListener('pointermove', (e) => {
    if (!finger || e.pointerId !== finger.id) return;
    const L = layout(), p = canvasXY(e);
    if (playing()) sweep(L, finger, p);
    if (finger) { finger.x = p.x; finger.y = p.y; } // a figure done on the way lets the finger go
  });
  const up = (e) => { if (press) press = null; if (!finger || e.pointerId !== finger.id) return; finger = null; };
  g.canvas.addEventListener('pointerup', up);
  g.canvas.addEventListener('pointercancel', up);
  g.canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // ---- a figure done: its picture lights up, the name and the points, the sky keeps it, the next one comes
  function figureOver(L, now) {
    const fig = R.fig, mistakes = R.stroke.mistakes, k = R.k, pts = figureDone(R, el);
    done = { fig, t0: now, pts, k, clean: !mistakes, sec: figSec(k), drawnE: fig.edges.map((_, i) => i) };
    pauseAt = now; finger = null; drawn = []; stuckAt = 0; bad = null; happyUntil = now + 1800;
    sound('line-done', { vol: 0.85 });
    if (!mistakes) sound('mew', { vol: 0.5, rate: rnd(1.05, 1.2), delay: 0.25 });
    if (pts.quick > 0) sound('ding', { vol: 0.5, rate: 1.2, delay: 0.42 });
    hapticN('success');
    const c = { x: L.fx + L.s / 2, y: L.fy + L.s / 2 };
    for (let i = 0; i < 26; i++) spark(c.x + rnd(-L.s, L.s) * 0.35, c.y + rnd(-L.s, L.s) * 0.35, rnd(-140, 140), rnd(-200, 40), i % 3 ? THREAD : '#fff');
    floaters.push({ x: c.x, y: L.fy + L.s * 0.5, t: `+${pts.total}`, c: '#ff9f1c', a: 1.6 });
    if (!mistakes || Math.random() < 0.3) meteor = { x: rnd(0.1, 0.5) * L.W, y: L.top + 30, vx: L.W * 0.5, vy: L.s * 0.3, t0: now + 300, d: 900 };
    later(NEXT_MS * 0.7, () => { // the constellation flies up among the others
      const sp = memoSpot(L, memos.length);
      done.fly = { t0: performance.now(), sp };
      sound('swoosh', { vol: 0.35, rate: 0.9 });
    });
    later(NEXT_MS, () => nextFigure(L));
  }
  function nextFigure(L) {
    if (g.isStopped() || !done) return;
    const now = performance.now(), sp = memoSpot(L, memos.length);
    const wf = done.wf || wholeFit(done.fig), at = ([x, y]) => [x * wf.k + wf.ox, y * wf.k + wf.oy]; // kept as it flew: the whole picture
    const memo = { edges: done.fig.edges, pts: done.fig.pts.map(at), rest: done.fig.rest.map((r) => [...at([r[0], r[1]]), ...at([r[2], r[3]])]) };
    memos.push(memo);
    if (sky) addMemo(sky, dpr, memo, sp.x, sp.y, sp.s);
    paused += now - pauseAt;
    el = (now - t0 - paused) / 1000;
    R.figT0 = el; done = null; appear = now; idleAt = now; restarted = false;
    const ns = stageOf(R.k);
    if (ns !== stage) { // a new sky: the old one fades out over the new, its name for a moment
      skyOld = sky; stage = ns; sky = null; skyFade = now;
      sound('harp', { vol: 0.6 });
      notes.push({ t: `✨ ${STAGES[stage].name}`, t0: now + 200, d: 2200 });
    }
    if (R.fig.odd.length === 2) note('odd');
  }

  // ---- juice
  function pop(i, now, a) { pops.set(i, { t0: now, a }); }
  function spark(x, y, vx, vy, c) {
    if (parts.length >= PARTS) parts.shift();
    parts.push({ x, y, vx, vy, c, life: rnd(0.5, 0.9), t: 0, s: rnd(2.5, 5), rot: rnd(0, TAU) });
  }
  function burst(L, i, n) { const p = starXY(L, i); for (let k = 0; k < n; k++) { const a = rnd(0, TAU), v = rnd(50, 150); spark(p.x, p.y, Math.cos(a) * v, Math.sin(a) * v, k % 2 ? THREAD : '#fff4d0'); } }
  function drawParts(ctx, dt) {
    parts = parts.filter((p) => (p.t += dt) < p.life);
    for (const p of parts) {
      p.vy += 160 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.97;
      ctx.globalAlpha = 1 - p.t / p.life;
      sparkleAt(ctx, p.x, p.y, p.s * (1 - (p.t / p.life) * 0.5), p.c);
    }
    ctx.globalAlpha = 1;
  }

  // ---- drawing
  function drawSky(ctx, L, now) {
    if (skyOld) {
      const q = (now - skyFade) / 1500;
      if (q >= 1) skyOld = null;
      else {
        ctx.drawImage(sky, 0, 0, L.W, L.H);
        ctx.globalAlpha = 1 - ease(q); ctx.drawImage(skyOld, 0, 0, L.W, L.H); ctx.globalAlpha = 1;
        return;
      }
    }
    ctx.drawImage(sky, 0, 0, L.W, L.H);
  }
  /** A line of the figure: dotted and faint until passed; passed, a golden thread (a wide soft stroke under a bright one). */
  function drawFigure(ctx, L, now, fig, { a = 1, used = null, fresh = [], glow = 0, off = null } = {}) {
    const P = (i) => (off ? off(i) : starXY(L, i, fig));
    ctx.save(); ctx.globalAlpha = a; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(190,210,255,.5)'; ctx.lineWidth = 2; ctx.setLineDash([2, 7]); // the lines to go
    ctx.beginPath();
    fig.edges.forEach(([i, j], e) => { if (used?.[e]) return; const p = P(i), q = P(j); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); });
    ctx.stroke(); ctx.setLineDash([]);
    const segs = [];
    fig.edges.forEach(([i, j], e) => {
      if (!used?.[e]) return;
      const f = fresh.find((x) => x.e === e), p = P(f ? f.from : i), q = P(f ? (f.from === i ? j : i) : j);
      const k = f ? ease((now - f.t0) / 110) : 1; // a line just passed runs out from its star
      segs.push([p.x, p.y, p.x + (q.x - p.x) * k, p.y + (q.y - p.y) * k]);
    });
    const thread = (w, c) => { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.beginPath(); for (const [x1, y1, x2, y2] of segs) { ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); } ctx.stroke(); };
    thread(L.R0 * (0.95 + glow * 0.6), `rgba(255,190,90,${0.22 + glow * 0.2})`);
    thread(Math.max(3, L.R0 * 0.34), glow ? '#fff3d0' : THREAD);
    thread(1.2, 'rgba(255,255,255,.7)');
    ctx.restore();
  }
  function drawStars(ctx, L, now, hint) {
    const s = R.stroke, end = strokeEnd(s), deg = R.fig.pts.map(() => 0), left = R.fig.pts.map(() => 0);
    R.fig.edges.forEach(([a, b], e) => { deg[a]++; deg[b]++; if (!s.used[e]) { left[a]++; left[b]++; } });
    const good = hint ? new Set(goodStarts(R.fig)) : null, stuck = stuckAt && isStuck(s);
    const ap = appear ? clamp((now - appear) / 380, 0, 1) : 1;
    R.fig.pts.forEach((_, i) => {
      const p = starXY(L, i), pp = pops.get(i);
      let k = 1;
      if (pp) { const q = (now - pp.t0) / 320; if (q >= 1) pops.delete(i); else k += Math.sin(q * Math.PI) * 0.55 * pp.a; }
      if (ap < 1) k *= ease((ap * R.fig.pts.length - i * 0.4) / 1.5 + 0.2);
      if (k <= 0.01) return;
      let kind = left[i] ? 'idle' : 'lit';
      if (good?.has(i)) { kind = 'hint'; k *= 1 + 0.22 * (0.5 + 0.5 * Math.sin(now / 140)); }
      if (i === end) kind = stuck ? 'bad' : 'end';
      if (bad?.i === i && now - bad.t0 < 400) { kind = 'bad'; p.x += Math.sin((now - bad.t0) / 22) * 4 * (1 - (now - bad.t0) / 400); }
      const im = stars[kind], S = im.S * k;
      ctx.drawImage(im, p.x - S / 2, p.y - S / 2, S, S);
      if (i === end && !stuck) { // the end of the stroke: a ring that breathes, bigger than a finger, so it is seen around it
        ctx.strokeStyle = 'rgba(255,230,160,.8)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, L.R0 * (1.7 + 0.15 * Math.sin(now / 180)), 0, TAU); ctx.stroke();
      }
      if (left[i] && deg[i] > 2 && left[i] < deg[i]) { // lines still to go from here: small dots under the star
        ctx.fillStyle = 'rgba(255,255,255,.75)';
        for (let d = 0; d < left[i]; d++) { ctx.beginPath(); ctx.arc(p.x + (d - (left[i] - 1) / 2) * 6, p.y + L.R0 * 1.35, 1.7, 0, TAU); ctx.fill(); }
      }
    });
  }
  /** The live bit of the thread: from the stroke's end to the finger, faint, so the way ahead shows past the finger. */
  function drawReach(ctx, L) {
    const end = strokeEnd(R.stroke);
    if (!finger || end < 0 || done) return;
    const p = starXY(L, end), d = Math.hypot(finger.x - p.x, finger.y - p.y);
    if (d < L.R0) return;
    ctx.save(); ctx.strokeStyle = 'rgba(255,214,130,.55)'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(finger.x, finger.y); ctx.stroke(); ctx.restore();
  }
  /** The whole picture (the figure and the rest of its outline) fitted back into the figure's box: { k, ox, oy } of 0..1. */
  function wholeFit(fig) {
    const xs = [...fig.pts.map((p) => p[0]), ...fig.rest.flatMap((r) => [r[0], r[2]])], ys = [...fig.pts.map((p) => p[1]), ...fig.rest.flatMap((r) => [r[1], r[3]])];
    const x0 = Math.min(...xs), y0 = Math.min(...ys), span = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0, 1e-6), k = Math.min(1, 1 / span);
    return { k, ox: (1 - (Math.max(...xs) - x0) * k) / 2 - x0 * k, oy: (1 - (Math.max(...ys) - y0) * k) / 2 - y0 * k };
  }
  function drawDone(ctx, L, now) {
    const q = (now - done.t0) / NEXT_MS, fig = done.fig, wf = done.wf || (done.wf = wholeFit(fig));
    const m = ease((q - 0.08) / 0.3); // the figure steps back so the whole picture shows
    const kk = 1 + (wf.k - 1) * m, ox = wf.ox * m, oy = wf.oy * m;
    let place = (x, y) => ({ x: L.fx + (x * kk + ox) * L.s, y: L.fy + (y * kk + oy) * L.s }), a = 1;
    if (done.fly) { // it shrinks and flies up to its place among the small ones
      const f = ease((now - done.fly.t0) / (NEXT_MS * 0.3)), sp = done.fly.sp;
      const cx = L.fx + L.s / 2 + (sp.x - L.fx - L.s / 2) * f, cy = L.fy + L.s / 2 + (sp.y - L.fy - L.s / 2) * f, s = L.s + (sp.s - L.s) * f;
      place = (x, y) => ({ x: cx + (x * kk + ox - 0.5) * s, y: cy + (y * kk + oy - 0.5) * s });
      a = 1 - f * 0.4;
    }
    const off = (i) => place(fig.pts[i][0], fig.pts[i][1]);
    const glow = clamp(1 - q * 1.6, 0, 1);
    if (fig.rest.length) { // the rest of the picture: it shows what the figure was
      ctx.save(); ctx.globalAlpha = m * a * 0.8; ctx.strokeStyle = '#ffe3a6'; ctx.lineWidth = done.fly ? 1 : 2; ctx.lineCap = 'round';
      if (!done.fly) ctx.setLineDash([5, 5]);
      ctx.beginPath();
      for (const [x1, y1, x2, y2] of fig.rest) { const p = place(x1, y1), r = place(x2, y2); ctx.moveTo(p.x, p.y); ctx.lineTo(r.x, r.y); }
      ctx.stroke(); ctx.restore();
    }
    drawFigure(ctx, done.fly ? { ...L, R0: L.R0 * 0.5 } : L, now, fig, { a, used: fig.edges.map(() => true), glow, off });
    ctx.save(); ctx.globalAlpha = a;
    const S0 = stars.lit.S * (done.fly ? 0.4 : (0.75 + 0.25 * kk) * (1 + glow * 0.3));
    fig.pts.forEach((_, i) => { const p = off(i); ctx.drawImage(stars.lit, p.x - S0 / 2, p.y - S0 / 2, S0, S0); });
    ctx.restore();
    if (!done.fly) { // over the figure, where its name was: what it is, the seconds it gave, clean or not
      const sc = 1 + 0.25 * Math.max(0, 1 - q * 5);
      ctx.save(); ctx.translate(L.W / 2, L.nameY + 4); ctx.scale(sc, sc);
      drawPill(ctx, 0, 0, `${fig.name}!`, { px: 19, color: '#ffe9a8', bg: 'rgba(20,16,60,.78)' });
      ctx.restore();
      drawPill(ctx, L.W / 2, L.nameY + 36, done.clean ? `+${done.sec} с · без ошибок ×${CLEAN_MULT}` : `+${done.sec} с`, { px: 13, color: '#9ef0c4', bg: 'rgba(10,40,40,.7)', alpha: clamp(q * 5, 0, 1) });
    }
  }
  function drawName(ctx, L, now) {
    if (done) return;
    const a = appear ? clamp((now - appear) / 300, 0, 1) : 1, s = R.stroke;
    const txt = `${R.solved + 1}. ${R.fig.name} · ${R.fig.lines} ${R.fig.lines < 5 ? 'линии' : 'линий'}`;
    drawPill(ctx, L.W / 2, L.nameY, txt, { px: 13, color: '#eaf0ff', alpha: a });
    if (!s.mistakes) drawPill(ctx, L.W / 2, L.nameY + 22, `без ошибок ×${CLEAN_MULT}`, { px: 11, color: '#ffd36b', bg: 'rgba(60,30,10,.45)', alpha: a * 0.9 });
  }
  function drawNotes(ctx, L, now) {
    notes = notes.filter((n) => now < n.t0 + n.d);
    const n = notes[0];
    if (!n || now < n.t0) return;
    const q = (now - n.t0) / n.d, a = Math.min(1, q * 8, (1 - q) * 5);
    drawPill(ctx, L.W / 2, L.sillY - 16, n.t, { px: 13, color: '#fff', bg: 'rgba(12,14,44,.75)', alpha: a });
  }
  function drawSill(ctx, L, now) {
    const s = R.stroke, stuck = stuckAt && isStuck(s) ? 0.5 + 0.5 * Math.sin(now / 160) : 0;
    const on = playing() && s.path.length > 0;
    ctx.save(); ctx.globalAlpha = on ? 1 : 0.45;
    drawButton(ctx, L.undo, 'undo', stuck, press === 'undo');
    drawButton(ctx, L.restart, 'restart', stuck, press === 'restart');
    ctx.restore();
    const end = strokeEnd(s), lk = finger || (end >= 0 ? starXY(L, end) : { x: L.W / 2, y: L.fy + L.s / 2 });
    peekCat(ctx, L.catX, L.catY, L.cat, g.color, lk.x, lk.y, { paw: pawUp, happy: now < happyUntil || ended, face: g.face });
  }

  function draw(dt, now = performance.now()) {
    const { ctx } = g, L = layout();
    art(L);
    if (!sky) return;
    drawSky(ctx, L, now);
    drawTwinkles(ctx, twinkles, now);
    if (meteor && !drawMeteor(ctx, meteor, now)) meteor = null;
    if (!meteor && now > nextMeteor) { nextMeteor = now + rnd(7000, 14000); meteor = { x: rnd(0.2, 0.9) * L.W, y: rnd(0.08, 0.3) * L.H, vx: -rnd(0.3, 0.5) * L.W, vy: rnd(60, 120), t0: now, d: 800 }; }
    if (intro && !intro.end) drawIntro(ctx, L, now);
    else if (done) drawDone(ctx, L, now);
    else {
      drawFigure(ctx, L, now, R.fig, { used: R.stroke.used, fresh: drawn, a: appear ? ease((now - appear) / 380) : 1 });
      drawReach(ctx, L);
      const hint = playing() && !R.stroke.path.length && (now - idleAt > HINT_MS || (restarted && R.fig.odd.length === 2));
      drawStars(ctx, L, now, hint);
      drawName(ctx, L, now);
    }
    pawUp = Math.max(0, pawUp - dt * 3);
    drawSill(ctx, L, now);
    drawParts(ctx, dt);
    floaters = g.kit.drawFloaters(ctx, floaters, dt);
    drawNotes(ctx, L, now);
    if (intro?.end) drawIntro(ctx, L, now); // fades out over the first figure
  }

  // ---- the intro: the title over the rules card; under the card a small paw picture draws itself with the thread, again and again
  function introStart() {
    const L = layout(), now = performance.now(), wrap = g.canvas.parentElement;
    const cd = wrap?.querySelector('.game-center .countdown'), card = wrap?.querySelector('.game-center .game-rules');
    const bottom = cd ? cd.offsetTop + 10 : L.H * 0.44 - 150;
    const top = 46, h = clamp(bottom - top, 40, 220);
    const cb = card ? card.getBoundingClientRect().bottom - (wrap.getBoundingClientRect().top || 0) : L.H * 0.62;
    const room = L.sillY - 14 - (cb + 14), ds = clamp(Math.min(room, L.W * 0.5), 0, 170);
    const fig = makeFigure(seed ^ 0x5bd1, 3);
    intro = { t0: now, end: 0, logo: bakeLogo(L.W - 12, h, dpr), ly: top + h / 2, fig, ds, dx: (L.W - ds) / 2, dy: cb + 14 + (room - ds) / 2, n: -1 };
    paintHud();
  }
  function drawIntro(ctx, L, now) {
    const I = intro, out = I.end ? clamp((now - I.end) / 350, 0, 1) : 0;
    if (out >= 1) { intro = null; return; }
    ctx.save(); ctx.globalAlpha = 1 - out;
    if (I.ds >= 70) { // the little figure drawing itself: a line every 260 ms, a pause, again
      const off = (i) => ({ x: I.dx + I.fig.pts[i][0] * I.ds, y: I.dy + I.fig.pts[i][1] * I.ds });
      const per = 260, cyc = I.fig.lines * per + 1400, t = (now - I.t0 - 500) % cyc, n = clamp(Math.floor(t / per), 0, I.fig.lines);
      const used = I.fig.edges.map(() => false), w = I.fig.walk;
      const fresh = [];
      for (let k = 0; k < n; k++) { const e = I.fig.edges.findIndex(([a, b], j) => !used[j] && ((a === w[k] && b === w[k + 1]) || (b === w[k] && a === w[k + 1]))); if (e >= 0) { used[e] = true; if (k === n - 1) fresh.push({ e, from: w[k], t0: now - (t - k * per) }); } }
      if (now - I.t0 > 500 && n !== I.n) { I.n = n; if (n > 0 && n <= I.fig.lines) sound('line-star', { rate: BASE_RATE * 2 ** (SCALE[Math.round(((n - 1) / (I.fig.lines - 1)) * (SCALE.length - 1))] / 12), vol: 0.25 }); }
      const mini = { ...L, R0: L.R0 * 0.7 };
      drawFigure(ctx, mini, now, I.fig, { used, fresh, off, glow: n >= I.fig.lines ? 0.6 : 0 });
      const S = stars.idle.S * 0.6;
      I.fig.pts.forEach((_, i) => { const p = off(i), lit = w.slice(0, n + 1).includes(i) && n > 0; ctx.drawImage(lit ? stars.lit : stars.idle, p.x - S / 2, p.y - S / 2, S, S); });
      const e = off(w[Math.min(n, w.length - 1)]); // the paw at the thread's end
      g.kit.pawPrint(ctx, e.x + 11, e.y + 13, 12, 'rgba(255,240,220,.9)', 0.3);
    }
    const p = clamp((now - I.t0 - 120) / 480, 0, 1);
    if (p > 0) {
      const q = p - 1, s = (0.55 + 0.45 * (1 + 2.4 * q ** 3 + 1.4 * q ** 2)) * (1 + out * 0.15);
      ctx.globalAlpha = Math.min(1, p * 2.5) * (1 - out);
      ctx.translate(L.W / 2, I.ly + Math.sin(now / 650) * 2.5 - out * 20); ctx.scale(s, s);
      ctx.drawImage(I.logo, -I.logo.w / 2, -I.logo.h / 2, I.logo.w, I.logo.h);
    }
    ctx.restore();
  }
  function introFrame(ts) {
    if (phase !== 'wait' || g.isStopped()) return;
    const dt = Math.min(0.05, (ts - ilast) / 1000 || 0);
    ilast = ts;
    draw(dt, performance.now());
    requestAnimationFrame(introFrame);
  }

  const left = () => timeLeft(R, el);
  function frame(ts) {
    if (g.isStopped()) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    const now = performance.now();
    if (!done) el = (now - t0 - paused) / 1000; // the clock waits while a figure is celebrated
    const due = steps.filter((s) => s.at <= now);
    if (due.length) { steps = steps.filter((s) => s.at > now); due.sort((p, q) => p.at - q.at).forEach((s) => s.fn()); }
    if (g.isStopped()) return;
    if (!ended && !done && left() <= 0) { // the time is up: the stroke in hand counts, then «Готово!»
      ended = true; phase = 'end'; finger = null; happyUntil = now + 2000;
      later(650, () => g.finish(roundScore(R)));
    }
    const score = roundScore(R);
    if (shown < score) shown = Math.min(score, shown + Math.max(1, Math.ceil((score - shown) * dt * 8)));
    if (shown > score) shown = score;
    draw(dt, now);
    const sec = Math.max(0, Math.ceil(left()));
    if (!ended) g.clock(left());
    g.hudL.textContent = `⭐ ${shown}`;
    g.hudR.textContent = `⏱ ${sec}`;
    g.hudR.classList.toggle('hurry', sec <= 10 && sec > 0 && !ended);
    requestAnimationFrame(frame);
  }

  if (dev) { // DEV: a test reads the figure, knows where its stars are on the screen and how to draw it
    window.__line = {
      state: () => ({ k: R.k, solved: R.solved, score: roundScore(R), lines: R.fig.lines, name: R.fig.name, path: [...R.stroke.path], passed: R.stroke.passed.length,
        mistakes: R.stroke.mistakes, odd: [...R.fig.odd], left: left(), phase, done: !!done, stage, stuck: isStuck(R.stroke) }),
      layout,
      star: (i) => starXY(layout(), i),
      walk: () => [...R.fig.walk],
      edges: () => R.fig.edges.map((e) => [...e]),
      buttons: () => { const L = layout(); return { undo: { x: L.undo.x, y: L.undo.y }, restart: { x: L.restart.x, y: L.restart.y } }; },
      sounds: log,
    };
  }

  return {
    preview() { // the title scene, on its own frames until start()
      g.hudL.textContent = '⭐ 0'; g.hudR.textContent = `⏱ ${START_SEC}`;
      introStart(); draw(0);
      requestAnimationFrame(introFrame);
    },
    start() {
      phase = 'play'; t0 = performance.now(); last = t0; idleAt = t0;
      if (intro) intro.end = t0;
      appear = t0;
      sound('swoosh', { vol: 0.4, rate: 1.05 });
      requestAnimationFrame(frame);
    },
  };
}
