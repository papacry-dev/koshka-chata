// Очки и маски (section `glasses`, slot face). 24 models: 01–04 for coins (30/60/100/180 🪙),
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
// Never remove or reorder models: the place in the list is the item id (w_glasses_01_1 … w_glasses_24_5).
// Look at it: `node scripts/wardrobe-preview.mjs glasses` → shots/wardrobe-glasses.png
//
// COORDINATES: the cat's head (as hats.js). Face centre 0,0; eyes at (±46, 5), iris radius ≈ 30,
// eye whites about 72×62; nose ≈ (0, 30); mouth ≈ (0, 52); cheeks x ≈ ±110; ears from y ≈ -86 up.
// Eyes and emotions must stay visible: lenses see-through (fill-opacity ≤ .2), masks with holes at
// least as big as the eyes. Temples may go to x ≈ ±105. Drawn over the eyes and muzzle, under the
// whiskers; shifts a few px with the gaze, turns and scales with the head.
import { PALETTES as C } from './kit.js';

// Round glasses with coloured frames.
function roundGlasses(p) {
  const lens = (x) => `<g transform="translate(${x} 4)">
      <circle r="38" fill="${p.light}" fill-opacity=".16" stroke="${p.ink}" stroke-width="10"/>
      <circle r="38" fill="none" stroke="${p.base}" stroke-width="5.5"/>
      <path d="M-26 -18Q-16 -30 -2 -32" stroke="#fff" stroke-width="3.4" fill="none" opacity=".75"/>
      <path d="M-24 -4L-8 -20" stroke="#fff" stroke-width="2.6" opacity=".45"/></g>`;
  return `<g stroke-linecap="round" fill="none">
    <path d="M-84 -2L-104 -10M84 -2L104 -10M-9 -2Q0 -10 9 -2" stroke="${p.ink}" stroke-width="9"/>
    <path d="M-84 -2L-104 -10M84 -2L104 -10M-9 -2Q0 -10 9 -2" stroke="${p.base}" stroke-width="4.5"/>
    ${lens(-46)}${lens(46)}</g>`;
}

// Heart-shaped party glasses.
function heartGlasses(p) {
  const h = 'M0 30C-50 -2 -50 -44 -21 -44Q-7 -44 0 -27Q7 -44 21 -44C50 -44 50 -2 0 30Z';
  const lens = (x) => `<g transform="translate(${x} 6)">
      <path d="${h}" fill="${p.light}" fill-opacity=".18" stroke="${p.ink}" stroke-width="10"/>
      <path d="${h}" fill="none" stroke="${p.base}" stroke-width="5.5"/>
      <path d="M-30 -24Q-24 -36 -12 -36" stroke="#fff" stroke-width="3.4" fill="none" opacity=".75"/></g>`;
  return `<g stroke-linecap="round" fill="none">
    <path d="M-90 -14L-104 -20M90 -14L104 -20M-10 -16Q0 -24 10 -16" stroke="${p.ink}" stroke-width="9"/>
    <path d="M-90 -14L-104 -20M90 -14L104 -20M-10 -16Q0 -24 10 -16" stroke="${p.base}" stroke-width="4.5"/>
    ${lens(-46)}${lens(46)}</g>`;
}

export const MODELS = [
  { name: 'Очки круглые', gender: 'pl', draft: true, colors: [C.rose, C.mint, C.navy, C.mustard, C.black], draw: roundGlasses },
  { name: 'Очки-сердечки', gender: 'pl', draft: true, colors: [C.red, C.rose, C.lavender, C.gold, C.sky], draw: heartGlasses },
];
