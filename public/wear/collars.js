// Ошейники (section `collars`, slot neck). 24 models: 01–04 for coins (30/60/100/180 🪙),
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
// Never remove or reorder models: the place in the list is the item id (w_collars_01_1 … w_collars_24_5).
// Look at it: `node scripts/wardrobe-preview.mjs collars` → shots/wardrobe-collars.png
//
// COORDINATES: the cat's head (as hats.js). Face centre 0,0; chin y ≈ 82. The collar band runs along
// M-56 66 Q0 96 56 66 (thicker bands stay within y ≈ 58…104); a tag or bell hangs at (0, 88…115).
// Drawn under the hats, over the face; follows the head and tucks under the chin when lying down.
import { PALETTES as C, rgrad, grad, heart } from './kit.js';

// ---------- helpers ----------
const f = (n) => +n.toFixed(1);
/** Centre line of the band (the contract's curve, 6 lower so it sits on the neck). */
const B = 'M-56 72Q0 102 56 72';
const pt = (t) => [-56 + 112 * t, 72 + 60 * t * (1 - t)];
const ang = (t) => (Math.atan2(60 * (1 - 2 * t), 112) * 180) / Math.PI;
/** Place a fragment on the band at t (0…1), turned along it; dy moves it across the band (down +). */
const at = (t, s, dy = 0) => {
  const [x, y] = pt(t);
  return `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(ang(t))})${dy ? ` translate(0 ${dy})` : ''}">${s}</g>`;
};
const along = (ts, s, dy) => ts.map((t, i) => at(t, typeof s === 'function' ? s(i, t) : s, dy)).join('');
/** Circles on the band at each t (no transform, cheaper than at()); dy across the band. */
const dots = (ts, r, attrs, dy = 0) => ts.map((t) => {
  const [x, y] = pt(t), a = (ang(t) * Math.PI) / 180;
  return `<circle cx="${f(x - Math.sin(a) * dy)}" cy="${f(y + Math.cos(a) * dy)}" r="${r}"/>`;
}).join('').replace(/^/, `<g ${attrs}>`) + '</g>';
const steps = (n, a = 0, b = 1) => Array.from({ length: n }, (_, i) => a + ((b - a) * (i + 0.5)) / n);
const line = (d, stroke, w, extra = '') => `<path d="${d}" stroke="${stroke}" stroke-width="${w}" fill="none"${extra}/>`;
const band = (p, w = 11.5, fill = p.base, ink = p.ink) =>
  line(B, ink, w + 5.5, ' stroke-linecap="round"') + line(B, fill, w, ' stroke-linecap="round"');
/** Highlight along the upper half and a soft shade along the lower half of the band. */
const gloss = (o = 0.5, w = 2.2) => line('M-48 70Q0 96 48 70', '#fff', w, ` opacity="${o}" stroke-linecap="round"`);
const under = (o = 0.18) => line('M-50 76Q0 104 50 76', '#000', 2.4, ` opacity="${o}" stroke-linecap="round"`);
/** Edge lines of a band 14 wide: top and bottom. */
const TOP = 'M-56 65Q0 95 56 65';
const BOT = 'M-56 79Q0 109 56 79';

const GOLD = { base: '#ffd25e', light: '#fff6c4', dark: '#d8931e', ink: '#7a4512' };
const SILV = { base: '#dfe3ea', light: '#ffffff', dark: '#9aa1ae', ink: '#4b5160' };
const ring = (m, y = 94, r = 5.5) =>
  `<circle cy="${y}" r="${r}" fill="none" stroke="${m.ink}" stroke-width="4.8"/><circle cy="${y}" r="${r}" fill="none" stroke="${m.base}" stroke-width="2.2"/>`;
const SP = 'M0 -10Q1.6 -1.6 10 0Q1.6 1.6 0 10Q-1.6 1.6 -10 0Q-1.6 -1.6 0 -10Z';
const sparks = (list, fill = '#fffbe0', st = '#d8931e') =>
  `<g fill="${fill}" stroke="${st}" stroke-width="1.4">${list.map(([x, y, s]) => `<path transform="translate(${x} ${y}) scale(${s})" d="${SP}"/>`).join('')}</g>`;
const auraDef = (id, c) => `<radialGradient id="${id}"><stop offset="0" stop-color="${c}" stop-opacity=".8"/><stop offset=".55" stop-color="${c}" stop-opacity=".3"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
const star = (r, k = 0.45) => {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI / 5) * i - Math.PI / 2, rr = i % 2 ? r * k : r;
    return `${f(Math.cos(a) * rr)} ${f(Math.sin(a) * rr)}`;
  });
  return `M${pts.join('L')}Z`;
};
/** Round faceted gem of radius r at x,y; fill is a radial gradient id. */
const gem = (x, y, r, id, ink) => `<g transform="translate(${f(x)} ${f(y)})"><circle r="${r}" fill="url(#${id})" stroke="${ink}" stroke-width="${r > 5 ? 2.2 : 1.6}"/>
  <path d="M${f(-r * 0.55)} ${f(-r * 0.1)}L0 ${f(-r * 0.6)}L${f(r * 0.55)} ${f(-r * 0.1)}L0 ${f(r * 0.62)}Z" fill="none" stroke="#fff" stroke-width="1" opacity=".55"/>
  <circle cx="${f(-r * 0.36)}" cy="${f(-r * 0.4)}" r="${f(r * 0.24)}" fill="#fff"/></g>`;
const DROP = 'M0 -13C6 -6 10 1 10 5A10 10 0 0 1 -10 5C-10 1 -6 -6 0 -13Z';
const paw = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cy="2.2" rx="3.8" ry="3.1"/><circle cx="-3.9" cy="-2.6" r="1.7"/><circle cx="-1.3" cy="-4.6" r="1.7"/><circle cx="1.3" cy="-4.6" r="1.7"/><circle cx="3.9" cy="-2.6" r="1.7"/></g>`;
/** Palette of a gem or a material, the same shape as in kit.js. */
const gp = (m, f, n, pl, base, light, dark, ink, accent = '#ffd25e', accentInk = '#7a4512') =>
  ({ name: { m, f, n, pl }, base, light, dark, ink, accent, accentInk });
const as = (p, over) => ({ ...p, ...over });

// ---------- 01–04: everyday ----------

// Leather band with stitching, a brass buckle and a round tag.
function leather(p, u) {
  const st = ` stroke-dasharray="3 3" opacity=".75"`;
  return `<defs>${rgrad(u + 'm', GOLD.light, GOLD.base, GOLD.dark)}</defs>
  ${band(p, 12)}${under()}
  ${line('M-52 69Q0 96 52 69', p.light, 1.2, st)}${line('M-52 77Q0 106 52 77', p.light, 1.2, st)}
  ${along([0.1, 0.15], `<circle r="1.7" fill="${p.ink}"/>`)}
  ${at(0.24, `<rect x="-6" y="-9" width="12" height="18" rx="3" fill="none" stroke="${GOLD.ink}" stroke-width="5"/><rect x="-6" y="-9" width="12" height="18" rx="3" fill="none" stroke="${GOLD.base}" stroke-width="2.4"/><path d="M-6 0H4" stroke="${GOLD.ink}" stroke-width="2.4" stroke-linecap="round"/>`)}
  ${ring(GOLD)}
  <circle cy="107" r="8.5" fill="url(#${u}m)" stroke="${GOLD.ink}" stroke-width="2.2"/><circle cy="107" r="5" fill="none" stroke="${GOLD.dark}" stroke-width="1.2"/>`;
}

// Collar with a heart-shaped tag.
function hearty(p, u) {
  return `<defs>${rgrad(u + 't', '#fff', p.accent, p.accentInk)}</defs>
  ${band(p)}${under(0.14)}
  ${line('M-52 70Q0 97 52 70', '#fff', 2.2, ' opacity=".5" stroke-dasharray="5 6" stroke-linecap="round"')}
  ${ring(p.accent === '#ffffff' ? SILV : { base: p.accent, ink: p.accentInk })}
  <g transform="translate(0 109)" fill="url(#${u}t)" stroke="${p.accentInk}" stroke-width="2.2">${heart(1.2)}
    <path d="M-8.5 -8.5Q-6 -11.5 -3 -10" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>`;
}

// A little golden bell.
const bell = (u, y = 106, r = 11) => `<g transform="translate(0 ${y})"><circle r="${r}" fill="url(#${u}b)" stroke="${GOLD.ink}" stroke-width="2.6"/>
  <path d="M${-r} -1Q0 5 ${r} -1" stroke="${GOLD.ink}" stroke-width="2" fill="none"/><path d="M${-r + 1} 1Q0 7 ${r - 1} 1" stroke="${GOLD.light}" stroke-width="1.2" fill="none" opacity=".8"/>
  <circle cy="${f(r * 0.5)}" r="2.5" fill="${GOLD.ink}"/><path d="M0 ${f(r * 0.5)}V${r - 0.5}" stroke="${GOLD.ink}" stroke-width="2"/>
  <ellipse cx="${f(-r * 0.4)}" cy="${f(-r * 0.45)}" rx="${f(r * 0.28)}" ry="${f(r * 0.2)}" fill="#fff" opacity=".9"/></g>`;
function belled(p, u) {
  return `<defs>${rgrad(u + 'b', GOLD.light, GOLD.base, GOLD.dark)}</defs>
  ${band(p)}${gloss(0.4)}${under()}${ring(GOLD)}${bell(u)}`;
}

// A bow in the colour of the band.
const bowShape = (p, fill, s = 1) => `<g transform="scale(${s})" stroke="${p.ink}" stroke-width="${f(2.6 / s)}">
  <path d="M-3 3L-11 20L-5 17L-1 22L3 4Z" fill="${p.dark}"/><path d="M3 3L11 20L5 17L1 22L-3 4Z" fill="${p.dark}"/>
  <path d="M0 0C-10 -13 -27 -12 -26 0C-25 11 -10 10 0 0Z" fill="${fill}"/><path d="M0 0C10 -13 27 -12 26 0C25 11 10 10 0 0Z" fill="${fill}"/>
  <path d="M-8 -1Q-15 -3 -19 1M8 -1Q15 -3 19 1" stroke="${p.dark}" stroke-width="${f(2 / s)}" fill="none" opacity=".7"/>
  <path d="M-20 -6Q-17 -9 -13 -8M14 -8Q18 -9 20 -6" stroke="#fff" stroke-width="${f(2 / s)}" fill="none" opacity=".7" stroke-linecap="round"/>
  <ellipse rx="6" ry="7" fill="${p.base}"/><path d="M-2 -4Q0 -5 2 -4" stroke="#fff" stroke-width="${f(1.6 / s)}" fill="none" opacity=".8"/></g>`;
function bowed(p, u) {
  return `<defs>${grad(u + 'w', p.light, p.base, p.dark)}</defs>
  ${band(p)}${gloss(0.4)}${under()}
  <g transform="translate(0 90)">${bowShape(p, `url(#${u}w)`)}</g>`;
}

// ---------- 05–08: a pattern or a cute detail ----------

function dotty(p, u) {
  const dot = p.base === C.white.base ? p.accent : '#fff';
  return `<defs>${rgrad(u + 't', '#fff', p.accent, p.accentInk)}</defs>
  ${band(p, 12)}${line(B, dot, 4.8, ' stroke-dasharray="0 10.5" stroke-dashoffset="-3" stroke-linecap="round"')}${under(0.14)}
  ${ring(SILV)}
  <circle cy="107" r="9" fill="url(#${u}t)" stroke="${p.accentInk}" stroke-width="2.2"/>
  <g fill="#fff" opacity=".9"><circle cx="-3" cy="104" r="2"/><circle cx="3.5" cy="109.5" r="1.6"/><circle cx="-2" cy="111.5" r="1.1"/></g>`;
}

function plaid(p, u) {
  const butt = (o, more = '') => ` stroke-linecap="butt" opacity="${o}"${more}`;
  return `<defs>${rgrad(u + 'm', SILV.light, SILV.base, SILV.dark)}</defs>
  ${band(p, 12)}
  ${line(B, p.dark, 12, butt(0.5, ' stroke-dasharray="4 6"'))}
  ${line(B, p.dark, 4.2, butt(0.45))}
  ${line(B, p.light, 12, butt(0.8, ' stroke-dasharray="1.2 8.8" stroke-dashoffset="-6.4"'))}
  ${line(B, p.light, 1.3, butt(0.9))}${line('M-56 68Q0 98 56 68', p.accent, 1.2, butt(0.9))}${line('M-56 76Q0 106 56 76', p.accent, 1.2, butt(0.9))}
  ${at(0.77, `<rect x="-6" y="-9" width="12" height="18" rx="3" fill="none" stroke="${SILV.ink}" stroke-width="5"/><rect x="-6" y="-9" width="12" height="18" rx="3" fill="none" stroke="${SILV.base}" stroke-width="2.4"/>`)}
  ${ring(SILV)}
  <g transform="translate(0 108) rotate(45)"><rect x="-7" y="-7" width="14" height="14" rx="3.5" fill="url(#${u}m)" stroke="${SILV.ink}" stroke-width="2.2"/></g>
  ${paw(0, 108.5, 0.75).replace('<g ', `<g fill="${p.base}" `)}`;
}

const flower = (r, petal, ink, mid) => {
  const pet = Array.from({ length: 5 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
    return `<circle cx="${f(Math.cos(a) * r * 0.62)}" cy="${f(Math.sin(a) * r * 0.62)}" r="${f(r * 0.5)}"/>`;
  }).join('');
  return `<g fill="${petal}" stroke="${ink}" stroke-width="1.5">${pet}</g><circle r="${f(r * 0.34)}" fill="${mid}" stroke="${ink}" stroke-width="1.2"/>`;
};
function flowery(p, u) {
  const small = flower(7, '#fff', p.ink, p.accent);
  return `${band(p, 12)}${gloss(0.35)}${under(0.14)}
  ${along([0.1, 0.27, 0.73, 0.9], small)}
  ${along([0.185, 0.815], `<ellipse rx="3.6" ry="2" fill="#7bc96f" stroke="#2f6b35" stroke-width="1.2"/>`, 1)}
  <g stroke="#2f6b35" stroke-width="1.5" fill="#7bc96f"><path d="M-6 95Q-17 92 -19 99Q-11 103 -6 95Z"/><path d="M6 95Q17 92 19 99Q11 103 6 95Z"/></g>
  <g transform="translate(0 97)">${flower(13, '#fff', p.ink, p.accent)}<circle cx="-2" cy="-2" r="1.6" fill="#fff"/></g>`;
}

// Bandana tied around the neck, with paw prints.
function bandana(p, u) {
  const paws = [[-24, 85, 0.85], [24, 85, 0.85], [0, 95, 1], [-11, 110, 0.85], [11, 110, 0.85], [-38, 77, 0.6], [38, 77, 0.6], [0, 123, 0.6]]
    .map(([x, y, s]) => paw(x, y, s)).join('');
  const tri = 'M-46 77Q0 95 46 77L6 131Q0 136 -6 131Z';
  return `<defs>${grad(u + 'b', p.light, p.base, p.dark)}<clipPath id="${u}c"><path d="${tri}"/></clipPath></defs>
  <path d="${tri}" fill="url(#${u}b)" stroke="${p.ink}" stroke-width="3.2"/>
  <g clip-path="url(#${u}c)" fill="#fff" opacity=".85">${paws}</g>
  <path d="M-60 65Q0 91 60 65L57 78Q0 104 -57 78Z" fill="${p.base}" stroke="${p.ink}" stroke-width="3.2"/>
  <path d="M-50 71Q0 93 50 71" stroke="#fff" stroke-width="2.6" fill="none" opacity=".4" stroke-linecap="round"/>
  <path d="M-30 101Q-16 111 -6 123" stroke="${p.dark}" stroke-width="2.4" fill="none" opacity=".5"/>
  <path d="M38 76L52 92L58 84Z" fill="${p.dark}" stroke="${p.ink}" stroke-width="2.6"/>`;
}

// ---------- 09–12: two-tone, richer ----------

function lacy(p, u) {
  const ts = steps(15, 0.02, 0.98);
  return `${dots(ts, 5, 'fill="#fff" stroke="#b9aab5" stroke-width="1.3"', 8.5)}${dots(ts, 1.5, `fill="${p.dark}" opacity=".45"`, 10)}
  ${band(p, 11)}${gloss(0.35)}
  ${line('M-52 68Q0 95 52 68', '#fff', 2.4, ' stroke-dasharray="0.1 4" stroke-linecap="round" opacity=".9"')}
  <circle cy="106" r="5.4" fill="#fff" stroke="#9c8f9a" stroke-width="1.8"/><circle cx="-1.8" cy="104" r="1.6" fill="#fff"/><circle cy="106" r="5.4" fill="${p.light}" opacity=".25"/>
  <path d="M0 96V100.5" stroke="#9c8f9a" stroke-width="1.6"/>
  <g transform="translate(0 91)">${bowShape({ base: p.accent, dark: p.accentDark || p.accentInk, ink: p.accentInk }, p.accent, 0.62)}</g>`;
}

function spiky(p, u) {
  const spike = `<path d="M-6.5 0Q-5.5 8.5 -1.8 13Q0 14.6 1.8 13Q5.5 8.5 6.5 0Z" fill="url(#${u}s)" stroke="${p.accentInk}" stroke-width="1.8"/><path d="M-3 3Q-2.4 7 -1 9.5" stroke="#fff" stroke-width="1.5" fill="none" opacity=".85" stroke-linecap="round"/>`;
  return `<defs>${grad(u + 's', '#fff', p.accent, p.accentInk)}${rgrad(u + 'm', SILV.light, SILV.base, SILV.dark)}</defs>
  ${along([0.1, 0.24, 0.38, 0.62, 0.76, 0.9], spike, 5)}
  ${band(p, 12)}${gloss(0.3)}${under()}
  ${dots([0.17, 0.31, 0.45, 0.55, 0.69, 0.83], 2.6, `fill="url(#${u}m)" stroke="${SILV.ink}" stroke-width="1.3"`)}
  ${ring(SILV)}
  <path transform="translate(0 109)" d="${star(10)}" fill="url(#${u}m)" stroke="${SILV.ink}" stroke-width="2"/>
  <path transform="translate(0 109)" d="${star(4.5)}" fill="${p.accent}"/>`;
}

function braided(p, u) {
  const seg = (i) => `<ellipse rx="6.4" ry="3.8" transform="rotate(${i % 2 ? -38 : 38})" fill="${i % 2 ? p.accent : p.base}" stroke="${p.ink}" stroke-width="1.6"/>`;
  return `<defs>${rgrad(u + 'w', '#fff', p.accent, p.accentInk)}</defs>
  ${line(B, p.ink, 14, ' stroke-linecap="round"')}
  ${along(steps(16, 0.01, 0.99), seg)}${gloss(0.3, 1.4)}
  <path d="M-6 104L-8.5 123Q0 127 8.5 123L6 104Z" fill="${p.base}" stroke="${p.ink}" stroke-width="2.2"/>
  <path d="M-3 106L-4 123M0 106V124M3 106L4 123" stroke="${p.dark}" stroke-width="1.3"/>
  <rect x="-7" y="101" width="14" height="5" rx="2" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.8"/>
  <circle cy="95" r="7" fill="url(#${u}w)" stroke="${p.accentInk}" stroke-width="2"/>`;
}

function sailor(p, u) {
  const flap = 'M-63 60Q-30 84 0 88Q30 84 63 60Q69 82 60 98Q36 106 12 113L0 123L-12 113Q-36 106 -60 98Q-69 82 -63 60Z';
  const s = p.stripe || '#fff';
  return `<defs>${grad(u + 'k', p.light, p.base, p.dark)}</defs>
  <path d="${flap}" fill="url(#${u}k)" stroke="${p.ink}" stroke-width="3.2"/>
  <g stroke="${s}" stroke-width="2.4" fill="none" stroke-linecap="round"><path d="M-55 92Q-32 99 -9 108M55 92Q32 99 9 108"/><path d="M-53 86Q-31 93 -7 102M53 86Q31 93 7 102"/></g>
  <path d="M-58 68Q-30 87 0 91Q30 87 58 68" stroke="#fff" stroke-width="2.2" fill="none" opacity=".35" stroke-linecap="round"/>
  <g transform="translate(0 102)" stroke="${p.accentInk}" stroke-width="2.4" fill="${p.accent}">
    <path d="M-4 3L-10 20L-2 17ZM4 3L10 20L2 17Z"/><path d="M0 0L-14 -7L-13 7ZM0 0L14 -7L13 7Z"/>
    <rect x="-5" y="-5" width="10" height="10" rx="3"/></g>`;
}

// ---------- 13–16: special materials ----------

function velvet(p, u) {
  const cat = 'M-6 5Q-8 -2 -5 -5L-6 -11L-1.5 -7Q0 -7.6 1.5 -7L6 -11L5 -5Q8 -2 6 5Q0 8 -6 5Z';
  return `<defs>${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}${rgrad(u + 'c', '#fff', '#fbf1ea', '#e3d2c6')}</defs>
  ${band(p, 14)}
  ${line('M-50 70Q0 97 50 70', p.light, 3.5, ' opacity=".45" stroke-linecap="round"')}${line('M-46 70Q0 96 46 70', '#fff', 1.4, ' opacity=".5" stroke-linecap="round"')}
  ${line('M-50 77Q0 104 50 77', '#000', 3, ' opacity=".2" stroke-linecap="round"')}
  ${line(TOP, GOLD.base, 2, ' stroke-linecap="round"')}${line(BOT, GOLD.base, 2, ' stroke-linecap="round"')}
  <circle cy="91" r="4.2" fill="none" stroke="${GOLD.ink}" stroke-width="3.6"/><circle cy="91" r="4.2" fill="none" stroke="${GOLD.base}" stroke-width="1.6"/>
  <ellipse cy="105" rx="12.5" ry="14.5" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="2.2"/>
  <ellipse cy="105" rx="12.5" ry="14.5" fill="none" stroke="${GOLD.light}" stroke-width="2" stroke-dasharray="0 4.6" stroke-linecap="round"/>
  <ellipse cy="105" rx="8.5" ry="10.5" fill="url(#${u}c)" stroke="${GOLD.ink}" stroke-width="1.6"/>
  <path transform="translate(0 107)" d="${cat}" fill="${p.base}"/>`;
}

function satin(p, u) {
  const loop = 'M0 0C-12 -20 -38 -20 -36 -2C-34 14 -12 12 0 0Z';
  return `<defs>${grad(u + 's', p.light, p.base, p.dark)}${rgrad(u + 'k', '#fff', p.base, p.dark)}</defs>
  ${band(p, 8, `url(#${u}s)`)}${line('M-48 70Q0 95 48 70', '#fff', 1.6, ' opacity=".6" stroke-linecap="round"')}
  <g transform="translate(0 92)" stroke="${p.ink}" stroke-width="2.6">
    <path d="M-4 3L-15 30L-8 26L-5 33L4 4Z" fill="url(#${u}s)"/><path d="M4 3L15 30L8 26L5 33L-4 4Z" fill="url(#${u}s)"/>
    <path d="${loop}" fill="url(#${u}s)"/><path d="${loop}" transform="scale(-1 1)" fill="url(#${u}s)"/>
    <path d="M-10 -1Q-20 -6 -28 -1M10 -1Q20 -6 28 -1M-9 3Q-18 6 -25 6M9 3Q18 6 25 6" stroke="${p.dark}" stroke-width="1.8" fill="none" opacity=".75"/>
    <path d="M-30 -9Q-25 -15 -17 -13M17 -13Q25 -15 30 -9M-11 13L-8 20" stroke="#fff" stroke-width="2.6" fill="none" opacity=".85" stroke-linecap="round"/>
    <rect x="-7" y="-8" width="14" height="16" rx="5" fill="url(#${u}k)"/>
    <path d="M-3 -4Q0 -5.5 3 -4" stroke="#fff" stroke-width="1.8" fill="none" opacity=".9" stroke-linecap="round"/></g>`;
}

function furry(p, u) {
  const ts = steps(12, -0.01, 1.01);
  const puff = (r) => ts.map((t, i) => { const [x, y] = pt(t); return `<circle cx="${f(x)}" cy="${f(y + (i % 2 ? 1.5 : -1.5))}" r="${r}"/>`; }).join('');
  return `<defs>${rgrad(u + 'f', p.light, p.base, p.dark)}${rgrad(u + 'p', '#fff', p.accent, p.accentInk)}</defs>
  <g fill="${p.ink}">${puff(11.2)}</g><g fill="url(#${u}f)">${puff(8.8)}</g>
  ${dots(ts, 2.6, 'fill="#fff" opacity=".7"', -4.5)}${dots(ts.filter((_, i) => i % 2), 1.4, `fill="${p.dark}" opacity=".5"`, 5)}
  <path d="M-3 95Q-8 103 -10 110M3 95Q7 104 9 113" stroke="${p.accentInk}" stroke-width="2" fill="none"/>
  <circle cx="-10" cy="112" r="7" fill="url(#${u}p)" stroke="${p.accentInk}" stroke-width="2" stroke-dasharray="3 1.2"/>
  <circle cx="9" cy="116" r="7" fill="url(#${u}p)" stroke="${p.accentInk}" stroke-width="2" stroke-dasharray="3 1.2"/>`;
}

function reflective(p, u) {
  return `<defs>${rgrad(u + 'm', SILV.light, SILV.base, SILV.dark)}${rgrad(u + 'r', '#fff', p.base, p.dark)}</defs>
  ${band(p, 13)}${line('M-50 69Q0 95 50 69', '#fff', 1.6, ' opacity=".5" stroke-linecap="round"')}
  ${line(B, SILV.ink, 6, ' stroke-linecap="butt"')}${line(B, SILV.base, 4.2, ' stroke-linecap="butt"')}
  ${line(B, '#fff', 4.2, ' stroke-linecap="butt" stroke-dasharray="2 5 1 13"')}
  ${dots([0.08, 0.17, 0.83, 0.92], 2.5, `fill="url(#${u}m)" stroke="${SILV.ink}" stroke-width="1.3"`)}
  ${at(0.29, `<rect x="-8" y="-8.5" width="16" height="17" rx="4" fill="${p.dark}" stroke="${p.ink}" stroke-width="2"/><path d="M-3 -5V5M1 -5V5" stroke="${p.light}" stroke-width="1.5"/>`)}
  ${ring(SILV)}
  <g transform="translate(0 108)"><circle r="10" fill="url(#${u}m)" stroke="${SILV.ink}" stroke-width="2.2"/><circle r="6.5" fill="url(#${u}r)" stroke="${p.ink}" stroke-width="1.4"/>
    <path d="M-6.5 0H6.5M-3.2 -5.6L3.2 5.6M3.2 -5.6L-3.2 5.6" stroke="#fff" stroke-width="1" opacity=".55"/><path d="M-6 -5Q-3 -8 1 -8.2" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round"/></g>
  ${sparks([[-30, 82, 0.35], [44, 74, 0.3]], '#fff', SILV.dark)}`;
}

// ---------- 17–20: festive, gems and gold ----------

function pearly(p, u) {
  return `<defs>${rgrad(u + 'p', '#fff', p.pearl || '#f6f0f6', p.pearlInk || '#bcaec3')}${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}</defs>
  ${band(p, 10)}${gloss(0.5, 1.6)}
  ${dots(steps(13, 0, 1).filter((_, i) => i !== 6), 4.9, `fill="url(#${u}p)" stroke="${p.pearlInk || '#8f8197'}" stroke-width="1.3"`)}
  <circle cy="88" r="5.6" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.8"/><circle cy="88" r="2.4" fill="${p.accent}" stroke="${GOLD.ink}" stroke-width="1"/>
  <path d="M0 93V97" stroke="${GOLD.ink}" stroke-width="2.4"/>
  <g transform="translate(0 110) scale(.9)"><path d="${DROP}" fill="url(#${u}p)" stroke="${p.pearlInk || '#8f8197'}" stroke-width="1.8"/>
    <path d="M-5 -10Q0 -16 5 -10L3 -6Q0 -8 -3 -6Z" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.4"/><ellipse cx="-3.5" cy="2" rx="2.5" ry="3.5" fill="#fff" opacity=".9"/></g>
  ${sparks([[-22, 106, 0.42], [24, 101, 0.5], [48, 86, 0.3]])}`;
}

function crystal(p, u) {
  const ts = steps(11, 0, 1).filter((_, i) => i !== 5);
  const xy = (t, dx, dy) => { const [x, y] = pt(t), a = (ang(t) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); return `${f(x + c * dx - s * dy)} ${f(y + s * dx + c * dy)}`; };
  const cuts = ts.map((t) => `M${xy(t, 0, -6.2)}L${xy(t, 5.2, 0)}L${xy(t, 0, 6.2)}L${xy(t, -5.2, 0)}Z`).join('');
  const glints = ts.map((t) => `M${xy(t, -2.6, -0.8)}L${xy(t, 0, -3.8)}`).join('');
  const big = 'M-8 -10H8L12 -3L0 16L-12 -3Z';
  return `<defs>${grad(u + 'c', '#fff', p.light, p.base)}${grad(u + 'm', SILV.light, SILV.base, SILV.dark)}</defs>
  ${band(p, 12)}${gloss(0.35)}${under()}
  <path d="${cuts}" fill="${p.light}" stroke="${SILV.ink}" stroke-width="1.5"/><path d="${glints}" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>
  <path d="M-4 90H4L3 96H-3Z" fill="url(#${u}m)" stroke="${SILV.ink}" stroke-width="1.6"/>
  <g transform="translate(0 106)"><path d="${big}" fill="url(#${u}c)" stroke="${p.ink}" stroke-width="2.2"/>
    <path d="M-12 -3H12M-4 -10L-5 -3L0 16L5 -3L4 -10" stroke="${p.dark}" stroke-width="1.2" fill="none" opacity=".7"/>
    <path d="M-7 -6L-4 -9" stroke="#fff" stroke-width="2" stroke-linecap="round"/></g>
  ${sparks([[-20, 100, 0.5], [21, 115, 0.4], [-44, 80, 0.32], [40, 78, 0.38]], '#fff', p.dark)}`;
}

function starry(p, u) {
  return `<defs><linearGradient id="${u}n" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${p.dark}"/><stop offset=".5" stop-color="${p.base}"/><stop offset="1" stop-color="${p.dark}"/></linearGradient>${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}</defs>
  ${band(p, 13, `url(#${u}n)`)}${gloss(0.3, 1.6)}
  ${along([0.1, 0.3, 0.7, 0.9], `<path d="${star(4.6)}" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1"/>`)}
  ${dots([0.2, 0.39, 0.61, 0.8], 1.4, 'fill="#fff"', -2)}${dots([0.16, 0.43, 0.57, 0.85], 1, 'fill="#fff" opacity=".8"', 3)}
  ${ring(GOLD, 93, 4.6)}
  <g transform="translate(0 108)"><path d="M3 -13A13 13 0 1 0 12 7A10 10 0 1 1 3 -13Z" transform="rotate(-20)" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="2"/>
    <path transform="translate(5 1)" d="${star(6.5)}" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.6"/></g>
  ${sparks([[-22, 103, 0.42], [22, 116, 0.36], [-46, 80, 0.3], [45, 79, 0.35]])}`;
}

function locket(p, u) {
  return `<defs>${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}${rgrad(u + 'j', '#fff', p.accent, p.accentInk)}</defs>
  ${band(p, 12)}${gloss(0.35)}${under()}
  ${line('M-56 66Q0 96 56 66', GOLD.base, 1.8, ' stroke-linecap="round"')}${line('M-56 78Q0 108 56 78', GOLD.base, 1.8, ' stroke-linecap="round"')}
  ${ring(GOLD, 92, 4.6)}
  <g transform="translate(0 111)"><g fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="2.2">${heart(1.4)}</g>
    <g fill="none" stroke="${GOLD.dark}" stroke-width="1.2">${heart(1.05)}</g>
    ${gem(0, -4, 5, u + 'j', p.accentInk)}
    <path d="M-12 -12Q-9 -16 -5 -14" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round"/></g>
  ${sparks([[-24, 104, 0.42], [25, 112, 0.36], [44, 80, 0.3]])}`;
}

// ---------- 21–24: legendary ----------

function golden(p, u) {
  const ts = steps(15, 0, 1);
  return `<defs>${auraDef(u + 'a', p.base)}${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}${rgrad(u + 'j', '#fff', p.base, p.dark)}</defs>
  <ellipse cy="106" rx="38" ry="27" fill="url(#${u}a)"/>
  ${line(B, GOLD.ink, 16, ' stroke-linecap="round"')}
  ${line(B, GOLD.base, 12, ' stroke-linecap="butt" stroke-dasharray="6.2 2.4"')}${line('M-50 69Q0 96 50 69', GOLD.light, 3, ' stroke-linecap="butt" stroke-dasharray="6.2 2.4"')}${line('M-50 76Q0 104 50 76', GOLD.dark, 2.6, ' stroke-linecap="butt" stroke-dasharray="6.2 2.4"')}
  ${dots(ts.filter((_, i) => i % 2 && i !== 7), 2.6, `fill="url(#${u}j)" stroke="${p.ink}" stroke-width="1"`, 1)}
  <g transform="translate(0 105)"><g fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.6">${Array.from({ length: 10 }, (_, i) => {
    const a = (Math.PI * i) / 5;
    return `<circle cx="${f(Math.cos(a) * 11)}" cy="${f(Math.sin(a) * 11)}" r="4.2"/>`;
  }).join('')}</g><circle r="11" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.8"/>
    ${gem(0, 0, 7.5, u + 'j', p.ink)}
    <path d="M0 15L4 19L0 25L-4 19Z" fill="url(#${u}j)" stroke="${p.ink}" stroke-width="1.4"/></g>
  <path d="M-3 90H3L2 95H-2Z" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.4"/>
  ${sparks([[-26, 100, 0.55], [27, 112, 0.45], [-17, 124, 0.3], [-48, 78, 0.4], [47, 80, 0.45], [18, 92, 0.25]])}`;
}

function precious(p, u) {
  return `<defs>${auraDef(u + 'a', p.light)}${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}${rgrad(u + 'j', '#fff', p.base, p.dark)}${rgrad(u + 'd', '#fff', '#eef6ff', '#9fb4cc')}</defs>
  <ellipse cy="108" rx="34" ry="30" fill="url(#${u}a)"/>
  ${band(p, 14, p.dark)}${line('M-50 70Q0 97 50 70', p.base, 3, ' opacity=".6" stroke-linecap="round"')}
  ${line(TOP, GOLD.ink, 3.6, ' stroke-linecap="round"')}${line(TOP, GOLD.base, 1.8, ' stroke-linecap="round"')}
  ${line(BOT, GOLD.ink, 3.6, ' stroke-linecap="round"')}${line(BOT, GOLD.base, 1.8, ' stroke-linecap="round"')}
  ${line(BOT, GOLD.base, 4.4, ' stroke-dasharray="0 6" stroke-linecap="round"')}
  ${dots([0.12, 0.26, 0.74, 0.88], 3.8, `fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.2"`)}${dots([0.12, 0.26, 0.74, 0.88], 2.3, `fill="url(#${u}j)"`)}
  ${dots([0.19, 0.37, 0.63, 0.81], 1.9, `fill="url(#${u}d)" stroke="${SILV.ink}" stroke-width="1"`)}
  <path d="M-6 88Q0 84 6 88L4 95H-4Z" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.6"/>
  <g transform="translate(0 112)">
    <g fill="url(#${u}d)" stroke="${SILV.ink}" stroke-width="1">${[[-13, -9], [13, -9], [-15, 3], [15, 3], [-9, 14], [9, 14]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.4"/>`).join('')}</g>
    <path d="${DROP}" transform="translate(0 1) scale(1.25)" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.6"/>
    <path d="${DROP}" fill="url(#${u}j)" stroke="${p.ink}" stroke-width="1.6"/>
    <path d="M0 -13L-4 4L0 14L4 4Z M-10 5H10" fill="none" stroke="#fff" stroke-width="1" opacity=".5"/>
    <ellipse cx="-4" cy="0" rx="2.2" ry="3.6" fill="#fff" opacity=".9"/></g>
  ${sparks([[-26, 102, 0.55], [26, 120, 0.45], [28, 96, 0.3], [-48, 79, 0.4], [47, 78, 0.42]])}`;
}

function royal(p, u) {
  const crown = 'M-15 6L-17 -10L-8 -2L0 -14L8 -2L17 -10L15 6Z';
  const tails = along([0.08, 0.22, 0.36, 0.64, 0.78, 0.92], '<path d="M0 -3L-1.7 0.5L0 4L1.7 0.5Z" fill="#221e28"/>', -6);
  return `<defs>${auraDef(u + 'a', GOLD.light)}${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}${rgrad(u + 'j', '#fff', p.base, p.dark)}${rgrad(u + 'f', '#fff', '#fbf7f1', '#ddd4ca')}</defs>
  <ellipse cy="106" rx="38" ry="28" fill="url(#${u}a)"/>
  ${band(p, 15)}${line('M-50 77Q0 104 50 77', p.light, 2.4, ' opacity=".45" stroke-linecap="round"')}
  ${line(BOT, GOLD.ink, 3.8, ' stroke-linecap="round"')}${line(BOT, GOLD.base, 2, ' stroke-linecap="round"')}
  ${line('M-56 68Q0 98 56 68', '#6b6058', 9, ' stroke-linecap="round"')}${line('M-56 68Q0 98 56 68', `url(#${u}f)`, 6.6, ' stroke-linecap="round"')}
  ${tails}
  <path d="M-3 91H3L2 96H-2Z" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.4"/>
  <g transform="translate(0 109) scale(1.25)"><path d="${crown}" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="2.2"/>
    <rect x="-16" y="3" width="32" height="6" rx="2.5" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="2"/>
    <g fill="#fff" stroke="#9c8f9a" stroke-width="1"><circle cx="-17" cy="-11" r="2.6"/><circle cy="-15.5" r="2.8"/><circle cx="17" cy="-11" r="2.6"/></g>
    ${gem(0, -2, 4, u + 'j', p.ink)}<circle cx="-9" cy="6" r="1.8" fill="url(#${u}j)"/><circle cx="9" cy="6" r="1.8" fill="url(#${u}j)"/><circle cy="6" r="1.8" fill="url(#${u}j)"/>
    <path d="M-12 -4L-13 1" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/></g>
  ${sparks([[-27, 102, 0.55], [27, 104, 0.5], [-18, 124, 0.32], [20, 124, 0.3], [-48, 78, 0.4], [48, 78, 0.4]])}`;
}

function winged(p, u) {
  const wing = 'M-7 -3C-14 -14 -26 -18 -35 -14Q-39 -6 -31 -6Q-33 1 -24 0Q-24 7 -15 4Q-10 5 -7 3Z';
  return `<defs>${auraDef(u + 'a', p.light)}${rgrad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}${rgrad(u + 'j', '#fff', p.base, p.dark)}${rgrad(u + 'w', '#fff', '#ffffff', '#e6dccf')}${rgrad(u + 'p', '#fff', '#fbf3f6', '#c9b7c6')}</defs>
  <ellipse cy="104" rx="46" ry="28" fill="url(#${u}a)"/>
  ${line(B, GOLD.ink, 9, ' stroke-linecap="round"')}${line(B, `url(#${u}g)`, 5.6, ' stroke-linecap="round"')}
  ${line(B, GOLD.light, 5.6, ' stroke-dasharray="1 4" stroke-linecap="butt" opacity=".9"')}
  ${dots(steps(10, 0.02, 0.98).filter((_, i) => i !== 4 && i !== 5), 4.3, `fill="url(#${u}p)" stroke="#9c8f9a" stroke-width="1.2"`)}
  ${dots([0.15, 0.37, 0.63, 0.85], 2.6, `fill="url(#${u}j)" stroke="${p.ink}" stroke-width="1"`)}
  <g transform="translate(0 106)">
    <g fill="url(#${u}w)" stroke="${GOLD.ink}" stroke-width="1.8"><path d="${wing}"/><path d="${wing}" transform="scale(-1 1)"/></g>
    <path d="M-12 -6Q-20 -10 -29 -10M12 -6Q20 -10 29 -10M-11 -1Q-17 -2 -23 -3M11 -1Q17 -2 23 -3" stroke="${GOLD.dark}" stroke-width="1.2" fill="none"/>
    <g fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="2">${heart(0.95)}</g>
    <g fill="url(#${u}j)" stroke="${p.ink}" stroke-width="1.4">${heart(0.68)}</g>
    <path d="M-6 -7Q-4.5 -9 -2.5 -8" stroke="#fff" stroke-width="1.8" fill="none" stroke-linecap="round"/>
    <circle cy="-15" r="3" fill="none" stroke="${GOLD.ink}" stroke-width="3.2"/><circle cy="-15" r="3" fill="none" stroke="${GOLD.base}" stroke-width="1.4"/></g>
  ${sparks([[-40, 98, 0.5], [40, 100, 0.55], [-20, 124, 0.35], [22, 123, 0.4], [-50, 76, 0.35], [50, 77, 0.38], [0, 132, 0.3]])}`;
}

// ---------- colourways ----------
const NEON = {
  lime: gp('салатовый', 'салатовая', 'салатовое', 'салатовые', '#9be04a', '#dcffb0', '#64a81f', '#2f5a0d', '#ffffff', '#4b5160'),
  orange: gp('оранжевый', 'оранжевая', 'оранжевое', 'оранжевые', '#ff9a3c', '#ffd7ae', '#e06a12', '#7a3508', '#ffffff', '#4b5160'),
};
const WINE = gp('бордовый', 'бордовая', 'бордовое', 'бордовые', '#9c2742', '#e7708c', '#6c1528', '#330910');
const G = { // gems: base (the stone), light, dark, ink; the metal is gold
  ruby: ['#e8304a', '#ff9aa6', '#a0122a', '#4f0613'],
  emerald: ['#1fbf73', '#9af0c4', '#0d7f4a', '#063b22'],
  sapphire: ['#3d6ee8', '#a9c3ff', '#1d3fa6', '#0b1d55'],
  amethyst: ['#a35be0', '#e1c2ff', '#6e2fae', '#33114f'],
  diamond: ['#d9ecff', '#ffffff', '#9fbfe0', '#3d5878'],
  topaz: ['#ffb02e', '#ffe39a', '#d07a0c', '#6a3a05'],
  rose: ['#ff7fae', '#ffd0e2', '#d8487d', '#7a1d41'],
  aqua: ['#4fd0e8', '#c4f4ff', '#1d97b4', '#0b4a5a'],
  mint: ['#5ee0b0', '#c8fbe7', '#25a57c', '#0e4f3a'],
};
const withGems = (names) => names.map(([k, label]) => gp(label, label, label, label, ...G[k]));
const gemAdj = (k, m, f, n, pl) => gp(m, f, n, pl, ...G[k]);

export const MODELS = [
  // 01–04 for coins
  { name: 'Кожаный ошейник', gender: 'm', colors: [C.chocolate, C.red, C.black, C.navy, C.emerald], draw: leather },
  { name: 'Ошейник с сердечком', gender: 'm', colors: [C.rose, C.mint, C.sky, C.lavender, C.red], draw: hearty },
  { name: 'Ошейник с бубенчиком', gender: 'm', colors: [C.red, C.sky, C.emerald, C.lavender, C.navy], draw: belled },
  { name: 'Ошейник с бантиком', gender: 'm', colors: [C.rose, C.mint, C.sky, C.lavender, C.coral], draw: bowed },
  // 05–08 ★5
  { name: 'Ошейник в горошек', gender: 'm', colors: [C.red, C.navy, C.rose, C.mint, C.mustard], draw: dotty },
  { name: 'Клетчатый ошейник', gender: 'm', colors: [C.red, C.emerald, C.navy, C.mustard, C.lavender], draw: plaid },
  { name: 'Ошейник с цветочками', gender: 'm', colors: [C.mint, C.sky, C.lavender, C.rose, C.emerald], draw: flowery },
  { name: 'Бандана с лапками', gender: 'f', colors: [C.rose, C.mint, C.sky, C.mustard, C.red], draw: bandana },
  // 09–12 ★15
  { name: 'Кружевной ошейник', gender: 'm', draw: lacy, colors: [
    as(C.black, { accent: '#e8434f', accentInk: '#5e0f18' }), as(C.rose, { accent: '#fff', accentDark: '#e6d8de', accentInk: '#8a2546' }),
    as(C.lavender, { accentDark: '#e79bbd' }), as(C.navy, { accent: '#fff', accentDark: '#d9dcec', accentInk: '#141a3e' }),
    as(C.sky, { accent: '#fff', accentDark: '#d3e6f3', accentInk: '#1f4d73' })] },
  { name: 'Ошейник с шипами', gender: 'm', draw: spiky, colors: [
    as(C.black, { accent: '#ff8fb1', accentInk: '#8a2546' }), as(C.rose, { accent: '#ffd25e', accentInk: '#8f5a12' }),
    as(C.mint, { accent: '#ff8fb1', accentInk: '#8a2546' }), as(C.lavender, { accent: '#7cc4f2', accentInk: '#1f4d73' }),
    as(C.navy, { accent: '#ffc537', accentInk: '#7a4512' })] },
  { name: 'Плетёный ошейник', gender: 'm', colors: [C.mint, C.sky, C.coral, C.lavender, C.mustard], draw: braided },
  { name: 'Матросский воротник', gender: 'm', draw: sailor, colors: [
    as(C.navy, { accent: '#e8434f', accentInk: '#5e0f18' }), as(C.sky, { accent: '#e8434f', accentInk: '#5e0f18' }),
    as(C.red, { accent: '#41539a', accentInk: '#141a3e' }), as(C.white, { stripe: '#41539a', accent: '#41539a', accentInk: '#141a3e' }),
    as(C.mint, { accent: '#ffd25e', accentInk: '#8f5a12' })] },
  // 13–16 ★29
  { name: 'Бархатный ошейник', gender: 'm', colors: [WINE, C.navy, C.emerald, C.black, C.lavender], draw: velvet },
  { name: 'Атласный бант', gender: 'm', colors: [C.rose, C.sky, C.red, C.lavender, C.mint], draw: satin },
  { name: 'Меховой воротник', gender: 'm', draw: furry, colors: [
    as(C.white, { ink: '#a99e95' }), as(C.rose, { ink: '#c0577c', accent: '#fff', accentInk: '#c0577c' }),
    as(C.lavender, { ink: '#7f63b8', accent: '#fff', accentInk: '#7f63b8' }), as(C.sky, { ink: '#3f86ba', accent: '#fff', accentInk: '#3f86ba' }),
    as(C.chocolate, { ink: '#3f281a', accent: '#ffcf8a', accentInk: '#7a4a1a' })] },
  { name: 'Светоотражающий ошейник', gender: 'm', colors: [NEON.lime, NEON.orange, C.rose, C.sky, C.black], draw: reflective },
  // 17–20 ★59
  { name: 'Жемчужный ошейник', gender: 'm', draw: pearly, colors: [
    as(C.rose, { accent: '#ff5f8f' }), as(C.navy, { accent: '#7cc4f2' }), as(C.black, { accent: '#e8434f' }),
    as(C.lavender, { pearl: '#ffdcec', pearlInk: '#c58aa6', accent: '#b07ae8' }), as(C.emerald, { pearl: '#fff0c2', pearlInk: '#c9a95a', accent: '#2fb36c' })] },
  { name: 'Ошейник с кристаллами', gender: 'm', colors: [C.lavender, C.sky, C.rose, C.black, C.mint], draw: crystal },
  { name: 'Звёздный ошейник', gender: 'm', colors: [C.navy, C.lavender, C.black, C.sky, C.rose], draw: starry },
  { name: 'Ошейник с медальоном', gender: 'm', draw: locket, colors: [
    as(C.red, { accent: '#ffffff', accentInk: '#6b6058' }), as(C.navy, { accent: '#7cc4f2', accentInk: '#1f4d73' }),
    as(C.emerald, { accent: '#e8304a', accentInk: '#4f0613' }), as(C.rose, { accent: '#a35be0', accentInk: '#33114f' }),
    as(C.black, { accent: '#1fbf73', accentInk: '#063b22' })] },
  // 21–24 ★99
  { name: 'Золотой ошейник', gender: 'm', draw: golden, colors: withGems([
    ['ruby', 'с рубинами'], ['emerald', 'с изумрудами'], ['sapphire', 'с сапфирами'], ['amethyst', 'с аметистами'], ['diamond', 'с бриллиантами']]) },
  { name: 'Драгоценный ошейник', gender: 'm', draw: precious, colors: [
    gemAdj('ruby', 'рубиновый', 'рубиновая', 'рубиновое', 'рубиновые'), gemAdj('emerald', 'изумрудный', 'изумрудная', 'изумрудное', 'изумрудные'),
    gemAdj('sapphire', 'сапфировый', 'сапфировая', 'сапфировое', 'сапфировые'), gemAdj('amethyst', 'аметистовый', 'аметистовая', 'аметистовое', 'аметистовые'),
    gemAdj('topaz', 'топазовый', 'топазовая', 'топазовое', 'топазовые')] },
  { name: 'Королевский ошейник', gender: 'm', colors: [WINE, C.navy, C.emerald, C.lavender, C.black], draw: royal },
  { name: 'Крылатый ошейник', gender: 'm', colors: [
    gemAdj('rose', 'розовый', 'розовая', 'розовое', 'розовые'), gemAdj('aqua', 'небесный', 'небесная', 'небесное', 'небесные'),
    gemAdj('amethyst', 'лиловый', 'лиловая', 'лиловое', 'лиловые'), gemAdj('mint', 'мятный', 'мятная', 'мятное', 'мятные'),
    gemAdj('ruby', 'алый', 'алая', 'алое', 'алые')], draw: winged },
];
