// Костюмы (section `costumes`, slot body). 24 models: 01–04 for coins (30/60/100/180 🪙),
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
// Never remove or reorder models: the place in the list is the item id (w_costumes_01_1 … w_costumes_24_5).
// Look at it: `node scripts/wardrobe-preview.mjs costumes` → shots/wardrobe-costumes.png
//
// COORDINATES: body space. Origin is the floor under the middle of the cat, y grows down (up is
// negative). The torso (TORSO in kit.js, short coat) spans x ≈ -80…86, y ≈ -142…-6; the head hides
// everything above y ≈ -105 (the chin; a kitten's big head hides a bit more). Front legs stand at
// x ≈ ±24 from y ≈ -77 down to the floor and are drawn UNDER clothes: sleeves may cover them down to
// y ≈ -45, the paws must stay visible. The chest fluff (bib) is x ≈ -45…45, y ≈ -106…-30.
// The tail grows on the right (x 40…165). Stretches with the body: kitten…wise, sport, sleeping.
// Costumes and clothes share the slot body: putting on one takes off the other.
import { PALETTES as C, grad, rgrad, TORSO } from './kit.js';

// ---------- shared pieces ----------
const P = (m, f, n, pl, base, light, dark, ink, accent, accentInk, more = {}) =>
  ({ name: { m, f, n, pl }, base, light, dark, ink, accent, accentInk, ...more });
const r1 = (v) => Math.round(v * 10) / 10;
const BOX = 'M-110 -150H110V12H-110Z';
const GOLD = { base: '#ffc537', light: '#fff196', dark: '#d8931e', ink: '#7a4512' };
const SILVER = { base: '#c9ced8', light: '#f4f6fa', dark: '#9aa1ae', ink: '#4b5160' };
const legAt = (s, d) => `<path transform="translate(${24 * s} 0) scale(${s} 1)" d="${d}"/>`;
const HOLE = 'M-22 -47Q0 -51 21 -47L25 14H-25Z';
const HEM = 'M-21 -47Q0 -51 20 -47';

/**
 * A onesie: `inside` is painted over the whole torso (clip), the lower legs are cut out (mask) so the
 * paws stay visible, the outline and the leg hems are drawn on top. under / over: outside the torso.
 */
function suit(u, ink, inside, { defs = '', under = '', over = '', hem = ink, shine = .3 } = {}) {
  return `<defs>${defs}<clipPath id="${u}c"><path d="${TORSO}"/></clipPath>
  <mask id="${u}m"><path d="M-200 -200H200V30H-200Z" fill="#fff"/><g fill="#000">${legAt(-1, HOLE)}${legAt(1, HOLE)}</g></mask>
  <radialGradient id="${u}v" cx=".44" cy=".42" r=".62"><stop offset=".55" stop-color="#1a0f2a" stop-opacity="0"/><stop offset="1" stop-color="#1a0f2a" stop-opacity=".38"/></radialGradient></defs>
  <g mask="url(#${u}m)">${under}<g clip-path="url(#${u}c)">${inside}<path d="${BOX}" fill="url(#${u}v)"/>
  ${shine ? `<path d="M-58 -88Q-66 -64 -60 -40" fill="none" stroke="#fff" stroke-width="6" opacity="${shine}"/>` : ''}</g>
  <path d="${TORSO}" fill="none" stroke="${ink}" stroke-width="3.4"/></g>
  <g fill="none" stroke="${hem}" stroke-width="3">${legAt(-1, HEM)}${legAt(1, HEM)}</g>${over}`.replace(/\s*\n\s*/g, '');
}
/** Whole-torso fill with a vertical gradient. */
const coat = (u, a, b, c, id = 'g') => [grad(u + id, a, b, c), `<path d="${BOX}" fill="url(#${u}${id})"/>`];
/** Several sparkles in one path: list of [x, y, r]. */
const sparks = (list, f = '#fff7b8', s = '#d8931e') => `<path d="${list.map(([x, y, r]) => {
  const k = r1(r * .16);
  return `M${x} ${y - r}Q${r1(x + k)} ${r1(y - k)} ${x + r} ${y}Q${r1(x + k)} ${r1(y + k)} ${x} ${y + r}Q${r1(x - k)} ${r1(y + k)} ${x - r} ${y}Q${r1(x - k)} ${r1(y - k)} ${x} ${y - r}Z`;
}).join('')}" fill="${f}" stroke="${s}" stroke-width="1.4"/>`;
/** Faceted gem, r ≈ half width. */
const gem = (x, y, r, c, ink) => `<g transform="translate(${x} ${y})"><path d="M0 ${-r}L${r1(r * .95)} ${r1(-r * .25)}L0 ${r1(r * 1.15)}L${r1(-r * .95)} ${r1(-r * .25)}Z" fill="${c}" stroke="${ink}" stroke-width="2.2"/>
  <path d="M0 ${-r}L${r1(r * .95)} ${r1(-r * .25)}L0 ${r1(r * .1)}L${r1(-r * .95)} ${r1(-r * .25)}Z" fill="#fff" opacity=".4"/><circle cx="${r1(-r * .3)}" cy="${r1(-r * .45)}" r="${r1(Math.max(1.2, r * .16))}" fill="#fff"/></g>`;
/** Round glossy gem with its own gradient. */
const cab = (u, id, x, y, rx, ry, g) => [rgrad(u + id, g.light, g.base, g.dark),
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="url(#${u}${id})" stroke="${g.ink}" stroke-width="2.4"/><ellipse cx="${r1(x - rx * .35)}" cy="${r1(y - ry * .4)}" rx="${r1(rx * .28)}" ry="${r1(ry * .2)}" fill="#fff" opacity=".85"/>`];
/** A thick outline with a coloured stroke on top: ink, then colour. */
const trim = (d, ink, col, w = 6) => `<path d="${d}" fill="none" stroke="${ink}" stroke-width="${w + 3}"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${w}"/>`;
/** Soft glow that hugs the silhouette (legendary tiers). */
const aura = (col) => `<path d="${TORSO}" fill="none" stroke="${col}" stroke-width="22" opacity=".18"/><path d="${TORSO}" fill="none" stroke="${col}" stroke-width="11" opacity=".32"/>`;
const mirror = (s) => `<g transform="scale(-1 1)">${s}</g>`;
const both = (s) => s + mirror(s);

// ---------- 01–04: coins ----------

// Pumpkin: ribs and a leafy green collar.
function pumpkin(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  return suit(u, p.ink, `${f}<g fill="none" stroke="${p.dark}" stroke-width="4" opacity=".75">
    <path d="M-20 -116Q-36 -60 -22 -4M20 -116Q36 -60 22 -4M-52 -112Q-80 -60 -58 -6M52 -112Q82 -60 62 -6"/></g>
    <g fill="none" stroke="${p.light}" stroke-width="3" opacity=".6"><path d="M-6 -110Q-12 -70 -6 -30M-40 -104Q-54 -76 -48 -40"/></g>`, {
    defs: g,
    over: `<path d="M-48 -106Q-40 -86 -24 -96Q-14 -80 0 -93Q14 -80 24 -96Q40 -86 48 -106Z" fill="#6cc04a" stroke="#2c6a22" stroke-width="3"/>
    <path d="M-24 -96Q-20 -102 -14 -100M24 -96Q20 -102 14 -100" fill="none" stroke="#2c6a22" stroke-width="2"/>
    <path d="M30 -94Q44 -84 38 -74Q32 -68 38 -62" fill="none" stroke="#2c6a22" stroke-width="2.6"/>`,
  });
}

// Snowman: a white suit, two coal buttons and a scarf of the palette colour.
function snowman(p, u) {
  const [g, f] = coat(u, '#ffffff', '#f4f1ee', '#cfc8c2');
  return suit(u, '#6b6058', `${f}<path d="M-90 -50Q0 -36 90 -50" fill="none" stroke="#c9c0b8" stroke-width="3"/>
    <g fill="#e8f2ff" opacity=".9"><circle cx="-50" cy="-80" r="2.5"/><circle cx="52" cy="-30" r="2.5"/><circle cx="56" cy="-74" r="2"/><circle cx="-60" cy="-26" r="2"/></g>`, {
    defs: g, shine: 0,
    over: `<g fill="#3a3542" stroke="#0d0b10" stroke-width="1.5"><circle cx="5" cy="-72" r="5.5"/><circle cx="5" cy="-54" r="5.5"/></g>
    <g fill="#fff" opacity=".7"><circle cx="3" cy="-74" r="1.6"/><circle cx="3" cy="-56" r="1.6"/></g>
    <path d="M-34 -96L-46 -56L-26 -54L-18 -92Z" fill="${p.dark}" stroke="${p.ink}" stroke-width="3"/>
    <path d="M-44 -62L-27 -60M-41 -72L-24 -70" stroke="${p.light}" stroke-width="3"/>
    <path d="M-45 -55L-46 -48M-39 -54L-40 -47M-32 -54L-32 -47" stroke="${p.ink}" stroke-width="2.4"/>
    <path d="M-54 -108Q0 -86 54 -108L56 -96Q0 -70 -56 -96Z" fill="${p.base}" stroke="${p.ink}" stroke-width="3"/>
    <path d="M-22 -96L-26 -86M0 -93L0 -82M22 -96L26 -86" stroke="${p.light}" stroke-width="4"/>`,
  });
}

// Frog: a light belly and a few spots.
function frog(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  return suit(u, p.ink, `${f}<ellipse cx="0" cy="-62" rx="42" ry="40" fill="${p.light}"/>
    <path d="M-30 -62Q0 -52 30 -62M-34 -78Q0 -68 34 -78" fill="none" stroke="${p.base}" stroke-width="2" opacity=".6"/>
    <g fill="${p.dark}" opacity=".7"><circle cx="-62" cy="-72" r="7"/><circle cx="-58" cy="-44" r="5"/><circle cx="64" cy="-64" r="7"/><circle cx="60" cy="-36" r="4.5"/><circle cx="-48" cy="-96" r="4"/></g>`, {
    defs: g,
    over: `<path d="M-20 -98Q0 -88 20 -98" fill="none" stroke="${p.ink}" stroke-width="2.6"/>`,
  });
}

// Penguin: dark suit, white belly, little flippers.
function penguin(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const flip = `<path d="M-56 -98Q-90 -74 -88 -38Q-74 -44 -62 -60Z" fill="${p.dark}" stroke="${p.ink}" stroke-width="3"/>`;
  return suit(u, p.ink, `${f}<path d="M-40 -112Q-52 -54 -30 -10Q0 -2 32 -10Q54 -54 40 -112Z" fill="#fbf8f3"/>
    <path d="M-30 -86Q-38 -54 -24 -24" fill="none" stroke="#e0d8d0" stroke-width="4"/>`, {
    defs: g, shine: .22,
    over: both(flip) + `<path d="M-8 -98L8 -98L4 -90Q0 -88 -4 -90Z" fill="#ff9a3c" stroke="#7a3510" stroke-width="2"/>`,
  });
}

// ---------- 05–08: ★5, a pattern or a cute detail ----------

// Bee: stripes, a fuzzy collar and two little wings.
function bee(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const stripes = [-92, -66, -40, -14].map((y) => `<path d="M-100 ${y}Q0 ${y + 8} 100 ${y}V${y + 12}Q0 ${y + 20} -100 ${y + 12}Z"/>`).join('');
  const wing = `<g transform="rotate(-28 -74 -90)"><ellipse cx="-90" cy="-90" rx="20" ry="11" fill="#eaf7ff" fill-opacity=".8" stroke="#5a7fa0" stroke-width="2.4"/>
    <ellipse cx="-84" cy="-74" rx="13" ry="8" fill="#eaf7ff" fill-opacity=".8" stroke="#5a7fa0" stroke-width="2.4"/><path d="M-102 -92Q-90 -96 -78 -90" stroke="#fff" stroke-width="2.4" fill="none"/></g>`;
  return suit(u, p.ink, `${f}<g fill="${p.ink}" opacity=".88">${stripes}</g>`, {
    defs: g, under: both(wing),
    over: `<path d="M-50 -104Q0 -86 50 -104" fill="none" stroke="${p.ink}" stroke-width="14" stroke-linecap="round"/>
    <path d="M-50 -104Q0 -86 50 -104" fill="none" stroke="${p.light}" stroke-width="9" stroke-dasharray=".1 7"/>`,
  });
}

// Ladybug: a shell with a seam and black dots.
function ladybug(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const dots = [[-38, -84, 9], [40, -82, 9], [-58, -54, 8], [60, -50, 8], [-24, -60, 6], [26, -58, 6], [-50, -24, 6], [54, -22, 6]];
  return suit(u, p.ink, `${f}<g fill="#2b2230">${dots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
    <g fill="#fff" opacity=".5">${dots.map(([x, y, r]) => `<circle cx="${r1(x - r * .35)}" cy="${r1(y - r * .4)}" r="${r1(r * .25)}"/>`).join('')}</g>
    <path d="M0 -116V-48" stroke="#2b2230" stroke-width="4"/>`, {
    defs: g, shine: .4,
    over: `<path d="M-46 -106Q0 -82 46 -106Q30 -92 0 -90Q-30 -92 -46 -106Z" fill="#2b2230" stroke="#0d0b10" stroke-width="2.5"/>`,
  });
}

// Sailor: a striped top, a sailor collar with piping and a knot, plain trousers.
function sailor(p, u) {
  const [g, f] = coat(u, '#ffffff', '#f6f2ec', '#d6cfc6');
  const [g2] = coat(u, p.light, p.base, p.dark, 't');
  const stripes = [-96, -84, -72, -60].map((y) => `<path d="M-100 ${y}H100" />`).join('');
  return suit(u, p.ink, `${f}<g stroke="${p.base}" stroke-width="5">${stripes}</g>
    <path d="M-110 -52Q0 -40 110 -52V12H-110Z" fill="url(#${u}t)"/><path d="M-110 -52Q0 -40 110 -52" fill="none" stroke="${p.ink}" stroke-width="3"/>
    <g fill="#fff7d6" stroke="${p.ink}" stroke-width="1.5"><circle cx="-14" cy="-36" r="3.4"/><circle cx="14" cy="-36" r="3.4"/></g>`, {
    defs: g + g2,
    over: `<path d="M-52 -108L-44 -80L0 -66L44 -80L52 -108L18 -106L0 -78L-18 -106Z" fill="${p.base}" stroke="${p.ink}" stroke-width="3"/>
    <path d="M-44 -102L-39 -84L0 -72L39 -84L44 -102" fill="none" stroke="#fff" stroke-width="2.4"/>
    <path d="M-9 -80H9L13 -62L0 -68L-13 -62Z" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.4"/><circle cx="0" cy="-79" r="5" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.4"/>`,
  });
}

// Fox: a white bib and a pocket with a paw print.
function fox(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  return suit(u, p.ink, `${f}<path d="M-38 -112Q-34 -72 -20 -50L-12 -58L-4 -40L4 -54L12 -42L20 -56Q34 -72 38 -112Z" fill="#fffaf3"/>
    <path d="M-24 -84Q-20 -66 -12 -58" fill="none" stroke="#e8ddd0" stroke-width="3"/>
    <path d="M-100 -24L-76 -34L-70 -22L-58 -32L-50 -18L-40 -26L-34 -6H-100Z" fill="${p.dark}"/>`, {
    defs: g,
    over: `<rect x="38" y="-74" width="26" height="24" rx="6" fill="${p.dark}" stroke="${p.ink}" stroke-width="2.6"/>
    <path d="M40 -67H62" stroke="${p.ink}" stroke-width="2" stroke-dasharray="3 3"/>
    <g fill="#fffaf3"><ellipse cx="51" cy="-56" rx="5" ry="4"/><circle cx="45" cy="-62" r="2.2"/><circle cx="51" cy="-64" r="2.2"/><circle cx="57" cy="-62" r="2.2"/></g>`,
  });
}

// ---------- 09–12: ★15, two-tone, richer shapes ----------

// Dinosaur: belly plates, spikes along both sides, spots.
function dino(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const plates = [-104, -88, -72, -56].map((y, i) => `<rect x="${-26 + i * 2}" y="${y}" width="${52 - i * 4}" height="14" rx="7"/>`).join('');
  const spikes = (pts) => pts.map(([x, y, a]) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M-8 0L0 -16L8 0Z"/>`).join('');
  return suit(u, p.ink, `${f}<g fill="${p.light}" stroke="${p.dark}" stroke-width="2.4">${plates}</g>
    <g fill="${p.dark}" opacity=".6"><circle cx="-56" cy="-70" r="6"/><circle cx="-44" cy="-52" r="4"/><circle cx="58" cy="-80" r="5"/><circle cx="62" cy="-40" r="6"/><circle cx="-62" cy="-26" r="4"/></g>`, {
    defs: g,
    under: `<g fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.6">${spikes([[-58, -94, -62], [-66, -72, -72], [-72, -50, -84], [-74, -28, -96]])}${spikes([[60, -96, 58], [68, -74, 70], [74, -52, 84]])}</g>`,
  });
}

// Pirate: striped shirt, an open vest with gold buttons, a sash and a buckle.
function pirate(p, u) {
  const [g, f] = coat(u, '#ffffff', '#f6f2ec', '#d6cfc6');
  const [g2] = coat(u, p.light, p.base, p.dark, 'k');
  const vest = `<path d="M-110 -150H-22Q-34 -100 -28 -56L-30 -6H-110Z" fill="url(#${u}k)" stroke="${p.ink}" stroke-width="3"/>`;
  return suit(u, p.ink, `${f}<g stroke="#e8434f" stroke-width="6">${[-100, -86, -72, -58].map((y) => `<path d="M-40 ${y}H40"/>`).join('')}</g>
    ${vest}${mirror(vest)}
    <path d="M-110 -56Q0 -42 110 -56V-40Q0 -26 -110 -40Z" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.6"/>
    <path d="M-110 -48Q0 -36 110 -48" fill="none" stroke="${p.accentInk}" stroke-width="1.6" opacity=".5"/>`, {
    defs: g + g2,
    over: `<rect x="-11" y="-55" width="22" height="18" rx="3" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.6"/><rect x="-5" y="-50" width="10" height="8" fill="${p.accent}" stroke="${GOLD.ink}" stroke-width="1.6"/>
    <g fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.8"><circle cx="-32" cy="-88" r="3.6"/><circle cx="-33" cy="-72" r="3.6"/><circle cx="32" cy="-88" r="3.6"/><circle cx="33" cy="-72" r="3.6"/></g>
    <path d="M-10 -104L0 -88L10 -104M-6 -98H6M-4 -93H4" fill="none" stroke="#6b6058" stroke-width="2"/>`,
  });
}

// Cowboy: a plaid shirt, a fringed leather vest, a sheriff star and a neckerchief.
function cowboy(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const L = C.chocolate;
  const [g2] = coat(u, L.light, L.base, L.dark, 'k');
  const plaid = [-60, -30, 0, 30, 60].map((x) => `<path d="M${x} -120V0"/>`).join('') + [-96, -66, -36].map((y) => `<path d="M-100 ${y}H100"/>`).join('');
  const vest = `<path d="M-110 -150H-24Q-30 -96 -22 -56L-56 -42L-110 -40Z" fill="url(#${u}k)" stroke="${L.ink}" stroke-width="3"/>
    <path d="M-22 -56L-56 -42" stroke="${L.light}" stroke-width="5" stroke-dasharray="2 4"/>`;
  return suit(u, p.ink, `${f}<g stroke="${p.dark}" stroke-width="8" opacity=".45">${plaid}</g>
    <g stroke="${p.light}" stroke-width="2" opacity=".7">${plaid}</g>${vest}${mirror(vest)}
    <path d="M-110 -34Q0 -24 110 -34V-24Q0 -14 -110 -24Z" fill="${L.dark}"/>`, {
    defs: g + g2,
    over: `<path d="M-42 -106L0 -70L42 -106Q0 -92 -42 -106Z" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.6"/>
    <g fill="${p.accentInk}" opacity=".6"><circle cx="-14" cy="-92" r="1.8"/><circle cx="6" cy="-88" r="1.8"/><circle cx="-2" cy="-80" r="1.8"/><circle cx="18" cy="-96" r="1.8"/></g>
    <path transform="translate(-50 -72)" d="M0 -11L3 -4L11 -3L5 2L7 10L0 6L-7 10L-5 2L-11 -3L-3 -4Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.2"/>
    <circle cx="-50" cy="-71" r="2.4" fill="${GOLD.light}"/>`,
  });
}

// Astronaut: a white suit with coloured side panels, a chest control box and a hose.
function astronaut(p, u) {
  const [g, f] = coat(u, '#ffffff', '#eef0f4', '#c4c9d4');
  const side = `<path d="M-110 -150H-50Q-60 -80 -48 -6H-110Z" fill="${p.base}" stroke="${p.ink}" stroke-width="2.6"/>`;
  return suit(u, '#4b5160', `${f}${side}${mirror(side)}
    <path d="M-110 -52Q0 -40 110 -52V-42Q0 -30 -110 -42Z" fill="${p.dark}"/>
    <g fill="none" stroke="#b8bfcc" stroke-width="2"><path d="M-40 -60Q-44 -40 -40 -20M40 -60Q44 -40 40 -20"/></g>`, {
    defs: g,
    over: `<rect x="-24" y="-98" width="48" height="32" rx="6" fill="#e6e9f0" stroke="#4b5160" stroke-width="2.8"/>
    <rect x="-18" y="-93" width="20" height="10" rx="2" fill="${p.light}" stroke="${p.ink}" stroke-width="1.6"/>
    <circle cx="12" cy="-88" r="4" fill="#e8434f" stroke="#5e0f18" stroke-width="1.5"/><circle cx="-12" cy="-74" r="3.4" fill="#ffd25e" stroke="#8f5a12" stroke-width="1.5"/>
    <circle cx="0" cy="-74" r="3.4" fill="#5ad1a0" stroke="#1d5a4c" stroke-width="1.5"/><circle cx="12" cy="-74" r="3.4" fill="${p.base}" stroke="${p.ink}" stroke-width="1.5"/>
    <path d="M-24 -80Q-38 -76 -40 -58" fill="none" stroke="#4b5160" stroke-width="8"/><path d="M-24 -80Q-38 -76 -40 -58" fill="none" stroke="#c9ced8" stroke-width="5" stroke-dasharray="3 2"/>
    <circle cx="44" cy="-84" r="9" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.4"/>
    <path transform="translate(44 -84) scale(.5)" d="M0 -11L3 -4L11 -3L5 2L7 10L0 6L-7 10L-5 2L-11 -3L-3 -4Z" fill="#fff"/>`,
  });
}

// ---------- 13–16: ★29, special materials ----------

// Knight: polished plate armour with rivets and a tabard with a golden paw.
function knight(p, u) {
  const [g, f] = coat(u, '#ffffff', '#c3c9d4', '#7d8494');
  const [g2] = coat(u, p.light, p.base, p.dark, 't');
  const lames = [-58, -38, -18].map((y) => `<path d="M-110 ${y}Q0 ${y + 12} 110 ${y}"/>`).join('');
  const rivets = [[-52, -88], [-60, -68], [-66, -48], [54, -88], [62, -68], [68, -48]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6"/>`).join('');
  return suit(u, '#3b404c', `${f}<g fill="none" stroke="#4b5160" stroke-width="2.4">${lames}</g>
    <g fill="none" stroke="#fff" stroke-width="2" opacity=".7">${lames.replaceAll('Q0', 'Q0')}</g>
    <g fill="#f4f6fa" stroke="#4b5160" stroke-width="1.4">${rivets}</g>
    <path d="M-70 -100Q-80 -60 -74 -20M66 -100Q78 -60 72 -20" fill="none" stroke="#fff" stroke-width="5" opacity=".55"/>`, {
    defs: g + g2, shine: .6,
    over: `<path d="M-28 -110H28L25 -30L0 -18L-25 -30Z" fill="url(#${u}t)" stroke="${p.ink}" stroke-width="3"/>
    <path d="M-21 -106H21L19 -34L0 -25L-19 -34Z" fill="none" stroke="${GOLD.base}" stroke-width="2.6"/>
    <g fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.8"><ellipse cx="0" cy="-60" rx="9" ry="7.5"/><circle cx="-9" cy="-72" r="3.6"/><circle cx="0" cy="-76" r="3.6"/><circle cx="9" cy="-72" r="3.6"/></g>
    <path d="M-10 -56Q-4 -64 2 -64" fill="none" stroke="${GOLD.light}" stroke-width="2"/>`,
  });
}

// Superhero: a satin suit, a flowing cape at the sides, a gold belt and a shield with a paw.
function hero(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const [g2] = coat(u, p.cl, p.cb, p.cd, 'k');
  const cape = `<path d="M-46 -108Q-92 -84 -104 -8Q-90 -16 -82 -6Q-74 -14 -64 -6L-60 -60Z" fill="url(#${u}k)" stroke="${p.ci}" stroke-width="3"/>
    <path d="M-60 -92Q-82 -60 -88 -20" fill="none" stroke="#fff" stroke-width="3" opacity=".35"/>`;
  return suit(u, p.ink, `${f}<path d="M-40 -100Q-58 -60 -44 -20M44 -100Q60 -60 48 -20" fill="none" stroke="#fff" stroke-width="4" opacity=".35"/>
    <path d="M-110 -50Q0 -38 110 -50V-40Q0 -28 -110 -40Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.4"/>`, {
    defs: g + g2, shine: .5, under: cape + `<path d="M50 -106Q86 -86 96 -40Q86 -42 78 -34L64 -70Z" fill="url(#${u}k)" stroke="${p.ci}" stroke-width="3"/>`,
    over: `<path d="M0 -100L22 -92Q22 -66 0 -54Q-22 -66 -22 -92Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="3"/>
    <path d="M0 -95L16 -89Q16 -69 0 -60Q-16 -69 -16 -89Z" fill="${p.cb}" stroke="${GOLD.ink}" stroke-width="1.5"/>
    <g fill="${GOLD.light}"><ellipse cx="0" cy="-70" rx="6" ry="5"/><circle cx="-6" cy="-79" r="2.6"/><circle cx="0" cy="-82" r="2.6"/><circle cx="6" cy="-79" r="2.6"/></g>
    <rect x="-9" y="-50" width="18" height="12" rx="3" fill="${GOLD.light}" stroke="${GOLD.ink}" stroke-width="2.2"/>`,
  });
}

// Prince: a satin coat with gold braid, double buttons, epaulettes and ermine trim.
function prince(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const rows = [-90, -74, -58];
  const ermine = (y, h) => `<path d="M-110 ${y}H110V${y + h}H-110Z" fill="#fbf8f4"/><g fill="#2b2230">${[-60, -36, -12, 12, 36, 60].map((x, i) => `<path d="M${x} ${y + 3 + (i % 2) * 4}l-2 6h4z"/>`).join('')}</g>`;
  const epaulette = `<path d="M-74 -98Q-60 -108 -44 -100L-48 -92H-72Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.4"/><path d="M-70 -92V-84M-64 -92V-82M-58 -92V-82M-52 -92V-84" stroke="${GOLD.dark}" stroke-width="2.4"/>`;
  return suit(u, p.ink, `${f}<g stroke="${GOLD.ink}" stroke-width="5.5">${rows.map((y) => `<path d="M-15 ${y}H15"/>`).join('')}</g>
    <g stroke="${GOLD.base}" stroke-width="3">${rows.map((y) => `<path d="M-15 ${y}H15"/>`).join('')}</g>
    <path d="M-110 -150H110V-102H-110Z" fill="none"/>${ermine(-22, 16)}
    <path d="M-110 -22H110" stroke="${GOLD.base}" stroke-width="3"/>`, {
    defs: g, shine: .5, under: both(epaulette),
    over: `<g fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.8">${rows.map((y) => `<circle cx="-17" cy="${y}" r="3.8"/><circle cx="17" cy="${y}" r="3.8"/>`).join('')}</g>
    <g fill="#fff" opacity=".8">${rows.map((y) => `<circle cx="-18" cy="${y - 1}" r="1.2"/><circle cx="16" cy="${y - 1}" r="1.2"/>`).join('')}</g>
    <path d="M-50 -106Q0 -88 50 -106L46 -96Q0 -80 -46 -96Z" fill="#fbf8f4" stroke="#8a8078" stroke-width="2.4"/>
    <g fill="#2b2230"><path d="M-26 -96l-2 6h4zM0 -92l-2 6h4zM26 -96l-2 6h4z"/></g>`,
  });
}

// Frost coat: a satin coat with silver snowflakes and thick white fur trim.
function frost(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const fl = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -10V10M-8.7 -5L8.7 5M-8.7 5L8.7 -5M-3 -8L0 -5L3 -8M-3 8L0 5L3 8"/></g>`;
  const fur = 'M-12 -112Q-18 -104 -12 -96Q-18 -86 -12 -78Q-18 -68 -12 -60Q-18 -50 -12 -42L12 -42Q18 -50 12 -60Q18 -68 12 -78Q18 -86 12 -96Q18 -104 12 -112Z';
  const hem = 'M-110 -24Q-96 -32 -84 -24Q-72 -32 -60 -24Q-48 -32 -36 -24Q-24 -32 -12 -24Q0 -32 12 -24Q24 -32 36 -24Q48 -32 60 -24Q72 -32 84 -24Q96 -32 110 -24V12H-110Z';
  return suit(u, p.ink, `${f}<g fill="none" stroke="#fff" stroke-width="2" opacity=".85">${fl(-48, -82, 1)}${fl(50, -70, 1.1)}${fl(-56, -46, .7)}${fl(38, -40, .7)}</g>
    <path d="${hem}" fill="#fbfbff"/><path d="M-110 -14Q0 -4 110 -14" fill="none" stroke="#d8e4f4" stroke-width="5"/>`, {
    defs: g, shine: .55,
    over: `<path d="${fur}" fill="#fbfbff" stroke="#8aa0bc" stroke-width="2.4"/><path d="M-4 -104Q-8 -80 -4 -50" fill="none" stroke="#d8e4f4" stroke-width="4"/>
    <path d="M-54 -108Q0 -84 54 -108Q48 -96 38 -98Q30 -86 18 -92Q8 -80 0 -88Q-8 -80 -18 -92Q-30 -86 -38 -98Q-48 -96 -54 -108Z" fill="#fbfbff" stroke="#8aa0bc" stroke-width="2.4"/>
    <circle cx="0" cy="-66" r="4" fill="${SILVER.light}" stroke="${SILVER.ink}" stroke-width="1.6"/>`,
  });
}

// ---------- 17–20: ★59, festive and fairy-tale, gems and gold ----------

// Fairy: see-through wings, a satin bodice, a petal skirt, a gem at the neckline, sparkles.
function fairy(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const wing = `<path d="M-52 -96C-104 -150 -146 -96 -76 -74Z" fill="url(#${u}w)" stroke="${p.dark}" stroke-width="2.6"/>
    <path d="M-60 -70C-120 -70 -112 -18 -66 -40Z" fill="url(#${u}w)" stroke="${p.dark}" stroke-width="2.6"/>
    <path d="M-62 -88Q-90 -108 -110 -110M-66 -62Q-88 -58 -100 -44" fill="none" stroke="${GOLD.base}" stroke-width="1.8"/>`;
  const petals = [-80, -50, -20, 10, 40, 70].map((x, i) => `<path d="M${x - 20} -54Q${x} ${-46} ${x + 20} -54Q${x + 22} -10 ${x} 0Q${x - 22} -10 ${x - 20} -54Z" fill="${i % 2 ? p.light : p.base}" stroke="${p.dark}" stroke-width="2"/>`).join('');
  return suit(u, p.ink, `${f}${petals}<path d="M-60 -84Q-30 -96 -10 -86" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/>
    ${trim('M-110 -56Q0 -44 110 -56', GOLD.ink, GOLD.base, 4)}`, {
    defs: g + rgrad(u + 'w', '#ffffff', p.light, p.base), shine: .45,
    under: `<g opacity=".85">${both(wing)}</g>`,
    over: `${gem(0, -50, 6, p.accent, p.accentInk)}
    <path d="M-40 -104Q0 -84 40 -104" fill="none" stroke="${GOLD.base}" stroke-width="3"/>${gem(0, -93, 7, '#e8f8ff', '#5a8aa8')}
    ${sparks([[-96, -40, 7], [100, -100, 6]])}${sparks([[-36, -72, 5], [42, -86, 4], [30, -30, 4]], '#fff', p.dark)}`,
  });
}

// Wizard: a deep robe with gold stars and moons, a gold-trimmed opening and a gem clasp.
function wizard(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const moon = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M4 -9A9 9 0 1 0 4 9A7 7 0 1 1 4 -9Z"/>`;
  const star = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -10L2.6 -3.2L10 -3L4.2 1.6L6.2 9L0 4.8L-6.2 9L-4.2 1.6L-10 -3L-2.6 -3.2Z"/>`;
  return suit(u, p.ink, `${f}<g fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.4">${star(-48, -84, .8)}${moon(-60, -52, .9)}${star(-40, -30, .6)}${moon(52, -82, .8)}${star(58, -54, .9)}${star(44, -26, .55)}</g>
    <g fill="${GOLD.light}">${[[-28, -96], [-64, -70], [66, -96], [30, -50], [-26, -48], [68, -34]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8"/>`).join('')}</g>
    <path d="M-14 -112L-18 -4H18L14 -112Z" fill="${p.dark}"/>
    ${trim('M-14 -112L-18 -4M14 -112L18 -4', GOLD.ink, GOLD.base, 4)}`, {
    defs: g, shine: .35,
    over: `<path d="M-46 -104Q0 -88 46 -104" fill="none" stroke="${GOLD.ink}" stroke-width="8"/><path d="M-46 -104Q0 -88 46 -104" fill="none" stroke="${GOLD.base}" stroke-width="5"/>
    <circle cx="0" cy="-94" r="10" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.4"/>${gem(0, -95, 6, p.accent, p.accentInk)}
    ${sparks([[-94, -72, 7], [98, -28, 6], [-88, -16, 4.5]])}`,
  });
}

// Princess: a laced gold bodice, a necklace of gems, a puffy skirt with gold scallops.
function princess(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const sc = [-90, -66, -42, -18, 6, 30, 54, 78].map((x) => `<path d="M${x - 12} -22Q${x} -8 ${x + 12} -22"/>`).join('');
  return suit(u, p.ink, `${f}<path d="M-110 -60Q-20 -64 0 -46Q20 -64 110 -60V12H-110Z" fill="${p.light}"/>
    <g fill="none" stroke="${p.base}" stroke-width="3" opacity=".7"><path d="M-70 -50Q-80 -26 -74 -4M-36 -46Q-40 -24 -34 -4M36 -46Q40 -24 34 -4M70 -50Q80 -26 74 -4"/></g>
    <g fill="none" stroke="${GOLD.ink}" stroke-width="5">${sc}</g><g fill="none" stroke="${GOLD.base}" stroke-width="3">${sc}</g>
    <g fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.2">${[-66, -18, 30, 78].map((x) => `<circle cx="${x}" cy="-12" r="3"/>`).join('')}</g>
    ${trim('M-110 -60Q-20 -64 0 -46Q20 -64 110 -60', GOLD.ink, GOLD.base, 3.5)}
    <path d="M-12 -96L12 -82M12 -96L-12 -82M-12 -82L12 -68M12 -82L-12 -68M-12 -68L8 -56M12 -68L-8 -56" fill="none" stroke="${GOLD.base}" stroke-width="2.4"/>`, {
    defs: g, shine: .5,
    under: both(`<ellipse cx="-62" cy="-92" rx="18" ry="14" fill="${p.light}" stroke="${p.ink}" stroke-width="2.8"/><path d="M-74 -96Q-62 -84 -48 -92" fill="none" stroke="${p.base}" stroke-width="2.4"/><path d="M-70 -80Q-58 -76 -46 -82" fill="none" stroke="${GOLD.base}" stroke-width="3"/>`),
    over: `<path d="M-40 -104Q0 -80 40 -104" fill="none" stroke="${GOLD.ink}" stroke-width="5"/><path d="M-40 -104Q0 -80 40 -104" fill="none" stroke="${GOLD.base}" stroke-width="3"/>
    ${gem(-22, -94, 4.5, p.accent, p.accentInk)}${gem(22, -94, 4.5, p.accent, p.accentInk)}${gem(0, -88, 7.5, '#e8f8ff', '#5a8aa8')}${gem(0, -46, 5, p.accent, p.accentInk)}
    ${sparks([[-90, -86, 6], [96, -64, 5]])}${sparks([[-50, -34, 4], [56, -30, 4]], '#fff', p.dark)}`,
  });
}

// Mermaid: shimmering scales, a shell top, a string of pearls and a gold starfish.
function mermaid(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const shell = `<g transform="translate(-17 -88)"><path d="M-15 6Q-16 -12 0 -14Q16 -12 15 6Q0 10 -15 6Z" fill="${p.sl}" stroke="${p.si}" stroke-width="2.4"/>
    <path d="M0 -12V7M-8 -9L-7 7M8 -9L7 7" fill="none" stroke="${p.si}" stroke-width="1.6"/><circle cx="-6" cy="-6" r="2" fill="#fff"/></g>`;
  return suit(u, p.ink, `${f}<path d="${BOX}" fill="url(#${u}s)"/>
    <path d="M-110 -150H110V12H-110Z" fill="url(#${u}i)" opacity=".5"/>`, {
    defs: g + `<pattern id="${u}s" width="16" height="12" patternUnits="userSpaceOnUse" patternTransform="translate(0 -4)">
      <path d="M0 0Q8 14 16 0M-8 6Q0 20 8 6M8 6Q16 20 24 6" fill="none" stroke="${p.dark}" stroke-width="1.8"/><path d="M3 2Q8 8 13 2" fill="none" stroke="#fff" stroke-width="1.4" opacity=".6"/></pattern>
      <linearGradient id="${u}i" x1="0" y1="0" x2="1" y2="1"><stop offset=".2" stop-color="${p.light}" stop-opacity="0"/><stop offset=".5" stop-color="#ffffff" stop-opacity=".7"/><stop offset=".8" stop-color="${p.accent}" stop-opacity=".5"/></linearGradient>`,
    shine: .5,
    over: `${shell}${mirror(shell)}
    <path d="M-48 -70Q0 -48 48 -70" fill="none" stroke="#c9c0d8" stroke-width="1.4"/>
    <g fill="#fffaf3" stroke="#9a8fa8" stroke-width="1.2">${[-42, -30, -18, -6, 6, 18, 30, 42].map((x) => `<circle cx="${x}" cy="${r1(-70 + 22 * (1 - (x / 48) ** 2))}" r="3.6"/>`).join('')}</g>
    <path transform="translate(48 -40) rotate(12)" d="M0 -12L3.5 -4L12 -3.5L5.5 2.5L7.5 11L0 6.5L-7.5 11L-5.5 2.5L-12 -3.5L-3.5 -4Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2"/>
    ${gem(0, -60, 5, p.accent, p.accentInk)}${sparks([[-92, -60, 6], [98, -94, 5], [-40, -30, 4]], '#fff', p.dark)}`,
  });
}

// ---------- 21–24: ★99, legendary ----------

// Dragon: shimmering scales, golden belly plates and spikes, little wings, a big glowing gem.
function dragon(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const M = p.metal;
  const plates = [-100, -84, -68, -52].map((y, i) => `<path d="M${-28 + i * 2} ${y}Q0 ${y + 8} ${28 - i * 2} ${y}V${y + 13}Q0 ${y + 21} ${-28 + i * 2} ${y + 13}Z"/>`).join('');
  const wing = `<path d="M-54 -96Q-104 -122 -128 -92Q-114 -90 -110 -78Q-98 -82 -92 -68Q-80 -74 -70 -62Z" fill="${p.dark}" stroke="${p.ink}" stroke-width="2.8"/>
    <path d="M-60 -90L-110 -94M-64 -80L-108 -80M-66 -70L-92 -68" fill="none" stroke="${M.base}" stroke-width="2.4"/><path d="M-62 -94Q-96 -110 -124 -94" fill="none" stroke="${p.light}" stroke-width="2" opacity=".6"/>`;
  const spikes = (pts) => pts.map(([x, y, a]) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M-7 0Q-2 -6 0 -17Q2 -6 7 0Z"/>`).join('');
  return suit(u, p.ink, `${f}<path d="${BOX}" fill="url(#${u}s)"/>
    <g fill="${M.base}" stroke="${M.ink}" stroke-width="2.2">${plates}</g><g fill="none" stroke="${M.light}" stroke-width="2">${[-97, -81, -65, -49].map((y) => `<path d="M-18 ${y}Q0 ${y + 6} 18 ${y}"/>`).join('')}</g>`, {
    defs: g + cab(u, 'j', 0, 0, 0, 0, p.gem)[0] + `<pattern id="${u}s" width="14" height="11" patternUnits="userSpaceOnUse"><path d="M0 0Q7 12 14 0M-7 5.5Q0 17 7 5.5M7 5.5Q14 17 21 5.5" fill="none" stroke="${p.ink}" stroke-width="1.6" opacity=".5"/></pattern>
      <radialGradient id="${u}h"><stop offset=".3" stop-color="${p.gem.light}" stop-opacity=".9"/><stop offset="1" stop-color="${p.gem.base}" stop-opacity="0"/></radialGradient>`,
    shine: .45,
    under: aura(p.gem.base) + both(wing) + `<g fill="${M.base}" stroke="${M.ink}" stroke-width="2.4">${spikes([[-58, -94, -60], [-66, -72, -72], [-72, -50, -84], [-74, -28, -96], [60, -96, 58], [68, -74, 70], [74, -52, 84]])}</g>`,
    over: `<circle cx="0" cy="-82" r="24" fill="url(#${u}h)"/><circle cx="0" cy="-82" r="13" fill="${M.base}" stroke="${M.ink}" stroke-width="2.6"/>
    ${cab(u, 'j', 0, -82, 9, 9.5, p.gem)[1]}
    ${sparks([[-94, -50, 8], [98, -104, 7], [-104, -110, 5]], M.light, M.ink)}${sparks([[26, -100, 5], [-26, -36, 4.5]], '#fff', p.gem.base)}`,
  });
}

// Phoenix: layered flame feathers, fanned wings of fire, a golden sun with a gem, a burning glow.
function phoenix(p, u) {
  const [g, f] = coat(u, p.accent, p.base, p.dark);
  const row = (y, h, fill, k, off) => `<path d="${Array.from({ length: k }, (_, i) => {
    const x = r1(-110 + off + i * (220 / (k - 1))), w = r1(110 / (k - 1));
    return `M${r1(x - w)} ${y - 14}V${y}Q${r1(x - w)} ${y + h} ${x} ${y + h + 5}Q${r1(x + w)} ${y + h} ${r1(x + w)} ${y}V${y - 14}Z`;
  }).join('')}" fill="${fill}" stroke="${p.ink}" stroke-width="1.8"/>`;
  const fan = [[-24, 24], [-6, 30], [12, 34], [30, 36]].map(([a, l]) =>
    `<ellipse cx="${-58 - l}" cy="-90" rx="${l}" ry="9" transform="rotate(${a} -58 -90)"/>`).join('');
  const wing = `<g fill="url(#${u}f)" stroke="${p.ink}" stroke-width="2.4">${fan}</g>
    <path d="M-60 -92L-118 -118M-62 -90L-118 -98M-62 -88L-110 -76M-60 -86L-102 -60" fill="none" stroke="${GOLD.light}" stroke-width="1.6" opacity=".9"/>`;
  return suit(u, p.ink, `${f}${row(-28, 16, p.light, 8, 0)}${row(-50, 16, p.accent, 7, 16)}${row(-72, 16, p.base, 8, 0)}
    <path d="M-110 -104H110V-86H-110Z" fill="${p.base}"/>`, {
    defs: g + grad(u + 'f', p.light, p.accent, p.base) + `<radialGradient id="${u}h"><stop offset=".25" stop-color="#fffbe0" stop-opacity=".95"/><stop offset="1" stop-color="${p.accent}" stop-opacity="0"/></radialGradient>`,
    shine: .3,
    under: aura(p.accent) + both(wing),
    over: `<circle cx="0" cy="-84" r="28" fill="url(#${u}h)"/>
    <path transform="translate(0 -84)" d="M0 -17L4 -10L12 -12L10 -4L17 0L10 4L12 12L4 10L0 17L-4 10L-12 12L-10 4L-17 0L-10 -4L-12 -12L-4 -10Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.4"/>
    ${gem(0, -85, 7, p.gem.base, p.gem.ink)}
    ${sparks([[-96, -44, 8], [100, -112, 7], [104, -62, 5]], '#fffbe0', p.dark)}${sparks([[-34, -40, 4.5], [38, -62, 5]])}`,
  });
}

// Star guardian: armour cut from the night sky, gold edges, a constellation and a glowing core.
function guardian(p, u) {
  const [g, f] = coat(u, p.light, p.base, p.dark);
  const stars = [[-56, -90], [-40, -64], [-62, -40], [-28, -26], [50, -92], [60, -60], [40, -40], [66, -24], [-14, -50], [18, -30]];
  const pad = `<path d="M-50 -104Q-80 -100 -82 -66Q-66 -74 -52 -72Z" fill="url(#${u}m2)" stroke="${GOLD.ink}" stroke-width="2.6"/><path d="M-54 -98Q-72 -94 -76 -76" fill="none" stroke="#fff" stroke-width="2" opacity=".7"/>`;
  return suit(u, p.ink, `${f}<path d="${BOX}" fill="url(#${u}n)"/>
    <g fill="#fff">${stars.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.4 : 2.4}"/>`).join('')}</g>
    <path d="M-56 -90L-40 -64L-62 -40M50 -92L60 -60L40 -40L66 -24" fill="none" stroke="${GOLD.light}" stroke-width="1.2" opacity=".8"/>
    ${trim('M-40 -112L-34 -64L0 -44L34 -64L40 -112', GOLD.ink, GOLD.base, 4)}${trim('M-110 -30Q0 -18 110 -30', GOLD.ink, GOLD.base, 4)}`, {
    defs: g + grad(u + 'm2', GOLD.light, GOLD.base, GOLD.dark) + cab(u, 'j', 0, 0, 0, 0, p.gem)[0]
      + `<radialGradient id="${u}n" cx=".3" cy=".5" r=".6"><stop offset="0" stop-color="${p.neb}" stop-opacity=".75"/><stop offset="1" stop-color="${p.neb}" stop-opacity="0"/></radialGradient>
      <radialGradient id="${u}h"><stop offset=".2" stop-color="#ffffff" stop-opacity=".95"/><stop offset=".5" stop-color="${p.gem.light}" stop-opacity=".6"/><stop offset="1" stop-color="${p.gem.base}" stop-opacity="0"/></radialGradient>`,
    shine: .3,
    under: aura(p.gem.base) + both(pad),
    over: `<circle cx="0" cy="-76" r="30" fill="url(#${u}h)"/>
    <path transform="translate(0 -76)" d="M0 -20L6 -6L20 0L6 6L0 20L-6 6L-20 0L-6 -6Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.4"/>
    ${cab(u, 'j', 0, -76, 8, 8, p.gem)[1]}
    ${sparks([[-98, -70, 8], [100, -106, 7], [-90, -16, 5], [104, -48, 5]])}${sparks([[24, -98, 4.5]], '#fff', p.gem.base)}`,
  });
}

// Golden emperor: a gold brocade robe, a gem-coloured mantle with ermine, a chain of gems, a medallion, a golden glow.
function emperor(p, u) {
  const [g, f] = coat(u, GOLD.light, GOLD.base, GOLD.dark);
  const G = p.gem;
  const flower = (x, y) => `M${x} ${y - 7}Q${x + 3} ${y - 3} ${x + 7} ${y}Q${x + 3} ${y + 3} ${x} ${y + 7}Q${x - 3} ${y + 3} ${x - 7} ${y}Q${x - 3} ${y - 3} ${x} ${y - 7}Z`;
  const chain = [-44, -30, -15, 0, 15, 30, 44].map((x) => [x, r1(-100 + 26 * (1 - (x / 48) ** 2))]);
  const cd = `M${chain.map(([x, y]) => `${x} ${y}`).join('L')}`;
  const edge = (d) => `<path d="${d}" fill="none" stroke="#fbf8f4" stroke-width="9"/><path d="${d}" fill="none" stroke="#2b2230" stroke-width="3.4" stroke-dasharray="1 13"/>`;
  return suit(u, GOLD.ink, `${f}<path d="${[[-56, -86], [56, -86], [-62, -56], [62, -56], [-50, -28], [50, -28]].map(([x, y]) => flower(x, y)).join('')}" fill="${GOLD.dark}" opacity=".7"/>
    <path d="M-22 -112L-26 -4H26L22 -112Z" fill="url(#${u}r)"/>
    ${trim('M-22 -112L-26 -4M22 -112L26 -4', GOLD.ink, GOLD.light, 4)}
    <g fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.2">${[-50, -34, -18].map((y) => `<circle cx="0" cy="${y}" r="3.5"/>`).join('')}</g>`, {
    defs: g + grad(u + 'r', G.light, G.base, G.dark) + cab(u, 'j', 0, 0, 0, 0, G)[0]
      + `<radialGradient id="${u}h"><stop offset=".3" stop-color="#fff7c0" stop-opacity=".95"/><stop offset="1" stop-color="#ffd84a" stop-opacity="0"/></radialGradient>`,
    shine: .55,
    under: aura('#ffd23a') + `<path d="M-44 -108Q-98 -96 -102 -8Q-86 -14 -72 -6L-60 -60Z" fill="url(#${u}r)" stroke="${G.ink}" stroke-width="3"/>${edge('M-50 -104Q-95 -92 -99 -12')}
    <path d="M48 -106Q94 -92 98 -34Q86 -36 76 -28L64 -70Z" fill="url(#${u}r)" stroke="${G.ink}" stroke-width="3"/>${edge('M54 -102Q91 -88 95 -38')}`,
    over: `<path d="M-52 -108Q0 -84 52 -108L48 -96Q0 -72 -48 -96Z" fill="#fbf8f4" stroke="#8a8078" stroke-width="2.4"/>
    <path d="M-30 -96l-2 6h4zM0 -90l-2 6h4zM30 -96l-2 6h4z" fill="#2b2230"/>
    <path d="${cd}" fill="none" stroke="${GOLD.ink}" stroke-width="5"/><path d="${cd}" fill="none" stroke="${GOLD.base}" stroke-width="3"/>
    ${chain.filter((_, i) => i % 2).map(([x, y]) => gem(x, y, 4.2, G.base, G.ink)).join('')}
    <circle cx="0" cy="-70" r="26" fill="url(#${u}h)"/><circle cx="0" cy="-70" r="15" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.8"/>
    <path d="M0 -84L3 -73L14 -70L3 -67L0 -56L-3 -67L-14 -70L-3 -73Z" fill="${GOLD.light}" opacity=".7"/>
    ${cab(u, 'j', 0, -70, 8.5, 9, G)[1]}
    ${sparks([[-110, -60, 9], [106, -110, 8], [-108, -118, 5.5], [110, -48, 6]])}${sparks([[34, -36, 4.5], [-36, -40, 4]], '#fff', GOLD.dark)}`,
  });
}

// ---------- palettes ----------
const pumpkinOrange = P('оранжевый', 'оранжевая', 'оранжевое', 'оранжевые', '#ff9a3c', '#ffd39a', '#e06a1a', '#7a3510', '#6cc04a', '#2c6a22');
const ginger = P('рыжий', 'рыжая', 'рыжее', 'рыжие', '#f58a3a', '#ffc58e', '#d0621c', '#6e2e0e', '#fffaf3', '#6b6058');
// superhero: suit + cape (cl/cb/cd/ci)
const cape = (pal, c) => ({ ...pal, cl: c.light, cb: c.base, cd: c.dark, ci: c.ink });
// mermaid: shell colours
const shells = (pal, c) => ({ ...pal, sl: c.light, si: c.ink });
const GEM = {
  ruby: { base: '#e8334f', light: '#ffb0bc', dark: '#8a1028', ink: '#4e0814' },
  sapphire: { base: '#3d6fe0', light: '#b4cbff', dark: '#1a3590', ink: '#0e1d52' },
  emerald: { base: '#22b56a', light: '#a8f2c8', dark: '#0d6a3a', ink: '#063a1f' },
  amethyst: { base: '#9b5ce0', light: '#e0c8ff', dark: '#552a90', ink: '#2e1452' },
  diamond: { base: '#bfe8ff', light: '#ffffff', dark: '#6fa6cc', ink: '#2f5a7a' },
  amber: { base: '#ffa21e', light: '#ffe08a', dark: '#c4620a', ink: '#6a3008' },
};
const dragonP = [
  P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#2fb36c', '#a5edc4', '#1d8550', '#0c4128', '#ffd25e', '#8f5a12', { metal: GOLD, gem: GEM.ruby }),
  P('рубиновый', 'рубиновая', 'рубиновое', 'рубиновые', '#e0384a', '#ffa0a6', '#a51c2c', '#540a16', '#ffd25e', '#8f5a12', { metal: GOLD, gem: GEM.amber }),
  P('сапфировый', 'сапфировая', 'сапфировое', 'сапфировые', '#3f67c8', '#a9c0f4', '#253f8f', '#101d4a', '#bfe8ff', '#2f5a7a', { metal: SILVER, gem: GEM.diamond }),
  P('аметистовый', 'аметистовая', 'аметистовое', 'аметистовые', '#9a6ad8', '#dcc8ff', '#6a3fa8', '#33195c', '#ffd25e', '#8f5a12', { metal: GOLD, gem: GEM.emerald }),
  P('чёрный', 'чёрная', 'чёрное', 'чёрные', '#3a3542', '#77708a', '#221e28', '#0d0b10', '#e8334f', '#4e0814', { metal: GOLD, gem: GEM.ruby }),
];
const phoenixP = [
  P('огненный', 'огненная', 'огненное', 'огненные', '#f2552e', '#ffd36a', '#b52a1a', '#5a120a', '#ff9a2a', '#7a3510', { gem: GEM.ruby }),
  P('солнечный', 'солнечная', 'солнечное', 'солнечные', '#ffaa22', '#fff3a8', '#d8701a', '#6a3008', '#ffd84a', '#7a4512', { gem: GEM.amber }),
  P('лазурный', 'лазурная', 'лазурное', 'лазурные', '#3e8ef0', '#c4f2ff', '#2456b8', '#0e2456', '#6fe0ff', '#1f4d73', { gem: GEM.sapphire }),
  P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#2bb86a', '#d8ff9a', '#17804a', '#083a20', '#8ef07a', '#1d5a2a', { gem: GEM.emerald }),
  P('аметистовый', 'аметистовая', 'аметистовое', 'аметистовые', '#a05ce8', '#ffc8f0', '#6a30b0', '#2e1452', '#ff8ad8', '#6a1a52', { gem: GEM.amethyst }),
];
const guardianP = [
  P('тёмно-синий', 'тёмно-синяя', 'тёмно-синее', 'тёмно-синие', '#2a3a8a', '#5a6ed0', '#141c4e', '#0a0e2a', '#ffd25e', '#8f5a12', { neb: '#9a7bff', gem: GEM.sapphire }),
  P('чёрный', 'чёрная', 'чёрное', 'чёрные', '#2a2533', '#5a5170', '#15121c', '#07060a', '#ffd25e', '#8f5a12', { neb: '#ff7ac0', gem: GEM.diamond }),
  P('фиолетовый', 'фиолетовая', 'фиолетовое', 'фиолетовые', '#4e2a8a', '#9a6ad8', '#2a1452', '#140a2a', '#ffd25e', '#8f5a12', { neb: '#ff8ad8', gem: GEM.amethyst }),
  P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#14535a', '#3aa59a', '#0a2e34', '#04181c', '#ffd25e', '#8f5a12', { neb: '#7affd0', gem: GEM.emerald }),
  P('рубиновый', 'рубиновая', 'рубиновое', 'рубиновые', '#5a1a3a', '#b0406a', '#320c20', '#1a0610', '#ffd25e', '#8f5a12', { neb: '#ff9a6a', gem: GEM.ruby }),
];
const emperorP = [
  P('рубиновый', 'рубиновая', 'рубиновое', 'рубиновые', '#ffc537', '#fff196', '#d8931e', '#7a4512', '#e8334f', '#4e0814', { gem: GEM.ruby }),
  P('сапфировый', 'сапфировая', 'сапфировое', 'сапфировые', '#ffc537', '#fff196', '#d8931e', '#7a4512', '#3d6fe0', '#0e1d52', { gem: GEM.sapphire }),
  P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#ffc537', '#fff196', '#d8931e', '#7a4512', '#22b56a', '#063a1f', { gem: GEM.emerald }),
  P('аметистовый', 'аметистовая', 'аметистовое', 'аметистовые', '#ffc537', '#fff196', '#d8931e', '#7a4512', '#9b5ce0', '#2e1452', { gem: GEM.amethyst }),
  P('бриллиантовый', 'бриллиантовая', 'бриллиантовое', 'бриллиантовые', '#ffc537', '#fff196', '#d8931e', '#7a4512', '#bfe8ff', '#2f5a7a', { gem: GEM.diamond }),
];

export const MODELS = [
  { name: 'Тыковка', gender: 'f', colors: [pumpkinOrange, C.mustard, C.coral, C.lavender, C.mint], draw: pumpkin },
  { name: 'Снеговик', gender: 'm', colors: [C.red, C.mint, C.sky, C.mustard, C.lavender], draw: snowman },
  { name: 'Лягушонок', gender: 'm', colors: [C.emerald, C.mint, C.sky, C.rose, C.mustard], draw: frog },
  { name: 'Пингвинчик', gender: 'm', colors: [C.navy, C.black, C.sky, C.lavender, C.chocolate], draw: penguin },
  { name: 'Пчёлка', gender: 'f', colors: [C.mustard, C.rose, C.mint, C.sky, C.lavender], draw: bee },
  { name: 'Божья коровка', gender: 'f', colors: [C.red, C.mustard, C.coral, C.rose, C.emerald], draw: ladybug },
  { name: 'Морячок', gender: 'm', colors: [C.navy, C.sky, C.red, C.emerald, C.black], draw: sailor },
  { name: 'Лисичка', gender: 'f', colors: [ginger, C.chocolate, C.silver, C.coral, C.lavender], draw: fox },
  { name: 'Динозаврик', gender: 'm', colors: [C.emerald, C.lavender, C.sky, C.coral, C.mint], draw: dino },
  { name: 'Пират', gender: 'm', colors: [C.black, C.chocolate, C.navy, C.red, C.emerald], draw: pirate },
  { name: 'Ковбой', gender: 'm', colors: [C.red, C.sky, C.mint, C.mustard, C.lavender], draw: cowboy },
  { name: 'Космонавт', gender: 'm', colors: [C.sky, C.coral, C.mint, C.mustard, C.lavender], draw: astronaut },
  { name: 'Рыцарь', gender: 'm', colors: [C.red, C.navy, C.emerald, C.lavender, C.black], draw: knight },
  { name: 'Супергерой', gender: 'm', colors: [cape(C.red, C.navy), cape(C.navy, C.red), cape(C.emerald, C.gold), cape(C.lavender, C.rose), cape(C.black, C.mustard)], draw: hero },
  { name: 'Принц', gender: 'm', colors: [C.navy, C.red, C.emerald, C.lavender, C.sky], draw: prince },
  { name: 'Шубка Мороза', gender: 'f', colors: [C.red, C.sky, C.silver, C.lavender, C.emerald], draw: frost },
  { name: 'Фея', gender: 'f', colors: [C.rose, C.lavender, C.mint, C.sky, C.coral], draw: fairy },
  { name: 'Волшебник', gender: 'm', colors: [C.navy, C.lavender, C.emerald, C.red, C.black], draw: wizard },
  { name: 'Принцесса', gender: 'f', colors: [C.rose, C.sky, C.lavender, C.mint, C.white], draw: princess },
  { name: 'Русалочка', gender: 'f', colors: [shells(C.mint, C.rose), shells(C.sky, C.coral), shells(C.lavender, C.mint), shells(C.rose, C.white), shells(C.emerald, C.gold)], draw: mermaid },
  { name: 'Дракончик', gender: 'm', colors: dragonP, draw: dragon },
  { name: 'Феникс', gender: 'm', colors: phoenixP, draw: phoenix },
  { name: 'Звёздный страж', gender: 'm', colors: guardianP, draw: guardian },
  { name: 'Золотой император', gender: 'm', colors: emperorP, draw: emperor },
];
