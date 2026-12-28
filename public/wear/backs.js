// Аксессуары на спину (section `backs`, slot back). 24 models: 01–04 for coins (30/60/100/180 🪙),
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
// Never remove or reorder models: the place in the list is the item id (w_backs_01_1 … w_backs_24_5).
// Look at it: `node scripts/wardrobe-preview.mjs backs` → shots/wardrobe-backs.png
//
// COORDINATES: body space (as clothes.js): origin on the floor under the cat, up is negative.
// Drawn BEHIND the whole cat (behind the tail too): wings, backpacks, capes peek out from behind
// the torso (x ≈ -80…86, y ≈ -142…-6) and the head (≈ x -110…110, y -270…-105).
// Room to spread: x ≈ -175…175, y ≈ -230…0 (the picture ends at ±200 and a wise cat is 9% bigger). The tail is on the right (x 40…165).
// Things that cross the chest (backpack straps) belong to the art too: draw them in this slot
// only behind the body, or keep them simple.
import { PALETTES as C, grad, rgrad, heart } from './kit.js';

// ---------- helpers ----------
const P = (m, f, n, pl, base, light, dark, ink, accent, accentInk) =>
  ({ name: { m, f, n, pl }, base, light, dark, ink, accent, accentInk });
const r1 = (v) => Math.round(v * 10) / 10;
const ln = (p, w = 3.4) => `stroke="${p.ink}" stroke-width="${w}"`;
/** The same fragment on both sides (no ids inside!). */
const both = (inner) => `<g transform="scale(-1 1)">${inner}</g>${inner}`;
/** Four-point twinkle. */
const spark = (x, y, r, fill = '#fff', o = 1) => {
  const k = r1(r * .2);
  return `<path transform="translate(${x} ${y})" d="M0 ${-r}Q${k} ${-k} ${r} 0Q${k} ${k} 0 ${r}Q${-k} ${k} ${-r} 0Q${-k} ${-k} 0 ${-r}Z" fill="${fill}"${o < 1 ? ` opacity="${o}"` : ''}/>`;
};
/** Round faceted gem with a glint. */
const gem = (x, y, r, fill, ink) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${ink}" stroke-width="2.4"/>`
  + `<path d="M${r1(x - r * .45)} ${r1(y - r * .1)}L${x} ${r1(y - r * .55)}L${r1(x + r * .45)} ${r1(y - r * .1)}" fill="none" stroke="#fff" stroke-width="1.6" opacity=".7"/>`
  + `<circle cx="${r1(x - r * .35)}" cy="${r1(y - r * .35)}" r="${r1(r * .28)}" fill="#fff" opacity=".9"/>`;
/** Five-point star centred on x,y. */
const star = (x, y, r, fill, ink, w = 2) => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * .45 : r;
    pts.push(`${r1(x + q * Math.cos(a))} ${r1(y + q * Math.sin(a))}`);
  }
  return `<path d="M${pts.join('L')}Z" fill="${fill}"${ink ? ` stroke="${ink}" stroke-width="${w}"` : ''}/>`;
};
/** Soft round glow behind the whole piece. */
const aura = (u, color, cx, cy, rx, ry, o = .7) => `<radialGradient id="${u}g"><stop offset=".35" stop-color="${color}" stop-opacity="${o}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`
  + `@@<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${u}g)"/>`;
const auraParts = (s) => s.split('@@');

// gold metal shared by the top tiers
const GOLD = { base: '#ffc537', light: '#fff4a8', dark: '#d8931e', ink: '#7a4512' };
const gemP = (m, f, n, pl, accent, accentInk, extra = {}) => ({ name: { m, f, n, pl }, ...GOLD, accent, accentInk, ...extra });
const GEMS = [
  gemP('рубиновый', 'рубиновая', 'рубиновое', 'рубиновые', '#ff3d6e', '#8a0f33'),
  gemP('сапфировый', 'сапфировая', 'сапфировое', 'сапфировые', '#3d7bff', '#132f7a'),
  gemP('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#2fd17f', '#0c5a33'),
  gemP('аметистовый', 'аметистовая', 'аметистовое', 'аметистовые', '#b05cff', '#4d1a80'),
  gemP('бриллиантовый', 'бриллиантовая', 'бриллиантовое', 'бриллиантовые', '#dff8ff', '#3f7d90'),
];
const FIRE = [
  P('огненный', 'огненная', 'огненное', 'огненные', '#ff7a2e', '#ffe27a', '#d8321f', '#6e1a0c', '#ff3d6e', '#8a0f33'),
  P('лазурный', 'лазурная', 'лазурное', 'лазурные', '#3fb6ff', '#c8f4ff', '#2a62d8', '#13295e', '#ffd25e', '#8f5a12'),
  P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#3fdc8a', '#e0ffb0', '#18905a', '#0c4128', '#ffd25e', '#8f5a12'),
  P('аметистовый', 'аметистовая', 'аметистовое', 'аметистовые', '#b77bff', '#ffd6ff', '#7a3fd8', '#33175e', '#ffd25e', '#8f5a12'),
  P('солнечный', 'солнечная', 'солнечное', 'солнечные', '#ffc537', '#fffbd0', '#ff8a1e', '#7a4512', '#ff3d6e', '#8a0f33'),
];
const PURPLE = P('фиолетовый', 'фиолетовая', 'фиолетовое', 'фиолетовые', '#8e3fc8', '#d29cff', '#5e2190', '#2a0c45', '#ffd25e', '#8f5a12');
const PEARL = P('жемчужный', 'жемчужная', 'жемчужное', 'жемчужные', '#eee6f4', '#ffffff', '#c7bad6', '#5d5170', '#9fe8ff', '#2f6b80');
const HONEY = P('медовый', 'медовая', 'медовое', 'медовые', '#ffd36a', '#fff3c2', '#e8a32a', '#7a4512', '#4a3a2a', '#1e140c');
const withA = (p, accent, accentInk) => ({ ...p, accent, accentInk });

// ---------- 01–04: simple ----------

function backpack(p, u, fancy) {
  const pocket = `<rect x="80" y="-92" width="34" height="62" rx="13" fill="url(#${u}a)" ${ln(p)}/>`
    + `<path d="M82 -78H112" stroke="${p.dark}" stroke-width="3"/>`;
  const zip = `<path d="M94 -124Q100 -70 94 -24" fill="none" stroke="${p.light}" stroke-width="2.6" stroke-dasharray="5 5" opacity=".9"/>`;
  const paw = fancy ? `<g fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.6"><ellipse cx="-97" cy="-50" rx="8" ry="7"/><circle cx="-106" cy="-62" r="3.4"/><circle cx="-98" cy="-66" r="3.4"/><circle cx="-89" cy="-62" r="3.4"/></g>` : '';
  const stripes = fancy ? `<path d="M80 -40H114M80 -50H114" stroke="${p.accent}" stroke-width="4" opacity=".9"/>` : '';
  const charm = fancy ? `<path d="M-108 -30Q-114 -20 -112 -10" fill="none" stroke="${p.ink}" stroke-width="2"/><circle cx="-112" cy="-6" r="7" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2"/><circle cx="-114" cy="-8" r="2" fill="#fff"/>` : '';
  return `<defs>${grad(u + 'a', p.light, p.base, p.dark)}</defs>
    <rect x="-100" y="-134" width="200" height="120" rx="32" fill="url(#${u}a)" ${ln(p)}/>
    ${both(zip)}${both(pocket + stripes)}${paw}${charm}
    <path d="M-86 -116Q-92 -80 -88 -46" fill="none" stroke="#fff" stroke-width="4" opacity=".45"/>`;
}

function bow(p, u) {
  const half = `<path d="M8 -84C50 -146 146 -160 154 -104C160 -64 116 -44 8 -66Z" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M26 -80C70 -118 126 -126 140 -100" fill="none" stroke="${p.dark}" stroke-width="5" opacity=".7"/>
    <path d="M60 -124Q100 -142 130 -132" fill="none" stroke="#fff" stroke-width="4" opacity=".55"/>
    <path d="M12 -66L76 -8L86 -30L104 -14L46 -74Z" fill="url(#${u}a)" ${ln(p)}/>`;
  return `<defs>${grad(u + 'a', p.light, p.base, p.dark)}</defs>${both(half)}`;
}

function cape(p, u) {
  const body = 'M-38 -142Q-96 -86 -136 -6Q-68 6 0 0Q68 6 136 -6Q96 -86 38 -142Z';
  return `<defs>${grad(u + 'a', p.light, p.base, p.dark)}</defs>
    <path d="${body}" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M-124 -24Q-62 -12 0 -16Q62 -12 124 -24" fill="none" stroke="${p.dark}" stroke-width="7"/>
    ${both('<path d="M66 -110Q96 -70 118 -30" fill="none" stroke="#fff" stroke-width="4" opacity=".45"/>')}`;
}

function wingsSmall(p, u) {
  const w = `<path d="M28 -114C62 -162 124 -188 162 -168C176 -160 172 -142 160 -134C170 -122 162 -104 148 -100C154 -86 140 -74 124 -76C118 -64 96 -64 84 -74C64 -78 44 -88 28 -98Z" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M58 -110Q104 -138 150 -142M62 -98Q104 -110 140 -104M66 -88Q96 -84 118 -78" fill="none" stroke="${p.dark}" stroke-width="2.6" opacity=".6"/>
    <path d="M70 -142Q104 -166 142 -166" fill="none" stroke="#fff" stroke-width="4" opacity=".55"/>`;
  return `<defs>${grad(u + 'a', p.light, p.base, p.dark)}</defs>${both(w)}`;
}

// ---------- 05–08: pattern or a cute detail ----------

function balloon(p, u) {
  return `<defs>${rgrad(u + 'a', p.light, p.base, p.dark)}</defs>
    <path d="M-140 -138C-128 -108 -156 -92 -88 -66" fill="none" stroke="${p.ink}" stroke-width="2.4"/>
    <path d="M-147 -134L-133 -134L-140 -144Z" fill="${p.dark}" ${ln(p, 2.4)}/>
    <ellipse cx="-140" cy="-184" rx="36" ry="42" fill="url(#${u}a)" ${ln(p)}/>
    <g fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.6" transform="translate(-136 -180)">${heart(.75)}</g>
    <circle cx="-118" cy="-152" r="3.4" fill="${p.accent}"/><circle cx="-160" cy="-162" r="3" fill="${p.accent}"/><circle cx="-128" cy="-212" r="3" fill="${p.accent}"/>
    <ellipse cx="-154" cy="-202" rx="7" ry="12" transform="rotate(30 -154 -202)" fill="#fff" opacity=".7"/>`;
}

function butterfly(p, u) {
  const w = `<path d="M20 -110C40 -180 120 -224 164 -202C186 -188 178 -142 152 -120C128 -102 70 -100 20 -104Z" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M22 -96C70 -98 128 -96 146 -70C160 -46 140 -16 112 -20C80 -24 44 -60 22 -84Z" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M150 -196C176 -176 170 -140 150 -124" fill="none" stroke="${p.dark}" stroke-width="7" opacity=".8"/>
    <g fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.8"><circle cx="132" cy="-170" r="13"/><circle cx="112" cy="-52" r="10"/></g>
    <g fill="#fff" opacity=".85"><circle cx="152" cy="-148" r="5"/><circle cx="128" cy="-130" r="4"/><circle cx="134" cy="-36" r="4"/><circle cx="128" cy="-174" r="4"/></g>`;
  return `<defs>${grad(u + 'a', p.light, p.base, p.dark)}</defs>${both(w)}`;
}

function beeWings(p, u) {
  const w = `<g transform="rotate(-28 100 -150)"><ellipse cx="100" cy="-150" rx="74" ry="34" fill="url(#${u}a)" ${ln(p, 3)}/>
      <path d="M40 -150H170M80 -150L110 -176M120 -150L140 -128" fill="none" stroke="${p.ink}" stroke-width="2" opacity=".35"/>
      <path d="M70 -172Q110 -182 150 -170" fill="none" stroke="#fff" stroke-width="4" opacity=".8"/></g>
    <g transform="rotate(14 96 -96)"><ellipse cx="96" cy="-96" rx="50" ry="22" fill="url(#${u}a)" ${ln(p, 3)}/>
      <path d="M52 -96H140M100 -96L118 -112" fill="none" stroke="${p.ink}" stroke-width="2" opacity=".35"/></g>
    <g fill="${p.accent}" opacity=".8"><circle cx="152" cy="-196" r="4"/><circle cx="140" cy="-206" r="3"/><circle cx="160" cy="-208" r="2.4"/></g>`;
  return `<defs><linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="${p.light}" stop-opacity=".8"/><stop offset="1" stop-color="${p.base}" stop-opacity=".8"/></linearGradient></defs>${both(w)}`;
}

// ---------- 09–12: two-tone, several details ----------

function fishPack(p, u) {
  return `<defs>${grad(u + 'a', p.light, p.base, p.dark)}</defs>
    <path d="M100 -72L172 -122Q160 -72 172 -20Z" fill="${p.accent}" ${ln(p)}/>
    <path d="M118 -86L154 -106M118 -72H160M118 -58L154 -38" stroke="${p.accentInk}" stroke-width="2.4" opacity=".5"/>
    <ellipse cx="0" cy="-74" rx="124" ry="58" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M-118 -60Q-60 -28 0 -24Q60 -28 118 -60Q110 -22 0 -16Q-110 -22 -118 -60Z" fill="${p.light}" opacity=".85"/>
    <path d="M-80 -118Q-96 -76 -80 -30" fill="none" stroke="${p.dark}" stroke-width="3.4"/>
    <g fill="none" stroke="${p.dark}" stroke-width="2.4" opacity=".7"><path d="M84 -104q8 10 0 20M96 -96q8 10 0 20M84 -76q8 10 0 20M96 -68q8 10 0 20M84 -48q8 10 0 20"/></g>
    <circle cx="-104" cy="-86" r="11" fill="#fff" ${ln(p, 2.6)}/><circle cx="-106" cy="-86" r="6" fill="${p.ink}"/><circle cx="-108" cy="-89" r="2.2" fill="#fff"/>
    <path d="M-122 -58Q-114 -52 -118 -46" fill="none" stroke="${p.ink}" stroke-width="2.6"/>
    <path d="M-86 -34L-122 -8L-96 -14L-90 2Z" fill="${p.accent}" ${ln(p, 2.8)}/>
    <path d="M-96 -112Q-60 -130 -20 -130" fill="none" stroke="#fff" stroke-width="4" opacity=".5"/>`;
}

function turtle(p, u) {
  const hex = (x, y, r) => `M${x - r} ${y}L${x - r / 2} ${y - r * .87}L${x + r / 2} ${y - r * .87}L${x + r} ${y}L${x + r / 2} ${y + r * .87}L${x - r / 2} ${y + r * .87}Z`;
  const side = `<path d="${hex(98, -86, 20)}M${82} -42L100 -60L118 -46" fill="${p.base}" stroke="${p.dark}" stroke-width="3"/>
    <path d="M82 -122Q100 -110 116 -112" fill="none" stroke="${p.dark}" stroke-width="3"/>`;
  return `<defs>${grad(u + 'a', p.light, p.base, p.dark)}</defs>
    <path d="M-120 -36C-124 -112 -64 -156 0 -156C64 -156 124 -112 120 -36Q0 -6 -120 -36Z" fill="url(#${u}a)" ${ln(p)}/>
    ${both(side)}
    <path d="M-126 -38Q0 -6 126 -38L122 -22Q0 10 -122 -22Z" fill="${p.accent}" ${ln(p, 3)}/>
    <g fill="${p.accentInk}" opacity=".5"><circle cx="-110" cy="-28" r="2.4"/><circle cx="-90" cy="-22" r="2.4"/><circle cx="110" cy="-28" r="2.4"/><circle cx="90" cy="-22" r="2.4"/></g>
    <path d="M-104 -100Q-96 -128 -66 -144" fill="none" stroke="#fff" stroke-width="5" opacity=".5"/>`;
}

function batWings(p, u) {
  const w = `<path d="M28 -116C64 -162 122 -196 168 -202C160 -178 170 -152 178 -128C160 -134 146 -124 144 -106C130 -118 112 -110 108 -90C94 -102 74 -96 70 -78C56 -86 40 -92 28 -100Z" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M60 -126C96 -150 130 -170 152 -176C150 -158 156 -142 160 -132C146 -132 136 -124 134 -112C122 -118 108 -112 104 -100C92 -106 80 -102 76 -94C70 -104 64 -114 60 -126Z" fill="${p.light}" opacity=".55"/>
    <path d="M40 -112L166 -200M118 -150L144 -106M110 -142L108 -90M96 -132L70 -78" fill="none" stroke="${p.dark}" stroke-width="3"/>
    <path d="M166 -200L174 -214L176 -198Z" fill="${p.accent}" ${ln(p, 2.4)}/>
    <g transform="translate(132 -150)" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="1.4">${heart(.5)}</g>`;
  return `<defs>${grad(u + 'a', p.base, p.base, p.dark)}</defs>${both(w)}`;
}

function rocketPack(p, u) {
  const r = `<path d="M98 -66L74 -26L100 -38Z" fill="${p.accent}" ${ln(p, 3)}/><path d="M140 -66L164 -26L138 -38Z" fill="${p.accent}" ${ln(p, 3)}/>
    <path d="M104 -40Q119 -2 134 -40Q119 -30 104 -40Z" fill="#ffb02e" stroke="#e8553f" stroke-width="2.4"/><path d="M112 -38Q119 -18 126 -38Z" fill="#fff3a0"/>
    <path d="M104 -46H134L130 -36H108Z" fill="${p.dark}" ${ln(p, 2.6)}/>
    <rect x="98" y="-152" width="42" height="108" rx="17" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M98 -150Q119 -206 140 -150Z" fill="${p.accent}" ${ln(p)}/>
    <path d="M99 -82H139" stroke="${p.dark}" stroke-width="8"/>
    <circle cx="119" cy="-116" r="10" fill="${p.light}" ${ln(p, 2.8)}/><circle cx="116" cy="-119" r="3" fill="#fff"/>
    <path d="M106 -140Q104 -110 106 -90" fill="none" stroke="#fff" stroke-width="4" opacity=".55"/>
    <g fill="${p.ink}"><circle cx="104" cy="-74" r="1.8"/><circle cx="134" cy="-74" r="1.8"/></g>`;
  return `<defs>${grad(u + 'a', p.light, p.base, p.dark)}</defs>
    <rect x="-100" y="-130" width="200" height="90" rx="20" fill="${p.dark}" ${ln(p)}/>${both(r)}`;
}

// ---------- 13–16: special materials ----------

function silkCape(p, u) {
  const body = 'M-40 -142Q-100 -90 -146 -8Q-120 -20 -98 -2Q-72 -16 -46 0Q-22 -12 0 0Q22 -12 46 0Q72 -16 98 -2Q120 -20 146 -8Q100 -90 40 -142Z';
  const side = `<path d="M74 -116Q110 -64 128 -20" fill="none" stroke="#fff" stroke-width="7" opacity=".5"/><path d="M60 -96Q86 -54 96 -14" fill="none" stroke="#fff" stroke-width="3" opacity=".6"/>
    <path d="M112 -40Q122 -24 120 -8" fill="none" stroke="${p.dark}" stroke-width="3" opacity=".6"/>
    <path d="M146 -8V0" stroke="${p.accentInk}" stroke-width="2.4"/><path d="M140 -2H152L156 16H136Z" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.2"/>
    <circle cx="146" cy="-2" r="5" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2"/>`;
  return `<defs><linearGradient id="${u}a" x1="0" y1="0" x2="1" y2=".3"><stop offset="0" stop-color="${p.dark}"/><stop offset=".3" stop-color="${p.light}"/><stop offset=".5" stop-color="${p.base}"/><stop offset=".72" stop-color="${p.light}"/><stop offset="1" stop-color="${p.dark}"/></linearGradient></defs>
    <path d="${body}" fill="url(#${u}a)" ${ln(p)}/>${both(side)}`;
}

function angel(p, u) {
  const w = `<path d="M26 -120C50 -190 130 -228 172 -214C182 -196 176 -172 168 -162C180 -148 174 -128 162 -120C170 -104 160 -86 146 -84C150 -66 132 -54 116 -62C108 -46 86 -46 76 -60C58 -62 40 -78 26 -96Z" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M156 -160Q120 -150 90 -140M150 -118Q120 -112 92 -112M132 -82Q110 -88 86 -92M100 -64Q92 -78 76 -84" fill="none" stroke="${p.dark}" stroke-width="2.6" opacity=".7"/>
    <path d="M30 -116C56 -172 116 -200 150 -190C152 -166 134 -150 114 -144C118 -126 100 -114 82 -118C78 -102 58 -96 44 -104Z" fill="${p.light}" ${ln(p, 2.8)}/>
    <path d="M60 -150Q96 -186 140 -194" fill="none" stroke="#fff" stroke-width="5" opacity=".9"/>
    ${spark(176, -226, 8)}${spark(158, -66, 6, p.accent)}`;
  return `<defs>${grad(u + 'a', '#fff', p.base, p.dark)}</defs>${both(w)}`;
}

function heroCape(p, u) {
  const body = 'M-44 -146Q-112 -96 -156 -4Q-130 -16 -112 4Q-90 -14 -64 2Q-34 -12 0 0Q34 -12 64 2Q90 -14 112 4Q130 -16 156 -4Q112 -96 44 -146Z';
  const side = `<path d="M56 -150L140 -214L126 -116Z" fill="${p.dark}" ${ln(p)}/><path d="M64 -148L128 -196L120 -130Z" fill="${p.accent}" opacity=".9"/>
    <circle cx="124" cy="-126" r="6" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.2"/><circle cx="122" cy="-128" r="2" fill="#fff"/>
    <path d="M78 -110Q116 -62 136 -14" fill="none" stroke="#fff" stroke-width="6" opacity=".45"/><path d="M90 -64Q104 -36 108 -6" fill="none" stroke="${p.dark}" stroke-width="3" opacity=".6"/>`;
  return `<defs><linearGradient id="${u}a" x1="0" y1="0" x2="1" y2=".25"><stop offset="0" stop-color="${p.dark}"/><stop offset=".28" stop-color="${p.light}"/><stop offset=".5" stop-color="${p.base}"/><stop offset=".74" stop-color="${p.light}"/><stop offset="1" stop-color="${p.dark}"/></linearGradient></defs>
    <path d="${body}" fill="url(#${u}a)" ${ln(p)}/>${both(side)}`;
}

function dragonfly(p, u) {
  const one = (cx, cy, rx, ry, a) => `<g transform="rotate(${a} ${cx} ${cy})"><ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="url(#${u}a)" ${ln(p, 2.8)}/>
    <path d="M${cx - rx + 8} ${cy}H${cx + rx - 6}M${cx - 20} ${cy}l10 -${ry - 4}M${cx + 10} ${cy}l10 -${ry - 4}M${cx + 40} ${cy}l8 -${ry - 6}M${cx - 10} ${cy}l10 ${ry - 4}M${cx + 26} ${cy}l10 ${ry - 5}" fill="none" stroke="${p.dark}" stroke-width="1.6" opacity=".6"/>
    <path d="M${cx - rx + 22} ${cy - ry + 6}Q${cx} ${cy - ry - 2} ${cx + rx - 18} ${cy - ry + 7}" fill="none" stroke="#fff" stroke-width="3.4" opacity=".9"/></g>`;
  const w = one(108, -164, 80, 18, -24) + one(104, -112, 74, 16, -2) + spark(172, -210, 7) + spark(150, -84, 5, p.accent);
  return `<defs><linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="${p.light}" stop-opacity=".85"/><stop offset=".65" stop-color="${p.accent}" stop-opacity=".75"/><stop offset="1" stop-color="${p.base}" stop-opacity=".9"/></linearGradient></defs>${both(w)}`;
}

// ---------- 17–20: festive and fantasy ----------

function fairy(p, u) {
  const w = `<path d="M24 -112C30 -172 100 -228 150 -224C180 -220 174 -176 142 -146C112 -120 60 -110 24 -106Z" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M26 -98C70 -100 120 -92 136 -60C148 -30 122 -18 100 -28C70 -44 40 -70 26 -88Z" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M40 -114C56 -164 104 -208 146 -212C166 -208 160 -178 136 -154C110 -130 70 -118 40 -114ZM40 -94C76 -94 114 -86 126 -60C134 -40 118 -32 102 -40" fill="none" stroke="${GOLD.base}" stroke-width="3"/>
    <path d="M60 -140Q90 -180 128 -200" fill="none" stroke="#fff" stroke-width="4" opacity=".8"/>
    <g fill="#fff"><circle cx="110" cy="-170" r="2.6"/><circle cx="92" cy="-148" r="2"/><circle cx="128" cy="-182" r="1.8"/><circle cx="96" cy="-62" r="2.2"/><circle cx="114" cy="-48" r="1.8"/></g>
    ${gem(146, -200, 7, p.accent, p.accentInk)}${gem(122, -48, 5.5, p.accent, p.accentInk)}
    ${spark(174, -228, 9, GOLD.light)}${spark(160, -132, 5)}${spark(150, -30, 6, GOLD.light)}`;
  return `<defs><linearGradient id="${u}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".95"/><stop offset=".5" stop-color="${p.light}" stop-opacity=".85"/><stop offset="1" stop-color="${p.base}" stop-opacity=".9"/></linearGradient></defs>${both(w)}`;
}

function starMantle(p, u) {
  const body = 'M-42 -144Q-128 -92 -176 -2Q-88 8 0 4Q88 8 176 -2Q128 -92 42 -144Z';
  const side = `<path d="M58 -150L150 -206Q142 -160 124 -118Z" fill="url(#${u}a)" ${ln(p)}/><path d="M70 -150L138 -190Q132 -160 120 -132" fill="none" stroke="${GOLD.base}" stroke-width="3"/>
    ${star(126, -170, 7, GOLD.light, GOLD.ink, 1.6)}
    <path d="M176 -2Q164 -34 140 -40Q154 -16 146 4Z" fill="${p.accent}" ${ln(p, 2.8)}/>
    ${star(124, -64, 10, GOLD.base, GOLD.ink)}${star(150, -34, 6, GOLD.light, GOLD.ink, 1.4)}${star(104, -98, 6, GOLD.light, GOLD.ink, 1.4)}${star(96, -40, 5, GOLD.light)}
    ${spark(140, -96, 5)}${spark(164, -60, 4)}${spark(178, -132, 7, GOLD.light)}`;
  return `<defs>${grad(u + 'a', p.light, p.base, p.dark)}</defs>
    <path d="${body}" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M-166 -18Q0 -4 166 -18" fill="none" stroke="${GOLD.ink}" stroke-width="10"/><path d="M-166 -18Q0 -4 166 -18" fill="none" stroke="${GOLD.base}" stroke-width="6"/>
    <path d="M-166 -18Q0 -4 166 -18" fill="none" stroke="${GOLD.light}" stroke-width="2" stroke-dasharray="2 10"/>
    ${both(side)}`;
}

function dragon(p, u) {
  const w = `<path d="M30 -120L120 -196L178 -226Q168 -186 178 -150Q160 -150 152 -132Q164 -112 162 -94Q142 -100 128 -84Q128 -70 112 -62Q96 -76 76 -70Q56 -78 30 -96Z" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M120 -196L178 -150M120 -196L162 -94M120 -196L112 -62" fill="none" stroke="${p.dark}" stroke-width="3.4"/>
    <path d="M44 -114Q90 -150 120 -196" fill="none" stroke="${p.ink}" stroke-width="8"/><path d="M44 -114Q90 -150 120 -196" fill="none" stroke="${p.base}" stroke-width="4"/>
    <path d="M120 -196L112 -218L130 -202Z" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.2"/>
    <path d="M178 -226L186 -236L182 -220Z M178 -150L188 -150 M162 -94L170 -90" fill="${GOLD.base}" stroke="${GOLD.ink}" stroke-width="2.2"/>
    ${gem(120, -194, 6.5, p.accent, p.accentInk)}${spark(150, -60, 6, GOLD.light)}${spark(96, -110, 4, '#fff', .8)}`;
  return `<defs>${grad(u + 'a', p.light, p.base, p.dark)}</defs>${both(w)}`;
}

function comet(p, u) {
  const tail = (s, k) => `<path d="M-50 -100C${-90 * s} -130 ${-130 * s - 10} ${-170 * s} ${-176 * s} ${-226 * k}C${-150 * s} ${-180 * k} ${-142 * s} ${-140 * k} ${-118 * s} ${-102 * k}C${-100 * s} -82 -70 -72 -50 -76Z" fill="url(#${u}a)" stroke="${p.ink}" stroke-width="3"/>`;
  return `<defs><linearGradient id="${u}a" x1="1" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="${p.light}"/><stop offset=".75" stop-color="${p.base}"/><stop offset="1" stop-color="${p.dark}" stop-opacity=".6"/></linearGradient></defs>
    ${tail(1, 1)}<g transform="translate(-6 34) scale(.82)">${tail(1, 1)}</g><g transform="scale(-.78 .78)">${tail(1, 1)}</g>
    <path d="M-70 -96Q-110 -130 -150 -192" fill="none" stroke="#fff" stroke-width="4" opacity=".7"/>
    ${star(-176, -226, 12, GOLD.base, GOLD.ink)}${star(-150, -152, 8, GOLD.light, GOLD.ink, 1.6)}${star(137, -176, 9, GOLD.light, GOLD.ink, 1.6)}
    ${spark(-130, -214, 6)}${spark(-160, -100, 5, GOLD.light)}${spark(-110, -170, 4)}${spark(160, -210, 5)}${spark(168, -120, 4, GOLD.light)}`;
}

// ---------- 21–24: legendary ----------

function phoenix(p, u) {
  const [g, glow] = auraParts(aura(u, p.light, 0, -120, 190, 130, .8));
  const w = `<path d="M24 -110C40 -170 90 -200 128 -226C122 -204 128 -194 152 -210C142 -188 150 -176 178 -184C160 -162 162 -146 182 -136C158 -132 150 -116 168 -98C142 -100 134 -88 144 -68C120 -78 106 -68 106 -50C90 -64 70 -64 56 -70C44 -80 32 -92 24 -100Z" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M40 -112C56 -152 92 -176 118 -196C116 -180 124 -172 140 -180C134 -164 142 -156 160 -158C146 -146 146 -132 156 -120C138 -120 130 -110 138 -94C120 -98 108 -92 106 -78C90 -88 70 -88 56 -92C48 -98 44 -104 40 -112Z" fill="url(#${u}b)"/>
    <path d="M44 -108Q100 -150 150 -168M50 -100Q104 -124 150 -126M58 -92Q96 -100 126 -90" fill="none" stroke="${GOLD.base}" stroke-width="3" opacity=".9"/>
    ${gem(46, -108, 8, p.accent, p.accentInk)}
    ${spark(128, -238, 8, GOLD.light)}${spark(186, -160, 6)}${spark(150, -50, 7, GOLD.light)}${spark(90, -60, 4)}`;
  return `<defs>${g}${grad(u + 'a', p.light, p.base, p.dark)}<linearGradient id="${u}b" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".6" stop-color="${p.light}" stop-opacity=".7"/><stop offset="1" stop-color="${p.light}" stop-opacity="0"/></linearGradient></defs>${glow}${both(w)}`;
}

function goldWings(p, u) {
  const [g, glow] = auraParts(aura(u, '#ffe98a', 0, -130, 190, 120, .75));
  const row = (pts, fill) => pts.map(([x, y, a, l]) => `<path transform="translate(${x} ${y}) rotate(${a})" d="M0 -12C${l * .4} -18 ${l * .85} -10 ${l} 0C${l * .85} 10 ${l * .4} 18 0 12Z" fill="${fill}" ${ln(p, 2.6)}/>`).join('');
  const w = `<path d="M30 -120C60 -180 120 -214 156 -210C176 -180 180 -130 160 -90C140 -64 90 -60 30 -96Z" fill="${p.dark}" ${ln(p)}/>`
    + row([[60, -96, 30, 70], [70, -110, 10, 92], [76, -126, -10, 104], [78, -140, -28, 110], [74, -150, -44, 104]], `url(#${u}a)`)
    + row([[48, -104, 6, 56], [52, -124, -18, 62], [50, -140, -38, 58]], `url(#${u}b)`)
    + `<path d="M40 -112C60 -150 90 -170 120 -176" fill="none" stroke="#fff" stroke-width="3.4" opacity=".8"/>
    ${gem(54, -122, 9, p.accent, p.accentInk)}${gem(96, -148, 5, p.accent, p.accentInk)}${gem(104, -112, 5, p.accent, p.accentInk)}
    ${spark(150, -236, 9)}${spark(182, -150, 7, '#fff8c8')}${spark(140, -60, 6)}${spark(118, -200, 4)}`;
  return `<defs>${g}${grad(u + 'a', p.light, p.base, p.dark)}${grad(u + 'b', '#fff', p.light, p.base)}<g id="${u}w">${w}</g></defs>${glow}<use href="#${u}w" transform="scale(-1 1)"/><use href="#${u}w"/>`;
}

function royalMantle(p, u) {
  const [g, glow] = auraParts(aura(u, '#ffe98a', 0, -100, 200, 120, .6));
  const body = 'M-46 -146Q-120 -100 -168 -4Q-84 8 0 4Q84 8 168 -4Q120 -100 46 -146Z';
  const tails = [-150, -110, -70, 70, 110, 150].map((x) => `<path d="M${x} ${x * x / 9000 - 18}l-3 9h6z" fill="#2a2228"/>`).join('');
  const side = `<path d="M62 -146C96 -186 150 -190 156 -150C160 -126 136 -112 112 -116C96 -118 80 -128 62 -132Z" fill="url(#${u}f)" ${ln(p, 3)}/>
    <path d="M128 -160l-3 9h6zM104 -134l-3 9h6zM144 -136l-3 9h6z" fill="#2a2228"/>
    ${gem(112, -152, 7, p.accent, p.accentInk)}
    <path d="M150 -40Q156 -20 152 -6" fill="none" stroke="#fff" stroke-width="3" opacity=".35"/>
    <path d="M100 -110Q130 -70 146 -40" fill="none" stroke="#fff" stroke-width="6" opacity=".25"/>
    ${spark(172, -196, 8)}${spark(184, -92, 5, '#fff8c8')}`;
  return `<defs>${g}${grad(u + 'a', p.light, p.base, p.dark)}${grad(u + 'f', '#fff', '#f8f4ee', '#d9d0c6')}</defs>${glow}
    <path d="${body}" fill="url(#${u}a)" ${ln(p)}/>
    <path d="M-160 -18Q0 -2 160 -18L168 -4Q84 8 0 4Q-84 8 -168 -4Z" fill="url(#${u}f)" ${ln(p, 3)}/>
    <path d="M-158 -20Q0 -6 158 -20" fill="none" stroke="${GOLD.base}" stroke-width="4"/>
    ${tails}${both(side)}
    ${gem(-136, -26, 5, p.accent, p.accentInk)}${gem(136, -26, 5, p.accent, p.accentInk)}`;
}

function rainbow(p, u) {
  const [g, glow] = auraParts(aura(u, '#fff2b0', 0, -130, 190, 125, .75));
  const bands = ['#ff6b8a', '#ffa64a', '#ffe25a', '#6ee08a', '#6bc4ff', '#b48cff'];
  const f = (i, d) => `<path d="${d}" fill="${bands[i]}" ${ln(p, 2.8)}/>`;
  const w = f(5, 'M30 -96C60 -60 100 -42 126 -54C120 -70 100 -80 80 -86Z')
    + f(4, 'M30 -104C70 -76 130 -64 156 -82C140 -96 110 -100 80 -100Z')
    + f(3, 'M30 -112C80 -100 150 -100 176 -124C150 -132 110 -126 80 -118Z')
    + f(2, 'M30 -120C80 -130 150 -150 182 -176C150 -178 110 -160 76 -136Z')
    + f(1, 'M30 -126C70 -160 130 -200 166 -224C130 -220 96 -192 70 -150Z')
    + f(0, 'M28 -122C40 -170 80 -206 116 -226C108 -200 90 -170 64 -134Z')
    + `<path d="M32 -124C44 -150 70 -170 94 -182" fill="none" stroke="#fff" stroke-width="3.4" opacity=".8"/>
    <path d="M28 -100C30 -116 40 -132 56 -140L66 -118Q50 -110 28 -100Z" fill="url(#${u}a)" ${ln(p, 2.8)}/>
    ${gem(52, -122, 8, p.accent, p.accentInk)}
    ${spark(124, -238, 8)}${spark(190, -180, 6, '#fff8c8')}${spark(186, -110, 6)}${spark(140, -44, 6, '#fff8c8')}${spark(100, -150, 3.4)}`;
  return `<defs>${g}${grad(u + 'a', p.light, p.base, p.dark)}</defs>${glow}${both(w)}`;
}

export const MODELS = [
  // 01–04 for coins: simple, one colour + trim
  { name: 'Рюкзачок', gender: 'm', colors: [C.rose, C.sky, C.mint, C.mustard, C.chocolate], draw: (c, u) => backpack(c, u, false) },
  { name: 'Бант', gender: 'm', colors: [C.rose, C.red, C.sky, C.lavender, C.mint], draw: bow },
  { name: 'Плащик', gender: 'm', colors: [C.red, C.navy, C.emerald, C.lavender, C.black], draw: cape },
  { name: 'Крылышки', gender: 'pl', colors: [C.white, C.rose, C.sky, C.mint, C.black], draw: wingsSmall },
  // 05–08 ★5: a pattern or a cute detail
  { name: 'Рюкзак с лапкой', gender: 'm', colors: [withA(C.sky, '#ff8fb1', '#8a2546'), C.rose, C.mint, C.lavender, withA(C.navy, '#ffd25e', '#8f5a12')], draw: (c, u) => backpack(c, u, true) },
  { name: 'Шарик', gender: 'm', colors: [C.red, C.rose, C.sky, C.mustard, withA(C.lavender, '#fff', '#8366c8')], draw: balloon },
  { name: 'Крылья бабочки', gender: 'pl', colors: [withA(C.sky, '#fff07a', '#8a7a14'), withA(C.mustard, '#3a3542', '#0d0b10'), C.rose, C.lavender, C.coral], draw: butterfly },
  { name: 'Крылья пчёлки', gender: 'pl', colors: [HONEY, C.sky, C.mint, C.lavender, C.rose], draw: beeWings },
  // 09–12 ★15: two-tone, richer shape
  { name: 'Рюкзак-рыбка', gender: 'm', colors: [C.coral, C.sky, withA(C.mustard, '#ff8a6b', '#7c2a17'), C.lavender, C.mint], draw: fishPack },
  { name: 'Панцирь черепашки', gender: 'm', colors: [withA(C.emerald, '#ffe28e', '#6a3f0d'), withA(C.mint, '#fff0c0', '#8a6a24'), withA(C.chocolate, '#ffcf8a', '#7a4a1a'), withA(C.sky, '#fff07a', '#8a7a14'), withA(C.rose, '#fff', '#8a2546')], draw: turtle },
  { name: 'Крылья летучей мыши', gender: 'pl', colors: [withA(C.black, '#ff8fb1', '#8a2546'), C.lavender, withA(C.navy, '#ff8fb1', '#8a2546'), withA(C.chocolate, '#ff8fb1', '#8a2546'), withA(C.red, '#3a3542', '#0d0b10')], draw: batWings },
  { name: 'Рюкзак-ракета', gender: 'm', colors: [withA(C.silver, '#e8434f', '#5e0f18'), withA(C.white, '#7cc4f2', '#1f4d73'), withA(C.navy, '#ffd25e', '#8f5a12'), withA(C.mint, '#ff8a6b', '#7c2a17'), withA(C.lavender, '#ffc94a', '#9a5a14')], draw: rocketPack },
  // 13–16 ★29: special materials
  { name: 'Шёлковая накидка', gender: 'f', colors: [withA(C.rose, '#ffc537', '#7a4512'), withA(C.lavender, '#ffc537', '#7a4512'), withA(C.sky, '#f4f6fa', '#4b5160'), withA(C.emerald, '#ffc537', '#7a4512'), withA(C.white, '#ffc537', '#7a4512')], draw: silkCape },
  { name: 'Ангельские крылья', gender: 'pl', colors: [withA(C.white, '#ffd25e', '#8f5a12'), PEARL, withA(C.rose, '#fff', '#8a2546'), withA(C.sky, '#fff', '#1f4d73'), withA(C.lavender, '#fff', '#43306f')], draw: angel },
  { name: 'Плащ героя', gender: 'm', colors: [withA(C.red, '#ffd25e', '#8f5a12'), withA(C.navy, '#e8434f', '#5e0f18'), withA(C.black, '#e8434f', '#5e0f18'), withA(C.emerald, '#ffd25e', '#8f5a12'), withA(PURPLE, '#79d6bb', '#1d5a4c')], draw: heroCape },
  { name: 'Крылья стрекозы', gender: 'pl', colors: [withA(C.sky, '#d6a8ff', '#43306f'), withA(C.mint, '#9fd0ff', '#1f4d73'), withA(C.lavender, '#ffb3d0', '#a04673'), withA(C.rose, '#ffe28e', '#9a5a14'), withA(C.emerald, '#7fe0ff', '#1f6b60')], draw: dragonfly },
  // 17–20 ★59: festive and fantasy, gems and gold
  { name: 'Крылья феи', gender: 'pl', colors: [withA(C.rose, '#7fe0d0', '#1f6b60'), withA(C.lavender, '#ff8fb1', '#8a2546'), withA(C.sky, '#ff8fb1', '#8a2546'), withA(C.mint, '#b195e8', '#43306f'), withA(C.coral, '#7cc4f2', '#1f4d73')], draw: fairy },
  { name: 'Звёздная мантия', gender: 'f', colors: [withA(C.navy, '#8ea2e0', '#141a3e'), withA(C.black, '#b195e8', '#43306f'), withA(PURPLE, '#ffd3e1', '#8a2546'), withA(C.emerald, '#a5edc4', '#0c4128'), withA(C.red, '#ffd25e', '#8f5a12')], draw: starMantle },
  { name: 'Крылья дракона', gender: 'pl', colors: [withA(C.emerald, '#ff3d6e', '#8a0f33'), withA(C.red, '#3d7bff', '#132f7a'), withA(C.navy, '#2fd17f', '#0c5a33'), withA(C.black, '#ff3d6e', '#8a0f33'), withA(C.lavender, '#2fd17f', '#0c5a33')], draw: dragon },
  { name: 'Хвост кометы', gender: 'm', colors: [C.sky, C.gold, C.lavender, C.rose, C.mint], draw: comet },
  // 21–24 ★99: legendary showpieces
  { name: 'Крылья феникса', gender: 'pl', colors: FIRE, draw: phoenix },
  { name: 'Золотые крылья', gender: 'pl', colors: GEMS, draw: goldWings },
  { name: 'Королевская мантия', gender: 'f', colors: [withA(C.red, '#3d7bff', '#132f7a'), withA(PURPLE, '#2fd17f', '#0c5a33'), withA(C.navy, '#ff3d6e', '#8a0f33'), withA(C.emerald, '#ff3d6e', '#8a0f33'), withA(C.black, '#dff8ff', '#3f7d90')], draw: royalMantle },
  { name: 'Радужные крылья', gender: 'pl', colors: GEMS, draw: rainbow },
];
