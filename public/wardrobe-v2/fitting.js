/* The fitting room without the DOM: its tabs, what a card says instead of the price, the poses, trying a thing on
   and what the bottom shows. shop.js draws it; test/wardrobe-fitting.test.js checks it. */
import { g } from '../shared.js';
import { visibleGear } from './render.js';
import { atelierItems, atelierItem } from './atelier.js';

/** «Зимнее ателье» as cards of the fitting room (the shape of preview-data.js `choices`): one card per set, Stars only;
 *  a gift set has no price, it is given (src/gifts.js), never sold. The server checks all of it again. */
export const ATELIER_CHOICES = atelierItems.map((x) => ({
  id: x.id, slot: 'body', model: x.id, section: x.section, gender: x.gender, name: x.name,
  price: x.price, currency: x.currency, gift: x.gift, parts: x.parts, atelier: true,
}));

/** The catalogue's sections as a row of tabs, like the shop's: an emoji and a short word (ids as in preview-data.js).
 *  The New Year sets come first: the fitting room opens on them. */
export const SECTIONS = [
  { id: 'winter', emoji: '🎄', name: 'Новый год' },
  { id: 'jewels', emoji: '💎', name: 'Драгоценная коллекция' },
  { id: 'hats', emoji: '🎩', name: 'Шапки' },
  { id: 'clothes', emoji: '👕', name: 'Одежда' },
  { id: 'costumes', emoji: '🎭', name: 'Костюмы' },
  { id: 'glasses', emoji: '👓', name: 'Очки' },
  { id: 'collars', emoji: '🎀', name: 'Ошейники' },
  { id: 'jewelry', emoji: '💍', name: 'Подвески' },
  { id: 'backs', emoji: '🎒', name: 'На спину' },
  { id: 'leashes', emoji: '🦮', name: 'Поводки' },
  { id: 'toys', emoji: '🧸', name: 'Игрушки', soon: true }, // not sold yet
];

/** «✓ Моё N» first when something is bought (every section at once), then the sections; a dot where a thing is on the cat. */
export function fittingTabs(catalog, { has, equipped = {} }) {
  const mine = catalog.filter(has).length;
  const sectionOf = new Map(catalog.map((x) => [x.id, x.section]));
  const worn = new Set(Object.values(equipped).map((id) => sectionOf.get(id)));
  return [
    ...(mine ? [{ id: 'mine', emoji: '✓', name: 'Моё', count: mine }] : []),
    ...SECTIONS.map((s) => ({ ...s, dot: worn.has(s.id) })),
  ];
}

/** The word on a card instead of the price, or null to show the price. ids: the colours the card stands for;
 *  on: what the pet wears; cart: the basket; mine(id): bought; toy: a toy, not sold yet; gift: a gift set, not sold. */
export function cardTag(ids, { on = [], cart = [], mine = () => false, toy = false, gift = false, gender } = {}) {
  if (ids.some((id) => on.includes(id))) return { kind: 'on', text: g(gender, 'на {нём|ней}') };
  if (ids.some((id) => cart.includes(id))) return { kind: 'cart', text: 'в 🛒' };
  if (ids.some((id) => mine(id))) return { kind: 'my', text: '✓ моё' };
  if (gift) return { kind: 'gift', text: '🎁 Подарок' };
  return toy ? { kind: 'soon', text: 'скоро' } : null;
}

/** The 8 poses of the fitting room in the order a tap on «🐾 …» goes through them. */
export const FIT_POSES = [['idle', 'Покой'], ['want', 'Просьба'], ['happy', 'Радость'], ['play', 'Игра'], ['eat', 'Еда'], ['sleep', 'Сон'], ['pet', 'Ласка'], ['litter', 'Лоток']];
const poseAt = (pose) => FIT_POSES.findIndex(([key]) => key === pose);
export const nextPose = (pose) => FIT_POSES[(poseAt(pose) + 1) % FIT_POSES.length][0];
export const poseName = (pose) => (FIT_POSES[poseAt(pose)] || FIT_POSES[0])[1];

/** A thing for a tapping level is not sold: the line on its panel, in the pet's gender. */
export const rewardNote = (level, gender) => g(gender, `🏆 Награда за ${level}-й уровень тапов, не продаётся. Тапайте {кота|кошку} всем чатом!`);

const hiddenSlots = (eq) => { const shown = visibleGear(eq); return Object.keys(eq).filter((slot) => !shown[slot]); };

/** Trying a thing on, nothing bought. view: { eq, under, toy, picked, showCart }; under is the shirt a tried costume
 *  hides, it comes back when the costume comes off. Picking closes the open basket, so the thing's panel shows.
 *  Returns a new view and `note`, a word for the toast ('' if none). */
export function tryOn(view, x) {
  if (x.slot === 'toy') return { ...view, toy: x, picked: x, showCart: false, note: '' };
  let { eq, under } = view, note = '';
  // a costume or an atelier set goes over the shirt: the shirt is remembered and comes back when it comes off
  const suit = (id) => String(id || '').startsWith('costumes_') || !!atelierItem(id);
  if (x.slot === 'body' && (x.section === 'costumes' || x.atelier) && !suit(eq.body)) under = eq.body ?? null;
  if (x.slot === 'body' && x.section === 'clothes') under = null;
  const next = { ...eq, [x.slot]: x.id };
  if (visibleGear(next)[x.slot] !== x.id) { // a costume covers this place: off with it while trying
    if (under) next.body = under; else delete next.body;
    under = null;
    note = 'Костюм снят на время примерки.';
  }
  const before = hiddenSlots(eq);
  if (hiddenSlots(next).some((slot) => !before.includes(slot))) note = 'Костюм временно закрывает часть аксессуаров.';
  return { ...view, eq: next, under, picked: x, showCart: false, note };
}

/** The bottom of the fitting room: `panel` is the open basket ('cart'), the picked thing ('item') or null;
 *  `bar` is the basket's strip, shown when nothing is picked (with a thing picked, «+🛒» carries the number).
 *  The open basket has its own ✕ and its sums on «Купить всё», so the strip is not shown under it. */
export function bottomOf({ picked, showCart, cartSize, canBuy, preset }) {
  const basket = canBuy && !preset && cartSize > 0;
  if (basket && showCart) return { panel: 'cart', bar: false };
  return { panel: picked && canBuy ? 'item' : null, bar: basket && !picked };
}

/** What the basket costs in each currency: { coins, XTR }. byId(id) is the catalogue's thing. */
export function basketTotals(ids, byId) {
  const t = { coins: 0, XTR: 0 };
  for (const id of ids) { const x = byId(id); if (x?.price && Object.hasOwn(t, x.currency)) t[x.currency] += x.price; }
  return t;
}

/** «Купить всё · 30 🪙 + 5 ⭐»: both sums when the basket has both currencies, one when one. pic(n, currency) draws a sum
 *  (shop.js: the coin or star picture). Returns [words, sums]: the words keep together, the sums go on one line. */
export function buyAllLabel({ coins = 0, XTR = 0 } = {}, pic = (n, currency) => `${n} ${currency === 'coins' ? '🪙' : '⭐'}`) {
  const sums = [[coins, 'coins'], [XTR, 'XTR']].filter(([n]) => n > 0).flatMap(([n, c], i) => (i ? [' + ', pic(n, c)] : [pic(n, c)]));
  return [sums.length ? 'Купить\u00a0всё\u00a0· ' : 'Купить\u00a0всё', sums];
}
