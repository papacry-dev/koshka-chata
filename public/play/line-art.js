// «Одной лапкой»: the look of public/play/line.js. A night sky over the roofs seen from a window sill, the stars of the figure,
// the thread, the title. Static layers are baked once per size and stage (bakeSky, bakeStars, bakeLogo); a frame draws the
// sky in one drawImage, a few twinkles, the figure and the sparks. The sky changes as the figures grow (STAGES: dusk, night,
// deep night with the Milky Way, the northern lights), and every figure done stays in it as a small constellation (addMemo).

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/** A canvas of w × h CSS pixels at dpr, its context scaled. */
export function offscreen(w, h, dpr) {
  const c = typeof OffscreenCanvas !== 'undefined' && false ? null : document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  return [c, x];
}
/** A seeded random for the baked pictures: the same sky every time. */
function rand(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function tint(hex, k, a = 1) {
  const n = parseInt(hex.slice(1), 16), f = (v) => clamp(Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k), 0, 255);
  return `rgba(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)},${a})`;
}

/** The skies, by how far the round has gone (stageOf): colours top to the roofs, the roofs, what else is up there. */
export const STAGES = [
  { id: 'dusk', name: 'Сумерки', sky: ['#2b2660', '#5a3f86', '#c96f9a', '#f2a07e'], roof: '#2a1d3f', win: '#ffcf7a', moon: 0.55, stars: 70 },
  { id: 'night', name: 'Ночь', sky: ['#0e1638', '#1b2a62', '#34488f', '#4d5fa3'], roof: '#0f1430', win: '#ffd98a', moon: 1, stars: 130 },
  { id: 'milky', name: 'Глубокая ночь', sky: ['#060a1e', '#0f1840', '#1e2a66', '#2c3a7a'], roof: '#080b22', win: '#ffd27a', moon: 1, stars: 170, milky: true },
  { id: 'aurora', name: 'Северное сияние', sky: ['#04101f', '#0b2238', '#14405a', '#1f5a6e'], roof: '#06121f', win: '#ffe08f', moon: 0.8, stars: 150, aurora: true },
];
/** The k-th figure's sky: dusk for the first three, night to the 7th, the Milky Way to the 11th, then the northern lights. */
export const stageOf = (k) => (k < 3 ? 0 : k < 7 ? 1 : k < 11 ? 2 : 3);

/** The sky of a stage for a layout { W, H, roofY, sillY, moon: { x, y, r } }: gradient, stars, the moon, the roofs with lit windows, the sill. */
export function bakeSky(L, st, dpr) {
  const { W, H } = L, [c, x] = offscreen(W, H, dpr), r = rand(7 + W * 3 + H);
  const gr = x.createLinearGradient(0, 0, 0, L.roofY);
  st.sky.forEach((col, i) => gr.addColorStop(i / (st.sky.length - 1), col));
  x.fillStyle = gr; x.fillRect(0, 0, W, H);
  if (st.milky) { // a soft band across, with dust of small stars in it
    x.save(); x.translate(W * 0.5, H * 0.4); x.rotate(-0.55);
    const band = x.createLinearGradient(0, -H * 0.12, 0, H * 0.12);
    band.addColorStop(0, 'rgba(160,170,255,0)'); band.addColorStop(0.5, 'rgba(190,190,255,.16)'); band.addColorStop(1, 'rgba(160,170,255,0)');
    x.fillStyle = band; x.fillRect(-H, -H * 0.12, H * 2, H * 0.24);
    for (let i = 0; i < 260; i++) { const u = (r() - 0.5) * H * 2, v = (r() + r() + r() - 1.5) * H * 0.07; x.fillStyle = `rgba(230,230,255,${0.15 + r() * 0.35})`; x.fillRect(u, v, 1.1, 1.1); }
    x.restore();
  }
  if (st.aurora) { // curtains of green and violet light, wide soft strokes
    x.save(); x.globalCompositeOperation = 'lighter'; x.lineCap = 'round';
    const bands = [['rgba(80,255,170,', 0.22, 0.2], ['rgba(120,200,255,', 0.3, 0.14], ['rgba(190,120,255,', 0.16, 0.1]];
    bands.forEach(([col, y0, a], i) => {
      for (let w = 60; w > 6; w -= 14) {
        x.strokeStyle = `${col}${a * (w < 20 ? 1.4 : 0.5)})`; x.lineWidth = w;
        x.beginPath(); x.moveTo(-20, H * y0 + 30);
        x.bezierCurveTo(W * 0.3, H * (y0 - 0.1) + i * 20, W * 0.6, H * (y0 + 0.12), W + 20, H * (y0 - 0.04));
        x.stroke();
      }
    });
    x.restore();
  }
  for (let i = 0; i < st.stars; i++) { // the far stars: small, some a little bigger, bluish and warm
    const sx = r() * W, sy = r() * L.roofY * 0.98, big = r() < 0.12, a = 0.25 + r() * 0.6;
    x.fillStyle = r() < 0.2 ? `rgba(255,225,190,${a})` : `rgba(215,228,255,${a})`;
    x.beginPath(); x.arc(sx, sy, big ? 1.5 : 0.8 + r() * 0.5, 0, TAU); x.fill();
  }
  // the moon: a crescent with a glow
  const { x: mx, y: my, r: mr } = L.moon; // the layout puts it where no label and no star of the figure goes
  const glow = x.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 3.2);
  glow.addColorStop(0, `rgba(255,240,200,${0.22 * st.moon})`); glow.addColorStop(1, 'rgba(255,240,200,0)');
  x.fillStyle = glow; x.beginPath(); x.arc(mx, my, mr * 3.2, 0, TAU); x.fill();
  const [mc, mx2] = offscreen(mr * 2 + 4, mr * 2 + 4, dpr);
  mx2.fillStyle = '#fff3cf'; mx2.beginPath(); mx2.arc(mr + 2, mr + 2, mr, 0, TAU); mx2.fill();
  mx2.globalCompositeOperation = 'destination-out'; mx2.beginPath(); mx2.arc(mr + 2 + mr * 0.55, mr + 2 - mr * 0.3, mr * 0.88, 0, TAU); mx2.fill();
  x.globalAlpha = 0.5 + 0.5 * st.moon; x.drawImage(mc, mx - mr - 2, my - mr - 2, mr * 2 + 4, mr * 2 + 4); x.globalAlpha = 1;
  // the roofs: a row of houses of different heights, chimneys, a few warm windows, a cat on one of the roofs
  x.fillStyle = st.roof;
  let hx = -10;
  const roofs = [];
  while (hx < W + 10) {
    const w = 46 + r() * 60, h = 22 + r() * 46, top = L.roofY - h;
    roofs.push({ hx, w, top });
    x.beginPath(); x.moveTo(hx, L.sillY); x.lineTo(hx, top + 10); x.lineTo(hx + w * 0.5, top - 8 - r() * 10); x.lineTo(hx + w, top + 10); x.lineTo(hx + w, L.sillY); x.fill();
    if (r() < 0.6) x.fillRect(hx + w * (0.15 + r() * 0.2), top - 12, 7, 18);
    hx += w - 2;
  }
  for (const f of roofs) for (let i = 0; i < 3; i++) if (r() < 0.45) {
    const wx = f.hx + 8 + r() * (f.w - 22), wy = f.top + 16 + r() * 24;
    if (wy > L.sillY - 8) continue;
    x.fillStyle = tint(st.win, 0, 0.35); x.fillRect(wx - 2, wy - 2, 12, 14);
    x.fillStyle = st.win; x.fillRect(wx, wy, 8, 10);
    x.fillStyle = st.roof; x.fillRect(wx + 3.5, wy, 1, 10); x.fillRect(wx, wy + 4.5, 8, 1);
  }
  const cr = roofs[Math.min(roofs.length - 1, 1 + Math.floor(r() * Math.max(1, roofs.length - 2)))]; // a small cat sitting on a ridge, looking up
  if (cr) catSilhouette(x, cr.hx + cr.w * 0.5, cr.top - 10, 9, st.roof);
  // the sill: a warm plank across with a lit edge
  const sg = x.createLinearGradient(0, L.sillY, 0, H);
  sg.addColorStop(0, '#8a5a3c'); sg.addColorStop(0.18, '#6e4430'); sg.addColorStop(1, '#3f2519');
  x.fillStyle = sg; x.fillRect(0, L.sillY, W, H - L.sillY);
  x.fillStyle = 'rgba(255,200,140,.45)'; x.fillRect(0, L.sillY, W, 2);
  x.fillStyle = 'rgba(0,0,0,.18)';
  for (let i = 1; i < 4; i++) x.fillRect(0, L.sillY + 10 + i * ((H - L.sillY) / 4), W, 1);
  c.stage = st.id;
  return c;
}
/** A sitting cat in one colour (the one on a roof, a constellation's memory): ears, a head, a body, a tail. */
export function catSilhouette(x, cx, by, s, color) {
  x.save(); x.fillStyle = color;
  x.beginPath(); x.ellipse(cx, by - s * 0.9, s * 0.75, s * 0.95, 0, 0, TAU); x.fill();
  x.beginPath(); x.arc(cx, by - s * 2.05, s * 0.55, 0, TAU); x.fill();
  for (const k of [-1, 1]) { x.beginPath(); x.moveTo(cx + k * s * 0.5, by - s * 2.2); x.lineTo(cx + k * s * 0.45, by - s * 2.85); x.lineTo(cx + k * s * 0.1, by - s * 2.45); x.fill(); }
  x.lineWidth = s * 0.28; x.lineCap = 'round'; x.strokeStyle = color;
  x.beginPath(); x.moveTo(cx + s * 0.6, by - s * 0.2); x.quadraticCurveTo(cx + s * 1.7, by - s * 0.3, cx + s * 1.5, by - s * 1.4); x.stroke();
  x.restore();
}

/** A figure done, kept in the sky: small, faint, at (cx, cy), `s` across. Drawn once into the baked sky. */
export function addMemo(sky, dpr, fig, cx, cy, s) {
  const x = sky.getContext('2d');
  x.save(); x.setTransform(dpr, 0, 0, dpr, 0, 0);
  x.globalAlpha = 0.5; x.strokeStyle = 'rgba(255,214,140,.7)'; x.lineWidth = 1; x.lineCap = 'round';
  const P = (p) => [cx + (p[0] - 0.5) * s, cy + (p[1] - 0.5) * s];
  x.beginPath();
  for (const [a, b] of fig.edges) { const pa = P(fig.pts[a]), pb = P(fig.pts[b]); x.moveTo(pa[0], pa[1]); x.lineTo(pb[0], pb[1]); }
  x.stroke();
  x.globalAlpha = 0.3; x.beginPath(); // the rest of its picture, fainter
  for (const r of fig.rest || []) { const pa = P([r[0], r[1]]), pb = P([r[2], r[3]]); x.moveTo(pa[0], pa[1]); x.lineTo(pb[0], pb[1]); }
  x.stroke();
  x.globalAlpha = 0.9; x.fillStyle = '#fff2c8';
  for (const p of fig.pts) { const [px, py] = P(p); x.beginPath(); x.arc(px, py, 1.4, 0, TAU); x.fill(); }
  x.restore();
}

/** The star of a dot, baked: a soft glow and a four-pointed sparkle. Colours by state. */
export const STAR_COLORS = { idle: ['#d6e6ff', '#8fb2ff'], lit: ['#fff1c2', '#ffb54a'], hint: ['#fffbe0', '#ffe066'], bad: ['#ffd6dc', '#ff6b81'], end: ['#ffffff', '#ffc25e'] };
export function bakeStars(R, dpr) {
  const out = {}, S = R * 4;
  for (const [k, [core, glow]] of Object.entries(STAR_COLORS)) {
    const [c, x] = offscreen(S, S, dpr), m = S / 2;
    const g = x.createRadialGradient(m, m, 0, m, m, m);
    g.addColorStop(0, tint(glow, 0.2, 0.75)); g.addColorStop(0.35, tint(glow, 0, 0.28)); g.addColorStop(1, tint(glow, 0, 0));
    x.fillStyle = g; x.fillRect(0, 0, S, S);
    x.fillStyle = core; x.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI / 2, rr = i % 2 ? R * 0.3 : R * 1.05; x.lineTo(m + Math.cos(a) * rr, m + Math.sin(a) * rr); }
    x.closePath(); x.fill();
    x.fillStyle = '#fff'; x.beginPath(); x.arc(m, m, R * 0.38, 0, TAU); x.fill();
    c.S = S;
    out[k] = c;
  }
  return out;
}

/** The title: «ОДНОЙ ЛАПКОЙ» in two lines of warm starlight with a thread of stars under it, fitted into w × h. */
export function bakeLogo(w, h, dpr) {
  const lines = ['ОДНОЙ', 'ЛАПКОЙ'], font = (px) => `900 ${px}px ${FONT}`;
  const [, probe] = offscreen(1, 1, 1);
  probe.font = font(100);
  const wide = Math.max(...lines.map((t) => probe.measureText(t).width));
  const px = Math.max(18, Math.floor(Math.min(((w - 30) / wide) * 100, h / 2.7, 74)));
  const lh = px * 1.02, pad = Math.ceil(px * 0.32), cw = Math.ceil(w), ch = Math.ceil(lh * 2 + pad * 2 + px * 0.35);
  const [c, x] = offscreen(cw, ch, dpr);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.font = font(px);
  const ys = [pad + lh * 0.5, pad + lh * 1.5];
  const gr = x.createLinearGradient(0, ys[0] - px * 0.5, 0, ys[1] + px * 0.5);
  gr.addColorStop(0, '#fff6c9'); gr.addColorStop(0.45, '#ffc869'); gr.addColorStop(1, '#ff8fb8');
  x.save(); x.shadowColor = 'rgba(255,190,110,.55)'; x.shadowBlur = px * 0.35; // a glow, once: it is a baked picture
  x.strokeStyle = '#231a4d'; x.lineWidth = Math.max(4, px * 0.2); lines.forEach((t, k) => x.strokeText(t, cw / 2, ys[k]));
  x.restore();
  x.strokeStyle = '#231a4d'; x.lineWidth = Math.max(4, px * 0.2); lines.forEach((t, k) => x.strokeText(t, cw / 2, ys[k]));
  x.strokeStyle = '#fff8e6'; x.lineWidth = Math.max(2, px * 0.07); lines.forEach((t, k) => x.strokeText(t, cw / 2, ys[k]));
  x.fillStyle = gr; lines.forEach((t, k) => x.fillText(t, cw / 2, ys[k]));
  x.save(); x.globalCompositeOperation = 'source-atop';
  x.fillStyle = 'rgba(255,255,255,.3)'; for (const y of ys) x.fillRect(0, y - px * 0.5, cw, px * 0.36);
  x.restore();
  // a thread of five stars under the second line, a paw print at its end
  const tw = probe.measureText(lines[1]).width * (px / 100), y0 = ys[1] + px * 0.66, xs = [0, 0.22, 0.5, 0.78, 1].map((t) => cw / 2 - tw / 2 + t * tw);
  const yy = [0.05, -0.1, 0.08, -0.06, 0.04].map((v) => y0 + v * px);
  x.strokeStyle = '#ffcf70'; x.lineWidth = Math.max(1.5, px * 0.05); x.lineCap = 'round';
  x.beginPath(); xs.forEach((sx, i) => (i ? x.lineTo(sx, yy[i]) : x.moveTo(sx, yy[i]))); x.stroke();
  xs.forEach((sx, i) => sparkleAt(x, sx, yy[i], px * (i === 4 ? 0.13 : 0.1), i === 4 ? '#fff' : '#ffe9a8'));
  c.w = cw; c.h = ch;
  return c;
}
export function sparkleAt(x, cx, cy, s, color) {
  x.fillStyle = color; x.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU - Math.PI / 2, r = i % 2 ? s * 0.32 : s; x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
  x.closePath(); x.fill();
}

/** The near stars that twinkle (drawn each frame, a handful): where they are for this layout. */
export function makeTwinkles(L, n = 22) {
  const r = rand(11 + L.W);
  return Array.from({ length: n }, () => ({ x: r() * L.W, y: 20 + r() * (L.roofY - 60), s: 1.2 + r() * 1.6, f: 0.6 + r() * 1.6, p: r() * TAU }));
}
export function drawTwinkles(ctx, tw, now) {
  ctx.save(); ctx.fillStyle = '#eef4ff';
  for (const t of tw) {
    const a = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(now / 1000 * t.f * 2 + t.p)) ** 3;
    ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(t.x, t.y, t.s * (0.7 + a * 0.5), 0, TAU); ctx.fill();
    if (a > 0.85) { ctx.fillRect(t.x - t.s * 2.4, t.y - 0.5, t.s * 4.8, 1); ctx.fillRect(t.x - 0.5, t.y - t.s * 2.4, 1, t.s * 4.8); }
  }
  ctx.restore();
}
/** Now and then a star falls across the sky: { x, y, vx, vy, t0, d }. */
export function drawMeteor(ctx, m, now) {
  const q = (now - m.t0) / m.d;
  if (q < 0 || q > 1) return q <= 1;
  const x = m.x + m.vx * q, y = m.y + m.vy * q, a = Math.sin(q * Math.PI);
  const g = ctx.createLinearGradient(x, y, x - m.vx * 0.25, y - m.vy * 0.25);
  g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.save(); ctx.strokeStyle = g; ctx.lineWidth = 2; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - m.vx * 0.25, y - m.vy * 0.25); ctx.stroke(); ctx.restore();
  return true;
}

/** A round glass button on the sill: «шаг назад» (kind 'undo') or «заново» ('restart'); glow 0..1 asks for it. */
export function drawButton(ctx, b, kind, glow, pressed) {
  const { x, y, r } = b;
  ctx.save();
  if (glow > 0) { ctx.globalAlpha = glow * 0.6; ctx.fillStyle = '#ffd36b'; ctx.beginPath(); ctx.arc(x, y, r + 6 + glow * 4, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
  ctx.fillStyle = pressed ? 'rgba(255,255,255,.38)' : 'rgba(255,255,255,.2)'; ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#fff'; ctx.fillStyle = '#fff'; ctx.lineWidth = Math.max(2.5, r * 0.13); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const s = r * 0.46;
  if (kind === 'undo') { // an arrow curving back to the left
    ctx.beginPath(); ctx.arc(x + s * 0.1, y + s * 0.15, s * 0.8, -Math.PI * 0.95, Math.PI * 0.45); ctx.stroke();
    const ax = x + s * 0.1 - s * 0.8, ay = y + s * 0.1;
    ctx.beginPath(); ctx.moveTo(ax - s * 0.42, ay - s * 0.35); ctx.lineTo(ax, ay + s * 0.12); ctx.lineTo(ax + s * 0.42, ay - s * 0.3); ctx.stroke();
  } else { // a circle of arrow: all over again
    ctx.beginPath(); ctx.arc(x, y, s * 0.85, -Math.PI * 0.35, Math.PI * 1.45); ctx.stroke();
    const a = -Math.PI * 0.35, ax = x + Math.cos(a) * s * 0.85, ay = y + Math.sin(a) * s * 0.85;
    ctx.beginPath(); ctx.moveTo(ax - s * 0.5, ay - s * 0.12); ctx.lineTo(ax + s * 0.05, ay + s * 0.02); ctx.lineTo(ax - s * 0.05, ay + s * 0.55); ctx.stroke();
  }
  ctx.restore();
}

/** A label over the figure, on a dark rounded glass: text centred at (cx, cy). */
export function drawPill(ctx, cx, cy, text, { px = 15, color = '#fff', bg = 'rgba(12,14,44,.55)', alpha = 1 } = {}) {
  ctx.save(); ctx.globalAlpha = alpha; ctx.font = `800 ${px}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const w = ctx.measureText(text).width + px * 1.4, h = px * 1.8;
  ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(cx - w / 2, cy - h / 2, w, h, h / 2) : ctx.rect(cx - w / 2, cy - h / 2, w, h); ctx.fill();
  ctx.fillStyle = color; ctx.fillText(text, cx, cy + 1);
  ctx.restore();
}
