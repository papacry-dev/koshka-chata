import { visibleGear, piece, isDressed, gearScale, frontGear, tailoring, sleeve, stitchSleeve, v2Key, wrapCollar, hatSize } from './wardrobe-v2/render.js';
import { atelierItem } from './wardrobe-v2/atelier.js';
// The live cat has no dependency on the room or the DOM until mountCat().
import { BREEDS, LOOK } from './shared.js';
import { moveFrame, planReturn, rootStyle, STEPS } from './cat-moves.js';

export const REACTIONS = {
  feed: { pose: 'eat', duration: 2350 },
  play: { pose: 'play', duration: 4000 },
  pet: { pose: 'pet', duration: 2600 },
  litter: { pose: 'litter', duration: 2350 },
};
// Poses of her own moves (cat-moves.js): a trot, a stretch with a yawn, washing, a squat before and
// after a jump, the jump itself, lying on her back. poseFor() never picks them.
export const MOVE_POSES = ['walk', 'stretch', 'wash', 'crouch', 'leap', 'roll'];
export const POSES = ['idle', 'happy', 'hungry', 'sad', 'sick', 'sleep', 'want',
  ...Object.values(REACTIONS).map(r => r.pose), ...MOVE_POSES];

export function poseFor(pet, action) {
  if (pet.sleeping) return 'sleep';
  if (REACTIONS[action]?.pose) return REACTIONS[action].pose;
  if (pet.health < 35) return 'sick';
  if (pet.hunger < 25) return 'hungry';
  if (pet.offended || pet.mood < 30) return 'sad';
  if (pet.want) return 'want';
  return pet.mood > 75 ? 'happy' : 'idle';
}

/**
 * What the cat feels, drawn over its pose (see EMOTIONS): null = just the pose.
 * A care reaction (eat, play…) shows as it is; otherwise the strongest feeling wins.
 */
export function emotionFor(pet, action) {
  if (REACTIONS[action]) return null;
  if (pet.sleeping) return 'sleep';
  if (pet.surprised) return 'surprised'; // a moment: something new on her, a gift she found
  if (pet.health < 35) return 'sick';
  if (pet.offended) return pet.mood < 15 ? 'angry' : 'offended';
  if (pet.clean != null && pet.clean <= 25) return 'disgust';
  if (pet.hunger < 25) return 'hungry';
  if (pet.mood < 30) return 'sad';
  if (pet.want) return 'want';
  if (pet.mood >= 95) return 'love';
  return null;
}

const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
const lerp = (a, b, t) => a + (b - a) * t;
const { sin, cos } = Math;
const number = v => Math.round(v * 100) / 100;

/**
 * How a cat looks at each stage of growth (pet.stage 1…4), on top of the breed's size (`big`).
 * A kitten has a big head and eyes, short legs and a short thin tail; a teenager is all legs and slim;
 * an adult is the measure; a wise cat is broad, greys on the muzzle, grows brows and looks calmly.
 * head, height, width: the rig's parts; eyes, leg (length), legW (thickness), paw, tail: the drawing.
 */
export const AGES = [null,
  { scale: .9, head: 1.21, height: .86, width: .97, eyes: 1.13, leg: .8, legW: 1.12, paw: 1.08, tail: .72 },
  { scale: .96, head: .99, height: 1.13, width: .86, eyes: 1.02, leg: 1.16, legW: .82, paw: .92, tail: 1.07 },
  { scale: 1.025, head: .97, height: 1.09, width: 1.04, eyes: 1, leg: 1, legW: 1, paw: 1, tail: 1 },
  { scale: 1.09, head: .94, height: 1.13, width: 1.14, eyes: .97, leg: 1, legW: 1.04, paw: 1, tail: .98 },
];

// Breed colours include values outside the customiser (notably Sphynx skin).
function model(pet) {
  const breed = BREEDS[pet.breed];
  const l = {};
  for (const [key, options] of Object.entries(LOOK)) {
    const value = pet.look?.[key];
    const color = ['eyes', 'nose', 'fur'].includes(key) && valid(value);
    l[key] = color || options.includes(value) ? value : breed?.look?.[key]?.[0] ?? options[0];
  }
  const stage = [1, 2, 3, 4].includes(pet.stage) ? pet.stage : 3;
  const big = Number.isFinite(pet.big) && pet.big > 0 ? pet.big : breed?.big || 1;
  const { branch } = pet;
  const equipped = visibleGear(pet.equipped || {});
  const age = AGES[stage];
  const scale = age.scale * big;
  const { head } = age;
  const height = age.height * (branch === 'sport' ? 1.07 : 1);
  const width = age.width * (branch === 'sweet' ? 1.22 : branch === 'sport' ? .89 : 1);
  const p = { ...palette(l), bare: pet.breed === 'sphynx', branch, wise: stage === 4,
    eyes: age.eyes, leg: age.leg, legW: age.legW, paw: age.paw, tail: age.tail };
  return { l, p, equipped, scale, head, height, width, wardrobe: isDressed(equipped), cut: tailoring(equipped.body,width), fittedNeck: !!v2Key(equipped.neck,'neck') || !!atelierItem(equipped.body) };
}

function mix(a,b,t) {
  let hex = '#';
  for (const i of [1,3,5]) {
    const read = x => parseInt(x.slice(i,i+2),16);
    hex += Math.round(lerp(read(a),read(b),t)).toString(16).padStart(2,'0');
  }
  return hex;
}
const valid = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const lightness = c => (parseInt(c.slice(1,3),16)*.3 + parseInt(c.slice(3,5),16)*.6 + parseInt(c.slice(5),16)*.1)/255;

function palette(look) {
  const {fur, pattern} = look;
  const dark = '#21192d', cream = '#fff3df';
  const base = pattern === 'pointed' ? mix(fur,cream,.85) : pattern === 'calico' ? mix(cream,fur,.10) :
    fur === '#2e2a2b' ? '#38303b' : fur;
  const deep = lightness(base) < .41;
  const mask = mix(fur,dark,lightness(fur) > .6 ? .62 : .35);
  const mark = lightness(base) < .28 ? mix(base,'#d99762',.34) : mix(base,'#632532',.53);
  return {
    base, deep, cream, dark, mask, mark,
    ink: mix(base,'#1d0f26',deep ? .77 : .59),
    hi:mix(base,'#fff0cc',deep ? .25 : .43),
    mid:mix(base,'#b09bdc',deep ? .17 : .06),
    low:mix(base,'#1c1128',deep ? .78 : .37),
    tufts:mix(base,'#fff3d4',deep ? .4 : .64),
    pointed:pattern === 'pointed',
    pie:pattern === 'calico',
    tortie:pattern === 'tortie',
    socks:['calico','tuxedo'].includes(pattern),
    fluff:look.coat === 'fluffy'
  };
}

function gradient(id, colors, geometry = 'x2=".2" y2="1"') {
  const kind = geometry.startsWith('c') ? 'radialGradient' : 'linearGradient';
  const stops = colors.map((c,i) => {
    const [color,offset = i/(colors.length-1),opacity = 1] = c.split(' ');
    return `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`;
  });
  return `<${kind} id="@${id}" ${geometry}>${stops.join('')}</${kind}>`;
}
function paints(l,p) {
  const g = gradient, round = 'cx=".38" cy=".2" r=".8"';
  const ginger = p.tortie ? (l.fur === '#f39a4c' || l.fur === '#c8783e' ? '#573237' : '#fd943a') : lightness(l.fur) > .76 || p.pie && lightness(l.fur) < .3 ? '#f09647' : l.fur;
  const paw = p.socks ? p.cream : p.pointed ? p.mask : p.base;
  return [
    g('head',[p.hi, p.mid+' .31',p.base+' .63', p.low+' .91',mix(p.low,'#c4808d',.21)],'cx=".41" cy=".13" r=".88"'),
    g('coat',[p.mid,p.base,p.low],round),
    g('leg',[p.mid,p.base,p.low],'x1="0" y1=".4" x2="1" y2=".55"'),
    g('paw',[mix(paw,'#f5c6b6',.3),paw,mix(paw,p.dark,.49)],'cx=".42" cy=".23" r=".8"'),
    g('spot',[mix(ginger,'#ffe49d',.73),ginger,mix(ginger,'#a33332',.55)]),
    g('ear',[p.hi,p.base+' .51',p.low]),
    g('velvet',['#9c4852','#ef8081','#ffbea2'],'cx=".45" cy=".71" r=".68"'),
    g('toes',['#ffcaac','#f7878e','#ad475f']),
    g('snout',[p.socks ? '#fffdf3' : p.deep || p.pointed ? '#aa8e83' : p.cream,p.socks ? '#edcdb4' : p.deep || p.pointed ? '#62505a' : mix(p.base,p.cream,.38)],round),
    g('nose',[mix(l.nose,'#ffddc6',.58),l.nose,mix(l.nose,'#69203d',.63)]),
    g('rim',['#ffe6ae 0 .96','#ffc27c .15 .75','#ffc091 .35 0','#9690ff .75 0','#ae8dfd 1 .47']),
    g('window',['var(--glint,#ffeab1) 0 .59','var(--glint,#ffeab1) .45 .16','var(--glint,#ffeab1) 1 0'],'cx=".07" cy=".15" r=".52"'),
    g('blush',['#ff9195 0 .85','#fa5e75 1 0'],'cx=".5" cy=".5" r=".5"'),
    g('shadow',['#160d27 0 .74','#160d27 .64 .4','#32122f 1 0'],'cx=".5" cy=".5" r=".5"'),
    g('light',['#fff5cc 0 .62','#ffe3c1 1 0'],'cx=".5" cy=".5" r=".5"'),
    g('ribbonPaint',['#ffb7c3','#ff668c .38','#e73769 .73','#ab204e']),
    g('knot',['#ffcfbf','#ff6985','#c71d55'],'cx=".33" cy=".26" r=".77"'),
    g('glass',['#acc7ff 0 .56','#686b9b .6 .24','#4b4b72 1 0']),
    g('pupil',['#110c22','#191025 .65','#3d2540']),
    ...[0,1].map(i => {
      const c = l.eyes === 'odd' ? ['#5aa9e6','#f2af22'][i] : l.eyes;
      const isGreen = c === '#7cc45a';
      return g('iris'+i,[mix(c,'#081031',.79),isGreen?'#14766a':mix(c,'#06375a',.55),c,mix(c,'#ffff9d',.68)],'x2=".06" y2="1"');
    })
  ].join('');
}

// Small tapered brush marks follow the direction of fur. Locations are
// deterministic so a coat doesn't shimmer when the head moves.
function wisps(x,y,angle,size,color,opacity=.52) {
  return `<path transform="translate(${x} ${y}) rotate(${angle}) scale(${size})" opacity="${opacity}" fill="${color}"
    d="M-8 1Q-7 -5 -4 -10Q-4 -4 -8 1M-4 2Q-2 -9 2 -13Q3 -6 -4 2M2 1Q3 -4 8 -7Q7 -2 2 1"/>`;
}

// Broken highlights on the cheeks and crown. Group all hairs of each
// colour into one path rather than a separate DOM node for each fibre.
function nap(p) {
  let shine = '', shade = '';
  for (let i=0;i<156;i++) {
    const a = i*2.39996;
    const r = .66+.34*(.5+.5*sin(i*37.1));
    const x = 109*r*sin(a), y = 87*r*cos(a)-5;
    if (Math.abs(x)<80 && y>-40 && y<46) continue;
    const dx = (x/109)*(5+sin(23*i)*4) - (y<-45 ? 3 : 0);
    const dy = y/12 + 2*sin(i);
    const strand = `M${number(x)} ${number(y)}q${number(dx*.26-dy*.19)} ${number(dy*.46+dx*.19)} ${number(dx)} ${number(dy)}Z`;
    if (i%3) shine+=strand;
    else shade+=strand;
  }
  return `<path d="${shine}" fill="#ffebc8" opacity=".21"/><path d="${shade}" fill="${p.ink}" opacity=".22"/>`;
}
function ear(l,p,side) {
  const left = side === -1;
  const fill = p.pointed ? p.mask : p.pie || p.tortie && left ? left ? 'url(#@spot)' : p.dark : 'url(#@ear)';
  if (l.ears === 'fold') {
    return `<g data-part="ear${side}"><path d="M-96 -19Q-121 -22 -105 -65Q-89 -95 -39 -76L-33 -56Z" fill="${fill}" stroke="${p.ink}" stroke-width="3"/>
      <path d="M-44 -74Q-77 -75 -100 -25Q-86 -10 -64 -35" fill="${p.low}"/></g>`;
  }
  const size = p.bare ? 1.27 : l.ears === 'big' ? 1.19 : 1;
  return `<g data-part="ear${side}"><g transform="translate(-70 -52) scale(${size}) translate(70 52)">
    ${l.ears === 'lynx' ? `<path d="M-96 -115L-102 -146L-93 -133L-90 -151L-81 -117Z" fill="${p.ink}"/>` : ''}
    <path d="M-97 -26Q-110 -73 -96 -121Q-94 -132 -83 -128C-57 -121 -31 -94 -19 -68L-38 -31Z" fill="${fill}" stroke="${p.ink}" stroke-width="3.7"/>
    <path d="M-100 -69Q-98 -125 -88 -126Q-71 -124 -46 -100Q-81 -125 -87 -121Q-93 -118 -100 -69" fill="#ffdfa5" opacity=".82"/>
    <path d="M-91 -49Q-98 -76 -88 -109Q-86 -115 -79 -111Q-52 -94 -41 -69L-60 -45Z" fill="url(#@velvet)" stroke="${p.ink}" stroke-width="2.5"/>
    <path d="M-87 -62Q-92 -85 -83 -104Q-65 -95 -57 -73Q-80 -84 -87 -62" fill="#ffafa2" opacity=".6"/>
    ${p.bare ? '' : `<path d="M-97 -36L-101 -65L-91 -57Q-94 -67 -91 -81Q-87 -68 -78 -69L-82 -88Q-70 -81 -68 -72L-62 -82L-53 -63L-68 -43Z" fill="${p.tufts}"/>
    <path d="M-95 -39Q-97 -57 -89 -66L-88 -54L-79 -68L-77 -57L-65 -76L-53 -61Z" fill="${fill}"/>
    ${wisps(-85,-66,-25,.88,'#ffefca')}`}
  </g></g>`;
}
function bow() {
  return `<g transform="translate(74 -79) rotate(18)">
    <ellipse cy="11" rx="50" ry="28" fill="url(#@shadow)"/>
    <g stroke="#841f43" stroke-linejoin="round" stroke-width="2.6" fill="url(#@ribbonPaint)">
      <path d="M-9 2Q-12 16 -26 24L-16 25L-13 34Q-3 28 2 10Q12 28 26 32L24 23L34 18L8 -3Z"/>
      <path d="M0 -4Q-15 -21 -32 -23C-42 -25 -46 13 -38 18Q-30 23 0 8Q26 24 38 17C45 12 42 -20 33 -23Q17 -22 0 -4Z"/>
    </g>
    <path fill="#b11b50" d="M-6 1Q-23 -13 -30 -8Q-26 -3 -16 0L-23 6Q-12 5 -6 1M8 2Q18 -8 29 -8Q28 -4 18 1L25 7Q14 6 8 2"/>
    <path d="M-37 -9Q-36 -24 -22 -16M19 -14Q31 -23 35 -12" stroke="#ffd2c1" stroke-width="3.6" fill="none"/>
    <rect x="-10" y="-10" width="21" height="22" rx="8" fill="url(#@knot)" stroke="#a42750" stroke-width="2.7"/>
    <path d="M-5 -3Q-5 -7 0 -6" stroke="#ffe0ce" stroke-width="3.2" fill="none"/>
  </g>`;
}

function markings(l,p) {
  const orange = 'url(#@spot)';
  switch (l.pattern) {
    case 'tortie':
    case 'calico':
      return `<path fill="${orange}" d="M-125 -94L-50 -107Q-29 -89 -32 -79L-23 -84Q-27 -78 -20 -70Q-9 -58 -14 -48L-9 -50Q-12 -37 -21 -32L-17 -31Q-29 -21 -45 -26C-74 -29 -70 0 -90 9L-86 3L-105 20L-126 11Z"/>
        <path fill="#aa4429" opacity=".55" d="M-64 -79Q-49 -77 -39 -53Q-55 -60 -67 -72M-95 -57Q-72 -63 -60 -45L-72 -48L-69 -43Q-80 -45 -95 -57"/>
        <path fill="${p.pie ? p.dark : orange}" d="M121 -30Q105 -9 91 -5L98 -4Q86 1 79 8L83 11Q74 24 47 39L53 40Q37 43 36 56L42 52Q39 62 56 69L53 81L112 65Z"/>
        <path fill="${p.pie ? p.dark : orange}" d="M22 -99Q4 -82 8 -75L13 -79Q11 -69 20 -62L19 -69Q27 -60 36 -64Q43 -68 39 -86L54 -93Z"/>
        <path fill="${orange}" d="M-6 -16Q4 -21 7 -10L5 -11Q10 -2 9 12L13 13Q10 20 24 29L6 36L-3 26L-1 3L-5 8Q-2 -10 -6 -16"/>
        <path fill="${orange}" d="M-109 34Q-95 29 -88 34L-91 36Q-76 35 -66 50Q-65 57 -48 67L-67 75Z"/>
        ${wisps(-39,-53,-32,.94,'#ffe0a1',.8)}
        ${wisps(66,48,72,1.2,'#ffda91')}
        ${wisps(-86,-17,-83,.95,'#ffda91')}
        ${wisps(27,-72,17,.72,'#fff4b8')}`;
    case 'tabby':
      return `<path fill="${p.mark}" d="M-13 -94Q0 -63 -4 -39L-10 -51L-11 -42L-28 -94M12 -96Q0 -66 6 -40L17 -57L17 -46L31 -93M-66 -84Q-60 -62 -31 -44L-41 -80M64 -80Q60 -65 32 -46L45 -82M-113 -18Q-92 -13 -71 3Q-103 2 -114 -3M-116 12Q-86 18 -72 33Q-106 32 -118 27M115 -22Q95 -17 73 3Q100 3 113 -6M117 9Q88 16 67 35Q91 33 115 25"/>
        <path d="M-14 18Q-17 -6 0 -15Q15 -9 14 23L52 79H-50Z" fill="${p.cream}" opacity=".45"/>`;
    case 'tuxedo':
      return `<path fill="${p.cream}" d="M-76 69Q-26 47 -15 8L-14 14Q-8 -18 1 -26Q11 -19 14 11L16 6Q26 50 74 69L56 94H-60Z"/>`;
    case 'pointed':
      return `<path fill="${p.mask}" d="M-91 -58Q-64 -29 -30 -40L-34 -34Q-14 -39 0 -30Q17 -42 32 -34L29 -40Q73 -31 92 -58L87 -17L92 -21Q88 31 47 44L51 46Q28 63 0 66Q-24 66 -49 47L-46 45Q-84 38 -92 -19L-86 -16Z"/>`;
    case 'spots':
      return [[-68,-61,29,26],[3,-62,17,13],[82,23,23,30],[-86,31,12,9],[86,-48,21,13],[45,-49,10,8]].map(([x,y,a,b])=>
        `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${p.mark}"/>`).join('');
    default: return '';
  }
}


function eye(i,p) {
  const x = i ? 46 : -46, s = i ? 1 : -1;
  let rays = '';
  for (let a=-82; a<83; a+=8) {
    rays += `<path transform="rotate(${a})" d="M-1 29L0 ${20+5*cos(3*a)}L1.6 29Z" fill="${a%3 ? '#fff9ab' : '#113756'}" opacity=".37"/>`;
  }
  return `<g transform="translate(${x} 5)${p.eyes && p.eyes !== 1 ? ` scale(${p.eyes})` : ''}">
    <g data-part="blink${i}"><g${p.wise ? ' clip-path="url(#@calm)"' : ''}>
      <ellipse cy="-2" rx="40" ry="43" fill="url(#@shadow)" opacity=".79"/>
      <ellipse cy="3" rx="32.7" ry="35" fill="${p.tufts}" opacity=".75"/>
      <path transform="scale(${s} 1)" d="M-28 -14C-21 -43 15 -43 26 -26Q30 -21 36 -26Q36 -21 32 -17L37 -19Q34 -12 29 -10Z" fill="#180f23"/>
      <ellipse rx="32" ry="35.5" fill="#150e22"/>
      <ellipse cy="1" rx="28.7" ry="31" fill="url(#@iris${i})"/>
      <g transform="translate(0 1) scale(.96 1.04)">${rays}</g>
      <g data-part="pupil${i}">
        <ellipse cx="${-s*1.5}" cy="-2" rx="21.4" ry="26.3" fill="url(#@pupil)"/>
        <ellipse cx="${-s*1.5}" cy="-5" rx="19.5" ry="21.1" fill="#08081a"/>
      </g>
      <path d="M-26 -8C-23 -35 19 -41 27 -8Q12 3 -4 2Q-17 2 -26 -8" fill="url(#@glass)"/>
      <path d="M-25 8Q-21 26 1 30Q-20 31 -25 8" fill="#fff5bc" opacity=".84"/>
      <ellipse cx="-10.5" cy="-14" rx="8.5" ry="7.3" transform="rotate(-31 -10.5 -14)" fill="#fffef4"/>
      <circle cx="1" cy="-21" r="3.4" fill="white"/>
      <circle cx="13" cy="14" r="4" fill="#fffbd5"/>
      <circle cx="7" cy="19" r="1.9" fill="#fff"/>
      <path d="M-20 -1h5l-2 7h-4Z" fill="#c6faff" opacity=".28"/>
      </g>${p.wise ? calmLid(s) : ''}
    </g>
    <g data-part="lid${i}" stroke-linecap="round" fill="none">
      <path data-part="crease${i}" stroke="${p.tufts}" stroke-width="9"/>
      <path data-part="lashes${i}" stroke="#1b1124" stroke-width="6.6"/>
    </g>
    <g data-part="brow${i}">
      <path d="M-11 -41Q-10 -47 2 -48Q15 -47 12 -42Q10 -40 1 -41Q-10 -36 -11 -41" fill="${p.tortie ? i ? '#ffad52' : '#763830' : p.pointed || p.deep ? p.tufts : p.mark}"/>
      ${p.wise ? greyBrows(i ? 1 : -1, p) : ''}
    </g>
  </g>`;
}

// A wise cat looks calmly: the upper lid comes a quarter of the way down. The top of the eye is cut off
// (the fur shows through, whatever its colour) and a lash line follows the cut; it blinks with the eye.
const CALM = 'M-46 -8Q0 -34 46 -8';
function calmLid(s) {
  return `<path d="M-31 -13Q0 -31 31 -13" fill="none" stroke="#180f23" stroke-width="5" stroke-linecap="round"/>
    <path transform="scale(${s} 1)" d="M27 -15Q34 -20 39 -27Q38 -18 31 -12Z" fill="#180f23"/>`;
}
// …and grows long grey brows that sweep up and out over each eye.
function greyBrows(s,p) {
  const hairs = `M${-4*s} -43Q${8*s} -64 ${30*s} -72M${6*s} -42Q${20*s} -58 ${40*s} -61M${-12*s} -42Q${-6*s} -63 ${12*s} -77`;
  return `<path d="${hairs}" fill="none" stroke="${p.ink}" stroke-width="5" opacity=".45" stroke-linecap="round"/>
    <path d="${hairs}" fill="none" stroke="#f4f0f2" stroke-width="2.6" stroke-linecap="round"/>`;
}

function muzzle(l,p) {
  const cheek = p.tortie ? '#ffda99' : 'url(#@snout)';
  return `<g transform="translate(0 29)">
    <ellipse cy="15" rx="34" ry="22" fill="url(#@shadow)" opacity=".63"/>
    <ellipse cy="21" rx="16" ry="11" fill="${p.tortie?'#eeb685':'url(#@snout)'}"/>
    <path d="M-26 4Q-21 -10 -8 -7Q2 -5 3 11Q-13 29 -30 14L-26 13L-32 7Z" fill="${cheek}"/>
    <path d="M24 1Q27 3 32 5L27 7L32 12Q14 29 -2 11Q-1 -11 15 -7Z" fill="url(#@snout)"/>
    ${p.wise ? `<g fill="#e4e0e6"><path d="M-33 6Q-30 -12 -8 -9Q0 -4 8 -9Q30 -12 33 6Q30 30 0 36Q-30 30 -33 6Z" opacity=".52"/>
      <path d="M-26 22l-7 5M-20 28l-4 7M20 28l4 7M26 22l7 5M-5 33l-1 7M5 33l1 7" stroke="#f7f4f6" stroke-width="2.4" stroke-linecap="round" opacity=".9"/></g>` : ''}
    <g data-part="mouth">
      <path d="M-13 2Q-10 22 0 22Q11 22 13 2L0 -2Z" fill="#391325" stroke="#1a0e21" stroke-width="2.7"/>
      <path d="M-8 12Q0 6 8 12Q6 20 0 20Q-6 20 -8 12" fill="#ff788b"/>
      <path d="M-4 13l3 -1" stroke="#ffbca5" stroke-width="2"/>
    </g>
    <path d="M-19 9Q-10 19 0 8Q9 19 19 8M0 8V1" stroke="#231325" fill="none" stroke-width="3.5"/>
    <path d="M-10 -5C-10 -10 10 -10 10 -5Q10 0 0 5Q-10 0 -10 -5Z" fill="url(#@nose)" stroke="#2b1628" stroke-width="2.5"/>
    <path d="M-6 -5L-2 -6" stroke="#fff5de" stroke-width="2.5"/>
    <path d="M-20 3h.2M-15 0h.2M18 3h.2M14 0h.2" stroke="#573845" opacity=".64" stroke-width="2.6"/>
  </g>`;
}

function face(l,p,equipped,size) {
  const cheek = p.fluff ?
    'Q105 -16 110 -7L120 -10L112 10L125 11L112 26L123 30L101 45L109 48Q86 69 64 69L70 74L34 78' :
    'Q103 -12 112 2L106 3Q108 14 114 20L107 21Q105 33 111 36L99 40L101 45Q88 57 74 60L78 63Q52 74 34 78';
  const outline = p.bare ?
    'M0 -85C-77 -85 -94 -42 -97 1Q-97 34 -62 54Q-18 86 0 81Q18 86 62 54Q97 34 97 1C94 -42 77 -85 0 -85Z' :
    `M0 -86Q20 -88 43 -81Q86 -70 99 -27${cheek}Q22 80 8 80L3 83L-2 81L-12 84L-15 80Q-25 80 -34 78${
    p.fluff ? 'L-71 74L-65 69Q-87 68 -110 49L-102 44L-123 31L-112 24L-125 11L-112 9L-120 -9L-109 -6Q-104 -13 -99 -27' :
    'Q-55 75 -78 62L-74 60Q-93 53 -102 45L-99 41L-112 36L-106 23L-114 19Q-106 10 -106 3L-112 2Q-102 -10 -99 -27'
  }Q-87 -68 -39 -82L-43 -88Q-32 -89 -27 -86Q-37 -95 -21 -96Q-10 -96 -2 -89L-5 -94Q5 -92 10 -86Z`;
  const mirror = fn => [-1,1].map(s=>`<g transform="scale(${-s} 1)">${fn(s)}</g>`).join('');
  const whiskers = p.deep || p.pointed ? '#ffeeda' : '#664040';
  // A V3 collar goes round the neck: behind the chin and cheeks, in front of the chest.
  const fitted = v2Key(equipped.neck,'neck');
  return `<g data-part="head">
    ${p.wise ? `<clipPath id="@calm"><path d="${CALM}V70H-46Z"/></clipPath>` : ''}
    ${mirror(s=>ear(l,p,s))}
    ${fitted ? `<g data-part="neck">${wrapCollar(piece(equipped,'neck',l,p)) + piece(equipped,'chest',l,p)}</g>` : ''}
    <clipPath id="@face"><path d="${outline}"/></clipPath>
    <path d="${outline}" fill="url(#@head)" stroke="${p.ink}" stroke-width="3.6"/>
    <g clip-path="url(#@face)">
      ${markings(l,p)}
      <path d="${outline}" fill="url(#@window)"/>
      ${p.bare ? `<path d="M-41 -64Q0 -53 41 -64M-33 -56Q0 -46 33 -56M-20 -47Q0 -40 20 -47" fill="none" stroke="${p.mark}" stroke-width="2.6" opacity=".52"/>` : nap(p)}
      <path d="${outline}" fill="none" stroke="url(#@rim)" stroke-width="10"/>
      ${p.bare ? '' : `${mirror(()=>`<path d="M-96 -22Q-86 -64 -39 -77Q-83 -56 -96 -22" fill="#fff6cd" opacity=".33"/>
      ${wisps(-86,36,-72,.99,p.tufts,.44)}
      ${wisps(-62,57,-61,.73,p.tufts,.45)}
      ${wisps(-35,65,-132,.57,p.hi)}
      ${wisps(-95,5,-70,.8,p.tufts,.33)}
      ${wisps(-70,-32,-34,.63,p.tufts,.67)}
      ${wisps(-30,-57,-25,.6,p.tufts,.56)}
      ${wisps(-12,-65,-22,.83,p.tufts,.44)}`)}
      <ellipse cx="-26" cy="-75" rx="74" ry="23" fill="url(#@light)" opacity=".42"/>
      <path d="M-42 -82Q-28 -86 -13 -78L-19 -83Q0 -75 11 -79Q-6 -91 -21 -92L-17 -87Q-29 -90 -42 -82" opacity=".48" fill="${p.tufts}"/>`}
    </g>
    ${p.bare ? '' : `${mirror(()=>`<path d="M-94 -37Q-104 -23 -106 -13Q-99 -23 -91 -29M-98 -32Q-105 -27 -108 -20L-95 -28" fill="${p.ink}"/>
      <path d="M-55 70Q-47 78 -36 79L-42 74Q-30 82 -22 82L-34 75Z" fill="${p.low}"/>
      <path d="M-105 -16L-93 -34L-91 -29ZM-39 74L-29 77L-22 82Z" fill="${p.tufts}" opacity=".52"/>`)}`}
    ${l.ears === 'fold' ? mirror(()=>`<path d="M-47 -77Q-78 -97 -106 -62Q-116 -44 -98 -29Q-92 -24 -86 -35Q-73 -65 -47 -77" stroke="${p.ink}" stroke-width="3" fill="url(#@ear)"/>`) : ''}
    ${p.branch === 'punk' ? `<path d="M-84 -29L-66 -57M-75 -30L-62 -48" stroke="#b44d60" stroke-width="4"/>
      <path d="M-82 -31L-64 -59M-73 -31L-60 -50" stroke="#ffdbbb" stroke-width="2"/>` : ''}
    ${p.wise ? mirror(()=>`<path d="M-98 14Q-80 53 -40 58L-58 61L-41 70Q-77 64 -101 38L-92 38Z" fill="#fff4df" opacity=".84"/>`) : ''}
    <g data-part="features">
      ${mirror(()=>`<ellipse cx="-69" cy="32" rx="26" ry="15" fill="url(#@blush)" opacity=".86"/>
        <path d="M-79 35l3 -5M-70 36l3 -5" stroke="#ffd6bc" opacity=".7" stroke-width="2.4"/>`)}
      ${eye(0,p)}${eye(1,p)}
      ${muzzle(l,p)}
      ${faceItem(equipped.face) || piece(equipped,'face',l,p)}
      ${mirror(()=>`<path d="M-48 37Q-92 25 -137 35Q-95 28 -48 40Z M-46 43Q-89 39 -132 53Q-91 42 -46 46Z M-45 49Q-87 52 -115 72Q-80 54 -45 51Z" fill="${whiskers}" opacity=".89"/>`)}
      ${p.branch === 'dandy' ? mirror(()=>`<path d="M-51 42Q-119 31 -113 56C-110 70 -89 57 -102 51" fill="none" stroke="${whiskers}" stroke-width="3"/>`) : ''}
      <g data-part="tear" transform="translate(-71 29)">
        <path d="M0 0Q-16 17 0 19Q16 17 0 0" fill="#8cddff" stroke="#4577a4" stroke-width="2"/>
        <circle cy="13" r="2.8" fill="#fff"/>
      </g>
      <g data-part="fever" transform="translate(61 45) rotate(70)">
        <rect x="-6" y="-23" width="12" height="58" rx="6" fill="#fff" stroke="#4b496b" stroke-width="2"/>
        <path d="M0 -8V30" stroke="#f25262" stroke-width="5"/>
        <circle cy="30" r="6" fill="#f25262"/>
      </g>
      <g data-part="emoface">@EMOFACE@</g>
    </g>
    <g data-part="emohead">@EMOHEAD@</g>
    ${fitted ? '' : `<g data-part="neck">${(neckItem(equipped.neck) || piece(equipped,'neck',l,p)) + piece(equipped,'chest',l,p)}</g>`}
    ${headItem(equipped.head, hatSize(size)) || piece(equipped,'head',l,{ ...p, hat: hatSize(size) })}
    <path class="cat-hit" d="${outline} M-100 -18L-100 -128L-24 -81H24L100 -128V-18Z" fill-rule="nonzero" fill="transparent"/>
  </g>`;
}


function torso(l,p) {
  const shape = `M-35 -141Q-54 -118 -60 -83${p.fluff ? 'L-69 -91L-67 -68L-78 -71L-75 -53' : 'Q-72 -71 -73 -50'}C-80 -15 -57 -5 -32 -7L36 -6C75 -7 86 -40 65 -73Q55 -126 35 -142Z`;
  const side = p.tortie ? 'url(#@spot)' : p.pie ? p.dark : p.mark;
  return `<g data-part="body">
    <clipPath id="@body"><path d="${shape}"/></clipPath>
    <path d="${shape}" fill="url(#@coat)" stroke="${p.ink}" stroke-width="3.8"/>
    <g clip-path="url(#@body)">
      ${p.tortie || p.pie || l.pattern === 'spots' ? `<path d="M-85 -81Q-55 -80 -53 -58L-47 -61Q-55 -50 -45 -39Q-51 -28 -74 -31L-86 -26ZM69 -100Q42 -88 53 -72Q40 -58 75 -57Z" fill="${side}"/>
        <path d="M74 -34Q69 -43 57 -37Q46 -31 52 -14L54 -17L69 -10Z" fill="${p.pie ? 'url(#@spot)' : side}"/>` : ''}
      ${l.pattern === 'tabby' ? `<path fill="${p.mark}" d="M-74 -81L-45 -66L-81 -68M-80 -55L-40 -49L-81 -44M-76 -32L-49 -35L-69 -21M72 -75L43 -63L77 -63M79 -52L44 -48L80 -41M79 -31L53 -34L70 -22"/>` : ''}
      <path d="M-60 -67Q-35 -78 -34 -18L-57 -12Q-85 -35 -60 -67M57 -68Q30 -68 33 -12L63 -15Q84 -34 57 -68" fill="url(#@shadow)" opacity=".4"/>
      <path d="${shape}" stroke="url(#@rim)" stroke-width="8" fill="none"/>
      <ellipse cy="-95" rx="89" ry="47" fill="url(#@shadow)"/>
    </g>
    ${p.bare ? '' : `${wisps(-60,-49,-22,.78,p.tufts)}
    ${wisps(58,-44,26,.66,p.tufts)}`}
  </g>`;
}

function bib(p) {
  if (p.bare) return `<g data-part="bib" fill="none" stroke="${p.mark}" stroke-width="2" opacity=".48">
    <path d="M-21 -77Q0 -63 21 -77M-17 -67Q0 -55 17 -67"/></g>`;
  const chest = p.tortie ? 'url(#@spot)' : p.socks ? p.cream : p.hi;
  return `<g data-part="bib">
    <path d="M-41 -102Q-35 -73 -44 -64L-29 -67L-32 -53L-25 -57L-14 -36L-10 -41L0 -29L13 -44L18 -40L24 -58L33 -52L30 -66L45 -63Q35 -82 43 -106Z" fill="url(#@coat)"/>
    <path d="M-27 -106Q-22 -82 -30 -74L-18 -76L-21 -61L-13 -65L-9 -53L-5 -56L1 -45L9 -59L14 -53L19 -68L27 -65L25 -80L35 -79L26 -107Z" fill="${chest}"/>
    ${wisps(-3,-62,-158,.81,p.cream)}
    ${wisps(11,-67,-197,.66,p.cream)}
  </g>`;
}

function leg(l,p,s,cut) {
  const spot = p.tortie || p.pie;
  return `<g data-part="leg${s}">
    ${cut ? sleeve(cut,s) : ''}
    <g transform="scale(${s} 1)">
      ${cut ? '' : `<g transform="scale(${p.legW ?? 1} ${p.leg ?? 1})">
      <path d="M-16 -73Q-21 -35 -15 -14Q-6 -1 14 -12Q25 -45 11 -77" fill="url(#@leg)" stroke="${p.ink}" stroke-width="3"/>
      ${spot ? `<path d="M-16 -52Q-5 -57 -2 -43L3 -45Q3 -31 -13 -34L-16 -32Z" fill="${s < 0 ? p.tufts : 'url(#@spot)'}"/>` : ''}
      ${l.pattern === 'tabby' || l.pattern === 'spots' ? `<path d="M-16 -53Q1 -58 12 -47L-17 -43M-16 -33Q4 -42 11 -32L-15 -26" fill="${p.mark}"/>` : ''}
      ${p.bare ? '' : `${wisps(9,-32,151,.51,p.tufts)}`}
      </g>`}
      ${paw(p,s)}
    </g>
    ${cut ? sleeve(cut,s,true) : ''}
  </g>`;
}

// A front paw as she stands on it: the foot of leg(), and alone in pawPicture(). draw() shows its pads when it is raised.
function paw(p,s,pads = true) {
  const toe = p.tortie && s < 0 ? 'url(#@spot)' : 'url(#@paw)';
  return `<g data-part="paw${s}"><g transform="scale(${p.paw ?? 1})">
        <path d="M-19 -15C-16 -32 14 -32 20 -16Q27 2 1 2Q-24 3 -19 -15Z" fill="${toe}" stroke="${p.ink}" stroke-width="3"/>
        <path d="M-15 -13Q-11 -23 2 -23" fill="none" stroke="${p.tufts}" opacity=".52" stroke-width="3.5"/>
        <path d="M-7 0Q-11 -4 -7 -10Q-8 -3 -3 1M7 0Q4 -6 8 -10Q6 -3 11 -1" fill="${p.ink}" opacity=".78"/>
        ${pads ? `<g data-part="pads${s}" fill="url(#@toes)" stroke="${p.ink}" stroke-width="1.6">
          <path d="M-10 -6Q-10 -10 -4 -13Q1 -19 6 -12Q13 -7 9 -3Q6 0 0 -3Q-9 1 -10 -6"/>
          <ellipse cx="-11" cy="-16" rx="4" ry="4.7"/><ellipse cy="-21" rx="4.2" ry="4.7"/><ellipse cx="11" cy="-16" rx="4" ry="4.7"/>
        </g>` : ''}
      </g></g>`;
}

function tail(l,p) {
  const w = p.bare ? 18 : l.tail === 'fluffy' ? 50 : l.tail === 'short' ? 32 : 37;
  const rings = p.tortie || p.pie || l.pattern === 'tabby' || l.pattern === 'spots';
  const color = p.tortie || p.pie ? '#f38941' : p.mark;
  // The same spine is used by the resting and curled tail. The highlights
  // and bands follow its arc length, even in the middle of curling up.
  // A kitten's tail is short and thin, a teenager's long: the whole tail scales from where it starts.
  const k = p.tail ?? 1;
  return `<g data-part="tail" fill="none">
    <defs><path id="@spine" data-part="spine"/></defs>
    <g${k !== 1 ? ` transform="translate(49 -29) scale(${k}) translate(-49 29)"` : ''}>
    <use href="#@spine" stroke="${p.ink}" stroke-width="${w+6}"/>
    <use href="#@spine" stroke="${p.pointed ? p.mask : p.base}" stroke-width="${w}"/>
    ${rings ? `<use href="#@spine" stroke="${color}" stroke-width="${w}" stroke-linecap="butt" stroke-dasharray="0 66 24 46 9 6 22 200"/>` : ''}
    <use href="#@spine" stroke="#100922" stroke-opacity=".26" stroke-width="${w*.59}" y="${w*.21}"/>
    <use href="#@spine" stroke="#fff4cd" stroke-opacity=".13" stroke-width="${w*.49}" y="${-w*.235}"/>
    <use href="#@spine" stroke="#ffdb99" stroke-opacity=".39" stroke-width="${w*.1}" y="${-w*.44}"/>
    </g>
  </g>`;
}


function headItem(item, fit = 1) {
  const art = oldHat(item);
  return art && fit !== 1 ? `<g transform="scale(${number(fit)})">${art}</g>` : art;
}
function oldHat(item) {
  switch (item) {
    case 'bow': return bow();
    case 'flower': return `<g transform="translate(-70 -76) rotate(-12)">
      ${Array.from({length:8}, (_,i) => `<ellipse transform="rotate(${i*45})" cy="-16" rx="10" ry="16" fill="#fff9dc" stroke="#ad5b59" stroke-width="2.4"/>`).join('')}
      <circle r="13" fill="#ffb429" stroke="#bd6123" stroke-width="3"/><circle cx="-4" cy="-5" r="4" fill="#ffed93"/></g>`;
    case 'tophat': return `<g transform="translate(0 -75) rotate(-7) scale(.91)" stroke="#241731" stroke-width="4">
      <path d="M-37 0L-42 -61Q0 -70 42 -61L37 0Z" fill="#403754"/>
      <ellipse cy="-60" rx="42" ry="8" fill="#726284"/>
      <path d="M-39 -24Q0 -13 39 -24V-4H-39Z" fill="#ee4562"/>
      <ellipse rx="56" ry="10" fill="#534766"/>
      <path d="M-28 -44V-29" stroke="#ae9db7" stroke-width="7"/></g>`;
    case 'crown': return `<g transform="translate(0 -72) rotate(4)" stroke="#985121" stroke-width="3">
      <path d="M-45 0L-52 -49L-24 -26L0 -59L24 -26L52 -49L45 0Q0 12 -45 0Z" fill="#ffc537"/>
      <path d="M-40 -7Q0 2 40 -7" stroke="#fff196" stroke-width="5" fill="none"/>
      <path d="M0 -35L10 -21L0 -10L-10 -21Z" fill="url(#@knot)"/>
      <g fill="#ffef99"><circle cy="-58" r="6"/><circle cx="-52" cy="-50" r="6"/><circle cx="52" cy="-50" r="6"/></g>
      <path d="M-32 -19h1M32 -19h1" stroke="#48bfd1" stroke-width="9"/></g>`;
    default: return ''; // V3 hats: piece() in public/wardrobe-v2/render.js
  }
}

function faceItem(item) {
  switch (item) {
    case 'glasses': return `<g stroke="#2f233c" stroke-width="5" fill="#161437" fill-opacity=".53">
      <path d="M-83 -4L-103 -11M-11 -1Q0 -9 11 -1M83 -4L103 -11" fill="none"/>
      ${[-46,46].map(x => `<g transform="translate(${x} 4)"><rect x="-36" y="-30" width="72" height="62" rx="21"/>
        <path d="M-24 -10L-13 -21M-19 -4L-4 -19" stroke="#d2eeff" stroke-opacity=".78" stroke-width="4"/></g>`).join('')}</g>`;
    case 'monocle': return `<g transform="translate(46 4)" stroke="#e9ab34" fill="none">
      <path d="M28 22Q52 53 25 76" stroke-width="3.5" stroke-dasharray="3 5"/>
      <circle r="36" stroke="#763d2a" stroke-width="8"/><circle r="36" stroke-width="5" fill="#a4e7ff" fill-opacity=".12"/>
      <path d="M-30 -15Q-20 -33 0 -34" stroke="#fff5b8" stroke-width="3"/></g>`;
    default: return '';
  }
}

function neckItem(item) {
  switch (item) {
    case 'bell': return `<path d="M-53 68Q0 96 53 68" stroke="#c8324e" stroke-width="12" fill="none"/>
      <circle cy="92" r="15" fill="#ffc433" stroke="#823931" stroke-width="3"/>
      <path d="M-12 93H12M0 94V105" stroke="#89441e" stroke-width="3.5"/><circle cx="-5" cy="85" r="4" fill="#fff4ae"/>`;
    case 'scarf': return `<g stroke="#89223d" stroke-width="3" fill="#e83d55">
      <path d="M14 79L32 117L51 108L35 71Z"/>
      <path d="M-61 61Q0 85 61 61L58 79Q0 102 -58 79Z" fill="url(#@ribbonPaint)"/>
      <path d="M-40 73l-4 8M-19 78l-4 8M3 80l-4 8M25 78l-4 8M47 73l-4 8M32 105L43 100" stroke="#ffd8ae" stroke-width="5"/></g>`;
    case 'bowtie': return `<g transform="translate(0 83)" stroke="#221731" stroke-width="3">
      <path d="M0 0Q-43 -32 -38 -8V11Q-38 26 0 4Q38 26 38 11V-8Q43 -32 0 0Z" fill="#433957"/>
      <path d="M-26 -5L-9 1L-26 5M26 -5L9 1L26 5" fill="#796c90" stroke="none"/>
      <rect x="-9" y="-8" width="18" height="19" rx="5" fill="#635777"/></g>`;
    default: return '';
  }
}

function accents(p) {
  const gold = p.wise;
  if (!gold && p.branch !== 'dandy') return '';
  return `${gold ? '<ellipse cx="0" cy="-144" rx="185" ry="177" fill="url(#@aura)"/>' : ''}
    <g fill="${gold ? '#ffdc56' : '#efffff'}" stroke="${gold ? '#d2832f' : '#76afbc'}" stroke-width="1.4">
    ${[[-133,-238,1],[-144,-212,.55],[124,-120,.8],[141,-144,.5],[-103,-62,.7]].map(([x,y,s]) =>
      `<path transform="translate(${x} ${y}) scale(${s})" d="M0 -16Q2 -2 13 0Q2 2 0 16Q-2 2 -13 0Q-2 -2 0 -16"/>`).join('')}</g>`;
}

// Head units: the middle of the collar art and how far below it the band sits under the chin.
const COLLAR_Y = 78, NECK_DROP = 8;
// Where a back item rests when the cat lies down or eats (body units, see draw()).
const BACK_REST = { x: 100, y: -49, shrink: .15 };
const weights = state => Object.fromEntries(POSES.map(key => [key, +(key === state)]));
const pose = (x,y,a=0,sx=1,sy=sx) =>
  `translate(${number(x)} ${number(y)}) rotate(${number(a)}) scale(${number(sx)} ${number(sy)})`;

// The initial still and animation share one rig. Only changed attributes are
// written to the mounted SVG. No string parsing or layout reads per frame.
function draw(cat, weight, motion, set) {
  const { l, head, height, width, scale } = cat;
  const { t=0, elapsed=0, blink=0, twitch=0, aimX=0, aimY=0, rub=.7, moving=false, dir=-1 } = motion;
  const tr = (key,value) => set(key,'transform',value);
  const show = (key,visible) => set(key,'visibility',visible?'visible':'hidden');
  const { idle, happy, hungry, sleep, play, pet, eat, sad, sick, want, litter } = weight;
  const { walk=0, stretch=0, wash=0, crouch=0, leap=0, roll=0 } = weight;
  const f = +moving;
  const sway = f*sin(t*2);
  const breath = f*sin(t*2.85);
  const reach = .5 + .5*f*cos(elapsed*2*Math.PI/1.34);
  const bob = f*cos(t*6.4);
  const nibble = f*sin(t*10);
  // Her own moves run on the time since the pose began; a still picture shows a telling moment.
  const ramp = (x,a,b) => clamp((x-a)/(b-a));
  const stride = moving ? sin(elapsed*2*Math.PI*STEPS) : .85; // +1 the left paw is up, -1 the right
  const hop = Math.abs(stride);
  const bow = (moving ? ramp(elapsed,0,.55)*(1-ramp(elapsed,1.7,2.3)) : 1)*stretch; // front down, tail up
  const yawn = (moving ? ramp(elapsed,1,1.35)*(1-ramp(elapsed,2.05,2.45)) : .75)*stretch;
  // Washing: lick the paw, wipe it twice up over the cheek to the ear, lick again.
  const wiping = moving ? sin(Math.PI*ramp(elapsed,.9,1.9)) + sin(Math.PI*ramp(elapsed,2,3)) : 0;
  const wipe = wiping*wash, lick = wash*(1-Math.min(1,1.6*wiping));
  const pedal = f*sin(elapsed*9)*roll; // paws in the air, pedalling
  const down = hungry+sad+sick;
  const follow = idle+.55*play+.25*hungry+want+happy;
  const gx = clamp(aimX*follow + .87*play - .76*hungry - .45*eat + .11*sway*idle + .85*dir*walk,-1,1);
  const gy = clamp(aimY*follow + .94*play + .28*hungry + eat + .64*sad - .46*want + .5*crouch - .5*leap,-1,1);
  const hx = gx*6 + pet*rub*27 - sleep*36 + play*(22+reach*7) - hungry*18 - eat*61 + sick*9 + 9*dir*walk - 7*wash;
  const baseY = -85*head - 95*height;
  const hy = baseY + gy*4 + 2*breath - happy*(6+bob*3) + down*26 + sick*12 - want*8 +
    sleep*(-78-baseY) + play*(23+reach*14) - pet*(5+4*sway) + eat*(-83-baseY+nibble*5) - litter*(12+bob*5) -
    walk*(6+7*hop) + 22*crouch - 10*leap + 64*bow - 8*yawn + wash*(8+5*wipe) - 6*roll;
  const tilt = gx*4+idle*(-3+1.7*sway) + pet*(-14*rub+3*breath) + happy*4 + litter*6 +
    want*(-7+2*sway) - sleep*11 + hungry*(-9+2*sway) + sad*7 + sick*13 + play*(10+reach*4) - 6*eat +
    walk*(7*dir+4*stride) - 6*yawn - 13*wash - 7*wipe + roll*(9+6*pedal);
  const open = .52*idle + .77*happy + .91*litter + .36*play + hungry*(.93+.14*bob) +
    eat*clamp(.28+nibble) + .17*pet + want*(.83+.16*bob) + .3*walk + .25*leap + 1.6*yawn + .42*lick + .85*roll;
  const hs = head*(1-.14*sleep-.11*eat);
  tr('head',pose(hx,hy,tilt,hs,hs*(1-.04*sleep)));
  tr('features',pose(gx*4.5,gy*3.6+down*2-pet*3));
  show('tear',sad>.5);
  show('fever',sick>.5);
  // Tuck the collar under the chin when lying down, so it stays on the rug.
  const tuck = sleep + eat;
  if (cat.fittedNeck) {
    // The collar rides with the head (it hides behind the chin), so it never floats on the chest.
    // Only its width follows the body, and lying down it slides up under the chin.
    const collarWidth = clamp((width*.82 + head*.18) / head,.78,1.21);
    const band = collarWidth*(1-.12*tuck), squash = 1-.2*tuck;
    tr('neck',pose(0,COLLAR_Y+NECK_DROP*(1-tuck)-squash*COLLAR_Y,0,band,squash));
  } else if (cat.wardrobe && cat.equipped.chest) tr('neck',pose(6*tuck,17*tuck,0,1-.09*tuck,1-.38*tuck));
  else tr('neck',pose(0,32*tuck,0,1-.3*tuck,1-.54*tuck));
  const closure = clamp(sleep + pet + litter + .46*sick + .15*sad + blink + wash + .35*bow + yawn);
  const shut = closure > .86;
  for (let i=0;i<2;i++) {
    const s = i ? 1 : -1;
    tr('ear'+s,`rotate(${number(-10*down-17*sleep-10*pet+4*happy+s*4*play+(i ? -.34 : 1)*twitch +
      3*walk-9*crouch-15*leap-6*bow-14*yawn-6*wash-30*roll)} -70 -43)`);
    show('blink'+i,!shut);
    show('lid'+i,shut);
    if (shut) {
      const lid = `M-25 4Q0 ${number(20*sleep-22*(1-sleep))} 25 4`;
      set('crease'+i,'d',lid);
      set('lashes'+i,'d',lid);
    } else {
      tr('blink'+i,pose(0,closure*3,0,1,1-closure));
      tr('pupil'+i,pose(gx*4.1,gy*3.1,0,1+.08*down+.04*play+.15*want+.14*crouch+.1*leap+.12*roll,1));
    }
    tr('brow'+i,`translate(0 ${number(-6*down+5*sleep+3*play-5*want+s*1.2)}) rotate(${number(s*(down*30-play*24+4))} 0 -44)`);
  }
  show('mouth',open > .08);
  tr('mouth',pose(0,9,0,1,open));
  // The paw, the shirt and the body all use this frame's native leg coordinates.
  // Keep the untouched leg scale for every breed, including kittens and sleeping cats.
  function foreleg(s) {
    const wave = s < 0 ? litter + want*.68 + happy*(.48+.11*sway) : 0;
    const ask = s < 0 ? want : 0, bat = s > 0 ? play : 0;
    // Washing, the left paw goes up to the mouth with the forearm hanging below it (turned over),
    // then wipes up the cheek: the paw's place is taken from the head of this very frame.
    const groom = s < 0 ? wash : 0, swipe = s < 0 ? wipe : 0;
    const step = walk*Math.max(0,-s*stride);
    const x = s*24*width - 24*sleep + bat*(54+reach*25) - 31*wave - 12*eat - 14*ask +
      dir*10*step + s*(5*crouch+16*bow) + groom*(hx-15*hs-s*24*width) - 21*swipe*hs;
    const y = -4*sleep - (43+9*bob)*wave - (31-reach*32)*bat - (52+5*bob)*ask -
      24*step - 26*leap - 8*roll + groom*(hy+38*hs) - 44*swipe*hs;
    return {
      x:number(x), y:number(y),
      angle:number(29*wave-bat*41+18*ask - s*(12*leap+15*bow) + 10*s*pedal + groom*190 - 16*swipe),
      sx:number(1+sleep*.12),
      sy:number(height*(1-.4*sleep-.17*eat)*(1-.18*crouch-.3*bow-.25*roll-.3*groom+.55*swipe)),
      px:number(1+.16*wave), py:number((1+.45*wave+.15*bat)/height),
      lift:s<0 ? Math.min(1,wave+.32*(ask+groom)) : 0, wave, ask:ask+groom, bat, reach, groom,
    };
  }
  const left=foreleg(-1), right=foreleg(1);
  // Remove translations shared with feeding and sleep before transferring load.
  // A paw raised higher than asking (washing) or both paws up (a jump) lift the suit no further.
  const liftUp=cat.cut ? Math.min(1.15, Math.max(0, -left.y-4*sleep)/81) : 0;
  const reachOut=cat.cut ? Math.max(0, right.x-24*width+24*sleep+12*eat-54*play)/25 : 0;
  const reachUp=cat.cut ? Math.min(1, Math.max(0, -right.y-4*sleep)/31) : 0;
  const lean=cat.cut ? play : 0;
  const impulse=liftUp + .46*reachUp;
  const dy=-1.75*impulse - walk*(4+7*hop);
  const dx=32*sleep+9*play+pet*8*rub - 6.6*liftUp + 6.5*reachOut - 2*reachUp;
  const turn=-7*sleep+play*5-6*eat + 3.1*liftUp + 1.8*reachOut - 4.4*reachUp + walk*(4*stride+3*dir);
  const span=width*(1+sleep*.36+eat*.13+.012*breath+.023*lean+.022*liftUp)*(1+.07*crouch-.06*leap+.16*bow+.1*roll);
  const bodyScale=height*(1-.32*sleep-.31*eat-.16*play+.075*(happy+litter)-breath*.024
    +.057*liftUp+.039*reachUp-.017*reachOut)*(1-.18*crouch+.1*leap-.3*bow-.16*roll+.04*walk*hop);
  tr('body',pose(dx,dy,turn,span,bodyScale));
  let jersey;
  if (cat.wardrobe) {
    const low=sleep+eat, coatScale=bodyScale*(1+.18*sleep);
    tr('wdBody',pose(dx,dy,turn,span,coatScale));
    // Round once in the same way as SVG pose() before placing the shoulder stitches.
    if (cat.cut) jersey = {
      dx:number(dx), dy:number(dy), width:number(span), scale:number(coatScale),
      turn:number(turn), low, sleep,
    };
    const side=Math.min(span,1.235);
    // Lying down, the bag moves from the flank onto the back: right of the head,
    // over the body and never past the rump. See BACK_REST.
    const rest=side*(1-BACK_REST.shrink*low);
    // An atelier set: its stones glint, and its train or wings turn with the body instead of riding on the back.
    if (cat.cut?.atelier?.premium) set('atGleam','opacity',String(number(.66+.34*f*sin(t*3.15))));
    if (cat.cut?.atelier) tr('wdBack',pose(dx,dy,turn,clamp(span,.94,1.04),Math.min(1.025,bodyScale)));
    else tr('wdBack',pose(dx-5+BACK_REST.x*side*low,dy+(BACK_REST.y*low-9*sleep)*height,turn,rest,bodyScale*(1-BACK_REST.shrink*low)));
    tr('wdPack',pose(dx,dy,turn,side,bodyScale));
    show('wdPack',low<.44);
    tr('wdLeash',pose(dx,dy,turn,Math.min(span,1.22),bodyScale));
  }
  tr('bib',pose(hx*.27,0,tilt*.27,width,bodyScale));
  show('bib',!cat.cut && sleep+eat<.67);
  for (const s of [-1,1]) {
    const limb=s<0 ? left : right;
    const {x,y,angle,sx,sy,px,py,wave}=limb;
    tr('leg'+s,pose(x,y,angle,sx,sy));
    tr('paw'+s,pose(0,0,0,px,py));
    show('pads'+s,wave>.32 || limb.groom>.5 || roll>.5);
    if (cat.cut) stitchSleeve(cat.cut,s,limb,jersey,set);
  }
  tr('target',pose(hx*.25,0,0,width*(1+.5*sleep),bodyScale));
  // In the air the shadow stays small; on her back it would hang over her paws, so it goes.
  const ground = (1-.45*leap)*(1-roll);
  tr('shadow',pose(5+sleep*15,0,0,width*(1+.46*sleep)*ground,ground));
  const curlLow = cat.wardrobe && (cat.equipped.body || cat.equipped.back) ? sleep : 0;
  tr('tail',pose(10*curlLow,0,0,Math.min(1,1.02/scale)*(1-.12*curlLow),1-.20*curlLow));
  // Progressively later phases towards the tip produce a travelling flick.
  const tempo = t*2.25;
  const lower = 4*sin(tempo);
  const mid = 9*sin(tempo-.66) + happy*9;
  const tip = 12*sin(tempo-1.23) + 5*sin(t*4.8)*pet + 18*walk*stride + 10*pedal;
  const lift = 26*play + 9*happy + 10*walk - 10*crouch - 18*leap + 46*bow - 14*roll;
  const up = [49,-29, 107,-14, 151+lower,-37, 139+lower,-89,
    133+mid,-118-lift, 151+tip,-161-lift, 161+tip,-137-lift+mid];
  const curled = l.tail === 'short' ? [55,-63, 87,-69, 114,-48, 101,-31, 95,-25, 84,-20, 76,-21] : [66,-63, 139,-85, 148,-20, 94,-10,
    64,0, 40,-6, 23+lower,-13];
  const stub = [48,-31, 69,-21, 79,-25, 85,-37, 90,-42, 99+lower,-48, 95+mid,-58];
  // Curl against the hip below the shirt instead of covering the whole of the fabric.
  const lowerCurl = l.tail === 'short' ? [72,-39, 94,-40, 112,-34, 103,-22, 94,-12, 82,-16, 73,-18] :
    [82,-38, 128,-47, 146,-19, 103,-11, 75,-4, 46,-9, 26+lower,-13];
  const path = up.map((n,i) => number(lerp(l.tail === 'short' ? stub[i] : n,lerp(curled[i],lowerCurl[i],curlLow),sleep)));
  set('spine','d',`M${path.slice(0,2).join(' ')}C${path.slice(2,8).join(' ')}C${path.slice(8).join(' ')}`);
}

/**
 * Where the head is in a pose, in the units of catSVG's viewBox (x to the right, y down, the paws at 0):
 * the centre of the face, its radius and the tilt in degrees (the hat, glasses and collar turn with it).
 * The room puts hearts, notes and drops around it; the fitting room comes close to a thing on it.
 */
export function headAnchor(pet, state = poseFor(pet)) {
  const cat = model(pet);
  let head = '';
  draw(cat, weights(POSES.includes(state) ? state : 'idle'), {}, (key, name, value) => {
    if (key === 'head' && name === 'transform') head = value;
  });
  const [x, y, a, s] = head.match(/-?\d+(?:\.\d+)?/g).map(Number);
  const k = gearScale(cat);
  return { x: number(x * k), y: number(y * k), r: number(100 * s * k), a: number(a) };
}

// Pass a distinct prefix for each simultaneous instance (e.g. the preview grid).
// ---------- emotions: drawn over a base pose (tweak = change parts, face/head = extra shapes that move with the head) ----------
const hide = (a, ...keys) => { for (const k of keys) (a[k] ??= {}).visibility = 'hidden'; };
const showK = (a, ...keys) => { for (const k of keys) (a[k] ??= {}).visibility = 'visible'; };
const ears = (a, deg) => { for (const s of [-1, 1]) (a['ear' + s] ??= {}).transform = `rotate(${deg} -70 -43)`; };
const turnHead = (a, dx, rot) => {
  a.head.transform = a.head.transform.replace(/translate\(([-\d.]+) /, (m, x) => `translate(${+x + dx} `).replace(/rotate\(([-\d.]+)\)/, (m, r) => `rotate(${+r + rot})`);
};
const shut = (a, d) => { for (const i of [0, 1]) { hide(a, 'blink' + i); showK(a, 'lid' + i); a['crease' + i] = { d }; a['lashes' + i] = { d }; } };
const INK = '#1b1124';
// mouth area: muzzle centre ≈ (0, 40); eyes at (±46, 5)
const mouthO = (rx = 9, ry = 12) => `<ellipse cx="0" cy="52" rx="${rx}" ry="${ry}" fill="#391325" stroke="${INK}" stroke-width="3"/><ellipse cx="0" cy="${56 + ry / 4}" rx="${rx * .6}" ry="${ry * .35}" fill="#ff788b"/>`;
const frown = (w = 14, y = 52) => `<path d="M${-w} ${y + 6}Q0 ${y - 8} ${w} ${y + 6}" stroke="${INK}" stroke-width="4" fill="none"/>`;
const brows = (inner, outer, y = -44, w = 7, color = INK) => [-1, 1].map(s =>
  `<path d="M${s * 22} ${y + inner}L${s * 66} ${y + outer}" stroke="#fff3df" stroke-width="${w + 6}" stroke-linecap="round"/><path d="M${s * 22} ${y + inner}L${s * 66} ${y + outer}" stroke="${color}" stroke-width="${w}" stroke-linecap="round"/>`).join('');
const heart = (x, y, k, fill = '#ff4d79') => `<path transform="translate(${x} ${y}) scale(${k})" d="M0 18 C-26 2 -30 -18 -15 -24 C-7 -27 -2 -21 0 -15 C2 -21 7 -27 15 -24 C30 -18 26 2 0 18 Z" fill="${fill}" stroke="#b5174a" stroke-width="3"/>`;
const tearStream = (x) => `<path d="M${x - 10} 30Q${x - 16} 70 ${x - 6} 92Q${x + 8} 70 ${x + 2} 30Z" fill="#8cddff" stroke="#4577a4" stroke-width="2.5" opacity=".95"/><circle cx="${x - 5}" cy="70" r="3" fill="#fff"/>`;
const drop = (x, y, k = 1, fill = '#8cddff', stroke = '#4577a4') => `<path transform="translate(${x} ${y}) scale(${k})" d="M0 0Q-14 18 0 21Q14 18 0 0" fill="${fill}" stroke="${stroke}" stroke-width="2.5"/><circle transform="translate(${x} ${y}) scale(${k})" cx="-3" cy="13" r="3" fill="#fff"/>`;
// no <text>: the server draws without fonts
const bang = (x, y, k, rot = 0, fill = '#ff9f1c') => `<g transform="translate(${x} ${y}) rotate(${rot}) scale(${k})" fill="${fill}" stroke="#fff" stroke-width="2.5" paint-order="stroke"><path d="M-6 -34H6L4 4H-4Z"/><circle cy="16" r="6.5"/></g>`;
const zed = (x, y, k) => `<path transform="translate(${x} ${y}) scale(${k})" d="M-10 -10H10L-10 10H10" fill="none" stroke="#fff" stroke-width="11" stroke-linejoin="round"/><path transform="translate(${x} ${y}) scale(${k})" d="M-10 -10H10L-10 10H10" fill="none" stroke="#5d66b8" stroke-width="5" stroke-linejoin="round"/>`;
const vein = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})" stroke="#e8283f" stroke-width="7" fill="none" stroke-linecap="round">
  <path d="M-6 -18Q-4 -6 -18 -6M6 -18Q4 -6 18 -6M-6 18Q-4 6 -18 6M6 18Q4 6 18 6"/></g>`;
const blushK = (o = .9) => [-1, 1].map(s => `<ellipse cx="${s * 69}" cy="34" rx="28" ry="14" fill="#ff6f8a" opacity="${o}"/>`).join('');

export const EMOTIONS = {
  happy: { base: 'happy' },
  want: { base: 'want' },
  hungry: {
    base: 'hungry',
    face: () => drop(14, 62, .8, '#bfeaff', '#6aa6c9'),
    head: () => `<g transform="translate(78 -112)"><circle r="34" fill="#fff" stroke="#4b496b" stroke-width="3"/><circle cx="-30" cy="38" r="7" fill="#fff" stroke="#4b496b" stroke-width="2.5"/><circle cx="-40" cy="52" r="4" fill="#fff" stroke="#4b496b" stroke-width="2"/>
      <path d="M-20 0Q-4 -16 12 0Q-4 16 -20 0ZM12 0L24 -11V11Z" fill="#7cb9e8" stroke="#2f5d86" stroke-width="2.5"/><circle cx="-10" cy="-2" r="2.5" fill="#183048"/></g>`,
  },
  sad: {
    base: 'sad',
    tweak: (a) => { ears(a, -34); hide(a, 'tear', 'mouth'); },
    face: () => `${brows(-14, 4, -40, 6)}${tearStream(-46)}${tearStream(46)}${frown(15, 54)}`,
  },
  offended: {
    base: 'idle',
    tweak: (a) => { ears(a, -40); turnHead(a, 10, 12); shut(a, 'M-25 0Q0 -8 25 2'); hide(a, 'mouth', 'brow0', 'brow1'); },
    face: () => `${brows(6, -8, -30, 6)}<path d="M-12 58Q-4 50 4 56Q10 50 14 58" stroke="${INK}" stroke-width="4" fill="none"/><ellipse cx="-70" cy="44" rx="26" ry="16" fill="#ff8a8a" opacity=".55"/>`,
    head: () => `<g transform="translate(-112 -18)" fill="#e6e1ee" stroke="#8d86a3" stroke-width="2.5"><ellipse rx="16" ry="10"/><ellipse cx="-20" cy="6" rx="10" ry="7"/></g>`,
  },
  angry: {
    base: 'idle',
    tweak: (a) => { ears(a, -46); hide(a, 'mouth', 'brow0', 'brow1'); for (const i of [0, 1]) a['blink' + i].transform = 'translate(0 8) scale(1 .62)'; },
    face: () => `${brows(18, -10, -48, 10)}<path d="M-18 46H18V60Q0 54 -18 60Z" fill="#fff" stroke="${INK}" stroke-width="3.5"/><path d="M-9 46V58M0 46V56M9 46V58" stroke="${INK}" stroke-width="2"/><path d="M-21 46Q0 40 21 46" stroke="${INK}" stroke-width="4" fill="none"/>`,
    head: () => `${vein(84, -88, 1.7)}<path d="M-150 30q10 -12 0 -24M150 30q-10 -12 0 -24M-160 60q12 -10 2 -24" stroke="#ff7a7a" stroke-width="5" fill="none"/>`,
  },
  disgust: {
    base: 'idle',
    tweak: (a) => { ears(a, -22); turnHead(a, -6, -8); hide(a, 'mouth', 'brow0', 'brow1', 'blink0'); showK(a, 'lid0'); a.crease0 = { d: 'M-24 -8L14 4L-24 14' }; a.lashes0 = { d: 'M-24 -8L14 4L-24 14' }; a.blink1.transform = 'translate(0 6) scale(.9 .7)'; },
    face: () => `${brows(-6, 10, -40, 6)}<path d="M-16 50Q0 42 16 50" stroke="${INK}" stroke-width="4" fill="none"/><path d="M-6 49Q-8 74 4 76Q14 74 12 49Z" fill="#ff6f86" stroke="#b03b55" stroke-width="2.5"/><path d="M3 54V68" stroke="#b03b55" stroke-width="2"/>`,
    head: () => `<g stroke="#5fae3f" stroke-width="6" fill="none" stroke-linecap="round">
      <path d="M-140 -40q8 -10 0 -20q-8 -10 0 -20q8 -10 0 -20"/><path d="M-110 -70q8 -10 0 -20q-8 -10 0 -20"/><path d="M128 -46q8 -10 0 -20q-8 -10 0 -20q8 -10 0 -20"/></g>`,
  },
  surprised: {
    base: 'idle',
    tweak: (a) => { ears(a, 10); hide(a, 'mouth'); for (const i of [0, 1]) { a['blink' + i].transform = 'translate(0 -3) scale(1.14 1.14)'; a['pupil' + i] = { transform: 'scale(.55 .55)' }; a['brow' + i] = { transform: 'translate(0 -14)' }; } },
    face: () => mouthO(9, 12),
    head: () => `${bang(112, -100, 1.3, 12)}${bang(146, -66, .9, 22)}`,
  },
  sick: {
    base: 'sick',
    face: () => `<ellipse cx="0" cy="0" rx="130" ry="100" fill="#9fd18b" opacity=".28" clip-path="url(#@face)"/>`,
    head: () => `${drop(-96, -70, 1.3)}<g transform="translate(-4 -82) rotate(-6)"><rect x="-56" y="-12" width="112" height="24" rx="10" fill="#fff" stroke="#9aa3b5" stroke-width="2.5"/><path d="M-6 -6h12M0 -12v12" stroke="#f25262" stroke-width="4"/></g>`,
  },
  sleep: { base: 'sleep', head: () => `${zed(70, -78, .8)}${zed(102, -110, 1.1)}${zed(140, -150, 1.4)}` },
  love: {
    base: 'happy',
    tweak: (a) => { hide(a, 'blink0', 'blink1'); },
    face: () => `${heart(-46, 0, 1.45)}${heart(46, 0, 1.45)}${blushK(.75)}`,
    head: () => `${heart(-100, -110, .9, '#ff7aa2')}${heart(112, -90, .7, '#ff7aa2')}${heart(80, -140, .5, '#ff9cbc')}`,
  },
};

/** emo: one of EMOTIONS, drawn over the pose; may also come as pet.emotion. motion: a moment of the rig (draw()), e.g. { blink: 1 }. */
export function catSVG(pet, state = poseFor(pet), prefix = 'live', emo = pet.emotion ?? null, motion = {}) {
  const cat = model(pet);
  const { l, p, equipped, scale, cut } = cat;
  // Layers, back to front: clothes or costume, then the bag over them with its strap, the leash, and the
  // head with the collar under the chin, glasses and hat on top. Forelegs and sleeves stay in front of the bag.
  const back = cat.wardrobe ? '<g data-part="wdBack">'+piece(equipped,'back')+'</g>' : '';
  const E = emo ? EMOTIONS[emo] : null;
  if (E) state = E.base;
  const attrs = {};
  draw(cat, weights(state), motion, (key, name, value) => {
    (attrs[key] ??= {})[name] = value;
  });
  if (E?.tweak) E.tweak(attrs, p);
  const front = state === 'sleep';
  const ask = state === 'want' || state === 'wash'; // the begging or washing paw is raised in front of the chin
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-200 -340 400 370"
    stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">
    <defs>${paints(l,p)}
      <radialGradient id="@aura"><stop offset=".4" stop-color="#ffda55" stop-opacity=".8"/>
      <stop offset="1" stop-color="#ffeb77" stop-opacity="0"/></radialGradient>
    </defs>
    <g transform="scale(${number(gearScale(cat))})">
      ${accents(p)}
      <ellipse data-part="shadow" cy="-2" rx="110" ry="19" fill="url(#@shadow)"/>
      ${front ? '' : tail(l,p)}
      ${torso(l,p)}${cut ? '' : back}
      ${cut ? bib(p)+frontGear(equipped,'suit')+back+frontGear(equipped,'pack')+sleeve(cut,-1,'shoulder')+sleeve(cut,1,'shoulder') : ''}
      ${ask ? '' : leg(l,p,-1,cut)}${leg(l,p,1,cut)}${cut ? '' : bib(p)}
      ${cat.wardrobe ? frontGear(equipped,cut?'hook':'all') : ''}${face(l,p,equipped,cat.head)}
      ${ask ? leg(l,p,-1,cut) : ''}
      ${front ? tail(l,p) : ''}
      <ellipse class="cat-hit" data-part="target" fill="transparent" cy="-60" rx="73" ry="66"/>
    </g>
  </svg>`;
  return svg.replace('@EMOFACE@', E?.face ? E.face(p) : '').replace('@EMOHEAD@', E?.head ? E.head(p) : '')
    .replaceAll('@', 'cat-' + prefix.replace(/[^\w-]/g, '') + '-')
    .replace(/data-part="([^"]+)"/g, (match, key) => match + Object.entries(attrs[key] || {}).map(([n, v]) => ` ${n}="${v}"`).join(''));
}

/**
 * Her head and chest as a picture of their own, for the mini-games (public/games.js): this very drawing, in her hat, glasses
 * and collar; calm, or happy with her eyes shut in joy (^^, as pet.js's happy face had them). The frame is pet.js's head box
 * (catHeadSVG: radius 52 in -80…80 × -104…64) laid over her head, so a game draws her where the spare head was, and her chest
 * fades out under the chin. Whatever she feels in her room, she plays awake and calm; the tail by her cheek and a wise cat's
 * glow are left out (cropped, both would be blots).
 */
export function headPicture(pet, { happy = false, size = 320 } = {}) {
  const calm = { ...pet, sleeping: false, offended: false, surprised: false, want: null, emotion: null, health: 100, hunger: 100, mood: 90 };
  const { x, y, r } = headAnchor(calm, 'idle'); // one frame for both: happy, her head bobs up in it
  const k = r / 52, box = [x - 80 * k, y - 104 * k, 160 * k, 168 * k].map(number);
  const id = happy ? 'game-joy' : 'game'; // catSVG's own ids all start with cat-
  const fade = `<radialGradient id="${id}-fade" gradientUnits="userSpaceOnUse" cx="${x}" cy="${number(y - .35 * r)}" r="${number(1.55 * r)}">`
    + '<stop offset=".8" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>'
    + `<mask id="${id}-mask" maskUnits="userSpaceOnUse" x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}">`
    + `<rect x="${box[0]}" y="${box[1]}" width="${box[2]}" height="${box[3]}" fill="url(#${id}-fade)"/></mask>`;
  return standalone(catSVG(calm, happy ? 'happy' : 'idle', id, null, happy ? { blink: 1 } : {}))
    .replace(/<ellipse[^>]*aura\)"\/>/, '') // as on the «мяу» sticker (src/scene.js)
    .replace('data-part="tail"', 'data-part="tail" visibility="hidden"')
    .replace(/viewBox="[^"]*"/, `viewBox="${box.join(' ')}" width="${size}" height="${number(size * 1.05)}"`)
    .replace('</defs>', `${fade}</defs><g mask="url(#${id}-mask)">`)
    .replace(/<\/svg>$/, '</g></svg>');
}
// A picture of its own (an image, a canvas) has no page to take CSS variables from, such as the room's light: each takes its fallback.
const standalone = (svg) => svg.replace(/var\(--[\w-]+,\s*([^)]+)\)/g, '$1');

/**
 * One front paw in her colours: a mini-game puts two on the edge under her head (public/games.js). It rests, so no pads show.
 * side -1 is the paw on the left (a tortie's is ginger, as in her room), 1 the right. The paw stands on y = 0 of the frame.
 */
export function pawPicture(pet, side = 1, { size = 56 } = {}) {
  const { l, p } = model(pet);
  const s = side < 0 ? -1 : 1;
  return standalone(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-28 -33 56 38" width="${size}" height="${number(size * 38 / 56)}"
    stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><defs>${paints(l,p)}</defs>
    <g transform="scale(${s} 1)">${paw(p,s,false)}</g></svg>`).replaceAll('@', `cat-paw${s < 0 ? 'l' : 'r'}-`);
}

export function mountCat(host, pet, { onStroke, onError, prefix, onMove, onMoveEnd }) { // several cats on one page need different prefixes
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  let state = poseFor(pet), base = state;
  let emo = null;
  // A move of her own (cat-moves.js): the plan and how far into it she is. It takes over the pose
  // and carries the whole actor over the room: translate, rotate and scale about her paws.
  let move = null;
  const weight = weights(state);
  const motion = { t: 0, elapsed: 0, rub: .7, aimX: 0, aimY: 0 };
  let cat, parts, appearance;
  let frame, last, blinkAt = 2.6, twitchAt = 1.45;
  let pointer, stroked = false, paused = document.hidden, destroyed = false;
  let aimX = 0, aimY = 0, lastPoint = -10, lean = .7;

  function set(key, attr, value) {
    const el = parts[key];
    if (el.getAttribute(attr) !== value) el.setAttribute(attr, value);
  }
  function paint() {
    const tweak = EMOTIONS[emo]?.tweak;
    if (tweak) {
      // the emotion changes what the pose drew (ears, eyes…), every frame, before it reaches the page
      const a = {};
      draw(cat, weight, motion, (key, name, value) => { (a[key] ??= {})[name] = value; });
      tweak(a, cat.p);
      for (const [key, attrs] of Object.entries(a)) if (parts[key]) for (const [name, value] of Object.entries(attrs)) set(key, name, value);
    } else draw(cat, weight, motion, set);
    const before = weight.sleep > .72 ? parts.target : parts.body;
    if (parts.tail.nextElementSibling !== before) before.parentNode.insertBefore(parts.tail, before);
    // The palm and cuff can pass in front of the chin. The shoulder stays on the chest.
    const paw = weight.want + weight.wash > .5 ? parts.target : parts.leg1;
    if (parts['leg-1'].nextElementSibling !== paw) paw.parentNode.insertBefore(parts['leg-1'], paw);
  }

  function tick(now) {
    if (destroyed || paused || reduce.matches || document.hidden) return;
    // Cap redraws on high refresh screens. Advance only by visible time.
    if (last == null) last = now;
    if (now - last >= 1000/30 - 1) {
      const dt = Math.min(.07, (now-last)/1000);
      last = now;
      const ease = 1-Math.exp(-dt*8.4);
      for (const key of POSES) {
        const end = +(key === state);
        weight[key] = lerp(weight[key],end,ease);
        if (Math.abs(weight[key]-end) < .002) weight[key] = end;
      }
      motion.moving = true;
      motion.elapsed += dt;
      const t = motion.t += dt;
      const follow = t-lastPoint < 2.7, look = move?.frame?.look;
      motion.aimX = lerp(motion.aimX, follow ? aimX : look ? look[0] : 0, ease);
      motion.aimY = lerp(motion.aimY, follow ? aimY : look ? look[1] : 0, ease);
      motion.rub = lerp(motion.rub,lean,ease);
      if (t-blinkAt > .2) blinkAt = t+2.9+Math.random()*2.6;
      if (t-twitchAt > .32) twitchAt = t+3.3+Math.random()*3;
      motion.blink = sin(Math.PI*clamp((t-blinkAt)/.19))**1.2;
      const phase = Math.PI*clamp((t-twitchAt)/.29);
      motion.twitch = -16*sin(phase*2)*sin(phase);
      try {
        if (move) step(dt);
        paint();
      } catch (error) { onError(error); return; }
    }
    frame = requestAnimationFrame(tick);
  }

  // How tall she is from the paws to the top of the head, in the units of the SVG: rolling over turns round the middle.
  const tall = () => (185*cat.head + 95*cat.height)*gearScale(cat);
  function step(dt) {
    move.t += dt;
    const now = moveFrame(move.plan, move.t, tall());
    setState(now.pose);
    motion.dir = now.dir || motion.dir;
    move.frame = now;
    const style = rootStyle(now.root);
    for (const key of ['translate', 'rotate', 'scale']) if (host.style[key] !== style[key]) host.style[key] = style[key];
    onMove?.(now, move.plan.kind);
    if (now.done) finish();
  }
  function finish() {
    if (!move) return;
    const { kind } = move.plan;
    move = null;
    for (const key of ['translate', 'rotate', 'scale']) host.style[key] = '';
    setState(base);
    onMove?.(null, kind);
    onMoveEnd?.(kind);
  }
  function setState(next) {
    if (next === state) return;
    state = next;
    // Finish the current reach during the blend out of play. Rewinding it
    // made the wrist and the fabric snap on the first frame of a new action.
    if (!cat?.cut || weight.play < .01) motion.elapsed = 0;
  }

  function syncMotion() {
    cancelAnimationFrame(frame);
    last = null;
    if (destroyed || paused) return;
    if (reduce.matches) {
      finish();
      Object.assign(weight, weights(state));
      Object.assign(motion, { moving:false, blink:0, twitch:0, aimX:0, aimY:0 });
      paint();
    } else frame = requestAnimationFrame(tick);
  }
  function motionChanged() {
    try { syncMotion(); } catch (error) { onError(error); }
  }
  function update(next, pose, emotion = null) {
    if (EMOTIONS[emotion]) pose = EMOTIONS[emotion].base; else emotion = null;
    next = { ...next, emotion };
    emo = emotion;
    const key = JSON.stringify([next.look,next.breed,next.big,next.stage,next.branch,next.equipped,emotion]);
    base = pose;
    if (!move) setState(pose);
    if (appearance !== key) {
      appearance = key;
      cat = model(next);
      host.innerHTML = catSVG(next, state, prefix);
      parts = {};
      for (const el of host.querySelectorAll('[data-part]')) parts[el.dataset.part] = el;
      paint();
    }
    if (reduce.matches && !paused) syncMotion();
  }

  function down(e) {
    if (pointer || !e.isPrimary || e.button !== 0 || !e.target.classList.contains('cat-hit')) return;
    stroked = false;
    pointer = { id:e.pointerId, x:e.clientX, y:e.clientY };
    host.setPointerCapture?.(e.pointerId);
  }
  function point(e) {
    if (!e.isPrimary || (pointer && pointer.id !== e.pointerId)) return;
    const box = host.getBoundingClientRect();
    aimX = clamp((e.clientX-box.left)/box.width*4-2,-1,1);
    aimY = clamp((e.clientY-box.top)/box.height*4-1.8,-1,1);
    lastPoint = motion.t;
    if (!pointer) return;
    // Let vertical swipes scroll the app. A horizontal stroke consumes one
    // gesture even if the request finishes before the finger is lifted.
    const dx = Math.abs(e.clientX-pointer.x), dy = Math.abs(e.clientY-pointer.y);
    lean = clamp(aimX*1.4,-1,1);
    if (!stroked && dx >= 15 && dx > dy) {
      stroked = true;
      onStroke();
    }
  }
  function release(e) {
    if (pointer?.id === e.pointerId) pointer = null;
  }
  function suppressTap(e) {
    if (stroked && e.detail !== 0) e.stopImmediatePropagation();
  }
  const capture = { capture:true };
  const events = [
    [host,'pointerdown',down], [host,'pointermove',point], [host,'click',suppressTap],
    [host,'pointerup',release], [host,'pointercancel',release], [host,'lostpointercapture',release],
    [reduce,'change',motionChanged],
  ];
  function destroy() {
    destroyed = true;
    move = null;
    cancelAnimationFrame(frame);
    for (const [el,type,fn] of events) el.removeEventListener(type,fn,capture);
    host.replaceChildren();
  }
  try {
    update(pet,state);
    for (const [el,type,fn] of events) el.addEventListener(type,fn,capture);
    syncMotion();
  } catch (error) {
    destroy();
    throw error;
  }
  return {
    update, destroy,
    pause(value) {
      paused = value;
      if (paused) pointer = null;
      syncMotion();
    },
    /** Play a plan from cat-moves.js. False when motion is reduced: she stays where she is. */
    move(plan) {
      if (destroyed || reduce.matches) return false;
      move = { plan, t: 0, frame: null };
      return true;
    },
    /** Something needs her: she hurries home from wherever the move took her, then takes the room's pose. */
    stop() {
      if (!move || move.plan.kind === 'return') return;
      const at = move.frame?.root;
      if (!at || Math.abs(at.x) + Math.abs(at.y) + Math.abs(at.r) < 1) return finish();
      move = { plan: planReturn(move.frame), t: 0, frame: move.frame };
    },
    moving: () => !!move,
    /** Her height from the paws to the tips of the ears, in the units of the SVG. */
    height: () => tall() + 50*cat.head*gearScale(cat),
  };
}
