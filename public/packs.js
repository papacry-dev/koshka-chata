// Packs: things drawn by other people. A pack is a folder public/packs/<id>/ with pack.json and pictures;
// how to make one: docs/how-to/pack.md. Shared by the page and the server, no DOM and no files here:
// the page gets the list from /packs/all.js, the server from src/packs.js.
export const SLOT_OF = { hats: 'head', glasses: 'face', collars: 'neck', jewelry: 'chest', clothes: 'body', costumes: 'body', leashes: 'leash', backs: 'back', toys: 'toy' };
const things = new Map();

/** list: the packs as pack.json has them ({ id, items: [{ id, group, title, files, game }] }). Replaces what was there. */
export function usePacks(list = []) {
  things.clear();
  for (const pack of list) for (const x of pack.items) things.set(x.id, { ...x, src: `./packs/${pack.id}/${x.files[0]}`, cloth: x.files[1] && `./packs/${pack.id}/${x.files[1]}` });
}
if (globalThis.KOSHKA_PACKS) usePacks(globalThis.KOSHKA_PACKS);

/** The thing with this id (worn in this slot, when given), or null. */
export const packThing = (id, slot) => {
  const x = typeof id === 'string' ? things.get(id) : null;
  return x && (!slot || x.game.slot === slot) ? x : null;
};
export const packGear = (id, slot) => { const x = packThing(id, slot); return x && x.game.slot !== 'toy' ? x : null; };
export const packToy = (id) => packThing(id, 'toy');
/** The picture, relative to index.html; '' for anything else. src/picture.js puts the file itself into the server's pictures. */
export const packSrc = (id) => packThing(id)?.src || '';

/** The things as the fitting room's catalogue has them. */
export const packChoices = () => [...things.values()].map(({ id, group, title, game }) => ({
  id, slot: game.slot, model: id, section: group, gender: game.gender || 'any', name: title,
  price: game.price.coins || game.price.stars, currency: game.price.coins ? 'coins' : 'XTR',
}));

/** The picture in the coordinates of its slot. */
export function packImage({ id, src, game }, transform = '') {
  const [x, y, w, h] = game.box;
  return `<g pointer-events="none" data-wear="${id}"${transform && ` transform="${transform}"`}><image href="${src}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"/></g>`;
}
