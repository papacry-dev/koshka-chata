// Гардероб V3 (комплект wardrobe-v2): 960 вещей и 50 игрушек. Каталог не опубликован (published=false):
// продаётся только в DEV с тестовой базой, а в боевой игре его можно лишь носить, если вещь уже выдана.
// Рисунок вещей — public/wardrobe-v2/render.js, игрушки у лап — public/wardrobe-v2/toy-scene.js.
import { readFileSync } from 'node:fs';
import { config } from './config.js';

export const V3_ITEMS = Object.freeze(JSON.parse(readFileSync(new URL('./wardrobe-v3-items.json', import.meta.url), 'utf8')));
const ID = /^(?:[a-z]+_(?:0[1-9]|1\d|2[0-4])_0[1-5]|toy_(?:0[1-9]|[1-4]\d|50))$/;

/** The V3 item with this id, or null. Never returns inherited keys. */
export function v3Item(id) {
  return typeof id === 'string' && ID.test(id) && Object.hasOwn(V3_ITEMS, id) ? V3_ITEMS[id] : null;
}

/** Is the V3 wardrobe on sale? Published by the owner on 2026-12-29. WARDROBE_V3=0 stops sales; things already given stay. */
export const v3OnSale = () => config.dev || process.env.WARDROBE_V3 !== '0';

/**
 * The PR #23 wardrobe (w_<section>_<NN>_<colour>) had the same 8 sections × 24 models × 5 colours and the same price
 * per model. Its things become the V3 thing of the same section and model: the same colour if it fits the cat,
 * else the nearest colour that does. Returns null for anything else.
 */
export function fromOldWardrobe(id, gender) {
  const m = /^w_([a-z]+)_(\d\d)_([1-5])$/.exec(String(id));
  if (!m) return null;
  const order = [0, 1, -1, 2, -2, 3, -3, 4, -4].map((d) => Number(m[3]) + d).filter((c) => c >= 1 && c <= 5);
  for (const c of order) {
    const item = v3Item(`${m[1]}_${m[2]}_0${c}`);
    if (item && (item.gender === 'any' || item.gender === gender)) return `${m[1]}_${m[2]}_0${c}`;
  }
  return null;
}

/** A costume hides some slots (covers). Returns the slot names the equipped body hides. */
export function coveredSlots(equipped = {}) {
  const body = v3Item(equipped.body);
  return body?.covers || [];
}

export const fitsGender = (item, pet) => item.gender === 'any' || item.gender === pet.gender;
