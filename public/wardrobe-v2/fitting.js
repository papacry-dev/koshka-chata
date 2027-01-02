/* The fitting room without the DOM: its tabs, what a card says instead of the price, the poses, trying a thing on
   and what the bottom shows. shop.js draws it; test/wardrobe-fitting.test.js checks it. */
import { g, rewardLevel, CLICK_LEVELS } from '../shared.js';
import { visibleGear } from './render.js';
import { atelierItems, atelierItem } from './atelier.js';

/** «Зимнее ателье» as cards of the fitting room (the shape of preview-data.js `choices`): one card per set, Stars only;
 *  a gift set has no price, it is given (src/gifts.js), never sold. The server checks all of it again. */
export const ATELIER_CHOICES = atelierItems.map((x) => ({
  id: x.id, slot: 'body', model: x.id, section: x.section, gender: x.gender, name: x.name,
  price: x.price, currency: x.currency, gift: x.gift, parts: x.parts, atelier: true,
}));

/** The catalogue's sections as a row of tabs, like the shop's: an emoji and a short word (ids as in preview-data.js).
 *  The sets come first, the fitting room opens on them: one tab with a group per section of atelier.js, the New Year
 *  first (designer round 10, idea 31: two tabs took the width of five). */
export const SECTIONS = [
  { id: 'sets', emoji: '✨', name: 'Наборы', groups: [
    { id: 'winter', emoji: '🎄', name: 'Новый год' },
    { id: 'jewels', emoji: '💎', name: 'Драгоценная коллекция' },
  ] },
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

const groupTab = new Map(SECTIONS.flatMap((s) => (s.groups || []).map((g) => [g.id, s.id])));
/** The tab of a section, or of a tab's key from before idea 31 («winter», «jewels»): both are groups of «✨ Наборы» now. */
export const tabOf = (key) => groupTab.get(key) ?? key;

/** The tab to open for a key (a section, an old tab's key, or nothing): the sets when there is no such tab. */
export function openTab(key, tabs) {
  const id = tabOf(key);
  return tabs.some((t) => t.id === id) ? id : SECTIONS[0].id;
}

/** «✓ Моё N» first when something is bought (every section at once), then the sections; a dot where a thing is on the cat. */
export function fittingTabs(catalog, { has, equipped = {} }) {
  const mine = catalog.filter(has).length;
  const sectionOf = new Map(catalog.map((x) => [x.id, x.section]));
  const worn = new Set(Object.values(equipped).map((id) => tabOf(sectionOf.get(id))));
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

/** A thing for a tapping level is not sold: the line on its panel, in the pet's gender. A pair has no chat to tap with (idea 32). */
export const rewardNote = (level, gender, pair = false) => g(gender, `🏆 Награда за ${level}-й уровень тапов, не продаётся${pair ? '' : '. Тапайте {кота|кошку} всем чатом!'}`);

/** Under a reward: «ур. 1 → 3 · ещё 41 010 мурр» from the cat's clicker (state.clicker: level, total), or null when the level
 *  is reached or the numbers are unknown. A tap on it says where purrs come from (REWARD_HINT). */
export function rewardStrip(level, clicker) {
  if (!clicker?.level || clicker.level >= level) return null;
  const left = Math.max(0, (CLICK_LEVELS[level - 1]?.from ?? 0) - clicker.total);
  return left ? `ур. ${clicker.level} → ${level} · ещё ${left.toLocaleString('ru-RU').replace(/\s/g, '\u00a0')} мурр` : null;
}
export const REWARD_HINT = 'мурр дают тапы и мини-игры';

/** A thing for coins the cat cannot pay yet: its price on the card is grey (a gift, a reward, a Stars thing never are). */
export const coinsShort = (x, coins) => !!x && x.currency === 'coins' && !x.gift && !rewardLevel(x.id) && !!x.price && coins < x.price;

/** Short of coins, the cat asks to play over its picture, once a fitting (the owner's softer variant of idea 32): a tap on it
 *  closes the fitting room and opens «Игры». ask: { done, for } — for is the id the ask stands over, null when it is hidden. */
export const PLAY_ASK = 'Мур! Хочу такую 😻 Поиграем?';
export function playAsk(ask, picked, short) {
  if (!ask.done && picked && short) return { done: true, for: picked.id };
  return { done: ask.done, for: picked && ask.for === picked.id ? ask.for : null };
}

const hiddenSlots = (eq) => { const shown = visibleGear(eq); return Object.keys(eq).filter((slot) => !shown[slot]); };
// a costume or an atelier set goes over the whole cat: it may hide the other things
const suit = (id) => String(id || '').startsWith('costumes_') || !!atelierItem(id);
const SLOT_ORDER = ['head', 'face', 'neck', 'chest', 'back', 'leash'];

/** What the panel of x says about the things the cat really wears (`worn`, slot → id): the one x takes the place of,
 *  and, for a costume or a set, the ones it hides, from the head down. shop.js draws them as small pictures. */
export function swapOf(x, worn = {}) {
  const instead = x.slot !== 'toy' && worn[x.slot] && worn[x.slot] !== x.id ? worn[x.slot] : null;
  if (!suit(x.id)) return { instead, hides: [] }; // a hat or a collar hides nothing itself
  const shown = visibleGear({ ...worn, [x.slot]: x.id });
  const order = (slot) => (SLOT_ORDER.includes(slot) ? SLOT_ORDER.indexOf(slot) : SLOT_ORDER.length);
  const hides = Object.keys(worn).filter((slot) => slot !== x.slot && shown[slot] === undefined)
    .sort((a, b) => order(a) - order(b)).map((slot) => worn[slot]);
  return { instead, hides };
}

/** Trying a thing on, nothing bought. view: { eq, under, toy, picked, showCart }; under is the shirt a tried costume
 *  hides, it comes back when the costume comes off. Picking closes the open basket, so the thing's panel shows.
 *  worn: what the cat really wears; when the panel already names the things a costume hides (swapOf), the toast is quiet.
 *  Returns a new view and `note`, a word for the toast ('' if none). */
export function tryOn(view, x, worn = {}) {
  if (x.slot === 'toy') return { ...view, toy: x, picked: x, showCart: false, note: '' };
  let { eq, under } = view, note = '';
  // a costume or an atelier set goes over the shirt: the shirt is remembered and comes back when it comes off
  if (x.slot === 'body' && (x.section === 'costumes' || x.atelier) && !suit(eq.body)) under = eq.body ?? null;
  if (x.slot === 'body' && x.section === 'clothes') under = null;
  const next = { ...eq, [x.slot]: x.id };
  if (visibleGear(next)[x.slot] !== x.id) { // a costume covers this place: off with it while trying
    if (under) next.body = under; else delete next.body;
    under = null;
    note = 'Костюм снят на время примерки.';
  }
  const before = hiddenSlots(eq);
  if (hiddenSlots(next).some((slot) => !before.includes(slot)) && !swapOf(x, worn).hides.length) note = 'Костюм временно закрывает часть аксессуаров.';
  return { ...view, eq: next, under, picked: x, showCart: false, note };
}

/** Idea 31: on the whole cat a small thing is hard to see (a collar was 48×24 px), so the picture comes close to it.
 *  Boxes in the head's own units (cat-live.js headAnchor: the centre of the face at 0 0, its radius 100; rotated with the
 *  head): where wardrobe-v2/render.js `piece` draws each slot's thing, and the face from the eyes to the mouth, which stays
 *  in the frame. `max`: how close the picture comes at most. Clothes, costumes, sets, bags and leashes: the whole cat. */
export const FACE = [-90, -42, 90, 60];
export const ZOOM = {
  head: { box: [-62, -148, 62, -60], max: 1.5 }, // a hat
  face: { box: [-106, -52, 106, 62], max: 1.8 }, // glasses
  neck: { box: [-50, 58, 50, 106], max: 1.9 }, // a collar
  chest: { box: [-26, 80, 26, 138], max: 1.9 }, // a pendant
};
const ROOM = 0.9; // the face and the thing together take at most this much of the frame
const GAP = 2; // px: the face from the edge, the thing from the chip

/** How the picture comes close to the thing on `slot`: { k, x, y } for `transform: translate(x px, y px) scale(k)` about
 *  the picture's top left corner, or null for the whole cat. head: headAnchor() of the cat as drawn now; width, height:
 *  the size of the picture, where catSVG's viewBox (-200 -340 400 370) is drawn to fit, centred; avoid: the box of the chip
 *  «👁 видно только вам» in px of the picture, the thing does not go under it. */
export function zoomView(slot, head, { width, height, avoid } = {}) {
  const zoom = ZOOM[slot];
  if (!zoom || !head || !(width > 0) || !(height > 0)) return null;
  const u = Math.min(width / 400, height / 370), h = (head.r / 100) * u, a = ((head.a || 0) * Math.PI) / 180;
  const cx = width / 2 + head.x * u, cy = height / 2 + (head.y + 155) * u;
  const bounds = (...boxes) => { // boxes in the head's units → their bounds in px of the whole picture
    const points = boxes.flatMap(([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x0, y1], [x1, y1]])
      .map(([x, y]) => [cx + (x * Math.cos(a) - y * Math.sin(a)) * h, cy + (x * Math.sin(a) + y * Math.cos(a)) * h]);
    const xs = points.map((p) => p[0]), ys = points.map((p) => p[1]);
    return { l: Math.min(...xs), r: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) };
  };
  const all = bounds(zoom.box, FACE), thing = bounds(zoom.box), two = (n) => Math.floor(100 * n + 1e-9) / 100;
  let k = two(Math.min(zoom.max, (ROOM * width) / (all.r - all.l), (ROOM * height) / (all.b - all.t)));
  let x = width / 2 - (k * (all.l + all.r)) / 2, y = height / 2 - (k * (all.t + all.b)) / 2;
  // a collar or a pendant low in the frame: up above the chip while the face stays in; if there is no room, a little less close
  const under = avoid && x + k * thing.r > avoid.left && x + k * thing.l < avoid.right && y + k * thing.t < avoid.bottom ? y + k * thing.b - (avoid.top - GAP) : 0;
  if (under > 0 && under <= y + k * all.t - GAP) y -= under;
  else if (under > 0) { k = two((avoid.top - 2 * GAP) / (thing.b - all.t)); x = width / 2 - (k * (all.l + all.r)) / 2; y = GAP - k * all.t; }
  if (k < 1.1) return null; // no closer than the whole cat: nothing to show
  const round = (n) => Math.round(10 * n) / 10;
  return { k, x: round(x), y: round(y) };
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
