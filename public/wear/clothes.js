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
import { PALETTES as C, grad, TORSO } from './kit.js';

// Knitted vest over the torso, a zigzag across the chest.
function vest(p, u) {
  const zig = Array.from({ length: 9 }, (_, i) => `${i ? 'L' : 'M'}${-80 + i * 20} ${i % 2 ? -66 : -78}`).join('');
  return `<defs>${grad(u + 'k', p.light, p.base, p.dark)}<clipPath id="${u}c"><path d="${TORSO}"/></clipPath></defs>
  <g clip-path="url(#${u}c)">
    <path d="M-90 -120H90V-42H-90Z" fill="url(#${u}k)"/>
    <path d="${zig}" fill="none" stroke="${p.accent}" stroke-width="6"/>
    <path d="M-90 -56H90V-40H-90Z" fill="${p.dark}"/>
    <path d="M-80 -56V-40M-68 -56V-40M-56 -56V-40M-44 -56V-40M-32 -56V-40M-20 -56V-40M-8 -56V-40M4 -56V-40M16 -56V-40M28 -56V-40M40 -56V-40M52 -56V-40M64 -56V-40M76 -56V-40" stroke="${p.ink}" stroke-width="2" opacity=".35"/>
  </g>
  <path d="M-62 -120Q-76 -80 -76 -46Q0 -34 80 -46Q80 -80 64 -120" fill="none" stroke="${p.ink}" stroke-width="3" opacity=".8"/>`;
}

export const MODELS = [
  { name: 'Жилетка', gender: 'f', draft: true, colors: [C.rose, C.mint, C.navy, C.mustard, C.lavender], draw: vest },
];
