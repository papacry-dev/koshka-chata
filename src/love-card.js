// «Сердце дома» for the group chat: the best carer's photo in a gold frame and the cat nuzzling it,
// a short loop (GIF). No <text>: the server has no fonts; the words go into the caption.
import { catSVG } from '../public/cat-live.js';
import { renderRGBA } from './picture.js';
import { encodeGIF } from './gif.js';

export const SIZE = 360;
export const FRAMES = 16;
const SAFE_IMG = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

const heart = (x, y, s, o) => `<path transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${s.toFixed(2)})" opacity="${o.toFixed(2)}"
  d="M0 -6C6 -15 18 -7 9 3Q6 7 0 11Q-6 7 -9 3C-18 -7 -6 -15 0 -6Z" fill="#ff5c86" stroke="#c63660" stroke-width="1.4"/>`;

/** One frame (0 … FRAMES-1) as SVG. photo: a data: image of the person or null (a neutral figure then). */
export function loveFrameSVG(pet, photo, i, { crown = true } = {}) {
  const t = i / FRAMES, wave = Math.sin(t * Math.PI * 2);
  const purr = i >= 5 && i <= 10; // eyes closed for a moment: the nuzzle
  const lean = 6 + 6 * Math.max(0, wave);
  const cat = catSVG({ ...pet, want: null, sleeping: false, emotion: null }, purr ? 'pet' : 'happy', `love${i}`)
    .replace('<svg ', `<svg x="${(128 - lean).toFixed(1)}" y="${(96 - 5 * Math.abs(wave)).toFixed(1)}" width="250" height="231" `);
  const face = photo && SAFE_IMG.test(photo)
    ? `<image href="${photo}" x="36" y="56" width="132" height="158" preserveAspectRatio="xMidYMid slice" clip-path="url(#oval)"/>`
    : `<g clip-path="url(#oval)"><rect x="36" y="56" width="132" height="158" fill="#8f7bd9"/>
       <circle cx="102" cy="118" r="28" fill="#ffe3c7"/><path d="M50 214Q102 150 154 214Z" fill="#ffe3c7"/></g>`;
  const hearts = [0, 1, 2].map((k) => {
    const p = (t + k / 3) % 1;
    return heart(168 + 10 * Math.sin((p + k) * 6), 150 - 110 * p, 0.9 + 0.5 * p, p < 0.15 ? p / 0.15 : 1 - (p - 0.15) / 0.85);
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs>
    <radialGradient id="bg" cx="50%" cy="38%" r="75%"><stop offset="0" stop-color="#8e2a3b"/><stop offset="1" stop-color="#4a1220"/></radialGradient>
    <linearGradient id="gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff0b0"/><stop offset=".35" stop-color="#d7a73c"/>
      <stop offset=".6" stop-color="#8a5f1c"/><stop offset=".8" stop-color="#f2cd6a"/><stop offset="1" stop-color="#9b6a20"/></linearGradient>
    <clipPath id="oval"><ellipse cx="102" cy="135" rx="62" ry="76"/></clipPath>
  </defs>
  <rect width="${SIZE}" height="${SIZE}" fill="url(#bg)"/>
  <ellipse cx="180" cy="330" rx="170" ry="34" fill="#2b0a12" opacity=".55"/>
  <ellipse cx="102" cy="135" rx="72" ry="86" fill="url(#gold)" stroke="#6e4a12" stroke-width="3"/>
  <ellipse cx="102" cy="135" rx="62" ry="76" fill="#2d3a2d"/>
  ${face}
  <ellipse cx="102" cy="135" rx="62" ry="76" fill="none" stroke="#b8862a" stroke-width="3"/>
  ${crown ? `<g transform="translate(140 46) rotate(12)"><circle r="17" fill="#8e1629" stroke="#ffcf58" stroke-width="3"/>
    <path d="M-10 -4L-5 1L0 -8L5 1L10 -4L7 7H-7Z" fill="#ffcb37" stroke="#fff3a8" stroke-width="1"/></g>` : ''}
  ${hearts}
  <g transform="rotate(${(-4 * Math.max(0, wave)).toFixed(2)} 250 320)">${cat}</g>
</svg>`;
}

/** The whole loop as a GIF, or null without the renderer. */
export async function loveGIF(pet, photo, opts = {}) {
  const frames = [];
  for (let i = 0; i < FRAMES; i++) {
    const img = await renderRGBA(loveFrameSVG(pet, photo, i, opts));
    if (!img) return null;
    frames.push(img.pixels);
  }
  return encodeGIF(frames, SIZE, SIZE, 9);
}
