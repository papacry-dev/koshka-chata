// Одежда (section `clothes`, slot body). 24 models: 01–04 for coins (30/60/100/180 🪙),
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
// Never remove or reorder models: the place in the list is the item id (w_clothes_01_1 … w_clothes_24_5).
// Look at it: `node scripts/wardrobe-preview.mjs clothes` → shots/wardrobe-clothes.png
//
// COORDINATES: body space. Origin is the floor under the middle of the cat, y grows down (up is
// negative). The torso (TORSO in kit.js, short coat) spans x ≈ -80…86, y ≈ -142…-6; the head hides
// everything above y ≈ -105 (the chin; a kitten's big head hides a bit more). Front legs stand at
// x ≈ ±24 from y ≈ -77 down to the floor and are drawn UNDER clothes: sleeves may cover them down to
// y ≈ -45, the paws must stay visible. The chest fluff (bib) is x ≈ -45…45, y ≈ -106…-30.
// The tail grows on the right (x 40…165). Stretches with the body: kitten…wise, sport, sleeping.
// Clothes and costumes share the slot body: putting on one takes off the other.
//
// How the models here are built: `base()` paints a garment = TORSO ∩ region (the region gives the
// neckline and the hem), clipped, shaded and outlined; `inner` is painted inside it, `over` on top.
// The legs move in the poses, so nothing is drawn as a sleeve on a leg. Below y ≈ -36 the hem stays
// out of x ≈ -48…48 (the paws); coats and gowns may go lower beside them.
import { PALETTES as C, rgrad, TORSO } from './kit.js';

const P = (m, f, n, pl, base, light, dark, ink, accent, accentInk) =>
  ({ name: { m, f, n, pl }, base, light, dark, ink, accent, accentInk });
const GOLD = { base: '#ffc537', light: '#fff3a8', dark: '#d08a17', ink: '#7a4512' };

// ---------- helpers ----------
/** Garment gradient in body space, tuned to the visible part of the torso. */
const vg = (id, a, b, c) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="-30" y1="-112" x2="10" y2="-30"><stop offset="0" stop-color="${a}"/><stop offset=".5" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
/** Region with a hem that sags by `dip` in the middle. */
const hem = (y = -46, dip = 7) => `M-110 -170H110V${y}Q0 ${y + 2 * dip} -110 ${y}Z`;
/** A coat: lower beside the paws (y side), up over them (y mid). */
const coat = (side = -18, mid = -44) => `M-110 -170H110V${side}H56Q50 ${mid + 4} 30 ${mid}Q0 ${mid - 3} -30 ${mid}Q-50 ${mid + 4} -56 ${side}H-110Z`;
/** A band along the hem (rib, trim), same curve as hem(y, dip). */
const band = (y, dip, h) => `M-110 ${y - h}Q0 ${y - h + 2 * dip} 110 ${y - h}V40H-110Z`;
const btn = (x, y, r, fill, ink, holes = true) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${ink}" stroke-width="2.2"/>${holes ? `<circle cx="${x - r * .3}" cy="${y - r * .3}" r="${r * .3}" fill="#fff" opacity=".7"/>` : ''}`;
/** Four-pointed sparkle. */
const spark = (x, y, s, fill = '#fff', o = 1) => `<path transform="translate(${x} ${y})" d="M0 ${-s}Q${s * .18} ${-s * .18} ${s} 0Q${s * .18} ${s * .18} 0 ${s}Q${-s * .18} ${s * .18} ${-s} 0Q${-s * .18} ${-s * .18} 0 ${-s}Z" fill="${fill}" opacity="${o}"/>`;
/** Faceted gem, a rhombus-ish oval with a glint; g = { base, light, dark, ink }. */
const gem = (x, y, r, g, id) => `<g transform="translate(${x} ${y})"><path d="M0 ${-r}L${r * .9} ${-r * .3}L${r * .6} ${r * .8}H${-r * .6}L${-r * .9} ${-r * .3}Z" fill="url(#${id})" stroke="${g.ink}" stroke-width="2"/><path d="M${-r * .9} ${-r * .3}H${r * .9}M0 ${-r}L${-r * .3} ${-r * .3}L0 ${r * .8}L${r * .3} ${-r * .3}Z" fill="none" stroke="${g.light}" stroke-width="1.1" opacity=".7"/><circle cx="${-r * .35}" cy="${-r * .45}" r="${r * .22}" fill="#fff"/></g>`;
const gemGrad = (id, g) => rgrad(id, g.light, g.base, g.dark);
/** Soft volume: darker sides and a shadow under the chin, a highlight on the left. */
const VOL = (ink, o = .2) => `<path d="M-90 -130Q-52 -96 -58 -20H-100ZM96 -130Q56 -96 60 -20H100Z" fill="${ink}" opacity="${o}"/>
<ellipse cy="-106" rx="74" ry="20" fill="${ink}" opacity="${o * 1.3}"/>
<path d="M-52 -98Q-62 -80 -64 -58" fill="none" stroke="#fff" stroke-width="5" opacity=".32"/>`;

/**
 * A garment: TORSO ∩ region filled with `fill`; `inner` is clipped to it, `over` is free.
 * puff > 1 draws the garment a bit bigger than the cat (puffer, fur coat).
 */
function base(p, u, { region = hem(), fill, inner = '', over = '', defs = '', under = '', line = p.ink, puff = 1, vol = .2, sw = 3.6 }) {
  const t = puff === 1 ? '' : ` transform="translate(0 -70) scale(${puff}) translate(0 70)"`;
  return `<defs>${defs}<clipPath id="${u}c"><path d="${TORSO}"${t}/></clipPath><clipPath id="${u}r"><path d="${region}"/></clipPath></defs>
${under}<g clip-path="url(#${u}c)"><g clip-path="url(#${u}r)"><path d="${region}" fill="${fill}"/>${inner}${vol ? VOL(p.ink, vol) : ''}</g>
<path d="${region}" fill="none" stroke="${line}" stroke-width="${sw * 2}"/></g>
<g clip-path="url(#${u}r)"><path d="${TORSO}"${t} fill="none" stroke="${line}" stroke-width="${sw}"/></g>${over}`;
}
/** Glow around the garment for the legendary tier; goes into `under`. */
const aura = (u, color) => `<g clip-path="url(#${u}r)" fill="none" stroke="${color}"><path d="${TORSO}" stroke-width="22" opacity=".18"/><path d="${TORSO}" stroke-width="11" opacity=".3"/></g>`;

// ---------- 01–04: coins ----------
// T-shirt: one colour, a contrast neck rib and hem line.
function tee(p, u) {
  return base(p, u, {
    defs: vg(u + 'g', p.light, p.base, p.dark), fill: `url(#${u}g)`, region: hem(-47, 6),
    inner: `<path d="${band(-47, 6, 7)}" fill="${p.dark}"/><path d="M-110 -50Q0 -32 110 -50" fill="none" stroke="${p.accent}" stroke-width="3"/>
<path d="M-60 -86Q-66 -76 -74 -70M60 -86Q66 -76 76 -70" fill="none" stroke="${p.dark}" stroke-width="3"/>`,
    over: `<path d="M-34 -110Q0 -80 34 -110" fill="none" stroke="${p.ink}" stroke-width="11"/><path d="M-34 -110Q0 -80 34 -110" fill="none" stroke="${p.dark}" stroke-width="6"/>`,
  });
}

// Shirt: pointed collar under the chin, a placket with buttons, a breast pocket.
function shirt(p, u) {
  const w = p.light;
  return base(p, u, {
    defs: vg(u + 'g', p.light, p.base, p.dark), fill: `url(#${u}g)`, region: hem(-47, 5),
    inner: `<path d="M-60 -60Q-30 -56 -20 -40M60 -60Q30 -56 20 -40" fill="none" stroke="${p.dark}" stroke-width="2.4" opacity=".6"/>
<path d="M-6 -100V-30H6V-100Z" fill="${p.base}" stroke="${p.dark}" stroke-width="2.2"/>
<path d="M-48 -84H-22V-64Q-35 -58 -48 -64Z" fill="${p.base}" stroke="${p.ink}" stroke-width="2.4"/><path d="M-48 -78H-22" stroke="${p.dark}" stroke-width="2"/>`,
    over: `<g stroke="${p.ink}" stroke-width="2.8" fill="${w}"><path d="M0 -94L-34 -112L-22 -82Z"/><path d="M0 -94L34 -112L22 -82Z"/></g>
${btn(0, -76, 3.6, w, p.ink)}${btn(0, -61, 3.6, w, p.ink)}`,
  });
}

// Hoodie: the hood lies around the neck, drawstrings, a kangaroo pocket.
function hoodie(p, u) {
  return base(p, u, {
    defs: vg(u + 'g', p.light, p.base, p.dark), fill: `url(#${u}g)`, region: hem(-45, 7),
    inner: `<path d="${band(-45, 7, 8)}" fill="${p.dark}"/>
<path d="M-36 -74H36L46 -46Q0 -36 -46 -46Z" fill="${p.base}" stroke="${p.ink}" stroke-width="2.8"/><path d="M-32 -70H32" stroke="${p.light}" stroke-width="2" opacity=".6"/>
<path d="M-36 -74Q-30 -60 -42 -48M36 -74Q30 -60 42 -48" fill="none" stroke="${p.ink}" stroke-width="2.6"/>`,
    over: `<path d="M-70 -124Q-62 -86 0 -88Q62 -86 70 -124Q40 -100 0 -100Q-40 -100 -70 -124Z" fill="${p.dark}" stroke="${p.ink}" stroke-width="3"/>
<path d="M-10 -92Q-14 -80 -12 -70M10 -92Q14 -80 12 -68" fill="none" stroke="${p.light}" stroke-width="3"/>
<rect x="-15" y="-72" width="6" height="8" rx="2" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.6"/><rect x="9" y="-70" width="6" height="8" rx="2" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.6"/>`,
  });
}

// Knitted vest: V-neck showing the chest fluff, a zigzag across, ribbed hem.
function vest(p, u) {
  const vneck = 'M-110 -170H-44L0 -80L44 -170H110V-46Q0 -32 -110 -46Z';
  const zig = Array.from({ length: 11 }, (_, i) => `${i ? 'L' : 'M'}${-100 + i * 20} ${i % 2 ? -60 : -70}`).join('');
  return base(p, u, {
    defs: `${vg(u + 'g', p.light, p.base, p.dark)}<pattern id="${u}k" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 0L4 5L8 0" fill="none" stroke="${p.dark}" stroke-width="1.4" opacity=".45"/></pattern>`,
    fill: `url(#${u}g)`, region: vneck,
    inner: `<path d="${vneck}" fill="url(#${u}k)"/><path d="${zig}" fill="none" stroke="${p.accent}" stroke-width="5"/>
<path d="${band(-46, 7, 9)}" fill="${p.dark}"/><path d="M-110 -51Q0 -37 110 -51" fill="none" stroke="${p.ink}" stroke-width="5" stroke-dasharray="2 4" opacity=".35"/>`,
    over: `<path d="M-46 -120L0 -78L46 -120" fill="none" stroke="${p.ink}" stroke-width="13"/><path d="M-46 -120L0 -78L46 -120" fill="none" stroke="${p.dark}" stroke-width="8"/>
<path d="M-46 -120L0 -78L46 -120" fill="none" stroke="${p.base}" stroke-width="4" stroke-dasharray="2 3"/>`,
  });
}

// ---------- 05–08: ★5 ----------
// Striped sailor top with a little heart patch.
function stripes(p, u) {
  return base(p, u, {
    defs: `<pattern id="${u}s" width="20" height="13" patternUnits="userSpaceOnUse"><rect width="20" height="13" fill="#fbfaf6"/><rect y="6.5" width="20" height="6.5" fill="${p.base}"/></pattern>`,
    fill: `url(#${u}s)`, region: hem(-46, 6), vol: .16,
    inner: `<path d="${band(-46, 6, 6)}" fill="${p.dark}"/>`,
    over: `<path d="M-34 -110Q0 -80 34 -110" fill="none" stroke="${p.ink}" stroke-width="11"/><path d="M-34 -110Q0 -80 34 -110" fill="none" stroke="${p.base}" stroke-width="6"/>
<g transform="translate(-36 -72)"><path d="M0 7C-11 -1 -11 -10 -5 -10Q-2 -10 0 -6Q2 -10 5 -10C11 -10 11 -1 0 7Z" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2"/></g>`,
  });
}

// Pyjamas: dotted flannel, a round collar with piping, buttons and a pocket.
function pyjama(p, u) {
  return base(p, u, {
    defs: `${vg(u + 'g', p.light, p.base, p.dark)}<pattern id="${u}d" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2.6" fill="#fff" opacity=".85"/><circle cx="13" cy="13" r="2.6" fill="${p.accent}"/></pattern>`,
    fill: `url(#${u}g)`, region: hem(-46, 6),
    inner: `<path d="${hem(-46, 6)}" fill="url(#${u}d)"/><path d="${band(-46, 6, 5)}" fill="${p.light}"/>
<path d="M-4 -98V-30" stroke="${p.light}" stroke-width="3"/>
<path d="M22 -80H46V-62Q34 -56 22 -62Z" fill="${p.base}" stroke="${p.light}" stroke-width="3"/>`,
    over: `<g stroke="${p.ink}" stroke-width="2.6" fill="${p.base}"><path d="M0 -94Q-18 -86 -32 -92Q-36 -104 -28 -112Z"/><path d="M0 -94Q18 -86 32 -92Q36 -104 28 -112Z"/></g>
<path d="M0 -94Q-18 -86 -32 -92M0 -94Q18 -86 32 -92" fill="none" stroke="${p.light}" stroke-width="2.4"/>
${btn(-4, -78, 3.4, p.light, p.ink)}${btn(-4, -62, 3.4, p.light, p.ink)}`,
  });
}

// Overalls: a bib with a paw-print pocket, straps, metal buttons.
function overalls(p, u) {
  const reg = 'M-110 -66H-34V-100H34V-66H110V-46Q0 -32 -110 -46Z';
  const pad = (x, y, r) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.15}"/>`;
  return base(p, u, {
    defs: vg(u + 'g', p.light, p.base, p.dark), fill: `url(#${u}g)`, region: reg, vol: .16,
    inner: `<path d="M-30 -96H30V-66M-30 -96V-66M-110 -62H110" fill="none" stroke="${p.light}" stroke-width="1.8" stroke-dasharray="3 3" opacity=".8"/>
<path d="M-4 -60V-40" stroke="${p.dark}" stroke-width="2.4"/>
<path d="M-15 -90H15V-72Q0 -66 -15 -72Z" fill="${p.dark}" stroke="${p.ink}" stroke-width="2"/>
<g fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.2"><ellipse cy="-76" rx="5" ry="4"/>${pad(-6, -83, 2.2)}${pad(0, -86, 2.2)}${pad(6, -83, 2.2)}</g>`,
    over: `<g clip-path="url(#${u}c)"><path d="M-30 -97L-52 -140M30 -97L52 -140" stroke="${p.ink}" stroke-width="13"/><path d="M-30 -97L-52 -140M30 -97L52 -140" stroke="${p.base}" stroke-width="8"/></g>
${btn(-28, -94, 4.6, '#e9edf3', '#4b5160')}${btn(28, -94, 4.6, '#e9edf3', '#4b5160')}`,
  });
}

// Winter sweater: a light band with snowflakes and hearts, ribbed neck and hem.
function winter(p, u) {
  const flake = (x, y) => `<path transform="translate(${x} ${y})" d="M0 -6V6M-5.2 -3L5.2 3M-5.2 3L5.2 -3"/>`;
  const hearts = (y) => Array.from({ length: 10 }, (_, i) => `<path transform="translate(${-90 + i * 20} ${y}) scale(.36)" d="M0 9C-14 -1 -14 -13 -6 -13Q-2 -13 0 -8Q2 -13 6 -13C14 -13 14 -1 0 9Z"/>`).join('');
  return base(p, u, {
    defs: `${vg(u + 'g', p.light, p.base, p.dark)}<pattern id="${u}k" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 0L4 5L8 0" fill="none" stroke="${p.dark}" stroke-width="1.4" opacity=".4"/></pattern>`,
    fill: `url(#${u}g)`, region: hem(-46, 6),
    inner: `<path d="${hem(-46, 6)}" fill="url(#${u}k)"/>
<path d="M-110 -88H110V-62H-110Z" fill="#fbf6ee"/><path d="M-110 -88H110M-110 -62H110" stroke="${p.dark}" stroke-width="3"/>
<g fill="none" stroke="${p.base}" stroke-width="2.4">${[-72, -36, 0, 36, 72].map((x) => flake(x, -75)).join('')}</g>
<g fill="${p.accent}">${[-54, -18, 18, 54].map((x) => `<circle cx="${x}" cy="-75" r="2.6"/>`).join('')}</g>
<g fill="#fbf6ee">${hearts(-96)}</g><path d="${band(-46, 6, 8)}" fill="${p.dark}"/>`,
    over: `<path d="M-34 -110Q0 -78 34 -110" fill="none" stroke="${p.ink}" stroke-width="13"/><path d="M-34 -110Q0 -78 34 -110" fill="none" stroke="${p.dark}" stroke-width="8"/>`,
  });
}

// ---------- 09–12: ★15 ----------
// Raincoat: glossy, longer beside the paws, lined front, snaps and flap pockets.
function raincoat(p, u) {
  const reg = coat(-22, -44);
  return base(p, u, {
    defs: vg(u + 'g', p.light, p.base, p.dark), fill: `url(#${u}g)`, region: reg, vol: .15,
    inner: `<path d="M-8 -110V-30H8V-110Z" fill="${p.accent}"/><path d="M-8 -110V-30M8 -110V-30" stroke="${p.ink}" stroke-width="2.4"/>
<g fill="${p.base}" stroke="${p.ink}" stroke-width="2.4"><path d="M-62 -64H-28V-52Q-45 -46 -62 -52Z"/><path d="M28 -64H62V-52Q45 -46 28 -52Z"/></g>
<path d="M-40 -96Q-48 -76 -42 -62M50 -100Q54 -86 52 -74" fill="none" stroke="#fff" stroke-width="4.5" opacity=".55"/>
<path d="M-56 -30Q-60 -26 -66 -24" fill="none" stroke="#fff" stroke-width="3" opacity=".5"/>`,
    over: `<g stroke="${p.ink}" stroke-width="3" fill="${p.base}"><path d="M-2 -96L-40 -114L-30 -84Z"/><path d="M2 -96L40 -114L30 -84Z"/></g>
<path d="M-30 -106L-26 -92" stroke="#fff" stroke-width="3" opacity=".55"/>
${[-82, -66, -50].map((y) => btn(0, y, 4, '#f1f3f7', '#4b5160')).join('')}`,
  });
}

// Denim jacket: two-tone with a cosy sherpa collar, stitched pockets with metal buttons.
function denim(p, u) {
  const stitch = `stroke="${p.accent}" stroke-width="1.6" stroke-dasharray="3 2.4" fill="none"`;
  return base(p, u, {
    defs: `${vg(u + 'g', p.light, p.base, p.dark)}<pattern id="${u}t" width="6" height="6" patternUnits="userSpaceOnUse"><path d="M0 6L6 0" stroke="${p.dark}" stroke-width="1" opacity=".45"/></pattern>`,
    fill: `url(#${u}g)`, region: hem(-46, 5),
    inner: `<path d="${hem(-46, 5)}" fill="url(#${u}t)"/>
<path d="M-110 -58Q0 -42 110 -58" ${stitch}/><path d="${band(-46, 5, 9)}" fill="${p.dark}"/>
<path d="M-110 -100Q-60 -94 -50 -110M110 -100Q60 -94 50 -110" ${stitch}/>
<path d="M0 -96V-36" stroke="${p.ink}" stroke-width="2.4"/><path d="M5 -96V-36" ${stitch}/>
<g fill="${p.dark}" stroke="${p.ink}" stroke-width="2.4"><path d="M-50 -88H-20V-80L-35 -74L-50 -80Z"/><path d="M20 -88H50V-80L35 -74L20 -80Z"/></g>
<path d="M-47 -85H-23M23 -85H47" ${stitch}/><path d="M-48 -72V-62H-22V-72M22 -72V-62H48V-72" ${stitch}/>`,
    over: `<path d="M-56 -122Q-44 -90 -6 -94L0 -84L6 -94Q44 -90 56 -122Q30 -104 0 -104Q-30 -104 -56 -122Z" fill="#fbf1e2" stroke="#8a6a4a" stroke-width="2.8"/>
<path d="M-44 -110q4 -3 8 0q4 -3 8 0M30 -108q4 -3 8 0q4 -3 8 0M-20 -100q4 -3 8 0M14 -100q4 -3 8 0" fill="none" stroke="#c9ae8e" stroke-width="1.8"/>
${[-35, 35].map((x) => btn(x, -79, 3.4, '#ffd77a', '#8f5a12')).join('')}${[-74, -58, -44].map((y) => btn(-6, y, 3.4, '#ffd77a', '#8f5a12')).join('')}`,
  });
}

// Cardigan: open over a striped top, a button band, patch pockets with a heart.
function cardigan(p, u) {
  const reg = hem(-44, 6);
  return base(p, u, {
    defs: `${vg(u + 'g', p.light, p.base, p.dark)}<pattern id="${u}k" width="7" height="9" patternUnits="userSpaceOnUse"><path d="M0 0L3.5 6L7 0" fill="none" stroke="${p.dark}" stroke-width="1.3" opacity=".45"/></pattern>
<pattern id="${u}s" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="#fbf6ee"/><rect y="5" width="10" height="5" fill="${p.accent}"/></pattern>`,
    fill: `url(#${u}g)`, region: reg,
    inner: `<path d="${reg}" fill="url(#${u}k)"/><path d="M-22 -110Q-14 -70 -20 -30H20Q14 -70 22 -110Z" fill="url(#${u}s)"/>
<path d="M-22 -110Q-14 -70 -20 -30M22 -110Q14 -70 20 -30" fill="none" stroke="${p.ink}" stroke-width="10"/>
<path d="M-22 -110Q-14 -70 -20 -30M22 -110Q14 -70 20 -30" fill="none" stroke="${p.light}" stroke-width="6"/>
<path d="${band(-44, 6, 7)}" fill="${p.dark}"/>
<g fill="${p.base}" stroke="${p.ink}" stroke-width="2.4"><rect x="-60" y="-70" width="26" height="20" rx="5"/><rect x="34" y="-70" width="26" height="20" rx="5"/></g>
<path d="M-60 -64H-34M34 -64H60" stroke="${p.dark}" stroke-width="3"/>
<path transform="translate(47 -55) scale(.32)" d="M0 9C-14 -1 -14 -13 -6 -13Q-2 -13 0 -8Q2 -13 6 -13C14 -13 14 -1 0 9Z" fill="${p.accent}"/>`,
    over: [-90, -74, -58].map((y) => btn(-17 + (y + 90) * -0.02, y, 4.4, p.accent, p.accentInk)).join(''),
  });
}

// Track jacket: stand-up collar, a zip with a puller, white stripes down the sides, a star.
function track(p, u) {
  const reg = hem(-46, 5);
  return base(p, u, {
    defs: vg(u + 'g', p.light, p.base, p.dark), fill: `url(#${u}g)`, region: reg,
    inner: `<g fill="none" stroke="#fff"><path d="M-46 -130Q-66 -90 -70 -30M58 -130Q72 -90 74 -30" stroke-width="5"/><path d="M-38 -130Q-58 -90 -61 -30M50 -130Q64 -90 65 -30" stroke-width="5"/></g>
<path d="${band(-46, 5, 8)}" fill="${p.accent}"/><path d="M-110 -54Q0 -40 110 -54" stroke="#fff" stroke-width="2.4" fill="none"/>
<path d="M-3 -100V-32H3V-100Z" fill="#cfd4dc" stroke="${p.ink}" stroke-width="1.6"/><path d="M0 -100V-32" stroke="${p.ink}" stroke-width="1.2" stroke-dasharray="1.5 2"/>
<path transform="translate(-34 -80)" d="M0 -7L2 -2L7.5 -2L3 1.5L4.8 7L0 3.8L-4.8 7L-3 1.5L-7.5 -2L-2 -2Z" fill="#fff" stroke="${p.ink}" stroke-width="1.2"/>`,
    over: `<path d="M-40 -116Q-38 -96 0 -92Q38 -96 40 -116L32 -100Q0 -102 -32 -100Z" fill="${p.accent}" stroke="${p.ink}" stroke-width="2.8"/>
<path d="M-38 -110Q0 -96 38 -110" fill="none" stroke="#fff" stroke-width="2"/>
<g transform="translate(0 -84)"><rect x="-4" y="0" width="8" height="15" rx="3" fill="#e9edf3" stroke="#4b5160" stroke-width="2"/><circle cy="10" r="1.8" fill="#4b5160"/></g>`,
  });
}

// ---------- 13–16: ★29 ----------
// Puffer jacket: puffy quilted rows with shine, a fur-trimmed hood around the neck, a metal zip.
function puffer(p, u) {
  const reg = hem(-44, 5);
  const rows = [-104, -86, -68, -50].map((y) => `<path d="M-110 ${y}Q0 ${y + 6} 110 ${y}" stroke="${p.ink}" stroke-width="2.6"/>
<path d="M-70 ${y + 8}Q-40 ${y + 12} -20 ${y + 9}M24 ${y + 9}Q46 ${y + 12} 66 ${y + 8}" stroke="#fff" stroke-width="4" opacity=".5"/>
<path d="M-110 ${y - 5}Q0 ${y + 1} 110 ${y - 5}" stroke="${p.ink}" stroke-width="6" opacity=".14"/>`).join('');
  const fur = Array.from({ length: 13 }, (_, i) => {
    const a = Math.PI * (0.06 + i * 0.073);
    return `<circle cx="${(Math.cos(a) * -64).toFixed(1)}" cy="${(-118 + Math.sin(a) * 28).toFixed(1)}" r="9"/>`;
  }).join('');
  return base(p, u, {
    defs: vg(u + 'g', p.light, p.base, p.dark), fill: `url(#${u}g)`, region: reg, puff: 1.06, vol: .16,
    inner: `<g fill="none">${rows}</g><path d="M-3 -100V-30H3V-100Z" fill="#dfe3ea" stroke="${p.ink}" stroke-width="1.8"/>`,
    over: `<g fill="#a08a72" stroke="#a08a72" stroke-width="6">${fur}</g><g fill="#f4ebdf">${fur}</g><g fill="#fffdf8">${fur.replace(/r="9"/g, 'r="5.5"')}</g>
<g transform="translate(0 -88)"><rect x="-4.5" y="0" width="9" height="16" rx="3" fill="#f1f3f7" stroke="#4b5160" stroke-width="2"/><circle cy="11" r="2" fill="#4b5160"/></g>`,
  });
}

// Silk blouse: satin sheen, a big soft bow at the neck, a ruffle and pearl buttons.
function blouse(p, u) {
  const reg = hem(-46, 6);
  const ruff = Array.from({ length: 5 }, (_, i) => `<path d="M-8 ${-92 + i * 11}q8 -6 16 0q-8 8 -16 0Z"/>`).join('');
  return base(p, u, {
    defs: `${vg(u + 'g', p.light, p.base, p.dark)}<linearGradient id="${u}h" x1="0" y1="0" x2="1" y2=".4"><stop offset=".25" stop-color="#fff" stop-opacity="0"/><stop offset=".42" stop-color="#fff" stop-opacity=".55"/><stop offset=".58" stop-color="#fff" stop-opacity="0"/><stop offset=".72" stop-color="#fff" stop-opacity=".35"/><stop offset=".82" stop-color="#fff" stop-opacity="0"/></linearGradient>`,
    fill: `url(#${u}g)`, region: reg, vol: .18,
    inner: `<path d="${reg}" fill="url(#${u}h)"/>
<path d="M-62 -90Q-48 -66 -54 -44M58 -90Q46 -66 52 -44M-30 -70Q-26 -56 -32 -42M30 -70Q26 -56 32 -42" fill="none" stroke="${p.dark}" stroke-width="2.4" opacity=".55"/>
<g fill="${p.light}" stroke="${p.dark}" stroke-width="1.6">${ruff}</g>`,
    over: `${[-76, -64, -52].map((y) => btn(13, y, 2.8, '#fffaf0', '#9a8f86')).join('')}
<g transform="translate(0 -86) scale(1.15)" stroke="${p.ink}" stroke-width="2.4">
<path d="M-4 2Q-14 24 -24 30Q-16 14 -10 4Z M4 2Q14 22 22 30Q16 14 10 4Z" fill="${p.dark}"/>
<path d="M0 0Q-18 -16 -30 -8Q-34 4 -26 10Q-14 10 0 2Z" fill="${p.base}"/><path d="M0 0Q18 -16 30 -8Q34 4 26 10Q14 10 0 2Z" fill="${p.base}"/>
<path d="M-24 -6Q-16 -8 -10 -3M24 -6Q16 -8 10 -3" fill="none" stroke="#fff" stroke-width="2.4" opacity=".7"/>
<ellipse rx="6" ry="6.5" fill="${p.light}"/></g>`,
  });
}

// Velvet blazer: soft velvet sheen, satin lapels, a white shirt with a bow tie, gold buttons, a pocket square.
function blazer(p, u) {
  const reg = coat(-30, -44);
  return base(p, u, {
    defs: `${vg(u + 'g', p.light, p.base, p.dark)}<radialGradient id="${u}v" cx=".3" cy=".35" r=".5"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<linearGradient id="${u}l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.dark}"/><stop offset=".5" stop-color="${p.light}"/><stop offset="1" stop-color="${p.dark}"/></linearGradient>`,
    fill: `url(#${u}g)`, region: reg, vol: .24,
    inner: `<path d="${reg}" fill="url(#${u}v)"/>
<path d="M-26 -112L0 -64L26 -112Z" fill="#fbf8f2"/><path d="M0 -96V-64" stroke="#c9c1b6" stroke-width="2"/>
<g fill="url(#${u}l)" stroke="${p.ink}" stroke-width="2.6"><path d="M-28 -114L-2 -62L-12 -54L-40 -86L-30 -92Z"/><path d="M28 -114L2 -62L12 -54L40 -86L30 -92Z"/></g>
<path d="M0 -62Q-2 -46 -4 -30" fill="none" stroke="${p.ink}" stroke-width="2.4"/>
<path d="M33 -78Q36 -90 42 -86Q46 -92 52 -78Z" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.8"/><path d="M30 -78H56" stroke="${p.ink}" stroke-width="2.6"/>
<path d="M-62 -56H-36M36 -56H62" stroke="${p.ink}" stroke-width="2.6"/>`,
    over: `<g transform="translate(0 -95)" stroke="#1d1a22" stroke-width="2"><path d="M0 0L-13 -7V7Z M0 0L13 -7V7Z" fill="#3a3542"/><circle r="3.4" fill="#3a3542"/></g>
${btn(-6, -54, 4.2, GOLD.base, GOLD.ink)}${btn(-7, -40, 4.2, GOLD.base, GOLD.ink)}`,
  });
}

// Fur coat: fluffy scalloped edges, soft fur strokes, a big collar and two pompom ties.
function furcoat(p, u) {
  const sc = (y0, n, x0, step, r) => Array.from({ length: n }, (_, i) => `<circle cx="${x0 + i * step}" cy="${y0}" r="${r}"/>`).join('');
  const tufts = [[-50, -76], [-24, -60], [40, -70], [60, -52], [-62, -48], [20, -86], [-40, -96], [52, -96], [10, -58]]
    .map(([x, y]) => `<path d="M${x} ${y}q4 -6 9 -2M${x + 3} ${y + 7}q5 -5 9 -1"/>`).join('');
  const reg = hem(-44, 6);
  const trim = Array.from({ length: 14 }, (_, i) => { const x = -78 + i * 12; return `<circle cx="${x}" cy="${(-44 + 6 * (1 - (x / 110) ** 2) - (i % 2) * 2).toFixed(1)}" r="7.5"/>`; }).join('');
  return base(p, u, {
    defs: vg(u + 'g', p.light, p.base, p.dark), fill: `url(#${u}g)`, region: reg, puff: 1.05, vol: .18,
    inner: `<g fill="none" stroke="${p.light}" stroke-width="2.6" opacity=".9">${tufts}</g><g fill="none" stroke="${p.dark}" stroke-width="2" opacity=".6">${tufts.replace(/M(-?\d+) (-?\d+)/g, (m, x, y) => `M${+x + 2} ${+y + 3}`)}</g>`,
    over: `<g clip-path="url(#${u}c)"><g fill="${p.light}" stroke="${p.ink}" stroke-width="2.2">${trim}</g></g>
<g fill="${p.ink}" stroke="${p.ink}" stroke-width="5.5">${sc(-112, 8, -63, 18, 13)}${sc(-98, 6, -45, 18, 12)}</g><g fill="${p.base}">${sc(-112, 8, -63, 18, 13)}${sc(-98, 6, -45, 18, 12)}</g>
<g fill="${p.light}" opacity=".8">${sc(-115, 8, -66, 18, 5)}${sc(-101, 6, -48, 18, 4.5)}</g>
<path d="M-6 -88Q-10 -76 -14 -68M6 -88Q10 -76 14 -66" fill="none" stroke="${p.ink}" stroke-width="2.2"/>
<g fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2"><circle cx="-14" cy="-64" r="6"/><circle cx="14" cy="-62" r="6"/></g>
<circle cx="-16" cy="-66" r="2" fill="#fff"/><circle cx="12" cy="-64" r="2" fill="#fff"/>`,
  });
}

// ---------- 17–20: ★59 ----------
// Tailcoat: satin lapels, a pleated shirt with a bow tie, gold buttons, a gem brooch, tails beside the paws.
function tailcoat(p, u) {
  const reg = coat(-12, -48);
  const gm = { base: p.accent, light: '#fff', dark: p.accentInk, ink: p.accentInk };
  return base(p, u, {
    defs: `${vg(u + 'g', p.light, p.base, p.dark)}${gemGrad(u + 'm', gm)}<linearGradient id="${u}l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${p.dark}"/><stop offset=".5" stop-color="${p.light}"/><stop offset="1" stop-color="${p.dark}"/></linearGradient>`,
    fill: `url(#${u}g)`, region: reg, vol: .22,
    inner: `<path d="M-30 -112Q-18 -76 -14 -54H14Q18 -76 30 -112Z" fill="#fbf8f2"/>
<path d="M-6 -96V-56M6 -96V-56" stroke="#d8d0c4" stroke-width="1.8"/>
<g fill="url(#${u}l)" stroke="${p.ink}" stroke-width="2.6"><path d="M-32 -114Q-18 -76 -14 -54L-24 -48L-44 -84L-34 -92Z"/><path d="M32 -114Q18 -76 14 -54L24 -48L44 -84L34 -92Z"/></g>
<path d="M-14 -54Q0 -56 14 -54L10 -46Q0 -48 -10 -46Z" fill="${p.dark}" stroke="${p.ink}" stroke-width="2"/>
<path d="M-56 -12Q-50 -30 -40 -44M56 -12Q50 -30 40 -44" fill="none" stroke="${p.ink}" stroke-width="2.4"/>
<path d="M-8 -82Q12 -72 30 -76" fill="none" stroke="${GOLD.ink}" stroke-width="3.6"/><path d="M-8 -82Q12 -72 30 -76" fill="none" stroke="${GOLD.base}" stroke-width="2" stroke-dasharray="2.5 1.5"/>`,
    over: `<g transform="translate(0 -96)" stroke="${p.ink}" stroke-width="2.2"><path d="M0 0L-15 -8V8Z M0 0L15 -8V8Z" fill="${p.accent}"/><circle r="3.8" fill="${p.accentInk}"/></g>
${[-86, -72, -60].map((y) => btn(0, y, 2.6, '#fff', '#9a8f86', false)).join('')}
${[-66, -56].map((y) => btn(-36, y, 3.8, GOLD.base, GOLD.ink) + btn(36, y, 3.8, GOLD.base, GOLD.ink)).join('')}
${gem(-30, -94, 7, gm, u + 'm')}${spark(-42, -104, 6)}${spark(48, -60, 5, GOLD.light)}`,
  });
}

// Hussar jacket: gold frogging across the chest, three rows of gold buttons, braided collar, an order star.
function hussar(p, u) {
  const reg = hem(-44, 6);
  const gm = { base: p.accent, light: '#fff', dark: p.accentInk, ink: p.accentInk };
  const frogs = [-96, -84, -72, -60].map((y, i) => {
    const w = 40 - i * 3;
    return `<path d="M${-w} ${y}H${w}M${-w} ${y}q-6 -5 -2 -8q5 0 2 8M${w} ${y}q6 -5 2 -8q-5 0 -2 8"/>`;
  }).join('');
  const studs = [-96, -84, -72, -60].map((y, i) => [-(40 - i * 3), 0, 40 - i * 3].map((x) => `<circle cx="${x}" cy="${y}" r="3.2"/>`).join('')).join('');
  return base(p, u, {
    defs: `${vg(u + 'g', p.light, p.base, p.dark)}${gemGrad(u + 'm', gm)}`, fill: `url(#${u}g)`, region: reg, vol: .2,
    inner: `<path d="${band(-44, 6, 8)}" fill="${GOLD.dark}"/><path d="M-110 -48Q0 -34 110 -48" stroke="${GOLD.light}" stroke-width="1.8" fill="none"/>
<g fill="none" stroke="${GOLD.ink}" stroke-width="5.4">${frogs}</g><g fill="none" stroke="${GOLD.base}" stroke-width="3">${frogs}</g>
<g fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.6">${studs}</g>
<g fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.6"><path d="M-74 -96Q-60 -100 -50 -110L-52 -86Q-64 -80 -76 -82Z"/><path d="M76 -96Q62 -100 52 -110L54 -86Q66 -80 78 -82Z"/></g>
<path d="M-74 -82V-72M-68 -82V-70M-62 -84V-72M-56 -86V-74M76 -82V-72M70 -82V-70M64 -84V-72M58 -86V-74" stroke="${GOLD.dark}" stroke-width="3"/>`,
    over: `<path d="M-30 -112Q0 -86 30 -112" fill="none" stroke="${GOLD.ink}" stroke-width="12"/><path d="M-30 -112Q0 -86 30 -112" fill="none" stroke="${GOLD.base}" stroke-width="7"/>
<path d="M-30 -112Q0 -86 30 -112" fill="none" stroke="${GOLD.light}" stroke-width="2" stroke-dasharray="3 3"/>
<g transform="translate(-46 -64)"><path d="M0 -11L3 -3L11 0L3 3L0 11L-3 3L-11 0L-3 -3Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.6"/></g>${gem(-46, -64, 5, gm, u + 'm')}
${spark(48, -100, 6)}${spark(-52, -102, 4.5, GOLD.light)}`,
  });
}

// Ball gown: sweetheart bodice, a gem belt, a ruffled skirt that flares beside the paws, sparkles.
function ballgown(p, u) {
  const gm = { base: p.accent, light: '#fff', dark: p.accentInk, ink: p.accentInk };
  const bodice = 'M-110 -66V-104Q-60 -110 -40 -96Q-20 -106 0 -92Q20 -106 40 -96Q60 -110 110 -104V-66Z';
  const skirt = 'M-40 -66Q-10 -60 0 -62Q10 -60 40 -66Q70 -60 96 -20Q102 -6 92 -6Q84 -14 76 -6Q68 -14 60 -8Q54 -34 34 -42Q0 -48 -34 -42Q-54 -34 -60 -8Q-68 -14 -76 -6Q-84 -14 -92 -6Q-102 -6 -96 -20Q-70 -60 -40 -66Z';
  return `<defs>${vg(u + 'g', p.light, p.base, p.dark)}${gemGrad(u + 'm', gm)}<clipPath id="${u}c"><path d="${TORSO}"/></clipPath>
<radialGradient id="${u}s" cx=".5" cy="0" r="1"><stop offset="0" stop-color="${p.light}"/><stop offset=".6" stop-color="${p.base}"/><stop offset="1" stop-color="${p.dark}"/></radialGradient></defs>
<path d="${skirt}" fill="url(#${u}s)" stroke="${p.ink}" stroke-width="3.4"/>
<path d="M-50 -56Q-70 -36 -80 -14M50 -56Q70 -36 80 -14M-24 -58Q-44 -48 -50 -38M24 -58Q44 -48 50 -38" fill="none" stroke="${p.dark}" stroke-width="2.4" opacity=".7"/>
<path d="M-66 -38Q-78 -26 -84 -14M62 -44Q72 -32 76 -22" fill="none" stroke="#fff" stroke-width="3.4" opacity=".55"/>
<g clip-path="url(#${u}c)"><path d="${bodice}" fill="url(#${u}g)" stroke="${p.ink}" stroke-width="3.4"/>${VOL(p.ink, .16)}
<path d="M-40 -96Q-30 -80 -24 -66M40 -96Q30 -80 24 -66M0 -92V-66" fill="none" stroke="${p.dark}" stroke-width="2" opacity=".6"/>
<path d="M-110 -70Q0 -60 110 -70" fill="none" stroke="${GOLD.ink}" stroke-width="9"/><path d="M-110 -70Q0 -60 110 -70" fill="none" stroke="${GOLD.base}" stroke-width="5"/></g>
${gem(0, -66, 7.5, gm, u + 'm')}${[-30, 30].map((x) => `<circle cx="${x}" cy="-67" r="3" fill="#fff" stroke="${GOLD.ink}" stroke-width="1.4"/>`).join('')}
${spark(-72, -30, 6)}${spark(78, -40, 5)}${spark(-50, -88, 4.5)}${spark(84, -14, 4, GOLD.light)}${spark(-86, -20, 3.5, GOLD.light)}`;
}

// Starry robe: deep night colour sprinkled with gold stars, gold-trimmed wrap front, a sash and a moon brooch.
function starrobe(p, u) {
  const reg = coat(-14, -46);
  const gm = { base: p.accent, light: '#fff', dark: p.accentInk, ink: p.accentInk };
  const star = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -7L2 -2L7.5 -2L3 1.5L4.8 7L0 3.8L-4.8 7L-3 1.5L-7.5 -2L-2 -2Z"/>`;
  return base(p, u, {
    defs: `${vg(u + 'g', p.light, p.base, p.dark)}${gemGrad(u + 'm', gm)}<pattern id="${u}p" width="40" height="34" patternUnits="userSpaceOnUse"><g fill="${GOLD.base}">${star(8, 8, .7)}<circle cx="28" cy="10" r="1.6"/>${star(30, 26, .5)}<circle cx="12" cy="26" r="1.2"/></g></pattern>`,
    fill: `url(#${u}g)`, region: reg, vol: .22,
    inner: `<path d="${reg}" fill="url(#${u}p)"/>
<path d="M34 -120L-9 -86M-34 -120L18 -50" fill="none" stroke="${GOLD.ink}" stroke-width="10"/><path d="M34 -120L-9 -86M-34 -120L18 -50" fill="none" stroke="${GOLD.base}" stroke-width="6"/>
<path d="M-110 -60Q0 -48 110 -60" fill="none" stroke="${p.ink}" stroke-width="10"/><path d="M-110 -60Q0 -48 110 -60" fill="none" stroke="${p.accent}" stroke-width="6"/>
<path d="M44 -56Q48 -40 44 -28M50 -56Q56 -42 54 -30" fill="none" stroke="${p.accentInk}" stroke-width="4"/><path d="M44 -56Q48 -40 44 -28M50 -56Q56 -42 54 -30" fill="none" stroke="${p.accent}" stroke-width="2"/>`,
    over: `<g transform="translate(-32 -84)"><path d="M4 -12A12 12 0 1 0 4 12A9 9 0 1 1 4 -12Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2"/></g>${gem(-27, -84, 4, gm, u + 'm')}
<g fill="${GOLD.light}">${spark(52, -96, 6)}${spark(-58, -48, 4.5)}${spark(66, -30, 4)}</g>`,
  });
}

// ---------- 21–24: ★99 ----------
// Royal mantle: velvet panels to the floor, an ermine cape on the shoulders, a gold chain with a big gem, a glow.
function mantle(p, u) {
  const gm = { base: p.accent, light: '#fff', dark: p.accentInk, ink: p.accentInk };
  const panelL = 'M-40 -120Q-62 -110 -84 -96Q-106 -50 -104 -4H-52Q-60 -40 -46 -66Q-30 -90 -36 -120Z';
  const panelR = panelL.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (m, x, y) => `${-x} ${y}`).replace(/[HV]-?\d+/g, (m) => (m[0] === 'H' ? `H${-m.slice(1)}` : m));
  const spots = [[-66, -96], [-40, -90], [-14, -86], [14, -86], [40, -90], [66, -96], [-80, -84], [80, -84], [-54, -80], [54, -80]]
    .map(([x, y]) => `<path d="M${x} ${y}l-2 6l2 -2l2 2Z"/>`).join('');
  const ermine = 'M-88 -116Q0 -142 88 -116Q98 -98 92 -80Q76 -70 64 -78Q52 -68 40 -76Q28 -66 14 -74Q0 -66 -14 -74Q-28 -66 -40 -76Q-52 -68 -64 -78Q-76 -70 -92 -80Q-98 -98 -88 -116Z';
  const chain = Array.from({ length: 9 }, (_, i) => { const t = i / 8; const x = -40 + 80 * t; const y = -86 + 30 * Math.sin(Math.PI * t); return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2"/>`; }).join('');
  return `<defs>${vg(u + 'g', p.light, p.base, p.dark)}${gemGrad(u + 'm', gm)}
<linearGradient id="${u}e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e4dcd0"/></linearGradient></defs>
<g fill="none" stroke="${GOLD.light}" stroke-linejoin="round"><path d="${panelL}${panelR}" stroke-width="22" opacity=".2"/><path d="${panelL}${panelR}" stroke-width="11" opacity=".35"/></g>
<g stroke="${p.ink}" stroke-width="3.4" fill="url(#${u}g)"><path d="${panelL}"/><path d="${panelR}"/></g>
<g fill="none" stroke="${GOLD.base}" stroke-width="4"><path d="M-50 -6Q-58 -40 -44 -66Q-36 -80 -38 -100M50 -6Q58 -40 44 -66Q36 -80 38 -100"/></g>
<path d="M-92 -70Q-98 -40 -96 -14M88 -60Q94 -36 92 -14" fill="none" stroke="#fff" stroke-width="4" opacity=".35"/>
<path d="M-104 -4H-52M104 -4H52" stroke="${GOLD.ink}" stroke-width="7"/><path d="M-104 -4H-52M104 -4H52" stroke="${GOLD.base}" stroke-width="3.5"/>
<path d="${ermine}" fill="url(#${u}e)" stroke="#7a6a5c" stroke-width="3"/><g fill="#2a2228">${spots}</g>
<g fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.5">${chain}</g>
<circle cy="-50" r="12" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.4"/>${gem(0, -50, 8.5, gm, u + 'm')}
${spark(-110, -60, 8, GOLD.light)}${spark(112, -88, 7, GOLD.light)}${spark(-72, -132, 5)}${spark(96, -30, 5)}${spark(-26, -36, 4.5)}${spark(30, -102, 4)}`;
}

// Sequin gown: sequin scales, a gem necklace line, a belt with a big gem, a flared skirt, a golden glow.
function sequins(p, u) {
  const gm = { base: p.accent, light: '#fff', dark: p.accentInk, ink: p.accentInk };
  const reg = 'M-110 -170H110V-20Q102 -8 92 -6Q84 -14 76 -6Q68 -14 60 -8Q54 -34 34 -42Q0 -48 -34 -42Q-54 -34 -60 -8Q-68 -14 -76 -6Q-84 -14 -92 -6Q-102 -8 -110 -20Z';
  const skirt = 'M-52 -64Q-80 -50 -98 -16Q-102 -6 -92 -6Q-84 -14 -76 -6Q-68 -14 -60 -8Q-54 -34 -34 -42Q0 -48 34 -42Q54 -34 60 -8Q68 -14 76 -6Q84 -14 92 -6Q102 -6 98 -16Q80 -50 52 -64Z';
  return `<defs>${vg(u + 'g', p.light, p.base, p.dark)}${gemGrad(u + 'm', gm)}<clipPath id="${u}c"><path d="${TORSO}"/></clipPath><clipPath id="${u}k"><path d="${skirt}"/></clipPath><clipPath id="${u}b"><path d="M-110 -170H110V-56H-110Z"/></clipPath>
<pattern id="${u}q" width="10" height="8" patternUnits="userSpaceOnUse"><path d="M0 0Q5 9 10 0" fill="none" stroke="${p.dark}" stroke-width="1.4"/><circle cx="3.5" cy="2.5" r="1.3" fill="#fff" opacity=".75"/><path d="M-5 4Q0 13 5 4M5 4Q10 13 15 4" fill="none" stroke="${p.dark}" stroke-width="1.4" opacity=".6"/></pattern></defs>
<g clip-path="url(#${u}c)" fill="none" stroke="${GOLD.light}"><path d="${TORSO}" stroke-width="24" opacity=".2"/><path d="${TORSO}" stroke-width="12" opacity=".3"/></g>
<path d="${skirt}" fill="url(#${u}g)" stroke="${p.ink}" stroke-width="7"/>
<g clip-path="url(#${u}c)"><path d="M-110 -170H110V-56H-110Z" fill="url(#${u}g)"/><path d="M-110 -170H110V-56H-110Z" fill="url(#${u}q)"/>${VOL(p.ink, .16)}
<path d="M-110 -56H110" stroke="${p.ink}" stroke-width="7"/></g>
<g clip-path="url(#${u}k)"><path d="${skirt}" fill="url(#${u}q)"/><path d="M-60 -50Q-78 -34 -86 -16M58 -54Q74 -38 80 -22" fill="none" stroke="#fff" stroke-width="4" opacity=".5"/></g>
<path d="${skirt}" fill="none" stroke="${p.ink}" stroke-width="3.4"/><g clip-path="url(#${u}b)"><path d="${TORSO}" fill="none" stroke="${p.ink}" stroke-width="3.6"/></g>
<path d="M-56 -60Q0 -50 56 -60" fill="none" stroke="${GOLD.ink}" stroke-width="10"/><path d="M-56 -60Q0 -50 56 -60" fill="none" stroke="${GOLD.base}" stroke-width="6"/>
<path d="M-36 -108Q0 -82 36 -108" fill="none" stroke="${GOLD.ink}" stroke-width="6"/><path d="M-36 -108Q0 -82 36 -108" fill="none" stroke="${GOLD.base}" stroke-width="3"/>
${[-22, 0, 22].map((x, i) => `<circle cx="${x}" cy="${i === 1 ? -95 : -98}" r="3.4" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.4"/>`).join('')}
<circle cy="-56" r="10" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.2"/>${gem(0, -56, 7.5, gm, u + 'm')}
${spark(-96, -46, 8, GOLD.light)}${spark(100, -66, 7, GOLD.light)}${spark(-40, -78, 5)}${spark(46, -88, 4.5)}${spark(70, -24, 5)}${spark(-66, -28, 4)}${spark(-104, -94, 4.5, GOLD.light)}`;
}

// Royal doublet: gold-embroidered front edges, a lace jabot, gem buttons, fringed epaulettes, an order star, a glow.
function doublet(p, u) {
  const reg = coat(-10, -46);
  const gm = { base: p.accent, light: '#fff', dark: p.accentInk, ink: p.accentInk };
  const curl = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s} 1)" d="M0 0q8 -2 8 -8q0 -5 -5 -4q-3 1 -1 4"/>`;
  const lace = [-94, -84, -74, -64].map((y, i) => `<path d="M${-15 + i * 2} ${y}Q-8 ${y + 11} 0 ${y + 5}Q8 ${y + 11} ${15 - i * 2} ${y}Q0 ${y - 4} ${-15 + i * 2} ${y}Z"/>`).join('');
  return base(p, u, {
    defs: `${vg(u + 'g', p.light, p.base, p.dark)}${gemGrad(u + 'm', gm)}<pattern id="${u}d" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M6 2l1.4 4l-1.4 4l-1.4 -4Z" fill="${p.light}" opacity=".35"/></pattern>`,
    fill: `url(#${u}g)`, region: reg, vol: .22, under: aura(u, GOLD.light),
    inner: `<path d="${reg}" fill="url(#${u}d)"/>
<path d="M-24 -116Q-16 -70 -24 -46Q-40 -30 -56 -10M24 -116Q16 -70 24 -46Q40 -30 56 -10" fill="none" stroke="${GOLD.ink}" stroke-width="13"/>
<path d="M-24 -116Q-16 -70 -24 -46Q-40 -30 -56 -10M24 -116Q16 -70 24 -46Q40 -30 56 -10" fill="none" stroke="${GOLD.base}" stroke-width="9"/>
<g fill="none" stroke="${GOLD.dark}" stroke-width="1.8">${[-84, -68, -52].map((y) => curl(-21, y, 1) + curl(21, y, -1)).join('')}</g>
<path d="M-24 -116Q-16 -70 -24 -46M24 -116Q16 -70 24 -46" fill="none" stroke="${GOLD.light}" stroke-width="1.6"/>
<g fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.8"><path d="M-78 -98Q-62 -104 -50 -112L-52 -88Q-66 -82 -80 -84Z"/><path d="M80 -98Q64 -104 52 -112L54 -88Q68 -82 82 -84Z"/></g>
<path d="M-78 -84V-72M-72 -84V-70M-66 -85V-71M-60 -86V-72M-54 -88V-76M80 -84V-72M74 -84V-70M68 -85V-71M62 -86V-72M56 -88V-76" stroke="${GOLD.base}" stroke-width="3.4"/>`,
    over: `<g fill="#fffdf8" stroke="#9a8f86" stroke-width="1.8">${lace}</g>
${[-70, -58, -46].map((y) => `<circle cx="-19" cy="${y}" r="4.6" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.6"/><circle cx="-19" cy="${y}" r="2.8" fill="url(#${u}m)" stroke="${gm.ink}" stroke-width="1"/>`).join('')}
<g transform="translate(46 -70)"><path d="M0 -14L3.5 -4L14 0L3.5 4L0 14L-3.5 4L-14 0L-3.5 -4Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="1.8"/><path d="M-9 -9L9 9M9 -9L-9 9" stroke="${GOLD.dark}" stroke-width="3"/></g>${gem(46, -70, 6, gm, u + 'm')}
${spark(-96, -64, 7, GOLD.light)}${spark(100, -100, 6.5, GOLD.light)}${spark(-60, -24, 5)}${spark(84, -30, 4.5)}${spark(-36, -104, 4)}`,
  });
}

// Firebird attire: rows of glowing feathers with gold eyes, flame shoulder plumes, a gold collar with a big gem.
function firebird(p, u) {
  const gm = { base: p.accent, light: '#fff', dark: p.accentInk, ink: p.accentInk };
  const reg = coat(-14, -46);
  const feather = (x, y, s) => `<path transform="translate(${x} ${y}) scale(${s})" d="M0 14Q-11 4 -9 -6Q-4 -12 0 -14Q4 -12 9 -6Q11 4 0 14Z"/>`;
  const scale = (x, y) => `<path d="M${x} ${y}Q${x} ${y + 14} ${x + 9} ${y + 16}Q${x + 18} ${y + 14} ${x + 18} ${y}" fill="url(#${u}e)" stroke="${p.dark}" stroke-width="1.6"/><circle cx="${x + 9}" cy="${y + 7}" r="1.9" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width=".8"/>`;
  const plume = (s) => `<g transform="scale(${s} 1)"><path d="M-52 -104Q-84 -126 -112 -118Q-96 -110 -94 -100Q-112 -100 -122 -86Q-102 -84 -96 -74Q-108 -66 -110 -52Q-86 -62 -66 -76Z" fill="url(#${u}f)" stroke="${p.ink}" stroke-width="3"/>
<path d="M-60 -92Q-82 -104 -104 -106M-64 -84Q-86 -88 -108 -84" fill="none" stroke="${GOLD.light}" stroke-width="2.2"/></g>`;
  return base(p, u, {
    defs: `${vg(u + 'g', p.light, p.base, p.dark)}${gemGrad(u + 'm', gm)}<linearGradient id="${u}f" x1="1" y1="0" x2="0" y2="0"><stop offset="0" stop-color="${p.base}"/><stop offset=".6" stop-color="${p.light}"/><stop offset="1" stop-color="${GOLD.light}"/></linearGradient>
<radialGradient id="${u}e" cx=".5" cy=".4" r=".6"><stop offset="0" stop-color="${GOLD.light}"/><stop offset=".6" stop-color="${p.light}"/><stop offset="1" stop-color="${p.base}"/></radialGradient>
<pattern id="${u}p" x="-9" y="-120" width="18" height="32" patternUnits="userSpaceOnUse">${scale(0, 0)}${scale(-9, 16)}${scale(9, 16)}</pattern>`,
    fill: `url(#${u}g)`, region: reg, vol: .18, under: `${aura(u, GOLD.light)}${plume(1)}${plume(-1)}`,
    inner: `<path d="${reg}" fill="url(#${u}p)"/>
<g fill="url(#${u}e)" stroke="${p.dark}" stroke-width="2">${feather(-62, -24, 1.4)}${feather(-48, -28, 1.2)}${feather(62, -24, 1.4)}${feather(48, -28, 1.2)}</g>`,
    over: `<path d="M-40 -112Q0 -80 40 -112L46 -102Q0 -66 -46 -102Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.6"/>
<path d="M-40 -106Q0 -76 40 -106" fill="none" stroke="${GOLD.light}" stroke-width="2"/>
${[-28, 28].map((x) => `<circle cx="${x}" cy="-96" r="3.6" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.4"/>`).join('')}${gem(0, -84, 9, gm, u + 'm')}
${spark(-120, -110, 7, GOLD.light)}${spark(118, -64, 7, GOLD.light)}${spark(-84, -34, 5)}${spark(88, -44, 4.5)}${spark(-20, -48, 4)}${spark(64, -122, 4.5)}`,
  });
}

// ---------- palettes for the special tiers ----------
const T = {
  yellow: { ...C.mustard, name: { m: 'жёлтый', f: 'жёлтая', n: 'жёлтое', pl: 'жёлтые' }, base: '#ffd23f', light: '#fff2a0', dark: '#e0a514', accent: '#ff8a6b', accentInk: '#7c2a17' },
  denim: { ...C.sky, name: { m: 'голубой', f: 'голубая', n: 'голубое', pl: 'голубые' }, base: '#6f9fd6', light: '#b9d4f2', dark: '#4a77ad', ink: '#1f3a5c', accent: '#f2b25a', accentInk: '#8a5a14' },
  wine: P('бордовый', 'бордовая', 'бордовое', 'бордовые', '#a32644', '#e06a86', '#6e1028', '#3a0614', '#ffd25e', '#8f5a12'),
  purple: P('фиолетовый', 'фиолетовая', 'фиолетовое', 'фиолетовые', '#7a45c4', '#b996f0', '#542a94', '#2a1350', '#ffd25e', '#8f5a12'),
  smoky: P('дымчатый', 'дымчатая', 'дымчатое', 'дымчатые', '#b9b6c4', '#eeedf3', '#8e8a9c', '#4a4658', '#ff8fb1', '#8a2546'),
  ginger: P('рыжий', 'рыжая', 'рыжее', 'рыжие', '#f0a060', '#ffd9b0', '#c9733a', '#6a3412', '#7fe0d0', '#1f6b60'),
  midnight: P('полуночный', 'полуночная', 'полуночное', 'полуночные', '#2b2f6b', '#5a63b8', '#181a45', '#0b0c26', '#ff6b8a', '#7a1630'),
};
// Legendary: fabric colour + gem.
const RUBY = { accent: '#ff3d5e', accentInk: '#7a0a22' };
const SAPPHIRE = { accent: '#4d8dff', accentInk: '#102a75' };
const EMERALD = { accent: '#2fe08a', accentInk: '#0a5a30' };
const AMETHYST = { accent: '#c27bff', accentInk: '#4a1a7a' };
const DIAMOND = { accent: '#d8f6ff', accentInk: '#3c6a85' };
const L = {
  scarlet: P('алый', 'алая', 'алое', 'алые', '#d9283c', '#ff8a8a', '#9c1426', '#4e0812', ...Object.values(SAPPHIRE)),
  royal: P('пурпурный', 'пурпурная', 'пурпурное', 'пурпурные', '#8a2a9e', '#d184e0', '#5c1670', '#2e0838', ...Object.values(EMERALD)),
  blue: P('синий', 'синяя', 'синее', 'синие', '#2b4fc0', '#86a4f2', '#1a3184', '#0b1645', ...Object.values(RUBY)),
  green: P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#16975a', '#7ee0aa', '#0b6338', '#04301a', ...Object.values(RUBY)),
  night: P('чёрный', 'чёрная', 'чёрное', 'чёрные', '#2e2a36', '#6e6880', '#19161e', '#08070a', ...Object.values(AMETHYST)),
  gold: P('золотой', 'золотая', 'золотое', 'золотые', '#ffc537', '#fff196', '#d8931e', '#7a4512', ...Object.values(RUBY)),
  silver: P('серебряный', 'серебряная', 'серебряное', 'серебряные', '#c9ced8', '#f8f9fc', '#959caa', '#4b5160', ...Object.values(SAPPHIRE)),
  rosegold: P('розово-золотой', 'розово-золотая', 'розово-золотое', 'розово-золотые', '#f2a7a0', '#ffe0d6', '#c9736c', '#6e3530', ...Object.values(EMERALD)),
  azure: P('лазурный', 'лазурная', 'лазурное', 'лазурные', '#3fb6e8', '#b8ecff', '#1f7fb3', '#0c3a55', ...Object.values(DIAMOND)),
  ruby: P('рубиновый', 'рубиновая', 'рубиновое', 'рубиновые', '#c4163c', '#ff7a94', '#850a26', '#420412', ...Object.values(DIAMOND)),
  fire: P('огненный', 'огненная', 'огненное', 'огненные', '#f0502a', '#ffb347', '#b02814', '#5a1006', ...Object.values(SAPPHIRE)),
  lazure: P('лазурный', 'лазурная', 'лазурное', 'лазурные', '#1f8fd8', '#7ee8ff', '#145c9a', '#082a4a', ...Object.values(RUBY)),
  emerald: P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#18a860', '#a8f07a', '#0c6a3a', '#043018', ...Object.values(AMETHYST)),
  moon: P('лунный', 'лунная', 'лунное', 'лунные', '#9a8ad8', '#eef0ff', '#6a5aa8', '#2c2258', ...Object.values(DIAMOND)),
  rose: P('розовый', 'розовая', 'розовое', 'розовые', '#ef5a9a', '#ffc0dc', '#b22a68', '#560c30', ...Object.values(EMERALD)),
};

export const MODELS = [
  { name: 'Футболка', gender: 'f', colors: [C.white, C.sky, C.rose, C.mint, C.black], draw: tee },
  { name: 'Рубашка', gender: 'f', colors: [C.sky, C.white, C.mint, C.lavender, C.coral], draw: shirt },
  { name: 'Худи', gender: 'n', colors: [C.lavender, C.sky, C.coral, C.mint, C.black], draw: hoodie },
  { name: 'Жилетка', gender: 'f', colors: [C.mustard, C.navy, C.rose, C.emerald, C.chocolate], draw: vest },
  { name: 'Тельняшка', gender: 'f', colors: [C.navy, C.red, C.sky, C.black, C.emerald], draw: stripes },
  { name: 'Пижама', gender: 'f', colors: [C.sky, C.rose, C.lavender, C.mint, T.yellow], draw: pyjama },
  { name: 'Комбинезон', gender: 'm', colors: [T.denim, C.navy, C.rose, C.mustard, C.mint], draw: overalls },
  { name: 'Зимний свитер', gender: 'm', colors: [C.red, C.navy, C.emerald, C.chocolate, C.lavender], draw: winter },
  { name: 'Дождевик', gender: 'm', colors: [T.yellow, C.red, C.sky, C.rose, C.emerald], draw: raincoat },
  { name: 'Джинсовка', gender: 'f', colors: [T.denim, C.navy, C.black, C.rose, C.lavender], draw: denim },
  { name: 'Кардиган', gender: 'm', colors: [C.mustard, C.mint, C.rose, C.chocolate, C.lavender], draw: cardigan },
  { name: 'Олимпийка', gender: 'f', colors: [C.red, C.navy, C.emerald, C.black, C.lavender], draw: track },
  { name: 'Пуховик', gender: 'm', colors: [C.red, C.sky, C.black, C.mustard, C.lavender], draw: puffer },
  { name: 'Шёлковая блуза', gender: 'f', colors: [C.white, C.rose, C.sky, C.lavender, C.emerald], draw: blouse },
  { name: 'Бархатный пиджак', gender: 'm', colors: [T.wine, C.navy, C.emerald, T.purple, C.black], draw: blazer },
  { name: 'Шубка', gender: 'f', colors: [C.white, C.chocolate, T.smoky, C.rose, T.ginger], draw: furcoat },
  { name: 'Фрак', gender: 'm', colors: [C.black, C.navy, T.wine, C.white, C.emerald], draw: tailcoat },
  { name: 'Гусарский мундир', gender: 'm', colors: [C.red, C.navy, C.emerald, C.white, C.black], draw: hussar },
  { name: 'Бальное платье', gender: 'n', colors: [C.rose, C.sky, C.lavender, C.mint, C.red], draw: ballgown },
  { name: 'Звёздный халат', gender: 'm', colors: [T.midnight, T.purple, C.black, C.emerald, T.wine], draw: starrobe },
  { name: 'Королевская мантия', gender: 'f', colors: [L.scarlet, L.royal, L.blue, L.green, L.night], draw: mantle },
  { name: 'Платье в блёстках', gender: 'n', colors: [L.gold, L.silver, L.rosegold, L.azure, L.ruby], draw: sequins },
  { name: 'Королевский камзол', gender: 'm', colors: [L.blue, L.scarlet, L.green, L.royal, L.night], draw: doublet },
  { name: 'Наряд жар-птицы', gender: 'm', colors: [L.fire, L.lazure, L.emerald, L.moon, L.rose], draw: firebird },
];
