// Украшения (section `jewelry`, slot chest). 24 models: 01–04 for coins (30/60/100/180 🪙),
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
// Never remove or reorder models: the place in the list is the item id (w_jewelry_01_1 … w_jewelry_24_5).
// Look at it: `node scripts/wardrobe-preview.mjs jewelry` → shots/wardrobe-jewelry.png
//
// COORDINATES: body space (as clothes.js): origin on the floor under the cat, up is negative.
// On the chest, below the collar: the chin and collar end at y ≈ -100, the chest fluff is
// x ≈ -45…45, y ≈ -106…-30. Keep pendants within x ≈ -50…50, y ≈ -105…-35.
// Drawn over clothes and the harness, under the head; sways with the chest when the head turns;
// hidden while the cat sleeps or eats (the head lies on the chest then).
import { PALETTES as C, grad, rgrad, heart } from './kit.js';

// ---------- materials ----------
const GOLD = { b: '#ffc537', l: '#fff196', d: '#d8931e', i: '#7a4512' };
const SILVER = { b: '#c9ced8', l: '#f4f6fa', d: '#9aa1ae', i: '#4b5160' };
const BRONZE = { b: '#d98a4e', l: '#ffd0a0', d: '#a85a2a', i: '#5a2c12' };
const DARK = { b: '#5a5566', l: '#a29bb4', d: '#38333f', i: '#16131a' };

// A palette for gems and metals, the same shape as kit.js plus `metal` (the setting).
const P = (m, f, n, pl, base, light, dark, ink, metal = GOLD) =>
  ({ name: { m, f, n, pl }, base, light, dark, ink, accent: metal.b, accentInk: metal.i, metal });
const RUBY = P('рубиновый', 'рубиновая', 'рубиновое', 'рубиновые', '#e8334a', '#ffa3ad', '#a5122a', '#560a18');
const SAPPHIRE = P('сапфировый', 'сапфировая', 'сапфировое', 'сапфировые', '#3f72e6', '#b4ccff', '#2243a4', '#101e5a');
const EMERALD = P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#22b86a', '#a5f0c6', '#11804a', '#073f24');
const AMETHYST = P('аметистовый', 'аметистовая', 'аметистовое', 'аметистовые', '#a66ae6', '#e6ccff', '#6f3bab', '#3a1a63', SILVER);
const AMBER = P('янтарный', 'янтарная', 'янтарное', 'янтарные', '#ff9f1c', '#ffe08a', '#c8650a', '#6a2c06');
const AQUA = P('аквамариновый', 'аквамариновая', 'аквамариновое', 'аквамариновые', '#45d0d8', '#c4fbff', '#1d929e', '#0b4a52', SILVER);
const ICE = P('ледяной', 'ледяная', 'ледяное', 'ледяные', '#bfe6ff', '#ffffff', '#6fb4e6', '#2b5f88', SILVER);
const metalPal = (m, f, n, pl, M, acc = '#ff8fb1', accInk = '#8a2546') =>
  ({ name: { m, f, n, pl }, base: M.b, light: M.l, dark: M.d, ink: M.i, accent: acc, accentInk: accInk, metal: M });
const PGOLD = metalPal('золотой', 'золотая', 'золотое', 'золотые', GOLD, '#e8334a', '#560a18');
const PSILVER = metalPal('серебряный', 'серебряная', 'серебряное', 'серебряные', SILVER, '#3f72e6', '#101e5a');
const PBRONZE = metalPal('бронзовый', 'бронзовая', 'бронзовое', 'бронзовые', BRONZE, '#22b86a', '#073f24');
const PDARK = metalPal('воронёный', 'воронёная', 'воронёное', 'воронёные', DARK, '#ffc537', '#7a4512');
const PPINK = metalPal('розово-золотой', 'розово-золотая', 'розово-золотое', 'розово-золотые',
  { b: '#f4a98c', l: '#ffe0d2', d: '#cf7660', i: '#6e2e22' }, '#a66ae6', '#3a1a63');
const PEARL = (m, f, n, pl, base, light, dark, ink) => ({ ...P(m, f, n, pl, base, light, dark, ink), accent: '#ff5d7a', accentInk: '#7a1530' });

// ---------- helpers ----------
const f1 = (v) => +v.toFixed(1);
// A point on the neck line M-44 -100 Q0 mid 44 -100 (mid -32 hangs the middle at y -66).
const at = (t, mid = -32, w = 44, top = -100) => [f1(w * (2 * t - 1)), f1(top * (1 - t) ** 2 + 2 * t * (1 - t) * mid + top * t * t)];
const line = (mid = -32, w = 44, top = -100) => `M${-w} ${top}Q0 ${mid} ${w} ${top}`;
const cord = (col, ink, sw = 2, mid, w) => `<path d="${line(mid, w)}" fill="none" stroke="${ink}" stroke-width="${sw + 2.2}"/><path d="${line(mid, w)}" fill="none" stroke="${col}" stroke-width="${sw}"/>`;
// Small chain links along the neck line.
const chain = (u, M, n = 13, mid, w, r = 3.2) => {
  const ls = Array.from({ length: n }, (_, i) => { const [x, y] = at(i / (n - 1), mid, w); return `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${f1(r * 0.7)}"/>`; }).join('');
  return `<defs><g id="${u}l">${ls}</g></defs><use href="#${u}l" fill="none" stroke="${M.i}" stroke-width="2.6"/><use href="#${u}l" fill="none" stroke="${M.b}" stroke-width="1.2"/>`;
};
// Points along the neck line, skipping the middle part (where the pendant hangs) if gap > 0.
const pts = (n, mid, w, gap = 0) => Array.from({ length: n }, (_, i) => at(i / (n - 1), mid, w)).filter(([x]) => Math.abs(x) >= gap);
const beads = (list, r, fill, ink, sw = 1.8) => `<g fill="${fill}" stroke="${ink}" stroke-width="${sw}">${list.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>`
  + `<g fill="#fff" opacity=".85">${list.map(([x, y]) => `<circle cx="${f1(x - r * 0.35)}" cy="${f1(y - r * 0.35)}" r="${f1(r * 0.3)}"/>`).join('')}</g>`;
const spark = (x, y, s = 1, fill = '#fff', ink = 'none') => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -7Q1 -1 7 0Q1 1 0 7Q-1 1 -7 0Q-1 -1 0 -7Z" fill="${fill}" stroke="${ink}" stroke-width="1"/>`;
const sparks = (list, fill = '#fff8c8', ink = '#d8931e') => list.map(([x, y, s]) => spark(x, y, s, fill, ink)).join('');
const glow = (u, col, cx, cy, r, o = 0.75) => `<radialGradient id="${u}a"><stop offset=".25" stop-color="${col}" stop-opacity="${o}"/><stop offset="1" stop-color="${col}" stop-opacity="0"/></radialGradient>`
  + `|<circle cx="${cx}" cy="${cy}" r="${r}" fill="url(#${u}a)"/>`;
const mg = (id, M) => grad(id, M.l, M.b, M.d);
const ring = (x, y, M, r = 3) => `<circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${M.i}" stroke-width="3.6"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${M.b}" stroke-width="1.6"/>`;
const paw = (s = 1) => `<g transform="scale(${s})"><ellipse cy="3" rx="5.4" ry="4.4"/><circle cx="-6" cy="-3.5" r="2.4"/><circle cx="-2.2" cy="-7" r="2.4"/><circle cx="2.2" cy="-7" r="2.4"/><circle cx="6" cy="-3.5" r="2.4"/></g>`;
const star = (r = 10, k = 0.45, n = 5) => 'M' + Array.from({ length: n * 2 }, (_, i) => {
  const a = Math.PI * i / n - Math.PI / 2, rr = i % 2 ? r * k : r;
  return `${f1(Math.cos(a) * rr)} ${f1(Math.sin(a) * rr)}`;
}).join('L') + 'Z';
const drop = (w = 8, h = 14) => `M0 ${-h * 0.55}C${w * 0.4} ${-h * 0.15} ${w} ${h * 0.1} ${w} ${h * 0.3}A${w} ${w} 0 0 1 ${-w} ${h * 0.3}C${-w} ${h * 0.1} ${-w * 0.4} ${-h * 0.15} 0 ${-h * 0.55}Z`;
// A faceted gem (oval cut) centred on 0,0.
const gem = (u, c, rx, ry, k = '') => `<ellipse rx="${rx}" ry="${ry}" fill="url(#${u}g${k})" stroke="${c.ink}" stroke-width="2.4"/>`
  + `<ellipse rx="${f1(rx * 0.55)}" ry="${f1(ry * 0.55)}" fill="none" stroke="${c.light}" stroke-width="1.2" opacity=".7"/>`
  + `<path d="M${-rx} 0H${f1(-rx * 0.55)}M${rx} 0H${f1(rx * 0.55)}M0 ${-ry}V${f1(-ry * 0.55)}M0 ${ry}V${f1(ry * 0.55)}" stroke="${c.light}" stroke-width="1.1" opacity=".6"/>`
  + `<ellipse cx="${f1(-rx * 0.35)}" cy="${f1(-ry * 0.4)}" rx="${f1(rx * 0.22)}" ry="${f1(ry * 0.15)}" fill="#fff"/>`;
const gemDefs = (u, c, k = '') => rgrad(`${u}g${k}`, c.light, c.base, c.dark);
const wrap = (defs, body) => `<defs>${defs}</defs>${body}`;
// glow() returns "defs|body"
const split = (s) => s.split('|');

// ---------- 01–04 coins: simple, one colour ----------
function heartPendant(c, u) {
  return wrap(rgrad(u + 'h', c.light, c.base, c.dark), `${cord(c.dark, c.ink, 1.8)}
  ${ring(0, -70, GOLD, 2.6)}
  <g transform="translate(0 -58)" fill="url(#${u}h)" stroke="${c.ink}" stroke-width="2.6">${heart(0.85)}</g>
  <ellipse cx="-5" cy="-64" rx="2.6" ry="1.8" fill="#fff" transform="rotate(-30 -5 -64)"/>`);
}

function beadString(c) {
  const list = pts(15, -30, 44);
  const small = list.filter((_, i) => i % 2);
  const big = list.filter((_, i) => !(i % 2));
  return `${cord(c.dark, c.ink, 1)}${beads(small, 3, c.light, c.ink, 1.6)}${beads(big, 4.6, c.base, c.ink, 2)}`;
}

function pawBadge(c, u) {
  return wrap(rgrad(u + 'b', c.light, c.base, c.dark), `<g transform="translate(-17 -76) rotate(-8)">
  <circle r="13.5" fill="url(#${u}b)" stroke="${c.ink}" stroke-width="3"/>
  <circle r="10" fill="none" stroke="#fff" stroke-width="1.6" opacity=".75"/>
  <g fill="#fff" stroke="${c.dark}" stroke-width="1">${paw(0.95)}</g>
  <path d="M-9 -6Q-7 -10 -3 -11" stroke="#fff" stroke-width="2" fill="none"/></g>`);
}

function locket(c, u) {
  return wrap(grad(u + 'm', c.light, c.base, c.dark), `${chain(u, c.metal, 15, -36, 42, 2.6)}
  ${ring(0, -74, c.metal, 2.6)}
  <g transform="translate(0 -60)">
  <ellipse rx="12" ry="14.5" fill="url(#${u}m)" stroke="${c.ink}" stroke-width="3"/>
  <ellipse rx="8.4" ry="10.8" fill="none" stroke="${c.dark}" stroke-width="1.4"/>
  <g transform="translate(0 1)" fill="${c.dark}">${heart(0.32)}</g>
  <path d="M-7 -8Q-5 -11 -1 -12" stroke="#fff" stroke-width="2" fill="none"/></g>`);
}

// ---------- 05–08 ★5: a pattern or a cute detail ----------
function fishPendant(c, u) {
  return wrap(`${rgrad(u + 'f', c.light, c.base, c.dark)}<clipPath id="${u}c"><path d="M-14 0Q-4 -11 9 -3L16 -9Q14 0 16 9L9 3Q-4 11 -14 0Z"/></clipPath>`, `${cord(c.dark, c.ink, 1.8)}
  ${ring(0, -70, SILVER, 2.6)}
  <g transform="translate(0 -59) rotate(-10)">
  <path d="M-14 0Q-4 -11 9 -3L16 -9Q14 0 16 9L9 3Q-4 11 -14 0Z" fill="url(#${u}f)"/>
  <g clip-path="url(#${u}c)" fill="none" stroke="${c.light}" stroke-width="2.4"><path d="M-3 -9V9M2 -8V8M7 -6V6"/></g>
  <path d="M-14 0Q-4 -11 9 -3L16 -9Q14 0 16 9L9 3Q-4 11 -14 0Z" fill="none" stroke="${c.ink}" stroke-width="2.6"/>
  <circle cx="-8" cy="-1.5" r="1.8" fill="${c.ink}"/><circle cx="-8.5" cy="-2.2" r=".6" fill="#fff"/></g>
  <g fill="#fff" stroke="${c.dark}" stroke-width="1"><circle cx="-20" cy="-58" r="2.2"/><circle cx="-24" cy="-63" r="1.4"/></g>`);
}

function flowerBrooch(c, u) {
  const petals = [0, 72, 144, 216, 288].map((a) => `<ellipse cy="-7.5" rx="6" ry="7.6" transform="rotate(${a})"/>`).join('');
  const dots = [[0, 0], [-2.4, -1.6], [2.4, -1.6], [-1.6, 2.2], [1.6, 2.2]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r=".9"/>`).join('');
  return wrap(rgrad(u + 'p', '#fff', c.base, c.dark), `<g transform="translate(-16 -76)">
  <g fill="#7fd27a" stroke="#2c6a2a" stroke-width="2.2"><path d="M4 8Q16 8 19 17Q8 18 4 8Z"/><path d="M-4 9Q-14 12 -15 21Q-5 19 -4 9Z"/></g>
  <g fill="url(#${u}p)" stroke="${c.ink}" stroke-width="2.6">${petals}</g>
  <g fill="none" stroke="${c.light}" stroke-width="1.2" opacity=".9">${[0, 72, 144, 216, 288].map((a) => `<path d="M0 -4V-9" transform="rotate(${a})"/>`).join('')}</g>
  <circle r="5.2" fill="${c.accent}" stroke="${c.accentInk}" stroke-width="2"/>
  <g fill="${c.accentInk}">${dots}</g></g>`);
}

function shellNecklace(c, u) {
  const shell = `<path d="M0 6L-8 -2Q-7 -8 0 -9Q7 -8 8 -2Z" fill="url(#${u}s)" stroke="${c.ink}" stroke-width="2"/><path d="M0 5L-4.5 -7M0 5V-8.5M0 5L4.5 -7" stroke="${c.dark}" stroke-width="1.1" fill="none"/><path d="M-2.5 6H2.5" stroke="${c.ink}" stroke-width="2.6"/>`;
  const at5 = [0.14, 0.32, 0.5, 0.68, 0.86].map((t, i) => { const [x, y] = at(t, -30); return `<g transform="translate(${x} ${f1(y + 7)}) rotate(${f1((t - 0.5) * -50)}) scale(${i === 2 ? 1.25 : 1})">${shell}</g>`; }).join('');
  const sm = [0.05, 0.23, 0.41, 0.59, 0.77, 0.95].map((t) => at(t, -30));
  return wrap(rgrad(u + 's', '#fff', c.base, c.dark), `${cord('#d9b98a', '#6b4a28', 1.4, -30)}${beads(sm, 2.4, c.accent, c.accentInk, 1.4)}${at5}`);
}

function moonPendant(c, u) {
  const moon = 'M3 -12.6A13 13 0 1 0 3 12.6A14 14 0 0 1 3 -12.6Z';
  return wrap(`${rgrad(u + 'm', c.light, c.base, c.dark)}<clipPath id="${u}c"><path d="${moon}"/></clipPath>`, `${chain(u, SILVER, 15, -34, 42, 2.4)}
  ${ring(-2, -70, SILVER, 2.4)}
  <g transform="translate(-1 -54) rotate(-15)">
  <path d="${moon}" fill="url(#${u}m)"/>
  <g clip-path="url(#${u}c)" fill="${c.dark}" opacity=".6"><circle cx="-7" cy="-4" r="1.8"/><circle cx="-3" cy="5" r="1.3"/><circle cx="-9" cy="6" r="1"/><circle cx="-2" cy="-9" r="1"/></g>
  <path d="${moon}" fill="none" stroke="${c.ink}" stroke-width="2.6"/>
  <path d="M-6 -9Q-9 -6 -10 -2" stroke="#fff" stroke-width="1.8" fill="none"/></g>
  <path transform="translate(9 -56)" d="${star(4.6, 0.45)}" fill="${c.accent}" stroke="${c.accentInk}" stroke-width="1.4"/>`);
}

// ---------- 09–12 ★15: two-tone, richer shape ----------
function butterfly(c, u) {
  return wrap(`${rgrad(u + 'w', '#fff', c.base, c.dark)}${rgrad(u + 'v', '#fff', c.accent, c.accentInk)}`, `<g transform="translate(-14 -76) rotate(-12)">
  <g stroke="${c.ink}" stroke-width="2.4">
  <path d="M-1 -1Q-12 -16 -19 -11Q-23 -3 -12 2Q-5 3 -1 -1Z" fill="url(#${u}w)"/>
  <path d="M1 -1Q12 -16 19 -11Q23 -3 12 2Q5 3 1 -1Z" fill="url(#${u}w)"/>
  <path d="M-1 1Q-12 3 -14 10Q-10 15 -3 8Z" fill="url(#${u}v)"/>
  <path d="M1 1Q12 3 14 10Q10 15 3 8Z" fill="url(#${u}v)"/></g>
  <g fill="#fff" opacity=".9"><circle cx="-13" cy="-7" r="2.6"/><circle cx="13" cy="-7" r="2.6"/><circle cx="-8" cy="-3" r="1.4"/><circle cx="8" cy="-3" r="1.4"/></g>
  <g fill="${c.dark}"><circle cx="-9" cy="7" r="1.4"/><circle cx="9" cy="7" r="1.4"/></g>
  <ellipse rx="2.6" ry="9" cy="1" fill="${c.ink}"/>
  <path d="M-1 -7Q-4 -14 -7 -15M1 -7Q4 -14 7 -15" fill="none" stroke="${c.ink}" stroke-width="1.4"/>
  <circle cx="-7" cy="-15" r="1.3" fill="${c.ink}"/><circle cx="7" cy="-15" r="1.3" fill="${c.ink}"/></g>`);
}

function pearls(c, u) {
  const a = pts(17, -38, 42), b = pts(21, -18, 46, 6);
  return `${beads(b, 3.4, c.base, c.ink, 1.6)}${beads(a, 3.8, c.base, c.ink, 1.6)}
  <g transform="translate(0 -69)"><path d="${drop(6, 12)}" transform="translate(0 12)" fill="${c.accent}" stroke="${c.accentInk}" stroke-width="2"/>
  <circle cx="-1.6" cy="9.5" r="1.4" fill="#fff"/>${ring(0, 3, GOLD, 2.2)}</g>`;
}

function rosette(c, u) {
  const n = 14, pl = Array.from({ length: n }, (_, i) => {
    const a = (Math.PI * 2 * i) / n, b = a + Math.PI / n;
    return `L${f1(Math.cos(a) * 16)} ${f1(Math.sin(a) * 16)}L${f1(Math.cos(b) * 12.5)} ${f1(Math.sin(b) * 12.5)}`;
  }).join('').replace(/^L/, 'M') + 'Z';
  return wrap(`${grad(u + 'r', c.light, c.base, c.dark)}${mg(u + 'm', GOLD)}`, `<g transform="translate(-14 -76)">
  <g stroke="${c.ink}" stroke-width="2.4"><path d="M-9 6L-15 27L-9 23L-5 28L-1 8Z" fill="${c.dark}"/><path d="M9 6L15 27L9 23L5 28L1 8Z" fill="${c.dark}"/></g>
  <path d="M-12 14L-9 22M12 14L9 22" stroke="${c.light}" stroke-width="1.4"/>
  <path d="${pl}" fill="url(#${u}r)" stroke="${c.ink}" stroke-width="2.4"/>
  <circle r="9.6" fill="url(#${u}m)" stroke="${GOLD.i}" stroke-width="2.4"/>
  <g fill="${GOLD.d}">${paw(0.62)}</g>
  <path d="M-6 -5Q-4 -8 -1 -8.5" stroke="#fff" stroke-width="1.6" fill="none"/></g>`);
}

function crystalDrop(c, u) {
  const sm = pts(17, -34, 42, 8);
  return wrap(`<linearGradient id="${u}d" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".45" stop-color="${c.light}"/><stop offset="1" stop-color="${c.base}"/></linearGradient>`,
  `${cord(SILVER.d, SILVER.i, 1)}${beads(sm, 2.4, c.light, c.ink, 1.3)}
  <g transform="translate(0 -56)">
  <path d="M0 -15L9 2Q10 13 0 15Q-10 13 -9 2Z" fill="url(#${u}d)" stroke="${c.ink}" stroke-width="2.6"/>
  <path d="M0 -15L-3 3L0 15M0 -15L3 3L0 15M-9 2L-3 3L3 3L9 2" fill="none" stroke="${c.dark}" stroke-width="1.1" opacity=".6"/>
  <path d="M-3 3L0 15L-9 2Z" fill="${c.base}" opacity=".45"/>
  <path d="M-5 -2L-2 -9" stroke="#fff" stroke-width="2"/>
  <path d="M-4 -17H4L3 -13H-3Z" fill="${SILVER.b}" stroke="${SILVER.i}" stroke-width="1.6"/></g>
  ${spark(8, -63, 0.6, '#fff')}`);
}

// ---------- 13–16 ★29: shine and special materials ----------
function heavyChain(c, u) {
  const n = 11, ls = Array.from({ length: n }, (_, i) => {
    const t = i / (n - 1), [x, y] = at(t, -34, 42), a = f1((t - 0.5) * -70);
    return i % 2 ? `<ellipse cx="${x}" cy="${y}" rx="2" ry="4" transform="rotate(${a} ${x} ${y})"/>` : `<ellipse cx="${x}" cy="${y}" rx="5" ry="3.4" transform="rotate(${a} ${x} ${y})"/>`;
  }).join('');
  return wrap(`${mg(u + 'm', c.metal)}${rgrad(u + 'g', '#fff', c.accent, c.accentInk)}`, `<defs><g id="${u}l">${ls}</g></defs><use href="#${u}l" fill="none" stroke="${c.ink}" stroke-width="4.4"/><use href="#${u}l" fill="none" stroke="url(#${u}m)" stroke-width="2.4"/>
  <use href="#${u}l" fill="none" stroke="${c.light}" stroke-width=".9"/>
  <g transform="translate(0 -52)">${ring(0, -12, c.metal, 3)}
  <path d="M-11 -8H11Q13 -8 13 -6V6Q13 12 0 15Q-13 12 -13 6V-6Q-13 -8 -11 -8Z" fill="url(#${u}m)" stroke="${c.ink}" stroke-width="2.8"/>
  <path d="M-8 -4H8V5Q8 9 0 11Q-8 9 -8 5Z" fill="none" stroke="${c.dark}" stroke-width="1.3"/>
  <circle cy="2" r="3.6" fill="url(#${u}g)" stroke="${c.accentInk}" stroke-width="1.4"/>
  <path d="M-9 -5L-5 -5M-9 -2L-9 4" stroke="#fff" stroke-width="1.8"/></g>
  ${spark(10, -62, 0.55, '#fff')}`);
}

function starBrooch(c, u) {
  return wrap(`${grad(u + 'r', c.light, c.base, c.dark)}${mg(u + 'm', GOLD)}`, `<g transform="translate(-14 -76)">
  <g stroke="${c.ink}" stroke-width="2.4" fill="url(#${u}r)">
  <path d="M-2 3L-8 24L-3 21L0 25L2 5Z"/><path d="M2 3L9 22L4 21L2 24L-1 5Z"/>
  <path d="M0 0Q-14 -14 -22 -7Q-24 3 -13 5Q-6 5 0 0Z"/><path d="M0 0Q14 -14 22 -7Q24 3 13 5Q6 5 0 0Z"/></g>
  <path d="M-18 -6Q-14 -9 -9 -6M18 -6Q14 -9 9 -6" stroke="#fff" stroke-width="1.6" fill="none" opacity=".85"/>
  <path d="M-4 -1Q-12 -8 -17 -3M4 -1Q12 -8 17 -3" stroke="${c.dark}" stroke-width="1.2" fill="none"/>
  <path d="${star(11, 0.48)}" transform="translate(0 0)" fill="url(#${u}m)" stroke="${GOLD.i}" stroke-width="2.4"/>
  <circle r="3.2" fill="${GOLD.l}" stroke="${GOLD.d}" stroke-width="1"/>
  <path d="M-2 -7L-3.6 -3" stroke="#fff" stroke-width="1.6"/></g>
  ${spark(4, -92, 0.55, '#fff')}`);
}

function cameo(c, u) {
  const beadsRing = Array.from({ length: 16 }, (_, i) => { const a = (Math.PI * 2 * i) / 16; return `<circle cx="${f1(Math.cos(a) * 13.6)}" cy="${f1(Math.sin(a) * 16.6)}" r="1.7"/>`; }).join('');
  return wrap(`${rgrad(u + 'b', c.light, c.base, c.dark)}${mg(u + 'm', GOLD)}`, `${cord(c.dark, c.ink, 3.2, -36, 42)}
  <path d="M-30 -86Q-14 -80 0 -82" stroke="#fff" stroke-width="1.2" opacity=".55" fill="none"/>
  <g transform="translate(0 -60)">
  <ellipse rx="15" ry="18" fill="url(#${u}m)" stroke="${GOLD.i}" stroke-width="2.6"/>
  <g fill="${GOLD.l}" stroke="${GOLD.d}" stroke-width=".8">${beadsRing}</g>
  <ellipse rx="11" ry="14" fill="url(#${u}b)" stroke="${GOLD.i}" stroke-width="1.8"/>
  <path d="M-5 9Q-7 2 -5 -3L-6.5 -9L-2.5 -6Q0 -7 2.5 -6L6.5 -9L5 -3Q7 2 5 9Q0 11 -5 9Z" fill="#fff8f0" stroke="${c.dark}" stroke-width=".9"/>
  <path d="M-2.5 -2.5V-1M2.5 -2.5V-1" stroke="${c.dark}" stroke-width="1.1"/>
  <path d="M-8 -11Q-6 -14 -2 -15" stroke="#fff" stroke-width="1.8" fill="none"/></g>`);
}

function keyPendant(c, u) {
  return wrap(`${mg(u + 'm', GOLD)}${grad(u + 'r', c.light, c.base, c.dark)}${gemDefs(u, c)}`, `${cord(c.base, c.ink, 2.6, -36, 42)}
  <g transform="translate(0 -57) rotate(12) scale(.74)">
  <path d="M-2 4H2V23H8V27H2V31H7V35H-2Z" fill="url(#${u}m)" stroke="${GOLD.i}" stroke-width="2.2"/>
  <g transform="translate(0 -4)" fill="url(#${u}m)" stroke="${GOLD.i}" stroke-width="2.4">${heart(0.8)}</g>
  <g transform="translate(0 -4.6)"><g fill="url(#${u}g)" stroke="${c.ink}" stroke-width="1.4">${heart(0.38)}</g></g>
  <path d="M-6 -12Q-8 -9 -7.5 -6" stroke="#fff" stroke-width="1.6" fill="none"/>
  <path d="M-1 8V20" stroke="${GOLD.l}" stroke-width="1.2"/></g>
  <g transform="translate(0 -76)" stroke="${c.ink}" stroke-width="2.2" fill="url(#${u}r)">
  <path d="M0 0Q-9 -8 -13 -3Q-13 3 -6 3Z"/><path d="M0 0Q9 -8 13 -3Q13 3 6 3Z"/><path d="M-1 1L-6 10L-3 9L0 11ZM1 1L6 10L3 9L0 11Z"/><circle r="2.8"/></g>
  ${spark(-12, -56, 0.6, '#fff')}${spark(13, -48, 0.45, '#fff')}`);
}

// ---------- 17–20 ★59: gems, gold, sparkles ----------
function gemNecklace(c, u) {
  const M = c.metal, list = pts(19, -36, 42, 10);
  return wrap(`${mg(u + 'm', M)}${gemDefs(u, c)}`, `${chain(u, M, 19, -36, 42, 2.4)}${beads(list.filter((_, i) => i % 3 === 1), 2.4, c.base, c.ink, 1.3)}
  <g transform="translate(0 -60)">
  <path d="${star(17, 0.78, 8)}" fill="url(#${u}m)" stroke="${M.i}" stroke-width="2.4"/>
  ${gem(u, c, 10, 12.5)}</g>
  <g transform="translate(-14 -64)">${gem(u, c, 3.6, 4.2)}</g><g transform="translate(14 -64)">${gem(u, c, 3.6, 4.2)}</g>
  ${sparks([[12, -78, 0.6], [-11, -48, 0.5]])}`);
}

function dropsNecklace(c, u) {
  const M = c.metal;
  const ds = [0.22, 0.36, 0.5, 0.64, 0.78].map((t, i) => {
    const [x, y] = at(t, -36, 42), s = [0.7, 0.85, 1.15, 0.85, 0.7][i];
    return `<g transform="translate(${x} ${f1(y + 3)}) scale(${s})"><circle r="2.4" fill="${M.b}" stroke="${M.i}" stroke-width="1.4"/><path d="${drop(6, 14)}" transform="translate(0 10)" fill="url(#${u}g)" stroke="${c.ink}" stroke-width="2"/><ellipse cx="-2" cy="11" rx="1.4" ry="2.2" fill="#fff"/></g>`;
  }).join('');
  return wrap(`${gemDefs(u, c)}`, `${chain(u, M, 17, -36, 42, 2.6)}${ds}${sparks([[-20, -58, 0.55], [18, -52, 0.6], [0, -40, 0.45]])}`);
}

function snowflake(c, u) {
  const arm = `<path d="M0 0V-15M0 -9L-5 -13M0 -9L5 -13M0 -4L-4 -7M0 -4L4 -7"/>`;
  const arms = [0, 60, 120, 180, 240, 300].map((a) => `<g transform="rotate(${a})">${arm}</g>`).join('');
  return wrap(`${gemDefs(u, c)}${rgrad(u + 'k', '#fff', c.light, c.base)}`, `${chain(u, SILVER, 15, -36, 42, 2.4)}
  <g transform="translate(0 -60)">
  <g fill="none" stroke="${c.ink}" stroke-width="5" stroke-linecap="round">${arms}</g>
  <g fill="none" stroke="url(#${u}k)" stroke-width="2.6" stroke-linecap="round">${arms}</g>
  <g fill="#fff" stroke="${c.ink}" stroke-width="1.2">${[0, 60, 120, 180, 240, 300].map((a) => `<circle r="2" cy="-16" transform="rotate(${a})"/>`).join('')}</g>
  <path d="${star(6, 0.72, 6)}" fill="${SILVER.b}" stroke="${SILVER.i}" stroke-width="1.8"/>
  ${gem(u, c, 3.6, 3.6)}</g>
  ${sparks([[-17, -78, 0.6], [18, -46, 0.55], [-19, -44, 0.4]], '#fff', '#6fb4e6')}`);
}

function championMedal(c, u) {
  const laurel = [-1, 1].map((s) => `<g transform="scale(${s} 1)" fill="${GOLD.d}" stroke="${GOLD.i}" stroke-width=".8">${[[-11, 4, 30], [-13, -1, 0], [-12, -6, -30], [-9, -10, -55]].map(([x, y, a]) => `<ellipse cx="${x}" cy="${y}" rx="1.6" ry="3.2" transform="rotate(${a} ${x} ${y})"/>`).join('')}</g>`).join('');
  return wrap(`${grad(u + 'r', c.light, c.base, c.dark)}${rgrad(u + 'm', GOLD.l, GOLD.b, GOLD.d)}${gemDefs(u, RUBY)}`, `
  <g stroke="${c.ink}" stroke-width="2.4" fill="url(#${u}r)"><path d="M-40 -100L-26 -100L2 -64L-8 -60Z"/><path d="M40 -100L26 -100L-2 -64L8 -60Z"/></g>
  <path d="M-34 -100L-5 -63M34 -100L5 -63" stroke="#fff" stroke-width="2" opacity=".75"/>
  <g transform="translate(0 -52)">
  <rect x="-6" y="-15" width="12" height="6" rx="2" fill="${GOLD.b}" stroke="${GOLD.i}" stroke-width="2"/>
  <circle r="15" fill="url(#${u}m)" stroke="${GOLD.i}" stroke-width="2.8"/>
  <circle r="11.4" fill="none" stroke="${GOLD.d}" stroke-width="1.2"/>
  ${laurel}
  <path d="${star(7.4, 0.48)}" fill="${GOLD.l}" stroke="${GOLD.i}" stroke-width="1.4"/>
  <g transform="translate(0 .5)">${gem(u, RUBY, 2.6, 2.6)}</g>
  <path d="M-10 -6Q-8 -10 -4 -11.5" stroke="#fff" stroke-width="2" fill="none"/></g>
  ${sparks([[-18, -64, 0.6], [17, -40, 0.55], [16, -70, 0.4]])}`);
}

// ---------- 21–24 ★99: legendary ----------
function sunAmulet(c, u) {
  const M = c.metal, [gd, gb] = split(glow(u, '#ffe36b', 0, -60, 34, 0.7));
  const rot = (x, y, a) => `${f1(x * Math.cos(a) - y * Math.sin(a))} ${f1(x * Math.sin(a) + y * Math.cos(a))}`;
  const rays = Array.from({ length: 12 }, (_, i) => {
    const a = (i * Math.PI) / 6, h = i % 2 ? 18 : 24;
    return `M${rot(-4, -11, a)}Q${rot(-3, -h * 0.8, a)} ${rot(0, -h, a)}Q${rot(3, -h * 0.8, a)} ${rot(4, -11, a)}Z`;
  }).join('');
  return wrap(`${gd}${mg(u + 'm', M)}${gemDefs(u, c)}`, `${gb}${chain(u, M, 19, -38, 42, 2.4)}${beads(pts(19, -38, 42, 14).filter((_, i) => i % 3 === 0), 2.4, c.base, c.ink, 1.2)}
  <g transform="translate(0 -60)">
  <path d="${rays}" fill="url(#${u}m)" stroke="${M.i}" stroke-width="2.2"/>
  <circle r="12.4" fill="url(#${u}m)" stroke="${M.i}" stroke-width="2.6"/>
  <circle r="9.6" fill="none" stroke="${M.d}" stroke-width="1.2" stroke-dasharray="1.6 2"/>
  ${gem(u, c, 7, 7)}</g>
  ${sparks([[-22, -76, 0.75], [22, -44, 0.7], [20, -80, 0.45], [-22, -42, 0.45], [0, -94, 0.4]])}`);
}

function royalOrder(c, u) {
  const M = c.metal, [gd, gb] = split(glow(u, c.light, 0, -62, 32, 0.8));
  const rays = Array.from({ length: 8 }, (_, i) => `<path d="M-5 -6L0 -22L5 -6Z" transform="rotate(${i * 45})"/>`).join('');
  const rays2 = Array.from({ length: 8 }, (_, i) => `<path d="M-3 -6L0 -16L3 -6Z" transform="rotate(${i * 45 + 22.5})"/>`).join('');
  const pearlsRing = Array.from({ length: 12 }, (_, i) => { const a = (Math.PI * 2 * i) / 12; return `<circle cx="${f1(Math.cos(a) * 9.6)}" cy="${f1(Math.sin(a) * 9.6)}" r="1.6"/>`; }).join('');
  return wrap(`${gd}${mg(u + 'm', M)}${gemDefs(u, c)}${grad(u + 's', c.light, c.base, c.dark)}`, `
  <path d="M-46 -104L-34 -104L30 -38L14 -36Z" fill="url(#${u}s)" stroke="${c.ink}" stroke-width="2.4"/>
  <path d="M-40 -104L23 -37" stroke="${M.b}" stroke-width="2.4"/><path d="M-40 -104L23 -37" stroke="${M.i}" stroke-width=".8" stroke-dasharray="2 3"/>
  ${gb}<g transform="translate(-2 -64)">
  <g fill="url(#${u}m)" stroke="${M.i}" stroke-width="2.2">${rays}</g>
  <g fill="${M.l}" stroke="${M.i}" stroke-width="1.6">${rays2}</g>
  <circle r="12" fill="${M.d}" stroke="${M.i}" stroke-width="2.4"/>
  <g fill="#fffaf0" stroke="${M.d}" stroke-width=".7">${pearlsRing}</g>
  ${gem(u, c, 7, 7)}
  <g transform="translate(0 -27)"><path d="M-8 4L-9 -5L-4 -1L0 -7L4 -1L9 -5L8 4Z" fill="url(#${u}m)" stroke="${M.i}" stroke-width="2"/>
  <g fill="${c.base}" stroke="${c.ink}" stroke-width=".8"><circle cx="0" cy="1" r="1.6"/><circle cx="-9" cy="-5.5" r="1.2"/><circle cx="9" cy="-5.5" r="1.2"/><circle cx="0" cy="-7.5" r="1.2"/></g></g></g>
  ${sparks([[-24, -54, 0.7], [22, -84, 0.6], [24, -52, 0.5], [-22, -86, 0.45]])}`);
}

function dragonHeart(c, u) {
  const M = c.metal, [gd, gb] = split(glow(u, c.base, 0, -60, 34, 0.75));
  const wing = 'M-10 -6Q-22 -16 -30 -10Q-26 -8 -27 -4Q-22 -6 -21 -1Q-17 -4 -14 2Q-12 -2 -10 -2Z';
  return wrap(`${gd}${mg(u + 'm', M)}<radialGradient id="${u}g" cx=".5" cy=".55" r=".6"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${c.light}"/><stop offset=".75" stop-color="${c.base}"/><stop offset="1" stop-color="${c.dark}"/></radialGradient>`,
  `${gb}${chain(u, M, 17, -40, 42, 2.6)}
  <g transform="translate(0 -60)">
  <g fill="url(#${u}m)" stroke="${M.i}" stroke-width="2.2"><path d="${wing}"/><path d="${wing}" transform="scale(-1 1)"/></g>
  <path d="M-22 -9Q-18 -9 -14 -4M22 -9Q18 -9 14 -4" fill="none" stroke="${M.d}" stroke-width="1.1"/>
  <g transform="translate(0 2)" fill="url(#${u}g)" stroke="${c.ink}" stroke-width="2.6">${heart(0.9)}</g>
  <path d="M0 -3L-4 -6M0 -3L4 -6M0 -3V8" stroke="${c.light}" stroke-width="1" opacity=".7"/>
  <ellipse cx="-5" cy="-5" rx="2.4" ry="1.6" fill="#fff" transform="rotate(-30 -5 -5)"/>
  <g fill="url(#${u}m)" stroke="${M.i}" stroke-width="1.8">
  <path d="M-10 -9Q-14 -2 -9 6Q-10 0 -7 -6Z"/><path d="M10 -9Q14 -2 9 6Q10 0 7 -6Z"/><path d="M-4 9Q0 14 4 9L2 13Q0 15 -2 13Z"/>
  <path d="M-5 -12L0 -9L5 -12L3 -15H-3Z"/></g>
  ${ring(0, -17, M, 2.2)}</g>
  ${sparks([[-24, -76, 0.65], [24, -76, 0.65], [16, -40, 0.5], [-18, -42, 0.45]], '#fff', c.dark)}`);
}

function starNecklace(c, u) {
  const M = c.metal, [gd, gb] = split(glow(u, '#fff3a8', 0, -60, 34, 0.75));
  const small = [0.1, 0.24, 0.38, 0.62, 0.76, 0.9].map((t, i) => { const [x, y] = at(t, -38, 42); return `<use href="#${u}t" transform="translate(${x} ${y}) scale(${i % 2 ? 0.8 : 1})"/>`; }).join('');
  const dropsList = [[-7, -42], [0, -38], [7, -42]].map(([x, y], i) => `<path d="M${x} ${y - 9}V${y - 3}" stroke="${M.i}" stroke-width="1"/><ellipse cx="${x}" cy="${y}" rx="${i === 1 ? 3 : 2.4}" ry="${i === 1 ? 3.8 : 3}" fill="url(#${u}g)" stroke="${c.ink}" stroke-width="1.6"/><circle cx="${x - 1}" cy="${y - 1.4}" r=".9" fill="#fff"/>`).join('');
  return wrap(`${gd}${mg(u + 'm', M)}${gemDefs(u, c)}<path id="${u}t" d="${star(5, 0.45)}"/>`, `${gb}${chain(u, M, 21, -38, 42, 2.2)}
  <g fill="url(#${u}m)" stroke="${M.i}" stroke-width="1.6">${small}</g>
  ${dropsList}
  <g transform="translate(0 -62)">
  <path d="${star(18, 0.5)}" fill="url(#${u}m)" stroke="${M.i}" stroke-width="2.6"/>
  <path d="${star(12, 0.5)}" fill="none" stroke="${M.l}" stroke-width="1.2"/>
  ${gem(u, c, 6, 6)}</g>
  ${sparks([[-22, -82, 0.6], [22, -82, 0.6], [-20, -46, 0.75], [21, -50, 0.5], [0, -96, 0.4]])}`);
}

export const MODELS = [
  { name: 'Кулон-сердечко', gender: 'm', colors: [C.rose, C.red, C.sky, C.lavender, C.mint], draw: heartPendant },
  { name: 'Бусы', gender: 'pl', colors: [C.coral, C.mint, C.sky, C.mustard, C.lavender], draw: beadString },
  { name: 'Значок-лапка', gender: 'm', colors: [C.sky, C.rose, C.mint, C.mustard, C.navy], draw: pawBadge },
  { name: 'Медальон', gender: 'm', colors: [PGOLD, PSILVER, PBRONZE, PPINK, PDARK], draw: locket },

  { name: 'Подвеска-рыбка', gender: 'f', colors: [C.sky, C.coral, C.mint, C.mustard, C.lavender], draw: fishPendant },
  { name: 'Брошь-цветок', gender: 'f', colors: [C.rose, C.lavender, C.sky, C.white, C.coral], draw: flowerBrooch },
  { name: 'Ожерелье из ракушек', gender: 'n', colors: [C.coral, C.white, C.rose, C.sky, C.mint], draw: shellNecklace },
  { name: 'Кулон-луна', gender: 'm', colors: [C.mustard, C.silver, C.sky, C.lavender, C.navy], draw: moonPendant },

  { name: 'Брошь-бабочка', gender: 'f', colors: [C.sky, C.rose, C.mint, C.lavender, C.mustard], draw: butterfly },
  { name: 'Жемчуг', gender: 'm', colors: [
    PEARL('белый', 'белая', 'белое', 'белые', '#fbf7f0', '#ffffff', '#d9cfc2', '#6b6058'),
    PEARL('розовый', 'розовая', 'розовое', 'розовые', '#ffd6e2', '#fff4f8', '#e8a3b8', '#8a3a56'),
    PEARL('чёрный', 'чёрная', 'чёрное', 'чёрные', '#4a4458', '#9a90b0', '#2a2533', '#0d0b10'),
    PEARL('золотистый', 'золотистая', 'золотистое', 'золотистые', '#ffe6a8', '#fff8e0', '#e0b45a', '#7a5212'),
    PEARL('лавандовый', 'лавандовая', 'лавандовое', 'лавандовые', '#e2d4ff', '#f8f3ff', '#b49be0', '#4a3478'),
  ], draw: pearls },
  { name: 'Орден «Мур»', gender: 'm', colors: [C.red, C.navy, C.emerald, C.rose, C.lavender], draw: rosette },
  { name: 'Хрустальная капля', gender: 'f', colors: [C.sky, C.rose, C.lavender, C.mint, C.mustard], draw: crystalDrop },

  { name: 'Цепь с жетоном', gender: 'f', colors: [PGOLD, PSILVER, PBRONZE, PDARK, PPINK], draw: heavyChain },
  { name: 'Брошь со звездой', gender: 'f', colors: [C.navy, C.red, C.emerald, C.lavender, C.black], draw: starBrooch },
  { name: 'Камея', gender: 'f', colors: [C.rose, C.sky, C.mint, C.lavender, C.chocolate], draw: cameo },
  { name: 'Ключик', gender: 'm', colors: [C.rose, C.sky, C.mint, C.lavender, C.red], draw: keyPendant },

  { name: 'Колье с камнем', gender: 'n', colors: [RUBY, SAPPHIRE, EMERALD, AMETHYST, AMBER], draw: gemNecklace },
  { name: 'Колье-капельки', gender: 'n', colors: [EMERALD, RUBY, SAPPHIRE, AMETHYST, AQUA], draw: dropsNecklace },
  { name: 'Снежинка', gender: 'f', colors: [ICE, SAPPHIRE, AMETHYST, AQUA, RUBY], draw: snowflake },
  { name: 'Медаль чемпиона', gender: 'f', colors: [C.red, C.navy, C.emerald, C.lavender, C.sky], draw: championMedal },

  { name: 'Амулет-солнце', gender: 'm', colors: [RUBY, SAPPHIRE, EMERALD, AMBER, AQUA], draw: sunAmulet },
  { name: 'Королевский орден', gender: 'm', colors: [SAPPHIRE, RUBY, EMERALD, AMETHYST, { ...ICE, metal: GOLD, accent: GOLD.b, accentInk: GOLD.i }], draw: royalOrder },
  { name: 'Сердце дракона', gender: 'n', colors: [RUBY, EMERALD, AMETHYST, SAPPHIRE, AMBER], draw: dragonHeart },
  { name: 'Звёздное ожерелье', gender: 'n', colors: [SAPPHIRE, RUBY, EMERALD, AMETHYST, ICE], draw: starNecklace },
];
