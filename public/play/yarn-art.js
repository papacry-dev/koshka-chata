// «Клубочки»: the look. A cosy room (a wall with a window and a shelf, a wooden floor), a knitted plaid on the floor with the
// board's cells, balls of yarn, the woollen threads, the knitted pattern a solved board turns into, the title. Every board
// size is another time of day in the window, another plaid and a new thing on the shelf (sceneFor). The room and the plaid
// are baked into offscreen canvases once per size and scene; a frame copies them. No filters and no blur in a frame.

/** The wool of the pairs: c its colour, d darker (the outline), l lighter (the twist and the cells it lies on); fur: the
 *  kitten that comes out of a joined pair (pet.js catHeadSVG look). Nine, all far apart at a glance. */
export const YARNS = [
  { id: 'red', c: '#e84a4a', d: '#a72a30', l: '#ffb3ad', fur: { fur: '#f39a4c', pattern: 'tabby', eyes: '#7cc45a', ears: 'normal', coat: 'short', nose: '#f59aab' } },
  { id: 'blue', c: '#3b82e6', d: '#1f4f9e', l: '#b2d1ff', fur: { fur: '#9a9a9a', pattern: 'solid', eyes: '#f2c230', ears: 'fold', coat: 'short', nose: '#3b2b2b' } },
  { id: 'green', c: '#35b15c', d: '#1d7a3b', l: '#b4ebc3', fur: { fur: '#2e2a2b', pattern: 'solid', eyes: '#7cc45a', ears: 'normal', coat: 'short', nose: '#3b2b2b' } },
  { id: 'yellow', c: '#f5c518', d: '#b78b00', l: '#fff0a8', fur: { fur: '#f7f3ee', pattern: 'solid', eyes: '#5aa9e6', ears: 'normal', coat: 'fluffy', nose: '#f59aab' } },
  { id: 'purple', c: '#9b59d6', d: '#64309a', l: '#dcc2f7', fur: { fur: '#7a4a2e', pattern: 'pointed', eyes: '#5aa9e6', ears: 'big', coat: 'short', nose: '#3b2b2b' } },
  { id: 'orange', c: '#fb8c2a', d: '#b85a0a', l: '#ffd1a6', fur: { fur: '#f7f3ee', pattern: 'calico', eyes: '#f2c230', ears: 'normal', coat: 'short', nose: '#f59aab' } },
  { id: 'pink', c: '#f065a6', d: '#a8306b', l: '#ffc4df', fur: { fur: '#d8b48a', pattern: 'solid', eyes: '#7cc45a', ears: 'normal', coat: 'fluffy', nose: '#f59aab' } },
  { id: 'teal', c: '#18b7b0', d: '#0b7873', l: '#a9ece8', fur: { fur: '#4a4a52', pattern: 'tuxedo', eyes: '#f2c230', ears: 'normal', coat: 'short', nose: '#f59aab' } },
  { id: 'brown', c: '#9a6536', d: '#623c1b', l: '#e3c3a0', fur: { fur: '#c98a4b', pattern: 'tabby', eyes: '#5aa9e6', ears: 'fold', coat: 'short', nose: '#f59aab' } },
];

/** A scene a board size: the sky in the window, the wall, the plaid (hem and cells), the floor; after the 8×8 comes again
 *  it turns its plaid each board. shelf: how many things stand on the shelf. */
const SCENES = {
  5: { id: 'утро', sky: ['#bfe4ff', '#ffe9d2'], sun: '#fff1a8', wall: ['#fff6ea', '#fbe6d0'], paper: '#f6dcc2', floor: ['#d9a877', '#c48f5e'], lamp: 0 },
  6: { id: 'день', sky: ['#86ccff', '#dcf2ff'], sun: '#ffe27a', clouds: true, wall: ['#f4fbf3', '#e3f1e2'], paper: '#d5ead3', floor: ['#d4a070', '#bd8857'], lamp: 0 },
  7: { id: 'закат', sky: ['#ff8d6e', '#ffd29e'], sun: '#ff6f43', wall: ['#fff0e6', '#f8dccb'], paper: '#f1cdb6', floor: ['#c99363', '#b07b4d'], lamp: 0.15 },
  8: { id: 'ночь', sky: ['#1f2a63', '#4a59a2'], moon: true, stars: 9, wall: ['#efe8f6', '#dcd2ea'], paper: '#cfc2e2', floor: ['#b98457', '#9d6d44'], lamp: 0.35 },
};
export const PLAIDS = [
  { id: 'терракота', hem: '#e8936b', dark: '#c46d48', cell: ['#fff7ee', '#fdebd9'], seam: '#efc7a6' },
  { id: 'горчица', hem: '#e6ab45', dark: '#bf8621', cell: ['#fffaee', '#fdf0d2'], seam: '#efd29a' },
  { id: 'шалфей', hem: '#85b492', dark: '#5c8e6d', cell: ['#f8fcf4', '#ecf5e4'], seam: '#c6dcc5' },
  { id: 'деним', hem: '#7fa3db', dark: '#5879b8', cell: ['#f7f9ff', '#e9effc'], seam: '#c6d3ef' },
  { id: 'роза', hem: '#e48ca3', dark: '#c0627e', cell: ['#fff6f7', '#ffe9ee'], seam: '#f1c3cf' },
];
const SIZE_PLAID = { 5: 0, 6: 1, 7: 2, 8: 3 };

/** The scene of a board: of its size, the plaid turning each board once the sizes are over; `k` boards solved before it. */
export function sceneFor(n, k = 0) {
  const s = SCENES[n] || SCENES[8];
  const extra = n >= 8 ? Math.max(0, k - 6) : 0;
  return { ...s, n, key: `${n}:${extra}`, plaid: PLAIDS[(SIZE_PLAID[n] ?? 3) + extra] || PLAIDS[((SIZE_PLAID[n] ?? 3) + extra) % PLAIDS.length], shelf: Math.min(4, Math.floor(n - 4)) };
}

// ---------------------------------------------------------------- pieces
export function rr(x, px, py, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  x.beginPath();
  x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath();
}
export function offscreen(w, h, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  return [c, x];
}
/** A colour lighter (k > 0) or darker (k < 0), with an alpha. */
export function tint(hex, k, a = 1) {
  const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgba(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)},${a})`;
}
/** A small random of a seed, for the baked pictures (the same picture every bake). */
function rnd(seed) { let a = seed >>> 0 || 1; return () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 4294967296; }; }

/** The window: between the score and the clock of the HUD, from under them down to the shelf. */
export function windowBox(L) {
  const w = Math.round(Math.max(60, Math.min(170, L.W - 250))), y = 8, h = Math.max(30, L.y0 - L.hem - L.bar - 26);
  return { x: Math.round(L.W / 2 - w / 2), y, w, h };
}

/** The room behind everything: the wall with its wallpaper, the window, the shelf with things, the floor. */
export function bakeRoom(L, sc, dpr) {
  const { W, H } = L, [c, x] = offscreen(W, H, dpr), r = rnd(sc.n * 31);
  const floorY = L.floorY;
  let g = x.createLinearGradient(0, 0, 0, floorY);
  g.addColorStop(0, sc.wall[0]); g.addColorStop(1, sc.wall[1]);
  x.fillStyle = g; x.fillRect(0, 0, W, floorY);
  // wallpaper: rows of little sprigs
  x.fillStyle = sc.paper;
  for (let y = 18, row = 0; y < floorY - 10; y += 34, row++) for (let px = (row % 2) * 22 + 8; px < W; px += 44) {
    x.beginPath(); x.ellipse(px, y, 2.2, 4.2, 0.5, 0, 7); x.fill();
    x.beginPath(); x.ellipse(px + 5, y + 2, 2.2, 4.2, -0.5, 0, 7); x.fill();
  }
  // the window
  const wb = windowBox(L);
  x.fillStyle = '#fffdf8'; rr(x, wb.x - 6, wb.y - 6, wb.w + 12, wb.h + 12, 10); x.fill();
  x.strokeStyle = 'rgba(120,80,50,.18)'; x.lineWidth = 2; x.stroke();
  x.save(); rr(x, wb.x, wb.y, wb.w, wb.h, 6); x.clip();
  g = x.createLinearGradient(0, wb.y, 0, wb.y + wb.h); g.addColorStop(0, sc.sky[0]); g.addColorStop(1, sc.sky[1]);
  x.fillStyle = g; x.fillRect(wb.x, wb.y, wb.w, wb.h);
  if (sc.moon) { x.fillStyle = '#fff6c9'; x.beginPath(); x.arc(wb.x + wb.w * 0.72, wb.y + wb.h * 0.35, Math.min(14, wb.h * 0.2), 0, 7); x.fill(); x.fillStyle = sc.sky[0]; x.beginPath(); x.arc(wb.x + wb.w * 0.72 + 6, wb.y + wb.h * 0.35 - 4, Math.min(12, wb.h * 0.17), 0, 7); x.fill(); }
  else { x.fillStyle = sc.sun; x.beginPath(); x.arc(wb.x + wb.w * 0.28, wb.y + wb.h * (sc.id === 'закат' ? 0.8 : 0.38), Math.min(16, wb.h * 0.22), 0, 7); x.fill(); }
  for (let s = 0; s < (sc.stars || 0); s++) { x.fillStyle = 'rgba(255,255,255,.85)'; x.fillRect(wb.x + r() * wb.w, wb.y + r() * wb.h * 0.8, 1.6, 1.6); }
  // the far roofs
  x.fillStyle = sc.moon ? 'rgba(20,24,60,.55)' : 'rgba(120,90,110,.18)';
  for (let px = wb.x - 4; px < wb.x + wb.w; px += 26) { const h = 8 + r() * 14; x.fillRect(px, wb.y + wb.h - h, 22, h); }
  x.restore();
  x.strokeStyle = '#fffdf8'; x.lineWidth = 4; x.beginPath(); x.moveTo(wb.x + wb.w / 2, wb.y); x.lineTo(wb.x + wb.w / 2, wb.y + wb.h); x.moveTo(wb.x, wb.y + wb.h * 0.45); x.lineTo(wb.x + wb.w, wb.y + wb.h * 0.45); x.stroke();
  // curtains
  for (const s of [-1, 1]) {
    const cx = s < 0 ? wb.x - 8 : wb.x + wb.w + 8;
    g = x.createLinearGradient(cx - 12, 0, cx + 12, 0); g.addColorStop(0, tint(sc.plaid.hem, 0.2)); g.addColorStop(0.5, tint(sc.plaid.hem, 0.45)); g.addColorStop(1, tint(sc.plaid.hem, 0.15));
    x.fillStyle = g; x.beginPath(); x.moveTo(cx - 12, wb.y - 10); x.lineTo(cx + 12, wb.y - 10); x.quadraticCurveTo(cx + s * 4, wb.y + wb.h * 0.6, cx + s * 10 + 2, wb.y + wb.h + 8); x.lineTo(cx - s * 10, wb.y + wb.h + 8); x.quadraticCurveTo(cx - s * 14, wb.y + wb.h * 0.5, cx - 12, wb.y - 10); x.fill();
  }
  // the lamp's glow at night, baked
  if (sc.lamp) {
    g = x.createRadialGradient(W * 0.12, floorY * 0.4, 4, W * 0.12, floorY * 0.4, W * 0.7);
    g.addColorStop(0, `rgba(255,214,140,${sc.lamp})`); g.addColorStop(1, 'rgba(255,214,140,0)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  }
  // the floor: boards
  g = x.createLinearGradient(0, floorY, 0, H); g.addColorStop(0, sc.floor[0]); g.addColorStop(1, sc.floor[1]);
  x.fillStyle = g; x.fillRect(0, floorY, W, H - floorY);
  x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(0, floorY, W, 5);
  x.strokeStyle = 'rgba(80,45,20,.16)'; x.lineWidth = 1.5;
  for (let y = floorY + 22, row = 0; y < H; y += 24, row++) {
    x.beginPath(); x.moveTo(0, y); x.lineTo(W, y); x.stroke();
    for (let px = (row * 57) % 110; px < W; px += 110) { x.beginPath(); x.moveTo(px, y - 24); x.lineTo(px, y); x.stroke(); }
  }
  // a skirting board
  x.fillStyle = tint(sc.wall[1], -0.12); x.fillRect(0, floorY - 8, W, 8);
  // a round braided rug where the cat and the kittens sit, rings of the plaid's colours
  const ry = H - L.floor * 0.36, rx = W * 0.5, rw = W * 0.49, rh = Math.min(L.floor * 0.34, 90);
  x.fillStyle = 'rgba(60,30,10,.16)'; x.beginPath(); x.ellipse(rx, ry + 5, rw, rh, 0, 0, 7); x.fill();
  const rings = [sc.plaid.dark, tint(sc.plaid.hem, 0.25), sc.plaid.cell[1], sc.plaid.hem, tint(sc.plaid.hem, 0.5), sc.plaid.dark, sc.plaid.cell[0]];
  rings.forEach((col, k) => {
    const q = 1 - k / rings.length;
    x.fillStyle = col; x.beginPath(); x.ellipse(rx, ry, rw * q, rh * q, 0, 0, 7); x.fill();
    x.strokeStyle = tint(col, -0.18, 0.6); x.lineWidth = 1.5; x.setLineDash([4, 3]);
    x.beginPath(); x.ellipse(rx, ry, rw * q - 3, rh * q - 2, 0, 0, 7); x.stroke(); x.setLineDash([]);
  });
  return c;
}

/** The knitted plaid under the board: a hem with a fringe, the cells light and knitted, the seams stitched. */
export function bakePlaid(L, sc, dpr) {
  const { n, S, hem } = L, pl = sc.plaid, w = L.bw + 2 * hem, h = w + 10, [c, x] = offscreen(w, h, dpr);
  // a soft shadow under the plaid (baked)
  x.fillStyle = 'rgba(60,30,10,.18)'; rr(x, 3, 7, w - 6, w - 2, 16); x.fill();
  let g = x.createLinearGradient(0, 0, 0, w); g.addColorStop(0, tint(pl.hem, 0.12)); g.addColorStop(1, pl.dark);
  x.fillStyle = g; rr(x, 0, 0, w, w, 16); x.fill();
  // the hem's knit: little V's all round
  x.strokeStyle = tint(pl.hem, 0.35, 0.7); x.lineWidth = 1.2;
  for (let px = 8; px < w - 6; px += 7) for (const y of [hem * 0.5, w - hem * 0.5]) { x.beginPath(); x.moveTo(px - 2.5, y - 2.5); x.lineTo(px, y + 2); x.lineTo(px + 2.5, y - 2.5); x.stroke(); }
  for (let py = 8; py < w - 6; py += 7) for (const px of [hem * 0.5, w - hem * 0.5]) { x.beginPath(); x.moveTo(px - 2.5, py - 2.5); x.lineTo(px, py + 2); x.lineTo(px + 2.5, py - 2.5); x.stroke(); }
  // the cells: light checks, each with a faint knit
  for (let r = 0; r < n; r++) for (let cc = 0; cc < n; cc++) {
    const px = hem + cc * S, py = hem + r * S;
    x.fillStyle = pl.cell[(r + cc) % 2]; x.fillRect(px, py, S, S);
    x.strokeStyle = tint(pl.seam, 0.35, 0.55); x.lineWidth = Math.max(1, S * 0.03);
    const k = Math.max(3, S * 0.11);
    for (let sy = py + k * 1.2; sy < py + S - k * 0.6; sy += k * 1.3) for (let sx = px + S * 0.28; sx < px + S - 2; sx += S * 0.44) {
      x.beginPath(); x.moveTo(sx - k * 0.5, sy - k * 0.45); x.lineTo(sx, sy + k * 0.2); x.lineTo(sx + k * 0.5, sy - k * 0.45); x.stroke();
    }
  }
  // stitched seams between cells
  x.strokeStyle = pl.seam; x.lineWidth = Math.max(1.2, S * 0.035); x.setLineDash([S * 0.12, S * 0.08]);
  for (let k = 1; k < n; k++) {
    x.beginPath(); x.moveTo(hem + k * S, hem + 2); x.lineTo(hem + k * S, hem + n * S - 2); x.stroke();
    x.beginPath(); x.moveTo(hem + 2, hem + k * S); x.lineTo(hem + n * S - 2, hem + k * S); x.stroke();
  }
  x.setLineDash([]);
  x.strokeStyle = tint(pl.dark, -0.15, 0.5); x.lineWidth = 1.5; x.strokeRect(hem, hem, n * S, n * S);
  // the fringe at the bottom
  x.strokeStyle = pl.dark; x.lineWidth = 2; x.lineCap = 'round';
  for (let px = 12; px < w - 10; px += 6) { x.beginPath(); x.moveTo(px, w - 1); x.lineTo(px + ((px / 6) % 2 ? 1 : -1), w + 7); x.stroke(); }
  c.w = w; c.h = h; c.ox = L.x0 - hem; c.oy = L.y0 - hem;
  return c;
}

/** A ball of yarn of radius R (its canvas 2.4 R wide): wound strands, a shine, a loose end. */
export function bakeBall(R, y, dpr) {
  const s = R * 2.4, [c, x] = offscreen(s, s, dpr), cx = s / 2, cy = s / 2;
  x.fillStyle = 'rgba(40,20,10,.2)'; x.beginPath(); x.ellipse(cx + R * 0.08, cy + R * 0.9, R * 0.85, R * 0.25, 0, 0, 7); x.fill();
  const g = x.createRadialGradient(cx - R * 0.35, cy - R * 0.4, R * 0.1, cx, cy, R);
  g.addColorStop(0, tint(y.c, 0.35)); g.addColorStop(0.7, y.c); g.addColorStop(1, y.d);
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill();
  x.save(); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.clip();
  x.lineWidth = Math.max(1, R * 0.11); x.lineCap = 'round';
  x.strokeStyle = tint(y.d, 0, 0.55);
  for (const [a, k] of [[0.3, 1.05], [1.2, 0.95], [2.1, 1.0], [2.8, 0.75]]) { x.beginPath(); x.ellipse(cx, cy, R * k, R * 0.42, a, 0, 7); x.stroke(); }
  x.strokeStyle = tint(y.c, 0.45, 0.7); x.lineWidth = Math.max(0.8, R * 0.07);
  for (const [a, k] of [[0.75, 0.9], [1.9, 0.8]]) { x.beginPath(); x.ellipse(cx, cy, R * k, R * 0.35, a, 0.2, 2.6); x.stroke(); }
  x.restore();
  x.strokeStyle = y.d; x.lineWidth = Math.max(1, R * 0.08); x.beginPath(); x.arc(cx, cy, R, 0, 7); x.stroke();
  x.fillStyle = 'rgba(255,255,255,.75)'; x.beginPath(); x.ellipse(cx - R * 0.38, cy - R * 0.45, R * 0.2, R * 0.12, -0.6, 0, 7); x.fill();
  c.s = s;
  return c;
}

/** The cell of a finished board: knitted in the thread's colour, two columns of V stitches. */
export function bakeKnit(S, y, dpr) {
  const [c, x] = offscreen(S, S, dpr);
  x.fillStyle = y.c; x.fillRect(0, 0, S, S);
  const k = S / 4;
  for (let col = 0; col < 2; col++) for (let row = -1; row < 4; row++) {
    const cx = S * (0.25 + col * 0.5), cy = row * k + k * 0.5;
    for (const s of [-1, 1]) {
      const g = x.createLinearGradient(cx, cy, cx + s * S * 0.23, cy + k);
      g.addColorStop(0, tint(y.c, 0.35)); g.addColorStop(1, tint(y.c, -0.12));
      x.fillStyle = g;
      x.beginPath(); x.moveTo(cx, cy + k * 0.95); x.quadraticCurveTo(cx + s * S * 0.26, cy + k * 0.6, cx + s * S * 0.22, cy - k * 0.1); x.quadraticCurveTo(cx + s * S * 0.08, cy + k * 0.15, cx, cy + k * 0.45); x.closePath(); x.fill();
    }
  }
  x.strokeStyle = tint(y.d, 0, 0.35); x.lineWidth = 1; x.strokeRect(0.5, 0.5, S - 1, S - 1);
  return c;
}

/**
 * A woollen thread through the points (cell centres, the last one may be the finger): a dark edge, the wool, a twist of a
 * lighter colour along it. w: its width; t: the twist's phase (moves while pulled); tight 0..1 the join's pulse.
 */
export function drawThread(ctx, pts, y, w, t = 0, tight = 0) {
  if (pts.length < 2) return;
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const path = () => { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y); };
  const ww = w * (1 + tight * 0.25);
  path(); ctx.strokeStyle = y.d; ctx.lineWidth = ww + 3; ctx.stroke();
  ctx.strokeStyle = tight > 0 ? tint(y.c, tight * 0.5) : y.c; ctx.lineWidth = ww; ctx.stroke();
  ctx.strokeStyle = tint(y.c, 0.45, 0.85); ctx.lineWidth = Math.max(1.2, ww * 0.22); ctx.setLineDash([ww * 0.5, ww * 0.42]); ctx.lineDashOffset = -t; ctx.stroke();
  ctx.restore();
}

/** The title: «КЛУБОЧКИ» in round thick letters, each letter a colour of the yarn, a thread running under them to a ball. */
export function bakeLogo(w, h, dpr) {
  const word = 'КЛУБОЧКИ', font = (px) => `900 ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  const probe = offscreen(1, 1, 1)[1];
  probe.font = font(100);
  const wide = probe.measureText(word).width + 60;
  const px = Math.max(20, Math.floor(Math.min(((w - 40) / wide) * 100, h / 1.9, 76)));
  const cw = Math.ceil(w), ch = Math.ceil(px * 1.9), [c, x] = offscreen(cw, ch, dpr);
  x.font = font(px); x.textBaseline = 'middle'; x.lineJoin = 'round';
  const letters = [...word], widths = letters.map((l) => x.measureText(l).width), gap = px * 0.02;
  const total = widths.reduce((a, v) => a + v, 0) + gap * (letters.length - 1);
  let lx = (cw - total) / 2 - px * 0.25;
  const y0 = px * 0.78;
  // the thread under the word, from the first letter to a ball after the last
  const bx = Math.min(cw - px * 0.32, (cw + total) / 2 + px * 0.2), by = y0 + px * 0.55;
  x.strokeStyle = '#6b3426'; x.lineWidth = Math.max(3, px * 0.1); x.lineCap = 'round';
  x.beginPath(); x.moveTo(lx + px * 0.2, y0 + px * 0.5);
  x.bezierCurveTo(lx + total * 0.3, y0 + px * 0.85, lx + total * 0.65, y0 + px * 0.35, bx - px * 0.2, by); x.stroke();
  x.strokeStyle = YARNS[0].c; x.lineWidth = Math.max(2, px * 0.06); x.stroke();
  letters.forEach((l, k) => {
    const yy = YARNS[[0, 5, 3, 2, 7, 1, 4, 6][k % 8]], cx = lx + widths[k] / 2, cy = y0 + Math.sin(k * 1.3) * px * 0.06;
    x.save(); x.translate(cx, cy); x.rotate(Math.sin(k * 2.1) * 0.06);
    x.textAlign = 'center';
    x.strokeStyle = '#5a2d22'; x.lineWidth = Math.max(4, px * 0.2); x.strokeText(l, 0, px * 0.04);
    x.strokeStyle = '#fff8ef'; x.lineWidth = Math.max(2, px * 0.09); x.strokeText(l, 0, 0);
    const g = x.createLinearGradient(0, -px * 0.5, 0, px * 0.5); g.addColorStop(0, tint(yy.c, 0.35)); g.addColorStop(1, yy.c);
    x.fillStyle = g; x.fillText(l, 0, 0);
    // a wound-wool stripe over each letter
    x.save(); x.globalCompositeOperation = 'source-atop'; x.strokeStyle = tint(yy.d, 0, 0.35); x.lineWidth = Math.max(1, px * 0.035);
    for (let s = -2; s <= 2; s++) { x.beginPath(); x.moveTo(-px * 0.5, s * px * 0.2 - px * 0.1); x.lineTo(px * 0.5, s * px * 0.2 + px * 0.1); x.stroke(); }
    x.restore();
    x.restore();
    lx += widths[k] + gap;
  });
  const ball = bakeBall(px * 0.3, YARNS[0], dpr);
  x.drawImage(ball, bx - ball.s / 2, by - ball.s / 2, ball.s, ball.s);
  c.w = cw; c.h = ch;
  return c;
}

/** The ribbon over the board: «Поле 6×6» with a tag under it. */
export function drawRibbon(ctx, cx, cy, text, sub, color, px, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.font = `900 ${px}px system-ui, sans-serif`;
  const tw = ctx.measureText(text).width, w = tw + px * 1.6, h = px * 1.45, x0 = cx - w / 2, y0 = cy - h / 2, tail = px * 0.7;
  ctx.fillStyle = tint(color, -0.35);
  for (const s of [-1, 1]) {
    const ex = s < 0 ? x0 + px * 0.2 : x0 + w - px * 0.2;
    ctx.beginPath(); ctx.moveTo(ex, y0 + h * 0.28); ctx.lineTo(ex + s * tail * 1.5, y0 + h * 0.28); ctx.lineTo(ex + s * tail, y0 + h * 0.78);
    ctx.lineTo(ex + s * tail * 1.5, y0 + h * 1.28); ctx.lineTo(ex, y0 + h * 1.28); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(50,30,20,.2)'; rr(ctx, x0, y0 + 5, w, h, px * 0.22); ctx.fill();
  const g = ctx.createLinearGradient(0, y0, 0, y0 + h); g.addColorStop(0, tint(color, 0.22)); g.addColorStop(1, tint(color, -0.08));
  ctx.fillStyle = g; rr(ctx, x0, y0, w, h, px * 0.22); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]); rr(ctx, x0 + 4, y0 + 4, w - 8, h - 8, px * 0.16); ctx.stroke(); ctx.setLineDash([]);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, px * 0.14); ctx.strokeStyle = tint(color, -0.45); ctx.strokeText(text, cx, cy + 1);
  ctx.fillStyle = '#fff'; ctx.fillText(text, cx, cy + 1);
  if (sub) {
    const sp = Math.round(px * 0.6);
    ctx.font = `900 ${sp}px system-ui, sans-serif`;
    const sw = ctx.measureText(sub).width + sp * 1.3, sy = y0 + h + sp * 0.35;
    ctx.fillStyle = '#fff'; rr(ctx, cx - sw / 2, sy, sw, sp * 1.5, sp * 0.5); ctx.fill();
    ctx.fillStyle = tint(color, -0.3); ctx.fillText(sub, cx, sy + sp * 0.78);
  }
  ctx.restore();
}
