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

/** Can V3 things be sold right now? The server config decides, never the client: DEV, or WARDROBE_V3=1 after the owner publishes. */
export const v3OnSale = () => config.dev || process.env.WARDROBE_V3 === '1';

/** A costume hides some slots (covers). Returns the slot names the equipped body hides. */
export function coveredSlots(equipped = {}) {
  const body = v3Item(equipped.body);
  return body?.covers || [];
}

export const fitsGender = (item, pet) => item.gender === 'any' || item.gender === pet.gender;
