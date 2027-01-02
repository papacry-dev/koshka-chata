// «Клубочки», a thread puzzle of «Игры» (GAMES.yarn; first in «🧪 Лаборатория», open to all since 2.01; the owner, 2.01: «нужно линии соединить между точками… тоже сделай всё в
// кошачьем виде, звуки, оформление»). The classic: pairs of balls of one colour on a grid, a thread from each ball to its
// twin, threads never cross, the board is done when every pair is joined and no cell is left empty. Ours: balls of yarn on a
// knitted plaid, a woollen thread pulled cell by cell; a joined pair lets out a kitten of that wool, the whole board knits into
// a pattern and the player's cat stretches over it. A round on the clock (75 s, every board solved adds seconds): as many
// boards as you can, bigger as you go, 5×5 up to 8×8, points for the size, for speed and for a board with no thread broken.
// The board and its rules: ./yarn-board.js (test/yarn.test.js plays it in node, with bots at a human pace). The room, the
// plaid, the balls, the knit, the title: ./yarn-art.js (another time of day and plaid for every board size, sceneFor).
import { catHeadSVG } from '../pet.js';
import {
  START_SEC, SEC_FOR, PTS_FOR, newRound, finishBoard, boardFrom, grab, pull, release, joined, filled,
} from './yarn-board.js';
import { YARNS, sceneFor, bakeRoom, bakePlaid, bakeBall, bakeKnit, bakeLogo, drawThread, drawRibbon, offscreen, rr, tint } from './yarn-art.js';

export const def = {
  name: 'Клубочки', emoji: '🧶',
  desc: `Протяни нитку от клубка к клубку того же цвета. Нитки не пересекаются, плед заполнен целиком. На часах ${START_SEC} с, каждый плед ещё секунды.`,
  rules: [['плед', `+${PTS_FOR[5]}…${PTS_FOR[8]}`], ['быстро', 'до +50%'], ['связал плед', `+${SEC_FOR[5]}…${SEC_FOR[6]} с`]],
  how: 'Веди пальцем от клубка по клеткам',
  par: 1000,
};
/** Its own sounds (public/sfx/), loaded as it opens; the shell's (count, tick, sparkle, chord, wow, fanfare…) come anyway. */
export const sfx = ['yarn-pull', 'yarn-join', 'yarn-cut', 'yarn-done', 'yarn-pop', 'mew', 'harp', 'swoosh', 'whoosh', 'rustle', 'bom'];

const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (p) => 1 - (1 - p) ** 3;
const back = (p) => { const q = p - 1; return 1 + 2.4 * q ** 3 + 1.4 * q ** 2; };
const PARTS = 60; // sparkles and fluff on the screen at most
const haptic = (t = 'light') => { try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t); } catch {} };
const hapticN = (t) => { try { window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(t); } catch {} };
/** Praise on the ribbon of a solved board, by how fast. */
const PRAISE = ['Связано!', 'Мурр, готово!', 'Ловкие лапки!', 'Мурчательно!'];
const sparkleColors = ['#ffd166', '#fff', '#ff9ec4'];

export function play(g) {
  const { peekCat, drawFloaters, sparkle } = g.kit;
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const dev = typeof location !== 'undefined' && /[?&]dev\b/.test(location.search);
  let R = newRound(), b = R.board;
  let phase = 'wait', el = 0, last = 0, boardT0 = 0, ended = false, shown = 0;
  let drag = null, parts = [], floaters = [], flights = [], kittens = [], steps = [], pulses = new Map(), notes = [];
  let celebrate = null, arrive = null, ribbon = null, intro = null, pawUp = 0, happyUntil = 0, look = null, pullAt = 0, said = new Set();
  const log = dev ? [] : null; // DEV: what it played, for a test

  const sound = (id, o) => { log?.push({ t: Math.round(performance.now()), id, rate: o?.rate }); g.sound(id, o); };
  const later = (ms, fn) => steps.push({ at: performance.now() + ms, fn });

  // ---- the kittens: a head of every wool's fur (pet.js catHeadSVG), normal and happy, baked for one size
  const heads = YARNS.map((y) => [false, true].map((happy) => {
    const im = new Image();
    im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(catHeadSVG({ look: y.fur }, { size: 200, happy }))}`;
    return im;
  }));
  let faces = null, facesS = 0;
  Promise.all(heads.flat().map((im) => (im.decode ? im.decode() : Promise.resolve()).catch(() => {}))).then(() => { faces = null; });
  function faceOf(c, happy, s) {
    if (!faces || facesS !== s) {
      facesS = s;
      faces = heads.map((pair) => pair.map((im) => {
        const cv = document.createElement('canvas');
        cv.width = cv.height = Math.round(s * dpr);
        const x = cv.getContext('2d');
        x.scale(dpr, dpr);
        const k = s / 160;
        if (im.complete && im.naturalWidth) x.drawImage(im, 0, s * 0.02, 160 * k, 168 * k); else return null;
        return cv;
      }));
    }
    return faces[c % faces.length]?.[happy ? 1 : 0];
  }

  // ---- the layout: the HUD on the wall, a line over the plaid, the plaid as wide as fits (the same width every size), the floor
  function layout() {
    const { W, H } = g, n = b.n, top = 50, bar = 30, hem = 10, floorMin = 96;
    const bwMax = Math.min(W - 2 * hem - 12, 440, H - top - bar - 2 * hem - floorMin - 16);
    const S = Math.floor(bwMax / n), bw = S * n;
    const extra = Math.max(0, H - top - bar - 2 * hem - bw - floorMin - 16);
    const y0 = Math.round(top + bar + hem + extra * 0.7), x0 = Math.round((W - bw) / 2);
    const floorY = Math.round(y0 - hem - bar - 6);
    const floor = H - (y0 + bw + hem);
    const cat = clamp(floor * 0.3, 28, 50), side = W / 2 - cat * 1.35 - 6;
    return { W, H, n, S, bw, x0, y0, hem, bar, floorY, floor, cat, catX: W / 2, catY: H - cat * 0.78, key: `${W}x${H}:${n}`,
      kit: clamp(Math.min(floor * 0.34, side / 3.4), 20, 44), side, barY: y0 - hem - bar / 2 - 2 };
  }
  const cellXY = (L, i) => ({ x: L.x0 + ((i % L.n) + 0.5) * L.S, y: L.y0 + (Math.floor(i / L.n) + 0.5) * L.S });
  /** The cell under a point; off the plaid: the nearest edge cell (`strict`: null). */
  function cellAt(L, p, strict) {
    const c = Math.floor((p.x - L.x0) / L.S), r = Math.floor((p.y - L.y0) / L.S);
    const inside = c >= 0 && c < L.n && r >= 0 && r < L.n;
    if (strict && !inside) return null;
    return clamp(r, 0, L.n - 1) * L.n + clamp(c, 0, L.n - 1);
  }

  // ---- the look (./yarn-art.js): the room and the plaid baked once per size and scene; a new size fades the old picture
  let scene = sceneFor(5), bake = null, oldBake = null, fadeT0 = 0, balls = null, knits = null, artS = 0;
  function bakeFor(L) {
    const key = `${L.key}:${scene.key}`;
    if (!bake || bake.key !== key) {
      if (oldBake && oldBake.size !== `${L.W}x${L.H}`) oldBake = null;
      const room = bakeRoom(L, scene, dpr), plaid = bakePlaid(L, scene, dpr);
      const both = document.createElement('canvas'); // the room with the plaid on it: one picture a frame
      both.width = room.width; both.height = room.height;
      const bx = both.getContext('2d');
      bx.drawImage(room, 0, 0); bx.scale(dpr, dpr); bx.drawImage(plaid, plaid.ox, plaid.oy, plaid.w, plaid.h);
      bake = { key, size: `${L.W}x${L.H}`, room, plaid, both };
    }
    if (artS !== L.S) { artS = L.S; balls = YARNS.map((y) => bakeBall(L.S * 0.36, y, dpr)); knits = YARNS.map((y) => bakeKnit(L.S, y, dpr)); }
    return bake;
  }
  function setScene(n, k) {
    const s = sceneFor(n, k);
    if (s.key !== scene.key) { oldBake = bake; fadeT0 = performance.now(); scene = s; }
  }
  function drawRoom(ctx, L, now) {
    const bk = bakeFor(L), fade = oldBake ? clamp((now - fadeT0) / 800, 0, 1) : 1;
    if (oldBake && fade < 1) { ctx.drawImage(oldBake.both, 0, 0, L.W, L.H); ctx.globalAlpha = fade; }
    if (!intro || intro.end) ctx.drawImage(bk.both, 0, 0, L.W, L.H);
    else { // the intro: the plaid unrolls from the top
      ctx.drawImage(bk.room, 0, 0, L.W, L.H);
      const p = bk.plaid, rev = ease(clamp((now - intro.t0 - 80) / 900, 0, 1)), h = p.h * rev;
      if (h > 1) ctx.drawImage(p, 0, 0, p.width, p.height * rev, p.ox, p.oy, p.w, h);
      if (rev < 1) { // the roll
        const rh = L.S * 0.45 * (1 - rev * 0.4) + 6, ey = p.oy + h, gr = ctx.createLinearGradient(0, ey - rh / 2, 0, ey + rh / 2);
        gr.addColorStop(0, scene.plaid.dark); gr.addColorStop(0.5, tint(scene.plaid.hem, 0.3)); gr.addColorStop(1, scene.plaid.dark);
        ctx.fillStyle = gr; rr(ctx, p.ox - 3, ey - rh / 2, p.w + 6, rh, rh / 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    if (fade >= 1) oldBake = null;
  }

  // ---- the finger
  const canvasXY = (e) => { const r = g.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  g.canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (phase !== 'play' || drag || g.isStopped()) return;
    const L = layout(), p = canvasXY(e), i = cellAt(L, p, true);
    if (i === null) return;
    const d = grab(b, i);
    if (!d) return;
    try { g.canvas.setPointerCapture(e.pointerId); } catch {}
    drag = { d, id: e.pointerId, x: p.x, y: p.y, cell: i, had: d.base[d.c].length };
    look = p;
    haptic('light');
    sound('yarn-pull', { vol: 0.35, rate: 1.25 });
  });
  g.canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const L = layout(), p = canvasXY(e);
    drag.x = p.x; drag.y = p.y; look = p;
    const i = cellAt(L, p, false);
    if (i === drag.cell) return;
    drag.cell = i;
    pull(b, drag.d, i).forEach((ev) => pulled(L, ev));
  });
  const up = (e) => { if (!drag || e.pointerId !== drag.id) return; const dr = drag; drag = null; lifted(dr); };
  g.canvas.addEventListener('pointerup', up);
  g.canvas.addEventListener('pointercancel', up);
  g.canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  /** A step of the pull: a rustle rising with the thread's length, a snip over another thread, a pluck at the twin. */
  function pulled(L, ev) {
    const now = performance.now();
    if (ev.type === 'step' || ev.type === 'back') {
      if (now - pullAt > 55) { pullAt = now; sound('yarn-pull', { vol: ev.type === 'back' ? 0.4 : 0.6, rate: clamp(0.85 + ev.len * 0.035, 0.85, 1.6) * (ev.type === 'back' ? 0.85 : 1) }); }
    } else if (ev.type === 'cut') {
      sound('yarn-cut', { vol: 0.8, rate: rnd(0.95, 1.1) }); haptic('medium');
      const head = drag?.d.path.at(-1);
      if (head !== undefined) puff(cellXY(L, head), ev.of, 4);
    } else if (ev.type === 'join') {
      sound('yarn-join', { vol: 0.85, rate: clamp(0.95 + ev.len * 0.01, 0.95, 1.2) }); haptic('medium');
      pulses.set(ev.c, now);
    }
  }
  /** The finger lifts: a tap lets a thread go, a joined pair lets its kitten out, a whole board is knitted. */
  function lifted(dr) {
    const L = layout(), d = dr.d, was = d.base[d.c].length;
    const res = release(b, d);
    if (!d.moved && was > 1) { sound('swoosh', { vol: 0.5, rate: 1.2 }); puff(cellXY(L, d.at), d.c, 3); }
    if (res.broken && !said.has('clean')) { said.add('clean'); note('Порвал нитку: без «чистого» бонуса'); }
    res.joined.forEach((c, k) => later(k * 90, () => kittenOut(c)));
    if (res.solved) later(res.joined.length ? 160 : 0, solvedBoard);
  }
  function note(t) { notes.push({ t, t0: performance.now(), d: 2200 }); }

  // ---- kittens: out of a joined ball, onto the floor, playing there until the board is done
  function floorSpot(L, k) {
    // by turns left and right of the cat, three a row from the cat outwards, the next row behind (a little higher)
    const s = k % 2 ? 1 : -1, j = Math.floor(k / 2), col = j % 3, row = Math.floor(j / 3), gap = L.side / 3;
    return { x: clamp(L.W / 2 + s * (L.cat * 1.35 + 6 + gap * (col + 0.5) + row * gap * 0.35), L.kit * 0.6, L.W - L.kit * 0.6), y: L.H - L.kit * 0.62 - row * L.kit * 0.75 - (col % 2) * L.kit * 0.12 };
  }
  function kittenOut(c) {
    if (kittens.some((k) => k.c === c && !k.gone)) return;
    const L = layout(), ends = b.ends[c], from = cellXY(L, ends[1]);
    const slot = kittens.filter((k) => !k.gone).length, to = floorSpot(L, slot);
    kittens.push({ c, from, to, t0: performance.now(), d: 620, ph: Math.random() * 6 });
    sound('yarn-pop', { vol: 0.75, rate: rnd(0.95, 1.15) });
    sound('mew', { vol: 0.45, rate: rnd(1.25, 1.55), delay: 0.12, max: 2 });
    puff(from, c, 6);
    pawUp = Math.max(pawUp, 0.6); happyUntil = performance.now() + 700;
  }
  function drawKittens(ctx, L, now) {
    for (const k of kittens) {
      const s = L.kit, p = (now - k.t0) / k.d;
      if (p < 0) continue;
      let x, y, rot = 0, happy = !!celebrate;
      if (k.gone) { // the board is done: they run off to the sides
        const q = (now - k.gone) / 700;
        if (q >= 1) continue;
        x = k.to.x + (k.to.x < L.W / 2 ? -1 : 1) * ease(q) * L.W * 0.6; y = k.to.y - Math.abs(Math.sin(q * 9)) * s * 0.35; happy = true;
      } else if (p < 1) { // the jump out of the ball
        x = k.from.x + (k.to.x - k.from.x) * p; y = k.from.y + (k.to.y - k.from.y) * p - Math.sin(p * Math.PI) * L.S * 1.6;
        rot = (1 - p) * (k.to.x < k.from.x ? -1 : 1) * 1.2;
      } else {
        if (!k.landed) { k.landed = true; puff({ x: k.to.x, y: k.to.y + s * 0.3 }, k.c, 2); }
        const t = (now - k.t0 - k.d) / 1000 + k.ph;
        x = k.to.x + Math.sin(t * 1.3) * s * 0.08;
        y = k.to.y - (celebrate ? Math.abs(Math.sin(t * 7)) * s * 0.45 : Math.max(0, Math.sin(t * 2.2)) ** 6 * s * 0.3);
        rot = Math.sin(t * 1.7) * 0.12;
      }
      const f = faceOf(k.c, happy, s);
      // a tiny ball of its wool beside it
      const bl = balls?.[k.c];
      if (bl && !k.gone && p >= 1) { const bs = s * 0.5; ctx.drawImage(bl, k.to.x + (k.to.x < L.W / 2 ? 1 : -1) * s * 0.32 - bs / 2, k.to.y + s * 0.3 - bs / 2, bs, bs); }
      if (!f) continue;
      ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.drawImage(f, -s / 2, -s / 2, s, s); ctx.restore();
    }
  }

  // ---- a whole board: the threads knit into a pattern, the cat stretches over it, the ribbon, the seconds fly to the clock
  function solvedBoard() {
    if (celebrate || ended) return;
    const L = layout(), now = performance.now(), old = b, s = finishBoardNow(el - boardT0);
    if (!s) return;
    phase = 'celebrate';
    const order = new Map(); // every cell knits in its turn along its thread
    old.paths.forEach((p, c) => p.forEach((i, k) => order.set(i, { c, k })));
    celebrate = { t0: now, order, s, board: old };
    sound('yarn-done', { vol: 0.9 });
    sound('harp', { vol: 0.6, rate: 1.12, delay: 0.55 });
    if (s.speed >= s.base * 0.4) sound('wow', { vol: 0.6, delay: 0.75, max: 1 });
    sound('sparkle', { vol: 0.6, delay: 0.5 });
    hapticN('success');
    const tier = s.speed >= s.base * 0.45 ? 3 : s.speed >= s.base * 0.25 ? 2 : s.tidy ? 1 : 0;
    ribbon = { t: PRAISE[tier], sub: `+${s.total}`, t0: now + 450, d: 1500 };
    const mid = { x: L.W / 2, y: L.y0 + L.bw * 0.5 };
    if (s.speed) later(700, () => floaters.push({ x: mid.x - L.bw * 0.2, y: mid.y + L.S * 1.2, t: `⚡ +${s.speed}`, c: '#f08427', a: 1.5 }));
    if (s.tidy) later(850, () => floaters.push({ x: mid.x + L.bw * 0.2, y: mid.y + L.S * 1.2, t: `✨ +${s.tidy}`, c: '#8456d8', a: 1.5 }));
    flights.push({ from: { x: mid.x, y: mid.y + L.S * 0.2 }, t0: now + 1100, d: 600, sec: s.sec });
    later(1100, () => sound('whoosh', { vol: 0.5, rate: 1.25 }));
    for (let k = 0; k < 14 && parts.length < PARTS; k++) { const a = rnd(0, 6.3), v = rnd(90, 240); parts.push({ x: mid.x, y: mid.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, g: 160, life: -0.45, max: rnd(0.6, 0.9), c: sparkleColors[k % 3], s: rnd(3, 6), rot: a }); }
    later(1950, nextBoard);
  }
  let pending = null; // the next board, from finishBoard, shown after the celebration
  function finishBoardNow(took) {
    const s = finishBoard(R, took);
    if (s) pending = R.board;
    return s;
  }
  function nextBoard() {
    if (g.isStopped()) return;
    const grow = pending.n !== b.n;
    kittens.forEach((k) => { if (!k.gone) k.gone = performance.now(); });
    b = pending; pending = null; celebrate = null;
    setScene(b.n, R.k);
    const L = layout(), now = performance.now();
    arrive = { t0: now, d: 520 };
    sound(grow ? 'bom' : 'rustle', { vol: grow ? 0.55 : 0.6, rate: grow ? 0.9 : 1.1 });
    later(120, () => sound('whoosh', { vol: 0.4, rate: 1.4 }));
    if (grow) { notes.push({ t: `Плед больше: ${L.n}×${L.n}`, t0: now + 200, d: 1800, big: true }); }
    look = null;
    later(380, () => { if (ended) return; phase = 'play'; boardT0 = el; });
  }

  // ---- drawing
  /** The balls of a pair, the cells under its thread lightly tinted, the thread. */
  function drawBoard(ctx, L, now) {
    const bb = celebrate ? celebrate.board : b, S = L.S;
    const kp = celebrate ? (now - celebrate.t0) : -1;
    // the cells under a thread, in its light colour
    for (let c = 0; c < bb.paths.length; c++) {
      const p = bb.paths[c], y = YARNS[c];
      if (p.length < 2) continue;
      ctx.fillStyle = tint(y.l, 0.2, joined(bb, c) ? 0.75 : 0.5);
      for (const i of p) { const x = L.x0 + (i % L.n) * S, yy = L.y0 + Math.floor(i / L.n) * S; ctx.fillRect(x + 1, yy + 1, S - 2, S - 2); }
    }
    // the knitted pattern of a solved board, cell by cell along the threads
    if (celebrate && knits) {
      for (const [i, o] of celebrate.order) {
        const q = clamp((kp - 80 - o.k * 45) / 260, 0, 1);
        if (q <= 0) continue;
        const sc = back(q), x = L.x0 + ((i % L.n) + 0.5) * S, y = L.y0 + (Math.floor(i / L.n) + 0.5) * S;
        ctx.globalAlpha = Math.min(1, q * 2);
        ctx.drawImage(knits[o.c], x - (S * sc) / 2, y - (S * sc) / 2, S * sc, S * sc);
      }
      ctx.globalAlpha = 1;
    }
    const thA = celebrate ? 1 - clamp((kp - 250) / 450, 0, 1) : 1;
    ctx.globalAlpha = thA;
    const w = Math.max(5, S * 0.3);
    for (let c = 0; c < bb.paths.length; c++) {
      const p = bb.paths[c];
      if (p.length < 2 && !(drag && drag.d.c === c)) continue;
      const pts = p.map((i) => cellXY(L, i));
      if (drag && drag.d.c === c && bb === b && !joined(b, c) && pts.length) { // the thread follows the finger a little past its head
        const h = pts[pts.length - 1], dx = drag.x - h.x, dy = drag.y - h.y, dl = Math.hypot(dx, dy), m = Math.min(dl, S * 0.42);
        if (dl > 2) pts.push({ x: h.x + (dx / dl) * m, y: h.y + (dy / dl) * m });
      }
      const pt = pulses.get(c), tight = pt ? clamp(1 - (now - pt) / 380, 0, 1) : 0;
      if (pt && !tight) pulses.delete(c);
      drawThread(ctx, pts, YARNS[c], w, drag && drag.d.c === c ? now / 40 : 0, Math.sin(tight * Math.PI));
    }
    ctx.globalAlpha = 1;
    // the balls
    const ar = arrive ? clamp((now - arrive.t0) / arrive.d, 0, 1) : 1;
    if (ar >= 1) arrive = null;
    bb.ends.forEach(([a, z], c) => {
      const bl = balls?.[c];
      if (!bl) return;
      const pt = pulses.get(c), tight = pt ? clamp(1 - (now - pt) / 380, 0, 1) : 0, j = joined(bb, c);
      [a, z].forEach((i, e) => {
        const q = clamp(ar * 1.6 - (c * 2 + e) * 0.06, 0, 1);
        if (q <= 0) return;
        const { x, y } = cellXY(L, i), held = drag && drag.d.c === c && drag.d.path[0] === i;
        let s = back(q) * (1 + Math.sin(tight * Math.PI) * 0.18) * (held ? 1.08 : 1);
        if (celebrate) s *= 1 + Math.max(0, Math.sin((kp - 200 - c * 70) / 120)) * 0.12 * (kp < 1400 ? 1 : 0);
        const sz = bl.s * s, wob = j && !celebrate ? 0 : Math.sin(now / 500 + c) * 0.04;
        ctx.save(); ctx.translate(x, y); ctx.rotate(wob);
        ctx.drawImage(bl, -sz / 2, -sz / 2, sz, sz);
        ctx.restore();
      });
    });
  }
  /** The line over the plaid: the board's number and size, a little ball for every pair (full when joined). */
  function drawBar(ctx, L, now) {
    const bb = celebrate ? celebrate.board : b, y = L.barY, px = 15;
    ctx.save();
    ctx.font = `900 ${px}px system-ui, sans-serif`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const label = `Плед ${R.k + (celebrate ? 0 : 1)} · ${bb.n}×${bb.n}`, tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(255,250,242,.88)'; rr(ctx, L.x0 - 2, y - 13, tw + 20, 26, 13); ctx.fill();
    ctx.fillStyle = '#6b3a2a'; ctx.fillText(label, L.x0 + 8, y + 1);
    const r = Math.min(9, (L.bw - tw - 40) / (bb.ends.length * 2.5)), gap = r * 2.5;
    let x = L.x0 + L.bw - r - 2;
    for (let c = bb.ends.length - 1; c >= 0; c--) {
      const j = joined(bb, c), yy = YARNS[c];
      ctx.globalAlpha = j ? 1 : 0.9;
      ctx.fillStyle = j ? yy.c : 'rgba(255,250,242,.85)'; ctx.strokeStyle = yy.d; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
      if (j) { ctx.strokeStyle = tint(yy.c, 0.5, 0.8); ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, r * 0.55, 0.4, 2.6); ctx.stroke(); }
      x -= gap;
    }
    ctx.restore();
    // how full the plaid is, a thin line under the label
    const f = filled(bb) / (bb.n * bb.n);
    ctx.fillStyle = 'rgba(107,58,42,.18)'; rr(ctx, L.x0 + 8, y + 9, tw, 3, 1.5); ctx.fill();
    ctx.fillStyle = '#f08427'; rr(ctx, L.x0 + 8, y + 9, tw * f, 3, 1.5); ctx.fill();
  }
  /** The bubble over the finger: what is under it, larger, so the finger never hides the thread's head. */
  function drawLens(ctx, L, now) {
    if (!drag) return;
    const r = clamp(L.S * 0.95, 34, 52), zoom = 1.5;
    let cx = drag.x, cy = drag.y - r - L.S * 0.9 - 12;
    if (cy - r < 4) { cy = drag.y; cx = drag.x + (drag.x < L.W / 2 ? 1 : -1) * (r + L.S * 0.9 + 12); }
    cx = clamp(cx, r + 4, L.W - r - 4); cy = clamp(cy, r + 4, L.H - r - 4);
    ctx.save();
    ctx.fillStyle = 'rgba(60,30,10,.22)'; ctx.beginPath(); ctx.arc(cx + 1, cy + 3, r + 3, 0, 7); ctx.fill();
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.clip();
    // the plaid and the threads drawn again, bigger: copying the canvas into itself stalls a phone's GPU
    ctx.translate(cx, cy); ctx.scale(zoom, zoom); ctx.translate(-drag.x, -drag.y);
    if (bake) ctx.drawImage(bake.both, 0, 0, L.W, L.H);
    drawBoard(ctx, L, now);
    ctx.restore();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
    ctx.strokeStyle = YARNS[drag.d.c].d; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(cx, cy, r + 1.8, 0, 7); ctx.stroke();
  }
  function puff(at, c, n) {
    const y = YARNS[c];
    for (let k = 0; k < n && parts.length < PARTS; k++) { const a = rnd(0, 6.3), v = rnd(50, 140); parts.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0, max: rnd(0.3, 0.5), c: k % 2 ? y.c : '#fff', s: rnd(2.5, 4.5), rot: a }); }
    if (parts.length < PARTS) parts.push({ x: at.x, y: at.y, vx: rnd(-25, 25), vy: rnd(-70, -30), g: 30, life: 0, max: rnd(0.45, 0.6), c: y.l, s: rnd(3, 5), fluff: true });
  }
  function drawParts(ctx, dt) {
    for (const p of parts) {
      p.life += dt;
      if (p.life < 0) continue;
      p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g ?? 300) * dt; p.vx *= 0.98;
      const a = 1 - p.life / p.max;
      if (a <= 0) continue;
      ctx.globalAlpha = p.fluff ? a * 0.85 : a;
      if (p.fluff) { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.s * (1 + p.life), 0, 7); ctx.fill(); } else sparkle(ctx, p.x, p.y, p.s, p.c, p.rot);
    }
    ctx.globalAlpha = 1;
    parts = parts.filter((p) => p.life < p.max);
  }
  function drawFlights(ctx, L, now) { // a solved board's seconds fly to the clock
    const to = { x: L.W - 60, y: 24 };
    flights = flights.filter((f) => {
      const p = (now - f.t0) / f.d;
      if (p >= 1) {
        sound('sparkle', { vol: 0.5, rate: 1.2 }); haptic('light');
        for (let k = 0; k < 5 && parts.length < PARTS; k++) parts.push({ x: to.x, y: to.y, vx: rnd(-90, 90), vy: rnd(-60, 40), g: 120, life: 0, max: 0.4, c: '#ffd166', s: rnd(2.5, 4), rot: rnd(0, 6) });
        return false;
      }
      if (p < 0) return true;
      const q = ease(p), x = f.from.x + (to.x - f.from.x) * q, y = f.from.y + (to.y - f.from.y) * q - Math.sin(p * Math.PI) * 50;
      ctx.save(); ctx.translate(x, y); ctx.scale(1 - p * 0.3, 1 - p * 0.3);
      ctx.font = '900 22px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = 5; ctx.strokeStyle = '#fff'; ctx.strokeText(`+${f.sec} с`, 0, 0); ctx.fillStyle = '#2a9d8f'; ctx.fillText(`+${f.sec} с`, 0, 0);
      ctx.restore();
      return true;
    });
  }
  function drawRibbonNow(ctx, L, now) {
    if (!ribbon) return;
    const p = (now - ribbon.t0) / ribbon.d;
    if (p >= 1) { ribbon = null; return; }
    if (p < 0) return;
    const inn = clamp(p / 0.18, 0, 1), out = clamp((p - 0.82) / 0.18, 0, 1), s = back(inn) * (1 - out * 0.2);
    const px = clamp(L.W / 14, 20, 30), w = L.W, h = px * 3.6;
    if (!ribbon.pic) { // baked once: the gradients, the stitches and the text are not drawn every frame
      const [c, x] = offscreen(w, h, dpr);
      drawRibbon(x, w / 2, px * 1.1, ribbon.t, ribbon.sub, scene.plaid.hem, px);
      ribbon.pic = c;
    }
    ctx.save(); ctx.globalAlpha = 1 - out; ctx.translate(L.W / 2, L.y0 + L.bw * 0.42); ctx.scale(s, s);
    ctx.drawImage(ribbon.pic, -w / 2, -px * 1.1, w, h);
    ctx.restore();
  }
  function drawNotes(ctx, L, now) {
    notes = notes.filter((n) => now - n.t0 < n.d);
    const n = notes[0];
    if (!n || now < n.t0) return;
    const p = (now - n.t0) / n.d, a = Math.min(1, p * 6, (1 - p) * 5);
    const px = n.big ? 17 : 14, y = n.big ? L.y0 + L.bw / 2 : L.y0 + L.bw + L.hem + 18;
    ctx.save(); ctx.globalAlpha = a; ctx.font = `800 ${px}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(n.t).width + 26;
    ctx.fillStyle = n.big ? 'rgba(107,58,42,.88)' : 'rgba(255,250,242,.94)'; rr(ctx, L.W / 2 - w / 2, y - px, w, px * 2, px); ctx.fill();
    ctx.fillStyle = n.big ? '#fff' : '#6b3a2a'; ctx.fillText(n.t, L.W / 2, y + 1);
    ctx.restore();
  }
  /** The player's cat: on the floor, watching the finger; over a solved board it rises and stretches its paw over the knit. */
  function drawCat(ctx, L, now, dt) {
    pawUp = Math.max(0, pawUp - dt * 2.2);
    let x = L.catX, y = L.catY, r = L.cat, paw = pawUp;
    if (celebrate) {
      const p = (now - celebrate.t0) / 1950, rise = Math.sin(clamp(p * 1.25, 0, 1) * Math.PI);
      const top = Math.max(L.y0 + L.bw + L.hem + L.cat * 0.95, L.catY - L.cat * 2.4); // its paws over the plaid's edge
      y = L.catY + (top - L.catY) * ease(rise); paw = Math.max(paw, rise); // the same size: her picture is baked for one
    }
    const lk = drag ? { x: drag.x, y: drag.y } : look || { x: L.W / 2, y: L.y0 + L.bw / 2 };
    peekCat(ctx, x, y, r, g.color, lk.x, lk.y, { paw, happy: now < happyUntil || !!celebrate || ended, face: g.face });
  }

  // ---- the intro: the title over the rules card, the plaid unrolls, balls roll over the floor with kittens after them
  function introStart() {
    const L = layout(), now = performance.now();
    const cd = g.canvas.parentElement?.querySelector('.game-center .countdown');
    const bottom = cd ? cd.offsetTop + 10 : L.H * 0.44 - 150;
    const top = 46, h = clamp(bottom - top, 40, 200);
    const logo = bakeLogo(L.W - 12, h, dpr);
    const rollers = [0, 3, 7].map((c, k) => ({ c, k, dir: k % 2 ? -1 : 1, y: L.H - L.floor * (0.22 + k * 0.2), t0: now + 300 + k * 420, v: rnd(80, 110) }));
    intro = { t0: now, end: 0, logo, ly: top + h / 2, rollers };
    sound('rustle', { vol: 0.5, rate: 0.9, delay: 0.08 });
  }
  function drawIntro(ctx, L, now) {
    bakeFor(L);
    const out = intro.end ? clamp((now - intro.end) / 350, 0, 1) : 0;
    if (out >= 1) return;
    ctx.save(); ctx.globalAlpha = 1 - out;
    for (const ro of intro.rollers) { // a ball rolls across the floor unwinding its thread, a kitten hops after it
      const t = (now - ro.t0) / 1000;
      if (t < 0) continue;
      const span = L.W + 160, d = (t * ro.v) % span, x = ro.dir > 0 ? -60 + d : L.W + 60 - d, y = ro.y;
      const y0 = YARNS[ro.c], R0 = clamp(L.kit * 0.42, 9, 15);
      const pts = [];
      for (let s = 0; s <= 10; s++) { const xx = x - ro.dir * s * 14; pts.push({ x: xx, y: y + R0 * 0.6 + Math.sin(xx / 22 + ro.k) * 4 }); }
      drawThread(ctx, pts, y0, 3.5, 0);
      const bl = ro.ball && ro.ball.R === R0 ? ro.ball : (ro.ball = Object.assign(bakeBall(R0, y0, dpr), { R: R0 }));
      ctx.save(); ctx.translate(x, y); ctx.rotate((ro.dir * d) / R0); ctx.drawImage(bl, -bl.s / 2, -bl.s / 2, bl.s, bl.s); ctx.restore();
      const f = faceOf(ro.c, true, L.kit), kx = x - ro.dir * (L.kit * 2.4), ky = y - Math.abs(Math.sin(t * 6)) * L.kit * 0.45;
      if (f) { ctx.save(); ctx.translate(kx, ky); ctx.rotate(ro.dir * Math.sin(t * 6) * 0.15); ctx.drawImage(f, -L.kit / 2, -L.kit / 2, L.kit, L.kit); ctx.restore(); }
    }
    const { logo } = intro, p = clamp((now - intro.t0 - 120) / 480, 0, 1);
    if (p > 0) {
      const s = (0.55 + 0.45 * back(p)) * (1 + out * 0.15);
      ctx.globalAlpha = Math.min(1, p * 2.5) * (1 - out);
      ctx.translate(L.W / 2, intro.ly + Math.sin(now / 650) * 2.5 - out * 20); ctx.scale(s, s); ctx.rotate(Math.sin(now / 1100) * 0.012);
      ctx.drawImage(logo, -logo.w / 2, -logo.h / 2, logo.w, logo.h);
    }
    ctx.restore();
  }
  function introFrame(ts) {
    if (phase !== 'wait' || g.isStopped()) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    draw(dt, performance.now());
    requestAnimationFrame(introFrame);
  }

  function draw(dt, now = performance.now()) {
    const { ctx } = g, L = layout();
    if (intro?.end && now - intro.end > 800) intro = null;
    drawRoom(ctx, L, now);
    const playing = !intro || intro.end;
    if (playing) drawBoard(ctx, L, now);
    const barA = !intro ? 1 : intro.end ? clamp((now - intro.end - 150) / 350, 0, 1) : 0;
    if (barA > 0) { ctx.globalAlpha = barA; drawBar(ctx, L, now); ctx.globalAlpha = 1; }
    drawKittens(ctx, L, now);
    drawCat(ctx, L, now, dt);
    drawParts(ctx, dt);
    drawRibbonNow(ctx, L, now);
    floaters = drawFloaters(ctx, floaters, dt);
    drawFlights(ctx, L, now);
    drawNotes(ctx, L, now);
    if (intro) drawIntro(ctx, L, now);
    drawLens(ctx, L, now);
  }

  const left = () => START_SEC + R.seconds - el;
  function frame(ts) {
    if (g.isStopped()) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    const now = performance.now();
    if (phase === 'play') el += dt; // the clock stands while a board is knitted and the next one comes
    const due = steps.filter((s) => s.at <= now);
    if (due.length) { steps = steps.filter((s) => s.at > now); due.sort((p, q) => p.at - q.at).forEach((s) => s.fn()); }
    if (g.isStopped()) return;
    if (!ended && phase === 'play' && left() <= 0) { // time: the thread in the hand stays as it is, then «Готово!»
      ended = true; phase = 'end';
      if (drag) { const dr = drag; drag = null; release(b, dr.d); }
      happyUntil = now + 2000;
      later(650, () => g.finish(R.score));
    }
    if (shown < R.score) shown = Math.min(R.score, shown + Math.max(1, Math.ceil((R.score - shown) * dt * 6)));
    draw(dt, now);
    const shownLeft = left() - flights.reduce((a, f) => a + f.sec, 0); // the seconds count as they reach the clock
    const sec = Math.max(0, Math.ceil(shownLeft));
    if (!ended) g.clock(shownLeft);
    g.hudL.textContent = `⭐ ${shown}`;
    g.hudR.textContent = `⏱ ${sec}`;
    g.hudR.classList.toggle('hurry', sec <= 10 && sec > 0 && !ended);
    requestAnimationFrame(frame);
  }

  if (dev) { // DEV: a test reads the board and its answer, lays its own, and knows where a cell is on the page
    window.__yarn = {
      state: () => ({ n: b.n, k: R.k, ends: b.ends, paths: b.paths, sol: b.sol, score: R.score, seconds: R.seconds, left: left(), phase, broke: b.broke, log: R.log }),
      layout,
      at(i) { const L = layout(), p = cellXY(L, i), r = g.canvas.getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y }; },
      sounds: log,
      load(n, ends) { b = R.board = boardFrom(n, ends, R.k); setScene(n, R.k); },
    };
  }

  return {
    preview() { // the title scene, on its own frames until start()
      g.hudL.textContent = '⭐ 0'; g.hudR.textContent = `⏱ ${START_SEC}`;
      introStart(); draw(0);
      requestAnimationFrame(introFrame);
    },
    start() {
      phase = 'play'; last = performance.now(); boardT0 = 0;
      if (intro) intro.end = last;
      arrive = { t0: last, d: 520 };
      sound('yarn-pop', { vol: 0.5, rate: 1.3, delay: 0.1 });
      requestAnimationFrame(frame);
    },
  };
}
