// Гардероб V3 (комплект wardrobe-v2): 960 вещей и 50 игрушек. Каталог не опубликован (published=false):
// продаётся только в DEV с тестовой базой, а в боевой игре его можно лишь носить, если вещь уже выдана.
// Рисунок вещей — public/wardrobe-v2/render.js, игрушки у лап — public/wardrobe-v2/toy-scene.js.
import { readFileSync } from 'node:fs';
import { config } from './config.js';
import { atelierItems } from '../public/wardrobe-v2/atelier.js';

export const V3_ITEMS = Object.freeze(JSON.parse(readFileSync(new URL('./wardrobe-v3-items.json', import.meta.url), 'utf8')));
const ID = /^(?:[a-z]+_(?:0[1-9]|1\d|2[0-4])_0[1-5]|toy_(?:0[1-9]|[1-4]\d|50))$/;

/**
 * «Зимнее ателье» (public/wardrobe-v2/atelier.js): 12 complete sets, each one thing in the body slot that hides the head,
 * neck, chest, back, face and leash while worn. Published 31.12 with the owner's prices: Stars only; three are the New Year
 * gift (gift: true, no price) and can only be given (src/gifts.js), never bought.
 */
export const ATELIER = Object.freeze(Object.fromEntries(atelierItems.map((x) => [x.id, Object.freeze({
  kind: 'wear', originPack: 'wardrobe-v2', collection: 'atelier', section: x.section, model: x.id, gender: x.gender,
  name: x.name, emoji: x.premium ? '💎' : '🎄', published: true, slot: 'body', covers: Object.freeze([...x.covers]),
  price: x.price ? Object.freeze({ stars: x.price }) : null, gift: x.gift, desc: x.parts.join(' · '),
})])));

/** The V3 item with this id (an atelier set too), or null. Never returns inherited keys. */
export function v3Item(id) {
  if (typeof id !== 'string') return null;
  if (Object.hasOwn(ATELIER, id)) return ATELIER[id];
  return ID.test(id) && Object.hasOwn(V3_ITEMS, id) ? V3_ITEMS[id] : null;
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
