// Поводки (section `leashes`, slot leash). 24 models: 01–04 for coins (30/60/100/180 🪙),
// 05–08 ★5, 09–12 ★15, 13–16 ★29, 17–20 ★59, 21–24 ★99 (prices: PRICES in public/wardrobe.js).
// The pricier the model, the cooler it should look.
//
// MODELS[i] = { name, gender: 'm'|'f'|'n'|'pl', colors: [5 palettes], draw: (c, uid) => svg, draft? }
//   name     the shop shows `${name} · ${c.name[gender]}` («Берет · мятный»)
//   colors   exactly 5 palettes (see kit.js); their order is part of the item id, never reorder
//   draw     pure: returns an SVG fragment string, no DOM, no randomness, no '@'.
//            Every id you create must start with uid (`${uid}b`), so 2 cats on a page do not clash;
//            refer to your own ids only (url(#${uid}b)), never to the cat's gradients.
//   draft    true while the model is a placeholder: hidden from the shop and not for sale outside DEV
// Never remove or reorder models: the place in the list is the item id (w_leashes_01_1 … w_leashes_24_5).
// Look at it: `node scripts/wardrobe-preview.mjs leashes` → shots/wardrobe-leashes.png
//
// COORDINATES: body space (as clothes.js): origin on the floor under the cat, up is negative.
// A harness: a strap around the chest at y ≈ -100…-60 (visible part x ≈ -75…80), a ring on the
// side, and a lead curling away to the left (x down to ≈ -170, the tail is on the right) and
// lying on the floor (y ≈ -5). Drawn over clothes, under the chest jewelry and the head.
import { PALETTES as C, rgrad, heart, TORSO } from './kit.js';

// ---------- geometry ----------
const f = (n) => +n.toFixed(1);
/** Chest band: a quadratic from the left side (where the ring is) to the right side. */
const A = [-72, -91], Q = [0, -66], B = [74, -96];
/** Point on the band's centre line at t (0…1) and its angle in degrees. */
function at(t) {
  const u = 1 - t;
  const x = u * u * A[0] + 2 * u * t * Q[0] + t * t * B[0];
  const y = u * u * A[1] + 2 * u * t * Q[1] + t * t * B[1];
  const dx = 2 * u * (Q[0] - A[0]) + 2 * t * (B[0] - Q[0]);
  const dy = 2 * u * (Q[1] - A[1]) + 2 * t * (B[1] - Q[1]);
  return [f(x), f(y), f((Math.atan2(dy, dx) * 180) / Math.PI)];
}
/** The band's centre line moved down by dy. */
const line = (dy = 0) => `M${A[0]} ${f(A[1] + dy)}Q${Q[0]} ${f(Q[1] + dy)} ${B[0]} ${f(B[1] + dy)}`;
/** Closed outline of a band w wide. */
const ribbon = (w) => {
  const h = w / 2;
  return `${line(-h)}L${B[0]} ${f(B[1] + h)}Q${Q[0]} ${f(Q[1] + h)} ${A[0]} ${f(A[1] + h)}Z`;
};
const tr = (x, y, a = 0, s = 1) => `translate(${f(x)} ${f(y)})${a ? ` rotate(${f(a)})` : ''}${s !== 1 ? ` scale(${s})` : ''}`;
/** Fragment placed on the band at each t, turned along it. */
const onBand = (ts, s, dy = 0) => ts.map((t, i) => {
  const [x, y, a] = at(t);
  return `<g transform="${tr(x, y, a)}${dy ? ` translate(0 ${dy})` : ''}">${typeof s === 'function' ? s(i) : s}</g>`;
}).join('');
const steps = (n, a = 0.06, b = 0.94) => Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));

/** The lead: from the ring on the left side, a loop in the air, then lying on the floor. */
const LP = [[-58, -88], [-98, -102], [-136, -78], [-128, -48], [-122, -24], [-90, -32], [-102, -12], [-110, 0], [-132, -1], [-144, -6]];
const LEAD = `M${LP[0].join(' ')}C${LP.slice(1, 4).flat().join(' ')}C${LP.slice(4, 7).flat().join(' ')}C${LP.slice(7, 10).flat().join(' ')}`;
const DENSE = (() => {
  const pts = [];
  for (let s = 0; s < 3; s++) {
    const [p0, p1, p2, p3] = LP.slice(s * 3, s * 3 + 4);
    for (let k = s ? 1 : 0; k <= 60; k++) {
      const t = k / 60, u = 1 - t;
      const c = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      pts.push([0, 1].map((j) => c[0] * p0[j] + c[1] * p1[j] + c[2] * p2[j] + c[3] * p3[j]));
    }
  }
  let len = 0;
  return pts.map((p, i) => {
    if (i) len += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
    return [p[0], p[1], len];
  });
})();
const LEN = DENSE[DENSE.length - 1][2];
/** n points spread evenly along the lead between fractions a and b: [x, y, angle]. */
const onLead = (n, a = 0, b = 1) => Array.from({ length: n }, (_, i) => {
  const want = LEN * (a + ((b - a) * i) / Math.max(1, n - 1));
  let k = DENSE.findIndex((d) => d[2] >= want);
  if (k < 1) k = 1;
  const [x0, y0] = DENSE[k - 1], [x1, y1] = DENSE[k];
  return [f(x1), f(y1), f((Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI)];
});

// ---------- parts ----------
const path = (d, stroke, w, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}"${extra}/>`;
/** Plain cord lead: outline, colour, a broken highlight. */
const cord = (col, ink, w = 4, hi = '') => lp(ink, w + 4) + lp(col, w) +
  (hi ? lp(hi, 1.3, ' opacity=".7" stroke-dasharray="9 11"') : '');
/** Hand loop at the end of the lead, on the floor. */
const loop = (col, ink, w = 3.5) => `<ellipse cx="-153" cy="-6" rx="10" ry="6" fill="none" stroke="${ink}" stroke-width="${w + 3.5}"/><ellipse cx="-153" cy="-6" rx="10" ry="6" fill="none" stroke="${col}" stroke-width="${w}"/>`;
/** Ring on the side where the lead is clipped on. */
const ring = (col, ink, r = 6) => `<circle cx="-58" cy="-88" r="${r}" fill="none" stroke="${ink}" stroke-width="5"/><circle cx="-58" cy="-88" r="${r}" fill="none" stroke="${col}" stroke-width="2.4"/>`;
/** Chest band w wide: fill, a shade along the lower half, a highlight along the upper one, outline. */
function band(w, fill, p, { inner = '', hi = p.light, shade = p.dark, ink = p.ink, sw = 3 } = {}) {
  const h = w / 2;
  return `<g clip-path="url(#${U}T)"><path d="${ribbon(w)}" fill="${fill}"/><g stroke-linecap="butt">${path(line(h * 0.55), shade, f(h * 0.7), ' opacity=".5"')}${hi ? path(line(-h * 0.5), hi, 1.8, ' opacity=".7"') : ''}${inner}</g>${sw ? path(ribbon(w), ink, sw) : ''}</g>`;
}
/** uid of the model being drawn (set by `wrap` right before the draw, so the helpers can clip to the torso). */
let U = '', K = 0;
/** Every model: a clip to the torso (the band goes round the back there), the lead path and a sparkle
 *  to reuse, then the drawing. */
const wrap = (draw) => (p, u) => {
  U = u;
  K = 0;
  return `<defs><clipPath id="${u}T"><path d="${TORSO}"/></clipPath><path id="${u}L" d="${LEAD}"/><path id="${u}S" d="${SP}"/></defs>${draw(p, u)}`;
};
/** The lead path stroked (reuses the path defined once in wrap). */
const lp = (stroke, w, extra = '') => `<use href="#${U}L" fill="none" stroke="${stroke}" stroke-width="${w}"${extra}/>`;
/** Wrap a fragment in the torso clip. */
const body = (s) => `<g clip-path="url(#${U}T)">${s}</g>`;
/** Dashed stitches along both edges of a band w wide. */
const stitch = (w, col, op = 0.8) => [-1, 1].map((s) => path(line(s * (w / 2 - 3)), col, 1.3, ` stroke-dasharray="3 3.5" opacity="${op}"`)).join('');
/** Closed clip to the band. */
const clip = (id, w) => `<clipPath id="${id}"><path d="${ribbon(w)}"/></clipPath>`;
const SP = 'M0 -10Q1.6 -1.6 10 0Q1.6 1.6 0 10Q-1.6 1.6 -10 0Q-1.6 -1.6 0 -10Z';
const sparks = (list, fill = '#fffbe0', st = '#d8931e') =>
  `<g fill="${fill}" stroke="${st}" stroke-width="1.3">${list.map(([x, y, s]) => `<use href="#${U}S" transform="${tr(x, y, 0, s)}"/>`).join('')}</g>`;
const glowDef = (id, c, o = 0.8) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity="${o}"/><stop offset=".5" stop-color="${c}" stop-opacity="${f(o * 0.35)}"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const star = (r, k = 0.45) => `M${Array.from({ length: 10 }, (_, i) => {
  const a = (Math.PI / 5) * i - Math.PI / 2, rr = i % 2 ? r * k : r;
  return `${f(Math.cos(a) * rr)} ${f(Math.sin(a) * rr)}`;
}).join('L')}Z`;
/** Round faceted gem (fill = gradient id). */
const gem = (x, y, r, id, ink) => `<g transform="${tr(x, y)}"><circle r="${r}" fill="url(#${id})" stroke="${ink}" stroke-width="${r > 5 ? 2.2 : 1.5}"/>${r > 4 ? `<path d="M${f(-r * 0.55)} ${f(-r * 0.1)}L0 ${f(-r * 0.6)}L${f(r * 0.55)} ${f(-r * 0.1)}L0 ${f(r * 0.62)}Z" fill="none" stroke="#fff" stroke-width="1" opacity=".5"/>` : ''}<circle cx="${f(-r * 0.35)}" cy="${f(-r * 0.4)}" r="${f(r * 0.26)}" fill="#fff"/></g>`;
/** Chain drawn with dashes: edge-on links in the gaps, flat links with a hole. d: a path or LEAD. */
function chain(d, m, s = 1) {
  const id = d === LEAD ? U + 'L' : `${U}c${K++}`;
  const u = (st, w, da, off) => `<use href="#${id}" stroke="${st}" stroke-width="${f(w * s)}" stroke-dasharray="${f(da[0] * s)} ${f(da[1] * s)}"${off ? ` stroke-dashoffset="${f(off * s)}"` : ''}/>`;
  return `${d === LEAD ? '' : `<defs><path id="${id}" d="${d}"/></defs>`}<g fill="none">${u(m.ink, 3.6, [4, 8], 5)}${u(m.light, 1.6, [4, 8], 5)}${u(m.ink, 7.4, [4, 8])}${u(m.base, 4.8, [4, 8])}${u(m.dark, 1.5, [2, 10], -1)}</g>`;
}

const GOLD = { base: '#ffc537', light: '#fff6c4', dark: '#c47f12', ink: '#7a4512' };
const ROSEGOLD = { base: '#f2b29a', light: '#ffe8dc', dark: '#c97c66', ink: '#6e3527' };
const SILVER = { base: '#d3d8e1', light: '#ffffff', dark: '#8f97a6', ink: '#4b5160' };

/** Palette: names in every gender, colours, any extra fields for the model. */
const P = (m, fm, n, pl, base, light, dark, ink, accent, accentInk, extra = {}) =>
  ({ name: { m, f: fm, n, pl }, base, light, dark, ink, accent, accentInk, ...extra });
const metal = (pal, mt) => ({ ...pal, accent: mt.base, accentInk: mt.ink });

// ---------- 01–04: coins ----------

// 01 A simple strap with white stitches.
const simple = (p) => cord(p.dark, p.ink, 4, p.light) + loop(p.base, p.ink) +
  band(9, p.base, p, { hi: '', inner: path(line(0), '#fff', 1.4, ' opacity=".6" stroke-dasharray="4 5"') }) + ring(p.accent, p.accentInk);

// 02 Wide padded strap with stitched edges and a side-release buckle.
function soft(p) {
  const [x, y, a] = at(0.8);
  return cord(p.base, p.ink, 5, p.light) + loop(p.dark, p.ink, 4) +
    band(14, p.base, p, { inner: stitch(14, p.light) + path(line(0), p.light, 3, ' opacity=".35"') }) +
    `<g transform="${tr(x, y, a)}"><rect x="-7" y="-10" width="14" height="20" rx="4" fill="${p.dark}" stroke="${p.ink}" stroke-width="2.5"/><path d="M-2 -6V6M2 -6V6" stroke="${p.ink}" stroke-width="1.6"/></g>` +
    ring(p.accent, p.accentInk);
}

// 03 Sporty strap with a shiny reflective stripe, on the lead too.
const reflect = (p) => cord(p.base, p.ink, 5) + lp('#eef2f7', 2, ' stroke-dasharray="7 6"') + loop(p.dark, p.ink, 4) +
  band(12, p.base, p, { hi: '', inner: path(line(0), '#e6ebf2', 4.6) + path(line(-0.8), '#fff', 1.6, ' stroke-dasharray="2 9"') }) +
  ring(SILVER.base, SILVER.ink);

// 04 Vest harness: a mesh panel on the chest with bound edges.
function vest(p, u) {
  const panel = 'M-80 -98Q0 -70 80 -102L82 -62Q0 -44 -82 -58Z';
  return `<defs><pattern id="${u}m" width="7" height="7" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="${p.base}"/><circle cx="3.5" cy="3.5" r="1.5" fill="${p.dark}" opacity=".55"/></pattern></defs>` +
    cord(p.dark, p.ink, 4, p.light) + loop(p.base, p.ink) +
    body(`<path d="${panel}" fill="url(#${u}m)" stroke="${p.ink}" stroke-width="3"/>` +
    path('M-82 -60Q0 -47 82 -64', p.ink, 8) + path('M-82 -60Q0 -47 82 -64', p.accent, 4.5)) +
    band(10, p.dark, p, { shade: p.ink, inner: path(line(0), p.accent, 1.4, ' stroke-dasharray="3 3"') }) +
    `<rect x="-7" y="-76" width="14" height="9" rx="2.5" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2" transform="rotate(-1 0 -72)"/>` +
    ring(p.accent, p.accentInk);
}

// ---------- 05–08: ★5 ----------

// 05 Polka dots on the strap and on the lead.
const dots = (p) => cord(p.base, p.ink, 4.5) + lp('#fff', 2.6, ' stroke-dasharray="0 9"') + loop(p.base, p.ink) +
  band(12, p.base, p, { inner: onBand(steps(11), (i) => `<circle cy="${i % 2 ? 2.4 : -2.2}" r="2.2" fill="#fff"/>`) }) +
  ring(p.accent, p.accentInk);

// 06 Little hearts and a heart tag at the chest.
function hearts(p, u) {
  return `<defs>${rgrad(u + 'h', '#fff', p.accent, p.accentInk)}</defs>` + cord(p.dark, p.ink, 4, p.light) + loop(p.base, p.ink) +
    band(11, p.base, p, { inner: `<g fill="${p.accent}">${onBand([0.1, 0.27, 0.73, 0.9], heart(0.3))}</g>` }) +
    `<circle cx="0" cy="-73" r="3.6" fill="none" stroke="${p.accentInk}" stroke-width="3.6"/><circle cx="0" cy="-73" r="3.6" fill="none" stroke="${p.accent}" stroke-width="1.6"/>` +
    `<g transform="translate(0 -61)" fill="url(#${u}h)" stroke="${p.accentInk}" stroke-width="3">${heart(0.72)}</g><circle cx="-4.5" cy="-65" r="1.8" fill="#fff"/>` +
    `<g transform="translate(-153 -13)" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.5">${heart(0.4)}</g>` +
    ring(p.accent, p.accentInk);
}

// 07 Tartan strap with a brass buckle.
function plaid(p, u) {
  const [x, y, a] = at(0.82);
  return `<defs><pattern id="${u}t" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${p.base}"/><path d="M0 2H10M2 0V10" stroke="${p.dark}" stroke-width="4" opacity=".55"/><path d="M0 7H10M7 0V10" stroke="${p.accent}" stroke-width="1.1"/></pattern></defs>` +
    cord(p.dark, p.ink, 4, p.light) + loop(p.dark, p.ink) +
    band(13, `url(#${u}t)`, p, { shade: p.ink, hi: '' }) +
    `<g transform="${tr(x, y, a)}"><rect x="-6" y="-9.5" width="12" height="19" rx="2.5" fill="none" stroke="${GOLD.ink}" stroke-width="5"/><rect x="-6" y="-9.5" width="12" height="19" rx="2.5" fill="none" stroke="${GOLD.base}" stroke-width="2.4"/><path d="M-5 0H6" stroke="${GOLD.ink}" stroke-width="2"/></g>` +
    ring(GOLD.base, GOLD.ink);
}

// 08 A big bow at the chest.
function bow(p) {
  const loops = 'M0 0C-8 -11 -22 -13 -22 -1C-22 9 -8 8 0 0ZM0 0C8 -11 22 -13 22 -1C22 9 8 8 0 0Z';
  const tails = 'M-3 2L-12 17L-6 15L-3 20L1 4ZM3 2L12 17L6 15L3 20L-1 4Z';
  return cord(p.base, p.ink, 4.5, p.light) + loop(p.base, p.ink) + band(10, p.base, p, { inner: stitch(10, '#fff', 0.6) }) +
    `<g transform="translate(0 -79) scale(1.1)" stroke="${p.ink}" stroke-width="2.6"><path d="${tails}" fill="${p.dark}"/><path d="${loops}" fill="${p.base}"/>` +
    `<path d="M-6 -2Q-14 -6 -18 -2M6 -2Q14 -6 18 -2" fill="none" stroke="${p.dark}" stroke-width="1.8"/><path d="M-17 -5Q-15 -9 -11 -9M11 -9Q15 -9 17 -5" fill="none" stroke="#fff" stroke-width="1.6" opacity=".8"/>` +
    `<ellipse rx="5" ry="6" fill="${p.light}"/></g>` + ring(p.accent, p.accentInk);
}

// ---------- 09–12: ★15 ----------

// 09 Denim with orange stitches, a pocket with a paw and copper rivets.
function denim(p, u) {
  const CU = '#d98a3a';
  return `<defs><pattern id="${u}t" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="${p.base}"/><path d="M0 4L4 0" stroke="${p.light}" stroke-width="1" opacity=".45"/></pattern></defs>` +
    cord(p.base, p.ink, 5) + lp(p.accent, 1.2, ' stroke-dasharray="3 3"') + loop(p.dark, p.ink, 4) +
    band(14, `url(#${u}t)`, p, { inner: stitch(14, p.accent, 1) }) +
    `<g transform="translate(0 -78)"><path d="M-12 -9H12V4Q0 12 -12 4Z" fill="url(#${u}t)" stroke="${p.ink}" stroke-width="2.6"/>` +
    `<path d="M-9 -6H9V3Q0 9 -9 3Z" fill="none" stroke="${p.accent}" stroke-width="1.2" stroke-dasharray="2.5 2"/>` +
    `<g fill="${p.accent}"><ellipse cy="2" rx="3.4" ry="2.8"/><circle cx="-3.6" cy="-2.4" r="1.4"/><circle cx="0" cy="-3.8" r="1.4"/><circle cx="3.6" cy="-2.4" r="1.4"/></g>` +
    `<g fill="${CU}" stroke="#6b3a12" stroke-width="1.2"><circle cx="-10" cy="-7" r="2"/><circle cx="10" cy="-7" r="2"/></g></g>` +
    `<g fill="${CU}" stroke="#6b3a12" stroke-width="1.2">${onBand([0.18, 0.82], '<circle r="2.4"/>')}</g>` + ring(CU, '#6b3a12');
}

// 10 Braided two-tone cord strap, rope lead with a wooden bead.
function braid(p, u) {
  const [bx, by] = onLead(1, 0.06)[0];
  return `<defs><ellipse id="${u}e" rx="3.6" ry="7" stroke="${p.ink}" stroke-width="1.3"/></defs>` +
    lp(p.ink, 9) + lp(p.base, 5) + lp(p.accent, 5, ' stroke-dasharray="4 4" stroke-linecap="butt"') +
    loop(p.accent, p.ink, 4) + body(`<path d="${ribbon(13)}" fill="${p.dark}"/>` +
    onBand(steps(21, 0.02, 0.98), (i) => `<use href="#${u}e" transform="rotate(35)" fill="${i % 2 ? p.accent : p.base}"/>`) +
    path(ribbon(13), p.ink, 3)) +
    `<circle cx="${bx}" cy="${by}" r="5.5" fill="#c98a52" stroke="#5a3418" stroke-width="2.4"/><circle cx="${bx - 1.8}" cy="${by - 1.8}" r="1.5" fill="#fff" opacity=".7"/>` +
    ring(p.light, p.ink);
}

// 11 Flowers along the strap, a big one at the chest, leaves.
function flowers(p, u) {
  const fl = `<g id="${u}f"><g fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.2">${[0, 72, 144, 216, 288].map((a) => `<circle cx="${f(Math.cos(a * Math.PI / 180 - 1.57) * 3.8)}" cy="${f(Math.sin(a * Math.PI / 180 - 1.57) * 3.8)}" r="3.2"/>`).join('')}</g><circle r="2.3" fill="#ffd25e" stroke="#9a5a14" stroke-width="1"/></g>`;
  const [lx, ly] = onLead(1, 0.5)[0];
  return `<defs>${fl}</defs>` + cord(p.dark, p.ink, 4, p.light) + loop(p.base, p.ink) +
    band(11, p.base, p, { inner: stitch(11, p.light, 0.7) }) + onBand([0.13, 0.3, 0.7, 0.87], `<use href="#${u}f"/>`) +
    `<g stroke="#1d5a3a" stroke-width="1.8" fill="#5fc27e"><path d="M-6 -76Q-18 -80 -22 -70Q-12 -66 -6 -76Z"/><path d="M6 -76Q18 -80 22 -70Q12 -66 6 -76Z"/></g>` +
    `<use href="#${u}f" transform="translate(0 -78) scale(1.7)"/><use href="#${u}f" transform="translate(${lx} ${ly}) scale(1.2)"/>` +
    `<use href="#${u}f" transform="translate(-153 -12) scale(.9)"/>` + ring(p.accent, p.accentInk);
}

// 12 Hiking harness: edge stripes, side buckle, a little pouch, a carabiner.
function hiking(p) {
  const [x, y, a] = at(0.7);
  return cord(p.base, p.ink, 5) + lp(p.accent, 1.6) + loop(p.dark, p.ink, 4) +
    band(13, p.base, p, { inner: path(line(-4), p.accent, 1.8) + path(line(4), p.accent, 1.8) }) +
    `<g transform="${tr(x, y, a)}"><rect x="-6.5" y="-9.5" width="13" height="19" rx="4" fill="#2f2c36" stroke="#0d0b10" stroke-width="2.4"/><path d="M-2 -5V5M2 -5V5" stroke="#6b6680" stroke-width="1.5"/></g>` +
    `<g transform="translate(44 -76) rotate(-10)"><rect x="-10" y="-4" width="20" height="18" rx="5" fill="${p.dark}" stroke="${p.ink}" stroke-width="2.6"/>` +
    `<path d="M-10 0Q-10 -5 -5 -5H5Q10 -5 10 0V5Q0 9 -10 5Z" fill="${p.base}" stroke="${p.ink}" stroke-width="2.4"/><circle cy="5" r="2.2" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.3"/></g>` +
    `<path d="M-63 -95Q-52 -97 -52 -88Q-52 -79 -60 -79Q-66 -79 -66 -86" fill="none" stroke="${SILVER.ink}" stroke-width="5"/><path d="M-63 -95Q-52 -97 -52 -88Q-52 -79 -60 -79Q-66 -79 -66 -86" fill="none" stroke="${SILVER.base}" stroke-width="2.4"/>`;
}

// ---------- 13–16: ★29 ----------

// 13 Leather with shiny studs and a metal buckle.
function leather(p, u) {
  const [x, y, a] = at(0.84);
  return `<defs>${rgrad(u + 's', '#fff', p.accent, p.accentInk)}<circle id="${u}d" r="3.3" fill="url(#${u}s)" stroke="${p.accentInk}" stroke-width="1.3"/></defs>` +
    cord(p.base, p.ink, 5, p.light) + loop(p.base, p.ink, 4) +
    band(13, p.base, p, { inner: stitch(13, p.light, 0.5) }) +
    onBand([0.1, 0.2, 0.3, 0.4, 0.6, 0.7], `<use href="#${u}d"/>`) +
    `<circle cx="0.5" cy="-80" r="6.5" fill="url(#${u}s)" stroke="${p.accentInk}" stroke-width="2"/><circle cx="-1.5" cy="-82" r="1.6" fill="#fff"/>` +
    `<g transform="${tr(x, y, a)}"><rect x="-6" y="-10" width="12" height="20" rx="2" fill="none" stroke="${p.accentInk}" stroke-width="5"/><rect x="-6" y="-10" width="12" height="20" rx="2" fill="none" stroke="${p.accent}" stroke-width="2.6"/><path d="M-6 0H8" stroke="${p.accentInk}" stroke-width="2.4"/></g>` +
    `<ellipse cx="-66" cy="-91" rx="7" ry="3.5" transform="rotate(-20 -66 -91)" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2"/>` +
    ring(p.accent, p.accentInk);
}

// 14 Velvet with a soft sheen, gold bead trim, a brooch and a little tassel.
function velvet(p, u) {
  return `<defs>${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}${rgrad(u + 'j', '#fff', p.accent, p.accentInk)}</defs>` +
    cord(p.base, p.ink, 5) + lp(GOLD.base, 2, ' stroke-dasharray="0 6"') + loop(GOLD.base, GOLD.ink, 3.5) +
    band(14, p.base, p, { hi: '', inner: path(line(-1), p.light, 5, ' opacity=".35"') + path(line(-1.5), '#fff', 1.4, ' opacity=".45"') }) +
    body(path(line(-7), GOLD.base, 2.6, ' stroke-dasharray="0 5.5"') + path(line(7), GOLD.base, 2.6, ' stroke-dasharray="0 5.5"')) +
    `<circle cx="0.5" cy="-80" r="9" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="2.2"/>` + gem(0.5, -80, 5, u + 'j', p.accentInk) +
    `<g transform="translate(-58 -88)"><path d="M0 0V8" stroke="${GOLD.ink}" stroke-width="2"/><path d="M-4 15Q-4 7 0 7Q4 7 4 15Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.8"/><circle cy="7" r="2.6" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.4"/></g>` +
    ring(GOLD.base, GOLD.ink);
}

// 15 Fluffy fur strap on a satin band, a gold heart clasp, a pompom on the hand loop.
function fluffy(p, u) {
  const pts = steps(12, 0.04, 0.96).map((t) => at(t));
  const puff = (fill, st, w) => pts.map(([x, y], i) => `<circle cx="${x}" cy="${f(y + (i % 2 ? 1.2 : -1.2))}" r="7.4" fill="${fill}"${st ? ` stroke="${st}" stroke-width="${w}"` : ''}/>`).join('');
  const tufts = pts.map(([x, y], i) => `M${f(x - 3)} ${f(y + (i % 2 ? 4 : 2))}q3 -3 6 0`).join('');
  return `<defs>${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}</defs>` + cord(p.base, p.ink, 4, p.light) + loop(p.base, p.ink) +
    body(puff(p.ink, p.ink, 5) + puff(p.light, '', 0) + path(tufts, p.dark, 1.4, ' opacity=".6"') + path(line(-3), '#fff', 2.4, ' opacity=".7" stroke-dasharray="5 9"')) +
    `<g transform="translate(0 -77)" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="2.6">${heart(0.62)}</g><circle cx="-3.6" cy="-80.5" r="1.6" fill="#fff"/>` +
    `<g transform="translate(-153 -15)" stroke="${p.ink}" stroke-width="2.6" fill="${p.light}"><circle cx="-4.5" cy="2" r="5.5"/><circle cx="4.5" cy="2" r="5.5"/><circle cy="-3" r="6.2"/></g><circle cx="-155" cy="-20" r="2" fill="#fff"/>` +
    ring(GOLD.base, GOLD.ink);
}

// 16 A string of pearls on a satin ribbon, a pearl drop, a pearl lead.
function pearls(p, u) {
  return `<defs>${rgrad(u + 'p', p.light, p.base, p.dark)}<circle id="${u}q" r="4.3" fill="url(#${u}p)" stroke="${p.ink}" stroke-width="1.3"/>${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}</defs>` +
    lp(p.accentInk, 3.6) + lp(p.accent, 1.8) + lp(p.ink, 6.6, ' stroke-dasharray="0 7"') + lp(p.dark, 4.4, ' stroke-dasharray="0 7"') +
    lp(p.base, 3.4, ' stroke-dasharray="0 7" stroke-dashoffset="-.4"') + lp('#fff', 1.4, ' stroke-dasharray="0 7" stroke-dashoffset="-.9"') +
    loop(p.accent, p.accentInk, 3) +
    body(`<path d="${ribbon(6)}" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2"/>`) +
    onBand(steps(14, 0.08, 0.92), `<use href="#${u}q"/>`) +
    `<path d="M0 -76V-71" stroke="${GOLD.ink}" stroke-width="2"/><circle cx="0" cy="-62" r="7.5" fill="url(#${u}p)" stroke="${p.ink}" stroke-width="2"/>` +
    `<path d="M-5 -68Q0 -74 5 -68Q0 -66 -5 -68Z" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.6"/><circle cx="-2.6" cy="-64.5" r="2" fill="#fff"/>` +
    sparks([[20, -66, 0.45], [-28, -64, 0.35]], '#fff', p.dark) + ring(GOLD.base, GOLD.ink);
}

// ---------- 17–20: ★59 ----------

// 17 Little feathered wings at the shoulders, a gold winged heart.
function wings(p, u) {
  const W = 'M0 0C2 -14 14 -28 36 -32C33 -26 33 -22 29 -18C34 -17 35 -13 33 -9C28 -9 25 -6 21 -4C20 -1 12 2 0 0Z';
  const wing = `<g id="${u}w"><path d="${W}" fill="${p.light}" stroke="${p.ink}" stroke-width="3"/><path d="M4 -6Q16 -14 30 -18M4 -2Q14 -6 24 -6M6 -12Q16 -22 32 -28" fill="none" stroke="${p.dark}" stroke-width="1.6" opacity=".7"/><path d="M5 -10Q9 -20 20 -25" fill="none" stroke="#fff" stroke-width="2" opacity=".8"/></g>`;
  return `<defs>${wing}${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}</defs>` +
    `<use href="#${u}w" transform="translate(56 -86) rotate(28)"/><use href="#${u}w" transform="translate(-54 -84) rotate(-28) scale(-1 1)"/>` +
    cord(p.base, p.ink, 4) + lp(GOLD.base, 1.6, ' stroke-dasharray="5 7"') + loop(GOLD.base, GOLD.ink) +
    band(11, p.base, p, { inner: path(line(0), GOLD.base, 1.5, ' stroke-dasharray="0 5"') }) +
    `<g transform="translate(0 -79) scale(.55)"><use href="#${u}w" transform="translate(5 2) rotate(10)"/><use href="#${u}w" transform="translate(-5 2) rotate(-10) scale(-1 1)"/></g>` +
    `<g transform="translate(0 -78)" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="2.4">${heart(0.55)}</g><circle cx="-3" cy="-81" r="1.5" fill="#fff"/>` +
    sparks([[-88, -118, 0.55], [92, -126, 0.6], [-30, -62, 0.35]]) + ring(GOLD.base, GOLD.ink);
}

// 18 Night sky: a starfield strap, gold stars, a crescent moon charm.
function starry(p, u) {
  const S = star(5);
  return `<defs><pattern id="${u}n" width="11" height="9" patternUnits="userSpaceOnUse"><rect width="11" height="9" fill="${p.base}"/><circle cx="2" cy="2" r=".8" fill="#fff"/><circle cx="8" cy="6.5" r=".6" fill="#fff" opacity=".8"/></pattern>${rgrad(u + 'g', '#fff', p.accent, p.accentInk)}</defs>` +
    cord(p.base, p.ink, 4.5) + lp(p.accent, 2, ' stroke-dasharray="0 7"') + loop(p.accent, p.accentInk) +
    `<path transform="translate(-153 -12) scale(1.2)" d="${S}" fill="url(#${u}g)" stroke="${p.accentInk}" stroke-width="1.6"/>` +
    band(13, `url(#${u}n)`, p, { hi: p.light }) +
    `<g fill="url(#${u}g)" stroke="${p.accentInk}" stroke-width="1.3">${onBand([0.12, 0.3, 0.7, 0.88], (i) => `<path d="${S}" transform="scale(${i % 2 ? 0.8 : 1})"/>`)}</g>` +
    `<path d="M0 -76V-72" stroke="${p.accentInk}" stroke-width="2"/>` +
    `<path d="M5 -70A10 10 0 1 0 6 -51A8 8 0 1 1 5 -70Z" fill="url(#${u}g)" stroke="${p.accentInk}" stroke-width="2.2"/>` +
    `<path transform="translate(5 -61) scale(.55)" d="${S}" fill="#fff" stroke="${p.accentInk}" stroke-width="2"/>` +
    sparks([[-90, -112, 0.6], [90, -118, 0.5], [24, -60, 0.4], [-118, -40, 0.4]], '#fff', p.accent);
}

// 19 Rainbow stripes, a rainbow lead and a cloud charm.
function rainbow(p) {
  const rb = p.rb, w = 15, h = w / 2;
  const stripes = rb.map((c, i) => path(line(-h + ((i + 0.5) * w) / rb.length), c, f(w / rb.length + 0.4))).join('');
  const cloud = 'M-11 4Q-17 4 -16 -1Q-15 -6 -9 -5Q-8 -12 0 -12Q8 -12 9 -5Q15 -6 16 -1Q17 4 11 4Z';
  return lp(p.ink, 12) + lp(rb[0], 9.4) + lp(rb[2], 6.4) + lp(rb[4], 3) +
    loop(rb[3], p.ink, 4) +
    body(`<path d="${ribbon(w)}" fill="${rb[0]}"/><g stroke-linecap="butt">${stripes}${path(line(-h + 1.5), '#fff', 1.4, ' opacity=".6"')}</g>${path(ribbon(w), p.ink, 3)}`) +
    `<g transform="translate(0 -70)"><path d="${cloud}" fill="#fff" stroke="${p.ink}" stroke-width="2.6"/><path d="M-9 0Q0 3 9 0" fill="none" stroke="#c9d6ee" stroke-width="2"/><circle cx="-4" cy="-4" r="1.3" fill="${p.ink}"/><circle cx="4" cy="-4" r="1.3" fill="${p.ink}"/></g>` +
    sparks([[-24, -62, 0.4], [26, -64, 0.45], [-92, -112, 0.55], [94, -118, 0.5], [-120, -36, 0.4]]) + ring(GOLD.base, GOLD.ink);
}

// 20 Silver strap set with crystals, a crystal drop, crystal beads on the lead.
function crystal(p, u) {
  const G = `<g id="${u}c"><path d="M0 -5.5L4.5 0L0 5.5L-4.5 0Z" fill="url(#${u}x)" stroke="${p.accentInk}" stroke-width="1.2"/><path d="M-4.5 0H4.5M0 -5.5L-1.5 0L0 5.5" fill="none" stroke="#fff" stroke-width=".8" opacity=".7"/></g>`;
  return `<defs>${rgrad(u + 'x', '#fff', p.accent, p.accentInk)}${G}${glowDef(u + 'o', p.accent, 0.7)}</defs>` +
    lp(SILVER.ink, 7) + lp(SILVER.base, 3.2) + onLead(7, 0.1, 0.9).map(([x, y, a]) => `<use href="#${u}c" transform="${tr(x, y, a + 90, 0.75)}"/>`).join('') +
    loop(SILVER.base, SILVER.ink, 3.5) +
    band(10, SILVER.base, SILVER, { hi: '#fff' }) + body(onBand(steps(9, 0.08, 0.92), (i) => `<use href="#${u}c" transform="scale(${i % 2 ? 0.75 : 1.1})"/>`)) +
    `<circle cx="0" cy="-62" r="17" fill="url(#${u}o)"/><path d="M0 -76V-73" stroke="${SILVER.ink}" stroke-width="2"/>` +
    `<path d="M0 -73L8 -64L0 -48L-8 -64Z" fill="url(#${u}x)" stroke="${p.accentInk}" stroke-width="2"/><path d="M-8 -64H8M0 -73L-2.5 -64L0 -48M0 -73L2.5 -64" fill="none" stroke="#fff" stroke-width="1" opacity=".75"/>` +
    sparks([[-12, -54, 0.45], [14, -72, 0.35], [-88, -114, 0.6], [92, -120, 0.55], [-130, -30, 0.4]], '#fff', p.accentInk) +
    ring(SILVER.base, SILVER.ink);
}

// ---------- 21–24: ★99 ----------

// 21 Gold chain harness with a glowing gem medallion and a chain lead.
function goldChain(p, u) {
  const m = p.mt;
  return `<defs>${rgrad(u + 'g', m.light, m.base, m.dark)}${rgrad(u + 'j', '#fff', p.accent, p.accentInk)}${glowDef(u + 'o', '#ffe27a', 0.85)}</defs>` +
    chain(LEAD, m, 0.9) + `<ellipse cx="-153" cy="-6" rx="10" ry="6" fill="none" stroke="${m.ink}" stroke-width="7"/><ellipse cx="-153" cy="-6" rx="10" ry="6" fill="none" stroke="${m.base}" stroke-width="3.6"/>` +
    gem(-153, -12, 3.6, u + 'j', p.accentInk) +
    body(chain(line(-3.5), m, 1) + chain(line(4), m, 1)) +
    `<circle cx="0" cy="-76" r="26" fill="url(#${u}o)"/>` +
    [0.28, 0.72].map((t) => { const [x, y] = at(t); return `<circle cx="${x}" cy="${y}" r="5.4" fill="url(#${u}g)" stroke="${m.ink}" stroke-width="1.8"/>${gem(x, y, 3, u + 'j', p.accentInk)}`; }).join('') +
    `<path d="M0 -92L13 -82L9 -66L-9 -66L-13 -82Z" fill="url(#${u}g)" stroke="${m.ink}" stroke-width="2.4"/>` +
    `<g fill="${m.light}">${[[0, -88], [9.5, -81], [6.5, -69.5], [-6.5, -69.5], [-9.5, -81]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.3"/>`).join('')}</g>` +
    gem(0, -78, 6.2, u + 'j', p.accentInk) +
    `<path d="M0 -66V-62" stroke="${m.ink}" stroke-width="2"/><path d="M0 -62L4 -56L0 -50L-4 -56Z" fill="url(#${u}j)" stroke="${p.accentInk}" stroke-width="1.5"/>` +
    sparks([[24, -60, 0.45], [-90, -116, 0.7], [94, -122, 0.6], [-118, -38, 0.5], [-160, -26, 0.4]]) +
    ring(m.base, m.ink, 6.5);
}

// 22 Armour: overlapping metal plates with rivets, a chest shield with a glowing gem.
function armour(p, u) {
  const plate = `<g id="${u}p"><rect x="-10" y="-8.5" width="20" height="17" rx="4" fill="url(#${u}m)" stroke="${p.ink}" stroke-width="2.4"/><path d="M-7 -5.5H6" stroke="#fff" stroke-width="1.5" opacity=".7"/><circle cx="-6" cy="4" r="1.4" fill="${p.trim}"/><circle cx="6" cy="4" r="1.4" fill="${p.trim}"/></g>`;
  const shield = 'M0 -15L14 -11Q15 5 0 15Q-15 5 -14 -11Z';
  return `<defs><linearGradient id="${u}m" x1="0" y1="0" x2=".2" y2="1"><stop offset="0" stop-color="${p.light}"/><stop offset=".5" stop-color="${p.base}"/><stop offset="1" stop-color="${p.dark}"/></linearGradient>${plate}${rgrad(u + 'j', '#fff', p.accent, p.accentInk)}${glowDef(u + 'o', p.accent, 0.8)}</defs>` +
    chain(LEAD, p, 0.9) + `<ellipse cx="-153" cy="-6" rx="10" ry="6" fill="none" stroke="${p.ink}" stroke-width="7"/><ellipse cx="-153" cy="-6" rx="10" ry="6" fill="none" stroke="${p.base}" stroke-width="3.6"/>` +
    band(9, p.dark, { ...p, light: p.base, dark: p.ink }) + body(onBand([0.08, 0.19, 0.3, 0.92, 0.81, 0.7], `<use href="#${u}p"/>`)) +
    `<circle cx="0" cy="-76" r="28" fill="url(#${u}o)"/>` +
    `<g transform="translate(0 -76) scale(1.3)"><path d="${shield}" fill="url(#${u}m)" stroke="${p.ink}" stroke-width="2.2"/><path d="M0 -11.5L10.5 -8.5Q11 3.5 0 11Q-11 3.5 -10.5 -8.5Z" fill="none" stroke="${p.trim}" stroke-width="1.8"/>` +
    `<path d="M-8 -7Q-8 -1 -4 4" fill="none" stroke="#fff" stroke-width="1.4" opacity=".7"/></g>` +
    gem(0, -76, 6, u + 'j', p.accentInk) +
    sparks([[-28, -94, 0.5], [26, -58, 0.45], [-92, -114, 0.7], [92, -120, 0.6], [-118, -36, 0.5]], '#fff', p.accent) +
    ring(p.base, p.ink, 6.5);
}

// 23 Royal: velvet with ermine edges, gold braid, a crowned crest with a paw, tasselled lead.
function royal(p, u) {
  const crest = 'M-11 -12H11V0Q11 10 0 15Q-11 10 -11 0Z';
  const crown = 'M-10 0L-11 -10L-5 -5L0 -12L5 -5L11 -10L10 0Z';
  const erm = (dy) => path(line(dy), '#fffaf2', 4.6) + path(line(dy), '#1a1418', 2.2, ' stroke-dasharray="1.6 8.4"');
  return `<defs>${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}${rgrad(u + 'j', '#fff', '#e8434f', '#5e0f18')}${glowDef(u + 'o', '#ffe27a', 0.8)}</defs>` +
    cord(p.base, p.ink, 5) + lp(GOLD.base, 2.2, ' stroke-dasharray="3 3"') + loop(GOLD.base, GOLD.ink, 3.5) +
    `<g transform="translate(-153 0)"><path d="M-4 16Q-5 5 0 5Q5 5 4 16Z" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.8"/><circle cy="4" r="3" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.6"/></g>` +
    body(`<path d="${ribbon(19)}" fill="${p.ink}"/>`) + band(13, p.base, p, { sw: 0, inner: path(line(0), GOLD.base, 1.8, ' stroke-dasharray="3 2"') }) +
    body(`<g stroke-linecap="butt">${erm(-7.5)}${erm(7.5)}</g>${path(ribbon(19.5), p.ink, 2.4)}`) +
    `<circle cx="0" cy="-76" r="30" fill="url(#${u}o)"/>` +
    `<g transform="translate(0 -73)"><path d="${crest}" fill="${p.accent}" stroke="${GOLD.ink}" stroke-width="5"/><path d="${crest}" fill="${p.accent}" stroke="url(#${u}g)" stroke-width="2.6"/>` +
    `<g fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width=".8"><ellipse cy="4" rx="4" ry="3.2"/><circle cx="-4.2" cy="-1.6" r="1.6"/><circle cx="-1.4" cy="-4" r="1.6"/><circle cx="1.6" cy="-4" r="1.6"/><circle cx="4.3" cy="-1.6" r="1.6"/></g>` +
    `<g transform="translate(0 -13)"><path d="${crown}" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="2"/><circle cy="-3" r="1.8" fill="url(#${u}j)"/></g></g>` +
    sparks([[-24, -94, 0.5], [22, -94, 0.4], [-90, -116, 0.7], [94, -122, 0.6], [-118, -36, 0.5]]) +
    ring(GOLD.base, GOLD.ink, 6.5);
}

// 24 Dragon: a scaled strap with golden spikes, a glowing dragon-eye gem, a scaled tail lead with a spade tip.
function dragon(p, u) {
  const [ex, ey, ea] = onLead(2, 0.97, 1)[1];
  return `<defs><pattern id="${u}s" width="8" height="6" patternUnits="userSpaceOnUse"><rect width="8" height="6" fill="${p.base}"/><path d="M0 6Q4 0 8 6M-4 3Q0 -3 4 3M4 3Q8 -3 12 3" fill="none" stroke="${p.dark}" stroke-width="1.2"/><path d="M2 5Q4 3 6 5" fill="none" stroke="${p.light}" stroke-width=".8" opacity=".7"/></pattern>` +
    `${rgrad(u + 'e', '#fff', p.accent, p.accentInk)}${rgrad(u + 'g', p.sp[1], p.sp[0], p.sp[2])}${glowDef(u + 'o', p.accent, 0.9)}</defs>` +
    lp(p.ink, 10) + lp(p.base, 6.4) + lp(p.dark, 6.4, ' stroke-dasharray="2 5" stroke-linecap="butt"') + lp(p.sp[0], 1.8, ' stroke-dasharray="0 7"') +
    `<path transform="${tr(ex, ey, ea)}" d="M2 0Q10 -9 18 -11Q15 -4 22 0Q15 4 18 11Q10 9 2 0Z" fill="url(#${u}g)" stroke="${p.sp[3]}" stroke-width="2"/>` +
    `<g fill="url(#${u}g)" stroke="${p.sp[3]}" stroke-width="1.6">${onBand(steps(9, 0.08, 0.92), (i) => `<path d="M-4 0L0 ${i % 2 ? -8 : -10}L4 0Z"/>`, -5.5)}</g>` +
    band(14, `url(#${u}s)`, p, { hi: p.light }) +
    `<circle cx="0" cy="-77" r="28" fill="url(#${u}o)"/>` +
    `<path d="M-15 -78Q0 -94 15 -78Q0 -62 -15 -78Z" fill="url(#${u}g)" stroke="${p.sp[3]}" stroke-width="2.4"/>` +
    `<path d="M-11 -78Q0 -89 11 -78Q0 -67 -11 -78Z" fill="url(#${u}e)" stroke="${p.accentInk}" stroke-width="1.6"/>` +
    `<ellipse cx="0" cy="-78" rx="1.8" ry="6" fill="#140a0a"/><circle cx="-4" cy="-81" r="1.6" fill="#fff"/>` +
    sparks([[-26, -62, 0.45], [26, -64, 0.4], [-92, -114, 0.7], [94, -120, 0.6], [-118, -34, 0.5]], '#fff', p.accent) +
    `<circle cx="-58" cy="-88" r="6.5" fill="none" stroke="${p.sp[3]}" stroke-width="5"/><circle cx="-58" cy="-88" r="6.5" fill="none" stroke="${p.sp[0]}" stroke-width="2.6"/>`;
}

// ---------- palettes for special models ----------
const DENIM = [
  P('голубой', 'голубая', 'голубое', 'голубые', '#7fa6d6', '#c4d9f2', '#5279ae', '#22385e', '#f0a23a', '#8a5410'),
  P('синий', 'синяя', 'синее', 'синие', '#3d5c93', '#7d9bcf', '#27406e', '#121f3d', '#f0a23a', '#8a5410'),
  P('чёрный', 'чёрная', 'чёрное', 'чёрные', '#4a4a55', '#8a8a99', '#2e2e36', '#121216', '#e9e2d4', '#5e5648'),
  P('розовый', 'розовая', 'розовое', 'розовые', '#e98fb0', '#ffc9dc', '#c2628a', '#6a2443', '#fff3f7', '#6a2443'),
  P('белый', 'белая', 'белое', 'белые', '#eef0f4', '#ffffff', '#c8ccd6', '#5e6270', '#f0a23a', '#8a5410'),
];
const VELVET = [
  P('бордовый', 'бордовая', 'бордовое', 'бордовые', '#9e2342', '#e2647f', '#6a1229', '#3a0714', '#7cc4f2', '#1f4d73'),
  P('синий', 'синяя', 'синее', 'синие', '#2f4aa8', '#7f98ea', '#1d2f75', '#0d1640', '#ff5a6a', '#6e0f1f'),
  P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#16805a', '#6fd3a8', '#0c5a3d', '#05301f', '#ff8fb1', '#8a2546'),
  P('фиолетовый', 'фиолетовая', 'фиолетовое', 'фиолетовые', '#6d3aa8', '#b78ae8', '#4a2276', '#220c3d', '#ffd25e', '#8f5a12'),
  P('чёрный', 'чёрная', 'чёрное', 'чёрные', '#2e2a36', '#6e6680', '#1a1720', '#08070a', '#e8434f', '#5e0f18'),
];
const PEARL = [
  P('белый', 'белая', 'белое', 'белые', '#f3eee6', '#ffffff', '#cfc4b6', '#6b6058', '#ff8fb1', '#8a2546'),
  P('розовый', 'розовая', 'розовое', 'розовые', '#f8cdd8', '#ffffff', '#d895a8', '#7a3a4c', '#b195e8', '#43306f'),
  P('чёрный', 'чёрная', 'чёрное', 'чёрные', '#55516a', '#d8d2ee', '#2a2833', '#0d0b10', '#e8434f', '#5e0f18'),
  P('золотистый', 'золотистая', 'золотистое', 'золотистые', '#f2d08a', '#fff6d8', '#c99a3e', '#6a4512', '#41539a', '#141a3e'),
  P('голубой', 'голубая', 'голубое', 'голубые', '#bcd7f0', '#ffffff', '#86a9cf', '#2c4a6b', '#ffffff', '#6b6058'),
];
const NIGHT = [
  P('полночный', 'полночная', 'полночное', 'полночные', '#26306b', '#6c78c4', '#171d48', '#0a0d26', '#ffd25e', '#8f5a12'),
  P('фиолетовый', 'фиолетовая', 'фиолетовое', 'фиолетовые', '#4b2a7a', '#9a7ad0', '#2f1a52', '#150a28', '#ffd25e', '#8f5a12'),
  P('чёрный', 'чёрная', 'чёрное', 'чёрные', '#25222c', '#66607a', '#141218', '#050407', '#ffd25e', '#8f5a12'),
  P('сиреневый', 'сиреневая', 'сиреневое', 'сиреневые', '#7a4a8f', '#c39ad6', '#553066', '#2a1233', '#ffe9a0', '#8f5a12'),
  P('бирюзовый', 'бирюзовая', 'бирюзовое', 'бирюзовые', '#1f6b74', '#6cc2c8', '#124a52', '#06272c', '#e6ecf5', '#4b5160'),
];
const rbP = (m, fm, n, pl, rb) => P(m, fm, n, pl, rb[2], '#ffffff', rb[4], '#4a2d55', '#ffd25e', '#8f5a12', { rb });
const RAINBOW = [
  rbP('яркий', 'яркая', 'яркое', 'яркие', ['#e8434f', '#ff9a3c', '#ffd84a', '#4cc46a', '#4796cf', '#8a5ad0']),
  rbP('пастельный', 'пастельная', 'пастельное', 'пастельные', ['#ff9fb3', '#ffc59a', '#fff09a', '#a8ecc0', '#a6d4ff', '#cdb4ff']),
  rbP('закатный', 'закатная', 'закатное', 'закатные', ['#7d2a6b', '#c2386a', '#ee5a4f', '#ff8a3c', '#ffb84a', '#ffe07a']),
  rbP('морской', 'морская', 'морское', 'морские', ['#173f7a', '#2a6fb0', '#3aa3c9', '#5ccfc4', '#9ae6c8', '#e0fff0']),
  rbP('конфетный', 'конфетная', 'конфетное', 'конфетные', ['#ff5fa2', '#ff8fd0', '#d07cff', '#8a8cff', '#6fd3ff', '#b4fff0']),
];
const crysP = (m, fm, n, pl, accent, accentInk) => P(m, fm, n, pl, SILVER.base, SILVER.light, SILVER.dark, SILVER.ink, accent, accentInk);
const CRYSTAL = [
  crysP('прозрачный', 'прозрачная', 'прозрачное', 'прозрачные', '#cfeeff', '#4a7aa0'),
  crysP('розовый', 'розовая', 'розовое', 'розовые', '#ff8cc6', '#a0306e'),
  crysP('голубой', 'голубая', 'голубое', 'голубые', '#56c4f5', '#1f5f8a'),
  crysP('фиолетовый', 'фиолетовая', 'фиолетовое', 'фиолетовые', '#a87cff', '#4a2a8a'),
  crysP('зелёный', 'зелёная', 'зелёное', 'зелёные', '#5ad894', '#1d6b46'),
];
const gemP = (m, fm, n, pl, accent, accentInk, mt = GOLD) => P(m, fm, n, pl, mt.base, mt.light, mt.dark, mt.ink, accent, accentInk, { mt });
const CHAIN = [
  gemP('рубиновый', 'рубиновая', 'рубиновое', 'рубиновые', '#e8233f', '#5e0f18'),
  gemP('сапфировый', 'сапфировая', 'сапфировое', 'сапфировые', '#3a6fe0', '#141a5e'),
  gemP('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#22c07a', '#0c4128'),
  gemP('аметистовый', 'аметистовая', 'аметистовое', 'аметистовые', '#a95ae8', '#43206f', ROSEGOLD),
  gemP('бриллиантовый', 'бриллиантовая', 'бриллиантовое', 'бриллиантовые', '#e2f6ff', '#4a7aa0', SILVER),
];
const ARMOUR = [
  P('серебряный', 'серебряная', 'серебряное', 'серебряные', '#c9ced8', '#ffffff', '#8f97a6', '#3e4452', '#3a8ef0', '#14306e', { trim: '#ffc537' }),
  P('золотой', 'золотая', 'золотое', 'золотые', '#ffc537', '#fff3b0', '#c47f12', '#6e3e0e', '#e8233f', '#5e0f18', { trim: '#fff6c4' }),
  P('чёрный', 'чёрная', 'чёрное', 'чёрные', '#5a5f6e', '#a3a9b8', '#363a45', '#121419', '#2ee08a', '#0c4128', { trim: '#ffc537' }),
  P('бронзовый', 'бронзовая', 'бронзовое', 'бронзовые', '#d08a4a', '#f7cb98', '#9a5a26', '#4a260c', '#3fd0d8', '#0f5a60', { trim: '#fff0c0' }),
  P('небесный', 'небесная', 'небесное', 'небесные', '#b9dcf2', '#ffffff', '#7aaed0', '#2a5272', '#b46cff', '#43206f', { trim: '#ffffff' }),
];
const ROYAL = [
  P('алый', 'алая', 'алое', 'алые', '#c8243a', '#ff7d8c', '#8a1022', '#3d0510', '#2a3f9a', '#0d1640'),
  P('пурпурный', 'пурпурная', 'пурпурное', 'пурпурные', '#7a2a8f', '#c27ad6', '#521a62', '#260a2e', '#c8243a', '#3d0510'),
  P('синий', 'синяя', 'синее', 'синие', '#2a3f9a', '#7f92e0', '#1a286a', '#0a1236', '#c8243a', '#3d0510'),
  P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#16805a', '#6fd3a8', '#0c5a3d', '#05301f', '#c8243a', '#3d0510'),
  P('чёрный', 'чёрная', 'чёрное', 'чёрные', '#2e2a36', '#6e6680', '#1a1720', '#08070a', '#7a2a8f', '#260a2e'),
];
// sp: spikes and tip [base, light, dark, ink]
const DRAGON = [
  P('огненный', 'огненная', 'огненное', 'огненные', '#d9342b', '#ff9a5c', '#8f1a18', '#420a0a', '#ffd23a', '#8a4a0a', { sp: ['#ffc537', '#fff3b0', '#c47f12', '#6e3e0e'] }),
  P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#2a9d5a', '#8ee0a8', '#176638', '#062a16', '#ffcf3a', '#8a4a0a', { sp: ['#ffc537', '#fff3b0', '#c47f12', '#6e3e0e'] }),
  P('ледяной', 'ледяная', 'ледяное', 'ледяные', '#8fd0f0', '#e8f8ff', '#4e94c0', '#1c4766', '#7ff0ff', '#1f5f8a', { sp: ['#e6ecf5', '#ffffff', '#9aa1ae', '#4b5160'] }),
  P('чёрный', 'чёрная', 'чёрное', 'чёрные', '#3a3046', '#7c6a9a', '#211a2a', '#0b0810', '#c26bff', '#43206f', { sp: ['#c9ced8', '#ffffff', '#8f97a6', '#3e4452'] }),
  P('золотой', 'золотая', 'золотое', 'золотые', '#e8b33a', '#fff0a0', '#b07a16', '#5e3a0a', '#ff5a3a', '#6e1a0a', { sp: ['#fff1b0', '#ffffff', '#e8b33a', '#6e3e0e'] }),
];

const pink = { accent: '#ff8fb1', accentInk: '#8a2546' };
const white = { accent: '#ffffff', accentInk: '#6b6058' };
const SILV = { accent: SILVER.base, accentInk: SILVER.ink };
const GLD = { accent: GOLD.base, accentInk: GOLD.ink };

export const MODELS = [
  // 01–04: coins
  { name: 'Шлейка', gender: 'f', colors: [C.red, C.sky, C.emerald, C.rose, C.black], draw: wrap(simple) },
  { name: 'Мягкая шлейка', gender: 'f', colors: [C.mint, C.lavender, C.coral, C.navy, C.mustard], draw: wrap(soft) },
  { name: 'Шлейка-светлячок', gender: 'f', colors: [C.coral, C.sky, C.emerald, C.lavender, C.black], draw: wrap(reflect) },
  { name: 'Шлейка-жилетка', gender: 'f', colors: [C.sky, C.rose, C.mint, C.mustard, C.navy], draw: wrap(vest) },
  // 05–08: ★5
  { name: 'Шлейка в горошек', gender: 'f', colors: [C.red, C.navy, C.mint, C.rose, C.black], draw: wrap(dots) },
  { name: 'Шлейка с сердечками', gender: 'f', colors: [{ ...C.rose, accent: '#e8434f', accentInk: '#5e0f18' }, { ...C.lavender, ...pink }, { ...C.sky, ...pink }, C.red, C.white], draw: wrap(hearts) },
  { name: 'Клетчатая шлейка', gender: 'f', colors: [C.red, C.emerald, C.navy, C.mustard, C.chocolate], draw: wrap(plaid) },
  { name: 'Шлейка с бантом', gender: 'f', colors: [C.rose, C.sky, C.lavender, C.mint, C.red], draw: wrap(bow) },
  // 09–12: ★15
  { name: 'Джинсовая шлейка', gender: 'f', colors: DENIM, draw: wrap(denim) },
  { name: 'Плетёная шлейка', gender: 'f', colors: [C.rose, C.mint, C.navy, C.coral, C.lavender], draw: wrap(braid) },
  { name: 'Цветочная шлейка', gender: 'f', colors: [C.mint, { ...C.sky, ...white }, { ...C.lavender, ...white }, C.white, { ...C.rose, ...white }], draw: wrap(flowers) },
  { name: 'Походная шлейка', gender: 'f', colors: [{ ...C.emerald, accent: '#efb030', accentInk: '#6a3f0d' }, { ...C.navy, accent: '#ff8a6b', accentInk: '#7c2a17' }, C.coral, C.chocolate, C.black], draw: wrap(hiking) },
  // 13–16: ★29
  { name: 'Кожаная шлейка', gender: 'f', colors: [metal(C.chocolate, GOLD), { ...C.black, ...SILV }, { ...C.red, ...SILV }, { ...C.white, ...GLD }, { ...C.navy, ...SILV }], draw: wrap(leather) },
  { name: 'Бархатная шлейка', gender: 'f', colors: VELVET, draw: wrap(velvet) },
  { name: 'Пушистая шлейка', gender: 'f', colors: [C.rose, C.mint, C.lavender, C.white, C.sky], draw: wrap(fluffy) },
  { name: 'Жемчужная шлейка', gender: 'f', colors: PEARL, draw: wrap(pearls) },
  // 17–20: ★59
  { name: 'Шлейка с крылышками', gender: 'f', colors: [C.sky, C.rose, C.lavender, C.gold, C.black], draw: wrap(wings) },
  { name: 'Звёздная шлейка', gender: 'f', colors: NIGHT, draw: wrap(starry) },
  { name: 'Радужная шлейка', gender: 'f', colors: RAINBOW, draw: wrap(rainbow) },
  { name: 'Хрустальная шлейка', gender: 'f', colors: CRYSTAL, draw: wrap(crystal) },
  // 21–24: ★99
  { name: 'Золотая цепочка', gender: 'f', colors: CHAIN, draw: wrap(goldChain) },
  { name: 'Шлейка-доспех', gender: 'f', colors: ARMOUR, draw: wrap(armour) },
  { name: 'Королевская шлейка', gender: 'f', colors: ROYAL, draw: wrap(royal) },
  { name: 'Драконья шлейка', gender: 'f', colors: DRAGON, draw: wrap(dragon) },
];
