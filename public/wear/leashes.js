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
import { PALETTES as C } from './kit.js';

// Harness around the chest and a lead curling away to the floor on the left.
function harness(p) {
  const strap = 'M-74 -88Q0 -64 78 -92';
  const lead = 'M-62 -86C-110 -96 -150 -70 -140 -40C-132 -16 -96 -26 -112 -8C-122 2 -146 -2 -158 -8';
  return `<path d="${strap}" fill="none" stroke="${p.ink}" stroke-width="14"/>
  <path d="${strap}" fill="none" stroke="${p.base}" stroke-width="9"/>
  <path d="M-66 -89Q0 -68 70 -94" fill="none" stroke="#fff" stroke-width="2" opacity=".5" stroke-dasharray="4 6"/>
  <path d="${lead}" fill="none" stroke="${p.ink}" stroke-width="8"/>
  <path d="${lead}" fill="none" stroke="${p.dark}" stroke-width="4"/>
  <circle cx="-62" cy="-86" r="7" fill="none" stroke="${p.accentInk}" stroke-width="5"/>
  <circle cx="-62" cy="-86" r="7" fill="none" stroke="${p.accent}" stroke-width="2.4"/>
  <ellipse cx="-162" cy="-10" rx="12" ry="7" fill="none" stroke="${p.ink}" stroke-width="7"/>
  <ellipse cx="-162" cy="-10" rx="12" ry="7" fill="none" stroke="${p.base}" stroke-width="3.5"/>`;
}

export const MODELS = [
  { name: 'Шлейка', gender: 'f', draft: true, colors: [C.red, C.navy, C.emerald, C.rose, C.black], draw: harness },
];
