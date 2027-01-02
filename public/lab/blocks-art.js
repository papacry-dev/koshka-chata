// «Котики на пледе»: the look. A cosy room behind the plaid (a wall with a window, a lamp, a sofa, a wooden floor and a rug),
// the plaid knitted with a fringe, the title over the rules card, the ribbon of a new level. Every level is another time of
// day in the window and another colour of the plaid, and the sill gets a new thing for the first levels (sceneFor).
// The room and the plaid are baked into offscreen canvases once per size and level: a frame copies them and adds a few
// moving bits (dust in the lamp light, clouds or stars in the window, steam over the mug). No filters, no shadowBlur in a frame.

/** The time of day in the window, a level each, round and round. lamp: how bright the lamp is against the daylight. */
export const SKIES = [
  { id: 'утро', top: '#bfe4ff', bot: '#ffe6cf', wall: ['#fff6ea', '#fbe7d1'], sun: '#fff1a8', lamp: 0.1 },
  { id: 'день', top: '#86ccff', bot: '#dcf2ff', wall: ['#fff9f0', '#fcecd8'], sun: '#ffe27a', clouds: true, lamp: 0.06 },
  { id: 'золотой час', top: '#ffcf73', bot: '#fff0c4', wall: ['#fff4de', '#fbe3c3'], sun: '#ffb347', lamp: 0.12 },
  { id: 'закат', top: '#ff8d6e', bot: '#ffd29e', wall: ['#ffece0', '#f8dac8'], sun: '#ff6f43', lamp: 0.18 },
  { id: 'сумерки', top: '#7a69c0', bot: '#f2a5b5', wall: ['#f5e9f2', '#ebd9e6'], stars: 4, lamp: 0.26 },
  { id: 'ночь', top: '#1f2a63', bot: '#4a59a2', wall: ['#eee7f6', '#e0d6ec'], moon: true, stars: 9, lamp: 0.34 },
];
/** The plaid's wool, a level each (five of them against six skies: the same pair again only after 30 levels). sofa: the sofa
 *  under it, a muted colour the plaid stands out on. The cells stay light: the kittens on them are what the eye looks at. */
export const PLAIDS = [
  { id: 'терракота', hem: '#e8936b', dark: '#c46d48', stripe: '#d95f43', cell: ['#fff4e6', '#ffe7cf'], sofa: '#7fa8a4' },
  { id: 'горчица', hem: '#e6ab45', dark: '#bf8621', stripe: '#d18f1c', cell: ['#fff7e4', '#ffedc8'], sofa: '#8e90c2' },
  { id: 'шалфей', hem: '#85b492', dark: '#5c8e6d', stripe: '#4f8a63', cell: ['#f7fbf1', '#eaf3e0'], sofa: '#c59a88' },
  { id: 'роза', hem: '#e48ca3', dark: '#c0627e', stripe: '#cf5b7b', cell: ['#fff4f5', '#ffe5ea'], sofa: '#86a8b2' },
  { id: 'деним', hem: '#7fa3db', dark: '#5879b8', stripe: '#4d74b8', cell: ['#f5f8ff', '#e5edfb'], sofa: '#cfa07a' },
];
/** What comes to the room with the levels: level 2 the first, level 3 the second… */
export const DETAILS = ['cactus', 'mug', 'frame', 'garland', 'books'];

/** The scene of a level: its sky, its plaid and the things the room has got by then. */
export function sceneFor(level) {
  const L = Math.max(1, Math.floor(level) || 1);
  return { level: L, sky: SKIES[(L - 1) % SKIES.length], plaid: PLAIDS[(L - 1) % PLAIDS.length], details: DETAILS.slice(0, Math.min(DETAILS.length, L - 1)) };
}

/** Where the ribbon's middle is at p (0..1 of its life): it slides in from the left with a little overshoot, stays, and
 *  leaves to the right. W: the screen's width, w: the ribbon's. */
export function ribbonX(p, W, w) {
  const from = -w / 2 - 20, mid = W / 2, to = W + w / 2 + 20;
  if (p <= 0) return from;
  if (p < 0.16) { const q = p / 0.16, e = 1 + 2.2 * (q - 1) ** 3 + 1.2 * (q - 1) ** 2; return from + (mid - from) * e; } // easeOutBack
  if (p < 0.84) return mid;
  if (p >= 1) return to;
  const q = (p - 0.84) / 0.16;
  return mid + (to - mid) * q * q;
}

/** The window: between the score and the clock of the HUD, from the top down to the sofa's back (its sill). */
export function windowBox(L) {
  const half = Math.min(L.W / 2 - 112, L.W - 122 - L.W / 2); // clear of «⭐ 1234» on the left and «⏱ 60» on the right
  const w = Math.round(Math.max(56, Math.min(190, half * 2))), y = 12, sill = L.sofaTop - 3;
  return { x: Math.round(L.W / 2 - w / 2), y, w, h: Math.max(16, sill - y), sill };
}

// ---------------------------------------------------------------- the pieces
function rr(x, px, py, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  x.beginPath();
  x.moveTo(px + r, py); x.arcTo(px + w, py, px + w, py + h, r); x.arcTo(px + w, py + h, px, py + h, r);
  x.arcTo(px, py + h, px, py, r); x.arcTo(px, py, px + w, py, r); x.closePath();
}
function offscreen(w, h, dpr) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * dpr)); c.height = Math.max(1, Math.round(h * dpr));
  const x = c.getContext('2d');
  x.scale(dpr, dpr);
  return [c, x];
}
/** A hex colour lighter (k > 0) or darker (k < 0), as rgb(); a = alpha. */
export function tint(hex, k, a = 1) {
  const n = parseInt(String(hex).replace('#', '').slice(0, 6), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return a < 1 ? `rgba(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)},${a})` : `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
function cloud(x, cx, cy, s) {
  x.beginPath();
  x.arc(cx, cy, s * 0.5, Math.PI * 0.5, Math.PI * 1.5);
  x.arc(cx + s * 0.45, cy - s * 0.35, s * 0.55, Math.PI, Math.PI * 1.9);
  x.arc(cx + s * 1.05, cy - s * 0.1, s * 0.45, Math.PI * 1.3, Math.PI * 0.5);
  x.closePath(); x.fill();
}
/** The lamp on the wall, left of the window: where it hangs and how big, or null where there is no room for it. */
function lampAt(L, win) {
  const room = L.sofaTop - 50;
  if (room < 18 || win.x < 40) return null;
  const s = Math.min(34, room * 0.75, win.x * 0.55);
  return { x: Math.max(s * 0.8, win.x / 2), y: 50 + s * 0.15, s };
}

// ---------------------------------------------------------------- the room, baked once per size and level
export function bakeRoom(L, sc, dpr) {
  const { W, H } = L, [c, x] = offscreen(W, H, dpr), sk = sc.sky, pl = sc.plaid, win = windowBox(L), has = new Set(sc.details);
  const fy = L.floorY, pb = L.y0 + L.bw + L.hem; // where the floor starts, the plaid's bottom edge
  // the wall: a warm gradient, soft stripes of wallpaper and small diamonds between them
  let gr = x.createLinearGradient(0, 0, 0, fy);
  gr.addColorStop(0, sk.wall[0]); gr.addColorStop(1, sk.wall[1]);
  x.fillStyle = gr; x.fillRect(0, 0, W, fy);
  x.fillStyle = 'rgba(150,100,60,.04)';
  for (let sx = 10; sx < W; sx += 30) x.fillRect(sx, 0, 9, fy);
  x.fillStyle = 'rgba(150,100,60,.07)';
  for (let sy = 22, row = 0; sy < fy; sy += 36, row++) for (let sx = 14.5 + (row % 2) * 15; sx < W; sx += 30) {
    x.beginPath(); x.moveTo(sx, sy - 2.6); x.lineTo(sx + 2, sy); x.lineTo(sx, sy + 2.6); x.lineTo(sx - 2, sy); x.closePath(); x.fill();
  }
  // the window: the sky of the level, the sun or the moon, curtains, a sill under it
  const { x: wx, y: wy, w: ww, h: wh } = win, fr = Math.max(3, Math.min(6, ww * 0.045));
  x.fillStyle = 'rgba(120,80,50,.1)'; rr(x, wx - fr + 2, wy - fr + 3, ww + 2 * fr, wh + 2 * fr, 6); x.fill();
  x.fillStyle = '#fffdf9'; rr(x, wx - fr, wy - fr, ww + 2 * fr, wh + 2 * fr, 6); x.fill();
  x.save(); rr(x, wx, wy, ww, wh, 3); x.clip();
  gr = x.createLinearGradient(0, wy, 0, wy + Math.max(wh, 60));
  gr.addColorStop(0, sk.top); gr.addColorStop(1, sk.bot);
  x.fillStyle = gr; x.fillRect(wx, wy, ww, wh);
  if (sk.sun) { // a soft sun low over the roofs
    const sx = wx + ww * 0.7, sy = wy + Math.min(wh * 0.55, 46), R = Math.min(ww, 90) * 0.14;
    const sg = x.createRadialGradient(sx, sy, R * 0.6, sx, sy, R * 2.6);
    sg.addColorStop(0, tint(sk.sun, 0, 0.55)); sg.addColorStop(1, tint(sk.sun, 0, 0));
    x.fillStyle = sg; x.fillRect(wx, wy, ww, wh);
    x.fillStyle = sk.sun; x.beginPath(); x.arc(sx, sy, R, 0, 7); x.fill();
  }
  if (sk.moon) {
    const mx = wx + ww * 0.72, my = wy + Math.min(wh * 0.4, 32), R = Math.min(ww, 90) * 0.12;
    x.fillStyle = '#fff6d6'; x.beginPath(); x.arc(mx, my, R, 0, 7); x.fill();
    x.fillStyle = sk.top; x.beginPath(); x.arc(mx + R * 0.45, my - R * 0.25, R * 0.85, 0, 7); x.fill();
  }
  // roofs far away, darker in the evening
  x.fillStyle = tint(sk.bot, sk.moon ? -0.45 : sk.stars ? -0.25 : -0.12, 0.55);
  const ry = wy + Math.max(wh * 0.72, wh - 40);
  x.beginPath(); x.moveTo(wx, wy + wh);
  for (let k = 0, px = wx; px < wx + ww + 20; k++) {
    const bw = 14 + ((k * 37) % 17), bh = 8 + ((k * 53) % 14);
    x.lineTo(px, ry - bh); x.lineTo(px + bw * 0.5, ry - bh - 6); x.lineTo(px + bw, ry - bh); px += bw;
  }
  x.lineTo(wx + ww, wy + wh); x.closePath(); x.fill();
  if (sk.moon || sk.stars) { // lit windows in the houses
    x.fillStyle = 'rgba(255,220,130,.8)';
    for (let k = 0; k < 6; k++) x.fillRect(wx + ((k * 29 + 7) % Math.max(10, ww - 6)), ry - 2 - ((k * 13) % 8), 2.5, 3);
  }
  x.restore();
  // the window's cross and a glint
  x.fillStyle = '#fffdf9';
  x.fillRect(wx + ww / 2 - fr * 0.4, wy, fr * 0.8, wh);
  if (wh > 50) x.fillRect(wx, wy + wh * 0.42, ww, fr * 0.8);
  x.fillStyle = 'rgba(255,255,255,.35)';
  x.beginPath(); x.moveTo(wx + ww * 0.08, wy + wh * 0.9); x.lineTo(wx + ww * 0.2, wy + 4); x.lineTo(wx + ww * 0.27, wy + 4); x.lineTo(wx + ww * 0.15, wy + wh * 0.9); x.closePath(); x.fill();
  // curtains, tied back, and the rod
  for (const s of [-1, 1]) {
    const cx = s < 0 ? wx - fr : wx + ww + fr, cw = Math.min(22, ww * 0.2 + 6);
    x.fillStyle = tint(pl.hem, 0.62);
    x.beginPath();
    x.moveTo(cx - s * cw * 0.35, 4);
    x.lineTo(cx + s * cw, 4);
    x.quadraticCurveTo(cx + s * cw * 0.55, wy + wh * 0.55, cx + s * cw * 0.9, wy + wh + fr);
    x.lineTo(cx - s * cw * 0.1, wy + wh + fr);
    x.quadraticCurveTo(cx + s * cw * 0.05, wy + wh * 0.55, cx - s * cw * 0.35, 4);
    x.closePath(); x.fill();
    x.strokeStyle = tint(pl.hem, 0.35, 0.55); x.lineWidth = 1.2;
    for (const k of [0.35, 0.65]) { x.beginPath(); x.moveTo(cx + s * cw * k, 6); x.quadraticCurveTo(cx + s * cw * (k * 0.6), wy + wh * 0.55, cx + s * cw * (k + 0.25), wy + wh + fr - 2); x.stroke(); }
  }
  x.fillStyle = '#b98a5e'; rr(x, wx - fr - 26, 2, ww + 2 * fr + 52, 4, 2); x.fill();
  // the sill
  x.fillStyle = '#f7ead9'; rr(x, wx - fr - 6, win.sill - 4, ww + 2 * fr + 12, 6, 2); x.fill();
  x.fillStyle = 'rgba(120,80,50,.15)'; x.fillRect(wx - fr - 4, win.sill + 2, ww + 2 * fr + 8, 2);
  // things the levels bring
  const u = Math.max(0.55, Math.min(1.1, ww / 130)), sy = win.sill - 4;
  if (has.has('cactus')) {
    const cx = wx + ww - 14 * u;
    x.fillStyle = '#d9825b'; rr(x, cx - 7 * u, sy - 9 * u, 14 * u, 9 * u, 2); x.fill();
    x.fillStyle = '#6aa86a'; rr(x, cx - 4 * u, sy - 24 * u, 8 * u, 16 * u, 4 * u); x.fill();
    rr(x, cx + 2 * u, sy - 19 * u, 6 * u, 4 * u, 2 * u); x.fill(); rr(x, cx + 5 * u, sy - 23 * u, 3.5 * u, 7 * u, 1.8 * u); x.fill();
    x.fillStyle = '#ff8fab'; x.beginPath(); x.arc(cx, sy - 24.5 * u, 2.4 * u, 0, 7); x.fill();
  }
  if (has.has('mug')) {
    const mx = wx + 14 * u;
    x.fillStyle = '#ffffff'; rr(x, mx - 6 * u, sy - 11 * u, 12 * u, 11 * u, 2.5 * u); x.fill();
    x.strokeStyle = '#ffffff'; x.lineWidth = 2 * u; x.beginPath(); x.arc(mx + 7 * u, sy - 6 * u, 3 * u, -1.4, 1.4); x.stroke();
    x.fillStyle = pl.stripe; x.fillRect(mx - 6 * u, sy - 7 * u, 12 * u, 2 * u);
  }
  if (has.has('books')) {
    const bx = wx + ww * 0.5 + 8 * u;
    x.fillStyle = '#6f8fd8'; rr(x, bx, sy - 5 * u, 20 * u, 5 * u, 1); x.fill();
    x.fillStyle = '#e48ca3'; rr(x, bx + 2 * u, sy - 9.5 * u, 17 * u, 4.5 * u, 1); x.fill();
  }
  // the lamp on the wall, and its warm light over the room (brighter at night)
  const lamp = lampAt(L, win);
  const lx = lamp ? lamp.x : 0, ly = lamp ? lamp.y + lamp.s * 0.6 : 40;
  const lg = x.createRadialGradient(lx, ly, 4, lx, ly, Math.max(W, H) * 0.75);
  lg.addColorStop(0, `rgba(255,214,150,${sk.lamp * 1.6})`); lg.addColorStop(0.35, `rgba(255,214,150,${sk.lamp * 0.6})`); lg.addColorStop(1, 'rgba(255,214,150,0)');
  x.fillStyle = lg; x.fillRect(0, 0, W, fy);
  if (lamp) {
    const { s } = lamp;
    x.strokeStyle = '#a27c58'; x.lineWidth = 2; x.beginPath(); x.moveTo(lamp.x - s * 0.5, lamp.y + s * 0.05); x.quadraticCurveTo(lamp.x - s * 0.2, lamp.y + s * 0.05, lamp.x, lamp.y + s * 0.15); x.stroke();
    x.fillStyle = '#a27c58'; rr(x, lamp.x - s * 0.55, lamp.y - s * 0.1, s * 0.12, s * 0.35, 2); x.fill();
    x.fillStyle = tint('#ffd89a', 0, 0.55); x.beginPath(); x.ellipse(lamp.x, lamp.y + s * 0.65, s * 0.35, s * 0.18, 0, 0, 7); x.fill();
    x.fillStyle = tint(pl.hem, 0.35);
    x.beginPath(); x.moveTo(lamp.x - s * 0.22, lamp.y + s * 0.12); x.lineTo(lamp.x + s * 0.22, lamp.y + s * 0.12);
    x.lineTo(lamp.x + s * 0.42, lamp.y + s * 0.62); x.lineTo(lamp.x - s * 0.42, lamp.y + s * 0.62); x.closePath(); x.fill();
    x.fillStyle = 'rgba(255,255,255,.35)'; x.fillRect(lamp.x - s * 0.42, lamp.y + s * 0.55, s * 0.84, s * 0.07);
  }
  // a picture of a fish on the wall, right of the window, where there is room
  if (has.has('frame') && L.sofaTop - 54 >= 26 && W - (wx + ww + 30) >= 34) {
    const fh = Math.min(34, L.sofaTop - 60), fw = fh * 1.15, fx = Math.min(W - fw - 10, (wx + ww + W) / 2 - fw / 2 + 6), fyy = 54;
    x.fillStyle = 'rgba(120,80,50,.12)'; x.fillRect(fx + 2, fyy + 3, fw, fh);
    x.fillStyle = '#c9986a'; x.fillRect(fx, fyy, fw, fh);
    x.fillStyle = '#eaf6ff'; x.fillRect(fx + 3, fyy + 3, fw - 6, fh - 6);
    x.fillStyle = '#ff9f5a'; x.beginPath(); x.ellipse(fx + fw * 0.46, fyy + fh / 2, fw * 0.22, fh * 0.16, 0, 0, 7); x.fill();
    x.beginPath(); x.moveTo(fx + fw * 0.66, fyy + fh / 2); x.lineTo(fx + fw * 0.8, fyy + fh * 0.36); x.lineTo(fx + fw * 0.8, fyy + fh * 0.64); x.closePath(); x.fill();
  }
  if (has.has('garland')) { // the wire; its bulbs glow in the frame
    x.strokeStyle = 'rgba(90,70,50,.5)'; x.lineWidth = 1;
    x.beginPath(); x.moveTo(wx - fr - 20, 8);
    for (let k = 0; k < 3; k++) { const a = wx - fr - 20 + ((ww + 2 * fr + 40) * k) / 3, b2 = wx - fr - 20 + ((ww + 2 * fr + 40) * (k + 1)) / 3; x.quadraticCurveTo((a + b2) / 2, 20, b2, 8); }
    x.stroke();
  }
  // the sofa under the plaid: its back behind the level's line, arms at the sides, the seat's front under the plaid, legs
  const sofa = pl.sofa, arm = 28, sx0 = L.x0 - L.hem - arm, sx1 = L.x0 + L.bw + L.hem + arm, st = L.sofaTop;
  const legs = Math.max(3, Math.min(7, (fy - pb) * 0.28)), seatB = fy - legs;
  x.fillStyle = 'rgba(90,60,40,.16)'; x.beginPath(); x.ellipse(W / 2, fy + 3, (sx1 - sx0) / 2, 7, 0, 0, 7); x.fill();
  gr = x.createLinearGradient(0, st, 0, L.y0 + L.bw * 0.4);
  gr.addColorStop(0, tint(sofa, 0.18)); gr.addColorStop(1, sofa);
  x.fillStyle = gr; rr(x, sx0 + arm * 0.5, st, sx1 - sx0 - arm, L.y0 + L.bw * 0.5 - st, 18); x.fill();
  x.strokeStyle = tint(sofa, -0.12, 0.55); x.lineWidth = 2;
  for (let k = 1; k < 4; k++) { const px = L.x0 + (L.bw * k) / 4; x.beginPath(); x.moveTo(px, st + 8); x.lineTo(px, L.y0); x.stroke(); }
  x.fillStyle = tint(sofa, -0.1);
  rr(x, sx0 + arm * 0.5, pb - 10, sx1 - sx0 - arm, seatB - pb + 10, 7); x.fill();
  x.fillStyle = tint(sofa, 0.12, 0.6); x.fillRect(sx0 + arm * 0.5 + 6, pb - 2, sx1 - sx0 - arm - 12, 2);
  for (const ax of [sx0, sx1 - arm]) {
    gr = x.createLinearGradient(ax, 0, ax + arm, 0);
    gr.addColorStop(0, tint(sofa, 0.1)); gr.addColorStop(1, tint(sofa, -0.08));
    x.fillStyle = gr; rr(x, ax, st + 16, arm, seatB - st - 16, 12); x.fill();
  }
  x.fillStyle = '#8a5a3a';
  for (const px of [sx0 + 8, L.x0 + 8, L.x0 + L.bw - 14, sx1 - 14]) rr(x, px, seatB - 1, 6, legs + 1, 2), x.fill();
  // the floor: warm planks, lines farther apart nearer the player, a skirting board at the wall
  gr = x.createLinearGradient(0, fy, 0, H);
  gr.addColorStop(0, '#e2bf93'); gr.addColorStop(1, '#ecd0aa');
  x.fillStyle = gr; x.fillRect(0, fy, W, H - fy);
  x.fillStyle = 'rgba(140,90,50,.13)';
  let prev = fy;
  for (let k = 1; k < 9; k++) {
    const py = fy + (H - fy) * (k / 9) ** 1.35;
    x.fillRect(0, py, W, 1.2);
    for (let px = ((k * 71) % 97) - 40; px < W; px += 140) x.fillRect(px, prev, 1.2, py - prev);
    prev = py;
  }
  x.fillStyle = '#fbf3e8'; x.fillRect(0, fy - 4, W, 4);
  x.fillStyle = 'rgba(120,80,50,.18)'; x.fillRect(0, fy, W, 1.5);
  // a round rug where the tray is: calm, the figures on it are what matters
  const ry0 = L.trayY + 2, rh = Math.min(L.trayH + 14, L.H - L.floor * 0.5 - ry0), rx = 10, rw = W - 20;
  x.fillStyle = 'rgba(120,80,50,.1)'; rr(x, rx + 2, ry0 + 4, rw, rh, rh / 2); x.fill();
  x.fillStyle = tint(pl.hem, 0.78); rr(x, rx, ry0, rw, rh, rh / 2); x.fill();
  x.strokeStyle = tint(pl.hem, 0.35, 0.7); x.lineWidth = 3; rr(x, rx + 5, ry0 + 5, rw - 10, rh - 10, (rh - 10) / 2); x.stroke();
  x.strokeStyle = 'rgba(255,255,255,.75)'; x.lineWidth = 1.4; x.setLineDash([3, 4]);
  rr(x, rx + 10, ry0 + 10, rw - 20, rh - 20, (rh - 20) / 2); x.stroke(); x.setLineDash([]);
  return c;
}

// ---------------------------------------------------------------- the plaid: knitted wool, a fringe, the lamp's light on it
export const FRINGE = 5;
export function bakePlaid(L, sc, dpr) {
  const { S, bw, hem } = L, pl = sc.plaid, f = FRINGE, side = bw + 2 * hem;
  const [c, x] = offscreen(side + 2 * f, side + 2 * f + 6, dpr);
  const o = f; // the plaid's outer corner inside the canvas
  x.fillStyle = 'rgba(80,50,30,.18)'; rr(x, o, o + 5, side, side, 16); x.fill();
  // the fringe, top and bottom: tassels of the wool
  x.lineCap = 'round'; x.strokeStyle = pl.dark; x.lineWidth = 1.7;
  for (let px = o + 12; px < o + side - 10; px += 6) {
    const j = ((px * 7) % 5) * 0.3;
    x.beginPath(); x.moveTo(px, o + 2); x.lineTo(px - 0.6, o - f + 1 + j); x.stroke();
    x.beginPath(); x.moveTo(px, o + side - 2); x.lineTo(px + 0.6, o + side + f - 1 - j); x.stroke();
  }
  // the hem in stocking stitch: rows of little V's, a lighter and a darker stroke each
  x.save(); rr(x, o, o, side, side, 16); x.clip();
  x.fillStyle = pl.hem; x.fillRect(o, o, side, side);
  x.lineWidth = 1.1; x.lineJoin = 'round';
  for (let py = o + 1, row = 0; py < o + side; py += 3.6, row++) {
    x.beginPath();
    for (let px = o - 2 + (row % 2) * 2.4; px < o + side; px += 4.8) { x.moveTo(px, py); x.lineTo(px + 2.4, py + 2.6); x.lineTo(px + 4.8, py); }
    x.strokeStyle = tint(pl.dark, 0, 0.42); x.stroke();
    x.translate(0, -0.9); x.strokeStyle = tint(pl.hem, 0.35, 0.45); x.stroke(); x.translate(0, 0.9);
  }
  x.restore();
  // the running stitch along the hem
  x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 1.6; x.setLineDash([4, 4]);
  rr(x, o + 3.5, o + 3.5, side - 7, side - 7, 13); x.stroke(); x.setLineDash([]);
  // the cells: a soft check, the stripes of the wool every other line, a faint rib of the knitting
  const cx0 = o + hem, cy0 = o + hem;
  for (let r = 0; r < 8; r++) for (let cc = 0; cc < 8; cc++) { x.fillStyle = pl.cell[(r + cc) % 2 ? 0 : 1]; x.fillRect(cx0 + cc * S, cy0 + r * S, S, S); }
  x.fillStyle = tint(pl.stripe, 0, 0.13);
  for (let k = 1; k < 8; k += 2) { x.fillRect(cx0 + k * S - 1.5, cy0, 3, bw); x.fillRect(cx0, cy0 + k * S - 1.5, bw, 3); }
  x.fillStyle = tint(pl.stripe, 0, 0.07);
  for (let k = 2; k < 8; k += 2) { x.fillRect(cx0 + k * S - 0.5, cy0, 1, bw); x.fillRect(cx0, cy0 + k * S - 0.5, bw, 1); }
  x.fillStyle = 'rgba(120,70,40,.025)';
  for (let py = cy0 + 2; py < cy0 + bw; py += 4) x.fillRect(cx0, py, bw, 1);
  // the lamp's light from the top left, a little shade to the far corner
  const lg = x.createRadialGradient(cx0, cy0, 0, cx0, cy0, bw * 1.2);
  lg.addColorStop(0, `rgba(255,226,170,${0.1 + sc.sky.lamp * 0.35})`); lg.addColorStop(1, 'rgba(255,226,170,0)');
  x.fillStyle = lg; x.fillRect(cx0, cy0, bw, bw);
  const dg = x.createLinearGradient(cx0, cy0, cx0 + bw, cy0 + bw);
  dg.addColorStop(0.55, 'rgba(110,60,40,0)'); dg.addColorStop(1, 'rgba(110,60,40,.06)');
  x.fillStyle = dg; x.fillRect(cx0, cy0, bw, bw);
  x.strokeStyle = 'rgba(110,60,40,.12)'; x.lineWidth = 1; x.strokeRect(cx0 + 0.5, cy0 + 0.5, bw - 1, bw - 1);
  c.ox = L.x0 - hem - f; c.oy = L.y0 - hem - f; c.w = side + 2 * f; c.h = side + 2 * f + 6;
  return c;
}

// ---------------------------------------------------------------- the moving bits, drawn every frame (cheap)
/** Dust in the lamp's light, a dozen specks; made once per size. */
export function makeMotes(L, n = 12) {
  const out = [];
  for (let k = 0; k < n; k++) out.push({ x: ((k * 0.618) % 1) * L.W, y: 24 + ((k * 0.382 + 0.1) % 1) * Math.max(30, L.y0 - L.hem - 36), r: 0.9 + (k % 3) * 0.5, ph: k * 1.7, sp: 4 + (k % 4) * 2 });
  return out;
}
export function drawAmbient(ctx, L, sc, now, motes) {
  const t = now / 1000, sk = sc.sky, win = windowBox(L), has = new Set(sc.details);
  ctx.save();
  if (sk.clouds || sk.stars) { // in the window: clouds going by or stars twinkling
    ctx.save(); ctx.beginPath(); ctx.rect(win.x, win.y, win.w, win.h); ctx.clip();
    if (sk.clouds) {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (let k = 0; k < 2; k++) {
        const span = win.w + 80, px = win.x - 40 + ((t * (5 + k * 3) + k * span * 0.55) % span);
        cloud(ctx, px, win.y + 14 + k * Math.min(22, win.h * 0.3), 10 + k * 3);
      }
    }
    if (sk.stars) for (let k = 0; k < sk.stars; k++) {
      const px = win.x + ((k * 0.37 + 0.11) % 1) * win.w, py = win.y + 4 + ((k * 0.61 + 0.2) % 1) * Math.min(win.h * 0.6, 50);
      ctx.globalAlpha = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.3 + k * 2.1));
      ctx.fillStyle = '#fff8dc'; ctx.fillRect(px - 0.9, py - 0.9, 1.8, 1.8);
    }
    ctx.restore();
  }
  if (has.has('mug')) { // steam over the mug on the sill
    const u = Math.max(0.55, Math.min(1.1, win.w / 130)), mx = win.x + 14 * u, my = win.sill - 4 - 12 * u;
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.5; ctx.lineCap = 'round';
    for (let k = 0; k < 2; k++) {
      const ph = (t * 0.6 + k * 0.5) % 1;
      ctx.globalAlpha = Math.sin(ph * Math.PI) * 0.8;
      ctx.beginPath();
      for (let s = 0; s <= 6; s++) { const yy = my - ph * 8 * u - s * 2.2 * u, xx = mx - 2 * u + k * 4 * u + Math.sin(s * 0.9 + t * 3 + k) * 1.8 * u; s ? ctx.lineTo(xx, yy) : ctx.moveTo(xx, yy); }
      ctx.stroke();
    }
  }
  if (has.has('garland')) { // the bulbs on the wire over the window
    const fr = Math.max(3, Math.min(6, win.w * 0.045)), a0 = win.x - fr - 20, span = win.w + 2 * fr + 40, cols = ['#ffd166', '#ff8fab', '#8fd3ff', '#a0e7a0'];
    for (let k = 0; k < 10; k++) {
      const q = (k + 0.5) / 10, seg = (q * 3) % 1, px = a0 + span * q, py = 8 + 12 * 4 * seg * (1 - seg) * 0.5 + 2;
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t * 2.2 + k * 1.3);
      ctx.fillStyle = cols[k % 4]; ctx.beginPath(); ctx.arc(px, py + 2, 2.2, 0, 7); ctx.fill();
    }
  }
  ctx.fillStyle = '#fff3d6'; // dust in the light
  for (const m of motes) {
    const px = (m.x + Math.sin(t * 0.3 + m.ph) * 14 + t * m.sp) % (L.W + 20) - 10, py = m.y + Math.sin(t * 0.5 + m.ph * 1.3) * 10;
    ctx.globalAlpha = 0.25 + 0.3 * Math.abs(Math.sin(t * 0.7 + m.ph));
    ctx.beginPath(); ctx.arc(px, py, m.r, 0, 7); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- the title: «КОТИКИ НА ПЛЕДЕ», baked once for a size
/** The logo for a box w × h (css px): two lines, a warm gradient, a dark outline, a soft shadow, a thread with a ball of yarn. */
export function bakeLogo(w, h, dpr, pl) {
  const lines = ['КОТИКИ', 'НА ПЛЕДЕ'], font = (px) => `900 ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  const probe = offscreen(1, 1, 1)[1];
  probe.font = font(100);
  const wide = Math.max(...lines.map((t) => probe.measureText(t).width));
  const px = Math.max(18, Math.floor(Math.min(((w - 24) / wide) * 100, h / 2.55, 78)));
  const lh = px * 1.02, pad = Math.ceil(px * 0.3), cw = Math.ceil(w), ch = Math.ceil(lh * 2 + pad * 2 + px * 0.25);
  const [c, x] = offscreen(cw, ch, dpr);
  x.textAlign = 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.font = font(px);
  const ys = [pad + lh * 0.5, pad + lh * 1.5];
  const gr = x.createLinearGradient(0, ys[0] - px * 0.5, 0, ys[1] + px * 0.5);
  gr.addColorStop(0, '#ffc15e'); gr.addColorStop(0.5, '#ff8a5b'); gr.addColorStop(1, '#ee5f8f');
  // a soft shadow under everything, once: it is a baked picture
  x.save(); x.shadowColor = 'rgba(90,40,30,.35)'; x.shadowBlur = px * 0.22; x.shadowOffsetY = px * 0.08;
  x.strokeStyle = '#6b3426'; x.lineWidth = Math.max(4, px * 0.2);
  lines.forEach((t, k) => x.strokeText(t, cw / 2, ys[k]));
  x.restore();
  x.strokeStyle = '#6b3426'; x.lineWidth = Math.max(4, px * 0.2); lines.forEach((t, k) => x.strokeText(t, cw / 2, ys[k]));
  x.strokeStyle = '#fff8ef'; x.lineWidth = Math.max(2, px * 0.08); lines.forEach((t, k) => x.strokeText(t, cw / 2, ys[k]));
  x.fillStyle = gr; lines.forEach((t, k) => x.fillText(t, cw / 2, ys[k]));
  // a shine on the top half of the letters
  x.save(); x.globalCompositeOperation = 'source-atop';
  x.fillStyle = 'rgba(255,255,255,.28)'; x.fillRect(0, ys[0] - px * 0.5, cw, px * 0.38); x.fillRect(0, ys[1] - px * 0.5, cw, px * 0.38);
  x.restore();
  // a thread from the last letter to a ball of yarn
  const tw = probe.measureText(lines[1]).width * (px / 100), ex = cw / 2 + tw / 2, ey = ys[1] + px * 0.42;
  const bx = Math.min(cw - px * 0.2, ex + px * 0.35), by = ey + px * 0.02, R = px * 0.17;
  x.strokeStyle = pl.dark; x.lineWidth = Math.max(1.5, px * 0.045); x.lineCap = 'round';
  x.beginPath(); x.moveTo(cw / 2 - tw / 2, ey); x.bezierCurveTo(cw / 2 - tw / 6, ey + px * 0.14, cw / 2 + tw / 6, ey - px * 0.1, bx - R, by); x.stroke();
  x.fillStyle = pl.hem; x.beginPath(); x.arc(bx, by, R, 0, 7); x.fill();
  x.strokeStyle = tint(pl.hem, 0.45); x.lineWidth = Math.max(1, px * 0.03);
  for (const a of [0.5, 1.4, 2.3]) { x.beginPath(); x.ellipse(bx, by, R * 0.95, R * 0.4, a, 0, 7); x.stroke(); }
  c.w = cw; c.h = ch;
  return c;
}

// ---------------------------------------------------------------- the ribbon: «Уровень 3!» with «+20 с» on a tag under it
export function drawRibbon(ctx, cx, cy, text, sub, color, S, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha;
  const px = Math.round(S * 0.62);
  ctx.font = `900 ${px}px system-ui, sans-serif`;
  const tw = ctx.measureText(text).width, w = tw + px * 1.6, h = px * 1.45, x0 = cx - w / 2, y0 = cy - h / 2, tail = px * 0.75;
  // the folded ends behind, darker
  ctx.fillStyle = tint(color, -0.35);
  for (const s of [-1, 1]) {
    const ex = s < 0 ? x0 + px * 0.2 : x0 + w - px * 0.2;
    ctx.beginPath();
    ctx.moveTo(ex, y0 + h * 0.28); ctx.lineTo(ex + s * tail * 1.5, y0 + h * 0.28); ctx.lineTo(ex + s * tail, y0 + h * 0.78);
    ctx.lineTo(ex + s * tail * 1.5, y0 + h * 1.28); ctx.lineTo(ex, y0 + h * 1.28); ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(50,30,20,.2)'; rr(ctx, x0, y0 + 5, w, h, px * 0.22); ctx.fill();
  const gr = ctx.createLinearGradient(0, y0, 0, y0 + h);
  gr.addColorStop(0, tint(color, 0.22)); gr.addColorStop(1, tint(color, -0.08));
  ctx.fillStyle = gr; rr(ctx, x0, y0, w, h, px * 0.22); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
  rr(ctx, x0 + 4, y0 + 4, w - 8, h - 8, px * 0.16); ctx.stroke(); ctx.setLineDash([]);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, px * 0.14); ctx.strokeStyle = tint(color, -0.45); ctx.strokeText(text, cx, cy + 1);
  ctx.fillStyle = '#fff'; ctx.fillText(text, cx, cy + 1);
  if (sub) {
    const sp = Math.round(px * 0.62);
    ctx.font = `900 ${sp}px system-ui, sans-serif`;
    const sw = ctx.measureText(sub).width + sp * 1.2, sh = sp * 1.5, sy = y0 + h + sp * 0.35;
    ctx.fillStyle = 'rgba(50,30,20,.16)'; rr(ctx, cx - sw / 2, sy + 3, sw, sh, sh / 2); ctx.fill();
    ctx.fillStyle = '#fffaf2'; rr(ctx, cx - sw / 2, sy, sw, sh, sh / 2); ctx.fill();
    ctx.fillStyle = tint(color, -0.15); ctx.fillText(sub, cx, sy + sh / 2 + 1);
  }
  ctx.restore();
  return w;
}

// ---------------------------------------------------------------- a kitten curled up asleep (the intro, the floor)
/** face: its baked happy head (eyes shut) or null; fur: the coat's colour; s: its size; breath: 0..1. */
export function drawSleeper(ctx, x, y, s, face, fur, breath = 0, flip = false) {
  ctx.save(); ctx.translate(x, y); if (flip) ctx.scale(-1, 1);
  const b = 1 + Math.sin(breath * Math.PI * 2) * 0.035;
  ctx.fillStyle = 'rgba(80,50,30,.16)'; ctx.beginPath(); ctx.ellipse(s * 0.12, s * 0.36, s * 0.66, s * 0.13, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.scale(1, b);
  ctx.fillStyle = fur; ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.ellipse(s * 0.2, s * 0.08, s * 0.56, s * 0.3, 0, 0, 7); ctx.fill(); ctx.stroke();
  ctx.lineCap = 'round'; ctx.lineWidth = s * 0.15; ctx.strokeStyle = fur; // the tail curled around
  ctx.beginPath(); ctx.moveTo(s * 0.72, s * 0.12); ctx.quadraticCurveTo(s * 0.7, s * 0.42, s * 0.2, s * 0.38); ctx.quadraticCurveTo(-s * 0.1, s * 0.36, -s * 0.2, s * 0.28); ctx.stroke();
  ctx.restore();
  if (face) ctx.drawImage(face, -s * 0.62, -s * 0.5, s * 0.92, s * 0.92);
  else { ctx.fillStyle = fur; ctx.beginPath(); ctx.arc(-s * 0.16, -s * 0.04, s * 0.32, 0, 7); ctx.fill(); }
  ctx.restore();
}
