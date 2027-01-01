// «Позвать»: the box with the kitten twitches — someone rustles inside. A short loop (GIF) that Telegram plays like a sticker,
// sent with a line under it and one button. Minimal on purpose: a soft background, the box, a few strokes. No <text>:
// the server has no fonts, the words go into the caption. pair: pink, and a heart flies out of the box.
import { petSVG } from '../public/pet.js';
import { renderRGBA } from './picture.js';
import { encodeGIF } from './gif.js';
import { log } from './log.js';

export const SIZE = 320;
export const FRAMES = 20;
export const DELAY = 6; // 1/100 s: the loop is 1.2 s, a pause and then a rustle
const TILT = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -7, 7, -6, 5, -3, 2, -1, 0, 0, 0]; // degrees around the bottom of the box
const HOP = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, -6, -9, -6, -4, -2, -1, 0, 0, 0, 0];
const PEEK = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 10, 12, 12, 10, 7, 4, 2, 0, 0]; // the ears rise over the edge

const heart = (x, y, s, o) => `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})" opacity="${o.toFixed(2)}"
  d="M0 -6C6 -15 18 -7 9 3Q6 7 0 11Q-6 7 -9 3C-18 -7 -6 -15 0 -6Z" fill="#ff5c86" stroke="#c63660" stroke-width="1.6"/>`;

/** One frame (0 … FRAMES-1) as SVG. look: the kitten's look (the ears in the box are its colour). */
export function boxFrameSVG(look, i, { pair = false } = {}) {
  const box = petSVG({ status: 'egg', look }, { size: 200, animate: false, warmers: 0 })
    .replace(/^<svg class="[^"]*"/, '<svg x="45" y="-4"')
    .replace(/ width="[\d.]+" height="[\d.]+"/, ' width="230" height="253"') // petSVG writes 200 × 220.00000000000003
    .replace('<g class="egg-wobble">', `<g transform="translate(0 ${HOP[i]}) rotate(${TILT[i]} 100 198)">`)
    .replace('<g transform="translate(100 150) scale(0.8)">', `<g transform="translate(100 ${150 - PEEK[i]}) scale(0.8)">`);
  const shaking = TILT[i] !== 0;
  // two short strokes on each side while it shakes: the box rustles
  const strokes = shaking ? [-1, 1].map((s) => `<g stroke="${pair ? '#e58aa6' : '#c99b67'}" stroke-width="5" stroke-linecap="round" fill="none" opacity=".75">
    <path d="M${160 + s * 116} 160 q${s * 10} -6 ${s * 12} -18"/><path d="M${160 + s * 104} 194 q${s * 12} -2 ${s * 18} -12"/></g>`).join('') : '';
  // the pair: a heart flies up out of the box after the rustle and fades
  const t = (i - 11) / 8;
  const hearts = pair && t >= 0 && t <= 1 ? heart(160 + 14 * Math.sin(t * 5), 122 - 96 * t, 1.6 + 0.8 * t, t < 0.2 ? t / 0.2 : 1 - (t - 0.2) / 0.8)
    + (t > 0.25 ? heart(196 - 10 * Math.sin(t * 4), 132 - 80 * (t - 0.25), 1.1 + 0.5 * t, Math.max(0, 1 - (t - 0.25) / 0.75)) : '') : '';
  const [c0, c1] = pair ? ['#fff3f6', '#ffd6e2'] : ['#fff7ec', '#ffe1c2'];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs><radialGradient id="bg" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="${c0}"/><stop offset="1" stop-color="${c1}"/></radialGradient></defs>
  <rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>
  ${strokes}
  ${box}
  ${hearts}
</svg>`;
}

const cache = new Map(); // `${pair}:${look}` -> GIF: the same box looks the same every time
/** The whole loop as a GIF, or null without the renderer. */
export async function boxGIF(look, { pair = false } = {}) {
  const key = `${pair ? 1 : 0}:${JSON.stringify(look || {})}`;
  if (cache.has(key)) return cache.get(key);
  const started = Date.now();
  const frames = [];
  for (let i = 0; i < FRAMES; i++) {
    const img = await renderRGBA(boxFrameSVG(look, i, { pair }));
    if (!img) return null;
    frames.push(img.pixels);
  }
  const gif = encodeGIF(frames, SIZE, SIZE, DELAY);
  // how long a new box takes to draw (1.01: 14 s on the server, the whole game waited; «Позвать половинку» stayed silent)
  log.info('box_gif', { ms: Date.now() - started, kb: Math.round(gif.length / 1024), pair });
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  cache.set(key, gif);
  return gif;
}
