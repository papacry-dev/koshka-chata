// Очки и маски (section `glasses`, slot face). 24 models: 01–04 for coins (30/60/100/180 🪙),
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
// Never remove or reorder models: the place in the list is the item id (w_glasses_01_1 … w_glasses_24_5).
// Look at it: `node scripts/wardrobe-preview.mjs glasses` → shots/wardrobe-glasses.png
//
// COORDINATES: the cat's head (as hats.js). Face centre 0,0; eyes at (±46, 5), iris radius ≈ 30,
// eye whites about 72×62; nose ≈ (0, 30); mouth ≈ (0, 52); cheeks x ≈ ±110; ears from y ≈ -86 up.
// Eyes and emotions must stay visible: lenses see-through (fill-opacity ≤ .2), masks with holes at
// least as big as the eyes. Temples may go to x ≈ ±105. Drawn over the eyes and muzzle, under the
// whiskers; shifts a few px with the gaze, turns and scales with the head.
import { PALETTES as C, grad, rgrad, heart } from './kit.js';

// ---------- helpers ----------
const P = (m, f, n, pl, base, light, dark, ink, accent, accentInk) =>
  ({ name: { m, f, n, pl }, base, light, dark, ink, accent, accentInk });

/** Left-lens shape drawn at 0,0 (outer side to -x), placed on both eyes; the right one mirrored. */
const pair = (inner, y = 4) => `<g transform="translate(-46 ${y})">${inner}</g><g transform="translate(46 ${y}) scale(-1 1)">${inner}</g>`;
/** Dark outline + coloured stroke: the look of every frame. */
const frame = (d, p, w = 10, w2 = 5.5, col = p.base) =>
  `<path d="${d}" fill="none" stroke="${p.ink}" stroke-width="${w}"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${w2}"/>`;
const lens = (d, col, op = .16) => `<path d="${d}" fill="${col}" fill-opacity="${op}"/>`;
const glint = (s = 1) => `<g transform="scale(${s})" fill="none" stroke="#fff"><path d="M-26 -18Q-16 -30 -2 -32" stroke-width="3.4" opacity=".75"/><path d="M-24 -4L-8 -20" stroke-width="2.6" opacity=".45"/></g>`;
/** Temples from the lens edge (x1) to the side of the head. */
const arms = (p, x1 = 84, y1 = -2, y2 = -10, w = 9, w2 = 4.5, col = p.base) => frame(`M${-x1} ${y1}L-104 ${y2}M${x1} ${y1}L104 ${y2}`, p, w, w2, col);
const bridge = (p, y = -2, w = 9, w2 = 4.5, half = 9) => frame(`M${-half} ${y}Q0 ${y - 8} ${half} ${y}`, p, w, w2);
/** Four-point sparkle. */
const spark = (x, y, r, fill = '#fff', op = 1) => {
  const k = (r * .2).toFixed(1);
  return `<path transform="translate(${x} ${y})" opacity="${op}" fill="${fill}" d="M0 ${-r}Q${k} ${-k} ${r} 0Q${k} ${k} 0 ${r}Q${-k} ${k} ${-r} 0Q${-k} ${-k} 0 ${-r}Z"/>`;
};
/** Ellipse as a sub-path (holes in masks with fill-rule evenodd). */
const ell = (cx, cy, rx, ry) => `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
const HOLES = ell(-46, 5, 40, 35) + ell(46, 5, 40, 35);
/** Mirror an absolute path made of "x y" pairs (M L Q C only) across x = 0. */
const mx = (d) => d.replace(/(-?\d*\.?\d+) (-?\d*\.?\d+)/g, (_, x, y) => `${-x} ${y}`);
/** Symmetric outline from its left half (from the top middle round to the bottom middle). */
const sym = (half) => {
  // walk the half backwards, mirrored
  const cmds = [...half.matchAll(/([MLQC])([^MLQC]*)/g)].map(([, c, a]) => [c, a.trim().match(/-?\d*\.?\d+ -?\d*\.?\d+/g)]);
  let out = '';
  for (let i = cmds.length - 1; i > 0; i--) {
    const [c, a] = cmds[i];
    const prev = cmds[i - 1][1].at(-1);
    const ctrl = a.slice(0, -1).reverse();
    out += c + [...ctrl, prev].map((q) => mx(q)).join(' ');
  }
  return `${half}${out}Z`;
};
/** Faceted gem, r ≈ radius. */
const gem = (x, y, r, fill, ink, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 ${-r}L${r * .85} ${-r * .3}L${r * .55} ${r * .8}H${-r * .55}L${-r * .85} ${-r * .3}Z" fill="${fill}" stroke="${ink}" stroke-width="2.4"/><path d="M${-r * .4} ${-r * .3}L0 ${-r * .7}L${r * .2} ${-r * .3}Z" fill="#fff" opacity=".8"/></g>`;
const pearl = (x, y, r, uid) => `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#${uid}pr)" stroke="#8c7a86" stroke-width="1.4"/>`;
const GOLD = { base: '#ffc537', light: '#fff196', dark: '#d8931e', ink: '#7a4512' };
const goldGrad = (id) => grad(id, '#fff6b0', '#ffc537', '#c47f16');

// ---------- 01–04: everyday ----------

// 01 Round glasses with coloured frames.
function roundGlasses(p) {
  const o = 'M-38 0a38 38 0 1 0 76 0a38 38 0 1 0 -76 0Z';
  return `<g stroke-linecap="round">${arms(p)}${bridge(p)}
    ${pair(`${lens(o, p.light)}${frame(o, p)}${glint()}`)}</g>`;
}

// 02 Square glasses with soft corners and a darker brow line.
function squareGlasses(p) {
  const o = 'M-26 -30H26Q40 -30 40 -16V18Q40 34 24 34H-24Q-40 34 -40 18V-16Q-40 -30 -26 -30Z';
  return `<g stroke-linecap="round">${arms(p, 86, -10, -14)}${bridge(p, -8, 9, 4.5, 7)}
    ${pair(`${lens(o, p.light)}${frame(o, p, 11, 6)}<path d="M-28 -30H28" stroke="${p.dark}" stroke-width="3.4"/>${glint()}`)}</g>`;
}

// 03 Cat-eye «fox» glasses with a tiny rhinestone on each wing tip.
function foxGlasses(p) {
  const o = 'M-40 -4Q-43 -28 -50 -40Q-24 -36 0 -33Q36 -31 39 -4Q40 30 4 34Q-36 36 -40 -4Z';
  return `<g stroke-linecap="round">${arms(p, 86, -10, -16)}${bridge(p, -12, 9, 4.5, 8)}
    ${pair(`${lens(o, p.light)}${frame(o, p)}<circle cx="-44" cy="-34" r="3.6" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.6"/>${glint()}`)}</g>`;
}

// 04 Aviators: thin metal, drop lenses, a double bridge.
function aviators(p, uid) {
  const o = 'M-38 -26Q0 -36 36 -28Q42 -6 32 18Q18 38 -4 36Q-34 32 -40 4Q-42 -14 -38 -26Z';
  return `<defs><linearGradient id="${uid}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${p.dark}" stop-opacity=".2"/><stop offset="1" stop-color="${p.light}" stop-opacity=".06"/></linearGradient></defs>
    <g stroke-linecap="round">${arms(p, 86, -18, -20, 7, 3.5)}${frame('M-12 -24H12M-10 -8Q0 -14 10 -8', p, 7, 3.5)}
    ${pair(`<path d="${o}" fill="url(#${uid}t)"/>${frame(o, p, 7.5, 3.8)}${glint()}`)}</g>`;
}

// ---------- 05–08: with a cute detail ----------

// 05 Heart-shaped party glasses with a little heart on the bridge.
function heartGlasses(p) {
  const h = 'M0 34C-54 0 -52 -44 -22 -44Q-7 -44 0 -27Q7 -44 22 -44C52 -44 54 0 0 34Z';
  return `<g stroke-linecap="round">${frame('M-90 -14L-104 -20M90 -14L104 -20M-10 -16Q0 -24 10 -16', p, 9, 4.5)}
    ${pair(`${lens(h, p.light, .18)}${frame(h, p)}<path d="M-30 -24Q-24 -36 -12 -36" stroke="#fff" stroke-width="3.4" fill="none" opacity=".75"/>`, 6)}
    <g transform="translate(0 -26)" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2">${heart(.55)}</g></g>`;
}

// 06 Star glasses with tiny sparkles.
const STAR = (() => {
  let d = '';
  for (let k = 0; k < 10; k++) {
    const a = (-90 + k * 36) * Math.PI / 180, r = k % 2 ? 41 : 56;
    d += `${k ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(1)} ${(r * Math.sin(a)).toFixed(1)}`;
  }
  return `${d}Z`;
})();
function starGlasses(p) {
  return `<g stroke-linecap="round" stroke-linejoin="round">${arms(p, 88, -6, -14)}
    ${pair(`${lens(STAR, p.light, .18)}${frame(STAR, p, 10, 5.5)}${glint(.9)}`, 0)}
    ${spark(-96, -40, 7, p.accent)}${spark(98, -36, 6, p.accent)}${spark(0, -30, 5, '#fff', .9)}</g>`;
}

// 07 Glazed doughnut glasses with sprinkles.
const SPRINKLES = [-165, -135, -108, -80, -52, -24];
function donutGlasses(p) {
  const ring = 'M-44 0a44 44 0 1 0 88 0a44 44 0 1 0 -88 0Z';
  const cols = ['#fff', '#7cc4f2', '#ffd25e', '#ff6f86', '#79d6bb', '#b195e8'];
  const sp = SPRINKLES.map((a, i) => { const r = a * Math.PI / 180; return `<path transform="translate(${(44 * Math.cos(r)).toFixed(1)} ${(44 * Math.sin(r) - 2).toFixed(1)}) rotate(${a + 60 + i * 25})" d="M-3.5 0H3.5" stroke="${cols[i % 6]}"/>`; }).join('');
  return `<g stroke-linecap="round">${arms(p, 94, -6, -14, 9, 4.5, '#e8b06a')}
    ${pair(`${lens(ring, p.light, .12)}<path d="${ring}" fill="none" stroke="#6b3d1c" stroke-width="21"/><path d="${ring}" fill="none" stroke="#e8b06a" stroke-width="16"/>
      <path d="M-44 -2a44 42 0 0 1 88 0" fill="none" stroke="${p.ink}" stroke-width="15"/><path d="M-44 -2a44 42 0 0 1 88 0" fill="none" stroke="${p.base}" stroke-width="11"/>
      <path d="M-44 -2Q-46 12 -40 14Q-34 12 -37 0M37 0Q34 16 40 18Q46 16 44 -2" fill="${p.base}" stroke="${p.ink}" stroke-width="2.4"/>
      <g stroke-width="3.2">${sp}</g>
      <path d="M-34 -24Q-24 -38 -6 -40" stroke="#fff" stroke-width="3" fill="none" opacity=".7"/>${glint(.8)}`)}</g>`;
}

// 08 Round glasses with kitty ears on top of each lens.
function kittyGlasses(p) {
  const o = 'M-37 0a37 37 0 1 0 74 0a37 37 0 1 0 -74 0Z';
  const ear = (x, r) => `<g transform="translate(${x} -30) rotate(${r})"><path d="M-12 6L-6 -16Q0 -20 6 -16L12 6Z" fill="${p.base}" stroke="${p.ink}" stroke-width="3.4"/><path d="M-5 2L-2 -10H2L5 2Z" fill="${p.accent}"/></g>`;
  return `<g stroke-linecap="round" stroke-linejoin="round">${arms(p)}${bridge(p)}
    ${pair(`${ear(-22, -28)}${ear(20, 26)}${lens(o, p.light)}${frame(o, p)}${glint()}`)}
    <g transform="translate(0 16)" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.4"><ellipse rx="4" ry="3.4"/><circle cx="-5" cy="-5" r="1.9"/><circle cx="0" cy="-7" r="1.9"/><circle cx="5" cy="-5" r="1.9"/></g></g>`;
}

// ---------- 09–12: two-tone, richer ----------

// 09 Cardboard 3D glasses: a colour band, red and blue lenses.
function glasses3d(p) {
  const band = 'M-98 -26Q-98 -34 -90 -34H90Q98 -34 98 -26V30Q98 40 88 40H24Q10 40 4 26H-4Q-10 40 -24 40H-88Q-98 40 -98 30Z';
  const hole = (x) => `M${x - 38} -24H${x + 38}Q${x + 40} -24 ${x + 40} -20V30Q${x + 40} 34 ${x + 36} 34H${x - 36}Q${x - 40} 34 ${x - 40} 30V-20Q${x - 40} -24 ${x - 38} -24Z`;
  return `<g stroke-linejoin="round">
    <path d="${hole(-46)}" fill="#ff3b4e" fill-opacity=".2"/><path d="${hole(46)}" fill="#29b6f6" fill-opacity=".2"/>
    <path d="${band}${hole(-46)}${hole(46)}" fill-rule="evenodd" fill="${p.base}" stroke="${p.ink}" stroke-width="3.6"/>
    <path d="M-92 -30H92" stroke="${p.light}" stroke-width="3" stroke-linecap="round" opacity=".8"/>
    <path d="M-96 36H-26M26 36H96" stroke="${p.dark}" stroke-width="3" stroke-linecap="round"/>
    <path d="${hole(-46)}" fill="none" stroke="#e0283c" stroke-width="3"/><path d="${hole(46)}" fill="none" stroke="#1b8fd0" stroke-width="3"/>
    <path d="M-96 -8L-104 -12M96 -8L104 -12" stroke="${p.ink}" stroke-width="6" stroke-linecap="round"/>
    ${pair(glint())}<circle cx="-86" cy="-26" r="3" fill="${p.accent}" stroke="${p.ink}" stroke-width="1.4"/><circle cx="86" cy="-26" r="3" fill="${p.accent}" stroke="${p.ink}" stroke-width="1.4"/></g>`;
}

// 10 Daisy glasses: petals round each lens, a yellow heart ring.
const PETALS = Array.from({ length: 10 }, (_, k) => k * 36);
function daisyGlasses(p) {
  const o = 'M-37 0a37 37 0 1 0 74 0a37 37 0 1 0 -74 0Z';
  const petals = PETALS.map((a) => `<ellipse transform="rotate(${a}) translate(0 -47)" rx="9.5" ry="13"/>`).join('');
  return `<g stroke-linecap="round">${arms(p, 98, -4, -12, 8, 4, '#ffd25e')}
    ${pair(`<g fill="${p.base}" stroke="${p.ink}" stroke-width="3.2">${petals}</g>
      ${lens(o, '#fff7c0', .14)}${frame(o, { ink: '#8a5a12' }, 11, 6.5, '#ffd25e')}<path d="${o}" fill="none" stroke="#ffef99" stroke-width="2" stroke-dasharray="2 7"/>${glint()}`)}</g>`;
}

// 11 Ski goggles: one wide see-through visor on a striped strap.
function skiGoggles(p, uid) {
  const o = 'M-90 -16Q-90 -38 -60 -38H60Q90 -38 90 -16V20Q90 42 64 42Q36 42 20 30Q8 20 0 20Q-8 20 -20 30Q-36 42 -64 42Q-90 42 -90 20Z';
  return `<defs><linearGradient id="${uid}v" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.light}" stop-opacity=".2"/><stop offset=".5" stop-color="${p.accent}" stop-opacity=".14"/><stop offset="1" stop-color="${p.base}" stop-opacity=".18"/></linearGradient></defs>
    <g stroke-linecap="round" stroke-linejoin="round">
    <path d="M-106 -6H-88M88 -6H106" stroke="${p.ink}" stroke-width="16"/><path d="M-106 -6H-88M88 -6H106" stroke="${p.accent}" stroke-width="11"/>
    <path d="M-104 -6H-90M90 -6H104" stroke="#fff" stroke-width="2.4" stroke-dasharray="4 4"/>
    <path d="${o}" fill="url(#${uid}v)"/>${frame(o, p, 13, 8)}
    <path d="${o}" fill="none" stroke="${p.light}" stroke-width="2" opacity=".7" transform="translate(0 -2)"/>
    <path d="M-70 -24Q-50 -32 -30 -30M-74 -8L-52 -30M44 -30L76 -2" stroke="#fff" stroke-width="3.4" opacity=".65"/></g>`;
}

// 12 Carnival domino mask: two-tone with a trim and diamonds over the brows.
const DOMINO = sym('M1 -28Q-20 -42 -60 -42Q-100 -44 -104 -16Q-108 20 -80 40Q-50 52 -22 32Q-10 22 1 22');
function carnivalMask(p, uid) {
  return `<defs>${grad(`${uid}m`, p.light, p.base, p.dark)}</defs>
    <g stroke-linejoin="round" stroke-linecap="round">
    <path d="${DOMINO}${HOLES}" fill-rule="evenodd" fill="url(#${uid}m)" stroke="${p.ink}" stroke-width="3.6"/>
    <path d="${HOLES}" fill="none" stroke="${p.accent}" stroke-width="3"/>
    <g fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.6"><path d="M0 -26L5 -16L0 -6L-5 -16Z"/><path d="M-92 -10l4 6l-4 6l-4 -6Z"/><path d="M92 -10l4 6l-4 6l-4 -6Z"/></g>
    <g fill="${p.dark}">${[-74, -46, -18, 18, 46, 74].map((x) => `<circle cx="${x}" cy="${-36 + Math.abs(x) * .04}" r="2.4"/>`).join('')}</g>
    <path d="M-92 -24Q-80 -38 -56 -38" stroke="#fff" stroke-width="3" fill="none" opacity=".6"/></g>`;
}

// ---------- 13–16: special materials ----------

// 13 Monocle on a chain: polished metal rim with a gem, link chain.
function monocle(p, uid) {
  const o = 'M-38 0a38 38 0 1 0 76 0a38 38 0 1 0 -76 0Z';
  const links = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8, x = 30 + 44 * t + 8 * Math.sin(t * 3.1), y = 30 + 56 * t;
    return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="3.6" ry="2.6" transform="rotate(${50 - 30 * t} ${x.toFixed(1)} ${y.toFixed(1)})"/>`;
  }).join('');
  return `<defs>${grad(`${uid}g`, p.light, p.base, p.dark)}</defs>
    <g transform="translate(46 4)" stroke-linecap="round">
    <g fill="none" stroke="${p.ink}" stroke-width="4">${links}</g><g fill="none" stroke="${p.base}" stroke-width="2">${links}</g>
    ${lens(o, p.light, .14)}<path d="${o}" fill="none" stroke="${p.ink}" stroke-width="12"/><path d="${o}" fill="none" stroke="url(#${uid}g)" stroke-width="7.5"/>
    <path d="${o}" fill="none" stroke="${p.light}" stroke-width="1.6" stroke-dasharray="1 5" opacity=".9"/>
    <path d="M-30 -22Q-14 -38 8 -37" stroke="#fff" stroke-width="2.6" fill="none" opacity=".9"/>
    ${glint()}${gem(0, -39, 6, p.accent, p.accentInk)}${spark(-30, -30, 6)}</g>`;
}

// 14 Superhero mask: glossy satin with upswept points and a shine band.
const HERO = sym('M1 -20Q-24 -38 -64 -38Q-90 -40 -116 -44Q-100 -26 -100 -4Q-98 32 -70 42Q-40 50 -20 28Q-10 18 1 18');
function heroMask(p, uid) {
  return `<defs><linearGradient id="${uid}s" gradientUnits="userSpaceOnUse" x1="0" y1="-44" x2="0" y2="48"><stop offset="0" stop-color="${p.light}"/><stop offset=".3" stop-color="${p.base}"/><stop offset=".7" stop-color="${p.dark}"/><stop offset="1" stop-color="${p.base}"/></linearGradient></defs>
    <g stroke-linejoin="round" stroke-linecap="round">
    <path d="${HERO}${HOLES}" fill-rule="evenodd" fill="url(#${uid}s)" stroke="${p.ink}" stroke-width="3.6"/>
    <path d="M-104 -36Q-70 -30 -50 -36Q-24 -34 -6 -20M104 -36Q70 -30 50 -36Q24 -34 6 -20" stroke="#fff" stroke-width="3.6" fill="none" opacity=".55"/>
    <path d="M-96 6Q-94 30 -72 38M96 6Q94 30 72 38" stroke="${p.light}" stroke-width="2.4" fill="none" opacity=".6"/>
    <path d="${HOLES}" fill="none" stroke="${p.dark}" stroke-width="2"/>
    ${spark(-84, -26, 5, '#fff', .9)}${spark(0, -10, 4, '#fff', .8)}</g>`;
}

// 15 Crystal glasses: faceted octagons of clear glass with glints.
const OCT = (() => {
  let d = '';
  for (let k = 0; k < 8; k++) {
    const a = (22.5 + k * 45) * Math.PI / 180;
    d += `${k ? 'L' : 'M'}${(42 * Math.cos(a)).toFixed(1)} ${(40 * Math.sin(a)).toFixed(1)}`;
  }
  return `${d}Z`;
})();
function crystalGlasses(p, uid) {
  const facets = 'M-16 -37L-10 -31M16 -37L10 -31M38 -16L32 -12M38 16L32 12M-38 -16L-32 -12M-38 16L-32 12M-16 37L-10 31M16 37L10 31';
  return `<defs>${grad(`${uid}c`, '#ffffff', p.light, p.base)}</defs>
    <g stroke-linecap="round" stroke-linejoin="round">${arms(p, 88, -4, -12, 8, 4)}${bridge(p, -4, 8, 4)}
    ${pair(`${lens(OCT, p.light, .18)}<path d="${OCT}" fill="none" stroke="${p.ink}" stroke-width="12"/><path d="${OCT}" fill="none" stroke="url(#${uid}c)" stroke-width="8"/>
      <path d="${facets}" stroke="${p.dark}" stroke-width="1.6" opacity=".8"/><path d="${OCT}" fill="none" stroke="#fff" stroke-width="1.4" opacity=".8" transform="scale(1.08)"/>${glint()}`)}
    ${spark(-82, -34, 7)}${spark(20, -34, 5)}${spark(84, 30, 6)}${spark(-12, 34, 4, '#fff', .8)}</g>`;
}

// 16 Pearl glasses: cat-eye frames lined with pearls, pearl strands at the temples.
function pearlGlasses(p, uid) {
  const o = 'M-40 -4Q-43 -28 -50 -40Q-24 -36 0 -33Q36 -31 39 -4Q40 30 4 34Q-36 36 -40 -4Z';
  const top = [[-36, -35], [-20, -34], [-4, -33], [12, -32], [27, -28]];
  const strand = Array.from({ length: 5 }, (_, i) => {
    const t = i / 4;
    return [-96 - 8 * Math.sin(t * 3.1), -12 + 66 * t];
  });
  return `<defs>${rgrad(`${uid}pr`, '#ffffff', '#f6ecf2', '#cbb7c6')}${grad(`${uid}f`, p.light, p.base, p.dark)}</defs>
    <g stroke-linecap="round" stroke-linejoin="round">${arms(p, 86, -10, -16)}${bridge(p, -12, 9, 4.5, 8)}
    ${[strand, strand.map(([x, y]) => [-x, y])].map((s) => s.map(([x, y], i) => pearl(x.toFixed(1), y.toFixed(1), i === 4 ? 5.5 : 4.4, uid)).join('')).join('')}
    ${pair(`${lens(o, p.light)}<path d="${o}" fill="none" stroke="${p.ink}" stroke-width="10"/><path d="${o}" fill="none" stroke="url(#${uid}f)" stroke-width="6"/>
      ${top.map(([x, y]) => pearl(x, y, 4.2, uid)).join('')}${pearl(-50, -40, 5.5, uid)}${glint()}`)}</g>`;
}

// ---------- 17–20: festive, gems and gold ----------

// 17 Masquerade mask with a feather plume, gold lace and a gem.
const BALL = sym('M1 -24Q-26 -40 -62 -38Q-96 -36 -106 -10Q-110 10 -96 26Q-74 50 -44 42Q-26 36 -16 24Q-8 18 1 18');
function plumeMask(p, uid) {
  const feather = (a, l, col) => `<g transform="translate(-88 -26) rotate(${a})"><path d="M0 0Q-10 ${-l * .5} 0 ${-l}Q10 ${-l * .5} 0 0Z" fill="${col}" stroke="${p.ink}" stroke-width="2.6"/><path d="M0 -2V${-l + 4}" stroke="${p.ink}" stroke-width="1.4" opacity=".7"/></g>`;
  return `<defs>${grad(`${uid}m`, p.light, p.base, p.dark)}${goldGrad(`${uid}g`)}</defs>
    <g stroke-linejoin="round" stroke-linecap="round">
    ${feather(-58, 40, p.dark)}${feather(-30, 46, p.base)}${feather(-4, 38, p.light)}
    <path d="${BALL}${HOLES}" fill-rule="evenodd" fill="url(#${uid}m)" stroke="${p.ink}" stroke-width="3.6"/>
    <path d="${HOLES}" fill="none" stroke="${GOLD.ink}" stroke-width="7"/><path d="${HOLES}" fill="none" stroke="url(#${uid}g)" stroke-width="4"/>
    <path d="M-100 -4Q-92 -30 -62 -32M100 -4Q92 -30 62 -32" fill="none" stroke="${GOLD.base}" stroke-width="2.4" stroke-dasharray="1 5"/>
    ${gem(0, -14, 8, p.accent, p.accentInk)}${gem(-88, -26, 6, p.accent, p.accentInk)}
    ${spark(96, -30, 6, '#fff6b0')}${spark(-60, -46, 4, '#fff')}</g>`;
}

// 18 Rainbow glasses: rainbow arcs over the lenses, cloud temples, sparkles.
const RAINBOW = ['#ff5a6a', '#ffa64a', '#ffe066', '#6fd88a', '#6cb8ff', '#a98bff'];
function rainbowGlasses(p) {
  const o = 'M-36 2a36 36 0 1 0 72 0a36 36 0 1 0 -72 0Z';
  const arcs = RAINBOW.map((c, i) => { const r = 51 - i * 3; return `<path d="M${-r} 2A${r} ${r} 0 0 1 ${r} 2" stroke="${c}"/>`; }).join('');
  const cloud = (x, s) => `<g transform="translate(${x} 2) scale(${s} 1)" fill="${p.base}" stroke="${p.ink}" stroke-width="2.8"><path d="M-14 8Q-22 8 -20 0Q-22 -10 -12 -10Q-10 -18 0 -16Q10 -18 12 -8Q20 -8 18 2Q20 10 12 10Z"/><path d="M-8 -6Q-4 -12 4 -10" stroke="#fff" fill="none" stroke-width="2" opacity=".8"/></g>`;
  return `<g stroke-linecap="round">${arms(p, 92, 0, -8, 8, 4)}
    ${pair(`<path d="M-53 2A53 53 0 0 1 53 2" fill="none" stroke="${p.ink}" stroke-width="24"/><path d="M-53 2A53 53 0 0 1 53 2" fill="none" stroke="#fff" stroke-width="20"/><g fill="none" stroke-width="3.6">${arcs}</g>
      ${lens(o, '#fff', .14)}${frame(o, p, 9, 5)}${glint()}`)}
    ${frame('M-10 -2Q0 -10 10 -2', p, 8, 4)}${cloud(-96, 1)}${cloud(96, -1)}
    ${spark(-14, -48, 6, '#fff6b0')}${spark(66, -54, 5)}${spark(0, 26, 4, '#fff', .8)}</g>`;
}

// 19 Starry pince-nez: no temples, a spring bridge with a star, a chain of stars.
function starPinceNez(p, uid) {
  const o = 'M-36 0a36 36 0 1 0 72 0a36 36 0 1 0 -72 0Z';
  const star = (x, y, r, fill = p.accent) => `<path transform="translate(${x} ${y}) scale(${(r / 52).toFixed(3)})" d="${STAR}" fill="${fill}" stroke="${p.accentInk}" stroke-width="${(2.4 * 52 / r).toFixed(1)}"/>`;
  const chain = 'M-80 18Q-102 50 -92 80';
  return `<defs>${grad(`${uid}g`, p.light, p.base, p.dark)}</defs>
    <g stroke-linecap="round" stroke-linejoin="round">
    <path d="${chain}" fill="none" stroke="${p.ink}" stroke-width="4.4" stroke-dasharray="2 5"/><path d="${chain}" fill="none" stroke="${p.light}" stroke-width="2.2" stroke-dasharray="2 5"/>
    ${pair(`${lens(o, p.light, .14)}<path d="${o}" fill="none" stroke="${p.ink}" stroke-width="9"/><path d="${o}" fill="none" stroke="url(#${uid}g)" stroke-width="5"/>${glint()}`)}
    ${frame('M-12 -4Q-6 -18 0 -10Q6 -18 12 -4', p, 7, 3.5)}
    ${star(0, -16, 9)}${star(-92, 82, 8)}${star(-102, 52, 5)}${star(-82, 30, 4)}
    ${spark(-70, -40, 6, '#fff6b0')}${spark(78, -38, 7, '#fff6b0')}${spark(96, 2, 4)}</g>`;
}

// 20 Butterfly mask: four wings round the eyes, gem dots, curly antennae.
const WING = 'M-6 -20Q-30 -50 -70 -46Q-108 -42 -104 -8Q-102 14 -84 24Q-96 40 -80 52Q-62 62 -44 46Q-30 40 -10 22Z';
function butterflyMask(p, uid) {
  const wingL = WING, wingR = mx(WING);
  return `<defs><radialGradient id="${uid}w" gradientUnits="userSpaceOnUse" cx="0" cy="4" r="104"><stop offset=".3" stop-color="${p.light}"/><stop offset=".7" stop-color="${p.base}"/><stop offset="1" stop-color="${p.dark}"/></radialGradient>${goldGrad(`${uid}g`)}</defs>
    <g stroke-linejoin="round" stroke-linecap="round">
    <path d="M-4 -26Q-14 -46 -26 -50M4 -26Q14 -46 26 -50" fill="none" stroke="${p.ink}" stroke-width="3"/><circle cx="-27" cy="-50" r="4" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2"/><circle cx="27" cy="-50" r="4" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2"/>
    <path d="${wingL}${wingR}${HOLES}" fill-rule="evenodd" fill="url(#${uid}w)" stroke="${p.ink}" stroke-width="3.6"/>
    <path d="M-84 24Q-70 26 -56 38M84 24Q70 26 56 38" fill="none" stroke="${p.ink}" stroke-width="2" opacity=".6"/>
    <path d="${HOLES}" fill="none" stroke="${GOLD.ink}" stroke-width="6.5"/><path d="${HOLES}" fill="none" stroke="url(#${uid}g)" stroke-width="3.6"/>
    <g fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.6">${[[-92, -18, 4], [-80, -38, 3.4], [-78, 44, 3.4], [92, -18, 4], [80, -38, 3.4], [78, 44, 3.4]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
    <path d="M0 -28Q8 -10 4 20Q0 28 -4 20Q-8 -10 0 -28Z" fill="url(#${uid}g)" stroke="${GOLD.ink}" stroke-width="2.4"/>
    ${gem(0, -16, 5, p.accent, p.accentInk)}${spark(-60, -54, 5, '#fff6b0')}${spark(100, 30, 5)}</g>`;
}

// ---------- 21–24: legendary ----------

/** Soft ring of light round each eye (the eye itself stays clear). */
const auraDefs = (uid, col) => `<radialGradient id="${uid}au"><stop offset=".62" stop-color="${col}" stop-opacity="0"/><stop offset=".78" stop-color="${col}" stop-opacity=".38"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`;
const aura = (uid, r = 64) => `<circle cx="-46" cy="4" r="${r}" fill="url(#${uid}au)"/><circle cx="46" cy="4" r="${r}" fill="url(#${uid}au)"/>`;

// 21 Gold glasses set all round with gems, a big stone on the bridge, glow.
const RIM_GEMS = Array.from({ length: 8 }, (_, k) => (-90 + k * 45) * Math.PI / 180);
function diamondGlasses(p, uid) {
  const o = 'M-38 0a38 38 0 1 0 76 0a38 38 0 1 0 -76 0Z';
  const stones = RIM_GEMS.map((a) => `<circle cx="${(38 * Math.cos(a)).toFixed(1)}" cy="${(38 * Math.sin(a)).toFixed(1)}" r="4"/>`).join('');
  return `<defs>${goldGrad(`${uid}g`)}${rgrad(`${uid}st`, '#fff', p.base, p.dark)}${auraDefs(uid, '#ffe27a')}</defs>${aura(uid)}
    <g stroke-linecap="round" stroke-linejoin="round">${arms(GOLD, 84, -2, -10, 10, 5.5)}${bridge(GOLD, -2, 10, 5.5)}
    ${pair(`${lens(o, p.light, .14)}<path d="${o}" fill="none" stroke="${GOLD.ink}" stroke-width="13"/><path d="${o}" fill="none" stroke="url(#${uid}g)" stroke-width="9"/>
      <g fill="url(#${uid}st)" stroke="${p.ink}" stroke-width="1.4">${stones}</g>${glint()}`)}
    ${gem(0, -12, 10, p.base, p.ink)}
    ${spark(-92, -46, 9, '#fff6b0')}${spark(86, -48, 7)}${spark(0, -40, 6, '#fff6b0')}${spark(100, 32, 6, '#fff6b0')}</g>`;
}

// 22 Phoenix mask: flame feathers sweeping up and out, a gem on the brow, glow.
const PHOENIX = sym('M1 -30Q-14 -40 -34 -40Q-50 -52 -76 -54Q-68 -46 -70 -42Q-90 -46 -114 -38Q-102 -30 -102 -24Q-116 -18 -120 -4Q-106 -4 -100 2Q-104 20 -92 32Q-72 50 -44 44Q-24 38 -14 24Q-6 18 1 18');
function phoenixMask(p, uid) {
  return `<defs><linearGradient id="${uid}f" gradientUnits="userSpaceOnUse" x1="0" y1="48" x2="0" y2="-54"><stop offset="0" stop-color="${p.dark}"/><stop offset=".45" stop-color="${p.base}"/><stop offset="1" stop-color="${p.light}"/></linearGradient>${goldGrad(`${uid}g`)}${auraDefs(uid, p.light)}</defs>${aura(uid, 70)}
    <g stroke-linejoin="round" stroke-linecap="round">
    <path d="${PHOENIX}${HOLES}" fill-rule="evenodd" fill="url(#${uid}f)" stroke="${p.ink}" stroke-width="3.6"/>
    <path d="M-60 -40Q-80 -38 -100 -30M-70 -32Q-92 -22 -108 -10M60 -40Q80 -38 100 -30M70 -32Q92 -22 108 -10" fill="none" stroke="${p.accent}" stroke-width="2.6" opacity=".9"/>
    <path d="${HOLES}" fill="none" stroke="${GOLD.ink}" stroke-width="7"/><path d="${HOLES}" fill="none" stroke="url(#${uid}g)" stroke-width="4"/>
    <path d="M0 -44Q12 -30 6 -16Q0 -8 -6 -16Q-12 -30 0 -44Z" fill="url(#${uid}g)" stroke="${GOLD.ink}" stroke-width="2.4"/>
    ${gem(0, -22, 7, p.accent, p.accentInk)}${gem(-64, -40, 4.5, p.accent, p.accentInk)}${gem(64, -40, 4.5, p.accent, p.accentInk)}
    ${spark(-108, -48, 7, '#fff6b0')}${spark(110, -46, 8, '#fff6b0')}${spark(-112, 20, 5)}${spark(0, -54, 5)}${spark(108, 24, 5, '#fff6b0')}</g>`;
}

// 23 Royal lorgnette: gold lenses on an ornate handle, a crown on the bridge, gems, glow.
function lorgnette(p, uid) {
  const o = 'M-37 0a37 37 0 1 0 74 0a37 37 0 1 0 -74 0Z';
  const handle = 'M-84 14Q-98 34 -94 60Q-92 76 -100 88';
  return `<defs>${goldGrad(`${uid}g`)}${auraDefs(uid, '#ffe27a')}</defs>${aura(uid, 62)}
    <g stroke-linecap="round" stroke-linejoin="round">
    <path d="${handle}" fill="none" stroke="${GOLD.ink}" stroke-width="12"/><path d="${handle}" fill="none" stroke="url(#${uid}g)" stroke-width="7.5"/>
    <path d="M-92 40Q-80 46 -90 54M-96 66Q-84 70 -94 78" fill="none" stroke="${GOLD.ink}" stroke-width="2.4"/>
    ${gem(-100, 90, 6, p.base, p.ink)}${gem(-93, 50, 4, p.base, p.ink)}
    ${pair(`${lens(o, p.light, .14)}<path d="${o}" fill="none" stroke="${GOLD.ink}" stroke-width="12"/><path d="${o}" fill="none" stroke="url(#${uid}g)" stroke-width="8"/>
      ${glint()}`)}
    ${frame('M-10 -4Q0 -12 10 -4', GOLD, 9, 5)}
    <g transform="translate(0 -26)"><path d="M-14 6L-16 -12L-7 -4L0 -16L7 -4L16 -12L14 6Z" fill="url(#${uid}g)" stroke="${GOLD.ink}" stroke-width="2.6"/>
      <circle cy="-17" r="2.6" fill="${p.base}" stroke="${p.ink}" stroke-width="1.4"/><circle cx="0" cy="0" r="3" fill="${p.base}" stroke="${p.ink}" stroke-width="1.4"/></g>
    ${spark(-86, -40, 8, '#fff6b0')}${spark(90, -38, 9, '#fff6b0')}${spark(32, -48, 5)}${spark(98, 30, 5)}${spark(-70, 96, 5, '#fff6b0')}</g>`;
}

// 24 Starry night mask: a sky full of stars, a crescent moon, gold trim, glow.
const NIGHT = sym('M1 -34Q-30 -46 -64 -44Q-100 -42 -110 -16Q-114 10 -98 28Q-74 50 -42 42Q-24 36 -14 24Q-6 18 1 18');
const SKY_STARS = [[-96, -16, 2.2], [-82, -34, 1.6], [-56, -42, 2], [-30, -38, 1.4], [-20, -28, 2], [-100, 12, 1.6], [-86, 34, 2], [-60, 46, 1.6], [-14, 30, 1.4]];
function nightMask(p, uid) {
  const dots = [...SKY_STARS, ...SKY_STARS.map(([x, y, r]) => [-x, y + (x % 3), r])].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
  return `<defs><linearGradient id="${uid}n" gradientUnits="userSpaceOnUse" x1="0" y1="-46" x2="0" y2="48"><stop offset="0" stop-color="${p.dark}"/><stop offset=".6" stop-color="${p.base}"/><stop offset="1" stop-color="${p.light}"/></linearGradient>${goldGrad(`${uid}g`)}${auraDefs(uid, p.accent)}</defs>${aura(uid, 68)}
    <g stroke-linejoin="round" stroke-linecap="round">
    <path d="${NIGHT}${HOLES}" fill-rule="evenodd" fill="url(#${uid}n)" stroke="${p.ink}" stroke-width="3.6"/>
    <g fill="#fff" opacity=".9">${dots}</g>
    <path d="${NIGHT}" fill="none" stroke="url(#${uid}g)" stroke-width="2.6" transform="scale(.95)"/>
    <path d="${HOLES}" fill="none" stroke="${GOLD.ink}" stroke-width="7"/><path d="${HOLES}" fill="none" stroke="url(#${uid}g)" stroke-width="4"/>
    <path d="M6 -56Q-14 -50 -12 -32Q-10 -16 8 -14Q-4 -22 -4 -34Q-4 -48 6 -56Z" fill="url(#${uid}g)" stroke="${GOLD.ink}" stroke-width="2.6"/>
    ${spark(14, -36, 6, p.accent)}${spark(-74, -24, 5, p.accent)}${spark(74, -24, 5, p.accent)}
    ${spark(-110, -42, 8, '#fff6b0')}${spark(112, -40, 9, '#fff6b0')}${spark(-114, 30, 5)}${spark(112, 34, 6, '#fff6b0')}</g>`;
}

// ---------- palettes of the gold tiers ----------
const METAL_ROSE = P('розово-золотой', 'розово-золотая', 'розово-золотое', 'розово-золотые', '#f2a99a', '#ffe0d6', '#c97566', '#6e2f2a', '#fff3b0', '#8a6a14');
const GEMS = {
  diamond:  P('бриллиантовый', 'бриллиантовая', 'бриллиантовое', 'бриллиантовые', '#eaf6ff', '#ffffff', '#9fd2f2', '#3d6a8a', '#ffffff', '#3d6a8a'),
  ruby:     P('рубиновый', 'рубиновая', 'рубиновое', 'рубиновые', '#ff3355', '#ffb0bf', '#b5102e', '#5e0716', '#ffd25e', '#8f5a12'),
  sapphire: P('сапфировый', 'сапфировая', 'сапфировое', 'сапфировые', '#3b7bff', '#b5d0ff', '#1d47b8', '#0e2160', '#ffd25e', '#8f5a12'),
  emerald:  P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#1fcf7a', '#b0f5d2', '#0f8a4e', '#063f24', '#ffd25e', '#8f5a12'),
  amethyst: P('аметистовый', 'аметистовая', 'аметистовое', 'аметистовые', '#b05cff', '#e6c8ff', '#7a2fd0', '#3a1268', '#ffd25e', '#8f5a12'),
};
const FIRES = [
  P('огненный', 'огненная', 'огненное', 'огненные', '#ff6a2a', '#ffe066', '#d6202e', '#6e1010', '#ffe066', '#8f5a12'),
  P('лазурный', 'лазурная', 'лазурное', 'лазурные', '#3fb0ff', '#c8f2ff', '#2546c8', '#0f1f66', '#ff5a8a', '#7a1a3a'),
  P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#2fd08a', '#e2ff9a', '#0f7a5a', '#063a2a', '#ff5a6a', '#6e1020'),
  P('аметистовый', 'аметистовая', 'аметистовое', 'аметистовые', '#b05cff', '#ffc8f0', '#5a2fc0', '#2a1060', '#7fe8ff', '#1a5a6e'),
  P('солнечный', 'солнечная', 'солнечное', 'солнечные', '#ffb52e', '#fff6c0', '#f06a1a', '#7a3010', '#3fd0e0', '#155e6b'),
];
const NIGHTS = [
  P('полночный', 'полночная', 'полночное', 'полночные', '#2a3a8a', '#6a7fd8', '#121a4a', '#070b24', '#ffe27a', '#8f5a12'),
  P('рассветный', 'рассветная', 'рассветное', 'рассветные', '#e0607a', '#ffc08a', '#6a2a7a', '#2e0f3a', '#fff3a0', '#8f5a12'),
  P('северный', 'северная', 'северное', 'северные', '#167a7a', '#6ff0b8', '#0f2e5a', '#051428', '#a8fff0', '#1a6e5a'),
  P('сиреневый', 'сиреневая', 'сиреневое', 'сиреневые', '#6a3fb8', '#d09aff', '#2a1660', '#120830', '#ffc8f0', '#8a2a6a'),
  P('серебряный', 'серебряная', 'серебряное', 'серебряные', '#5a6478', '#d8e0ee', '#2a3040', '#11141c', '#ffffff', '#4b5160'),
];

export const MODELS = [
  // 01–04 · coins
  { name: 'Очки круглые', gender: 'pl', colors: [C.rose, C.mint, C.navy, C.mustard, C.black], draw: roundGlasses },
  { name: 'Очки квадратные', gender: 'pl', colors: [C.black, C.red, C.sky, C.chocolate, C.lavender], draw: squareGlasses },
  { name: 'Очки «лисички»', gender: 'pl', colors: [C.red, C.black, C.rose, C.emerald, C.coral], draw: foxGlasses },
  { name: 'Авиаторы', gender: 'pl', colors: [C.gold, C.silver, METAL_ROSE, C.black, C.emerald], draw: aviators },
  // 05–08 · ★5
  { name: 'Очки-сердечки', gender: 'pl', colors: [C.red, C.rose, C.lavender, C.gold, C.sky], draw: heartGlasses },
  { name: 'Очки-звёздочки', gender: 'pl', colors: [C.gold, C.rose, C.sky, C.lavender, C.mint], draw: starGlasses },
  { name: 'Очки-пончики', gender: 'pl', colors: [C.rose, C.chocolate, C.mint, C.white, C.lavender], draw: donutGlasses },
  { name: 'Очки-котики', gender: 'pl', colors: [C.black, C.rose, C.white, C.mustard, C.lavender], draw: kittyGlasses },
  // 09–12 · ★15
  { name: '3D-очки', gender: 'pl', colors: [C.white, C.black, C.mustard, C.rose, C.sky], draw: glasses3d },
  { name: 'Очки-ромашки', gender: 'pl', colors: [C.white, C.rose, C.lavender, C.sky, C.coral], draw: daisyGlasses },
  { name: 'Лыжная маска', gender: 'f', colors: [C.red, C.sky, C.mint, C.black, C.lavender], draw: skiGoggles },
  { name: 'Карнавальная маска', gender: 'f', colors: [C.red, C.navy, C.emerald, C.lavender, C.black], draw: carnivalMask },
  // 13–16 · ★29
  { name: 'Монокль', gender: 'm', colors: [C.gold, C.silver, METAL_ROSE, C.black, C.chocolate], draw: monocle },
  { name: 'Маска героя', gender: 'f', colors: [C.red, C.black, C.navy, C.emerald, C.lavender], draw: heroMask },
  { name: 'Хрустальные очки', gender: 'pl', colors: [C.sky, C.rose, C.lavender, C.mint, C.white], draw: crystalGlasses },
  { name: 'Очки с жемчугом', gender: 'pl', colors: [C.black, C.rose, C.white, C.lavender, C.navy], draw: pearlGlasses },
  // 17–20 · ★59
  { name: 'Маска с перьями', gender: 'f', colors: [C.navy, C.red, C.emerald, C.lavender, C.black], draw: plumeMask },
  { name: 'Очки-радуга', gender: 'pl', colors: [C.white, C.rose, C.sky, C.lavender, C.mint], draw: rainbowGlasses },
  { name: 'Звёздное пенсне', gender: 'n', colors: [C.gold, C.silver, METAL_ROSE, { ...C.navy, accent: '#ffe27a' }, { ...C.lavender, accent: '#fff07a', accentInk: '#8a7a14' }], draw: starPinceNez },
  { name: 'Маска-бабочка', gender: 'f', colors: [C.sky, C.rose, C.lavender, C.mint, C.mustard], draw: butterflyMask },
  // 21–24 · ★99
  { name: 'Золотые очки', gender: 'pl', colors: [GEMS.diamond, GEMS.ruby, GEMS.sapphire, GEMS.emerald, GEMS.amethyst], draw: diamondGlasses },
  { name: 'Маска феникса', gender: 'f', colors: FIRES, draw: phoenixMask },
  { name: 'Королевский лорнет', gender: 'm', colors: [GEMS.ruby, GEMS.sapphire, GEMS.emerald, GEMS.amethyst, GEMS.diamond], draw: lorgnette },
  { name: 'Звёздная маска', gender: 'f', colors: NIGHTS, draw: nightMask },
];
