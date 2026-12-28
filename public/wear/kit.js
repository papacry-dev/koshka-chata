// Wardrobe kit: palettes and small SVG helpers shared by the section files in this folder.
// No imports here: public/wardrobe.js imports the section files, the section files import this.
//
// A palette is data, a model is a shape: draw(c, uid) paints one shape in any palette.
// c = { name: { m, f, n, pl }, base, light, dark, ink, accent, accentInk }
//   base       main colour           light / dark  highlight / shade of base
//   ink        outline (darker than dark)
//   accent     second colour (pompom, gem, buckle)   accentInk  its outline
//   name       colour adjective in every gender: «розовый / розовая / розовое / розовые»;
//              the item is called `${model.name} · ${c.name[model.gender]}`.

const P = (m, f, n, pl, base, light, dark, ink, accent, accentInk) =>
  ({ name: { m, f, n, pl }, base, light, dark, ink, accent, accentInk });

/** Ready palettes. Use them as they are, change one (`{ ...PALETTES.rose, accent: '#fff' }`) or write your own. */
export const PALETTES = {
  rose:     P('розовый', 'розовая', 'розовое', 'розовые', '#ff8fb1', '#ffd3e1', '#e05a86', '#8a2546', '#ffc94a', '#9a5a14'),
  mint:     P('мятный', 'мятная', 'мятное', 'мятные', '#79d6bb', '#cdf6e8', '#3ea788', '#1d5a4c', '#ff8aa0', '#a2304c'),
  navy:     P('тёмно-синий', 'тёмно-синяя', 'тёмно-синее', 'тёмно-синие', '#41539a', '#8ea2e0', '#2a3570', '#141a3e', '#ffd25e', '#8f5a12'),
  mustard:  P('горчичный', 'горчичная', 'горчичное', 'горчичные', '#efb030', '#ffe28e', '#c4850f', '#6a3f0d', '#e8553f', '#7d2117'),
  red:      P('красный', 'красная', 'красное', 'красные', '#e8434f', '#ff9a9a', '#b5222f', '#5e0f18', '#ffd25e', '#8f5a12'),
  lavender: P('лавандовый', 'лавандовая', 'лавандовое', 'лавандовые', '#b195e8', '#e4d8ff', '#8366c8', '#43306f', '#ffd1e3', '#a04673'),
  sky:      P('небесный', 'небесная', 'небесное', 'небесные', '#7cc4f2', '#d4eeff', '#4796cf', '#1f4d73', '#fff07a', '#8a7a14'),
  emerald:  P('изумрудный', 'изумрудная', 'изумрудное', 'изумрудные', '#2fb36c', '#a5edc4', '#1d8550', '#0c4128', '#ffd25e', '#8f5a12'),
  coral:    P('коралловый', 'коралловая', 'коралловое', 'коралловые', '#ff8a6b', '#ffd0bf', '#e05b3c', '#7c2a17', '#7fe0d0', '#1f6b60'),
  black:    P('чёрный', 'чёрная', 'чёрное', 'чёрные', '#3a3542', '#77708a', '#221e28', '#0d0b10', '#e8434f', '#5e0f18'),
  white:    P('белый', 'белая', 'белое', 'белые', '#f6f2ec', '#ffffff', '#d6cfc6', '#6b6058', '#ff8fb1', '#8a2546'),
  gold:     P('золотой', 'золотая', 'золотое', 'золотые', '#ffc537', '#fff196', '#d8931e', '#7a4512', '#48bfd1', '#155e6b'),
  silver:   P('серебряный', 'серебряная', 'серебряное', 'серебряные', '#c9ced8', '#f4f6fa', '#9aa1ae', '#4b5160', '#7cc4f2', '#1f4d73'),
  chocolate:P('шоколадный', 'шоколадная', 'шоколадное', 'шоколадные', '#8a5a3c', '#c99a74', '#64402a', '#2f1d12', '#ffcf8a', '#7a4a1a'),
};

/** Vertical three-stop gradient; put it inside <defs> and refer as url(#id). id must start with uid. */
export const grad = (id, a, b, c) => `<linearGradient id="${id}" x1="0" y1="0" x2=".15" y2="1"><stop offset="0" stop-color="${a}"/><stop offset=".45" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></linearGradient>`;
/** Glossy radial gradient (highlight top left). */
export const rgrad = (id, a, b, c) => `<radialGradient id="${id}" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="${a}"/><stop offset=".55" stop-color="${b}"/><stop offset="1" stop-color="${c}"/></radialGradient>`;
/** A heart about 28 wide, centred on 0,0; fill and stroke come from the parent <g>. */
export const heart = (s = 1) => `<path transform="scale(${s})" d="M0 9C-14 -1 -14 -13 -6 -13Q-2 -13 0 -8Q2 -13 6 -13C14 -13 14 -1 0 9Z"/>`;
/** Soft ground shadow under a hat brim and the like. */
export const shade = (cx, cy, rx, ry) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="#160d27" opacity=".22"/>`;

/** Outline of the cat's torso (short coat) in body space: clip clothes to it with <clipPath id="${uid}c"><path d="${TORSO}"/></clipPath>. */
export const TORSO = 'M-35 -141Q-54 -118 -60 -83Q-72 -71 -73 -50C-80 -15 -57 -5 -32 -7L36 -6C75 -7 86 -40 65 -73Q55 -126 35 -142Z';
