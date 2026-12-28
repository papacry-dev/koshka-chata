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
import { PALETTES as C, rgrad } from './kit.js';

// A gem on a thin chain.
function pendant(p, u) {
  const links = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12, x = -44 + 88 * t, y = -100 + 34 * (1 - (2 * t - 1) ** 2);
    return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="3.4" ry="2.4"/>`;
  }).join('');
  return `<defs>${rgrad(u + 'g', '#fff', p.base, p.dark)}</defs>
  <g fill="none" stroke="${p.accentInk}" stroke-width="2.6">${links}</g>
  <g fill="none" stroke="${p.accent}" stroke-width="1.2">${links}</g>
  <g transform="translate(0 -56)">
    <path d="M0 -12L13 2L0 20L-13 2Z" fill="url(#${u}g)" stroke="${p.ink}" stroke-width="3"/>
    <path d="M-13 2H13M0 -12L-5 2L0 20L5 2Z" fill="none" stroke="${p.light}" stroke-width="1.4" opacity=".8"/>
    <circle cx="-4" cy="-3" r="2.4" fill="#fff"/>
  </g>`;
}

export const MODELS = [
  { name: 'Кулон', gender: 'm', draft: true, colors: [C.rose, C.sky, C.emerald, C.red, C.lavender], draw: pendant },
];
