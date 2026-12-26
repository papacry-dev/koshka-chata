// SVG → PNG. @resvg/resvg-js is optional: without it (or if rendering fails) the message goes out as text.
import crypto from 'node:crypto';

export const CACHE_MAX = 32; // ~100–150 KB per PNG, so a few MB at most
const cache = new Map();
let lib;

const loadResvg = () => (lib ??= import('@resvg/resvg-js').catch((e) => {
  console.error('pictures off:', e.message);
  return null;
}));

/** @returns {Promise<Buffer|null>} */
export async function renderPNG(svg) {
  const key = crypto.createHash('sha1').update(svg).digest('base64');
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
    const png = (await resvg.renderAsync(svg, { font: { loadSystemFonts: false } })).asPng();
    cache.set(key, png);
    if (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
    return png;
  } catch (e) {
    console.error('render', e.message);
    return null;
  }
}
