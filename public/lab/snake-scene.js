// «Кошачий паровозик»: the look round the rules (public/lab/snake.js draws the board and the train, this the rest). Each room
// is a scene of its own and the time of day goes on with them: the kitchen in the morning sun, the living room at midday, the
// garden golden in the afternoon, the roof at sunset going into night. What stays still is baked into a canvas once a room and
// a size (the backdrop, the light on the floor, the glow of the open edges); what moves is a few dozen cheap dots at most
// (dust in the sunbeam, leaves, stars). The pure bits (which scene, the iris between rooms, how big the logo is, the intro's
// path) are tested in node: test/lab-snake.test.js.

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif';
export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';

/** A room's scene: its light, the colour of its text over the backdrop, the glow of its open edges, what drifts in it. */
export const SCENES = {
  kitchen: { time: 'morning', ink: '#6b4a2f', count: '#8a5a33', portal: [255, 170, 80], drift: 'dust', n: 14 },
  living: { time: 'midday', ink: '#4d4f6e', count: '#3f5f8f', portal: [110, 160, 255], drift: 'dust', n: 12 },
  garden: { time: 'afternoon', ink: '#3d5a28', count: '#3d5a28', portal: [255, 205, 60], drift: 'leaves', n: 14 },
  roof: { time: 'dusk', ink: '#fff3e0', count: '#ffe2b8', portal: [190, 160, 255], drift: 'stars', n: 22, hud: '#fff8ee', dark: true },
};
export const sceneOf = (id) => SCENES[id] || SCENES.kitchen;
const rgba = ([r, g, b], a) => `rgba(${r},${g},${b},${a})`;

/** Between rooms the screen closes round her like an iris and opens on the new room. `pause`: seconds left of the rules' pause
 *  (phase 'room'); `since`: ms since the last opening (a new room, the start). 1: all open, 0: shut. */
export const IRIS_CLOSE = 0.3, IRIS_OPEN = 420;
export function irisAt(phase, pause, since) {
  if (phase === 'room' && pause < IRIS_CLOSE) { const p = clamp(pause / IRIS_CLOSE, 0, 1); return p * p; }
  if (since >= 0 && since < IRIS_OPEN) { const p = since / IRIS_OPEN; return 1 - (1 - p) ** 3; }
  return 1;
}

/** The name as a logo fitted between `top` and `bottom` (the 3-2-1 and its card sit under it): two lines, the second bigger,
 *  when there is height for it, else one line. `measure(text, size)` is a text's width at a font size. */
export const LOGO = ['КОШАЧИЙ', 'ПАРОВОЗИК'];
export function logoLayout(W, top, bottom, measure) {
  const h = Math.max(0, bottom - top), maxW = W - 28;
  const two = Math.min(64, h / 2, maxW / measure(LOGO[1], 1), maxW / (0.72 * measure(LOGO[0], 1)));
  const one = Math.min(40, h / 1.3, maxW / measure(LOGO.join(' '), 1));
  if (two >= one * 1.25) {
    const a = two * 0.72, y0 = top + (h - 2 * two) / 2;
    return { height: 2 * two, lines: [{ t: LOGO[0], size: Math.floor(a), y: y0 + a * 0.62 }, { t: LOGO[1], size: Math.floor(two), y: y0 + a * 1.05 + two * 0.62 }] };
  }
  return { height: 1.3 * one, lines: [{ t: LOGO.join(' '), size: Math.floor(one), y: top + h / 2 }] };
}

/** The intro's winding path: where along it (x) it is, and which way it leans there. */
export function paradeAt(x, W, y0, amp) {
  const k = (Math.PI * 2 * 1.1) / W, y = y0 + amp * Math.sin(x * k + 0.6);
  return { x, y, a: Math.atan(amp * k * Math.cos(x * k + 0.6)) };
}

// ---------------------------------------------------------------- baked pictures
function canvas(w, h, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
  const x = c.getContext('2d'); x.scale(dpr, dpr);
  return [c, x];
}
const seeded = (seed) => () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
function vgrad(x, y0, y1, stops) { const gr = x.createLinearGradient(0, y0, 0, y1); for (const [o, c] of stops) gr.addColorStop(o, c); return gr; }
function glow(x, cx, cy, r, c0, c1 = 'rgba(255,255,255,0)') { const gr = x.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, c0); gr.addColorStop(1, c1); x.fillStyle = gr; x.fillRect(cx - r, cy - r, r * 2, r * 2); }
function emoji(x, e, cx, cy, size) { x.save(); x.font = `${Math.round(size)}px ${EMOJI}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#000'; x.fillText(e, cx, cy); x.restore(); }
function flower(x, cx, cy, r, petal, mid = '#ffd43b') {
  x.fillStyle = petal;
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; x.beginPath(); x.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, r * 0.75, 0, 7); x.fill(); }
  x.fillStyle = mid; x.beginPath(); x.arc(cx, cy, r * 0.6, 0, 7); x.fill();
}

/** The whole screen round the board of a room, baked once a room and a size: the wall or the sky, its light, a soft shadow under
 *  the board, and the bottom band the basket stands on (a kitchen counter, the sofa, a flower bed, the town under the roof). */
export function bakeBackdrop(kit, W, H, L, id, dpr) {
  const { roundRect } = kit;
  const [c, x] = canvas(W, H, dpr), yb = H - L.band, rnd = seeded(7 + W * 3 + H);
  const bx = L.x0, by = L.y0, bw = L.bw, bh = L.bh;
  if (id === 'kitchen') {
    x.fillStyle = vgrad(x, 0, H, [[0, '#fff5e6'], [0.6, '#ffead2'], [1, '#ffdcb8']]); x.fillRect(0, 0, W, H);
    glow(x, W * 0.08, -20, W * 0.95, 'rgba(255,225,150,.55)');
    x.strokeStyle = 'rgba(190,140,95,.1)'; x.lineWidth = 1; // the tiles over the counter
    for (let y = by + bh + 14, r = 0; y < yb - 4; y += 14, r++) for (let q = (r % 2) * -13; q < W; q += 26) { roundRect(x, q + 1, y, 24, 12, 3); x.stroke(); }
  } else if (id === 'living') {
    x.fillStyle = vgrad(x, 0, H, [[0, '#f1ecff'], [0.55, '#fbeee6'], [1, '#f7dfd2']]); x.fillRect(0, 0, W, H);
    x.fillStyle = 'rgba(255,255,255,.35)'; for (let q = 6; q < W; q += 22) x.fillRect(q, 0, 8, yb); // the wallpaper
    glow(x, W / 2, -40, W * 0.9, 'rgba(255,255,255,.7)');
  } else if (id === 'garden') {
    x.fillStyle = vgrad(x, 0, H, [[0, '#bfe4ff'], [0.35, '#e6f3da'], [0.75, '#fff0c4'], [1, '#ffe2a0']]); x.fillRect(0, 0, W, H);
    glow(x, W * 0.92, 10, W * 0.8, 'rgba(255,205,110,.55)');
    x.fillStyle = 'rgba(255,255,255,.75)'; // a cloud, between the HUD and the board's line
    for (const [cx, cy, k] of [[W * 0.4, 56, 0.75]]) { for (const [dx, dy, r] of [[0, 0, 12], [13, -5, 14], [27, 0, 11], [13, 4, 12]]) { x.beginPath(); x.arc(cx + dx * k, cy + dy * k, r * k, 0, 7); x.fill(); } }
  } else {
    x.fillStyle = vgrad(x, 0, yb, [[0, '#1d1f4d'], [0.35, '#3b2d6a'], [0.7, '#8c4a7c'], [0.92, '#ee8a5e'], [1, '#ffb46b']]); x.fillRect(0, 0, W, H);
    for (let i = 0; i < 40; i++) { const sx = rnd() * W, sy = rnd() * yb * 0.6; x.fillStyle = `rgba(255,255,240,${0.15 + rnd() * 0.35})`; x.fillRect(sx, sy, 1.4, 1.4); }
    const mx = W * 0.5, my = 30, mr = clamp(W * 0.03, 9, 13); // the moon, between the score and the clock
    glow(x, mx, my, mr * 4, 'rgba(255,240,200,.35)', 'rgba(255,240,200,0)');
    x.fillStyle = '#fff4d6'; x.beginPath(); x.arc(mx, my, mr, 0, 7); x.fill();
    x.fillStyle = 'rgba(210,190,160,.35)'; x.beginPath(); x.arc(mx - mr * 0.3, my - mr * 0.2, mr * 0.25, 0, 7); x.fill(); x.beginPath(); x.arc(mx + mr * 0.35, my + mr * 0.3, mr * 0.18, 0, 7); x.fill();
  }
  // a soft shadow under the board: it lies on the floor, not on the screen
  x.save(); x.shadowColor = id === 'roof' ? 'rgba(10,5,30,.45)' : 'rgba(90,55,25,.22)'; x.shadowBlur = 22; x.shadowOffsetY = 8;
  x.fillStyle = id === 'roof' ? '#5a3a5e' : 'rgba(255,255,255,.9)'; roundRect(x, bx + 4, by + 4, bw - 8, bh - 8, 14); x.fill(); x.restore();
  // the band at the bottom
  const band = L.band, mid = yb + band * 0.5;
  if (id === 'kitchen') {
    x.fillStyle = vgrad(x, yb, H, [[0, '#dcaa78'], [1, '#b98152']]); x.fillRect(0, yb, W, band);
    x.fillStyle = 'rgba(120,70,30,.12)'; for (let i = 0; i < 9; i++) { const y = yb + 14 + rnd() * (band - 18); x.fillRect(0, y, W, 1.5); }
    x.fillStyle = '#f4dcb8'; x.fillRect(0, yb - 3, W, 9); x.fillStyle = 'rgba(120,70,30,.22)'; x.fillRect(0, yb + 6, W, 3);
    emoji(x, '🫖', W * 0.1 + 6, yb - band * 0.02 - 16, clamp(band * 0.42, 26, 44));
    emoji(x, '🥐', W * 0.9 - 6, yb + band * 0.3, clamp(band * 0.34, 22, 36));
  } else if (id === 'living') {
    const back = yb - band * 0.1, seat = yb + band * 0.5;
    x.fillStyle = '#6f9acb'; roundRect(x, -10, back, W + 20, band * 0.75, 18); x.fill();
    const k = W < 360 ? 3 : 4, cw = (W - 44) / k; // the cushions
    for (let i = 0; i < k; i++) { x.fillStyle = i % 2 ? '#8cb6e2' : '#86b0de'; roundRect(x, 22 + i * cw + 3, back + 6, cw - 6, band * 0.52, 14); x.fill(); x.fillStyle = 'rgba(255,255,255,.18)'; roundRect(x, 22 + i * cw + 10, back + 10, cw - 20, band * 0.14, 8); x.fill(); }
    x.fillStyle = vgrad(x, seat, H, [[0, '#7aa6d6'], [1, '#5b86b8']]); roundRect(x, -10, seat, W + 20, H - seat + 20, 16); x.fill();
    x.fillStyle = '#5a86b9'; roundRect(x, -14, back - 4, 32, H - back + 10, 14); x.fill(); roundRect(x, W - 18, back - 4, 32, H - back + 10, 14); x.fill();
    x.fillStyle = 'rgba(255,255,255,.14)'; x.fillRect(0, seat + 3, W, 3);
  } else if (id === 'garden') {
    x.fillStyle = '#9fd77a'; x.beginPath(); x.moveTo(0, H); x.lineTo(0, yb + 6);
    for (let q = 0; q <= W + 30; q += 30) x.quadraticCurveTo(q + 15, yb - 10 + (q / 30 % 2) * 6, q + 30, yb + 6);
    x.lineTo(W, H); x.closePath(); x.fill();
    x.fillStyle = vgrad(x, yb + 10, H, [[0, 'rgba(70,140,50,0)'], [1, 'rgba(70,140,50,.45)']]); x.fillRect(0, yb + 10, W, band);
    const bx0 = W / 2 - 18; // flowers, not where the basket stands
    for (let i = 0; i < 26; i++) { const fx = rnd() * W, fy = yb + 8 + rnd() * (band - 14); if (Math.abs(fx - bx0) < 80 && Math.abs(fy - mid) < band * 0.42) continue; flower(x, fx, fy, 2.6 + rnd() * 1.6, ['#ff8fab', '#fff', '#ffd6e0', '#c9b6ff'][i % 4]); }
    emoji(x, '🌻', W * 0.08 + 4, yb + band * 0.2, clamp(band * 0.4, 24, 42));
  } else {
    x.fillStyle = '#4b2d4a'; x.fillRect(0, yb - 4, W, 8); x.fillStyle = 'rgba(255,190,140,.35)'; x.fillRect(0, yb - 4, W, 2); // the gutter
    for (const [k, col, hi] of [[0.55, '#5a3f6e', 0.6], [0.2, '#2e2347', 1]]) { // the town below, two rows of roofs
      let q = -10;
      while (q < W) {
        const w = 26 + rnd() * 34, h = band * (0.28 + rnd() * 0.3) * hi + band * k * 0.4, top = H - h;
        x.fillStyle = col; x.fillRect(q, top, w, h);
        x.beginPath(); x.moveTo(q - 3, top); x.lineTo(q + w / 2, top - 10 - rnd() * 8); x.lineTo(q + w + 3, top); x.closePath(); x.fill();
        if (rnd() < 0.4) x.fillRect(q + w * 0.7, top - 16, 5, 12);
        x.fillStyle = hi === 1 ? 'rgba(255,207,122,.9)' : 'rgba(255,207,122,.45)';
        for (let wy = top + 6; wy < H - 6; wy += 12) for (let wx = q + 5; wx < q + w - 6; wx += 10) if (rnd() < 0.35) x.fillRect(wx, wy, 4, 5);
        q += w + 2 + rnd() * 6;
      }
    }
  }
  return c;
}

/** The light of the time of day over a room's floor (baked into the floor itself, under its things): the low morning sun
 *  through the kitchen window, a rug in the living room, the golden afternoon, the dusk on the roof. */
export function lightFloor(x, kit, id, bw, bh, S) {
  const { roundRect } = kit;
  x.save();
  if (id === 'kitchen') {
    x.fillStyle = 'rgba(255,244,210,.34)';
    x.beginPath(); x.moveTo(-bw * 0.1, 0); x.lineTo(bw * 0.35, 0); x.lineTo(bw * 0.95, bh); x.lineTo(bw * 0.45, bh); x.closePath(); x.fill();
    x.fillStyle = 'rgba(255,250,235,.22)';
    x.beginPath(); x.moveTo(bw * 0.42, 0); x.lineTo(bw * 0.55, 0); x.lineTo(bw * 1.15, bh); x.lineTo(bw * 1.02, bh); x.closePath(); x.fill();
  } else if (id === 'living') {
    const m = S * 1.1;
    x.fillStyle = 'rgba(214,120,110,.16)'; roundRect(x, m, m * 1.6, bw - m * 2, bh - m * 3.2, S * 0.6); x.fill();
    x.strokeStyle = 'rgba(190,95,85,.22)'; x.lineWidth = 2; roundRect(x, m + S * 0.3, m * 1.6 + S * 0.3, bw - m * 2 - S * 0.6, bh - m * 3.2 - S * 0.6, S * 0.45); x.stroke();
    x.setLineDash([3, 5]); roundRect(x, m + S * 0.55, m * 1.6 + S * 0.55, bw - m * 2 - S * 1.1, bh - m * 3.2 - S * 1.1, S * 0.35); x.stroke();
    glow(x, bw / 2, -bh * 0.1, bh * 0.8, 'rgba(255,255,255,.28)');
  } else if (id === 'garden') {
    glow(x, bw * 1.05, -bh * 0.05, bh * 0.95, 'rgba(255,215,120,.32)', 'rgba(255,215,120,0)');
    const r = seeded(11);
    x.globalAlpha = 0.5;
    for (let i = 0; i < 18; i++) flower(x, r() * bw, r() * bh, 1.8, ['#fff', '#ffd6e0', '#fff3b0'][i % 3], '#ffe066');
  } else {
    x.fillStyle = vgrad(x, 0, bh, [[0, 'rgba(50,35,120,.26)'], [0.6, 'rgba(120,60,130,.12)'], [1, 'rgba(255,140,80,.16)']]); x.fillRect(0, 0, bw, bh);
  }
  x.restore();
}

/** The glow over the open edges: soft light going out of the board on every side, in the room's colour (it pulses). */
export function bakePortal(L, pad, id, dpr) {
  const [c, x] = canvas(L.bw + pad * 2, L.bh + pad * 2, dpr), col = sceneOf(id).portal;
  x.translate(pad, pad);
  const strip = (x0, y0, x1, y1, rx, ry, rw, rh) => { const gr = x.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, rgba(col, 0.55)); gr.addColorStop(1, rgba(col, 0)); x.fillStyle = gr; x.fillRect(rx, ry, rw, rh); };
  strip(0, 0, -pad, 0, -pad, 0, pad, L.bh);
  strip(L.bw, 0, L.bw + pad, 0, L.bw, 0, pad, L.bh);
  strip(0, 0, 0, -pad, 0, -pad, L.bw, pad);
  strip(0, L.bh, 0, L.bh + pad, 0, L.bh, L.bw, pad);
  x.strokeStyle = rgba(col, 0.6); x.lineWidth = 2; x.strokeRect(-1, -1, L.bw + 2, L.bh + 2);
  return c;
}

/** Arrows out over each edge, gliding outward and back: one can pass. */
export function drawChevrons(ctx, L, pad, id, now, rows, cols) {
  const col = sceneOf(id).portal, a = Math.min(pad * 0.36, L.S * 0.2);
  ctx.save(); ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const one = (x, y, rot, i) => {
    const p = (now / 900 + i * 0.37) % 1, o = pad * (0.22 + 0.36 * p);
    ctx.globalAlpha = 0.9 * Math.sin(p * Math.PI);
    ctx.strokeStyle = rgba(col, 1);
    ctx.save(); ctx.translate(x + Math.cos(rot) * o, y + Math.sin(rot) * o); ctx.rotate(rot);
    ctx.beginPath(); ctx.moveTo(-a * 0.45, -a); ctx.lineTo(a * 0.45, 0); ctx.lineTo(-a * 0.45, a); ctx.stroke();
    ctx.restore();
  };
  let i = 0;
  for (const r of rows) { const y = L.y0 + (r + 0.5) * L.S; one(L.x0, y, Math.PI, i++); one(L.x0 + L.bw, y, 0, i++); }
  for (const q of cols) { const x = L.x0 + (q + 0.5) * L.S; one(x, L.y0, -Math.PI / 2, i++); one(x, L.y0 + L.bh, Math.PI / 2, i++); }
  ctx.restore();
}

// ---------------------------------------------------------------- what drifts: a few dozen dots at most
/** The room's drifting things: dust in the light, leaves on the wind, stars over the roof (outside the board only). */
export function makeDrift(id, W, H, L, pad) {
  const sc = sceneOf(id), out = [];
  for (let i = 0; i < sc.n; i++) {
    if (sc.drift === 'stars') {
      const top = L.y0 - pad - 24, side = i % 4 === 3 && L.x0 - pad > 6;
      out.push({ x: side ? (i % 8 === 3 ? Math.random() * (L.x0 - pad) : W - Math.random() * (L.x0 - pad)) : Math.random() * W, y: side ? L.y0 + Math.random() * L.bh : 4 + Math.random() * Math.max(10, top - 4), s: 0.8 + Math.random() * 1.4, ph: Math.random() * 7, v: 0.8 + Math.random() * 1.6 });
    } else if (sc.drift === 'leaves') {
      out.push({ x: Math.random() * W, y: Math.random() * H, vx: 14 + Math.random() * 16, vy: 18 + Math.random() * 14, s: 4 + Math.random() * 3, ph: Math.random() * 7, rot: Math.random() * 7, c: ['#8cc665', '#f4a259', '#e9c46a', '#ff8fab'][i % 4] });
    } else {
      out.push({ x: Math.random() * W, y: Math.random() * H, vx: (Math.random() - 0.5) * 6, vy: -4 - Math.random() * 6, s: 1 + Math.random() * 1.3, ph: Math.random() * 7 });
    }
  }
  return out;
}
export function drawDrift(ctx, list, id, W, H, dt, now) {
  const kind = sceneOf(id).drift;
  ctx.save();
  for (const p of list) {
    if (kind === 'stars') {
      const tw = 0.5 + 0.5 * Math.sin(now / 1000 * p.v + p.ph);
      ctx.globalAlpha = 0.25 + 0.7 * tw; ctx.fillStyle = '#fffbe8';
      const r = p.s * (0.7 + 0.5 * tw);
      ctx.beginPath(); ctx.moveTo(p.x, p.y - r * 2); ctx.lineTo(p.x + r * 0.5, p.y); ctx.lineTo(p.x, p.y + r * 2); ctx.lineTo(p.x - r * 0.5, p.y); ctx.closePath(); ctx.fill();
      ctx.fillRect(p.x - r * 1.6, p.y - 0.4, r * 3.2, 0.8);
      continue;
    }
    p.x += (p.vx + (kind === 'leaves' ? Math.sin(now / 700 + p.ph) * 18 : Math.sin(now / 1500 + p.ph) * 3)) * dt; p.y += p.vy * dt;
    if (p.y > H + 10) { p.y = -10; p.x = Math.random() * W; } if (p.y < -10) { p.y = H + 5; p.x = Math.random() * W; }
    if (p.x > W + 10) p.x = -10; if (p.x < -10) p.x = W + 10;
    if (kind === 'leaves') {
      ctx.globalAlpha = 0.55; ctx.fillStyle = p.c;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot + Math.sin(now / 500 + p.ph) * 0.8); ctx.scale(1, 0.5 + 0.5 * Math.abs(Math.sin(now / 600 + p.ph)));
      ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * 0.45, 0, 0, 7); ctx.fill(); ctx.restore();
    } else {
      ctx.globalAlpha = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(now / 800 + p.ph)); ctx.fillStyle = '#fff8e0';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.s, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}

/** A heart. */
export function heart(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.moveTo(x, y + s * 0.4);
  ctx.bezierCurveTo(x - s * 1.1, y - s * 0.3, x - s * 0.5, y - s * 1.05, x, y - s * 0.45);
  ctx.bezierCurveTo(x + s * 0.5, y - s * 1.05, x + s * 1.1, y - s * 0.3, x, y + s * 0.4);
  ctx.fill();
}

/** The screen shut round (cx, cy) but for a circle of the open part k (0: shut). */
export function drawIris(ctx, W, H, cx, cy, k, dark) {
  if (k >= 1) return;
  const R = Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy)) * k;
  ctx.save(); ctx.fillStyle = dark ? '#160f2e' : '#3a2a4a';
  ctx.beginPath(); ctx.rect(0, 0, W, H); if (R > 0.5) ctx.arc(cx, cy, R, 0, Math.PI * 2, true); ctx.fill('evenodd');
  if (R > 0.5) { ctx.strokeStyle = 'rgba(255,220,160,.55)'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke(); }
  ctx.restore();
}

// ---------------------------------------------------------------- the intro: the logo over the 3-2-1, the train under its card
/** The name, baked: a warm gradient, a white and a dark outline, a soft shadow. */
export function bakeLogo(W, lay, dpr) {
  const pad = 14, top = Math.min(...lay.lines.map((l) => l.y - l.size * 0.7)) - pad, bot = Math.max(...lay.lines.map((l) => l.y + l.size * 0.6)) + pad;
  const [c, x] = canvas(W, bot - top, dpr);
  x.translate(0, -top); x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  for (const l of lay.lines) {
    x.font = `900 ${l.size}px ${FONT}`;
    const fit = Math.min(1, (W - 28) / x.measureText(l.t).width);
    x.save(); x.translate(W / 2, l.y); x.scale(fit, fit);
    x.save(); x.shadowColor = 'rgba(120,45,20,.35)'; x.shadowBlur = l.size * 0.25; x.shadowOffsetY = l.size * 0.1;
    x.lineWidth = l.size * 0.26; x.strokeStyle = '#5a1f0c'; x.strokeText(l.t, 0, 0); x.restore();
    x.lineWidth = l.size * 0.12; x.strokeStyle = '#fff'; x.strokeText(l.t, 0, 0);
    const gr = x.createLinearGradient(0, -l.size * 0.5, 0, l.size * 0.45);
    gr.addColorStop(0, '#ffd23f'); gr.addColorStop(0.5, '#ff7a1f'); gr.addColorStop(1, '#e23d76');
    x.fillStyle = gr; x.fillText(l.t, 0, 0);
    x.save(); x.globalCompositeOperation = 'source-atop'; x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(-W, -l.size * 0.5, W * 2, l.size * 0.22); x.restore();
    x.restore();
  }
  return { c, top, h: bot - top };
}

/** The intro's scene without what moves: a morning sky, hills and the road the train winds along. */
export function bakeIntro(W, H, y0, amp, dpr) {
  const [c, x] = canvas(W, H, dpr), rnd = seeded(3 + W);
  x.fillStyle = vgrad(x, 0, H, [[0, '#ffe3cf'], [0.45, '#fff3e2'], [0.75, '#dff2ff'], [1, '#cdebd0']]); x.fillRect(0, 0, W, H);
  glow(x, W * 0.82, H * 0.12, W * 0.7, 'rgba(255,214,140,.6)', 'rgba(255,214,140,0)');
  const hill = (base, a, ph, col) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, H); for (let q = 0; q <= W; q += 8) x.lineTo(q, base + a * Math.sin(q / W * Math.PI * 2 * 0.8 + ph)); x.lineTo(W, H); x.closePath(); x.fill(); };
  hill(y0 - amp - 40, 16, 1.2, '#cfe9b8');
  hill(y0 - amp - 8, 12, 3.1, '#b3dd93');
  x.lineCap = 'round'; x.lineJoin = 'round';
  const road = (w, col) => { x.strokeStyle = col; x.lineWidth = w; x.beginPath(); for (let q = -10; q <= W + 10; q += 6) { const p = paradeAt(q, W, y0, amp); q < 0 ? x.moveTo(p.x, p.y + 4) : x.lineTo(p.x, p.y + 4); } x.stroke(); };
  road(30, '#e6cfa6'); road(24, '#fff1d6');
  x.fillStyle = 'rgba(200,160,110,.5)'; for (let q = 8; q < W; q += 22) { const p = paradeAt(q, W, y0, amp); x.beginPath(); x.arc(p.x, p.y + 4, 1.6, 0, 7); x.fill(); }
  for (let i = 0; i < 30; i++) { const fx = rnd() * W, fy = y0 + amp + 24 + rnd() * Math.max(10, H - y0 - amp - 30); flower(x, fx, fy, 2.4 + rnd() * 1.8, ['#ff8fab', '#fff', '#c9b6ff', '#ffd6e0'][i % 4]); }
  for (let i = 0; i < 8; i++) { const fx = rnd() * W, p = paradeAt(fx, W, y0, amp), fy = p.y - 26 - rnd() * 24; if (fy > y0 - amp - 40) flower(x, fx, fy, 2.2, '#fff'); }
  return c;
}
