import { breedInfo } from './shared.js';
// Procedural SVG renderer for the cat. Pure function: data in, SVG string out.
// Coordinates: viewBox 0 0 200 220, ground at y=200. The head is drawn in local
// coordinates centred at (0,0) and translated into place, so the same head works
// for the sitting pose, the sleeping loaf and the kitten peeking out of the box.

let uid = 0;

const WHITE = '#f7f3ee';
const BLACK = '#2e2a2b';
const ORANGE = '#f39a4c';
const INK = '#2b2d42';
const PINK = '#f7a8b8';
const ODD = ['#5aa9e6', '#f2c230'];

const DEF = { fur: '#f39a4c', pattern: 'solid', eyes: '#7cc45a', ears: 'normal', coat: 'short', tail: 'normal', nose: '#f59aab' };

function rgb(hex) {
  const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16) || 0;
  return [n >> 16, (n >> 8) & 255, n & 255];
}
function toHex(a) {
  return `#${a.map((c) => Math.max(0, Math.min(255, Math.round(c))).toString(16).padStart(2, '0')).join('')}`;
}
function shade(hex, amt) {
  return toHex(rgb(hex).map((c) => c + amt * 255));
}
function mix(a, b, t) {
  const x = rgb(a), y = rgb(b);
  return toHex(x.map((c, i) => c + (y[i] - c) * t));
}
function lum(hex) {
  const [r, g, b] = rgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}
const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

function palette(look) {
  const fur = isHex(look.fur) ? look.fur : DEF.fur;
  const pat = look.pattern;
  let base = fur;
  if (pat === 'calico') base = WHITE;
  if (pat === 'pointed') base = mix(fur, '#fff6ea', lum(fur) > 0.6 ? 0.55 : 0.68);
  const points = lum(fur) > 0.6 ? shade(fur, -0.42) : shade(fur, -0.1);
  const pA = lum(fur) > 0.8 ? ORANGE : fur;
  const pB = lum(fur) < 0.25 ? ORANGE : BLACK;
  const dark = lum(base) < 0.25 ? shade(base, 0.13) : shade(base, -0.22);
  const outline = shade(base, lum(base) < 0.25 ? -0.12 : -0.3);
  const light = lum(base) < 0.35; // dark fur -> light whiskers / lines
  let muzzle = shade(base, 0.1);
  if (pat === 'tuxedo') muzzle = WHITE;
  if (pat === 'pointed') muzzle = shade(points, 0.06);
  if (pat === 'calico') muzzle = WHITE;
  const paw = pat === 'tuxedo' || pat === 'calico' ? WHITE : pat === 'pointed' ? points : base;
  return {
    fur, pat, base, points, pA, pB, dark, outline, muzzle, paw,
    tA: '#3a2c28', tB: '#e8893a',
    whisker: light ? '#efe6dd' : '#3a2f33',
    line: lum(muzzle) < 0.35 ? '#efe6dd' : '#3a2f33',
    lidLine: light ? '#efe6dd' : INK,
  };
}

// ---------- head (local coords, centre 0,0) ----------
const HEAD = 'M0 -40 C28 -40 48 -28 52 -4 C56 20 38 38 0 38 C-38 38 -56 20 -52 -4 C-48 -28 -28 -40 0 -40 Z';

const EARS = {
  normal: { o: 'M-49 -8 L-42 -64 L-10 -38 Z', i: 'M-42 -18 L-39 -52 L-20 -37 Z', tip: [-42, -64] },
  big: { o: 'M-55 0 L-53 -78 L-8 -36 Z', i: 'M-47 -10 L-47 -64 L-18 -36 Z', tip: [-53, -78] },
  lynx: { o: 'M-49 -8 L-42 -66 L-10 -38 Z', i: 'M-42 -18 L-39 -54 L-20 -37 Z', tip: [-42, -66] },
};

function ear(side, look, P, st, id, punk) {
  const type = look.ears;
  const fill = P.pat === 'pointed' ? P.points
    : P.pat === 'calico' ? (side < 0 ? P.pA : P.pB)
      : P.pat === 'tortie' && side < 0 ? P.tA : P.base;
  const flat = st.sad && !st.sleeping && type !== 'fold';
  const rot = flat ? -32 : st.sleeping && type !== 'fold' ? -10 : 0;
  const mirror = side > 0 ? 'scale(-1 1)' : '';
  const notch = punk && side > 0;
  let g;
  if (type === 'fold') {
    g = `<path d="M-10 -40 C-26 -50 -44 -40 -46 -24 C-46 -18 -42 -14 -38 -16 C-36 -24 -26 -32 -10 -30 Z" fill="${fill}" stroke="${P.outline}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M-14 -36 C-26 -42 -36 -36 -38 -28 C-32 -30 -24 -32 -14 -32 Z" fill="${shade(fill, -0.08)}"/>`;
  } else {
    const e = EARS[type] || EARS.normal;
    const [tx, ty] = e.tip;
    const tuft = type === 'lynx' ? `<path d="M${tx - 3} ${ty + 4} L${tx - 6} ${ty - 12} L${tx + 1} ${ty - 3} L${tx + 4} ${ty - 10} L${tx + 4} ${ty + 4} Z" fill="${shade(fill, lum(fill) < 0.25 ? 0.15 : -0.4)}"/>` : '';
    g = `${tuft}<path d="${e.o}" fill="${fill}" stroke="${P.outline}" stroke-width="3" stroke-linejoin="round"/><path d="${e.i}" fill="${PINK}" stroke-linejoin="round"/>`;
  }
  const mask = notch && type !== 'fold' ? ` mask="url(#${id}n)"` : '';
  return `<g transform="${mirror} rotate(${rot} -28 -30)"${mask}>${g}</g>`;
}

function eyesSVG(look, P, st, id) {
  const pair = (fn) => `<g class="eyes">${fn(-20, 0)}${fn(20, 1)}</g>`;
  if (st.sleeping) {
    return [-20, 20].map((x) => `<path d="M${x - 10} 1 Q${x} 9 ${x + 10} 1" stroke="${P.lidLine}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`).join('');
  }
  if (st.content) {
    return pair((x) => `<path d="M${x - 10} 5 Q${x} -8 ${x + 10} 5" stroke="${P.lidLine}" stroke-width="4" fill="none" stroke-linecap="round"/>`);
  }
  const iris = (i) => (look.eyes === 'odd' ? ODD[i] : isHex(look.eyes) ? look.eyes : DEF.eyes);
  const pr = st.happy ? [6.2, 9] : [4.2, 8.4];
  const eyes = pair((x, i) => `<ellipse cx="${x}" cy="0" rx="11.5" ry="12.5" fill="${iris(i)}" stroke="${INK}" stroke-width="2.6"/>
    <ellipse cx="${x}" cy="0.5" rx="${pr[0]}" ry="${pr[1]}" fill="${INK}"/>
    <circle cx="${x + 3.6}" cy="-4.6" r="${st.happy ? 3.6 : 3.1}" fill="#fff"/><circle cx="${x - 3.4}" cy="5" r="1.6" fill="#fff"/>
    ${st.happy ? `<circle cx="${x - 4.5}" cy="-5.5" r="1.3" fill="#fff"/>` : ''}`);
  if (!st.droopy) return eyes;
  // droopy lids: inner corners raised, clipped to the eye shapes
  const lid = (x, s) => `M${x - 14} -15 L${x + 14} -15 L${x + 14} ${s > 0 ? -8 : 1} L${x - 14} ${s > 0 ? 1 : -8} Z`;
  const edge = (x, s) => `M${x - 12} ${s > 0 ? 0.2 : -6.2} L${x + 12} ${s > 0 ? -6.2 : 0.2}`;
  return `${eyes}<defs><clipPath id="${id}e"><ellipse cx="-20" cy="0" rx="12.8" ry="13.8"/><ellipse cx="20" cy="0" rx="12.8" ry="13.8"/></clipPath></defs>
    <g clip-path="url(#${id}e)"><path d="${lid(-20, 1)} ${lid(20, -1)}" fill="${P.base}"/></g>
    <path d="${edge(-20, 1)} ${edge(20, -1)}" stroke="${P.lidLine}" stroke-width="2.6" stroke-linecap="round"/>`;
}

function headPattern(P, id) {
  switch (P.pat) {
    case 'tabby': return `<g stroke="${P.dark}" stroke-linecap="round" fill="none"><path d="M-14 -37 L-9 -22 M0 -41 V-24 M14 -37 L9 -22" stroke-width="4.5"/>
      <path d="M-56 0 L-40 4 M-56 11 L-42 12 M56 0 L40 4 M56 11 L42 12" stroke-width="3.5"/></g>`;
    case 'tuxedo': return `<path d="M0 -12 C9 -12 14 2 30 12 C36 26 18 40 0 40 C-18 40 -36 26 -30 12 C-14 2 -9 -12 0 -12 Z" fill="${WHITE}"/>`;
    case 'calico': return `<ellipse cx="-36" cy="-26" rx="28" ry="22" fill="${P.pA}"/><ellipse cx="38" cy="-30" rx="24" ry="18" fill="${P.pB}"/><ellipse cx="46" cy="-6" rx="10" ry="8" fill="${P.pB}"/>`;
    case 'pointed': return `<defs><radialGradient id="${id}m" cx="0.5" cy="0.6" r="0.5"><stop offset="0.5" stop-color="${P.points}"/><stop offset="1" stop-color="${P.points}" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="0" cy="14" rx="36" ry="32" fill="url(#${id}m)"/>`;
    case 'spots': return `<g fill="${P.dark}"><circle cx="-12" cy="-28" r="4.5"/><circle cx="10" cy="-32" r="5.5"/><circle cx="36" cy="-16" r="4.5"/><circle cx="-38" cy="-12" r="4"/><circle cx="44" cy="10" r="3.5"/></g>`;
    case 'tortie': return `<ellipse cx="-30" cy="-26" rx="20" ry="14" fill="${P.tA}"/><ellipse cx="26" cy="-8" rx="13" ry="9" fill="${P.tB}"/>
      <ellipse cx="36" cy="-30" rx="14" ry="10" fill="${P.tA}"/><ellipse cx="-42" cy="10" rx="11" ry="9" fill="${P.tB}"/><circle cx="-4" cy="-36" r="8" fill="${P.tB}"/><circle cx="46" cy="14" r="6" fill="${P.tA}"/>`;
    default: return '';
  }
}

// head items (local) — everything above the eyes
function headItem(item) {
  switch (item) {
    case 'bow': return `<g transform="translate(30 -40) rotate(18)"><path d="M0 0 L-15 -10 Q-19 0 -15 10 Z M0 0 L15 -10 Q19 0 15 10 Z" fill="#ff4d8d" stroke="#c9184a" stroke-width="2.2" stroke-linejoin="round"/><circle r="4.5" fill="#ff758f" stroke="#c9184a" stroke-width="2"/></g>`;
    case 'flower': return `<g transform="translate(-30 -40)">${[0, 72, 144, 216, 288].map((a) => `<ellipse rx="5.5" ry="9" transform="rotate(${a}) translate(0 -8)" fill="#fff" stroke="#e9c46a" stroke-width="1.6"/>`).join('')}<circle r="5.5" fill="#ffb703" stroke="#e09f00" stroke-width="1.2"/></g>`;
    case 'tophat': return `<g transform="rotate(-6 0 -40)"><rect x="-19" y="-78" width="38" height="40" rx="4" fill="#2b2d42"/><rect x="-19" y="-50" width="38" height="8" fill="#e63946"/>
      <rect x="-28" y="-43" width="56" height="8" rx="4" fill="#2b2d42"/><rect x="-14" y="-74" width="5" height="18" rx="2.5" fill="#fff" opacity="0.18"/></g>`;
    case 'crown': return `<path d="M-24 -34 L-26 -62 L-13 -48 L0 -68 L13 -48 L26 -62 L24 -34 Z" fill="#ffd60a" stroke="#c99700" stroke-width="3" stroke-linejoin="round"/>
      <circle cx="0" cy="-42" r="4" fill="#e63946"/><circle cx="-14" cy="-40" r="2.8" fill="#4cc9f0"/><circle cx="14" cy="-40" r="2.8" fill="#4cc9f0"/>`;
    default: return '';
  }
}
function faceItem(item) {
  switch (item) {
    case 'glasses': return `<g><rect x="-35" y="-11" width="30" height="22" rx="8" fill="#2b2d42" opacity="0.88"/><rect x="5" y="-11" width="30" height="22" rx="8" fill="#2b2d42" opacity="0.88"/>
      <path d="M-5 -3 H5 M-35 -4 L-50 -8 M35 -4 L50 -8" stroke="#2b2d42" stroke-width="3" stroke-linecap="round"/><path d="M-29 -5 l8 0 M11 -5 l8 0" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.7"/></g>`;
    case 'monocle': return `<g><circle cx="20" cy="0" r="15" fill="#fff" fill-opacity="0.12" stroke="#c99700" stroke-width="3.5"/><path d="M32 9 Q42 30 30 48" fill="none" stroke="#c99700" stroke-width="2"/></g>`;
    default: return '';
  }
}
function neckItem(item) {
  switch (item) {
    case 'bell': return `<path d="M-30 30 Q0 48 30 30" stroke="#e63946" stroke-width="7" fill="none" stroke-linecap="round"/><path d="M-30 30 Q0 48 30 30" stroke="#9d0208" stroke-width="1.4" fill="none" opacity="0.5"/>
      <circle cx="0" cy="47" r="7.5" fill="#ffd60a" stroke="#c99700" stroke-width="2.2"/><path d="M-4 48 H4" stroke="#8a6500" stroke-width="2" stroke-linecap="round"/><circle cx="-2.4" cy="44.6" r="1.8" fill="#fff" opacity="0.8"/>`;
    case 'scarf': return `<path d="M-38 26 Q0 46 38 26 L40 36 Q0 58 -40 36 Z" fill="#e63946" stroke="#9d0208" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M18 40 L22 68 L34 66 L30 38 Z" fill="#e63946" stroke="#9d0208" stroke-width="2.5" stroke-linejoin="round"/><path d="M-30 33 l4 4 M-14 39 l4 4 M2 41 l4 4 M18 38 l4 4" stroke="#fff" stroke-width="2.4" stroke-linecap="round" opacity="0.6"/>`;
    case 'bowtie': return `<g transform="translate(0 42)"><path d="M0 0 L-17 -10 Q-20 0 -17 10 Z M0 0 L17 -10 Q20 0 17 10 Z" fill="#2b2d42" stroke="#111" stroke-width="2" stroke-linejoin="round"/><rect x="-4.5" y="-5" width="9" height="10" rx="3" fill="#44475e" stroke="#111" stroke-width="1.6"/></g>`;
    default: return '';
  }
}

function head(look, P, st, id, opts = {}) {
  const fluffy = look.coat === 'fluffy';
  const eq = opts.equipped || {};
  const punk = opts.branch === 'punk';
  const tufts = fluffy ? `<path d="M-46 0 L-64 4 L-54 11 L-65 20 L-50 22 L-57 32 L-38 30 Z" fill="${P.base}" stroke="${P.outline}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M46 0 L64 4 L54 11 L65 20 L50 22 L57 32 L38 30 Z" fill="${P.base}" stroke="${P.outline}" stroke-width="3" stroke-linejoin="round"/>` : '';
  const fold = look.ears === 'fold';
  const ears = `${ear(-1, look, P, st, id, punk)}${ear(1, look, P, st, id, punk)}`;
  const notchMask = punk ? `<mask id="${id}n" maskUnits="userSpaceOnUse" x="-120" y="-140" width="240" height="240"><rect x="-120" y="-140" width="240" height="240" fill="#fff"/><path d="M-36 -46 L-26 -50 L-30 -38 Z M-46 -68 L-36 -52 L-48 -54 Z" fill="#000"/></mask>` : '';
  const muzzle = `<ellipse cx="-9" cy="17" rx="12.5" ry="9.5" fill="${P.muzzle}"/><ellipse cx="9" cy="17" rx="12.5" ry="9.5" fill="${P.muzzle}"/>${P.pat === 'tuxedo' || P.pat === 'calico' ? `<ellipse cx="0" cy="27" rx="10" ry="6" fill="${P.muzzle}"/>` : ''}`;
  const nose = isHex(look.nose) ? look.nose : DEF.nose;
  let mouth;
  if (st.meow) {
    mouth = `<path d="M-9 19 Q0 38 9 19 Q0 23 -9 19 Z" fill="#7a2335" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/><ellipse cx="0" cy="29" rx="4" ry="2.6" fill="#ff8fa3"/>`;
  } else if (st.sad && !st.sleeping) {
    mouth = `<path d="M0 15 V19 M-7 25 Q0 18 7 25" stroke="${P.line}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  } else {
    mouth = `<path d="M0 15 V19 M-8 20 Q-4 25.5 0 19 Q4 25.5 8 20" stroke="${P.line}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  }
  const noseSVG = `<path d="M-6.5 8.5 Q0 6 6.5 8.5 Q6 12 0 15.5 Q-6 12 -6.5 8.5 Z" fill="${nose}" stroke="${shade(nose, -0.25)}" stroke-width="1.2" stroke-linejoin="round"/>`;
  const whiskers = `<g stroke="${P.whisker}" stroke-width="1.9" stroke-linecap="round" fill="none" opacity="0.85">
    <path d="M-22 15 Q-44 9 -64 8 M-23 19 Q-44 18 -66 20 M-22 23 Q-42 26 -61 32"/><path d="M22 15 Q44 9 64 8 M23 19 Q44 18 66 20 M22 23 Q42 26 61 32"/></g>`;
  const blush = st.happy && !st.sleeping ? `<ellipse cx="-34" cy="15" rx="8" ry="4.5" fill="#ff5d8f" opacity="0.4"/><ellipse cx="34" cy="15" rx="8" ry="4.5" fill="#ff5d8f" opacity="0.4"/>` : '';
  const tear = st.tear ? `<path class="tear" d="M-28 11 q-4.5 8 0 11 q4.5 -3 0 -11 Z" fill="#74c0fc" stroke="#3d8ed1" stroke-width="1"/>` : '';
  const scar = punk ? `<path d="M17 -30 L30 -15" stroke="#c25b6b" stroke-width="2.6" stroke-linecap="round"/><path d="M20 -18 L25 -24 M24 -14 L29 -20" stroke="#c25b6b" stroke-width="1.8" stroke-linecap="round"/>` : '';
  const sick = st.sick ? `<path d="${HEAD}" fill="#7fc95a" opacity="0.24"/>` : '';
  const thermo = st.sick ? `<g transform="translate(5 24) rotate(-62)"><rect x="-3" y="0" width="6" height="26" rx="3" fill="#fff" stroke="${INK}" stroke-width="1.6"/><rect x="-1.2" y="4" width="2.4" height="16" fill="#e63946"/><circle cy="0" r="4.6" fill="#e63946" stroke="${INK}" stroke-width="1.4"/></g>` : '';
  const sport = opts.branch === 'sport' && !eq.head ? `<path d="M-49 -16 Q0 -42 49 -16" stroke="#e63946" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M-49 -16 Q0 -42 49 -16" stroke="#fff" stroke-width="2" fill="none" opacity="0.7"/>
    <path d="M48 -16 l15 -8 M48 -16 l13 7" stroke="#e63946" stroke-width="5" stroke-linecap="round"/>` : '';
  const dandy = opts.branch === 'dandy' && !eq.neck ? neckItem('bowtie') : '';
  return `<defs><clipPath id="${id}h"><path d="${HEAD}"/></clipPath>${notchMask}</defs>
    ${tufts}${fold ? '' : ears}
    <path d="${HEAD}" fill="${P.base}" stroke="${P.outline}" stroke-width="3.5"/>
    <g clip-path="url(#${id}h)">${headPattern(P, id)}${sick}</g>
    ${fold ? ears : ''}
    ${blush}${muzzle}${scar}
    ${eyesSVG(look, P, st, id)}${tear}
    ${whiskers}${noseSVG}${mouth}${thermo}${sport}
    ${neckItem(eq.neck)}${dandy}${headItem(eq.head)}${faceItem(eq.face)}`;
}

// ---------- body ----------
const POSES = {
  sit: {
    body: 'M100 106 C130 106 146 140 148 168 C150 192 134 199 100 199 C66 199 50 192 52 168 C54 140 70 106 100 106 Z',
    head: [100, 88],
    tail: { normal: 'M138 194 C172 196 180 168 168 148 C160 134 166 120 178 118', fluffy: 'M138 194 C172 196 180 168 168 148 C160 134 166 120 178 118', short: 'M138 193 C154 196 162 188 160 178' },
    stripes: 'M40 124 Q58 130 70 122 M36 142 Q56 148 68 140 M38 160 Q56 166 66 158 M160 124 Q142 130 130 122 M164 142 Q144 148 132 140 M162 160 Q144 166 134 158',
    spots: [[66, 136, 6], [134, 130, 5], [62, 168, 7], [138, 162, 6], [118, 120, 4]],
    blobsA: [[62, 140, 18, 22], [140, 176, 16, 18]], blobsB: [[136, 128, 14, 16], [60, 184, 14, 12]],
    tortA: [[64, 132, 13, 10], [136, 160, 12, 14], [84, 180, 9, 8]], tortB: [[138, 124, 10, 8], [62, 170, 12, 10], [120, 186, 8, 7]],
    bib: [100, 136, 20, 30],
  },
  loaf: {
    body: 'M100 136 C150 136 174 156 174 180 C174 197 152 200 100 200 C48 200 26 197 26 180 C26 156 50 136 100 136 Z',
    head: [100, 138],
    tail: { normal: 'M164 178 C174 198 140 203 100 202 C80 202 66 199 58 193', fluffy: 'M164 178 C174 198 140 203 100 202 C80 202 66 199 58 193', short: 'M164 180 C170 194 156 200 140 200' },
    stripes: 'M42 152 Q50 170 42 196 M60 142 Q68 166 60 196 M158 152 Q150 170 158 196 M140 142 Q132 166 140 196',
    spots: [[46, 170, 6], [154, 166, 6], [62, 188, 5], [140, 190, 5], [36, 186, 4]],
    blobsA: [[44, 164, 20, 18]], blobsB: [[156, 172, 18, 16]],
    tortA: [[46, 160, 14, 10], [150, 184, 12, 9]], tortB: [[156, 158, 12, 9], [54, 188, 10, 8]],
    bib: null,
  },
};

function bodyPattern(P, pose) {
  const ell = (arr, fill) => arr.map(([x, y, rx, ry]) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}"/>`).join('');
  switch (P.pat) {
    case 'tabby': return `<path d="${pose.stripes}" stroke="${P.dark}" stroke-width="6" fill="none" stroke-linecap="round"/>`;
    case 'spots': return pose.spots.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${P.dark}"/>`).join('');
    case 'calico': return ell(pose.blobsA, P.pA) + ell(pose.blobsB, P.pB);
    case 'tortie': return ell(pose.tortA, P.tA) + ell(pose.tortB, P.tB);
    case 'tuxedo': return pose.bib ? `<ellipse cx="${pose.bib[0]}" cy="${pose.bib[1]}" rx="${pose.bib[2]}" ry="${pose.bib[3]}" fill="${WHITE}"/>` : `<ellipse cx="100" cy="198" rx="40" ry="16" fill="${WHITE}"/>`;
    case 'pointed': return `<ellipse cx="100" cy="${pose === POSES.loaf ? 140 : 110}" rx="70" ry="22" fill="${P.points}" opacity="0.18"/>`;
    default: return '';
  }
}

function tail(look, P, pose, punk) {
  const t = look.tail === 'fluffy' || look.tail === 'short' ? look.tail : 'normal';
  const d = pose.tail[t];
  const w = t === 'fluffy' ? 22 : t === 'short' ? 15 : 13;
  const col = P.pat === 'pointed' ? P.points : P.base;
  const over = (dash, c, off = 0) => `<path d="${d}" pathLength="100" stroke="${c}" stroke-width="${w}" fill="none" stroke-dasharray="${dash}" stroke-dashoffset="${off}"/>`;
  let pat = '';
  switch (P.pat) {
    case 'tabby': pat = over(t === 'short' ? '14 18' : '7 9', P.dark, -6); break;
    case 'calico': pat = over('0 30 34 100', P.pA) + over('0 72 20 100', P.pB); break;
    case 'tortie': pat = over('0 12 16 14 10 100', P.tA) + over('0 50 14 100', P.tB); break;
    case 'spots': pat = over('0.1 16', P.dark, -8).replace('fill="none"', 'fill="none" stroke-linecap="round"').replace(`stroke-width="${w}"`, `stroke-width="${w * 0.55}"`); break;
    case 'tuxedo': pat = ''; break;
    default: break;
  }
  const fuzz = t === 'fluffy' ? `<path d="${d}" stroke="${P.outline}" stroke-width="${w + 9}" fill="none" stroke-linecap="round" stroke-dasharray="3 5" opacity="0.7"/>` : '';
  return `<g class="cat-tail">${fuzz}<path d="${d}" stroke="${P.outline}" stroke-width="${w + 6}" fill="none" stroke-linecap="round"/>
    <path d="${d}" stroke="${col}" stroke-width="${w}" fill="none" stroke-linecap="round"/>${pat}</g>`;
}

function sitBody(look, P, st, id, chub) {
  const pose = POSES.sit;
  const fluffy = look.coat === 'fluffy';
  const legFill = P.pat === 'calico' ? WHITE : P.pat === 'pointed' ? `url(#${id}k)` : P.base;
  const legs = `<rect x="79" y="146" width="20" height="52" rx="10" fill="${legFill}" stroke="${P.outline}" stroke-width="3"/>
    <rect x="101" y="146" width="20" height="52" rx="10" fill="${legFill}" stroke="${P.outline}" stroke-width="3"/>`;
  const legPat = P.pat === 'tabby' ? `<g clip-path="url(#${id}l)"><path d="M76 160 H124 M76 172 H124" stroke="${P.dark}" stroke-width="4.5"/></g>`
    : P.pat === 'tortie' ? `<g clip-path="url(#${id}l)"><ellipse cx="82" cy="160" rx="7" ry="9" fill="${P.tA}"/><ellipse cx="119" cy="168" rx="6" ry="8" fill="${P.tB}"/></g>` : '';
  const paws = [89, 111].map((x) => `<ellipse cx="${x}" cy="195" rx="12" ry="7.5" fill="${P.paw}" stroke="${P.outline}" stroke-width="3"/>
    <path d="M${x - 3.5} 191 v5 M${x + 3.5} 191 v5" stroke="${P.outline}" stroke-width="2" stroke-linecap="round"/>`).join('');
  const haunch = `<path d="M64 196 C52 186 54 160 74 150 M136 196 C148 186 146 160 126 150" stroke="${P.outline}" stroke-width="2.6" fill="none" stroke-linecap="round" opacity="0.8"/>`;
  const ruff = fluffy ? `<path d="M74 118 L78 142 L85 134 L92 150 L100 138 L108 150 L115 134 L122 142 L126 118 Z" fill="${P.pat === 'tuxedo' ? WHITE : shade(P.base, lum(P.base) > 0.85 ? -0.04 : 0.1)}" stroke="${P.outline}" stroke-width="2.4" stroke-linejoin="round"/>` : '';
  const sick = st.sick ? `<path d="${pose.body}" fill="#7fc95a" opacity="0.24"/>` : '';
  return `<defs><clipPath id="${id}b"><path d="${pose.body}"/></clipPath><linearGradient id="${id}k" x1="0" y1="0" x2="0" y2="1"><stop offset="0.25" stop-color="${P.base}"/><stop offset="0.75" stop-color="${P.points}"/></linearGradient><clipPath id="${id}l"><rect x="79" y="146" width="20" height="52" rx="10"/><rect x="101" y="146" width="20" height="52" rx="10"/></clipPath></defs>
    <g transform="translate(100 200) scale(${chub} 1) translate(-100 -200)">
    ${tail(look, P, pose)}
    <path d="${pose.body}" fill="${P.base}" stroke="${P.outline}" stroke-width="3.5"/>
    <g clip-path="url(#${id}b)">${bodyPattern(P, pose)}${sick}</g>
    ${haunch}${legs}${legPat}${paws}${ruff}</g>`;
}

function loafBody(look, P, st, id, chub) {
  const pose = POSES.loaf;
  const sick = st.sick ? `<path d="${pose.body}" fill="#7fc95a" opacity="0.24"/>` : '';
  const paws = [84, 116].map((x) => `<ellipse cx="${x}" cy="194" rx="11" ry="6.5" fill="${P.paw}" stroke="${P.outline}" stroke-width="3"/>`).join('');
  return `<defs><clipPath id="${id}b"><path d="${pose.body}"/></clipPath></defs>
    <g transform="translate(100 200) scale(${chub} 1) translate(-100 -200)">
    <path d="${pose.body}" fill="${P.base}" stroke="${P.outline}" stroke-width="3.5"/>
    <g clip-path="url(#${id}b)">${bodyPattern(P, pose)}${sick}</g>
    ${paws}${tail(look, P, pose)}</g>`;
}

const sparkle = (x, y, r = 7) => `<path d="M${x} ${y - r} L${x + r * 0.28} ${y - r * 0.28} L${x + r} ${y} L${x + r * 0.28} ${y + r * 0.28} L${x} ${y + r} L${x - r * 0.28} ${y + r * 0.28} L${x - r} ${y} L${x - r * 0.28} ${y - r * 0.28} Z"/>`;

function bubble(x, y) {
  return `<g class="meow"><path d="M${x + 6} ${y + 22} L${x - 6} ${y + 32} L${x + 16} ${y + 22} Z" fill="#fff" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <rect x="${x}" y="${y}" width="48" height="24" rx="12" fill="#fff" stroke="${INK}" stroke-width="2"/>
    <path d="M${x + 7} ${y + 21} H${x + 17}" stroke="#fff" stroke-width="3"/>
    <text x="${x + 24}" y="${y + 16.5}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="13" font-weight="800" fill="${INK}">мяу!</text></g>`;
}

/**
 * @param {object} p {look, stage, branch, equipped, mood, hunger, health, sleeping, status, want}
 * @param {object} o {size, animate, warmers}
 */
export function petSVG(p, o = {}) {
  const look = { ...DEF, ...(p.look || {}) };
  const id = `p${++uid}`;
  const size = o.size || 200;
  const anim = o.animate === false ? '' : 'pet-anim';
  const P = palette(look);
  const svg = (cls, inner) => `<svg class="pet ${cls} ${anim}" viewBox="0 0 200 220" width="${size}" height="${size * 1.1}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;

  // ---------- найдёныш в коробке ----------
  if (p.status === 'egg' || p.stage === 0) {
    const w = Math.min(2, Math.max(0, o.warmers || 0));
    const hy = [150, 114, 98][w];
    const st = { happy: w >= 2, sad: false, sleeping: false };
    const kid = `<g transform="translate(100 ${hy}) scale(0.8)">${head(look, P, st, id)}</g>`;
    const pawsOnEdge = w >= 2 ? [80, 120].map((x) => `<ellipse cx="${x}" cy="123" rx="10" ry="7" fill="${P.paw}" stroke="${P.outline}" stroke-width="2.6"/><path d="M${x - 3} 120 v5 M${x + 3} 120 v5" stroke="${P.outline}" stroke-width="1.8" stroke-linecap="round"/>`).join('') : '';
    const card = '#c99b67', cardD = '#8a6239', cardL = '#dcb382';
    return svg('egg', `<ellipse cx="100" cy="201" rx="66" ry="8" fill="#000" opacity="0.12"/>
      <g class="egg-wobble">
        <path d="M52 108 L60 84 L140 84 L148 108 Z" fill="${cardL}" stroke="${cardD}" stroke-width="3" stroke-linejoin="round"/>
        <path d="M40 124 L52 108 L148 108 L160 124 Z" fill="#6e4b2a" stroke="${cardD}" stroke-width="3" stroke-linejoin="round"/>
        ${kid}
        <rect x="40" y="122" width="120" height="76" rx="3" fill="${card}" stroke="${cardD}" stroke-width="3"/>
        <path d="M40 124 L16 104 L46 96 L52 108 Z" fill="${cardL}" stroke="${cardD}" stroke-width="3" stroke-linejoin="round"/>
        <path d="M160 124 L184 104 L154 96 L148 108 Z" fill="${cardL}" stroke="${cardD}" stroke-width="3" stroke-linejoin="round"/>
        <rect x="88" y="123.5" width="24" height="22" fill="#e9d3a8" opacity="0.85"/>
        <g fill="${cardD}" opacity="0.55" transform="translate(100 172)"><ellipse cx="0" cy="5" rx="11" ry="9"/><ellipse cx="-13" cy="-7" rx="4.5" ry="5.5"/><ellipse cx="-4.5" cy="-13" rx="4.5" ry="5.5"/><ellipse cx="4.5" cy="-13" rx="4.5" ry="5.5"/><ellipse cx="13" cy="-7" rx="4.5" ry="5.5"/></g>
        ${pawsOnEdge}
      </g>`);
  }

  const stage = [0, 1, 2, 3, 4].includes(p.stage) ? p.stage : 3;
  const sc = [1, 0.72, 0.86, 1, 1][stage] * (p.big || breedInfo(p.breed).big || 1); // large breeds (Maine Coon…) are drawn bigger
  const hs = [1, 1.16, 1.07, 1, 1][stage];
  const chub = p.branch === 'sweet' ? 1.16 : 1;
  const eq = p.equipped || {};
  const mood = p.mood ?? 80;
  const sleeping = !!p.sleeping;
  const sad = mood < 30;
  const hungry = (p.hunger ?? 100) < 25;
  const st = {
    sleeping, sad,
    happy: mood > 75 && !sad && !hungry,
    content: mood >= 98 && !sleeping,
    droopy: (sad || hungry) && !sleeping,
    tear: sad && !sleeping,
    sick: (p.health ?? 100) < 35,
    meow: !!p.want && !sleeping,
  };
  const legend = stage === 4;
  const pose = sleeping ? POSES.loaf : POSES.sit;
  const [hx, hy0] = pose.head;
  const hy = sleeping ? hy0 : 120 - 32 * hs;
  const tilt = sleeping ? -8 : sad ? 4 : 0;
  const headG = `<g transform="translate(${hx} ${hy}) rotate(${tilt}) scale(${hs})">${head(look, P, st, id, { equipped: eq, branch: p.branch })}</g>`;
  const bodyG = sleeping ? loafBody(look, P, st, id, chub) : sitBody(look, P, st, id, chub);

  // absolute head position (for bubble / zzz)
  const absY = 200 - (200 - hy) * sc;
  const r = 52 * hs * sc;
  const zzz = sleeping ? `<g class="zzz" font-family="system-ui, sans-serif" font-weight="800" fill="#5a67d8"><text x="146" y="${absY - r * 0.7}" font-size="18">z</text><text x="158" y="${absY - r * 0.7 - 17}" font-size="22">z</text><text x="171" y="${absY - r * 0.7 - 38}" font-size="26">Z</text></g>` : '';
  const meow = st.meow ? bubble(Math.min(150, 100 + r * 0.95), Math.max(3, absY - r * 1.2 - 14)) : '';
  const aura = legend ? `<circle cx="100" cy="122" r="96" fill="url(#${id}g)"/><g class="sparkle" fill="#ffd60a">${[[28, 64, 7], [174, 84, 8], [36, 170, 6], [168, 172, 7], [100, 14, 6]].map(([x, y, s]) => sparkle(x, y, s)).join('')}</g>` : '';
  const cls = `${sleeping ? 'sleeping' : ''} ${st.happy && !sleeping ? 'happy' : ''}`;

  return svg(cls, `<defs><radialGradient id="${id}g"><stop offset="0.45" stop-color="#ffd60a" stop-opacity="0.4"/><stop offset="1" stop-color="#ffd60a" stop-opacity="0"/></radialGradient></defs>
    ${aura}
    <ellipse cx="100" cy="200" rx="${(sleeping ? 74 : 54) * sc * chub}" ry="8" fill="#000" opacity="0.12"/>
    <g transform="translate(100 200) scale(${sc}) translate(-100 -200)">
      <g class="body">${bodyG}${headG}</g>
    </g>
    ${zzz}${meow}`);
}

/**
 * Just the cat's head (same fur, pattern, breed ears as the full drawing) — for mini-games.
 * Head is centred at (0,0) with radius ~52; the viewBox leaves room for ears/tufts above.
 */
export function catHeadSVG(p, o = {}) {
  const look = { ...DEF, ...(p.look || {}) };
  const id = `h${++uid}`;
  const P = palette(look);
  const st = { sleeping: false, sad: false, happy: !!o.happy, content: !!o.happy, droopy: false, tear: false, sick: false, meow: !!o.meow };
  const size = o.size || 160;
  return `<svg viewBox="-80 -104 160 168" width="${size}" height="${size * 1.05}" xmlns="http://www.w3.org/2000/svg">${head(look, P, st, id, { equipped: {}, branch: p.branch })}</svg>`;
}
