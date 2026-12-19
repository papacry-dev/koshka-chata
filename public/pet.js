// Procedural SVG renderer for pets. Pure function: data in, SVG string out.

let uid = 0;

const SHAPES = {
  round: { path: 'M100 72 A58 58 0 1 1 99.9 72 Z', top: 72, eyeY: 120, mouthY: 146, hw: 58 },
  blob:  { path: 'M100 66 C150 66 162 110 162 145 C162 178 135 190 100 190 C65 190 38 178 38 145 C38 110 50 66 100 66 Z', top: 66, eyeY: 118, mouthY: 146, hw: 56 },
  tall:  { path: 'M96 58 H104 C130 58 148 76 148 102 V160 C148 178 134 190 116 190 H84 C66 190 52 178 52 160 V102 C52 76 70 58 96 58 Z', top: 58, eyeY: 108, mouthY: 134, hw: 48 },
  bean:  { path: 'M100 92 C150 92 172 112 172 142 C172 172 148 190 100 190 C52 190 28 172 28 142 C28 112 50 92 100 92 Z', top: 92, eyeY: 132, mouthY: 156, hw: 66 },
  pear:  { path: 'M100 70 C126 70 136 92 140 112 C166 126 170 190 100 190 C30 190 34 126 60 112 C64 92 74 70 100 70 Z', top: 70, eyeY: 112, mouthY: 140, hw: 44 },
};

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const f = (c) => Math.max(0, Math.min(255, Math.round(c + amt * 255)));
  return `#${[f(n >> 16), f((n >> 8) & 255), f(n & 255)].map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

function topFeature(top, s, col, acc) {
  const y = s.top;
  const dark = shade(col, -0.15);
  switch (top) {
    case 'cat': return `<path d="M62 ${y + 22} L70 ${y - 18} L92 ${y + 6} Z" fill="${col}" stroke="${dark}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M138 ${y + 22} L130 ${y - 18} L108 ${y + 6} Z" fill="${col}" stroke="${dark}" stroke-width="3" stroke-linejoin="round"/>
      <path d="M70 ${y + 8} L72 ${y - 6} L82 ${y + 4} Z" fill="#ffb3c6"/><path d="M130 ${y + 8} L128 ${y - 6} L118 ${y + 4} Z" fill="#ffb3c6"/>`;
    case 'bunny': return `<ellipse cx="78" cy="${y - 22}" rx="12" ry="34" transform="rotate(-12 78 ${y - 22})" fill="${col}" stroke="${dark}" stroke-width="3"/>
      <ellipse cx="122" cy="${y - 22}" rx="12" ry="34" transform="rotate(12 122 ${y - 22})" fill="${col}" stroke="${dark}" stroke-width="3"/>
      <ellipse cx="78" cy="${y - 20}" rx="5" ry="22" transform="rotate(-12 78 ${y - 20})" fill="#ffb3c6"/>
      <ellipse cx="122" cy="${y - 20}" rx="5" ry="22" transform="rotate(12 122 ${y - 20})" fill="#ffb3c6"/>`;
    case 'bear': return `<circle cx="${100 - s.hw * 0.7}" cy="${y + 12}" r="16" fill="${col}" stroke="${dark}" stroke-width="3"/>
      <circle cx="${100 + s.hw * 0.7}" cy="${y + 12}" r="16" fill="${col}" stroke="${dark}" stroke-width="3"/>
      <circle cx="${100 - s.hw * 0.7}" cy="${y + 12}" r="7" fill="${shade(col, -0.2)}"/><circle cx="${100 + s.hw * 0.7}" cy="${y + 12}" r="7" fill="${shade(col, -0.2)}"/>`;
    case 'horns': return `<path d="M78 ${y + 10} C70 ${y - 4} 70 ${y - 16} 78 ${y - 24} C80 ${y - 12} 86 ${y - 2} 90 ${y + 4} Z" fill="${acc}" stroke="${shade(acc, -0.3)}" stroke-width="2.5"/>
      <path d="M122 ${y + 10} C130 ${y - 4} 130 ${y - 16} 122 ${y - 24} C120 ${y - 12} 114 ${y - 2} 110 ${y + 4} Z" fill="${acc}" stroke="${shade(acc, -0.3)}" stroke-width="2.5"/>`;
    case 'antenna': return `<path d="M100 ${y + 4} Q96 ${y - 18} 108 ${y - 32}" fill="none" stroke="${dark}" stroke-width="4" stroke-linecap="round"/>
      <circle cx="108" cy="${y - 34}" r="8" fill="${acc}" stroke="${shade(acc, -0.3)}" stroke-width="2.5"/>`;
    case 'sprout': return `<path d="M100 ${y + 4} V${y - 18}" stroke="#4c956c" stroke-width="4" stroke-linecap="round"/>
      <path d="M100 ${y - 14} C88 ${y - 30} 74 ${y - 22} 76 ${y - 14} C84 ${y - 8} 94 ${y - 10} 100 ${y - 14} Z" fill="#6ab04c"/>
      <path d="M100 ${y - 18} C110 ${y - 36} 126 ${y - 30} 124 ${y - 20} C116 ${y - 12} 106 ${y - 14} 100 ${y - 18} Z" fill="#7bc950"/>`;
    default: return '';
  }
}

function eyes(type, s, state) {
  const y = s.eyeY;
  const dx = Math.min(24, s.hw * 0.42);
  const L = 100 - dx, R = 100 + dx;
  if (state.sleeping) {
    return `<path d="M${L - 10} ${y} Q${L} ${y + 8} ${L + 10} ${y}" stroke="#2b2d42" stroke-width="4" fill="none" stroke-linecap="round"/>
      <path d="M${R - 10} ${y} Q${R} ${y + 8} ${R + 10} ${y}" stroke="#2b2d42" stroke-width="4" fill="none" stroke-linecap="round"/>`;
  }
  const sad = state.mood < 30;
  const brow = sad ? `<path d="M${L - 10} ${y - 18} L${L + 8} ${y - 22}" stroke="#2b2d42" stroke-width="3.5" stroke-linecap="round"/><path d="M${R + 10} ${y - 18} L${R - 8} ${y - 22}" stroke="#2b2d42" stroke-width="3.5" stroke-linecap="round"/>` : '';
  const pair = (fn) => `<g class="eyes">${fn(L)}${fn(R)}</g>${brow}`;
  switch (type) {
    case 'big': return pair((x) => `<ellipse cx="${x}" cy="${y}" rx="13" ry="15" fill="#fff" stroke="#2b2d42" stroke-width="2.5"/>
      <circle cx="${x}" cy="${y + 2}" r="9" fill="#2b2d42"/><circle cx="${x + 3}" cy="${y - 2}" r="3.5" fill="#fff"/><circle cx="${x - 3}" cy="${y + 5}" r="1.8" fill="#fff"/>`);
    case 'sleepy': return pair((x) => `<circle cx="${x}" cy="${y}" r="10" fill="#fff" stroke="#2b2d42" stroke-width="2.5"/><circle cx="${x}" cy="${y + 3}" r="5" fill="#2b2d42"/>
      <path d="M${x - 11} ${y - 1} A11 11 0 0 1 ${x + 11} ${y - 1} Z" fill="${state.color}" stroke="#2b2d42" stroke-width="2.5"/>`);
    case 'cyclops': return `<g class="eyes"><circle cx="100" cy="${y}" r="19" fill="#fff" stroke="#2b2d42" stroke-width="3"/><circle cx="100" cy="${y + 2}" r="10" fill="#2b2d42"/><circle cx="104" cy="${y - 3}" r="4" fill="#fff"/></g>${sad ? `<path d="M84 ${y - 26} L116 ${y - 26}" stroke="#2b2d42" stroke-width="3.5" stroke-linecap="round"/>` : ''}`;
    case 'dots': return pair((x) => `<circle cx="${x}" cy="${y}" r="6" fill="#2b2d42"/><circle cx="${x + 2}" cy="${y - 2}" r="1.8" fill="#fff"/>`);
    case 'angry': return `<g class="eyes">${[L, R].map((x) => `<circle cx="${x}" cy="${y}" r="9" fill="#fff" stroke="#2b2d42" stroke-width="2.5"/><circle cx="${x}" cy="${y + 2}" r="4.5" fill="#2b2d42"/>`).join('')}</g>
      <path d="M${L - 12} ${y - 16} L${L + 8} ${y - 10}" stroke="#2b2d42" stroke-width="4" stroke-linecap="round"/><path d="M${R + 12} ${y - 16} L${R - 8} ${y - 10}" stroke="#2b2d42" stroke-width="4" stroke-linecap="round"/>`;
    default: return pair((x) => `<circle cx="${x}" cy="${y}" r="10" fill="#fff" stroke="#2b2d42" stroke-width="2.5"/><circle cx="${x + 1}" cy="${y + 1}" r="5.5" fill="#2b2d42"/><circle cx="${x + 3}" cy="${y - 2}" r="2" fill="#fff"/>`);
  }
}

function mouth(type, s, state) {
  const y = s.mouthY;
  if (state.sleeping) return `<ellipse cx="100" cy="${y}" rx="4" ry="5" fill="#2b2d42"/>`;
  if (state.mood < 30) {
    return `<path d="M88 ${y + 6} Q100 ${y - 6} 112 ${y + 6}" stroke="#2b2d42" stroke-width="3.5" fill="none" stroke-linecap="round"/>
      <path d="M${100 - Math.min(24, s.hw * 0.42) + 6} ${s.eyeY + 12} q-4 8 0 11 q4 -3 0 -11 Z" fill="#74c0fc" class="tear"/>`;
  }
  switch (type) {
    case 'open': return `<path d="M86 ${y - 4} Q100 ${y + 18} 114 ${y - 4} Z" fill="#7a2335" stroke="#2b2d42" stroke-width="3" stroke-linejoin="round"/><ellipse cx="100" cy="${y + 5}" rx="6" ry="3.5" fill="#ff8fa3"/>`;
    case 'fang': return `<path d="M86 ${y - 2} Q100 ${y + 12} 114 ${y - 2}" stroke="#2b2d42" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M104 ${y + 3} L107 ${y + 11} L110 ${y + 1} Z" fill="#fff" stroke="#2b2d42" stroke-width="1.5"/>`;
    case 'tongue': return `<path d="M86 ${y - 2} Q100 ${y + 12} 114 ${y - 2}" stroke="#2b2d42" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M96 ${y + 4} Q97 ${y + 16} 102 ${y + 15} Q107 ${y + 14} 106 ${y + 3}" fill="#ff6b81" stroke="#2b2d42" stroke-width="2"/>`;
    case 'cat': return `<path d="M88 ${y} Q94 ${y + 8} 100 ${y} Q106 ${y + 8} 112 ${y}" stroke="#2b2d42" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M96 ${y - 8} L104 ${y - 8} L100 ${y - 3} Z" fill="#ff8fa3"/>`;
    default: return `<path d="M86 ${y - 2} Q100 ${y + 14} 114 ${y - 2}" stroke="#2b2d42" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
  }
}

function pattern(type, s, acc, clipId) {
  const y = s.eyeY;
  let inner = '';
  switch (type) {
    case 'spots': inner = [[62, y + 40, 10], [140, y + 30, 8], [118, s.top + 18, 7], [72, s.top + 26, 6], [130, y + 58, 6], [92, y + 62, 5]]
      .map(([x, yy, r]) => `<circle cx="${x}" cy="${yy}" r="${r}" fill="${acc}" opacity="0.55"/>`).join(''); break;
    case 'stripes': inner = [s.top + 14, s.top + 34, y + 40, y + 58].map((yy) => `<rect x="20" y="${yy}" width="160" height="8" fill="${acc}" opacity="0.4" transform="rotate(-6 100 ${yy})"/>`).join(''); break;
    case 'belly': inner = `<ellipse cx="100" cy="${s.mouthY + 34}" rx="${s.hw * 0.6}" ry="30" fill="${acc}" opacity="0.45"/>`; break;
    case 'patch': inner = `<circle cx="${100 - Math.min(24, s.hw * 0.42)}" cy="${y}" r="19" fill="${acc}" opacity="0.6"/>`; break;
    default: return '';
  }
  return `<g clip-path="url(#${clipId})">${inner}</g>`;
}

function accessories(eq, s) {
  const y = s.top;
  const ey = s.eyeY;
  const dx = Math.min(24, s.hw * 0.42);
  const neckY = Math.min(184, s.mouthY + 26);
  let out = '';
  switch (eq.head) {
    case 'bow': out += `<g transform="translate(126 ${y + 10}) rotate(15)"><path d="M0 0 L-16 -10 L-16 10 Z M0 0 L16 -10 L16 10 Z" fill="#ff4d8d" stroke="#c9184a" stroke-width="2" stroke-linejoin="round"/><circle r="5" fill="#ff758f" stroke="#c9184a" stroke-width="2"/></g>`; break;
    case 'flower': out += `<g transform="translate(130 ${y + 8})">${[0, 72, 144, 216, 288].map((a) => `<ellipse rx="6" ry="10" transform="rotate(${a}) translate(0 -9)" fill="#fff" stroke="#e9c46a" stroke-width="1.5"/>`).join('')}<circle r="6" fill="#ffb703"/></g>`; break;
    case 'cap': out += `<path d="M64 ${y + 14} C64 ${y - 18} 136 ${y - 18} 136 ${y + 14} Z" fill="#3a86ff" stroke="#1d3557" stroke-width="3"/><path d="M120 ${y + 12} Q150 ${y + 8} 160 ${y + 18} L118 ${y + 18} Z" fill="#3a86ff" stroke="#1d3557" stroke-width="3"/><circle cx="100" cy="${y - 10}" r="4" fill="#1d3557"/>`; break;
    case 'tophat': out += `<rect x="72" y="${y - 2}" width="56" height="10" rx="4" fill="#2b2d42"/><rect x="80" y="${y - 44}" width="40" height="44" rx="4" fill="#2b2d42"/><rect x="80" y="${y - 14}" width="40" height="8" fill="#e63946"/>`; break;
    case 'crown': out += `<path d="M74 ${y + 6} L76 ${y - 24} L88 ${y - 8} L100 ${y - 30} L112 ${y - 8} L124 ${y - 24} L126 ${y + 6} Z" fill="#ffd60a" stroke="#c99700" stroke-width="3" stroke-linejoin="round"/><circle cx="100" cy="${y - 4}" r="4" fill="#e63946"/><circle cx="84" cy="${y}" r="3" fill="#4cc9f0"/><circle cx="116" cy="${y}" r="3" fill="#4cc9f0"/>`; break;
  }
  switch (eq.face) {
    case 'glasses': out += `<rect x="${100 - dx - 15}" y="${ey - 10}" width="30" height="20" rx="7" fill="#2b2d42" opacity="0.9"/><rect x="${100 + dx - 15}" y="${ey - 10}" width="30" height="20" rx="7" fill="#2b2d42" opacity="0.9"/><path d="M${100 - dx + 15} ${ey - 2} H${100 + dx - 15}" stroke="#2b2d42" stroke-width="3"/><path d="M${100 - dx - 9} ${ey - 5} l8 0" stroke="#fff" stroke-width="2.5" opacity="0.7"/>`; break;
    case 'monocle': out += `<circle cx="${100 + dx}" cy="${ey}" r="15" fill="none" stroke="#c99700" stroke-width="3.5"/><path d="M${100 + dx + 12} ${ey + 9} Q${100 + dx + 20} ${ey + 30} ${100 + dx + 6} ${ey + 46}" fill="none" stroke="#c99700" stroke-width="2"/>`; break;
  }
  switch (eq.neck) {
    case 'scarf': out += `<path d="M58 ${neckY - 6} Q100 ${neckY + 10} 142 ${neckY - 6} L142 ${neckY + 4} Q100 ${neckY + 20} 58 ${neckY + 4} Z" fill="#e63946" stroke="#9d0208" stroke-width="2.5"/><path d="M120 ${neckY + 6} l8 22 l10 -4 l-6 -20 Z" fill="#e63946" stroke="#9d0208" stroke-width="2.5"/>`; break;
    case 'bowtie': out += `<g transform="translate(100 ${neckY})"><path d="M0 0 L-18 -10 L-18 10 Z M0 0 L18 -10 L18 10 Z" fill="#7209b7" stroke="#3c096c" stroke-width="2.5" stroke-linejoin="round"/><circle r="5" fill="#9d4edd" stroke="#3c096c" stroke-width="2"/></g>`; break;
    case 'medal': out += `<path d="M84 ${neckY - 12} L100 ${neckY + 2} L116 ${neckY - 12}" stroke="#c99700" stroke-width="2" fill="none"/><path d="M100 ${neckY + 18} L90 ${neckY + 8} A6 6 0 0 1 100 ${neckY + 2} A6 6 0 0 1 110 ${neckY + 8} Z" fill="#ff4d8d" stroke="#c9184a" stroke-width="2"/>`; break;
  }
  return out;
}

function branchDecor(branch, s, eq) {
  const y = s.top;
  switch (branch) {
    case 'sport': return eq.head ? '' : `<path d="M${100 - s.hw * 0.86} ${y + 26} Q100 ${y + 14} ${100 + s.hw * 0.86} ${y + 26}" stroke="#e63946" stroke-width="9" fill="none" stroke-linecap="round"/><path d="M${100 + s.hw * 0.8} ${y + 24} l14 -6 m-14 6 l12 8" stroke="#e63946" stroke-width="5" stroke-linecap="round"/>`;
    case 'punk': return eq.head ? '' : `<path d="M84 ${y + 6} L88 ${y - 20} L94 ${y + 2} L100 ${y - 28} L106 ${y + 2} L112 ${y - 20} L116 ${y + 6} Z" fill="#9d4edd" stroke="#3c096c" stroke-width="2.5" stroke-linejoin="round"/>`;
    case 'dandy': return eq.neck ? '' : `<g transform="translate(100 ${Math.min(184, s.mouthY + 26)})"><path d="M0 0 L-14 -8 L-14 8 Z M0 0 L14 -8 L14 8 Z" fill="#2b2d42"/><circle r="4" fill="#2b2d42"/></g>`;
    default: return '';
  }
}

/**
 * @param {object} p {look, stage, branch, equipped, mood, clean, health, sleeping, status}
 * @param {object} o {size, animate, warmers, need}
 */
export function petSVG(p, o = {}) {
  const look = p.look || {};
  const id = `p${++uid}`;
  const size = o.size || 200;
  const col = look.color || '#ff8fab';
  const acc = look.accent || '#ffffff';
  const anim = o.animate === false ? '' : 'pet-anim';

  if (p.status === 'egg' || p.stage === 0) {
    const cracks = Math.min(2, o.warmers || 0);
    return `<svg class="pet egg ${anim}" viewBox="0 0 200 220" width="${size}" height="${size * 1.1}" xmlns="http://www.w3.org/2000/svg">
      <ellipse cx="100" cy="200" rx="52" ry="9" fill="#000" opacity="0.12"/>
      <g class="egg-wobble"><defs><clipPath id="${id}c"><path d="M100 40 C140 40 160 110 160 140 C160 178 134 198 100 198 C66 198 40 178 40 140 C40 110 60 40 100 40 Z"/></clipPath></defs>
      <path d="M100 40 C140 40 160 110 160 140 C160 178 134 198 100 198 C66 198 40 178 40 140 C40 110 60 40 100 40 Z" fill="${shade(col, 0.12)}" stroke="${shade(col, -0.2)}" stroke-width="4"/>
      <g clip-path="url(#${id}c)">${[[72, 90, 10], [128, 120, 13], [88, 160, 9], [118, 70, 7], [60, 140, 7]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${acc}" opacity="0.6"/>`).join('')}</g>
      ${cracks >= 1 ? `<path d="M70 110 L82 102 L90 114 L100 104 L108 116" stroke="#2b2d42" stroke-width="3" fill="none" stroke-linejoin="round"/>` : ''}
      ${cracks >= 2 ? `<path d="M108 116 L118 106 L126 118 L134 110" stroke="#2b2d42" stroke-width="3" fill="none" stroke-linejoin="round"/>` : ''}
      <ellipse cx="80" cy="76" rx="9" ry="16" fill="#fff" opacity="0.45" transform="rotate(20 80 76)"/></g></svg>`;
  }

  const s = SHAPES[look.shape] || SHAPES.round;
  const stageScale = [1, 0.72, 0.86, 1, 1.04][p.stage ?? 3] ?? 1;
  const chubby = p.branch === 'sweet' ? 1.14 : 1;
  const eq = p.equipped || {};
  const st = { mood: p.mood ?? 80, sleeping: !!p.sleeping, color: col };
  const dirty = (p.clean ?? 100) < 35;
  const sick = (p.health ?? 100) < 35;
  const legend = p.stage === 4;

  const body = `<path d="${s.path}" fill="${col}" stroke="${shade(col, -0.18)}" stroke-width="4"/>`;
  const shine = `<ellipse cx="${100 - s.hw * 0.45}" cy="${s.top + 26}" rx="10" ry="16" fill="#fff" opacity="0.35" transform="rotate(30 ${100 - s.hw * 0.45} ${s.top + 26})"/>`;
  const cheeks = look.cheeks && !st.sleeping ? `<ellipse cx="${100 - s.hw * 0.62}" cy="${s.eyeY + 18}" rx="9" ry="5.5" fill="#ff5d8f" opacity="0.4"/><ellipse cx="${100 + s.hw * 0.62}" cy="${s.eyeY + 18}" rx="9" ry="5.5" fill="#ff5d8f" opacity="0.4"/>` : '';
  const dirt = dirty ? `<g clip-path="url(#${id}b)" opacity="${(p.clean ?? 100) < 15 ? 0.75 : 0.5}">${[[70, s.mouthY + 20, 9], [128, s.eyeY + 34, 7], [112, s.mouthY + 34, 6], [64, s.top + 30, 6]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 0.7}" fill="#7f5539"/>`).join('')}</g>
    ${(p.clean ?? 100) < 20 ? `<path class="stink" d="M60 ${s.top - 6} q-6 -8 0 -16 q6 -8 0 -16 M140 ${s.top - 2} q-6 -8 0 -16 q6 -8 0 -16" stroke="#90be6d" stroke-width="3" fill="none" stroke-linecap="round"/>` : ''}` : '';
  const sickFx = sick ? `<path d="${s.path}" fill="#90be6d" opacity="0.25"/><g transform="translate(${100 + s.hw * 0.5} ${s.mouthY + 2}) rotate(-35)"><rect x="-3" y="-18" width="6" height="22" rx="3" fill="#fff" stroke="#2b2d42" stroke-width="1.5"/><circle cy="4" r="4.5" fill="#e63946"/></g>` : '';
  const zzz = st.sleeping ? `<g class="zzz" font-family="sans-serif" font-weight="bold" fill="#5a67d8"><text x="138" y="${s.top}" font-size="18">z</text><text x="150" y="${s.top - 16}" font-size="22">z</text><text x="164" y="${s.top - 36}" font-size="26">Z</text></g>` : '';
  const aura = legend ? `<circle cx="100" cy="130" r="92" fill="url(#${id}g)"/><g class="sparkle" fill="#ffd60a">${[[30, 60], [172, 80], [40, 170], [166, 168], [100, 22]].map(([x, y]) => `<path d="M${x} ${y - 7} L${x + 2} ${y - 2} L${x + 7} ${y} L${x + 2} ${y + 2} L${x} ${y + 7} L${x - 2} ${y + 2} L${x - 7} ${y} L${x - 2} ${y - 2} Z"/>`).join('')}</g>` : '';

  return `<svg class="pet ${anim} ${st.sleeping ? 'sleeping' : ''} ${st.mood > 75 ? 'happy' : ''}" viewBox="0 0 200 220" width="${size}" height="${size * 1.1}" xmlns="http://www.w3.org/2000/svg">
    <defs><clipPath id="${id}b"><path d="${s.path}"/></clipPath>
      <radialGradient id="${id}g"><stop offset="0.5" stop-color="#ffd60a" stop-opacity="0.35"/><stop offset="1" stop-color="#ffd60a" stop-opacity="0"/></radialGradient></defs>
    ${aura}
    <ellipse cx="100" cy="200" rx="${s.hw * 0.9 * stageScale * chubby}" ry="9" fill="#000" opacity="0.12"/>
    <g transform="translate(100 196) scale(${stageScale * chubby} ${stageScale}) translate(-100 -196)">
      <g class="body">
        ${topFeature(look.top, s, col, acc)}
        ${p.branch === 'punk' ? branchDecor(p.branch, s, eq) : ''}
        ${body}
        ${pattern(look.pattern, s, acc, `${id}b`)}
        ${shine}${dirt}${sickFx}
        ${cheeks}
        ${eyes(look.eyes, s, st)}
        ${mouth(look.mouth, s, st)}
        ${p.branch === 'punk' ? '' : branchDecor(p.branch, s, eq)}
        ${accessories(eq, s)}
      </g>
    </g>
    ${zzz}
  </svg>`;
}
