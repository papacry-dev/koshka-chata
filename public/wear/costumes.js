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
import { PALETTES as C, TORSO } from './kit.js';

// Striped bee suit with a fuzzy collar.
function bee(p, u) {
  const stripes = [-112, -84, -56, -28].map((y) => `<path d="M-90 ${y}H90V${y + 13}H-90Z"/>`).join('');
  return `<defs><clipPath id="${u}c"><path d="${TORSO}"/></clipPath></defs>
  <g clip-path="url(#${u}c)">
    <path d="M-90 -125H90V0H-90Z" fill="${p.base}"/>
    <g fill="${p.ink}">${stripes}</g>
    <path d="M-60 -70Q-40 -90 -20 -80" fill="none" stroke="#fff" stroke-width="5" opacity=".35"/>
  </g>
  <path d="M-58 -108Q0 -86 58 -108" fill="none" stroke="${p.light}" stroke-width="12" stroke-dasharray="1 7"/>`;
}

export const MODELS = [
  { name: 'Костюм пчёлки', gender: 'm', draft: true, colors: [C.mustard, C.rose, C.mint, C.sky, C.coral], draw: bee },
];
