// Draws public/boot-cat.svg, the kitten of the loading screen: node scripts/boot-cat.js
// A separate animated picture, so it moves before any of the game's code has arrived.
import fs from 'node:fs';
import path from 'node:path';
import { catSVG } from '../public/cat-live.js';

const cat = { stage: 1, mood: 80, hunger: 80, health: 100, equipped: {}, look: { fur: '#f39a4c', pattern: 'tabby', eyes: '#7cc45a', ears: 'normal', coat: 'short', tail: 'normal', nose: '#f59aab' } };
const css = `
[data-part=tail]{animation:tail 1.9s ease-in-out infinite;transform-origin:60px -30px}
[data-part=head]{animation:head 3.8s ease-in-out infinite;transform-origin:0 -110px}
@keyframes tail{50%{rotate:9deg}}
@keyframes head{0%,100%{rotate:-3deg}50%{rotate:4deg}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}`;
const svg = catSVG(cat, 'idle', 'boot').replace(/>\s+</g, '><').replace(/(<svg[^>]*>)/, `$1<style>${css}</style>`);
fs.writeFileSync(path.join(import.meta.dirname, '../public/boot-cat.svg'), svg);
