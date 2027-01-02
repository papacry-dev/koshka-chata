// «Котики на пледе», a block puzzle of «Игры» (GAMES.blocks; first in «🧪 Лаборатория», open to all since 2.01; the owner, 1.01: «Блокбласт… сделать что-то более-менее
// оригинальное, сохранить классику, в нашем стиле, со звуками интересными»). The classic: an 8×8 plaid, three figures in the
// tray, a figure dragged anywhere it fits (lifted over the finger), full rows and columns empty, a streak of clears multiplies.
// Ours: the kittens of an emptied line jump out, a meow a step higher for every clear of the streak; a fish on the plaid gives
// the clock seconds; every level drops boxes with a kitten inside; every 4th clear of a streak the player's cat gets a ball of
// yarn that empties a row and a column. Nothing fits: the cat shakes the tray out for a few seconds. The clock: 60 seconds,
// every new level +20 of them (the owner, 2.01: «старт 60 с, каждый новый уровень добавляет 20 с к часам»), the fish a few more.
// The board and its rules: ./blocks-board.js (test/blocks.test.js plays it in node). The room, the plaid, the title and
// the ribbon: ./blocks-art.js (a new time of day and plaid every level, sceneFor).
import { catHeadSVG } from '../pet.js';
import { comboVoice } from '../games.js';
import {
  SIZE, SHAPES, START_SEC, LEVEL_SEC, FISH_SEC, STUCK_SEC, PERFECT_SEC, PERFECT_PTS, GRACE, MULT_MAX, levelLines, newGame, boardFrom, boardRows, place, throwYarn,
  preview, usable, unstick, fits, spots,
} from './blocks-board.js';
import { sceneFor, bakeRoom, bakePlaid, bakeLogo, makeMotes, drawAmbient, drawRibbon, drawSleeper, ribbonX, tint } from './blocks-art.js';

export const def = {
  name: 'Котики на пледе', emoji: '🧩',
  desc: `Укладывай котиков на плед: полная строка или столбец — котики выпрыгивают. На часах ${START_SEC} с, новый уровень +${LEVEL_SEC} с, рыбка ещё секунды.`,
  rules: [['линия', '+10'], ['новый уровень', `+${LEVEL_SEC} с`], ['🐟', `+${FISH_SEC} с`]],
  how: 'Тащи фигуру из лотка на плед',
  par: 4500,
};
/** Its own sounds (public/sfx/), loaded as it opens; the shell's (count, tick, sparkle, chord, wow, fanfare…) come anyway. */
export const sfx = ['pled', 'mew', 'flip', 'swoosh', 'blub', 'ding', 'rustle', 'harp', 'powerup', 'whoosh', 'hiss', 'litter', 'bom', 'land'];

const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif';
const rnd = (a, b) => a + Math.random() * (b - a);
const PARTS = 70; // sparkles and fluff on the screen at most
const NAPPER = 1; // the fur of the kitten asleep on the floor
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const haptic = (t = 'light') => { try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t); } catch {} };
const hapticN = (t) => { try { window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(t); } catch {} };
/** Praise over the plaid for lines at once. */
const PRAISE = ['', '', 'Мурр!', 'Мурр-мурр!', 'Мурчательно!'];
/** Said once a game, when it first happens. */
const NOTES = {
  box: '📦 Котёнок в коробке: 2 линии через неё',
  yarn: '🧶 Клубок: брось на плед — строка и столбец',
  fish: `🐟 Линия через рыбку: +${FISH_SEC} с`,
};

export function play(g) {
  const { peekCat, roundRect, drawFloaters, sparkle, pawPrint, bakeM3, M3_FURS } = g.kit;
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const dev = typeof location !== 'undefined' && /[?&]dev\b/.test(location.search);
  let b = newGame();
  let phase = 'wait', t0 = 0, last = 0, el = 0, shown = 0, ended = false;
  let drag = null, back = [], jumpers = [], parts = [], beams = [], drops = [], flights = [], floaters = [], notes = [], banners = [], steps = [];
  let land = new Map(), pops = new Map(), boxFx = new Map(), born = [0, 0, 0], shakeTray = 0, happyUntil = 0, pawUp = 0, look = null;
  let yarnAt = 0, fishAt = 0, said = new Set();
  const log = dev ? [] : null; // DEV: what it played, for a test
  let shake = null, flash = null, intro = null, ilast = 0;

  const sound = (id, o) => { log?.push({ t: Math.round(performance.now()), id, rate: o?.rate }); g.sound(id, o); };
  const combo = (n, id, o) => { log?.push({ t: Math.round(performance.now()), id: `combo:${id}`, n }); g.combo(n, id, o); };
  const later = (ms, fn) => steps.push({ at: performance.now() + ms, fn });

  // ---- pictures: the five furs' heads (pet.js catHeadSVG), baked for a cell size once (kit.bakeM3: tiles like «Котики в ряд»)
  let decoded = false, tiles = null, small = null, faces = null;
  const heads = M3_FURS.map((f) => [false, true].map((happy) => {
    const im = new Image();
    im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(catHeadSVG({ look: f.look }, { size: 240, happy }))}`;
    return im;
  }));
  Promise.all(heads.flat().map((im) => (im.decode ? im.decode() : Promise.resolve()).catch(() => {}))).then(() => {
    decoded = true; tiles = small = faces = null;
    if (phase === 'wait' && !g.isStopped()) draw(0);
  });
  /** A kitten's head alone (a box's kitten, a kitten jumping out), normal and happy, baked for one size. */
  function bakeFaces(S) {
    const k = (S * 0.86) / 132;
    return heads.map((pair) => pair.map((im) => {
      const c = document.createElement('canvas');
      c.width = c.height = Math.round(S * dpr);
      const x = c.getContext('2d');
      x.scale(dpr, dpr);
      if (im.complete && im.naturalWidth) x.drawImage(im, S / 2 - 80 * k, S / 2 - 91 * k, 160 * k, 168 * k);
      return c;
    }));
  }
  // ---- the look (./blocks-art.js): the room and the plaid baked once per size and level; at a new level the old picture fades
  let scene = sceneFor(1), sceneWait = false, bake = null, oldBake = null, fadeT0 = 0, motes = null;
  function bakeFor(L) {
    const key = `${L.W}x${L.H}:${scene.level}`;
    if (!bake || bake.key !== key) {
      if (oldBake && oldBake.key.split(':')[0] !== key.split(':')[0]) oldBake = null; // resized while fading: no old picture
      const room = bakeRoom(L, scene, dpr), plaid = bakePlaid(L, scene, dpr);
      const both = document.createElement('canvas'); // the room with the plaid on it: one picture a frame while nothing shakes
      both.width = room.width; both.height = room.height;
      const bx = both.getContext('2d');
      bx.drawImage(room, 0, 0); bx.scale(dpr, dpr); bx.drawImage(plaid, plaid.ox, plaid.oy, plaid.w, plaid.h);
      bake = { key, room, plaid, both };
      motes = makeMotes(L);
    }
    return bake;
  }
  function setScene(level) { sceneWait = false; if (scene.level !== level) { oldBake = bake; fadeT0 = performance.now(); scene = sceneFor(level); } }
  /** The old level's picture under the new one, fading. */
  function layered(ctx, L, now, pick, draw1) {
    const bk = bakeFor(L), fade = oldBake ? clamp((now - fadeT0) / 900, 0, 1) : 1;
    if (oldBake && fade < 1) { draw1(pick(oldBake)); ctx.globalAlpha = fade; }
    draw1(pick(bk));
    ctx.globalAlpha = 1;
    if (fade >= 1) oldBake = null;
  }
  /** The room (opaque, so no clearing); with the plaid too when `still`: then drawPlaid is not needed. */
  function drawRoom(ctx, L, now, still) {
    if (!sceneWait && scene.level !== b.level) setScene(b.level); // a DEV board of another level
    layered(ctx, L, now, (k) => (still ? k.both : k.room), (c) => ctx.drawImage(c, 0, 0, L.W, L.H));
    drawAmbient(ctx, L, scene, now, motes);
  }
  /** The plaid; reveal < 1 in the intro: it unrolls from the top, the roll going down. */
  function drawPlaid(ctx, L, now, reveal = 1) {
    const p = bakeFor(L).plaid;
    if (reveal >= 1) return layered(ctx, L, now, (k) => k.plaid, (c) => ctx.drawImage(c, c.ox, c.oy, c.w, c.h));
    const h = p.h * reveal, edge = p.oy + h, rh = L.S * 0.5 * (1 - reveal * 0.5) + 6;
    if (h > 1) ctx.drawImage(p, 0, 0, p.width, p.height * reveal, p.ox, p.oy, p.w, h);
    const gr = ctx.createLinearGradient(0, edge - rh / 2, 0, edge + rh / 2), pl = scene.plaid;
    gr.addColorStop(0, tint(pl.hem, 0.3)); gr.addColorStop(0.5, pl.hem); gr.addColorStop(1, pl.dark);
    ctx.fillStyle = gr; roundRect(ctx, L.x0 - L.hem - 2, edge - rh / 2, L.bw + 2 * L.hem + 4, rh, rh / 2); ctx.fill();
    ctx.strokeStyle = tint(pl.hem, 0.5, 0.7); ctx.lineWidth = 1.2; ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(L.x0, edge - rh * 0.12); ctx.lineTo(L.x0 + L.bw, edge - rh * 0.12); ctx.stroke(); ctx.setLineDash([]);
  }
  function art(L) {
    if (!tiles || tiles.S !== L.S || tiles.decoded !== decoded) { tiles = bakeM3(L.S, dpr, decoded ? heads : null); tiles.decoded = decoded; faces = bakeFaces(L.S); }
    if (!small || small.S !== L.ts || small.decoded !== decoded) { small = bakeM3(L.ts, dpr, decoded ? heads : null); small.decoded = decoded; }
  }

  // ---- where everything is: the HUD, a line for the level and the streak, the plaid, the tray, the floor with the cat
  function layout() {
    const { W, H } = g, top = 50, bar = 30, hem = 9, floorMin = 58;
    const S = Math.max(22, Math.floor(Math.min((W - 2 * hem - 10) / SIZE, 52, (H - top - bar - 2 * hem - floorMin - 14) / (SIZE + 2.9))));
    const bw = S * SIZE, trayH = Math.round(S * 2.9);
    const spare = Math.max(0, H - top - bar - (bw + 2 * hem) - trayH - floorMin - 14);
    const floor = floorMin + Math.min(34, spare * 0.25), gap = 6 + Math.min(22, (spare - (floor - floorMin)) * 0.2);
    const extra = spare - (floor - floorMin) - (gap - 6); // the rest: most over the plaid, a little under the tray
    const y0 = Math.round(top + bar + hem + extra * 0.7), x0 = Math.round((W - bw) / 2);
    const trayY = Math.round(y0 + bw + hem + gap);
    const cat = clamp(floor * 0.52, 26, 44);
    // the room: the sofa's back rises behind the level's line, the floor starts a little under the plaid
    const sofaTop = Math.round(y0 - hem - bar - 8), floorY = Math.round(y0 + bw + hem + gap * 0.62);
    return { W, H, S, bw, x0, y0, hem, bar, trayY, trayH, floor, sofaTop, floorY, ts: Math.floor(S * 0.56), lift: Math.max(42, S * 1.1),
      cat, catX: W / 2, catY: H - cat * 0.8, yarnX: W / 2 + cat * 1.85, yarnY: H - cat * 0.62, yarnR: Math.max(16, S * 0.45) };
  }
  const ribbonY = (L) => L.y0 + L.bw * 0.42 - L.S * 0.12;
  const cellXY = (L, i) => ({ x: L.x0 + ((i % SIZE) + 0.5) * L.S, y: L.y0 + (Math.floor(i / SIZE) + 0.5) * L.S });
  const slotBox = (L, k) => ({ x: (L.W / 3) * k, y: L.trayY, w: L.W / 3, h: L.trayH });
  /** Where a figure of the tray sits in its slot, at the tray's size. */
  function trayPlace(L, k, s) {
    const sb = slotBox(L, k), w = s.w * L.ts, h = s.h * L.ts;
    return { x: sb.x + (sb.w - w) / 2, y: sb.y + (sb.h - h) / 2, w, h, cell: L.ts };
  }
  /** Where the dragged figure is drawn: over the finger, lifted so the finger never covers it, at the plaid's size. */
  function handPlace(L, d) {
    const s = d.slot < 0 ? { w: 1, h: 1 } : SHAPES[d.shape];
    const w = s.w * L.S, h = s.h * L.S;
    return { x: d.x - w / 2, y: d.y - L.lift - h, w, h, cell: L.S };
  }

  // ---- the finger
  const canvasXY = (e) => { const r = g.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  /** A slot of the tray (0–2), the ball of yarn (-1) or nothing (null) under the finger: a slot is its whole third of the tray. */
  function grabAt(L, p) {
    if (b.yarn && Math.hypot(p.x - L.yarnX, p.y - L.yarnY) < L.yarnR * 1.9) return -1;
    if (p.y < L.trayY - L.S * 0.3 || p.y > L.H - L.floor * 0.35) return null;
    const k = clamp(Math.floor(p.x / (L.W / 3)), 0, 2);
    return b.tray[k] ? k : null;
  }
  function pickUp(slot, p, pointerId = null) {
    drag = { slot, shape: slot >= 0 ? b.tray[slot].shape : null, fur: slot >= 0 ? b.tray[slot].fur : -1, id: pointerId, x: p.x, y: p.y, t0: performance.now(), spot: null, lines: null };
    aim(layout());
    haptic('light');
    sound('flip', { vol: 0.35, rate: 1.3 });
  }
  /** The nearest place the figure fits, within 0.8 of a cell of where it is held; the ball lands on any cell. */
  function aim(L) {
    const hp = handPlace(L, drag), fr = (hp.y - L.y0) / L.S, fc = (hp.x - L.x0) / L.S;
    let best = null, bd = 0.8;
    for (const dr of [0, -1, 1]) for (const dc of [0, -1, 1]) {
      const r = Math.round(fr) + dr, c = Math.round(fc) + dc, dd = Math.hypot(r - fr, c - fc);
      const ok = drag.slot < 0 ? r >= 0 && r < SIZE && c >= 0 && c < SIZE : fits(b, drag.shape, r, c);
      if (dd < bd && ok) { bd = dd; best = [r, c]; }
    }
    drag.spot = best;
    drag.lines = best ? preview(b, drag.slot, best[0], best[1]) : null;
  }
  function release(d) {
    if (d.spot && phase === 'play') return commit(d.slot, d.spot[0], d.spot[1]);
    goBack(d);
  }
  function goBack(d) { // the figure flies back to its place
    back.push({ slot: d.slot, shape: d.shape, fur: d.fur, from: handPlace(layout(), d), t0: performance.now(), d: 170 });
    sound('swoosh', { vol: 0.45, rate: rnd(0.95, 1.1) });
  }
  g.canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (phase !== 'play' || drag || g.isStopped()) return;
    const p = canvasXY(e), slot = grabAt(layout(), p);
    if (slot === null) return;
    try { g.canvas.setPointerCapture(e.pointerId); } catch {}
    pickUp(slot, p, e.pointerId);
  });
  g.canvas.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = canvasXY(e);
    drag.x = p.x; drag.y = p.y;
    aim(layout());
  });
  g.canvas.addEventListener('pointerup', (e) => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; release(d); });
  g.canvas.addEventListener('pointercancel', (e) => { if (!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; goBack(d); });
  g.canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // ---- a move and everything it sets off
  function commit(slot, r, c) {
    const ev = slot < 0 ? throwYarn(b, r, c) : place(b, slot, r, c);
    if (!ev) return;
    show(ev);
    if (ev.stuck) shakeOut();
  }
  function note(key) {
    if (said.has(key)) return;
    said.add(key);
    const L = layout();
    // over the level's line, in the free strip above it where there is one, so the line stays readable
    const bar = L.y0 - L.hem - L.bar / 2 - 2, up = bar - 34;
    notes.push({ t: NOTES[key], x: L.W / 2, y: up - 14 >= 52 ? up : bar, t0: performance.now(), d: 2600 });
  }
  function show(ev) {
    const L = layout(), now = performance.now(), S = L.S;
    const sh = ev.slot < 0 ? { w: 1, h: 1 } : SHAPES[ev.piece.shape];
    const cr = ev.r + sh.h / 2, cc = ev.c + sh.w / 2; // the move's middle, in cells: the jump runs out from it
    look = { x: L.x0 + cc * S, y: L.y0 + cr * S };
    for (const i of ev.cells) land.set(i, now);
    if (ev.slot < 0) { // the ball lands and unrolls along its row and its column
      sound('whoosh', { vol: 0.85 });
      shake = { t0: now, a: 3 };
      beams.push({ row: ev.r, t0: now, d: 420, yarn: true }, { col: ev.c, t0: now, d: 420, yarn: true });
    } else sound('pled', { vol: ev.lines ? 0.6 : 0.9, rate: rnd(0.94, 1.08) });
    haptic(ev.lines ? 'medium' : 'light');
    if (ev.lines) {
      for (const row of ev.rows) if (ev.slot >= 0) beams.push({ row, t0: now + 40, d: 380 });
      for (const col of ev.cols) if (ev.slot >= 0) beams.push({ col, t0: now + 40, d: 380 });
      // the kittens jump out, nearest the move first; a meow a step higher for every clear of the streak (comboVoice)
      for (const k of ev.jumped) {
        const row = Math.floor(k.i / SIZE), col = k.i % SIZE, dist = Math.abs(row + 0.5 - cr) + Math.abs(col + 0.5 - cc);
        pops.set(k.i, { fur: k.fur, t0: now + dist * 22 });
        jumpers.push({ fur: k.fur, col: col + 0.5, row: row + 0.5, vc: (col + 0.5 - cc) * 0.9 + rnd(-1.2, 1.2), vr: -rnd(7.5, 10.5), rot: 0, vrot: rnd(-5, 5), t0: now + dist * 22, life: 0, s: 1 });
      }
      combo(ev.voice, 'mew', { chord: 'self', vol: 0.9, max: 8, delay: 0.05 });
      const v = comboVoice(ev.voice);
      [4, 7, 12].slice(0, ev.lines - 1).forEach((st, k) => sound('mew', { rate: v.rate * 2 ** (st / 12), vol: 0.45, delay: 0.13 + k * 0.08, max: 8 }));
      const mid = { x: L.x0 + ((ev.cols.length ? ev.cols.reduce((a, x) => a + x, 0) / ev.cols.length : cc - 0.5) + 0.5) * S,
        y: L.y0 + ((ev.rows.length ? ev.rows.reduce((a, x) => a + x, 0) / ev.rows.length : cr - 0.5) + 0.5) * S };
      // the plaid gives a little: a flash of light over it, a shake for two lines and more, a star flying to the score
      flash = { t0: now + 40, a: ev.lines >= 2 ? 0.3 : 0.16 };
      if (ev.lines >= 2) shake = { t0: now + 60, a: Math.min(6, 1.5 + ev.lines) };
      flights.push({ from: { ...mid }, t0: now + 160, d: 520, sec: 0, star: true });
      floaters.push({ x: mid.x, y: mid.y, t: ev.mult > 1 ? `+${ev.linePts} ×${ev.mult}` : `+${ev.linePts}`, c: ev.mult > 2 ? '#ff7b00' : '#2a9d8f', a: 1.25 });
      if (ev.lines >= 2) banners.push({ t: PRAISE[Math.min(4, ev.lines)], c: '#f08427', t0: now, d: 900 });
      happyUntil = now + 1200; pawUp = 1;
    } else if (ev.broke) sound('bom', { vol: 0.4, rate: 0.75 }); // the streak is over
    // boxes: a line through one knocks its lid off; the second lets the kitten out
    for (const x of ev.boxes) {
      boxFx.set(x.i, { t0: now, left: x.left });
      sound('rustle', { vol: 1, rate: rnd(0.9, 1.1), delay: 0.06 });
      if (x.left <= 0) {
        const row = Math.floor(x.i / SIZE), col = x.i % SIZE;
        jumpers.push({ fur: x.fur, col: col + 0.5, row: row + 0.5, vc: rnd(-1.5, 1.5), vr: -12, rot: 0, vrot: rnd(-3, 3), t0: now + 120, life: 0, s: 1.3, free: true });
        floaters.push({ ...cellXY(L, x.i), t: '+50 🐱', c: '#e4578f', a: 1.4 });
        sound('mew', { rate: 1.6, vol: 0.8, delay: 0.16 });
        sound('sparkle', { vol: 0.7, delay: 0.2 });
      }
    }
    if (ev.fish) { // the fish swims to the clock, the seconds come with it
      sound('blub', { vol: 0.95 });
      flights.push({ from: cellXY(L, ev.fish.i), t0: now + 80, d: 560, sec: FISH_SEC });
      note('fish');
    }
    if (ev.perfect) {
      banners.push({ t: 'Чистый плед!', sub: `+${PERFECT_PTS} · +${PERFECT_SEC} с`, c: '#8456d8', t0: now + 250, d: 1500, ribbon: true });
      shake = { t0: now + 250, a: 5 };
      sound('harp', { vol: 0.9, delay: 0.25 }); sound('wow', { vol: 0.8, delay: 0.5, max: 1 }); sound('sparkle', { vol: 0.8, delay: 0.4 });
      hapticN('success');
    }
    if (ev.yarnGot) { yarnAt = now + 350; sound('powerup', { vol: 0.8, delay: 0.35 }); later(400, () => note('yarn')); }
    if (ev.level) {
      const wait = ev.perfect ? 1500 : ev.lines >= 2 ? 700 : 350;
      // the reward: «+20 с» under the banner, and the seconds fly from it to the clock (as a fish's do)
      // a ribbon slides in, the room turns to the next time of day and the plaid to its next wool under it
      banners.push({ t: `Уровень ${ev.level.to}!`, sub: `+${ev.level.sec} с${ev.dropped.length ? ` · ${'📦'.repeat(ev.dropped.length)}` : ''}`, c: '#3a86ff', t0: now + wait, d: 1500, ribbon: true, subEnd: now + wait + 420 });
      sceneWait = true;
      later(wait, () => setScene(ev.level.to));
      flights.push({ from: { x: L.W / 2, y: ribbonY(L) + S * 0.87 }, t0: now + wait + 420, d: 650, sec: ev.level.sec, level: true });
      later(wait, () => { sound('harp', { vol: 0.75, rate: 1.12 }); sound('chord', { vol: 0.5, rate: 1.12, delay: 0.12, max: 2 }); hapticN('success'); });
      later(wait + 420, () => sound('whoosh', { vol: 0.55, rate: 1.25 }));
      ev.dropped.forEach((x, k) => {
        drops.push({ i: x.i, t0: now + wait + 300 + k * 160, d: 380 });
        later(wait + 300 + k * 160 + 380, () => { sound('land', { vol: 0.8, rate: rnd(0.95, 1.08) }); haptic('light'); });
      });
      if (ev.dropped.length) later(wait + 700, () => note('box'));
    }
    if (ev.dealt) dealt(ev.lines ? 260 : 60);
    if (ev.fishNew >= 0) fishAt = now + (ev.dealt ? 300 : 0);
  }
  /** New figures pop into the tray one after another. */
  function dealt(wait = 60) {
    const now = performance.now();
    born = [0, 1, 2].map((k) => now + wait + k * 70);
    [0, 1, 2].forEach((k) => sound('flip', { vol: 0.4, rate: 1.1 + k * 0.08, delay: (wait + k * 70) / 1000 }));
  }
  /** Nothing in the tray fits: the cat hisses at it, shakes it out (the clock pays) and brings small figures. */
  function shakeOut() {
    phase = 'stuck';
    const L = layout();
    later(300, () => {
      shakeTray = performance.now();
      sound('hiss', { vol: 0.85 }); hapticN('warning');
      floaters.push({ x: L.W / 2, y: L.trayY + L.trayH * 0.5, t: `Не влезает! −${STUCK_SEC} с`, c: '#e63946', a: 1.5 });
    });
    later(1150, () => {
      if (ended) return;
      const u = unstick(b);
      sound('litter', { vol: 0.7 });
      dealt(120);
      if (u.fishNew >= 0) fishAt = performance.now();
      phase = 'play';
    });
  }

  // ---- drawing
  function drawBar(ctx, L, now) { // the level: a notch a line to the next one and what it gives; the streak and its moves on the right
    const y = L.y0 - L.hem - L.bar / 2 - 2, Ln = b.level, from = levelLines(Ln), to = levelLines(Ln + 1);
    const need = to - from, got = clamp(b.lines - from, 0, need), left = need - got;
    ctx.save(); ctx.textBaseline = 'middle';
    // on a cream pill over the sofa's back: readable on any level's colours
    const px0 = L.x0 - L.hem, pw = L.bw + 2 * L.hem;
    ctx.fillStyle = 'rgba(90,55,35,.14)'; roundRect(ctx, px0, y - 11, pw, 24, 12); ctx.fill();
    ctx.fillStyle = 'rgba(255,251,246,.94)'; roundRect(ctx, px0, y - 12, pw, 24, 12); ctx.fill();
    ctx.font = '900 15px system-ui, sans-serif'; ctx.fillStyle = '#3a86ff'; ctx.textAlign = 'left';
    const lx = px0 + 9;
    ctx.fillText(`Ур. ${Ln}`, lx, y);
    const tw = ctx.measureText(`Ур. ${Ln}`).width, bx = lx + tw + 7;
    const notches = need <= 10, n = notches ? need : 1, gap = 2; // up to 10 lines a notch each, more: one bar filling up
    // «ещё 2 линии — +20 с»: what the next level is, in lines, and what it brings; where it does not fit, shorter words,
    // then a narrower bar: the words matter more than the notches
    const lines = left === 1 ? 'линия' : left < 5 ? 'линии' : 'линий';
    const says = [`ещё ${left} ${lines} — +${LEVEL_SEC} с`, `ещё ${left} → +${LEVEL_SEC} с`, `${left} → +${LEVEL_SEC} с`];
    const end = px0 + pw - 9 - (b.streak > 0 ? 8 + GRACE * 17 + 50 : 0);
    ctx.font = '800 13px system-ui, sans-serif';
    let bwid = Math.min(notches ? need * 11 : 96, L.bw * 0.26), say = null;
    for (const w of [bwid, Math.max(36, need * 6), 30]) {
      bwid = Math.min(bwid, w);
      say = says.find((t) => ctx.measureText(t).width <= end - (bx + bwid + 7));
      if (say) break;
    }
    const seg = (bwid - gap * (n - 1)) / n, breath = `rgba(58,134,255,${0.25 + 0.15 * Math.sin(now / 220)})`;
    if (notches) for (let k = 0; k < need; k++) { // one notch a line; the next one to fill breathes
      ctx.fillStyle = k < got ? '#3a86ff' : k === got ? breath : 'rgba(58,134,255,.15)';
      roundRect(ctx, bx + k * (seg + gap), y - 5, seg, 10, Math.min(4, seg / 2)); ctx.fill();
    } else {
      ctx.fillStyle = breath; roundRect(ctx, bx, y - 5, bwid, 10, 5); ctx.fill();
      ctx.fillStyle = '#3a86ff'; roundRect(ctx, bx, y - 5, Math.max(10, bwid * (got / need)), 10, 5); ctx.fill();
    }
    if (say) { ctx.fillStyle = '#5b7fc0'; ctx.fillText(say, bx + bwid + 7, y + 0.5); }
    if (b.streak > 0) {
      const rx = px0 + pw - 6;
      for (let k = 0; k < GRACE; k++) {
        ctx.globalAlpha = k < b.grace ? 1 : 0.18;
        pawPrint(ctx, rx - 8 - k * 17, y + 1, 11, '#ff7b00', -0.2);
      }
      ctx.globalAlpha = 1; ctx.textAlign = 'right'; ctx.fillStyle = '#ff7b00';
      ctx.font = '900 16px system-ui, sans-serif';
      ctx.fillText(`🔥×${Math.min(MULT_MAX, b.streak + 1)}`, rx - 8 - GRACE * 17, y);
    }
    ctx.restore();
  }
  function drawFish(ctx, L, now, covered) {
    if (b.fish < 0) return;
    const { x, y } = cellXY(L, b.fish), S = L.S;
    const grow = fishAt ? clamp((now - fishAt) / 300, 0, 1) : 1;
    if (grow <= 0) return;
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    if (covered) { // under a kitten: its tail shows in the corner
      ctx.font = `${Math.round(S * 0.36)}px ${EMOJI_FONT}`;
      ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(x + S * 0.3, y + S * 0.3, S * 0.2, 0, 7); ctx.fill();
      ctx.fillStyle = '#000'; ctx.fillText('🐟', x + S * 0.3, y + S * 0.31);
    } else {
      const s = grow < 1 ? grow * 1.2 : 1 + Math.sin(now / 260) * 0.05;
      ctx.translate(x, y + Math.sin(now / 300) * S * 0.04); ctx.scale(s, s);
      ctx.fillStyle = 'rgba(42,157,143,.16)'; ctx.beginPath(); ctx.arc(0, 0, S * 0.42, 0, 7); ctx.fill();
      ctx.font = `${Math.round(S * 0.6)}px ${EMOJI_FONT}`; ctx.fillStyle = '#000'; ctx.fillText('🐟', 0, 2);
    }
    ctx.restore();
  }
  function drawBox(ctx, x, y, S, box, now) { // a cardboard box; a knocked lid shows the kitten inside
    const fx = boxFx.get(box.i);
    let dx = 0;
    if (fx) { const p = (now - fx.t0) / 320; if (p < 1) dx = Math.sin(p * Math.PI * 5) * S * 0.06 * (1 - p); else boxFx.delete(box.i); }
    const w = S * 0.86, h = S * 0.78, bx = x - w / 2 + dx, by = y - h / 2 + S * 0.06;
    ctx.save();
    ctx.fillStyle = 'rgba(120,70,30,.18)'; roundRect(ctx, bx, by + 3, w, h, 6); ctx.fill();
    ctx.fillStyle = '#c98b52'; roundRect(ctx, bx, by, w, h, 6); ctx.fill();
    ctx.fillStyle = '#b57a44'; ctx.fillRect(bx, by + h * 0.34, w, 2);
    if (box.left > 1) { // closed: flaps, tape and air holes
      ctx.fillStyle = '#dca36b'; roundRect(ctx, bx, by - S * 0.04, w, h * 0.36, 5); ctx.fill();
      ctx.fillStyle = 'rgba(255,240,200,.75)'; ctx.fillRect(x - w * 0.09 + dx, by - S * 0.04, w * 0.18, h * 0.36);
      ctx.fillStyle = '#7a4a22';
      for (const k of [-1, 0, 1]) { ctx.beginPath(); ctx.arc(x + k * w * 0.22 + dx, by + h * 0.62, S * 0.04, 0, 7); ctx.fill(); }
    } else { // open: the kitten peeks over the rim, the flaps fold out
      ctx.save(); ctx.beginPath(); ctx.rect(bx - S * 0.2, by - S * 0.5, w + S * 0.4, h * 0.36 + S * 0.5); ctx.clip();
      const face = faces?.[box.fur]?.[0];
      if (face) ctx.drawImage(face, x - S * 0.42 + dx, by - S * 0.36, S * 0.84, S * 0.84);
      ctx.restore();
      ctx.fillStyle = '#dca36b';
      ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx - S * 0.12, by - S * 0.16); ctx.lineTo(bx + w * 0.32, by - S * 0.12); ctx.lineTo(bx + w * 0.34, by); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(bx + w, by); ctx.lineTo(bx + w + S * 0.12, by - S * 0.16); ctx.lineTo(bx + w * 0.68, by - S * 0.12); ctx.lineTo(bx + w * 0.66, by); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c98b52'; ctx.fillRect(bx, by + h * 0.3, w, h * 0.06);
    }
    ctx.restore();
  }
  function drawCells(ctx, L, now) {
    const S = L.S, hot = new Set(); // the lines the held figure would empty: their kittens are happy already
    if (drag?.lines) {
      for (const r of drag.lines.rows) for (let c = 0; c < SIZE; c++) hot.add(r * SIZE + c);
      for (const c of drag.lines.cols) for (let r = 0; r < SIZE; r++) hot.add(r * SIZE + c);
    }
    const hidden = new Set(drops.filter((d) => now < d.t0 + d.d).map((d) => d.i));
    for (let i = 0; i < SIZE * SIZE; i++) {
      const x = b.cells[i], { x: cx, y: cy } = cellXY(L, i);
      if (hot.has(i)) { ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fillRect(cx - S / 2, cy - S / 2, S, S); }
      const pop = pops.get(i);
      if (pop && x) pops.delete(i); // a new kitten sat down where one has just jumped from
      else if (pop) { // the tile a kitten jumped from, fading
        const p = (now - pop.t0) / 220;
        if (p >= 1) pops.delete(i);
        else if (p < 0) { // a stretch just before it jumps, as cats do
          const w = clamp((now - pop.t0 + 110) / 110, 0, 1);
          ctx.save(); ctx.translate(cx, cy + S / 2); ctx.scale(1 - 0.12 * w, 1 + 0.18 * w); ctx.drawImage(tiles.happy[pop.fur], -S / 2, -S, S, S); ctx.restore();
        } else { ctx.save(); ctx.globalAlpha = 1 - p; ctx.translate(cx, cy); const s = 1 - p * 0.35; ctx.scale(s, s); ctx.drawImage(tiles.cat[pop.fur], -S / 2, -S / 2, S, S); ctx.restore(); }
        continue;
      }
      if (!x || hidden.has(i)) continue;
      if (x.box) { drawBox(ctx, cx, cy, S, { ...x, i, left: x.box }, now); continue; }
      let sx = 1, sy = 1, rot = 0;
      const t = land.get(i);
      if (t) { const p = (now - t) / 170; if (p < 1) { const q = Math.sin(p * Math.PI) * 0.13; sx = 1 + q; sy = 1 - q; } else land.delete(i); }
      if (hot.has(i)) rot = Math.sin(now / 80 + i) * 0.08;
      ctx.save(); ctx.translate(cx, cy + S * 0.5 * (1 - sy)); ctx.rotate(rot); ctx.scale(sx, sy);
      ctx.drawImage((hot.has(i) || now < happyUntil - 900 ? tiles.happy : tiles.cat)[x.fur], -S / 2, -S / 2, S, S);
      ctx.restore();
    }
    drawFish(ctx, L, now, !!b.cells[b.fish]);
    if (drag?.spot && drag.slot >= 0) { // where it will go: its kittens, see-through
      const s = SHAPES[drag.shape], happy = drag.lines.rows.length + drag.lines.cols.length > 0;
      ctx.globalAlpha = 0.5;
      for (const [dr, dc] of s.cells) ctx.drawImage((happy ? tiles.happy : tiles.cat)[drag.fur], L.x0 + (drag.spot[1] + dc) * S, L.y0 + (drag.spot[0] + dr) * S, S, S);
      ctx.globalAlpha = 1;
    } else if (drag?.spot) { // the ball's row and column
      ctx.fillStyle = 'rgba(255,95,162,.18)';
      ctx.fillRect(L.x0, L.y0 + drag.spot[0] * S, L.bw, S); ctx.fillRect(L.x0 + drag.spot[1] * S, L.y0, S, L.bw);
    }
  }
  function drawBeams(ctx, L, now) {
    beams = beams.filter((f) => now < f.t0 + f.d);
    for (const f of beams) {
      const p = (now - f.t0) / f.d;
      if (p < 0) continue;
      ctx.save();
      const q = Math.min(1, p * 3.5), S = L.S;
      ctx.globalAlpha = (1 - p) * 0.9;
      ctx.fillStyle = f.yarn ? '#ff5fa2' : '#fff';
      if (f.row !== undefined) { const w = L.bw * q; ctx.fillRect(L.x0 + (L.bw - w) / 2, L.y0 + f.row * S + S * 0.2, w, S * 0.6); }
      else { const h = L.bw * q; ctx.fillRect(L.x0 + f.col * S + S * 0.2, L.y0 + (L.bw - h) / 2, S * 0.6, h); }
      ctx.restore();
    }
  }
  function drawDrops(ctx, L, now) { // boxes falling onto the plaid at a new level
    drops = drops.filter((d) => now < d.t0 + d.d + 40);
    for (const d of drops) {
      const p = clamp((now - d.t0) / d.d, 0, 1), x = b.cells[d.i];
      if (now < d.t0 || !x?.box) continue;
      const { x: cx, y: cy } = cellXY(L, d.i);
      const y = cy - (1 - p * p) * (cy + L.S);
      drawBox(ctx, cx, y, L.S, { ...x, i: d.i, left: x.box }, now);
    }
  }
  function drawJumpers(ctx, L, now, dt) {
    const S = L.S;
    for (const j of jumpers) {
      if (now < j.t0) continue;
      j.life += dt; j.col += j.vc * dt; j.row += j.vr * dt; j.vr += 26 * dt; j.rot += j.vrot * dt;
      if (j.life < dt * 1.5) puff(L.x0 + j.col * S, L.y0 + j.row * S, j.fur, 2, S); // it puffs into sparkles and fluff
      const a = clamp(1.2 - j.life * 1.4, 0, 1), face = faces?.[j.fur]?.[1];
      if (!face || a <= 0) continue;
      const s = j.s * (1 + Math.min(0.25, j.life * 1.2));
      ctx.save(); ctx.globalAlpha = a; ctx.translate(L.x0 + j.col * S, L.y0 + j.row * S); ctx.rotate(j.rot * 0.15); ctx.scale(s, s);
      ctx.drawImage(face, -S / 2, -S / 2, S, S); ctx.restore();
    }
    jumpers = jumpers.filter((j) => now < j.t0 || j.life < 0.9);
  }
  /** Sparkles, a tuft of fluff of the coat's colour and now and then a paw print: a few dozen at most on the screen. */
  function puff(x, y, fur, n, S = layout().S) {
    const f = M3_FURS[fur];
    for (let k = 0; k < n && parts.length < PARTS; k++) { const a = rnd(0, Math.PI * 2), v = rnd(60, 150); parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0, max: rnd(0.3, 0.5), c: k ? f.ring : '#fff', s: rnd(2.5, 4.5), rot: a }); }
    if (parts.length < PARTS) parts.push({ x, y, vx: rnd(-25, 25), vy: rnd(-70, -30), g: 30, life: 0, max: rnd(0.45, 0.6), c: tint(f.look.fur, 0.45), s: rnd(3, 5.5), fluff: true });
    if (parts.length < PARTS && Math.random() < 0.3) parts.push({ x, y, vx: rnd(-30, 30), vy: rnd(-110, -60), life: 0, max: 0.6, c: f.ring, s: S * 0.2, paw: true, rot: rnd(-0.6, 0.6) });
  }
  function drawParts(ctx, dt) {
    for (const p of parts) {
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += (p.g ?? 300) * dt; p.vx *= 0.98;
      const a = 1 - p.life / p.max;
      if (a <= 0) continue;
      ctx.globalAlpha = p.fluff ? a * 0.85 : a;
      if (p.fluff) { ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x + Math.sin(p.life * 9) * 3, p.y, p.s * (1 + p.life), 0, 7); ctx.fill(); }
      else if (p.paw) pawPrint(ctx, p.x, p.y, p.s, p.c, p.rot); else sparkle(ctx, p.x, p.y, p.s, p.c, p.rot);
    }
    ctx.globalAlpha = 1;
    parts = parts.filter((p) => p.life < p.max);
  }
  /** A figure's kittens at a cell size: tiles of the plaid's or the tray's size. */
  function drawFigure(ctx, set, shape, fur, x, y, cell, alpha = 1, happy = false) {
    ctx.globalAlpha = alpha;
    for (const [dr, dc] of SHAPES[shape].cells) ctx.drawImage((happy ? set.happy : set.cat)[fur], x + dc * cell, y + dr * cell, cell, cell);
    ctx.globalAlpha = 1;
  }
  function drawTray(ctx, L, now) {
    const shake = shakeTray && now - shakeTray < 500 ? Math.sin((now - shakeTray) / 30) * 5 * (1 - (now - shakeTray) / 500) : 0;
    b.tray.forEach((p, k) => {
      if (!p || drag?.slot === k || back.some((x) => x.slot === k)) return;
      const tp = trayPlace(L, k, SHAPES[p.shape]);
      const q = clamp((now - born[k]) / 230, 0, 1);
      if (q <= 0) return;
      const s = q < 0.6 ? (q / 0.6) * 1.15 : 1.15 - 0.15 * ((q - 0.6) / 0.4);
      ctx.save(); ctx.translate(tp.x + tp.w / 2 + shake, tp.y + tp.h / 2); ctx.scale(s, s);
      drawFigure(ctx, small, p.shape, p.fur, -tp.w / 2, -tp.h / 2, L.ts, phase === 'stuck' || !usable(b, k) ? 0.35 : 1);
      ctx.restore();
    });
  }
  function drawHand(ctx, L, now) {
    if (drag && drag.slot >= 0) { // the held figure, over the finger, a little bigger as it is picked up
      const hp = handPlace(L, drag), q = clamp((now - drag.t0) / 90, 0, 1), k = L.ts / L.S;
      const s = k + (1 - k) * q;
      ctx.save(); ctx.translate(hp.x + hp.w / 2, hp.y + hp.h / 2); ctx.scale(s, s);
      ctx.shadowColor = 'rgba(90,50,20,.3)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 8;
      drawFigure(ctx, tiles, drag.shape, drag.fur, -hp.w / 2, -hp.h / 2, L.S, 1, !!(drag.lines && drag.lines.rows.length + drag.lines.cols.length));
      ctx.restore();
    }
    back = back.filter((x) => now < x.t0 + x.d);
    for (const x of back) { // a figure flying back to the tray
      if (x.slot < 0) continue;
      const p = (now - x.t0) / x.d, e = 1 - (1 - p) * (1 - p), tp = trayPlace(L, x.slot, SHAPES[x.shape]);
      const cell = L.S + (L.ts - L.S) * e, px = x.from.x + (tp.x - x.from.x) * e, py = x.from.y + (tp.y - x.from.y) * e;
      drawFigure(ctx, cell > (L.S + L.ts) / 2 ? tiles : small, x.shape, x.fur, px, py, cell);
    }
  }
  function drawYarn(ctx, L, now) {
    const held = drag?.slot === -1, comingBack = back.some((x) => x.slot < 0);
    if (!b.yarn && !held) return;
    let x = L.yarnX, y = L.yarnY, r = L.yarnR;
    if (held) { const hp = handPlace(L, drag); x = hp.x + hp.w / 2; y = hp.y + hp.h / 2; r = L.S / 2; }
    else if (comingBack) return;
    const q = yarnAt ? clamp((now - yarnAt) / 350, 0, 1) : 1;
    if (q <= 0) return;
    const s = (q < 0.7 ? (q / 0.7) * 1.2 : 1.2 - 0.2 * ((q - 0.7) / 0.3)) * (held ? 1 : 1 + Math.sin(now / 200) * 0.04);
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    if (!held) { ctx.globalAlpha = 0.6 + 0.3 * Math.sin(now / 170); ctx.drawImage(tiles.glow[5], -r * 1.7, -r * 1.7, r * 3.4, r * 3.4); ctx.globalAlpha = 1; }
    ctx.drawImage(tiles.yarn, -r, -r, r * 2, r * 2);
    ctx.restore();
  }
  function drawFlights(ctx, L, now) { // a caught fish swims to the clock; a new level's seconds fly there too
    const clock = { x: L.W - 78, y: 28 }, star = { x: 34, y: 28 };
    flights = flights.filter((f) => {
      const p = (now - f.t0) / f.d, to = f.star ? star : clock;
      if (p >= 1 && f.star) { for (let k = 0; k < 4 && parts.length < PARTS; k++) parts.push({ x: star.x, y: star.y, vx: rnd(-90, 90), vy: rnd(-60, 40), g: 120, life: 0, max: 0.35, c: '#ffd166', s: rnd(2.5, 4), rot: rnd(0, 6) }); return false; }
      if (p >= 1) {
        sound('ding', { vol: 0.7, rate: f.level ? 1.26 : 1.06 });
        if (f.level) { sound('sparkle', { vol: 0.7 }); haptic('medium'); }
        floaters.push({ x: L.W - 84, y: 76, t: `+${f.sec} с`, c: f.level ? '#3a86ff' : '#2a9d8f', a: f.level ? 1.7 : 1.3 });
        return false;
      }
      if (p >= 0) {
        const e = p * p * (3 - 2 * p), x = f.from.x + (to.x - f.from.x) * e, y = f.from.y + (to.y - f.from.y) * e - Math.sin(p * Math.PI) * 60;
        ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.translate(x, y);
        if (f.star) { // a star for the points flies to the score
          const k = 1 - e * 0.4;
          ctx.scale(k, k); ctx.font = `${Math.round(L.S * 0.55)}px ${EMOJI_FONT}`; ctx.fillStyle = '#000'; ctx.fillText('⭐', 0, 0);
        } else if (f.level) { // «+20 с» itself flies, shrinking a little on the way
          const k = 1 - e * 0.35;
          ctx.scale(k, k); ctx.font = `900 ${Math.round(L.S * 0.5)}px system-ui, sans-serif`; ctx.lineJoin = 'round';
          ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; ctx.strokeText(`⏱ +${f.sec}`, 0, 0); ctx.fillStyle = '#3a86ff'; ctx.fillText(`⏱ +${f.sec}`, 0, 0);
          if (parts.length < PARTS && Math.random() < 0.5) parts.push({ x, y, vx: rnd(-40, 40), vy: rnd(-40, 20), life: 0, max: 0.45, c: '#8fb8ff', s: rnd(2.5, 4), paw: false, rot: rnd(0, 6) });
        } else {
          ctx.font = `${Math.round(L.S * 0.62)}px ${EMOJI_FONT}`;
          ctx.rotate(Math.atan2(to.y - f.from.y, to.x - f.from.x) * 0.3); ctx.fillStyle = '#000'; ctx.fillText('🐟', 0, 0);
        }
        ctx.restore();
      }
      return true;
    });
  }
  function drawText(ctx, L, now) {
    notes = notes.filter((n) => now < n.t0 + n.d);
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const n of notes.slice(-1)) {
      const p = (now - n.t0) / n.d;
      ctx.font = '800 15px system-ui, sans-serif';
      const fit = Math.min(1, (L.W - 24) / (ctx.measureText(n.t).width + 20)), w = ctx.measureText(n.t).width * fit;
      ctx.globalAlpha = p > 0.85 ? (1 - p) / 0.15 : Math.min(1, p * 8);
      ctx.fillStyle = 'rgba(255,255,255,.96)'; roundRect(ctx, n.x - w / 2 - 10, n.y - 14, w + 20, 28, 14); ctx.fill();
      ctx.fillStyle = '#5a3d8a'; ctx.save(); ctx.translate(n.x, n.y + 1); ctx.scale(fit, fit); ctx.fillText(n.t, 0, 0); ctx.restore();
    }
    banners = banners.filter((x) => now < x.t0 + x.d);
    const bn = banners.filter((x) => now >= x.t0).pop();
    if (bn?.ribbon) { // «Уровень 3!» on a ribbon sliding in; its «+20 с» tag goes as the seconds fly off it to the clock
      const p = (now - bn.t0) / bn.d, px = Math.round(L.S * 0.62);
      ctx.font = `900 ${px}px system-ui, sans-serif`;
      const w = ctx.measureText(bn.t).width + px * 1.6, sub = !bn.subEnd || now < bn.subEnd ? bn.sub : null;
      drawRibbon(ctx, ribbonX(p, L.W, w + px * 2.4), ribbonY(L), bn.t, sub, bn.c, L.S);
    } else if (bn) {
      const p = (now - bn.t0) / bn.d, s = p < 0.14 ? 0.6 + (p / 0.14) * 0.5 : p < 0.24 ? 1.1 - ((p - 0.14) / 0.1) * 0.1 : 1;
      ctx.globalAlpha = p > 0.75 ? (1 - p) / 0.25 : 1;
      ctx.font = `900 ${Math.round(L.S * 0.82)}px system-ui, sans-serif`;
      const fit = Math.min(1, (L.bw * 0.92) / ctx.measureText(bn.t).width);
      ctx.save(); ctx.translate(L.x0 + L.bw / 2, L.y0 + L.bw * 0.42 - p * 14); ctx.scale(s * fit, s * fit);
      ctx.lineWidth = 8; ctx.strokeStyle = '#fff'; ctx.strokeText(bn.t, 0, 0); ctx.fillStyle = bn.c; ctx.fillText(bn.t, 0, 0);
      ctx.restore();
      if (bn.sub) {
        ctx.font = `900 ${Math.round(L.S * 0.42)}px system-ui, sans-serif`;
        ctx.lineWidth = 6; ctx.strokeText(bn.sub, L.x0 + L.bw / 2, L.y0 + L.bw * 0.42 + L.S * 0.75 - p * 14);
        ctx.fillStyle = bn.c; ctx.fillText(bn.sub, L.x0 + L.bw / 2, L.y0 + L.bw * 0.42 + L.S * 0.75 - p * 14);
      }
    }
    ctx.restore();
  }
  /** A flash of light over the plaid as its lines go. */
  function drawFlash(ctx, L, now) {
    if (!flash) return;
    const p = (now - flash.t0) / 240;
    if (p >= 1) { flash = null; return; }
    if (p < 0) return;
    ctx.fillStyle = `rgba(255,250,235,${flash.a * (1 - p)})`; ctx.fillRect(L.x0, L.y0, L.bw, L.bw);
  }
  /** A kitten asleep on the floor in the corner, breathing; a «z» now and then. */
  function drawNapper(ctx, L, now) {
    const s = clamp(L.floor * 0.46, 24, 40), x = Math.max(s * 0.95, L.W * 0.13), y = L.H - L.floor * 0.4;
    drawSleeper(ctx, x, y, s, faces?.[NAPPER]?.[1], M3_FURS[NAPPER].look.fur, now / 3200);
    zzz(ctx, x - s * 0.3, y - s * 0.45, s, now, 0);
  }
  function zzz(ctx, x, y, s, now, ph) {
    const q = ((now / 2400 + ph) % 1);
    if (q > 0.7) return;
    ctx.save(); ctx.globalAlpha = Math.sin((q / 0.7) * Math.PI) * 0.75; ctx.fillStyle = '#7a6aa8';
    ctx.font = `900 ${Math.round(s * 0.3 + q * s * 0.15)}px system-ui, sans-serif`; ctx.textAlign = 'center';
    ctx.fillText('z', x - q * s * 0.25, y - q * s * 0.7); ctx.restore();
  }

  // ---- the intro: the title over the rules card, the plaid unrolls, kittens of all coats hop onto the rug and curl up
  function introStart() {
    const L = layout(), now = performance.now();
    const cd = g.canvas.parentElement?.querySelector('.game-center .countdown');
    const bottom = cd ? cd.offsetTop + 10 : L.H * 0.44 - 150; // the 3-2-1's top (offsetTop: its pop animation does not move it)
    const top = 46, h = clamp(bottom - top, 40, 240);
    const logo = bakeLogo(L.W - 12, h, dpr, scene.plaid);
    const furs = [0, 1, 2, 3, 4].filter((f) => f !== NAPPER).sort(() => Math.random() - 0.5);
    intro = { t0: now, end: 0, logo, ly: top + h / 2, cats: furs.map((f, k) => {
      const left = k % 2 === 0, tx = L.W * [0.2, 0.8, 0.4, 0.6][k], ty = L.trayY + L.trayH * (k < 2 ? 0.56 : 0.44);
      return { f, k, tx, ty, sx: left ? -30 : L.W + 30, sy: ty - L.trayH * 0.3, t0: now + 700 + k * 230, d: 540, flip: !left };
    }) };
    born = [Infinity, Infinity, Infinity]; // the tray comes at «go»
    sound('rustle', { vol: 0.5, rate: 0.9, delay: 0.08 });
  }
  const introReveal = (now) => { const p = clamp((now - intro.t0 - 80) / 850, 0, 1); return 1 - (1 - p) ** 3; };
  function drawIntroCats(ctx, L, now) {
    const s = clamp(L.trayH * 0.36, 30, 48);
    for (const c of intro.cats) {
      const face0 = faces?.[c.f]?.[0], fur = M3_FURS[c.f].look.fur, dir = c.flip ? -1 : 1;
      if (c.leave && now >= c.leave) { // at «go» they jump off and make room for the tray
        const q = (now - c.leave) / 380;
        if (q >= 1) continue;
        if (!c.puffed) { c.puffed = true; puff(c.tx, c.ty, c.f, 3, L.S); }
        if (!face0) continue;
        ctx.save(); ctx.globalAlpha = 1 - q; ctx.translate(c.tx - dir * q * 70, c.ty - Math.sin(q * 1.8) * L.trayH * 0.7); ctx.rotate(-dir * q * 0.8);
        ctx.drawImage(face0, -s * 0.48, -s * 0.48, s * 0.96, s * 0.96); ctx.restore();
        continue;
      }
      const p = (now - c.t0) / c.d;
      if (p < 0) continue;
      if (p < 1) { // the hop in, an arc, turning a little
        if (!face0) continue;
        const x = c.sx + (c.tx - c.sx) * p, y = c.sy + (c.ty - c.sy) * p - Math.sin(p * Math.PI) * L.trayH * 0.55;
        ctx.save(); ctx.translate(x, y); ctx.rotate(dir * (1 - p) * 0.5); ctx.drawImage(face0, -s * 0.48, -s * 0.48, s * 0.96, s * 0.96); ctx.restore();
        continue;
      }
      if (!c.landed) { c.landed = true; sound('land', { vol: 0.35, rate: rnd(1.1, 1.3) }); puff(c.tx, c.ty + s * 0.2, c.f, 2, L.S); }
      const q = clamp((now - c.t0 - c.d) / 240, 0, 1), sq = Math.sin(q * Math.PI) * 0.16; // lands: a squash, then curls up
      ctx.save(); ctx.translate(c.tx, c.ty + s * 0.36); ctx.scale(1 + sq * 0.7, 1 - sq); ctx.translate(0, -s * 0.36);
      drawSleeper(ctx, 0, 0, s, faces?.[c.f]?.[1], fur, (now - c.t0) / 2800 + c.k * 0.3, c.flip);
      ctx.restore();
      if (c.k < 2) zzz(ctx, c.tx - dir * s * 0.2, c.ty - s * 0.45, s, now - c.t0 - c.d, c.k * 0.5);
    }
  }
  function drawLogo(ctx, L, now) {
    const { logo } = intro, p = clamp((now - intro.t0 - 120) / 480, 0, 1);
    if (p <= 0) return;
    const out = intro.end ? clamp((now - intro.end) / 320, 0, 1) : 0;
    if (out >= 1) return;
    const q = p - 1, pop = 1 + 2.4 * q ** 3 + 1.4 * q ** 2; // easeOutBack
    const s = (0.55 + 0.45 * pop) * (1 + out * 0.15);
    ctx.save(); ctx.globalAlpha = Math.min(1, p * 2.5) * (1 - out);
    ctx.translate(L.W / 2, intro.ly + Math.sin(now / 650) * 2.5 - out * 20); ctx.scale(s, s); ctx.rotate(Math.sin(now / 1100) * 0.012);
    ctx.drawImage(logo, -logo.w / 2, -logo.h / 2, logo.w, logo.h);
    ctx.restore();
  }
  function introFrame(ts) {
    if (phase !== 'wait' || g.isStopped()) return;
    const dt = Math.min(0.05, (ts - ilast) / 1000 || 0);
    ilast = ts;
    draw(dt, performance.now());
    requestAnimationFrame(introFrame);
  }

  function draw(dt, now = performance.now()) {
    const { ctx } = g, L = layout();
    art(L);
    if (intro?.end && now - intro.end > 800) intro = null;
    const reveal = intro ? introReveal(now) : 1;
    let sx = 0, sy = 0; // a little shake of the plaid for a big clear
    if (shake && now >= shake.t0) {
      const p = (now - shake.t0) / 280;
      if (p >= 1) shake = null;
      else { const a = shake.a * (1 - p); sx = Math.sin(now / 16) * a; sy = Math.cos(now / 21) * a * 0.6; }
    }
    const still = reveal >= 1 && !sx && !sy;
    drawRoom(ctx, L, now, still);
    ctx.save(); ctx.translate(sx, sy);
    if (!still) drawPlaid(ctx, L, now, reveal);
    if (reveal >= 1) drawCells(ctx, L, now);
    drawFlash(ctx, L, now);
    drawBeams(ctx, L, now);
    drawDrops(ctx, L, now);
    ctx.restore();
    const barA = !intro ? 1 : intro.end ? clamp((now - intro.end - 150) / 350, 0, 1) : 0; // the logo owns the top until «go»
    if (barA > 0) { ctx.save(); ctx.globalAlpha = barA; drawBar(ctx, L, now); ctx.restore(); }
    drawNapper(ctx, L, now);
    pawUp = Math.max(0, pawUp - dt * 2.5);
    const lk = drag ? { x: drag.x, y: drag.y - L.lift } : look || { x: L.W / 2, y: L.y0 + L.bw / 2 };
    peekCat(ctx, L.catX, L.catY, L.cat, g.color, lk.x, lk.y, { paw: b.yarn ? Math.max(pawUp, 0.55) : pawUp, happy: now < happyUntil || ended, face: g.face });
    drawYarn(ctx, L, now);
    drawTray(ctx, L, now);
    if (intro) drawIntroCats(ctx, L, now);
    drawJumpers(ctx, L, now, dt);
    drawParts(ctx, dt);
    drawHand(ctx, L, now);
    drawFlights(ctx, L, now);
    floaters = drawFloaters(ctx, floaters, dt);
    drawText(ctx, L, now);
    if (intro) drawLogo(ctx, L, now);
  }

  const left = () => START_SEC + b.seconds - el;
  function frame(ts) {
    if (g.isStopped()) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    const now = performance.now();
    el = (now - t0) / 1000;
    const due = steps.filter((s) => s.at <= now);
    if (due.length) { steps = steps.filter((s) => s.at > now); due.sort((p, q) => p.at - q.at).forEach((s) => s.fn()); }
    if (g.isStopped()) return;
    if (!ended && left() <= 0) { // the time is up: a held figure goes back, the last kittens land, then «Готово!»
      ended = true; phase = 'end';
      if (drag) { goBack(drag); drag = null; }
      happyUntil = now + 2000;
      later(650, () => g.finish(b.score));
    }
    if (shown < b.score) shown = Math.min(b.score, shown + Math.max(1, Math.ceil((b.score - shown) * dt * 9)));
    draw(dt, now);
    const shownLeft = left() - flights.reduce((a, f) => a + f.sec, 0); // a fish's seconds show as it reaches the clock
    const sec = Math.max(0, Math.ceil(shownLeft));
    if (!ended) g.clock(shownLeft);
    g.hudL.textContent = `⭐ ${shown}`;
    g.hudR.textContent = `⏱ ${sec}`;
    g.hudR.classList.toggle('hurry', sec <= 10 && sec > 0 && !ended);
    requestAnimationFrame(frame);
  }

  if (dev) { // DEV: a test reads the plaid, lays its own, and knows where a finger puts a figure
    window.__blocks = {
      state: () => ({ rows: boardRows(b), tray: b.tray.map((p) => p && { shape: p.shape, fur: p.fur }), yarn: b.yarn, score: b.score, level: b.level,
        lines: b.lines, streak: b.streak, grace: b.grace, seconds: b.seconds, left: left(), phase, fish: b.fish, fishes: b.fishes, freed: b.freed, stucks: b.stucks, best: b.best }),
      layout,
      moves: () => [...b.tray.flatMap((p, slot) => (p ? spots(b, p.shape).map(([r, c]) => ({ slot, r, c })) : [])), ...(b.yarn ? [{ slot: -1, r: 0, c: 0 }] : [])],
      /** The finger: where to press to hold a figure (or the ball), and where to lift it to drop it at (r, c). */
      grab(slot) { const L = layout(); if (slot < 0) return { x: L.yarnX, y: L.yarnY }; const tp = trayPlace(L, slot, SHAPES[b.tray[slot].shape]); return { x: tp.x + tp.w / 2, y: tp.y + tp.h / 2 }; },
      drop(slot, r, c) { const L = layout(), s = slot < 0 ? { w: 1, h: 1 } : SHAPES[b.tray[slot].shape]; return { x: L.x0 + (c + s.w / 2) * L.S, y: L.y0 + (r + s.h) * L.S + L.lift }; },
      sounds: log,
      load(rows, o = {}) { b = boardFrom(rows, o); land.clear(); pops.clear(); born = [0, 0, 0]; if (phase === 'wait') draw(0); },
    };
  }

  return {
    preview() { // the title scene, on its own frames until start()
      g.hudL.textContent = '⭐ 0'; g.hudR.textContent = `⏱ ${START_SEC}`;
      introStart(); draw(0);
      requestAnimationFrame(introFrame);
    },
    start() {
      phase = 'play'; t0 = performance.now(); last = t0;
      if (intro) { intro.end = t0; intro.cats.forEach((c, k) => { c.leave = t0 + k * 60; }); }
      if (born[0] === Infinity) dealt(140);
      requestAnimationFrame(frame);
    },
  };
}
