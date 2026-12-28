// Головные уборы (section `hats`, slot head). 24 models: 01–04 for coins (30/60/100/180 🪙),
// 05–08 ★5, 09–12 ★15, 13–16 ★29, 17–20 ★59, 21–24 ★99 (prices: PRICES in public/wardrobe.js).
//
// MODELS[i] = { name, gender: 'm'|'f'|'n'|'pl', colors: [5 palettes], draw: (c, uid) => svg, draft? }
//   name     «Берет»; the shop shows `${name} · ${c.name[gender]}` («Берет · мятный»)
//   colors   exactly 5 palettes (see kit.js); their order is part of the item id, never reorder
//   draw     pure: returns an SVG fragment string, no DOM, no randomness, no '@'.
//            Every id you create must start with uid (`${uid}b`), so 2 cats on a page do not clash;
//            refer to your own ids only (url(#${uid}b)), never to the cat's gradients.
//   draft    true while the model is a placeholder: hidden from the shop and not for sale outside DEV
// Never remove or reorder models: the place in the list is the item id (w_hats_01_1 … w_hats_24_5).
//
// COORDINATES: the cat's head. Face centre 0,0; eyes at (±46, 5), iris radius ≈ 30; nose ≈ (0, 30);
// chin y ≈ 82; cheeks x ≈ ±110; crown y ≈ -86. Ears grow out of the crown at x ≈ ±40…±105 and reach
// y ≈ -125 (big ears ≈ -150); they twitch and fold, so keep a hat's base within x ≈ -60…60 at
// y ≈ -95…-60 and let the ears show beside it. Taller hats may rise to y ≈ -200.
// Drawn on top of everything on the head; turns, tilts and scales with the head for every stage.
// Look at it: `node scripts/wardrobe-preview.mjs hats` → shots/wardrobe-hats.png
import { PALETTES as C, grad, rgrad } from './kit.js';

// Knitted beanie with a pompom, sits between the ears.
function beanie(p, u) {
  const ribs = Array.from({ length: 9 }, (_, i) => {
    const x = -40 + i * 10;
    return `<path d="M${x} -16Q${x * 0.7} -40 ${x * 0.35} -56"/>`;
  }).join('');
  const cuff = Array.from({ length: 11 }, (_, i) => `<path d="M${-45 + i * 9} -12V3"/>`).join('');
  return `<defs>${grad(u + 'b', p.light, p.base, p.dark)}${rgrad(u + 'p', '#fff', p.accent, p.accentInk)}</defs>
  <g transform="translate(0 -67) rotate(-6)">
    <ellipse cy="6" rx="58" ry="12" fill="#160d27" opacity=".22"/>
    <path d="M-50 -6Q-56 -64 0 -66Q56 -64 50 -6Z" fill="url(#${u}b)" stroke="${p.ink}" stroke-width="3.4"/>
    <g fill="none" stroke="${p.dark}" stroke-width="3" opacity=".55">${ribs}</g>
    <path d="M-34 -40Q-26 -58 -6 -60" fill="none" stroke="#fff" stroke-width="4" opacity=".45"/>
    <rect x="-56" y="-16" width="112" height="22" rx="10" fill="${p.base}" stroke="${p.ink}" stroke-width="3.4"/>
    <g stroke="${p.dark}" stroke-width="3.2" opacity=".6">${cuff}</g>
    <path d="M-48 -11H40" stroke="#fff" stroke-width="2.6" opacity=".4"/>
    <g transform="translate(0 -70)">
      <circle r="16" fill="url(#${u}p)" stroke="${p.accentInk}" stroke-width="3" stroke-dasharray="4 2.2"/>
      <path d="M-8 -6Q-4 -10 2 -10" stroke="#fff" stroke-width="3" fill="none" opacity=".8"/>
    </g>
  </g>`;
}

// Beret, tilted to one side, with a little stalk.
function beret(p, u) {
  return `<defs>${rgrad(u + 'b', p.light, p.base, p.dark)}</defs>
  <g transform="translate(-6 -80) rotate(-11)">
    <ellipse cy="10" rx="62" ry="12" fill="#160d27" opacity=".22"/>
    <path d="M-62 2C-74 -24 -32 -40 8 -38C52 -36 80 -20 66 2Q0 16 -62 2Z" fill="url(#${u}b)" stroke="${p.ink}" stroke-width="3.4"/>
    <path d="M-48 -14Q-30 -30 0 -31" fill="none" stroke="#fff" stroke-width="4" opacity=".45"/>
    <path d="M-50 3Q0 15 52 3L50 12Q0 24 -48 12Z" fill="${p.dark}" stroke="${p.ink}" stroke-width="3"/>
    <path d="M6 -37Q4 -48 12 -50Q15 -44 12 -37" fill="${p.dark}" stroke="${p.ink}" stroke-width="2.8"/>
    <circle cx="40" cy="-8" r="7" fill="${p.accent}" stroke="${p.accentInk}" stroke-width="2.4"/>
    <circle cx="38" cy="-10" r="2.2" fill="#fff" opacity=".8"/>
  </g>`;
}

export const MODELS = [
  { name: 'Шапочка вязаная', gender: 'f', draft: true, colors: [C.rose, C.mint, C.navy, C.mustard, C.red], draw: beanie },
  { name: 'Берет', gender: 'm', draft: true, colors: [C.rose, C.mint, C.navy, C.mustard, C.black], draw: beret },
];
