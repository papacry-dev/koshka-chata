// The Nano Banana wardrobe: 320 things and 50 toys. The table is for the server, the art is in public/wardrobe-nb/.
import { readFileSync } from 'node:fs';
import { config } from './config.js';

export const NB_ITEMS = Object.freeze(JSON.parse(readFileSync(new URL('./wardrobe-nb-items.json', import.meta.url), 'utf8')));

/** The item with this id, or null. Never returns inherited keys. */
export const nbItem = (id) => (typeof id === 'string' && Object.hasOwn(NB_ITEMS, id) ? NB_ITEMS[id] : null);

/** WARDROBE_NB=0 stops sales; things already bought stay. */
export const nbOnSale = () => config.dev || process.env.WARDROBE_NB !== '0';
