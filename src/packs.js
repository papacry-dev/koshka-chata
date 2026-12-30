// The packs in public/packs/ on the server: their things for the shop, and the list the page loads as /packs/all.js.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';
import { usePacks, packThing, SLOT_OF } from '../public/packs.js';

export const PACKS_DIR = path.join(import.meta.dirname, '../public/packs');
export const PRICES = { coins: [30, 60, 100, 180], stars: [5, 15, 29, 59, 99] };
export const ACTIONS = ['roll', 'bounce', 'swat', 'pounce', 'chase', 'cuddle', 'puzzle', 'hide'];
const EMOJI = { hats: '🎩', glasses: '👓', collars: '🎀', jewelry: '💎', clothes: '👕', costumes: '🎭', leashes: '🐾', backs: '🎒', toys: '🧶' };
const RARITY = { 5: 'common', 15: 'uncommon', 29: 'rare', 59: 'epic', 99: 'legendary' };
const HEX = /^#[0-9a-f]{6}$/i;
const LIMIT = { file: 120_000, pack: 12_000_000 }; // bytes: r2up takes 50 MB of code in all

/** What is wrong with a pack, in words; [] when it can go into the game. read(file) → Buffer or null. */
export function packErrors(pack, dirName, read) {
  const errors = [];
  if (pack?.r2up_pack !== 1 || !Array.isArray(pack.items)) return [`${dirName}: pack.json needs "r2up_pack": 1 and "items"`];
  if (!/^[a-z][a-z0-9]{1,11}$/.test(dirName)) errors.push(`${dirName}: the folder name is 2–12 small latin letters and digits`);
  const seen = new Set();
  let total = 0;
  for (const x of pack.items) {
    const at = `${dirName}/${x?.id}`, game = x?.game || {};
    const need = (ok, msg) => { if (!ok) errors.push(`${at}: ${msg}`); };
    need(new RegExp(`^${dirName}_[a-z0-9_]{1,40}$`).test(x?.id), `the id starts with ${dirName}_`);
    need(!seen.has(x?.id), 'the id is used twice');
    seen.add(x?.id);
    need(typeof x?.title === 'string' && x.title.trim() && x.title.length <= 40 && !/[<>]/.test(x.title), 'title: 1–40 letters');
    need(Object.hasOwn(SLOT_OF, x?.group) && SLOT_OF[x.group] === game.slot, `slot «${game.slot}» does not belong to group «${x?.group}»`);
    const [cur, ...more] = Object.keys(game.price || {});
    need(!more.length && PRICES[cur]?.includes(game.price[cur]), 'price: one of coins 30/60/100/180 or stars 5/15/29/59/99');
    // the author picks things by the words, players pay the number: they must agree
    if (x?.price !== undefined) need(parseInt(x.price, 10) === game.price?.[cur] && (cur === 'coins' ? /монет/ : /зв[её]зд/).test(x.price), `the words «${x.price}» differ from game.price`);
    need([undefined, 'any', 'm', 'f'].includes(game.gender), 'gender: any, m or f');
    if (game.slot === 'toy') need(ACTIONS.includes(game.action) && game.mood >= 1 && game.mood <= 20, 'a toy needs action and mood 1–20');
    else need(game.box?.length === 4 && game.box.every(Number.isFinite) && game.box[2] > 0 && game.box[3] > 0 && game.box.every((v) => Math.abs(v) <= 420), 'box: [x, y, width, height], each within 420');
    if (game.sleeves) need(game.slot === 'body' && HEX.test(game.sleeves.color) && HEX.test(game.sleeves.trim), 'sleeves: color and trim as #rrggbb, only for the body');
    const file = x?.files?.[0];
    const safe = typeof file === 'string' && /^items\/[a-z0-9_]+\.png$/.test(file);
    need(safe, 'files[0]: items/<name>.png');
    const png = safe ? read(file) : null;
    need(png?.subarray(1, 4).toString() === 'PNG', 'the PNG is missing');
    if (x?.files?.[1]) need(game.sleeves && /^items\/[a-z0-9_]+\.png$/.test(x.files[1]) && read(x.files[1])?.length <= 20_000, 'files[1]: the cloth of the sleeves, items/<name>.png up to 20 KB');
    need(!png || png.length <= LIMIT.file, `the PNG is over ${LIMIT.file / 1000} KB`);
    total += png?.length || 0;
  }
  if (total > LIMIT.pack) errors.push(`${dirName}: pictures over ${LIMIT.pack / 1e6} MB`);
  return errors;
}

/** Reads the packs of a folder. A broken pack is left out and named in errors: it must not stop the game. */
export function readPacks(dir = PACKS_DIR) {
  const packs = [], errors = [];
  let names = [];
  try { names = fs.readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort(); } catch {}
  for (const id of names) {
    const read = (file) => { try { return fs.readFileSync(path.join(dir, id, file)); } catch { return null; } };
    let pack = null, wrong;
    try { pack = JSON.parse(read('pack.json')); wrong = packErrors(pack, id, read); } catch (e) { wrong = [`${id}: pack.json: ${e.message}`]; }
    if (wrong.length) errors.push(...wrong);
    else packs.push({ id, items: pack.items.map(({ id, group, title, files, game }) => ({ id, group, title, files: files.slice(0, game.sleeves ? 2 : 1), game })) });
  }
  return { packs, errors };
}

const { packs, errors } = readPacks();
for (const e of errors) console.error('pack left out:', e);
usePacks(packs);

/** /packs/all.js: a plain script, so the page has the list before its modules run. */
export const packsScript = (list = packs) => `globalThis.KOSHKA_PACKS=${JSON.stringify(list).replace(/</g, '\\u003c')};\n`;

/** The thing as the game knows items (see ITEMS in public/shared.js), or null. */
export function packItem(id) {
  const x = packThing(id);
  if (!x) return null;
  const { slot, price, gender = 'any', mood, action } = x.game;
  const item = { kind: slot === 'toy' ? 'toy' : 'wear', originPack: 'pack', section: x.group, gender, name: x.title, emoji: EMOJI[x.group],
    rarity: RARITY[price.stars] || (price.coins < 100 ? 'common' : 'uncommon'), price };
  return slot === 'toy' ? { ...item, uses: 0, mood, action } : { ...item, slot, covers: [] };
}

/** PACKS=0 stops sales; things already bought stay on the cats. */
export const packsOnSale = () => config.dev || process.env.PACKS !== '0';
