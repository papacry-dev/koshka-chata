// The look of the three oldest games («Котики в ряд», «Рыбный дождь», «Лазерная точка»): their scenes, their title logos and the
// little bursts of a catch, a match, a miss. public/games.js plays them (the rules, the scores, the timing are all there and stay
// there); this only draws. What stays still is baked once a size into a canvas and laid under the game's canvas as its CSS
// background (backdrop), so a frame draws only what moves: a dozen dust motes, a few clouds and raindrops, a few dozen sparks.
// The pure bits (where the logo goes round the shell's 3-2-1 and rules card, how big it is, the sparks' cap) are tested in node:
// test/games-art.test.js. Nothing here touches a browser API at the top level (node imports games.js).

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif';
/** «Уменьшить движение» in the phone's settings: the scenes stand still (the game itself moves as before). */
export const calm = () => { try { return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

// ---------------------------------------------------------------- the title: where, how big
/**
 * The places of the title scene round the shell's intro (the 3-2-1, the group's record, the rules card, centred a bit above the
 * middle: style.css .game-center.intro). `rects`: the countdown's top and the card's bottom as the page laid them out, or null,
 * then they are guessed the way the shell lays them. The logo goes between the HUD and the countdown, the picture under the card.
 */
export function introSlots(W, H, rects = null) {
  const mid = H * 0.44;
  const count = Number.isFinite(rects?.count) ? rects.count : mid - 135;
  const card = Number.isFinite(rects?.card) ? rects.card : mid + 135;
  const top = 50, bottom = Math.max(top + 36, count - 12);
  return { logo: { top, bottom, cy: (top + bottom) / 2, h: bottom - top }, below: { top: Math.min(H - 60, card + 14), bottom: H } };
}
/** The shell's intro as the page laid it out (read once, as the preview is drawn), for introSlots. */
export function introRects(g) {
  try {
    const root = g.canvas.parentElement, cv = g.canvas.getBoundingClientRect();
    const n = root.querySelector('.game-center .countdown')?.getBoundingClientRect();
    const c = root.querySelector('.game-center .game-rules')?.getBoundingClientRect();
    return n && c && n.height ? { count: n.top - cv.top, card: c.bottom - cv.top } : null;
  } catch { return null; }
}
/**
 * The name as a logo fitted in its slot: two lines when there is height for them (the longer word sets the size, the other is as
 * big as fits up to it), else one line. `measure(text, size)`: a text's width at a font size. Sizes are whole pixels; y is each
 * line's middle.
 */
export function logoLayout(lines, W, top, bottom, measure) {
  const h = Math.max(0, bottom - top), maxW = W - 32, gap = 0.04;
  const wide = (t, s) => measure(t, s) + s * gap * (t.length - 1);
  if (lines.length > 1) {
    const two = Math.min(72, h / 2.15, ...lines.map((t) => maxW / wide(t, 1)));
    const one = Math.min(46, h / 1.25, maxW / wide(lines.join(' '), 1));
    if (two >= one * 1.2) {
      const s = Math.floor(two), y0 = top + (h - s * 2.1) / 2;
      return { size: s, lines: lines.map((t, i) => ({ t, size: s, y: y0 + s * 0.55 + i * s * 1.05 })) };
    }
    const s = Math.floor(one);
    return { size: s, lines: [{ t: lines.join(' '), size: s, y: top + h / 2 }] };
  }
  const s = Math.floor(Math.min(72, h / 1.25, maxW / wide(lines[0], 1)));
  return { size: s, lines: [{ t: lines[0], size: s, y: top + h / 2 }] };
}

// ---------------------------------------------------------------- baking
function canvas(w, h, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
  const x = c.getContext('2d'); x.scale(dpr, dpr);
  return [c, x];
}
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
function vgrad(x, y0, y1, stops) { const gr = x.createLinearGradient(0, y0, 0, y1); for (const [o, c] of stops) gr.addColorStop(o, c); return gr; }
function glow(x, cx, cy, r, c0, c1 = 'rgba(255,255,255,0)') {
  const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, c0); gr.addColorStop(1, c1);
  x.fillStyle = gr; x.fillRect(cx - r, cy - r, r * 2, r * 2);
}
function rr(x, X, Y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r);
  x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath();
}
function paw(x, cx, cy, s, rot = 0) {
  x.save(); x.translate(cx, cy); x.rotate(rot);
  x.beginPath(); x.ellipse(0, s * 0.25, s * 0.42, s * 0.34, 0, 0, 7); x.fill();
  for (const [tx, ty] of [[-0.45, -0.22], [-0.16, -0.5], [0.16, -0.5], [0.45, -0.22]]) { x.beginPath(); x.ellipse(tx * s, ty * s, s * 0.15, s * 0.19, tx * 0.6, 0, 7); x.fill(); }
  x.restore();
}

/**
 * A still picture under the game: baked once a size (key), then laid as the canvas's own CSS background, so the browser draws it,
 * not every frame. Until the picture is in, draw(ctx) copies it into the frame itself. release(): the game is over.
 */
export function backdrop(g) {
  let back = null, url = null;
  const drop = () => { if (url) { try { URL.revokeObjectURL(url); } catch {} url = null; } };
  return {
    /** The picture for this key (made by bake() when the key changes); draws it into the frame while the CSS one is not in yet. */
    draw(ctx, key, bake) {
      if (!back || back.key !== key) {
        const b = back = { key, c: bake(), css: false };
        try {
          b.c.toBlob?.((blob) => {
            if (back !== b || !blob || g.isStopped()) return;
            const u = URL.createObjectURL(blob);
            g.canvas.style.background = `url(${u}) 0 0 / 100% 100%`;
            drop(); url = u; b.css = true;
          });
        } catch {}
      }
      if (!back.css) ctx.drawImage(back.c, 0, 0, g.W, g.H);
      return back.c;
    },
    release: drop,
  };
}

/** The logo's letters, each baked once (a gradient, a dark outline, a soft shadow under it) so they can drop in and bob on their own. */
export function bakeLogo(lines, pal, W, slot, dpr) {
  const m = document.createElement('canvas').getContext('2d');
  const L = logoLayout(lines, W, slot.top, slot.bottom, (t, s) => { m.font = `900 ${s}px ${FONT}`; return m.measureText(t).width; });
  const letters = [];
  L.lines.forEach((ln, li) => {
    const fs = ln.size, pad = Math.ceil(fs * 0.24), gap = fs * 0.04;
    m.font = `900 ${fs}px ${FONT}`;
    const row = [...ln.t].map((ch, i) => {
      const w = m.measureText(ch).width;
      if (ch === ' ') return { w, space: true };
      const [c, x] = canvas(w + pad * 2, fs * 1.2 + pad * 2, dpr);
      x.font = `900 ${fs}px ${FONT}`; x.textAlign = 'center'; x.textBaseline = 'middle';
      const cx = w / 2 + pad, cy = fs * 0.6 + pad;
      const gr = x.createLinearGradient(0, cy - fs * 0.45, 0, cy + fs * 0.45);
      const [a, b, d] = pal.fill[(i + li) % pal.fill.length];
      gr.addColorStop(0, a); gr.addColorStop(0.5, b); gr.addColorStop(1, d);
      x.fillStyle = gr; x.fillText(ch, cx, cy);
      x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(255,255,255,.32)'; x.fillRect(0, 0, w + pad * 2, cy - fs * 0.1);
      x.globalCompositeOperation = 'destination-over';
      x.shadowColor = pal.shadow; x.shadowBlur = fs * 0.14; x.shadowOffsetY = fs * 0.08;
      x.lineJoin = 'round'; x.lineWidth = fs * 0.2; x.strokeStyle = pal.ink; x.strokeText(ch, cx, cy);
      return { c, w, h: fs * 1.2 + pad * 2, pad, y: ln.y, fs };
    });
    const total = row.reduce((s, l) => s + l.w, 0) + gap * (row.length - 1);
    let X = (W - total) / 2;
    for (const l of row) { l.x = X; X += l.w + gap; if (!l.space) letters.push(l); }
  });
  letters.forEach((l, i) => { l.i = i; });
  return { letters, size: L.size };
}
/** The logo at t seconds of the intro: letter by letter it drops in with a little bounce, then bobs and sways. */
export function drawLogo(ctx, logo, t, still = false) {
  for (const l of logo.letters) {
    const q = still ? 1 : clamp((t - 0.05 * l.i) / 0.42, 0, 1);
    if (!q) continue;
    const e = 1 + 2.4 * (q - 1) ** 3 + 1.4 * (q - 1) ** 2;
    const bob = still ? 0 : Math.sin(t * 2.2 - l.i * 0.6) * l.fs * 0.04, rot = still ? 0 : Math.sin(t * 1.6 - l.i * 0.5) * 0.045;
    ctx.save(); ctx.globalAlpha = Math.min(1, q * 3);
    ctx.translate(l.x + l.w / 2, l.y + bob - (1 - e) * l.fs * 0.8); ctx.rotate(rot); ctx.scale(0.4 + 0.6 * e, 0.4 + 0.6 * e);
    ctx.drawImage(l.c, -l.w / 2 - l.pad, -l.h / 2, l.w + l.pad * 2, l.h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}
export const LOGOS = {
  match3: { lines: ['КОТИКИ', 'В РЯД'], fill: [['#ffe07a', '#ff9f43', '#f0553b'], ['#ffd6ea', '#ff7ab0', '#e4578f']], ink: '#6b3418', shadow: 'rgba(90,40,10,.35)' },
  catch: { lines: ['РЫБНЫЙ', 'ДОЖДЬ'], fill: [['#e3f8ff', '#5fc6f2', '#2a86d6'], ['#fff1b8', '#ffc83d', '#f59a23']], ink: '#1d3d66', shadow: 'rgba(20,50,90,.35)' },
  laser: { lines: ['ЛАЗЕРНАЯ', 'ТОЧКА'], fill: [['#ffe1e1', '#ff5a5a', '#d61f3c'], ['#fff0f6', '#ff8ac0', '#e0457e']], ink: '#2a1030', shadow: 'rgba(255,60,80,.45)' },
};

// ---------------------------------------------------------------- sparks: one small pool a game
/** The sparks of a game: a few dozen at most (the oldest go first), each a short life (≤ 0.6 s). */
export const SPARKS_MAX = 48;
export function capped(list, max = SPARKS_MAX) { if (list.length > max) list.splice(0, list.length - max); return list; }
export function sparks() {
  let list = [];
  const add = (p) => { list.push({ life: 0, g: 0, drag: 0.9, rot: 0, s: 4, ...p }); capped(list); };
  return {
    get n() { return list.length; },
    /** n sparks flying out of (x, y) in `colors`; `up`: they go up more than down; `kind`: 'star' a four-point sparkle, 'dot', 'drop'. */
    burst(x, y, colors, n = 8, { speed = 160, max = 0.5, size = 4, kind = 'star', up = 0, g = 0 } = {}) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd(-0.3, 0.3), v = speed * rnd(0.6, 1.15);
        add({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up, max: max * rnd(0.75, 1), c: colors[i % colors.length], s: size * rnd(0.7, 1.2), kind, g, rot: a });
      }
    },
    /** A ring that grows from r0 to r1 and fades (d seconds). */
    ring(x, y, color, r0, r1, d = 0.4, w = 4) { add({ x, y, vx: 0, vy: 0, max: d, c: color, r0, r1, w, kind: 'ring', drag: 1 }); },
    /** A word that pops up, grows a little and fades: «×2!», «Плюх». */
    word(x, y, t, color, size = 30, d = 0.6) { add({ x, y, vx: 0, vy: -40, max: d, c: color, t, s: size, kind: 'word', drag: 1 }); },
    draw(ctx, dt) {
      if (!list.length) return;
      ctx.save();
      for (const p of list) {
        p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= p.drag; p.vy = p.vy * p.drag + p.g * dt;
        const k = p.life / p.max, a = 1 - k;
        if (a <= 0) continue;
        ctx.globalAlpha = a;
        if (p.kind === 'ring') {
          ctx.strokeStyle = p.c; ctx.lineWidth = Math.max(0.5, p.w * a);
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r0 + (p.r1 - p.r0) * (1 - (1 - k) ** 2), 0, 7); ctx.stroke();
        } else if (p.kind === 'word') {
          const s = k < 0.18 ? 0.6 + (k / 0.18) * 0.55 : 1.15 - Math.min(0.15, (k - 0.18) * 0.5);
          ctx.globalAlpha = k > 0.7 ? a / 0.3 : 1;
          ctx.font = `900 ${Math.round(p.s * s)}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
          ctx.lineWidth = Math.max(3, p.s * 0.22); ctx.strokeStyle = '#fff'; ctx.strokeText(p.t, p.x, p.y);
          ctx.fillStyle = p.c; ctx.fillText(p.t, p.x, p.y);
        } else if (p.kind === 'dot' || p.kind === 'drop') {
          ctx.fillStyle = p.c; ctx.beginPath();
          if (p.kind === 'drop') ctx.ellipse(p.x, p.y, p.s * 0.6, p.s, Math.atan2(p.vy, p.vx) + Math.PI / 2, 0, 7);
          else ctx.arc(p.x, p.y, p.s * (0.5 + 0.5 * a), 0, 7);
          ctx.fill();
        } else {
          const s = p.s * (0.6 + 0.4 * a);
          ctx.fillStyle = p.c; ctx.beginPath();
          for (let i = 0; i < 8; i++) { const q = (i / 8) * Math.PI * 2 + p.rot, r = i % 2 ? s * 0.32 : s; ctx.lineTo(p.x + Math.cos(q) * r, p.y + Math.sin(q) * r); }
          ctx.closePath(); ctx.fill();
        }
      }
      ctx.restore();
      list = list.filter((p) => p.life < p.max);
    },
  };
}

/** Dust in the light: n slow motes drifting up in a box (x0..x1, y0..y1), drawn as soft dots; still ones when calm(). */
export function motes(n, seed = 3) {
  const r = seeded(seed);
  return Array.from({ length: n }, () => ({ x: r(), y: r(), v: 0.012 + r() * 0.02, s: 0.8 + r() * 1.6, ph: r() * 6.3 }));
}
export function drawMotes(ctx, list, box, color, dt, now, still = false) {
  ctx.save(); ctx.fillStyle = color;
  const w = box.x1 - box.x0, h = box.y1 - box.y0;
  for (const m of list) {
    if (!still) { m.y -= m.v * dt; if (m.y < 0) { m.y = 1; m.x = Math.random(); } }
    ctx.globalAlpha = 0.25 + 0.35 * (still ? 0.5 : 0.5 + 0.5 * Math.sin(now / 900 + m.ph));
    ctx.beginPath(); ctx.arc(box.x0 + ((m.x * w + (still ? 0 : Math.sin(now / 1900 + m.ph) * 10)) % w + w) % w, box.y0 + m.y * h, m.s, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- «Котики в ряд»: a cosy room, the board on a wooden tray
/** The room round the board: a warm wall in soft stripes, light from a window off to the left, a baseboard, a wooden floor, a rug
 *  under the cat, a basket of yarn and a plant on the floor when there is room for them. `floor`: the floor's height. */
export function bakeRoom(W, H, floor, dpr, L = null) {
  const [c, x] = canvas(W, H, dpr), fy = H - floor;
  x.fillStyle = vgrad(x, 0, fy, [[0, '#fff3e3'], [0.55, '#ffe9d3'], [1, '#f9dcc0']]); x.fillRect(0, 0, W, fy);
  x.fillStyle = 'rgba(214,150,110,.07)'; for (let X = 6; X < W; X += 26) x.fillRect(X, 0, 11, fy); // wallpaper
  x.fillStyle = 'rgba(214,140,110,.09)';
  for (let Y = 30, r = 0; Y < fy - 20; Y += 46, r++) for (let X = (r % 2) * 13 + 12; X < W; X += 52) paw(x, X, Y, 4.5, (r % 2 ? 0.3 : -0.3));
  const beam = x.createLinearGradient(0, 0, W, H); // the window's light across the wall and the floor
  beam.addColorStop(0, 'rgba(255,255,255,.6)'); beam.addColorStop(0.5, 'rgba(255,240,210,.22)'); beam.addColorStop(1, 'rgba(255,240,210,0)');
  x.fillStyle = beam; x.beginPath(); x.moveTo(0, 0); x.lineTo(W * 0.5, 0); x.lineTo(W, H * 0.5); x.lineTo(W, H); x.lineTo(W * 0.45, H); x.lineTo(0, H * 0.3); x.fill();
  glow(x, W * 0.06, -30, Math.max(W, H) * 0.6, 'rgba(255,226,160,.5)');
  glow(x, W * 0.5, fy, W * 0.7, 'rgba(255,200,140,.18)'); // a warm lamp somewhere near the floor
  if (L) { // the tray's soft shadow on the wall
    x.fillStyle = 'rgba(120,70,30,.12)'; rr(x, L.x0 - 10, L.y0 - 2, L.bw + 20, L.bh + 24, 26); x.fill();
  }
  // the baseboard and the floor
  x.fillStyle = vgrad(x, fy, H, [[0, '#e7bf8f'], [1, '#c99564']]); x.fillRect(0, fy, W, floor);
  x.fillStyle = 'rgba(110,60,25,.16)';
  for (let Y = fy + 14, r = 0; Y < H; Y += 16, r++) { x.fillRect(0, Y, W, 1.5); for (let X = ((r * 53) % 97) - 40; X < W; X += 97) x.fillRect(X, Y - 14, 1.5, 14); }
  x.fillStyle = '#fff6ea'; x.fillRect(0, fy - 7, W, 7); x.fillStyle = 'rgba(150,95,50,.35)'; x.fillRect(0, fy, W, 2);
  glow(x, W * 0.5, fy + floor * 0.3, W * 0.5, 'rgba(255,244,220,.35)');
  // a round rug under the cat
  const ry = H - floor * 0.32;
  x.fillStyle = 'rgba(90,40,20,.15)'; x.beginPath(); x.ellipse(W / 2, ry + 4, Math.min(W * 0.38, 160), floor * 0.3, 0, 0, 7); x.fill();
  x.fillStyle = '#f7a9b8'; x.beginPath(); x.ellipse(W / 2, ry, Math.min(W * 0.38, 160), floor * 0.28, 0, 0, 7); x.fill();
  x.strokeStyle = '#fff3f0'; x.lineWidth = 2.5; x.setLineDash([6, 5]); x.beginPath(); x.ellipse(W / 2, ry, Math.min(W * 0.31, 130), floor * 0.2, 0, 0, 7); x.stroke(); x.setLineDash([]);
  if (W >= 340 && floor >= 80) {
    // a basket of yarn on the right, a plant in a pot on the left
    const bx = W - 52, by = H - floor * 0.5;
    x.fillStyle = 'rgba(90,40,20,.18)'; x.beginPath(); x.ellipse(bx, by + 18, 32, 6, 0, 0, 7); x.fill();
    for (const [dx, dy, cc] of [[-10, -6, '#ff7ab0'], [9, -8, '#5fa8ff'], [0, -14, '#ffc83d']]) {
      x.fillStyle = cc; x.beginPath(); x.arc(bx + dx, by + dy, 10, 0, 7); x.fill();
      x.strokeStyle = 'rgba(255,255,255,.45)'; x.lineWidth = 1.5; x.beginPath(); x.arc(bx + dx, by + dy, 6, 0.3, 2.6); x.stroke();
    }
    x.fillStyle = vgrad(x, by - 4, by + 18, [[0, '#d99a5b'], [1, '#a9672f']]); rr(x, bx - 26, by - 4, 52, 22, 7); x.fill();
    x.strokeStyle = 'rgba(90,45,15,.35)'; x.lineWidth = 1.2; for (let X = bx - 20; X < bx + 24; X += 8) { x.beginPath(); x.moveTo(X, by - 2); x.lineTo(X, by + 16); x.stroke(); }
    const px = 44, py = H - floor * 0.45;
    x.fillStyle = 'rgba(90,40,20,.18)'; x.beginPath(); x.ellipse(px, py + 20, 24, 5, 0, 0, 7); x.fill();
    x.fillStyle = '#5bb56b';
    for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) { x.save(); x.translate(px, py - 2); x.rotate(a); x.beginPath(); x.ellipse(0, -18, 7, 18, 0, 0, 7); x.fill(); x.restore(); }
    x.fillStyle = '#3f9a52'; x.save(); x.translate(px, py - 2); x.beginPath(); x.ellipse(0, -20, 5, 20, 0, 0, 7); x.fill(); x.restore();
    x.fillStyle = vgrad(x, py - 4, py + 20, [[0, '#f08a5d'], [1, '#c8603a']]); x.beginPath(); x.moveTo(px - 17, py - 4); x.lineTo(px + 17, py - 4); x.lineTo(px + 12, py + 20); x.lineTo(px - 12, py + 20); x.fill();
  }
  return c;
}
/** The board's tray: a warm wooden rim, a cream inside with the cells in a faint check so the rows read. Drawn at (L.x0-7, L.y0-7). */
export function bakeTray(L, cols, rows, dpr) {
  const pw = L.bw + 14, ph = L.bh + 14, [c, x] = canvas(pw, ph + 6, dpr);
  x.fillStyle = 'rgba(120,70,30,.22)'; rr(x, 0, 5, pw, ph, 22); x.fill();
  x.fillStyle = vgrad(x, 0, ph, [[0, '#f3c996'], [1, '#d99c5e']]); rr(x, 0, 0, pw, ph, 22); x.fill();
  x.strokeStyle = 'rgba(255,255,255,.55)'; x.lineWidth = 1.5; rr(x, 1.5, 1.5, pw - 3, ph - 3, 21); x.stroke();
  x.fillStyle = 'rgba(255,251,244,.96)'; rr(x, 5, 5, pw - 10, ph - 10, 18); x.fill();
  x.save(); rr(x, 5, 5, pw - 10, ph - 10, 18); x.clip();
  x.fillStyle = 'rgba(240,200,150,.2)';
  for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) if ((r + q) % 2) x.fillRect(7 + q * L.S, 7 + r * L.S, L.S, L.S);
  x.fillStyle = vgrad(x, 5, 30, [[0, 'rgba(160,100,50,.14)'], [1, 'rgba(160,100,50,0)']]); x.fillRect(5, 5, pw - 10, 25); // the rim's shade inside
  x.restore();
  return c;
}
/** A tray's rim that glows warm for a moment (a cascade, a ball of yarn): k 0..1. */
export function trayGlow(ctx, L, k, color = '#ffb347') {
  if (k <= 0) return;
  ctx.save(); ctx.globalAlpha = k;
  ctx.strokeStyle = color; ctx.lineWidth = 7; rr(ctx, L.x0 - 9, L.y0 - 9, L.bw + 18, L.bh + 18, 24); ctx.stroke();
  ctx.globalAlpha = k * 0.5; ctx.lineWidth = 14; rr(ctx, L.x0 - 12, L.y0 - 12, L.bw + 24, L.bh + 24, 28); ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- «Рыбный дождь»: a rainy sky over a pond, the cat on the jetty
/** Where the jetty and the water are (css px): the cat's head (at H-150, games.js) sits on the jetty's edge; the water under it. */
export const pondOf = (H) => ({ deck: H - 112, water: H - 80 });
export function bakePond(W, H, dpr) {
  const [c, x] = canvas(W, H, dpr), P = pondOf(H), r = seeded(11 + W);
  x.fillStyle = vgrad(x, 0, P.water, [[0, '#a9d8f5'], [0.45, '#cfeafa'], [0.85, '#eef6f6'], [1, '#fdf1df']]); x.fillRect(0, 0, W, P.water);
  glow(x, W * 0.82, H * 0.12, W * 0.55, 'rgba(255,250,225,.75)'); // the sun behind the rain
  // far hills and reeds at the water's edge
  x.fillStyle = 'rgba(120,175,150,.35)'; x.beginPath(); x.moveTo(0, P.deck - 28);
  for (let X = 0; X <= W; X += 20) x.lineTo(X, P.deck - 30 - Math.sin(X / 70) * 14 - Math.sin(X / 23) * 4);
  x.lineTo(W, P.deck); x.lineTo(0, P.deck); x.fill();
  x.fillStyle = 'rgba(95,150,120,.45)'; x.beginPath(); x.moveTo(0, P.deck - 10);
  for (let X = 0; X <= W; X += 16) x.lineTo(X, P.deck - 12 - Math.sin(X / 45 + 1) * 8);
  x.lineTo(W, P.deck); x.lineTo(0, P.deck); x.fill();
  x.strokeStyle = 'rgba(80,130,90,.6)'; x.lineWidth = 2; x.lineCap = 'round';
  for (let i = 0; i < 14; i++) { const X = r() * W, h = 14 + r() * 22; x.beginPath(); x.moveTo(X, P.deck); x.quadraticCurveTo(X + 3, P.deck - h * 0.6, X + (r() - 0.5) * 8, P.deck - h); x.stroke(); }
  // the water
  x.fillStyle = vgrad(x, P.deck, H, [[0, '#7cc3e6'], [0.5, '#4fa3d4'], [1, '#2f7fb8']]); x.fillRect(0, P.deck, W, H - P.deck);
  x.strokeStyle = 'rgba(255,255,255,.28)'; x.lineWidth = 1.5;
  for (let i = 0; i < 10; i++) { const X = r() * W, Y = P.water + 8 + r() * (H - P.water - 14), w = 14 + r() * 26; x.beginPath(); x.moveTo(X - w, Y); x.quadraticCurveTo(X, Y - 3, X + w, Y); x.stroke(); }
  // the jetty: planks across, posts into the water
  x.fillStyle = 'rgba(20,60,90,.25)'; x.fillRect(0, P.water, W, 8);
  for (let X = 18; X < W; X += 74) { x.fillStyle = '#7a4f2c'; x.fillRect(X, P.water - 2, 9, 22); x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(X, P.water + 18, 9, 2); }
  x.fillStyle = vgrad(x, P.deck, P.water, [[0, '#d9a26a'], [1, '#b27942']]); x.fillRect(0, P.deck, W, P.water - P.deck);
  x.fillStyle = 'rgba(90,50,20,.3)'; for (let X = -20; X < W; X += 58) x.fillRect(X + ((X * 7) % 13), P.deck, 2, P.water - P.deck);
  x.fillStyle = 'rgba(255,240,210,.55)'; x.fillRect(0, P.deck, W, 2.5);
  x.fillStyle = 'rgba(90,50,20,.35)'; x.fillRect(0, P.water - 3, W, 3);
  return c;
}
/** The slow sky: two or three soft clouds going by and thin raindrops (behind the food, lighter than it). */
export function pondSky(W, H, seed = 5) {
  const r = seeded(seed), P = pondOf(H);
  return {
    clouds: Array.from({ length: 3 }, (_, i) => ({ x: r() * W, y: 46 + i * H * 0.12 + r() * 30, s: 0.7 + r() * 0.5, v: 5 + r() * 6 })),
    rain: Array.from({ length: 26 }, () => ({ x: r() * W, y: r() * P.deck, v: 260 + r() * 160, l: 8 + r() * 10 })),
    rings: [],
  };
}
/** One cloud baked at its own size, so each frame it is copied pixel for pixel (no scaling). */
function cloud(s, dpr) {
  const [c, x] = canvas(Math.ceil(140 * s), Math.ceil(60 * s), dpr);
  x.scale(s, s); x.fillStyle = 'rgba(255,255,255,.7)';
  for (const [cx, cy, R] of [[40, 38, 20], [66, 28, 26], [96, 36, 20], [116, 42, 13], [24, 44, 12]]) { x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); }
  x.fillRect(24, 40, 96, 16);
  return c;
}
export function drawPondSky(ctx, sky, W, H, dt, still = false) {
  const P = pondOf(H), dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  for (const c of sky.clouds) {
    if (!still) { c.x += c.v * dt; if (c.x > W + 20) c.x = -150 * c.s; }
    c.img ||= cloud(c.s, dpr);
    ctx.drawImage(c.img, Math.round(c.x * dpr) / dpr, Math.round(c.y * dpr) / dpr, c.img.width / dpr, c.img.height / dpr);
  }
  ctx.save(); ctx.strokeStyle = 'rgba(70,130,190,.28)'; ctx.lineWidth = 1.5; ctx.beginPath();
  for (const d of sky.rain) {
    if (!still) { d.y += d.v * dt; d.x -= d.v * dt * 0.12; if (d.y > P.deck) { if (sky.rings.length < 10) sky.rings.push({ x: d.x, y: P.water + 6 + Math.random() * (H - P.water - 12), t: 0 }); d.y = -d.l; d.x = Math.random() * (W + 40); } }
    ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.l * 0.12, d.y - d.l);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 1.2;
  for (const g of sky.rings) { g.t += dt; const k = g.t / 0.7; ctx.globalAlpha = Math.max(0, 1 - k); ctx.beginPath(); ctx.ellipse(g.x, g.y, 3 + k * 12, 1 + k * 3.5, 0, 0, 7); ctx.stroke(); }
  sky.rings = sky.rings.filter((g) => g.t < 0.7);
  ctx.restore();
}

// ---------------------------------------------------------------- «Лазерная точка»: a dusky room, a lamp in the corner
/** The evening room: a deep violet wall, a window with the last of the sunset, a floor lamp's warm pool of light, a dark wooden
 *  floor (the FLOOR band of games.js), a soft circle on the floor where the cat peeks out. */
export function bakeDusk(W, H, floor, dpr) {
  const [c, x] = canvas(W, H, dpr), fy = H - floor, r = seeded(17 + W);
  x.fillStyle = vgrad(x, 0, fy, [[0, '#231f3d'], [0.6, '#352a4f'], [1, '#4a3558']]); x.fillRect(0, 0, W, fy);
  x.fillStyle = 'rgba(255,255,255,.025)'; for (let X = 8; X < W; X += 30) x.fillRect(X, 0, 12, fy);
  // the window at the top right: the sky going from rose to night, two stars, a roof line
  const ww = Math.min(W * 0.34, 140), wh = ww * 1.15, wx = W - ww - 22, wy = 64;
  x.fillStyle = vgrad(x, wy, wy + wh, [[0, '#2e3a78'], [0.6, '#8c5a8e'], [1, '#f29a7a']]); rr(x, wx, wy, ww, wh, 8); x.fill();
  x.fillStyle = '#fff6d8'; for (let i = 0; i < 5; i++) { x.globalAlpha = 0.5 + r() * 0.5; x.beginPath(); x.arc(wx + 10 + r() * (ww - 20), wy + 8 + r() * wh * 0.4, 1 + r(), 0, 7); x.fill(); }
  x.globalAlpha = 1; x.fillStyle = '#fff2c8'; x.beginPath(); x.arc(wx + ww * 0.3, wy + wh * 0.25, ww * 0.09, 0, 7); x.fill();
  x.fillStyle = '#2a2140'; x.beginPath(); x.moveTo(wx, wy + wh); for (let X = 0; X <= ww; X += ww / 6) x.lineTo(wx + X, wy + wh - 10 - ((X * 13) % 17)); x.lineTo(wx + ww, wy + wh); x.fill();
  x.strokeStyle = '#1a1530'; x.lineWidth = 5; rr(x, wx, wy, ww, wh, 8); x.stroke();
  x.lineWidth = 3; x.beginPath(); x.moveTo(wx + ww / 2, wy); x.lineTo(wx + ww / 2, wy + wh); x.moveTo(wx, wy + wh / 2); x.lineTo(wx + ww, wy + wh / 2); x.stroke();
  x.fillStyle = '#5a4470'; x.fillRect(wx - 8, wy + wh, ww + 16, 7);
  glow(x, wx + ww / 2, wy + wh, ww * 1.1, 'rgba(242,154,122,.16)');
  // the lamp on the left: a shade on a stand, its warm pool on the wall and the floor
  const lx = Math.max(34, W * 0.12), ly = fy - Math.min(H * 0.36, 250);
  glow(x, lx, ly + 20, Math.max(W, H) * 0.5, 'rgba(255,190,110,.2)');
  glow(x, lx + W * 0.1, fy + floor * 0.25, W * 0.55, 'rgba(255,190,110,.18)');
  x.fillStyle = '#17122a'; x.fillRect(lx - 2, ly + 20, 4, fy - ly - 14); x.beginPath(); x.ellipse(lx, fy + 6, 20, 5, 0, 0, 7); x.fill();
  x.fillStyle = vgrad(x, ly - 16, ly + 22, [[0, '#ffe3a8'], [1, '#f5a95b']]); x.beginPath(); x.moveTo(lx - 14, ly - 16); x.lineTo(lx + 14, ly - 16); x.lineTo(lx + 26, ly + 22); x.lineTo(lx - 26, ly + 22); x.fill();
  glow(x, lx, ly + 24, 40, 'rgba(255,230,170,.55)');
  // the floor
  x.fillStyle = vgrad(x, fy, H, [[0, '#5a3d3a'], [1, '#3a2630']]); x.fillRect(0, fy, W, floor);
  x.fillStyle = 'rgba(0,0,0,.22)'; for (let Y = fy + 16, k = 0; Y < H; Y += 18, k++) { x.fillRect(0, Y, W, 1.5); for (let X = ((k * 41) % 90) - 30; X < W; X += 90) x.fillRect(X, Y - 16, 1.5, 16); }
  x.fillStyle = '#2a1f3a'; x.fillRect(0, fy - 6, W, 6); x.fillStyle = 'rgba(255,200,140,.18)'; x.fillRect(0, fy, W, 1.5);
  glow(x, lx + W * 0.1, fy + 10, W * 0.5, 'rgba(255,190,110,.14)');
  glow(x, W / 2, H - 20, Math.min(W * 0.45, 170), 'rgba(255,230,200,.14)');
  return c;
}
/** The dot's glow, baked once: drawn scaled with 'lighter', it is the red light on the wall (no gradient made every frame). */
let dotGlow = null;
export function laserGlow(dpr) {
  if (dotGlow) return dotGlow;
  const [c, x] = canvas(96, 96, dpr);
  const gr = x.createRadialGradient(48, 48, 0, 48, 48, 48);
  gr.addColorStop(0, 'rgba(255,60,60,.95)'); gr.addColorStop(0.25, 'rgba(255,40,40,.5)'); gr.addColorStop(0.6, 'rgba(255,30,60,.14)'); gr.addColorStop(1, 'rgba(255,30,60,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 96, 96);
  return (dotGlow = c);
}
/** The shell's HUD and ✕ over a dark scene: light, with a soft shadow (their own elements, inline: the shell's CSS stays). */
export function lightHud(g, on = true) {
  for (const el of [g.hudL, g.hudR]) if (el) { el.style.color = on ? '#fff3e6' : ''; el.style.textShadow = on ? '0 1px 4px rgba(0,0,0,.6)' : ''; }
  const x = g.canvas.parentElement?.querySelector('.game-close');
  if (x) { x.style.color = on ? '#fff' : ''; x.style.background = on ? 'rgba(255,255,255,.16)' : ''; }
}

export { EMOJI };
