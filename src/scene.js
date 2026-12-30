// Picture for a chat message: this very cat, in the room, at this moment.
// sceneSVG(pet, moment) is pure (same input → same string) and has no <text>: the server needs no fonts.
import { catSVG, emotionFor } from '../public/cat-live.js';
import { isDressed } from '../public/wardrobe-v2/render.js';

export const W = 1280;
export const H = 720;
const FLOOR = 646; // where the paws stand
const INK = '#2b2d42';

/** The fields of a pet row the picture depends on, copied at the moment of the message. */
export function petView(pet, now = Date.now()) {
  if (!pet) return null;
  const { status, stage, branch, breed, mood, hunger, health, clean } = pet;
  return {
    status, stage, branch, breed, mood, hunger, health, clean,
    look: { ...pet.look }, equipped: { ...pet.equipped },
    sleeping: now < (pet.sleep_until || 0),
    offended: now < (pet.offended_until || 0),
  };
}

/**
 * The only place that knows how a cat is drawn. Paws stand at (x, y); `size` is the cat's scale.
 * pose: sit | meow | happy | content | sad | sick | sleep | hungry, or any pose of cat-live.js.
 */
export function drawCat(pet, { x = W / 2, y = FLOOR, size = 2.95, pose = 'sit' } = {}) {
  const calm = pose === 'sit' || pose === 'meow';
  const state = calm && pet.mood < 30 ? 'sad' : { sit: 'idle', meow: 'want', content: 'happy' }[pose] ?? pose;
  const svg = catSVG(pet, state, 'chat', feeling(pet, pose));
  const inner = svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
  const k = size * 0.5; // the live cat is drawn on a larger grid
  return `<g transform="translate(${x} ${y}) scale(${k})" stroke-linejoin="round" stroke-linecap="round">${inner}</g>`;
}

/** The emotion over a scene's pose: a calm cat shows what it feels; a sad, sick or hungry pose gets its full face. */
function feeling(pet, pose) {
  if (pose === 'sit' || pose === 'meow') {
    const e = emotionFor({ ...pet, sleeping: false, want: pose === 'meow' });
    return e === 'love' ? null : e; // «love» is for answered care, not for sitting in the room
  }
  if (pose === 'sad') return pet.offended ? 'offended' : 'sad';
  return { sick: 'sick', hungry: 'hungry' }[pose] ?? null;
}

// ---------- room ----------
const LIGHT = {
  morning: { wall: '#ffe3c4', wall2: '#ffd2b0', floor: '#d99e6c', sky: ['#ffd6a5', '#bde0fe'], tint: null },
  day: { wall: '#cfe8e4', wall2: '#bcdcd8', floor: '#d3a372', sky: ['#8ecdf7', '#d6f0ff'], tint: null },
  evening: { wall: '#f2c6b4', wall2: '#e2a9a5', floor: '#b97f58', sky: ['#6d5a9c', '#ff9e6d'], tint: ['#ff7b54', 0.08] },
  night: { wall: '#4a5181', wall2: '#3d436e', floor: '#6f5570', sky: ['#111535', '#2c3468'], tint: ['#1b1f4a', 0.2] },
};
export const lightAt = (hour = 12) => (hour >= 5 && hour < 11 ? 'morning' : hour >= 11 && hour < 17 ? 'day' : hour >= 17 && hour < 21 ? 'evening' : 'night');

const rect = (x, y, w, h, fill, r = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" ${extra}/>`;
const circle = (x, y, r, fill, extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
const oval = (x, y, rx, ry, fill, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${extra}/>`;
const path = (d, fill = 'none', extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const line = (d, color, width, extra = '') => path(d, 'none', `stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}`);
const stroked = (color, width = 4) => `stroke="${color}" stroke-width="${width}" stroke-linejoin="round"`;
const at = (x, y, s, inner, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${s})">${inner}</g>`;
/** A prop enlarged around the point where it stands. */
const big = (x, y, inner, s = 1.5) => `<g transform="translate(${x} ${y}) scale(${s}) translate(${-x} ${-y})">${inner}</g>`;

const heart = (x, y, s = 1, fill = '#ff5d8f') => at(x, y, s, path('M0 18 C-26 2 -30 -18 -15 -24 C-7 -27 -2 -21 0 -15 C2 -21 7 -27 15 -24 C30 -18 26 2 0 18 Z', fill, stroked(fill === 'none' ? '#d6336c' : '#c2255c')));
const star = (x, y, r, fill = '#ffd43b') => path(`M${x} ${y - r} L${x + r * 0.28} ${y - r * 0.28} L${x + r} ${y} L${x + r * 0.28} ${y + r * 0.28} L${x} ${y + r} L${x - r * 0.28} ${y + r * 0.28} L${x - r} ${y} L${x - r * 0.28} ${y - r * 0.28} Z`, fill);
const zed = (x, y, s) => {
  const d = `M${x} ${y} h${s} l${-s} ${s} h${s}`;
  return line(d, '#4c55a8', Math.max(4, s / 5) + 6) + line(d, '#e5e9ff', Math.max(4, s / 5)); // readable day and night
};

function sky(light) {
  const night = light === 'night';
  const orb = night ? circle(214, 130, 30, '#fff3bf') + circle(228, 120, 27, '#181d44')
    : circle(light === 'day' ? 250 : 140, light === 'day' ? 120 : 200, 34, light === 'evening' ? '#ffd166' : '#ffe066');
  const stars = night ? [[125, 118], [160, 190], [268, 205], [290, 105], [112, 232]].map(([x, y]) => star(x, y, 8, '#fff')).join('') : '';
  const clouds = night ? '' : `<g fill="#fff" opacity="0.8">${oval(150, 135, 34, 14, '#fff')}${oval(172, 126, 24, 16, '#fff')}</g>`;
  return orb + stars + clouds;
}

function room(light, { rain = false, window = true, rug = true } = {}) {
  const L = LIGHT[light];
  const drops = rain ? Array.from({ length: 34 }, (_, i) => line(`M${102 + ((i * 47) % 205)} ${92 + ((i * 83) % 160)} l-7 18`, '#dbeafe', 3)).join('') : '';
  const win = window ? `${rect(78, 66, 260, 220, '#fff7ee', 16)}
    ${rect(94, 82, 228, 188, 'url(#sky)', 6)}${rain ? rect(94, 82, 228, 188, '#4b5573', 6, 'opacity="0.75"') + drops : sky(light)}
    ${line('M208 82 V270 M94 176 H322', '#fff7ee', 10)}${rect(64, 284, 288, 20, '#fff7ee', 8)}` : '';
  const stripes = Array.from({ length: 11 }, (_, i) => rect(40 + i * 120, 0, 44, 540, L.wall2, 0, 'opacity="0.45"')).join('');
  const boards = line('M0 596 H1280 M0 662 H1280', '#000', 3, 'opacity="0.12"')
    + line('M180 544 V596 M700 544 V596 M1100 544 V596 M440 596 V662 M940 596 V662 M260 662 V720 M820 662 V720', '#000', 3, 'opacity="0.12"');
  return `<defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L.sky[0]}"/><stop offset="1" stop-color="${L.sky[1]}"/></linearGradient></defs>
    ${rect(0, 0, W, H, L.wall)}${stripes}${win}
    ${rect(0, 540, W, 180, L.floor)}${boards}${rect(0, 530, W, 16, '#fff7ee', 0, 'opacity="0.85"')}
    ${rug ? oval(640, 648, 320, 52, '#e76f6f') + oval(640, 648, 262, 40, '#f4a6a6') + oval(640, 648, 196, 28, '#f9c9c0') : ''}`;
}

// ---------- props (paws level is y = 646) ----------
function bowl(x, y, full) {
  const food = full ? [[-34, -2], [-12, -10], [12, -6], [34, -1], [0, 2], [-22, 4], [22, 4]].map(([dx, dy]) => circle(x + dx, y - 34 + dy, 13, '#a9672f', stroked('#7f4a1d', 2))).join('') : '';
  return `${oval(x, y + 22, 96, 12, '#000', 'opacity="0.14"')}${path(`M${x - 74} ${y - 30} L${x + 74} ${y - 30} L${x + 92} ${y + 18} Q${x} ${y + 36} ${x - 92} ${y + 18} Z`, '#4dabf7', stroked('#1c6fb8'))}
    ${oval(x, y - 30, 74, 20, '#d0ebff', stroked('#1c6fb8'))}${oval(x, y - 28, 56, 12, '#74c0fc')}${food}
    ${at(x, y - 2, 1, path('M-22 0 Q-8 -14 12 0 Q-8 14 -22 0 Z M10 0 L26 -10 L26 10 Z', '#fff'))}`;
}
const yarn = (x, y) => `${oval(x, y + 46, 62, 10, '#000', 'opacity="0.14"')}${line(`M${x + 30} ${y + 36} C${x + 90} ${y + 60} ${x + 120} ${y + 20} ${x + 170} ${y + 44}`, '#e8590c', 7)}
  ${circle(x, y, 50, '#ff922b', stroked('#d9480f'))}${line(`M${x - 40} ${y - 24} Q${x} ${y + 4} ${x + 44} ${y - 16} M${x - 48} ${y + 4} Q${x - 4} ${y + 30} ${x + 46} ${y + 18} M${x - 22} ${y - 42} Q${x + 24} ${y - 6} ${x + 10} ${y + 46}`, '#d9480f', 5)}`;
const mouse = (x, y, s = 1) => at(x, y, s, `${line('M46 8 C80 20 70 -26 104 -18', '#e599a6', 6)}${path('M-58 14 Q-40 -34 10 -28 Q52 -22 50 14 Z', '#adb5bd', stroked('#6c757d'))}
  ${circle(-14, -26, 17, '#adb5bd', stroked('#6c757d'))}${circle(-14, -26, 8, '#ffc9c9')}${circle(-36, -2, 5, INK)}${circle(-58, 13, 6, '#e599a6')}`);
const tray = (x, y, dirty) => `${oval(x, y + 24, 130, 14, '#000', 'opacity="0.14"')}${path(`M${x - 112} ${y - 40} L${x + 112} ${y - 40} L${x + 96} ${y + 22} L${x - 96} ${y + 22} Z`, '#20c997', stroked('#0b7a5c'))}
  ${oval(x, y - 40, 112, 24, dirty ? '#cbb892' : '#f1e3bf', stroked('#0b7a5c'))}
  ${dirty ? [[-44, -42], [6, -34], [46, -45]].map(([dx, dy]) => oval(x + dx, y + dy, 16, 10, '#7a5230')).join('')
    + [-60, 0, 60].map((dx) => line(`M${x + dx} ${y - 76} q-22 -24 0 -48 q22 -24 0 -48`, '#8a9a3b', 7)).join('')
    : star(x - 60, y - 96, 20) + star(x + 20, y - 130, 26) + star(x + 78, y - 84, 16)}`;
const cushion = (x, y) => `${oval(x, y + 14, 200, 34, '#000', 'opacity="0.14"')}${oval(x, y, 196, 46, '#9775fa', stroked('#6741d9'))}${oval(x, y - 8, 150, 28, '#d0bfff')}`;
const bed = (x, y) => `${cushion(x, y)}${at(x - 62, y - 30, 1, `${rect(-64, -30, 128, 56, '#fff', 26, stroked('#adb5bd'))}${line('M-36 -10 q18 12 0 24', '#ced4da', 4)}`, -8)}
  ${path(`M${x - 10} ${y - 34} Q${x + 110} ${y - 52} ${x + 168} ${y - 6} Q${x + 110} ${y + 38} ${x - 6} ${y + 26} Z`, '#74c0fc', stroked('#1c6fb8'))}${star(x + 46, y - 14, 14, '#fff3bf')}${star(x + 104, y - 2, 12, '#fff3bf')}`;
function door(x, open) {
  return `${rect(x - 104, 176, 208, 366, '#fff7ee', 10)}${open
    ? rect(x - 88, 192, 176, 350, 'url(#sky)') + circle(x + 30, 250, 22, '#ffe066') + rect(x - 88, 470, 176, 72, '#8ac47c') + path(`M${x - 88} 192 L${x - 150} 220 L${x - 150} 560 L${x - 88} 542 Z`, '#a0673c', stroked('#6d4426'))
    : rect(x - 88, 192, 176, 350, '#a0673c', 6, stroked('#6d4426')) + rect(x - 64, 216, 128, 126, '#8a5630', 8) + rect(x - 64, 366, 128, 150, '#8a5630', 8) + circle(x - 58, 388, 12, '#ffd43b', stroked('#c99700', 3))}`;
}
const wardrobe = (x) => `${oval(x, 646, 200, 18, '#000', 'opacity="0.16"')}${rect(x - 170, 438, 340, 202, '#a0673c', 12, stroked('#6d4426'))}${rect(x - 190, 418, 380, 34, '#b87a49', 8, stroked('#6d4426'))}
  ${line(`M${x} 460 V630`, '#6d4426', 5)}${circle(x - 24, 540, 10, '#ffd43b')}${circle(x + 24, 540, 10, '#ffd43b')}`;
function cardboard(x, y, w, h) {
  return `${oval(x, y, w * 0.62, 14, '#000', 'opacity="0.14"')}${rect(x - w / 2, y - h, w, h, '#c99b67', 6, stroked('#8a6239'))}${rect(x - 16, y - h, 32, h * 0.4, '#e9d3a8')}
    ${line(`M${x - w * 0.3} ${y - h * 0.22} v-${h * 0.22} m-12 14 l12 -14 l12 14`, '#8a6239', 6)}`;
}
const gift = (x, y, s = 1) => at(x, y, s, `${oval(0, 4, 96, 13, '#000', 'opacity="0.14"')}${rect(-70, -104, 140, 108, '#ff6b6b', 8, stroked('#c92a2a'))}${rect(-84, -130, 168, 34, '#ff8787', 8, stroked('#c92a2a'))}
  ${rect(-14, -130, 28, 134, '#ffd43b')}${path('M0 -132 C-60 -186 -86 -122 0 -132 C86 -122 60 -186 0 -132 Z', '#ffd43b', stroked('#c99700'))}`);
const confetti = () => Array.from({ length: 46 }, (_, i) => {
  const x = 380 + ((i * 167) % 860), y = 30 + ((i * 97) % 300);
  return rect(x, y, 12, 22, ['#ff6b6b', '#ffd43b', '#51cf66', '#4dabf7', '#cc5de8'][i % 5], 3, `transform="rotate(${(i * 53) % 180} ${x + 6} ${y + 11})"`);
}).join('');
const mug = (x, y) => `${path(`M${x - 130} ${y + 16} C${x - 90} ${y - 20} ${x - 40} ${y + 30} ${x - 4} ${y + 4} C${x + 30} ${y - 6} ${x + 30} ${y + 34} ${x - 30} ${y + 34} C${x - 90} ${y + 44} ${x - 160} ${y + 40} ${x - 130} ${y + 16} Z`, '#8a5a3b', 'opacity="0.75"')}
  ${at(x + 46, y - 14, 1, `${rect(-46, -38, 100, 76, '#4dabf7', 14, stroked('#1c6fb8'))}${line('M54 -20 q40 4 26 30 q-10 16 -26 10', '#1c6fb8', 12)}${oval(-46, 0, 15, 38, '#5c3a21', stroked('#1c6fb8'))}`, 14)}`;
const brokenPot = (x, y) => `${path(`M${x - 40} ${y + 24} q10 -44 60 -30 q30 -20 56 6 q44 -4 40 28 q-80 22 -156 -4 Z`, '#6d4c33')}
  ${at(x - 46, y - 14, 1, `${path('M-46 -38 L40 -30 L40 30 L-46 38 Z', '#e8590c', stroked('#a83c08'))}${rect(34, -40, 24, 80, '#f76707', 6, stroked('#a83c08'))}${path('M-20 -34 L-6 -8 L-22 6 L-8 34', 'none', stroked('#7f2d05'))}`, 12)}
  ${line(`M${x + 14} ${y + 10} q34 -18 62 -62`, '#2b8a3e', 8)}${[[78, -58, -34], [50, -52, 30], [92, -30, 14]].map(([dx, dy, r]) => oval(x + dx, y + dy, 28, 13, '#40c057', `transform="rotate(${r} ${x + dx} ${y + dy})" ${stroked('#2b8a3e', 3)}`)).join('')}`;
const medicine = (x, y) => `${oval(x, y + 6, 70, 11, '#000', 'opacity="0.14"')}${rect(x - 44, y - 110, 88, 112, '#fff', 14, stroked('#868e96'))}${rect(x - 28, y - 136, 56, 30, '#e03131', 8)}
  ${rect(x - 10, y - 82, 20, 58, '#e03131', 4)}${rect(x - 29, y - 63, 58, 20, '#e03131', 4)}${oval(x + 82, y - 6, 24, 11, '#ffa8a8', stroked('#e03131', 3))}`;
const blanket = () => `${path('M330 690 C350 600 420 540 520 532 Q640 576 760 532 C860 540 930 600 950 690 Q640 724 330 690 Z', '#74c0fc', stroked('#1c6fb8', 5))}
  ${path('M486 535 Q640 596 794 535 L812 566 Q640 636 468 566 Z', '#fff', stroked('#1c6fb8'))}
  ${[[420, 650], [520, 618], [530, 682], [640, 650], [750, 682], [760, 618], [862, 650]].map(([x, y]) => star(x, y, 18, '#fff3bf')).join('')}`;
const ruler = (x) => `${rect(x - 34, 110, 68, 430, '#ffe066', 10, stroked('#c99700'))}${Array.from({ length: 15 }, (_, i) => line(`M${x - 34} ${136 + i * 28} h${i % 2 ? 22 : 38}`, '#8a6500', 5)).join('')}
  ${line(`M${x + 66} 500 V190 M${x + 38} 226 L${x + 66} 190 L${x + 94} 226`, '#2f9e44', 18)}`;
const rosette = (x, y, fill, s = 1) => at(x, y, s, `${path('M-24 20 L-44 96 L-18 82 L-4 104 L6 30 Z M24 20 L44 96 L18 82 L4 104 L-6 30 Z', fill)}${circle(0, 0, 46, fill, stroked('#fff', 6))}${circle(0, 0, 24, '#fff3bf')}${star(0, 0, 18, '#f08c00')}`);
const podium = () => `${rect(480, 540, 320, 160, '#ffd43b', 12, stroked('#c99700', 5))}${rect(260, 596, 220, 104, '#ced4da', 12, stroked('#868e96', 5))}${rect(800, 624, 220, 76, '#e8a672', 12, stroked('#a0673c', 5))}${star(640, 620, 46, '#fff')}`;
const paw = (x, y, s, fill) => at(x, y, s, `${oval(0, 8, 17, 14, fill)}${circle(-19, -10, 8, fill)}${circle(-7, -21, 8, fill)}${circle(8, -21, 8, fill)}${circle(20, -10, 8, fill)}`);
const calendar = (x, y) => `${rect(x - 170, y, 340, 290, '#fff', 18, stroked('#495057'))}${path(`M${x - 170} ${y + 66} V${y + 18} q0 -18 18 -18 h304 q18 0 18 18 V${y + 66} Z`, '#e03131')}
  ${circle(x - 96, y + 4, 12, '#495057')}${circle(x + 96, y + 4, 12, '#495057')}
  ${[96, 140, 76, 164, 120, 180, 148].map((h, i) => rect(x - 138 + i * 41, y + 262 - h, 28, h, ['#51cf66', '#ffd43b', '#4dabf7'][i % 3], 7)).join('')}${paw(x, y + 36, 0.9, '#fff')}`;
const bag = (x, y) => `${oval(x, y + 6, 92, 13, '#000', 'opacity="0.14"')}${line(`M${x - 34} ${y - 124} q0 -54 34 -54 q34 0 34 54`, '#862e9c', 10)}${path(`M${x - 66} ${y - 132} L${x + 66} ${y - 132} L${x + 84} ${y} L${x - 84} ${y} Z`, '#cc5de8', stroked('#862e9c'))}${star(x, y - 62, 38)}`;
const keyboard = (x, y) => `${oval(x, y + 30, 210, 18, '#000', 'opacity="0.14"')}${rect(x - 200, y - 44, 400, 80, '#495057', 14, stroked(INK))}
  ${Array.from({ length: 3 }, (_, r) => Array.from({ length: 10 - (r === 2 ? 1 : 0) }, (__, i) => rect(x - 186 + i * 38 + r * 8, y - 34 + r * 22, 28, 16, (i * 7 + r * 3) % 8 ? '#dee2e6' : '#ffd43b', 4)).join('')).join('')}`;
const hearts = () => heart(400, 250, 1.5) + heart(880, 190, 2.1) + heart(930, 370, 1.2) + heart(380, 420, 0.9) + heart(820, 80, 1);
const carrierBack = (x) => `${oval(x, 652, 210, 20, '#000', 'opacity="0.16"')}${line(`M${x - 76} 312 q0 -70 76 -70 q76 0 76 70`, '#2b44a8', 26)}
  ${path(`M${x - 180} 652 V400 Q${x - 180} 300 ${x} 300 Q${x + 180} 300 ${x + 180} 400 V652 Z`, '#4c6ef5', stroked('#2b44a8', 7))}${rect(x - 134, 360, 268, 266, '#22305f', 36)}
  ${[-1, 1].map((k) => [0, 1, 2].map((i) => rect(x + k * 157 - 8, 440 + i * 44, 16, 26, '#22305f', 8)).join('')).join('')}`;
const grate = (x, y, w, h) => `${Array.from({ length: 5 }, (_, i) => line(`M${x + (i * w) / 4} ${y} V${y + h}`, '#e9ecef', 9)).join('')}${line(`M${x} ${y} H${x + w} M${x} ${y + h} H${x + w}`, '#e9ecef', 11)}`;
const carrierClosed = (x) => `${grate(x - 130, 512, 260, 108)}${rect(x - 180, 620, 360, 34, '#4c6ef5', 14, stroked('#2b44a8', 7))}`;
const carrierOpen = (x) => `${rect(x - 180, 620, 360, 34, '#4c6ef5', 14, stroked('#2b44a8', 7))}${path(`M${x + 134} 366 L${x + 232} 394 V640 L${x + 134} 622 Z`, '#adb5bd', 'opacity="0.35"')}
  ${[0, 1, 2, 3].map((i) => line(`M${x + 136 + i * 32} ${368 + i * 9} V${620 + i * 6}`, '#868e96', 8)).join('')}${line(`M${x + 134} 366 L${x + 232} 394 M${x + 134} 622 L${x + 232} 640`, '#868e96', 10)}`;

// ---------- moments ----------
export const WANT_KINDS = ['food', 'play', 'cuddle', 'litter', 'sleep', 'door', 'stuck', 'praise'];
export const MOMENTS = ['want', 'answered', 'ignored', 'mischief', 'gift', 'growth', 'sick', 'adopted', 'box', 'moved', 'gone', 'fair', 'report', 'purchase', 'sleep', 'call', 'keyboard', 'hungry', 'home'];

const sleeping = (cat) => cushion(640, 632) + cat({ y: 636, pose: 'sleep' }) + zed(850, 290, 34) + zed(920, 210, 46) + zed(1000, 110, 60);
const playthings = () => big(960, 646, yarn(940, 596), 1.4) + mouse(290, 620, 1.7);
const tally = (n, x, draw) => [0, 1, 2].map((i) => draw(x + i * 112, 240 - (i % 2) * 54, i < n)).join('');

const WANT = {
  food: (cat) => cat({ pose: 'meow' }) + big(1010, 660, bowl(1010, 636, false)),
  play: (cat) => cat({ pose: 'meow' }) + playthings(),
  cuddle: (cat, m) => cat({ pose: 'meow' }) + tally(m.have || 0, 890, (x, y, on) => heart(x, y, 2.4, on ? '#ff5d8f' : 'none')),
  litter: (cat) => cat({ x: 520, pose: 'meow' }) + big(990, 650, tray(990, 626, true), 1.35),
  sleep: (cat) => cat({ x: 540, pose: 'hungry' }) + bed(1020, 630) + zed(810, 250, 34) + zed(880, 170, 46) + zed(970, 70, 60),
  door: (cat) => door(1010, false) + cat({ x: 660, pose: 'meow' }),
  stuck: (cat) => wardrobe(640) + cat({ y: 424, size: 2.1, pose: 'meow' }) + line('M370 300 l-48 -18 M376 248 l-36 -38 M910 300 l48 -18 M904 248 l36 -38', '#e03131', 11),
  praise: (cat, m) => path('M560 0 L720 0 L900 660 L380 660 Z', '#fff3bf', 'opacity="0.35"') + cat({ pose: 'happy' }) + mouse(960, 616, 1.9)
    + tally(m.have || 0, 890, (x, y, on) => star(x, y, 50, on ? '#ffd43b' : '#fff')),
};

const ANSWERED = {
  food: (cat) => cat({ pose: 'content' }) + big(1010, 660, bowl(1010, 636, true)),
  play: (cat) => cat({ pose: 'happy' }) + playthings(),
  cuddle: (cat) => cat({ pose: 'content' }),
  litter: (cat) => cat({ x: 520, pose: 'happy' }) + big(990, 650, tray(990, 626, false), 1.35),
  sleep: sleeping,
  door: (cat) => door(1010, true) + cat({ x: 690, pose: 'happy' }),
  stuck: (cat) => wardrobe(250) + cat({ x: 700, pose: 'happy' }),
  praise: (cat) => cat({ pose: 'content' }) + rosette(990, 330, '#4dabf7', 1.8),
};

const IGNORED = {
  food: () => big(1010, 660, bowl(1010, 636, false)),
  play: () => big(960, 646, yarn(940, 596), 1.4),
  cuddle: () => heart(950, 300, 3.2, 'none') + line('M950 253 l-20 38 l30 20 l-18 44', '#d6336c', 8),
  litter: () => big(990, 650, tray(990, 626, true), 1.35),
  sleep: () => bed(1010, 630),
  door: () => door(1010, false),
  stuck: () => wardrobe(1060),
  praise: () => mouse(960, 616, 1.9),
};

const SCENES = {
  want: (cat, m) => (WANT[m.want] || WANT.play)(cat, m),
  answered: (cat, m) => (ANSWERED[m.want] || ANSWERED.cuddle)(cat, m) + (m.want === 'sleep' ? '' : hearts()),
  ignored: (cat, m) => (IGNORED[m.want] || IGNORED.food)() + cat({ x: 600, pose: 'sad' }) + big(270, 650, brokenPot(270, 628), 1.25),
  mischief: (cat) => cat({ x: 600, pose: 'happy' }) + big(990, 650, mug(990, 620), 1.5) + big(270, 650, brokenPot(270, 628), 1.3),
  gift: (cat) => cat({ x: 540, pose: 'happy' }) + gift(950, 652, 1.9) + heart(880, 220, 1.8) + heart(1030, 300, 1.1),
  growth: (cat) => ruler(980) + cat({ x: 600, pose: 'happy' }) + confetti(),
  sick: (cat) => cushion(640, 632) + cat({ y: 636, pose: 'sick' }) + blanket() + big(990, 650, medicine(990, 644), 1.4),
  adopted: (cat) => cushion(640, 632) + cat({ y: 636, pose: 'happy' }) + confetti() + heart(950, 280, 2.8) + big(1050, 660, bowl(1050, 636, true), 1.2),
  box: (cat, m, pet) => (pet ? cat({ y: 656, size: 3.1 }) : closedBox()),
  moved: (cat, m) => (m.away
    ? door(1020, true) + carrierBack(560) + cat({ x: 560, y: 624, size: 1.75, pose: 'sad' }) + carrierClosed(560)
    : cardboard(1060, 650, 220, 180) + cardboard(1100, 470, 150, 120) + carrierBack(320) + carrierOpen(320) + cat({ x: 750 })),
  gone: (cat) => door(960, true) + cat({ x: 750, size: 2.1, pose: 'sad' }) + big(290, 660, bowl(290, 636, false), 1.2),
  fair: (cat) => podium() + cat({ y: 548, size: 2.3, pose: 'happy' }) + rosette(960, 230, '#e03131', 1.7) + rosette(1140, 320, '#4dabf7', 1.2) + confetti(),
  report: (cat) => big(980, 260, calendar(980, 110), 1.15) + cat({ x: 520 }),
  purchase: (cat) => cat({ x: 540, pose: 'happy' }) + big(910, 652, bag(910, 650)) + gift(1130, 652, 1.2) + star(880, 270, 40) + star(1020, 190, 26) + star(1130, 340, 34),
  sleep: sleeping,
  call: (cat) => cat({ pose: 'meow' }) + [0, 1, 2].map((i) => line(`M${900 + i * 50} ${300 - i * 24} q${36 + i * 9} ${60 + i * 18} 0 ${120 + i * 48}`, '#fff', 13)).join(''),
  keyboard: (cat) => cat({ y: 604, pose: 'happy' }) + big(640, 690, keyboard(640, 650), 1.35),
  hungry: (cat) => cat({ pose: 'hungry' }) + big(1010, 660, bowl(1010, 636, false)),
  home: (cat, m, pet) => (pet?.sleeping ? sleeping(cat) : cat({}) + big(960, 646, yarn(960, 600), 1.3)),
};

function closedBox() {
  return `${path('M520 390 L510 300 L590 370 Z M760 390 L770 300 L690 370 Z', '#8c9db0', stroked('#5c6b80', 6))}${cardboard(640, 650, 360, 260)}
    ${path('M460 390 L640 360 L820 390 L640 430 Z', '#dcb382', stroked('#8a6239'))}${paw(560, 540, 1.6, '#8a6239')}`;
}

/**
 * @param {object|null} pet petView() of the cat, or null before there is one
 * @param {{kind?: string, want?: string, have?: number, away?: boolean, hour?: number}} moment
 */
export function sceneSVG(pet, moment = {}) {
  const kind = SCENES[moment.kind] ? moment.kind : 'home';
  // without a cat only the box makes sense
  const scene = pet ? SCENES[kind] : SCENES.box;
  const light = lightAt(moment.hour);
  const cat = (o) => (pet ? drawCat(pet, o) : '');
  const tint = LIGHT[light].tint;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
    ${room(light, {
      rain: kind === 'ignored' || kind === 'gone',
      rug: !['fair', 'keyboard'].includes(kind) && moment.want !== 'stuck',
    })}
    ${scene(cat, moment, pet)}
    ${tint ? rect(0, 0, W, H, tint[0], 0, `opacity="${tint[1]}"`) : ''}
  </svg>`;
}

/** Telegram stickers are 512 px on the long side. */
export const STICKER = 512;

/** What the cat feels on an event's sticker (see `stickerButton` in bot.js). */
const EVENT_FACES = {
  growth: (cat) => (cat.sleeping ? 'sleep' : 'happy'), // proud of every centimetre, or grows in her sleep
  gift: () => 'surprised', // look what I found
  sick: () => 'sick',
  moved: (cat, m) => (m.away ? 'sad' : 'surprised'), // carried away / a new home
  share: () => 'happy', // on the card a player sends: «Похвастаться», the exhibition (src/share-card.js)
};

/**
 * The sticker of a «мяу» or of an event: just this cat, head and chest, on a transparent square, no room and no words.
 * Pure like sceneSVG: same cat and moment → same string.
 */
export function stickerSVG(pet, moment = {}) {
  const cat = pet || { stage: 3, mood: 80, health: 100, hunger: 100, look: {} };
  // «мяу»: the strongest feeling shows (a dirty tray → disgust, offended → «хмф»), otherwise it asks with a raised paw
  const event = EVENT_FACES[moment.kind];
  let emo = event?.(cat, moment);
  if (!emo) {
    emo = emotionFor({ ...cat, want: true }) ?? 'want';
    if (moment.want === 'food' && emo === 'want') emo = 'hungry';
  }
  const svg = catSVG(cat, 'want', 'st', emo);
  // an event's face may draw marks over the head («!!»): a cat bigger than an average adult gets a frame as big as she is
  const scale = Number(svg.match(/<\/defs>\s*<g transform="scale\(([\d.]+)\)">/)?.[1]) || 1.025;
  const k = event ? Math.max(1, scale / 1.025) : 1;
  const frame = (x, y, size) => `viewBox="${[x, y, size, size].map((n) => Math.round(n * k)).join(' ')}"`;
  return svg
    .replace(/<ellipse[^>]*aura\)"\/>/, '') // the old cat's glow is a square once cropped
    .replace(/viewBox="[^"]*"/, isDressed(cat.equipped) ? frame(-205, -360, 410) : cat.sleeping ? frame(-215, -330, 430) : frame(-170, -385, 340))
    .replace('<svg ', `<svg width="${STICKER}" height="${STICKER}" `);
}
