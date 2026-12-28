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

// Collar with a heart-shaped tag.
function collar(p, u) {
  return `<defs>${rgrad(u + 't', '#fff', p.accent, p.accentInk)}</defs>
  <g transform="translate(0 6)">
  <path d="M-56 66Q0 96 56 66" stroke="${p.ink}" stroke-width="17" fill="none"/>
  <path d="M-56 66Q0 96 56 66" stroke="${p.base}" stroke-width="11.5" fill="none"/>
  <path d="M-52 64Q0 91 52 64" stroke="#fff" stroke-width="2.4" fill="none" opacity=".45" stroke-dasharray="5 6"/>
  <circle cy="88" r="6" fill="none" stroke="${p.accentInk}" stroke-width="5"/>
  <circle cy="88" r="6" fill="none" stroke="${p.accent}" stroke-width="2.4"/>
  <g transform="translate(0 103)" fill="url(#${u}t)" stroke="${p.accentInk}" stroke-width="2.2">${heart(1.25)}
    <path d="M-9 -9Q-6 -12 -3 -10" stroke="#fff" stroke-width="2.4" fill="none"/></g></g>`;
}

// Bandana tied around the neck, polka dots.
function bandana(p, u) {
  const dots = [[-22, 84], [0, 92], [22, 84], [-11, 102], [11, 102], [0, 114], [-34, 76], [34, 76]]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.6"/>`).join('');
  const tri = 'M-46 72Q0 90 46 72L6 126Q0 131 -6 126Z';
  return `<defs>${grad(u + 'b', p.light, p.base, p.dark)}<clipPath id="${u}c"><path d="${tri}"/></clipPath></defs>
  <g transform="translate(0 5)">
  <path d="${tri}" fill="url(#${u}b)" stroke="${p.ink}" stroke-width="3.2"/>
  <g clip-path="url(#${u}c)" fill="#fff" opacity=".85">${dots}</g>
  <path d="M-60 60Q0 86 60 60L57 73Q0 99 -57 73Z" fill="${p.base}" stroke="${p.ink}" stroke-width="3.2"/>
  <path d="M-50 66Q0 88 50 66" stroke="#fff" stroke-width="2.6" fill="none" opacity=".4"/>
  <path d="M-30 96Q-16 106 -6 118" stroke="${p.dark}" stroke-width="2.4" fill="none" opacity=".5"/></g>`;
}

export const MODELS = [
  { name: 'Ошейник с сердечком', gender: 'm', draft: true, colors: [C.rose, C.mint, C.navy, C.mustard, C.red], draw: collar },
  { name: 'Бандана', gender: 'f', draft: true, colors: [C.rose, C.mint, C.navy, C.mustard, C.emerald], draw: bandana },
];
