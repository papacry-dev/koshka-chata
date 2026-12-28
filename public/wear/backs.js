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
import { PALETTES as C, grad } from './kit.js';

// Little wings peeking out from behind the shoulders.
function wings(p, u) {
  const wing = (s) => `<g transform="scale(${s} 1)">
    <path d="M30 -118C70 -170 150 -190 172 -150C182 -128 160 -120 168 -104C176 -86 150 -80 150 -70C148 -54 112 -56 96 -66C76 -76 50 -84 30 -96Z"
      fill="url(#${u}w)" stroke="${p.ink}" stroke-width="3.4"/>
    <path d="M50 -110Q100 -140 150 -146M56 -100Q104 -112 146 -104M62 -90Q100 -86 132 -74" fill="none" stroke="${p.dark}" stroke-width="3" opacity=".6"/>
    <path d="M60 -140Q96 -168 140 -168" fill="none" stroke="#fff" stroke-width="4" opacity=".5"/></g>`;
  return `<defs>${grad(u + 'w', p.light, p.base, p.dark)}</defs>${wing(-1)}${wing(1)}`;
}

export const MODELS = [
  { name: 'Крылышки', gender: 'pl', draft: true, colors: [C.white, C.rose, C.sky, C.gold, C.black], draw: wings },
];
