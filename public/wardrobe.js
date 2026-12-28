// Wardrobe: 8 sections × 24 models × 5 colourways = 960 things to wear, all drawn in code (SVG).
// Shared by the server and the Mini App, like shared.js. The art lives in public/wear/<section>.js,
// one file per section, each exports MODELS; see the header of each file for its coordinates.
// `import * as` so that a file without MODELS (art in progress) does not break the import.
//
// Item id: w_<section>_<NN>_<c>, NN = 01..24 (place in MODELS), c = 1..5 (place in model.colors).
// Ids are stored in players' databases: never reorder, remove or rename models, sections or colours.
import * as clothes from './wear/clothes.js';
import * as costumes from './wear/costumes.js';
import * as hats from './wear/hats.js';
import * as glasses from './wear/glasses.js';
import * as jewelry from './wear/jewelry.js';
import * as collars from './wear/collars.js';
import * as leashes from './wear/leashes.js';
import * as backs from './wear/backs.js';

export const MODELS_PER_SECTION = 24;
export const COLORS_PER_MODEL = 5;

/** Order here is the order of chips in the shop. slot: where it is worn; one thing per slot. */
export const SECTIONS = {
  clothes:  { name: 'Одежда', emoji: '👕', slot: 'body' },
  costumes: { name: 'Костюмы', emoji: '🎭', slot: 'body' },
  hats:     { name: 'Головные уборы', emoji: '🧢', slot: 'head' },
  glasses:  { name: 'Очки и маски', emoji: '👓', slot: 'face' },
  jewelry:  { name: 'Украшения', emoji: '💍', slot: 'chest' },
  collars:  { name: 'Ошейники', emoji: '📿', slot: 'neck' },
  leashes:  { name: 'Поводки', emoji: '🦮', slot: 'leash' },
  backs:    { name: 'Аксессуары на спину', emoji: '🎒', slot: 'back' },
};

/** Every slot a cat can wear something in (the old 9 items use head, neck, face). */
export const WEAR_SLOTS = ['head', 'neck', 'face', 'body', 'chest', 'back', 'leash'];

/**
 * Price by model number (index 0 = model 01). 01–04 for coins, 05–24 for Telegram Stars in tiers of four.
 * The rarer, the cooler the thing should look.
 */
export const PRICES = [
  { coins: 30 }, { coins: 60 }, { coins: 100 }, { coins: 180 },
  ...[5, 15, 29, 59, 99].flatMap((stars) => Array(4).fill({ stars })),
];
const RARITIES = ['uncommon', 'uncommon', 'uncommon', 'uncommon', ...['rare', 'rare', 'epic', 'epic', 'legendary'].flatMap((r) => Array(4).fill(r))];

const SOURCES = { clothes, costumes, hats, glasses, jewelry, collars, leashes, backs };
/** Models of each section as the art files give them; a missing or broken list counts as empty. */
export const SECTION_MODELS = Object.fromEntries(Object.keys(SECTIONS).map((s) => {
  const list = Array.isArray(SOURCES[s].MODELS) ? SOURCES[s].MODELS : [];
  return [s, list.slice(0, MODELS_PER_SECTION)];
}));

const pad = (n) => String(n).padStart(2, '0');
export const wardrobeId = (section, model, color) => `w_${section}_${pad(model)}_${color}`;
/** 'w_hats_03_2' → { section: 'hats', model: 3, color: 2 } (numbers from 1), or null. */
export function parseWardrobeId(id) {
  const m = /^w_([a-z]+)_(\d\d)_(\d)$/.exec(String(id));
  if (!m || !SECTIONS[m[1]]) return null;
  return { section: m[1], model: Number(m[2]), color: Number(m[3]) };
}

const usable = (m) => m && typeof m.name === 'string' && typeof m.draw === 'function' && Array.isArray(m.colors);
const colorName = (model, c) => c?.name?.[model.gender] || c?.name?.f || c?.name?.m || '';

/** id → shop item for the given models of each section. Plain data only (the server clones it). */
export function buildWardrobe(sectionModels) {
  const out = {};
  for (const [section, { emoji, slot }] of Object.entries(SECTIONS)) {
    (sectionModels[section] || []).slice(0, MODELS_PER_SECTION).forEach((model, i) => {
      if (!usable(model)) return;
      model.colors.slice(0, COLORS_PER_MODEL).forEach((c, k) => {
        const color = colorName(model, c);
        out[wardrobeId(section, i + 1, k + 1)] = {
          kind: 'wear', slot, section, model: i + 1, color: k + 1, rarity: RARITIES[i], emoji,
          name: color ? `${model.name} · ${color}` : model.name, price: PRICES[i],
          ...(model.draft ? { draft: true } : {}),
        };
      });
    });
  }
  return out;
}
/** Every wardrobe thing there is art for, merged into ITEMS by shared.js. */
export const WARDROBE = buildWardrobe(SECTION_MODELS);

/**
 * The SVG of a wardrobe thing in its slot's coordinates, '' for an unknown id or a broken drawing.
 * uid makes gradient and clip ids unique on the page; inside the cat it is '@w<slot>'.
 */
export function wardrobeSVG(id, uid = `w-${id}-`) {
  const w = parseWardrobeId(id);
  const model = w && SECTION_MODELS[w.section][w.model - 1];
  const palette = usable(model) && model.colors[w.color - 1];
  if (!palette) return '';
  try {
    const svg = model.draw(palette, uid);
    return typeof svg === 'string' ? svg : '';
  } catch {
    return '';
  }
}

/** viewBox for a thing drawn alone (shop cards), in its slot's coordinates. */
export const SLOT_FRAMES = {
  head: '-125 -200 250 190',
  face: '-120 -55 240 120',
  neck: '-85 40 170 110',
  body: '-100 -160 200 170',
  chest: '-70 -125 140 110',
  back: '-190 -230 380 240',
  leash: '-190 -160 380 170',
};
