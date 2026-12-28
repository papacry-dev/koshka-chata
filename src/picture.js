// SVG → PNG. @resvg/resvg-js is optional: without it (or if rendering fails) the message goes out as text.
import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';
import { encodeWebP, unpremultiply } from './webp.js';

export const CACHE_MAX = 32; // ~100–150 KB per PNG, so a few MB at most
const cache = new Map();
let lib;

const loadResvg = () => (lib ??= import('@resvg/resvg-js').catch((e) => {
  console.error('pictures off:', e.message);
  return null;
}));

// Things drawn as pictures (public/wardrobe-nb/) are linked by the page; resvg needs the file itself.
const withFiles = (svg) => svg.replace(/href="\.\/wardrobe-nb\/(nb_[a-z]+_\d\d)\.png"/g, (_, id) =>
  `href="data:image/png;base64,${readFileSync(new URL(`../public/wardrobe-nb/${id}.png`, import.meta.url)).toString('base64')}"`);

/** @returns {Promise<Buffer|null>} */
export const renderPNG = (svg) => render(svg, 'png');

/** Raw RGBA pixels of an SVG (for the GIF encoder), or null without resvg. @returns {Promise<{pixels: Buffer, width: number, height: number}|null>} */
export async function renderRGBA(svg) {
  const resvg = await loadResvg();
  if (!resvg) return null;
  try {
    const img = await resvg.renderAsync(withFiles(svg), { font: { loadSystemFonts: false } });
    return { pixels: unpremultiply(img.pixels), width: img.width, height: img.height };
  } catch (e) {
    console.error('render', e.message);
    return null;
  }
}

/** A sticker: Telegram takes only WEBP for them. @returns {Promise<Buffer|null>} */
export const renderSticker = (svg) => render(svg, 'webp');

async function render(svg, format) {
  const key = format + crypto.createHash('sha1').update(svg).digest('base64');
  const hit = cache.get(key);
  if (hit) {
    cache.delete(key);
    cache.set(key, hit);
    return hit;
  }
  const resvg = await loadResvg();
  if (!resvg) return null;
  try {
    // renderAsync works in the libuv thread pool, so the HTTP server keeps answering
    const img = await resvg.renderAsync(withFiles(svg), { font: { loadSystemFonts: false } });
    const png = format === 'png' ? img.asPng() : encodeWebP(unpremultiply(img.pixels), img.width, img.height);
    cache.set(key, png);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return png;
  } catch (e) {
    console.error('render', e.message);
    return null;
  }
}
