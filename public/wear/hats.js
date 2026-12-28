// Головные уборы (section `hats`, slot head). 24 models: 01–04 for coins (30/60/100/180 🪙),
// 05–08 ★5, 09–12 ★15, 13–16 ★29, 17–20 ★59, 21–24 ★99 (prices: PRICES in public/wardrobe.js).
//
// MODELS[i] = { name, gender: 'm'|'f'|'n'|'pl', colors: [5 palettes], draw: (c, uid) => svg, draft? }
//   name     «Берет»; the shop shows `${name} · ${c.name[gender]}` («Берет · мятный»)
//   colors   exactly 5 palettes (see kit.js); their order is part of the item id, never reorder
//   draw     pure: returns an SVG fragment string, no DOM, no randomness, no '@'.
//            Every id you create must start with uid (`${uid}b`), so 2 cats on a page do not clash;
//            refer to your own ids only (url(#${uid}b)), never to the cat's gradients.
//   draft    true while the model is a placeholder: hidden from the shop and not for sale outside DEV
// Never remove or reorder models: the place in the list is the item id (w_hats_01_1 … w_hats_24_5).
//
// COORDINATES: the cat's head. Face centre 0,0; eyes at (±46, 5), iris radius ≈ 30; nose ≈ (0, 30);
// chin y ≈ 82; cheeks x ≈ ±110; crown y ≈ -86. Ears grow out of the crown at x ≈ ±40…±105 and reach
// y ≈ -125 (big ears ≈ -150); they twitch and fold, so keep a hat's base within x ≈ -60…60 at
// y ≈ -95…-60 and let the ears show beside it. Taller hats may rise to y ≈ -200.
// Drawn on top of everything on the head; turns, tilts and scales with the head for every stage.
// Look at it: `node scripts/wardrobe-preview.mjs hats` → shots/wardrobe-hats.png
import { PALETTES as C, grad, rgrad } from './kit.js';

// ---------- small helpers ----------
const ink = (p, w = 3.4) => `stroke="${p.ink}" stroke-width="${w}"`;
const hi = (d, w = 4, o = 0.5) => `<path d="${d}" fill="none" stroke="#fff" stroke-width="${w}" opacity="${o}"/>`;
const shadow = (cy, rx, ry = 10) => `<ellipse cy="${cy}" rx="${rx}" ry="${ry}" fill="#160d27" opacity=".2"/>`;
/** Four-point sparkle centred at x,y. */
const spark = (x, y, s = 1, f = '#fff7b8') =>
  `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -10Q1.6 -1.6 10 0Q1.6 1.6 0 10Q-1.6 1.6 -10 0Q-1.6 -1.6 0 -10Z" fill="${f}" stroke="#c48a1c" stroke-width="1.2"/>`;
/** Five-point star path of outer radius r around 0,0. */
const star = (r, k = 0.45) => 'M' + Array.from({ length: 10 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5;
  const q = i % 2 ? r * k : r;
  return `${(Math.cos(a) * q).toFixed(1)} ${(Math.sin(a) * q).toFixed(1)}`;
}).join('L') + 'Z';
/** A round cabochon gem with a glint. */
const gem = (x, y, r, fill, line) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${line}" stroke-width="2.4"/>
  <circle cx="${x - r * 0.35}" cy="${y - r * 0.35}" r="${(r * 0.32).toFixed(1)}" fill="#fff" opacity=".85"/>`;
/** A faceted diamond-shaped gem. */
const facet = (x, y, w, h, fill, line) => `<path d="M${x} ${y - h}L${x + w} ${y}L${x} ${y + h}L${x - w} ${y}Z" fill="${fill}" stroke="${line}" stroke-width="2.4"/>
  <path d="M${x - w * 0.45} ${y - h * 0.1}L${x} ${y - h * 0.6}" stroke="#fff" stroke-width="2.4" opacity=".8"/>`;
/** A flower of round petals (stroke-dash trick: cheap and round). */
const bloom = (x, y, r, petal, line, mid, midLine, n = 7) => {
  const dash = `stroke-dasharray=".01 ${(2 * Math.PI * r / n).toFixed(2)}"`;
  return `<g transform="translate(${x} ${y})">
  <circle r="${r}" fill="none" stroke="${line}" stroke-width="${(r * 0.95 + 3.6).toFixed(1)}" ${dash}/>
  <circle r="${r}" fill="none" stroke="${petal}" stroke-width="${(r * 0.95).toFixed(1)}" ${dash}/>
  <circle r="${(r * 0.62).toFixed(1)}" fill="${mid}" stroke="${midLine}" stroke-width="2"/></g>`;
};
/** Soft glow behind legendary things. */
const glowDef = (id, c) => `<radialGradient id="${id}"><stop offset=".25" stop-color="${c}" stop-opacity=".7"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>`;
/** Horizontal sheen (satin, metal). */
const sheen = (id, a, b, c) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="${c}"/><stop offset=".3" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;

const GOLD = { base: '#ffc537', light: '#fff196', dark: '#d8931e', ink: '#7a4512' };
const STRAW = { base: '#f1cf78', light: '#fff0b8', dark: '#c99a3e', ink: '#6a4a17' };
// Jewellery colourways: metal + gem, one phrase for every gender («Тиара · золото и рубины»).
const METAL = {
  gold: ['#ffc537', '#fff196', '#d8931e', '#7a4512'],
  silver: ['#c9ced8', '#f8f9fc', '#9aa1ae', '#4b5160'],
  rose: ['#f4ad93', '#ffe3d6', '#cf7a60', '#6e3324'],
};
const GEM = {
  ruby: ['#e8434f', '#5e0f18'], sapphire: ['#3f7fe0', '#14306e'], emerald: ['#2fc477', '#0c4128'],
  amethyst: ['#a874e6', '#43306f'], aqua: ['#4fd0e0', '#155e6b'], pink: ['#ff8fb1', '#8a2546'],
};
const J = (label, metal, g) => {
  const [base, light, dark, line] = METAL[metal];
  return { name: { m: label, f: label, n: label, pl: label }, base, light, dark, ink: line, accent: GEM[g][0], accentInk: GEM[g][1] };
};

// ---------- 01–04: everyday ----------

// Knitted beanie with a pompom, sits between the ears.
function beanie(p, u) {
  const ribs = Array.from({ length: 9 }, (_, i) => {
    const x = -40 + i * 10;
    return `<path d="M${x} -16Q${x * 0.7} -40 ${x * 0.35} -56"/>`;
  }).join('');
  const cuff = Array.from({ length: 11 }, (_, i) => `<path d="M${-45 + i * 9} -12V3"/>`).join('');
  return `<defs>${grad(u + 'b', p.light, p.base, p.dark)}${rgrad(u + 'p', '#fff', p.accent, p.accentInk)}</defs>
  <g transform="translate(0 -67) rotate(-6)">
    <ellipse cy="6" rx="58" ry="12" fill="#160d27" opacity=".22"/>
    <path d="M-50 -6Q-56 -64 0 -66Q56 -64 50 -6Z" fill="url(#${u}b)" stroke="${p.ink}" stroke-width="3.4"/>
    <g fill="none" stroke="${p.dark}" stroke-width="3" opacity=".55">${ribs}</g>
    <path d="M-34 -40Q-26 -58 -6 -60" fill="none" stroke="#fff" stroke-width="4" opacity=".45"/>
    <rect x="-56" y="-16" width="112" height="22" rx="10" fill="${p.base}" stroke="${p.ink}" stroke-width="3.4"/>
    <g stroke="${p.dark}" stroke-width="3.2" opacity=".6">${cuff}</g>
    <path d="M-48 -11H40" stroke="#fff" stroke-width="2.6" opacity=".4"/>
    <g transform="translate(0 -70)">
      <circle r="16" fill="url(#${u}p)" stroke="${p.accentInk}" stroke-width="3" stroke-dasharray="4 2.2"/>
      <path d="M-8 -6Q-4 -10 2 -10" stroke="#fff" stroke-width="3" fill="none" opacity=".8"/>
    </g>
  </g>`;
}

// Beret, tilted to one side, with a little stalk.
function beret(p, u) {
  return `<defs>${rgrad(u + 'b', p.light, p.base, p.dark)}</defs>
  <g transform="translate(-6 -80) rotate(-11)">
    <ellipse cy="10" rx="62" ry="12" fill="#160d27" opacity=".22"/>
    <path d="M-62 2C-74 -24 -32 -40 8 -38C52 -36 80 -20 66 2Q0 16 -62 2Z" fill="url(#${u}b)" stroke="${p.ink}" stroke-width="3.4"/>
    <path d="M-48 -14Q-30 -30 0 -31" fill="none" stroke="#fff" stroke-width="4" opacity=".45"/>
    <path d="M-50 3Q0 15 52 3L50 12Q0 24 -48 12Z" fill="${p.dark}" stroke="${p.ink}" stroke-width="3"/>
    <path d="M6 -37Q4 -48 12 -50Q15 -44 12 -37" fill="${p.dark}" stroke="${p.ink}" stroke-width="2.8"/>
    <circle cx="40" cy="-8" r="7" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.4"/>
    <circle cx="38" cy="-10" r="2.2" fill="#fff" opacity=".8"/>
  </g>`;
}

// Baseball cap seen from the front: six-panel dome, a button on top, the visor over the brow.
function cap(p, u) {
  return `<defs>${grad(u + 'b', p.light, p.base, p.dark)}</defs>
  <g transform="translate(2 -70) rotate(-5)">
    ${shadow(10, 58, 11)}
    <path d="M-50 2Q-54 -56 0 -58Q54 -56 50 2Z" fill="url(#${u}b)" ${ink(p)}/>
    <path d="M0 -57V0M-25 -52Q-32 -28 -29 1M25 -52Q32 -28 29 1" fill="none" stroke="${p.dark}" stroke-width="2.6" opacity=".55"/>
    ${hi('M-40 -26Q-36 -46 -16 -52')}
    <circle cy="-57" r="6" fill="${p.base}" ${ink(p, 3)}/>
    <circle cx="0" cy="-28" r="10" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.6"/>
    <circle cx="-3" cy="-31" r="3" fill="#fff" opacity=".75"/>
    <path d="M-60 0Q0 -14 60 0Q64 14 44 18Q0 8 -44 18Q-64 14 -60 0Z" fill="${p.dark}" ${ink(p)}/>
    <path d="M-50 7Q0 -4 50 7" fill="none" stroke="${p.light}" stroke-width="2.2" stroke-dasharray="5 4" opacity=".8"/>
  </g>`;
}

// Bucket hat with a soft sloping brim and a ribbon band.
function panama(p, u) {
  return `<defs>${grad(u + 'b', p.light, p.base, p.dark)}</defs>
  <g transform="translate(0 -72) rotate(4)">
    ${shadow(18, 62, 10)}
    <path d="M-42 -8Q0 0 42 -8L64 10Q68 22 48 22Q0 30 -48 22Q-68 22 -64 10Z" fill="${p.base}" ${ink(p)}/>
    <path d="M-56 14Q0 26 56 14" fill="none" stroke="${p.dark}" stroke-width="2.4" stroke-dasharray="5 4" opacity=".7"/>
    <path d="M-40 -6Q-46 -50 0 -52Q46 -50 40 -6Q0 2 -40 -6Z" fill="url(#${u}b)" ${ink(p)}/>
    <path d="M-30 -40Q0 -50 30 -40" fill="none" stroke="${p.dark}" stroke-width="2.4" stroke-dasharray="5 4" opacity=".5"/>
    <path d="M-41 -18Q0 -9 41 -18L41 -7Q0 2 -41 -7Z" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.6"/>
    ${hi('M-30 -26Q-30 -40 -12 -46')}
  </g>`;
}

// ---------- 05–08: a pattern or a cute detail ----------

// Headband with a polka-dot bow.
function bowband(p, u) {
  const dots = [[-22, -6], [-14, 4], [-26, 6], [14, -6], [22, 4], [26, -4]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.8"/>`).join('');
  return `<defs>${rgrad(u + 'b', p.light, p.base, p.dark)}</defs>
  <path d="M-66 -58Q-44 -98 0 -99Q44 -98 66 -58" fill="none" stroke="${p.ink}" stroke-width="12"/>
  <path d="M-66 -58Q-44 -98 0 -99Q44 -98 66 -58" fill="none" stroke="${p.base}" stroke-width="6.5"/>
  <path d="M-50 -82Q-30 -96 -4 -97" fill="none" stroke="#fff" stroke-width="2.4" opacity=".6"/>
  <g transform="translate(-20 -100) rotate(-12)">
    <path d="M-8 0Q-14 12 -24 22L-14 22L-10 30Q-2 16 0 4Z" fill="${p.dark}" ${ink(p, 2.8)}/>
    <path d="M8 0Q14 12 22 22L12 23L10 30Q2 16 0 4Z" fill="${p.dark}" ${ink(p, 2.8)}/>
    <path d="M0 0C-10 -20 -36 -24 -36 -2C-36 18 -12 14 0 0Z" fill="url(#${u}b)" ${ink(p, 3)}/>
    <path d="M0 0C10 -20 36 -24 36 -2C36 18 12 14 0 0Z" fill="url(#${u}b)" ${ink(p, 3)}/>
    <g fill="#fff" opacity=".9">${dots}</g>
    <circle r="8" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.6"/>
    <circle cx="-2.5" cy="-2.5" r="2.4" fill="#fff" opacity=".8"/>
  </g>`;
}

// Striped party cone with a pompom and a frilly trim.
function party(p, u) {
  const cone = 'M-32 0L0 -66L32 0Q0 9 -32 0Z';
  return `<defs>${grad(u + 'b', p.light, p.base, p.dark)}<clipPath id="${u}k"><path d="${cone}"/></clipPath>${rgrad(u + 'p', '#fff', p.accent, p.accentInk)}</defs>
  <g transform="translate(6 -80) rotate(9)">
    ${shadow(6, 40, 8)}
    <path d="${cone}" fill="url(#${u}b)"/>
    <g clip-path="url(#${u}k)" stroke="${p.accent}" stroke-width="7" opacity=".95">
      <path d="M-40 -6L40 -26M-40 -28L40 -48M-40 -50L40 -70"/></g>
    <g clip-path="url(#${u}k)" fill="#fff" opacity=".8"><circle cx="-8" cy="-12" r="2.4"/><circle cx="12" cy="-34" r="2.4"/><circle cx="-4" cy="-44" r="2"/></g>
    <path d="${cone}" fill="none" ${ink(p)}/>
    ${hi('M-14 -20L-4 -44', 3.4)}
    <path d="M-36 2Q-30 -6 -24 3Q-18 -5 -12 5Q-6 -3 0 6Q6 -3 12 5Q18 -5 24 3Q30 -6 36 2Q38 10 30 10Q0 16 -30 10Q-38 10 -36 2Z" fill="#fff" ${ink(p, 3)}/>
    <g transform="translate(0 -68)"><circle r="11" fill="url(#${u}p)" stroke="${p.accentInk}" stroke-width="2.6" stroke-dasharray="3.5 2"/></g>
  </g>`;
}

// Bandana tied on the head, polka dots, a knot with two tails on the side.
function bandana(p, u) {
  const wrap = 'M-56 2Q-60 -50 0 -56Q60 -50 56 2Q0 -10 -56 2Z';
  const dots = [[-36, -14], [-14, -22], [10, -20], [34, -14], [-26, -36], [0, -42], [24, -36], [-8, -6], [20, -2]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6"/>`).join('');
  return `<defs>${grad(u + 'b', p.light, p.base, p.dark)}<clipPath id="${u}k"><path d="${wrap}"/></clipPath></defs>
  <g transform="translate(0 -66) rotate(-4)">
    ${shadow(6, 58, 9)}
    <path d="M50 -10Q74 -26 86 -12Q78 -4 58 -2Z" fill="${p.dark}" ${ink(p, 3)}/>
    <path d="M52 -4Q76 2 80 22Q64 20 52 4Z" fill="${p.dark}" ${ink(p, 3)}/>
    <path d="${wrap}" fill="url(#${u}b)" ${ink(p)}/>
    <g clip-path="url(#${u}k)" fill="${p.light}" opacity=".95">${dots}</g>
    <path d="M-50 -4Q0 -15 50 -4" fill="none" stroke="${p.dark}" stroke-width="2.2" stroke-dasharray="4 3.5" opacity=".7"/>
    ${hi('M-38 -30Q-30 -46 -10 -50')}
    <circle cx="52" cy="-4" r="9" fill="${p.base}" ${ink(p, 3)}/>
    <circle cx="74" cy="-14" r="2.6" fill="${p.light}"/><circle cx="70" cy="10" r="2.6" fill="${p.light}"/>
  </g>`;
}

// Wreath of daisies with coloured flowers in between.
function daisies(p, u) {
  const at = [[-64, -58, 10], [-46, -80, 11], [-22, -94, 11], [2, -98, 12], [26, -94, 11], [48, -80, 11], [65, -58, 10]];
  const flowers = at.map(([x, y, r], i) => i % 2
    ? bloom(x, y, r * 0.95, p.base, p.ink, p.light, p.dark)
    : bloom(x, y, r, '#fffdf5', '#8e7f8a', '#ffc94a', '#b07514')).join('');
  return `<path d="M-68 -54Q-46 -98 0 -100Q46 -98 68 -54" fill="none" stroke="#2f6b33" stroke-width="9"/>
  <path d="M-68 -54Q-46 -98 0 -100Q46 -98 68 -54" fill="none" stroke="#6cc25a" stroke-width="5"/>
  <g fill="#7fd06a" stroke="#2f6b33" stroke-width="2.2">
    <path d="M-56 -70q-14 -6 -18 6q12 4 18 -6Z"/><path d="M-34 -88q-8 -12 -18 -6q8 10 18 6Z"/>
    <path d="M14 -98q6 -14 18 -10q-6 12 -18 10Z"/><path d="M37 -88q14 -4 18 8q-12 2 -18 -8Z"/><path d="M58 -68q14 -2 16 10q-12 2 -16 -10Z"/></g>
  ${flowers}`;
}

// ---------- 09–12: two-tone, richer shapes ----------

// Straw hat with a ribbon band and a flower.
function straw(p, u) {
  const s = STRAW;
  return `<defs>${grad(u + 's', s.light, s.base, s.dark)}</defs>
  <g transform="translate(0 -70) rotate(-6)">
    ${shadow(10, 74, 10)}
    <ellipse rx="74" ry="16" fill="url(#${u}s)" stroke="${s.ink}" stroke-width="3.4"/>
    <ellipse rx="64" ry="12" fill="none" stroke="${s.dark}" stroke-width="2" stroke-dasharray="4 3" opacity=".8"/>
    <path d="M-40 -2Q-44 -46 0 -48Q44 -46 40 -2Q0 8 -40 -2Z" fill="url(#${u}s)" stroke="${s.ink}" stroke-width="3.4"/>
    <path d="M-36 -26Q0 -18 36 -26M-30 -38Q0 -32 30 -38" fill="none" stroke="${s.dark}" stroke-width="2" stroke-dasharray="4 3" opacity=".8"/>
    <path d="M-41 -15Q0 -5 41 -15L40 -2Q0 8 -40 -2Z" fill="${p.base}" ${ink(p, 3)}/>
    <path d="M-38 -10Q0 -1 38 -10" fill="none" stroke="${p.light}" stroke-width="2" opacity=".8"/>
    <path d="M-24 -6Q-36 8 -40 18L-32 16L-30 24Q-22 10 -20 -4Z" fill="${p.dark}" ${ink(p, 2.6)}/>
    ${bloom(-26, -10, 9, p.accent, p.accentInk, '#fff6c8', p.accentInk)}
    <path d="M-12 -10q8 -10 16 -6q-6 8 -16 6Z" fill="#7fd06a" stroke="#2f6b33" stroke-width="2"/>
    ${hi('M-30 -30Q-26 -42 -10 -44', 3.6)}
  </g>`;
}

// Cowboy hat: pinched crown, curled brim, a band with a star stud.
function cowboy(p, u) {
  return `<defs>${grad(u + 'b', p.light, p.base, p.dark)}</defs>
  <g transform="translate(0 -74) rotate(5)">
    ${shadow(14, 64, 10)}
    <path d="M-38 4L-44 -40Q-42 -54 -24 -52Q-10 -42 0 -50Q10 -42 24 -52Q42 -54 44 -40L38 4Z" fill="url(#${u}b)" ${ink(p)}/>
    <path d="M-14 -44Q0 -36 14 -44" fill="none" stroke="${p.dark}" stroke-width="2.6" opacity=".6"/>
    ${hi('M-32 -14Q-36 -34 -30 -44', 3.6)}
    <path d="M-41 -10Q0 -2 41 -10L40 2Q0 10 -40 2Z" fill="${p.dark}" ${ink(p, 3)}/>
    <path d="M-36 -5Q0 3 36 -5" fill="none" stroke="${p.light}" stroke-width="1.8" stroke-dasharray="3 3"/>
    <path transform="translate(0 -3)" d="${star(8)}" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2"/>
    <path d="M-72 -18Q-64 8 0 8Q64 8 72 -18Q74 10 48 18Q0 28 -48 18Q-74 10 -72 -18Z" fill="${p.base}" ${ink(p)}/>
    <path d="M-62 4Q-40 18 0 18Q40 18 62 4" fill="none" stroke="${p.light}" stroke-width="2" stroke-dasharray="4 3.5" opacity=".9"/>
  </g>`;
}

// Bowler with a contrast band and a little bow.
function bowler(p, u) {
  return `<defs>${rgrad(u + 'b', p.light, p.base, p.dark)}</defs>
  <g transform="translate(0 -72) rotate(-6)">
    ${shadow(10, 60, 10)}
    <path d="M-42 -6Q-46 -60 0 -62Q46 -60 42 -6Q0 2 -42 -6Z" fill="url(#${u}b)" ${ink(p)}/>
    ${hi('M-28 -36Q-22 -52 -2 -55')}
    <path d="M-43 -18Q0 -10 43 -18L42 -6Q0 2 -42 -6Z" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.6"/>
    <g transform="translate(28 -10)" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.2">
      <path d="M0 0L-10 -7V7ZM0 0L10 -7V7Z"/><circle r="3.4"/></g>
    <path d="M-62 2Q-60 -10 -42 -8Q0 -1 42 -8Q60 -10 62 2Q58 12 40 10Q0 16 -40 10Q-58 12 -62 2Z" fill="${p.dark}" ${ink(p)}/>
    <path d="M-52 2Q0 10 52 2" fill="none" stroke="${p.light}" stroke-width="2" opacity=".6"/>
  </g>`;
}

// Mushroom cap with white spots, a leaf and a tiny ladybird on top.
function mushroom(p, u) {
  const spots = [[-40, -22, 7], [-18, -40, 8], [10, -48, 6], [34, -30, 8], [8, -20, 6], [-48, -6, 4], [52, -10, 5]]
    .map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.8}"/>`).join('');
  return `<defs>${rgrad(u + 'b', p.light, p.base, p.dark)}</defs>
  <g transform="translate(0 -70) rotate(-4)">
    ${shadow(12, 64, 9)}
    <path d="M-62 2Q0 18 62 2Q56 14 0 16Q-56 14 -62 2Z" fill="#fff3dc" stroke="#8b6a4e" stroke-width="3"/>
    <path d="M-40 8L-38 12M-20 11L-19 15M0 12V16M20 11L19 15M40 8L38 12" stroke="#c9a782" stroke-width="2"/>
    <path d="M-66 2Q-70 -64 0 -66Q70 -64 66 2Q0 14 -66 2Z" fill="url(#${u}b)" ${ink(p)}/>
    <g fill="#fffaf0" stroke="${p.dark}" stroke-width="1.6">${spots}</g>
    ${hi('M-50 -30Q-40 -54 -16 -60', 4, 0.55)}
    <path d="M2 -66Q-2 -78 6 -86M6 -86Q22 -92 26 -78Q14 -72 6 -86Z" fill="#7fd06a" stroke="#2f6b33" stroke-width="2.4"/>
    <g transform="translate(-24 -60) rotate(-14)">
      <ellipse rx="8" ry="6.5" fill="#e8434f" stroke="#3a1414" stroke-width="2"/>
      <path d="M0 -6V6" stroke="#3a1414" stroke-width="1.6"/><circle cx="-8" r="3.6" fill="#3a1414"/>
      <circle cx="3.5" cy="-2" r="1.5" fill="#3a1414"/><circle cx="-3" cy="2.5" r="1.5" fill="#3a1414"/></g>
  </g>`;
}

// ---------- 13–16: special materials ----------

// Satin top hat with a shiny ribbon and a buckle.
function tophat(p, u) {
  return `<defs>${sheen(u + 's', p.light, p.base, p.dark)}${sheen(u + 'r', '#fff', p.accent, p.accentInk)}</defs>
  <g transform="translate(0 -76) rotate(-7) scale(.92)">
    ${shadow(10, 60, 10)}
    <path d="M-36 0L-41 -70Q0 -78 41 -70L36 0Z" fill="url(#${u}s)" ${ink(p, 3.6)}/>
    <ellipse cy="-70" rx="41" ry="8" fill="${p.dark}" ${ink(p, 3.2)}/>
    <path d="M-30 -71Q0 -76 30 -71" fill="none" stroke="${p.light}" stroke-width="2.4" opacity=".7"/>
    <path d="M-24 -64L-22 -32" stroke="#fff" stroke-width="7" opacity=".35"/>
    <path d="M-12 -64L-11 -34" stroke="#fff" stroke-width="2.5" opacity=".5"/>
    <path d="M-37.5 -24Q0 -16 37.5 -24L36.5 -6Q0 2 -36.5 -6Z" fill="url(#${u}r)" stroke="${p.accentInk}" stroke-width="2.8"/>
    <rect x="12" y="-24" width="14" height="18" rx="3" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.4"/>
    <rect x="16.5" y="-19" width="5" height="8" rx="1.5" fill="url(#${u}r)"/>
    <path d="M-60 0Q-58 -12 -36 -8Q0 -2 36 -8Q58 -12 60 0Q58 12 30 12Q0 16 -30 12Q-58 12 -60 0Z" fill="${p.dark}" ${ink(p, 3.6)}/>
    <path d="M-48 -2Q0 8 48 -2" fill="none" stroke="${p.light}" stroke-width="2.4" opacity=".6"/>
    ${spark(-44, -54, 0.7, '#fff')}
  </g>`;
}

// Velvet winter cap with a fluffy fur trim and a fur pompom.
function wintercap(p, u) {
  const trim = 'M-56 -6Q-58 -18 -44 -16Q-36 -24 -24 -18Q-14 -26 -2 -19Q10 -26 22 -18Q34 -24 44 -16Q58 -18 56 -6Q60 6 46 6Q36 13 24 7Q12 14 0 8Q-12 14 -24 7Q-36 13 -46 6Q-60 6 -56 -6Z';
  return `<defs>${grad(u + 'b', p.light, p.base, p.dark)}${rgrad(u + 'f', '#ffffff', '#f4f1f8', '#cfc8dc')}</defs>
  <g transform="translate(0 -70) rotate(-4)">
    ${shadow(10, 58, 10)}
    <path d="M-46 -10Q-44 -50 -12 -66Q12 -78 34 -70Q20 -64 16 -54Q28 -34 46 -10Z" fill="url(#${u}b)" ${ink(p)}/>
    <path d="M-30 -26Q-24 -48 -6 -60" fill="none" stroke="#fff" stroke-width="5" opacity=".4"/>
    <path d="M6 -26Q4 -42 12 -54" fill="none" stroke="${p.dark}" stroke-width="2.6" opacity=".5"/>
    <path d="${trim}" fill="url(#${u}f)" stroke="#8e86a3" stroke-width="3"/>
    <path d="M-40 -6q4 -4 8 0M-14 -10q4 -4 8 0M12 -6q4 -4 8 0M34 -10q4 -4 8 0M-26 2q4 -4 8 0M24 2q4 -4 8 0" fill="none" stroke="#bdb5cf" stroke-width="2"/>
    <g transform="translate(36 -70)"><circle r="13" fill="url(#${u}f)" stroke="#8e86a3" stroke-width="3" stroke-dasharray="3.5 2"/>
      <path d="M-6 -4q3 -4 7 -3" fill="none" stroke="#bdb5cf" stroke-width="2"/></g>
  </g>`;
}

// Captain's cap: white top, coloured band, glossy visor, gold braid, buttons and an anchor badge.
function captain(p, u) {
  return `<defs>${grad(u + 't', '#ffffff', '#f6f3ee', '#d6cfc6')}${grad(u + 'b', p.light, p.base, p.dark)}${sheen(u + 'v', '#6d6380', '#2c2536', '#141019')}</defs>
  <g transform="translate(0 -72) rotate(-4)">
    ${shadow(14, 58, 10)}
    <path d="M-44 -30Q0 -22 44 -30L42 -4Q0 4 -42 -4Z" fill="url(#${u}b)" ${ink(p)}/>
    <path d="M-62 -34Q-66 -58 0 -60Q66 -58 62 -34Q40 -24 0 -24Q-40 -24 -62 -34Z" fill="url(#${u}t)" stroke="#5b524d" stroke-width="3.4"/>
    ${hi('M-46 -44Q-30 -54 -4 -55', 3.6, 0.8)}
    <path d="M-42 -9Q0 -1 42 -9" fill="none" stroke="${GOLD.ink}" stroke-width="6"/>
    <path d="M-42 -9Q0 -1 42 -9" fill="none" stroke="${GOLD.base}" stroke-width="3.4" stroke-dasharray="5 2"/>
    <g fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2"><circle cx="-38" cy="-10" r="4.6"/><circle cx="38" cy="-10" r="4.6"/></g>
    <g transform="translate(0 -18)">
      <path d="M-14 4Q-18 -8 -10 -14M14 4Q18 -8 10 -14" fill="none" stroke="${GOLD.dark}" stroke-width="3.4"/>
      <g fill="none" stroke-width="5.4" stroke="${GOLD.ink}"><circle cy="-8" r="3"/><path d="M0 -5V8M-5 -1H5M-8 2Q-7 9 0 9Q7 9 8 2"/></g>
      <g fill="none" stroke-width="2.6" stroke="${GOLD.base}"><circle cy="-8" r="3"/><path d="M0 -5V8M-5 -1H5M-8 2Q-7 9 0 9Q7 9 8 2"/></g></g>
    <path d="M-46 -4Q0 6 46 -4Q44 12 0 17Q-44 12 -46 -4Z" fill="url(#${u}v)" stroke="#141019" stroke-width="3.2"/>
    <path d="M-30 4Q0 10 26 5" fill="none" stroke="#fff" stroke-width="2.6" opacity=".55"/>
  </g>`;
}

// Pirate tricorn with gold braid, a satin cockade and a plume.
function tricorn(p, u) {
  return `<defs>${grad(u + 'b', p.light, p.base, p.dark)}${rgrad(u + 'c', '#fff', p.accent, p.accentInk)}</defs>
  <g transform="translate(0 -76) rotate(-3)">
    ${shadow(14, 60, 10)}
    <path d="M-34 -6Q-38 -46 0 -48Q38 -46 34 -6Z" fill="${p.dark}" ${ink(p)}/>
    <path d="M16 -34Q30 -62 54 -66Q46 -50 28 -32Z" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.4"/>
    <path d="M20 -34Q34 -54 50 -62" fill="none" stroke="${p.accentInk}" stroke-width="1.6"/>
    <path d="M-68 -34Q-40 -18 0 -8Q40 -18 68 -34Q62 4 0 16Q-62 4 -68 -34Z" fill="url(#${u}b)" ${ink(p, 3.6)}/>
    <path d="M-66 -30Q-40 -14 0 -4Q40 -14 66 -30" fill="none" stroke="${GOLD.ink}" stroke-width="7"/>
    <path d="M-66 -30Q-40 -14 0 -4Q40 -14 66 -30" fill="none" stroke="${GOLD.base}" stroke-width="4"/>
    ${hi('M-50 -10Q-30 2 -10 6', 3, 0.35)}
    <circle cx="0" cy="0" r="11" fill="url(#${u}c)" stroke="${p.accentInk}" stroke-width="2.6" stroke-dasharray="3 1.6"/>
    <circle cx="0" cy="0" r="4.5" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2"/>
  </g>`;
}

// ---------- 17–20: festive and fantasy ----------

// Tiara: filigree arch, a teardrop centre stone, side stones and pearls.
function tiara(p, u) {
  return `<defs>${grad(u + 'm', p.light, p.base, p.dark)}</defs>
  <g transform="translate(0 -84) scale(1.22)">
    <path d="M-54 6Q-44 -14 -28 -8Q-18 -28 0 -42Q18 -28 28 -8Q44 -14 54 6Q0 -6 -54 6Z" fill="url(#${u}m)" ${ink(p, 3)}/>
    <path d="M-40 -2Q-34 -8 -26 -2M26 -2Q34 -8 40 -2M-16 -12Q-8 -26 0 -30Q8 -26 16 -12" fill="none" stroke="${p.dark}" stroke-width="2.2"/>
    <path d="M-56 8Q0 -6 56 8" fill="none" stroke="${p.ink}" stroke-width="8"/>
    <path d="M-56 8Q0 -6 56 8" fill="none" stroke="${p.light}" stroke-width="4"/>
    <path d="M0 -36Q9 -22 0 -12Q-9 -22 0 -36Z" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.4"/>
    <path d="M-2.5 -28Q-4 -22 -2 -18" stroke="#fff" stroke-width="2.2" fill="none" opacity=".85"/>
    ${gem(-28, -4, 4.6, p.accent, p.accentInk)}${gem(28, -4, 4.6, p.accent, p.accentInk)}
    <g fill="#fffdf6" stroke="#9a8f9a" stroke-width="1.4"><circle cy="-45" r="3.6"/><circle cx="-28" cy="-12" r="2.8"/><circle cx="28" cy="-12" r="2.8"/><circle cx="-46" cy="-8" r="2.6"/><circle cx="46" cy="-8" r="2.6"/></g>
    ${spark(-20, -38, 0.8)}${spark(36, -28, 0.6)}
  </g>`;
}

// Unicorn horn with a spiral, flowers at the base and sparkles.
function unicorn(p, u) {
  return `<defs>${grad(u + 'h', '#fff', p.light, p.base)}<clipPath id="${u}k"><path d="M-14 0L0 -72L14 0Z"/></clipPath></defs>
  <g transform="translate(0 -84) rotate(4)">
    ${shadow(6, 30, 6)}
    <path d="M-14 0L0 -72L14 0Q0 6 -14 0Z" fill="url(#${u}h)"/>
    <g clip-path="url(#${u}k)" fill="none" stroke="${p.dark}" stroke-width="2.6" opacity=".7">
      <path d="M-16 -6Q0 -2 16 -16M-16 -22Q0 -18 16 -32M-16 -38Q0 -34 16 -48M-16 -54Q0 -50 16 -64"/></g>
    <path d="M-14 0L0 -72L14 0Q0 6 -14 0Z" fill="none" ${ink(p, 3.2)}/>
    ${hi('M-6 -14L-1 -50', 2.6, 0.7)}
    <path d="M-30 4q-10 -10 -2 -16q8 6 2 16ZM30 4q10 -10 2 -16q-8 6 -2 16Z" fill="#8fdc7a" stroke="#2f6b33" stroke-width="2"/>
    ${bloom(-20, 0, 8, p.accent, p.accentInk, '#fff6c8', p.accentInk)}
    ${bloom(20, 0, 8, p.base, p.ink, '#fff6c8', p.ink)}
    ${bloom(0, 6, 7, '#fff', '#a08ca8', '#ffd25e', '#9a5a14')}
    ${spark(-26, -42, 0.8)}${spark(24, -60, 0.65)}${spark(30, -26, 0.5)}
  </g>`;
}

// Wizard hat: a bent cone with gold stars and a moon, a gold band with a gem.
function wizard(p, u) {
  const cone = 'M-38 -4Q-24 -40 -8 -64Q4 -84 30 -88Q14 -74 14 -56Q22 -28 38 -4Q0 6 -38 -4Z';
  return `<defs>${grad(u + 'b', p.light, p.base, p.dark)}${grad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}</defs>
  <g transform="translate(0 -72) rotate(-5) scale(.94)">
    ${shadow(12, 64, 10)}
    <ellipse cy="2" rx="64" ry="13" fill="${p.dark}" ${ink(p)}/>
    <path d="${cone}" fill="url(#${u}b)" ${ink(p)}/>
    ${hi('M-24 -16Q-16 -40 -4 -58', 3.6, 0.45)}
    <g fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.8">
      <path transform="translate(-14 -30)" d="${star(7)}"/><path transform="translate(14 -44) scale(.7)" d="${star(7)}"/>
      <path transform="translate(22 -18) scale(.8)" d="${star(7)}"/>
      <path d="M0 -60a10 10 0 1 0 10 13a8 8 0 1 1 -10 -13Z"/></g>
    <path d="M-38 -12Q0 -2 38 -12L38 -3Q0 7 -38 -3Z" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="2.6"/>
    ${facet(0, -6, 6, 7, p.accent, p.accentInk)}
    <path d="M-54 6Q0 18 54 6" fill="none" stroke="${p.light}" stroke-width="2" opacity=".5"/>
    ${spark(34, -92, 0.8)}${spark(-42, -46, 0.6)}${spark(48, -60, 0.5)}
  </g>`;
}

// Floating golden halo with a soft glow, gems and sparkles.
function halo(p, u) {
  return `<defs>${glowDef(u + 'a', '#fff0a0')}${sheen(u + 'm', p.light, p.base, p.dark)}</defs>
  <g transform="translate(0 -122)">
    <ellipse rx="80" ry="38" fill="url(#${u}a)"/>
    <ellipse rx="50" ry="13" fill="none" stroke="${p.ink}" stroke-width="13"/>
    <ellipse rx="50" ry="13" fill="none" stroke="url(#${u}m)" stroke-width="8"/>
    <path d="M-40 -7Q-10 -14 20 -12" fill="none" stroke="#fff" stroke-width="2.6" opacity=".85"/>
    ${gem(0, 13, 4.8, p.accent, p.accentInk)}${gem(-30, 10.5, 3.6, p.accent, p.accentInk)}${gem(30, 10.5, 3.6, p.accent, p.accentInk)}
    ${spark(-62, -14, 0.9)}${spark(60, -18, 0.7)}${spark(8, -28, 0.6)}
  </g>`;
}

// ---------- 21–24: legendary ----------

// Gold crown with five points, a gem on every point and a jewelled band.
function gemcrown(p, u) {
  return `<defs>${glowDef(u + 'a', '#ffe27a')}${grad(u + 'm', p.light, p.base, p.dark)}</defs>
  <g transform="translate(0 -76) rotate(3) scale(1.12)">
    <ellipse cy="-30" rx="86" ry="52" fill="url(#${u}a)"/>
    <path d="M-48 0L-56 -50L-30 -26L-16 -58L0 -30L16 -58L30 -26L56 -50L48 0Q0 12 -48 0Z" fill="url(#${u}m)" ${ink(p, 3.2)}/>
    <path d="M-44 -36L-40 -10M-14 -44L-10 -18M14 -44L10 -18M44 -36L40 -10" stroke="#fff" stroke-width="2.4" opacity=".55"/>
    <path d="M-50 -10Q0 0 50 -10L48 2Q0 14 -48 2Z" fill="${p.dark}" ${ink(p, 3)}/>
    <path d="M-46 -6Q0 4 46 -6" fill="none" stroke="${p.light}" stroke-width="2" stroke-dasharray="2 4"/>
    ${facet(0, -2, 9, 9, p.accent, p.accentInk)}
    ${gem(-26, -5, 5, '#ff7aa0', '#8a2546')}${gem(26, -5, 5, '#4fd0e0', '#155e6b')}
    ${gem(-56, -52, 5.4, p.accent, p.accentInk)}${gem(56, -52, 5.4, p.accent, p.accentInk)}
    ${gem(-16, -60, 5.4, '#fffdf6', '#9a8f9a')}${gem(16, -60, 5.4, '#fffdf6', '#9a8f9a')}
    ${facet(0, -28, 6, 8, p.accent, p.accentInk)}
    ${spark(-70, -30, 0.9)}${spark(68, -16, 0.7)}${spark(0, -76, 0.8)}${spark(40, -70, 0.55)}
  </g>`;
}

// Crown of rising stars with a big central star, a crescent and a starry glow.
function starcrown(p, u) {
  const pts = [[-46, -30, 9], [-26, -44, 11], [26, -44, 11], [46, -30, 9]];
  return `<defs>${glowDef(u + 'a', p.light)}${grad(u + 'm', p.light, p.base, p.dark)}</defs>
  <g transform="translate(0 -78) rotate(-3) scale(1.1)">
    <ellipse cy="-34" rx="90" ry="54" fill="url(#${u}a)"/>
    <path d="M-50 2L-46 -30L-26 -44L-12 -20L0 -56L12 -20L26 -44L46 -30L50 2Q0 12 -50 2Z" fill="url(#${u}m)" ${ink(p, 3)}/>
    ${pts.map(([x, y, r]) => `<path transform="translate(${x} ${y})" d="${star(r)}" fill="url(#${u}m)" ${ink(p, 2.6)}/>`).join('')}
    <path transform="translate(0 -58)" d="${star(17, 0.47)}" fill="url(#${u}m)" ${ink(p, 3)}/>
    ${gem(0, -58, 5.6, p.accent, p.accentInk)}
    <path d="M-50 -8Q0 2 50 -8L50 3Q0 13 -50 3Z" fill="${p.dark}" ${ink(p, 3)}/>
    ${[-36, -18, 18, 36].map((x) => gem(x, -2, 3.4, p.accent, p.accentInk)).join('')}
    <path transform="translate(0 -4)" d="${star(7)}" fill="#fffdf6" stroke="${p.ink}" stroke-width="2"/>
    <path d="M-70 -66a9 9 0 1 0 9 11a7 7 0 1 1 -9 -11Z" fill="url(#${u}m)" ${ink(p, 2)}/>
    ${spark(66, -62, 0.9)}${spark(-74, -24, 0.7)}${spark(70, -20, 0.6)}${spark(-20, -84, 0.6)}${spark(24, -82, 0.5)}
  </g>`;
}

// Phoenix crown: a gold diadem with flame feathers fanning up, a fire gem and a glow.
function phoenix(p, u) {
  const feather = (a, h, w) => `<g transform="rotate(${a})"><path d="M0 0C-${w} -${h * 0.35} -${w * 0.6} -${h * 0.75} 0 -${h}C${w * 0.6} -${h * 0.75} ${w} -${h * 0.35} 0 0Z" fill="url(#${u}f)" ${ink(p, 2.8)}/>
    <path d="M0 -4C-${w * 0.35} -${h * 0.35} -${w * 0.2} -${h * 0.6} 0 -${h * 0.72}C${w * 0.2} -${h * 0.6} ${w * 0.35} -${h * 0.35} 0 -4Z" fill="${p.light}" opacity=".85"/></g>`;
  return `<defs>${glowDef(u + 'a', p.light)}${grad(u + 'f', p.light, p.base, p.dark)}${grad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}</defs>
  <g transform="translate(0 -74) scale(1.12)">
    <ellipse cy="-36" rx="88" ry="56" fill="url(#${u}a)"/>
    <g transform="translate(0 -6)">${feather(-52, 46, 13)}${feather(52, 46, 13)}${feather(-26, 60, 15)}${feather(26, 60, 15)}${feather(0, 74, 17)}</g>
    <path d="M-50 4Q-44 -18 -20 -14Q-10 -30 0 -30Q10 -30 20 -14Q44 -18 50 4Q0 -6 -50 4Z" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="3"/>
    <path d="M-52 6Q0 -6 52 6L50 14Q0 3 -50 14Z" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="3"/>
    <path d="M-30 -10Q-20 -18 -10 -12M30 -10Q20 -18 10 -12" fill="none" stroke="${GOLD.dark}" stroke-width="2.2"/>
    <path d="M0 -30Q12 -16 0 -2Q-12 -16 0 -30Z" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.6"/>
    <path d="M-3 -20Q-5 -14 -2 -9" stroke="#fff" stroke-width="2.2" fill="none" opacity=".85"/>
    ${gem(-32, 4, 3.6, p.accent, p.accentInk)}${gem(32, 4, 3.6, p.accent, p.accentInk)}
    ${spark(-64, -66, 0.8)}${spark(62, -72, 0.9)}${spark(0, -94, 0.6)}${spark(-74, -20, 0.55)}
  </g>`;
}

// Imperial crown: velvet cap under gold arches, an orb on top, an ermine band, gems and a glow.
function imperial(p, u) {
  const ermine = [-40, -20, 0, 20, 40].map((x) => `<path d="M${x} 4l-2 5h4Z"/>`).join('');
  return `<defs>${glowDef(u + 'a', '#ffe27a')}${rgrad(u + 'v', p.light, p.base, p.dark)}${grad(u + 'g', GOLD.light, GOLD.base, GOLD.dark)}${rgrad(u + 'o', '#fff', p.accent, p.accentInk)}${grad(u + 'e', '#ffffff', '#f6f2ec', '#d6cfc6')}</defs>
  <g transform="translate(0 -74) rotate(2)">
    <ellipse cy="-40" rx="92" ry="60" fill="url(#${u}a)"/>
    <path d="M-44 -6Q-50 -66 0 -68Q50 -66 44 -6Z" fill="url(#${u}v)" ${ink(p)}/>
    ${hi('M-30 -30Q-30 -52 -12 -60', 3.6, 0.35)}
    <g fill="none" stroke="${GOLD.ink}" stroke-width="9"><path d="M-46 -12Q-46 -70 0 -70Q46 -70 46 -12"/><path d="M0 -12V-70"/></g>
    <g fill="none" stroke="url(#${u}g)" stroke-width="5"><path d="M-46 -12Q-46 -70 0 -70Q46 -70 46 -12"/><path d="M0 -12V-70"/></g>
    <g fill="#fffdf6" stroke="#9a8f9a" stroke-width="1.2">${[[-44, -38], [-34, -60], [34, -60], [44, -38], [0, -30], [0, -50]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6"/>`).join('')}</g>
    <circle cy="-82" r="11" fill="url(#${u}o)" stroke="${p.accentInk}" stroke-width="2.6"/>
    <path d="M-10 -84Q0 -78 10 -84" fill="none" stroke="${GOLD.base}" stroke-width="3"/>
    <path transform="translate(0 -96)" d="${star(6)}" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="1.8"/>
    <path d="M-52 -14Q0 -2 52 -14L50 -2Q0 10 -50 -2Z" fill="url(#${u}g)" stroke="${GOLD.ink}" stroke-width="3"/>
    ${facet(0, -6, 7, 7, p.accent, p.accentInk)}${gem(-24, -8, 4.4, '#2fc477', '#0c4128')}${gem(24, -8, 4.4, '#3f7fe0', '#14306e')}
    ${gem(-42, -11, 3.4, p.accent, p.accentInk)}${gem(42, -11, 3.4, p.accent, p.accentInk)}
    <path d="M-54 -2Q0 10 54 -2Q58 10 48 14Q0 24 -48 14Q-58 10 -54 -2Z" fill="url(#${u}e)" stroke="#6b6058" stroke-width="3"/>
    <g fill="#2a2430">${ermine}</g>
    ${spark(-74, -50, 0.9)}${spark(72, -70, 0.8)}${spark(-30, -100, 0.6)}${spark(76, -16, 0.6)}${spark(34, -98, 0.5)}
  </g>`;
}

const FIRE = (m, f, base, light, dark, line, accent, accentInk) => ({ name: { m, f, n: m, pl: m }, base, light, dark, ink: line, accent, accentInk });

export const MODELS = [
  // 01–04 · coins
  { name: 'Шапочка вязаная', gender: 'f', colors: [C.rose, C.mint, C.navy, C.mustard, C.red], draw: beanie },
  { name: 'Берет', gender: 'm', colors: [C.rose, C.mint, C.navy, C.mustard, C.black], draw: beret },
  { name: 'Кепка', gender: 'f', colors: [C.red, C.sky, C.emerald, C.lavender, C.black], draw: cap },
  { name: 'Панамка', gender: 'f', colors: [C.sky, C.coral, C.mint, C.mustard, C.white], draw: panama },
  // 05–08 · ★5
  { name: 'Ободок с бантиком', gender: 'm', colors: [C.rose, C.red, C.sky, C.lavender, C.mint], draw: bowband },
  { name: 'Колпачок праздничный', gender: 'm', colors: [C.sky, C.rose, C.mint, C.lavender, C.mustard], draw: party },
  { name: 'Бандана', gender: 'f', colors: [C.red, C.navy, C.emerald, C.black, C.rose], draw: bandana },
  { name: 'Венок из ромашек', gender: 'm', colors: [C.rose, C.lavender, C.sky, C.mustard, C.coral], draw: daisies },
  // 09–12 · ★15
  { name: 'Соломенная шляпка', gender: 'f', colors: [C.rose, C.sky, C.red, C.lavender, C.emerald], draw: straw },
  { name: 'Ковбойская шляпа', gender: 'f', colors: [C.chocolate, C.white, C.black, C.rose, C.mustard], draw: cowboy },
  { name: 'Котелок', gender: 'm', colors: [C.black, C.chocolate, C.navy, C.emerald, C.lavender], draw: bowler },
  { name: 'Шляпка-грибок', gender: 'f', colors: [C.red, C.mustard, C.lavender, C.sky, C.rose], draw: mushroom },
  // 13–16 · ★29
  { name: 'Цилиндр', gender: 'm', colors: [C.black, C.navy, C.red, C.lavender, C.white], draw: tophat },
  { name: 'Колпак зимний', gender: 'm', colors: [C.red, C.emerald, C.navy, C.rose, C.sky], draw: wintercap },
  { name: 'Фуражка', gender: 'f', colors: [C.navy, C.black, C.red, C.emerald, C.sky], draw: captain },
  { name: 'Треуголка', gender: 'f', colors: [C.black, C.navy, C.red, C.chocolate, C.emerald], draw: tricorn },
  // 17–20 · ★59
  { name: 'Тиара', gender: 'f', colors: [J('серебро и сапфиры', 'silver', 'sapphire'), J('золото и рубины', 'gold', 'ruby'),
    J('розовое золото и розовые камни', 'rose', 'pink'), J('серебро и аметисты', 'silver', 'amethyst'), J('золото и изумруды', 'gold', 'emerald')], draw: tiara },
  { name: 'Рог единорога', gender: 'm', colors: [C.rose, C.lavender, C.sky, C.mint, C.gold], draw: unicorn },
  { name: 'Шляпа волшебника', gender: 'f', colors: [C.navy, C.lavender, C.emerald, C.red, C.black], draw: wizard },
  { name: 'Нимб', gender: 'm', colors: [J('золото и рубины', 'gold', 'ruby'), J('серебро и голубые камни', 'silver', 'aqua'),
    J('розовое золото', 'rose', 'pink'), J('золото и сапфиры', 'gold', 'sapphire'), J('серебро и аметисты', 'silver', 'amethyst')], draw: halo },
  // 21–24 · ★99
  { name: 'Корона с камнями', gender: 'f', colors: [J('золото и рубины', 'gold', 'ruby'), J('золото и сапфиры', 'gold', 'sapphire'),
    J('золото и изумруды', 'gold', 'emerald'), J('серебро и аметисты', 'silver', 'amethyst'), J('розовое золото', 'rose', 'pink')], draw: gemcrown },
  { name: 'Звёздная корона', gender: 'f', colors: [J('золото и сапфиры', 'gold', 'sapphire'), J('серебро и голубые камни', 'silver', 'aqua'),
    J('розовое золото', 'rose', 'pink'), J('золото и аметисты', 'gold', 'amethyst'), J('серебро и рубины', 'silver', 'ruby')], draw: starcrown },
  { name: 'Венец феникса', gender: 'm', colors: [
    FIRE('огненный', 'огненная', '#ff7a2f', '#ffe27a', '#d8361f', '#6e1a0c', '#e8434f', '#5e0f18'),
    FIRE('лазурный', 'лазурная', '#4fb6f0', '#d8f6ff', '#2a6fc8', '#132f63', '#4fd0e0', '#155e6b'),
    FIRE('изумрудный', 'изумрудная', '#3fcf7f', '#dcffc0', '#1d8550', '#0c4128', '#2fc477', '#0c4128'),
    FIRE('аметистовый', 'аметистовая', '#b277f0', '#ffd8ff', '#7442c4', '#36195f', '#a874e6', '#43306f'),
    FIRE('розовый', 'розовая', '#ff7fae', '#ffe0ec', '#d8437a', '#7a1f42', '#ff8fb1', '#8a2546')], draw: phoenix },
  { name: 'Императорская корона', gender: 'f', colors: [C.red, C.navy, C.emerald, C.lavender, C.black], draw: imperial },
];
