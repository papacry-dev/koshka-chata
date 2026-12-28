// Pictures drawn with Nano Banana: 320 things and 50 toys next to the V3 wardrobe (public/wardrobe-v2/).
// ids: nb_<section>_<NN>, nb_toy_<NN>. They are stored in players' data: never rename or remove them.
import { BOXES } from './catalog.js';

const SLOTS = { hats: 'head', glasses: 'face', collars: 'neck', jewelry: 'chest', clothes: 'body', costumes: 'body', leashes: 'leash', backs: 'back' };
const pad = (n) => String(n).padStart(2, '0');

/** Is this a Nano Banana thing (and, when given, does it belong to the slot)? */
export const isNb = (id, slot) => typeof id === 'string' && Object.hasOwn(BOXES, id) && (!slot || SLOTS[id.split('_')[1]] === slot);
export const isNbToy = (id) => typeof id === 'string' && /^nb_toy_(?:0[1-9]|[1-4]\d|50)$/.test(id);
export const NB_TOY_IDS = Array.from({ length: 50 }, (_, i) => `nb_toy_${pad(i + 1)}`);

/** Relative to index.html. src/picture.js puts the file itself into pictures drawn on the server. */
export const nbSrc = (id) => `./wardrobe-nb/${id}.png`;

export function nbPiece(id, slot) {
  if (!isNb(id, slot)) return '';
  const [x, y, w, h] = BOXES[id];
  return `<g pointer-events="none" data-wear="${id}"><image href="${nbSrc(id)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"/></g>`;
}
