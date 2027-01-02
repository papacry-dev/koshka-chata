// «Похвастаться» (games), «Пригласить» and «Зайди погладить» (the exhibition) as a card the player sends: the chat's cat —
// head and chest, as on a «мяу» sticker — on the soft square of the box card (box-card.js), one line under it and one button.
// A bare link made Telegram draw its big preview («Кошка чата / Cat»); the owner asked for the minimum, like «Позвать».
// The words are made here from the game's own numbers and never taken from the player: the card goes out via the bot.
import { stickerSVG } from './scene.js';
import { renderRGBA } from './picture.js';
import { encodeGIF } from './gif.js';
import { boxGIF, boxFrameSVG, SIZE } from './box-card.js';
import { GAMES, g } from '../public/shared.js';
import { bragText, M3_FURS } from '../public/games.js';
import { catHeadSVG } from '../public/pet.js';

export { SIZE };

// ---------- what each game is about, for «Похвастаться» (the owner, 30.12): one prop on a 200 × 200 square, no <text> ----------
const fish = (x, y, rot, body, fin) => `<g transform="translate(${x} ${y}) rotate(${rot})">
  <path d="M24 0 L44 -15 L40 0 L44 15 Z" fill="${fin}" stroke="#1c4f7a" stroke-width="3" stroke-linejoin="round"/>
  <ellipse cx="0" cy="0" rx="30" ry="17" fill="${body}" stroke="#1c4f7a" stroke-width="3"/>
  <path d="M-2 -15 Q8 -26 16 -13" fill="${fin}" stroke="#1c4f7a" stroke-width="3" stroke-linejoin="round"/>
  <circle cx="-15" cy="-4" r="4.5" fill="#1c2b3a"/><circle cx="-16.5" cy="-5.5" r="1.6" fill="#fff"/></g>`;
const drop = (x, y) => `<path d="M${x} ${y} l-7 14" stroke="#74c0fc" stroke-width="5" stroke-linecap="round"/>`;
const paw = (x, y, s, fill) => `<g transform="translate(${x} ${y}) scale(${s})" fill="${fill}"><ellipse cx="0" cy="8" rx="17" ry="14"/>
  <circle cx="-19" cy="-10" r="8"/><circle cx="-7" cy="-21" r="8"/><circle cx="8" cy="-21" r="8"/><circle cx="20" cy="-10" r="8"/></g>`;
const cell = (x, y, fill, edge, size = 28) => `<rect x="${x}" y="${y}" width="${size}" height="${size}" rx="7" fill="${fill}" stroke="${edge}" stroke-width="4"/>`;
const card = (x, y, rot, face, edge, inner) => `<g transform="translate(${x} ${y}) rotate(${rot})">
  <rect x="-36" y="-50" width="72" height="100" rx="12" fill="${face}" stroke="${edge}" stroke-width="5"/>${inner}</g>`;

const PROPS = {
  // «Котики в ряд»: three of the board's own tiles in a row
  match3: () => [0, 1, 2].map((i) => {
    const f = M3_FURS[i], x = 8 + i * 64;
    // catHeadSVG numbers its ids on every call: fixed ones keep the card the same string (the GIF cache, the tests)
    const head = catHeadSVG({ look: f.look }, { size: 50, happy: true }).replace(/^<svg /, `<svg x="${x + 3}" y="72" `)
      .replace(/(id="|#)h\d+h/g, `$1m3t${i}h`);
    return `<rect x="${x}" y="70" width="56" height="60" rx="16" fill="${f.tile}" stroke="${f.ring}" stroke-width="4"/>${head}`;
  }).join(''),
  // «Рыбный дождь»: fish falling with the rain
  catch: () => `${drop(40, 30)}${drop(150, 22)}${drop(176, 120)}${drop(30, 150)}
    ${fish(78, 62, 50, '#74c0fc', '#4dabf7')}${fish(138, 104, 50, '#ffa94d', '#fd7e14')}${fish(70, 150, 50, '#69db7c', '#37b24d')}`,
  // «Лазерная точка»: the red dot that cannot be caught, and its beam
  laser: () => `<path d="M12 18 L112 116" stroke="#ff8787" stroke-width="6" stroke-linecap="round" opacity=".55"/>
    <circle cx="116" cy="120" r="54" fill="#ff6b6b" opacity=".16"/><circle cx="116" cy="120" r="34" fill="#ff6b6b" opacity=".32"/>
    <circle cx="116" cy="120" r="19" fill="#f03e3e"/><circle cx="110" cy="114" r="7" fill="#fff" opacity=".85"/>`,
  // «Прыжок на шкаф»: the cupboard and the jump up onto it
  power: () => `<rect x="96" y="58" width="86" height="118" rx="6" fill="#b87a49" stroke="#6d4426" stroke-width="5"/>
    <rect x="88" y="46" width="102" height="18" rx="5" fill="#a0673c" stroke="#6d4426" stroke-width="5"/>
    <path d="M139 68 V168" stroke="#6d4426" stroke-width="4"/><circle cx="131" cy="118" r="5" fill="#ffd43b"/><circle cx="147" cy="118" r="5" fill="#ffd43b"/>
    <path d="M20 180 Q30 40 120 40" fill="none" stroke="#f76707" stroke-width="6" stroke-dasharray="4 13" stroke-linecap="round"/>
    ${paw(139, 30, 0.55, '#f76707')}`,
  // «Охота на мышей»: the mouse
  mice: () => `<path d="M138 122 C170 132 176 92 196 100" fill="none" stroke="#e599a6" stroke-width="6" stroke-linecap="round"/>
    <path d="M30 130 Q44 70 100 74 Q146 78 144 130 Z" fill="#adb5bd" stroke="#6c757d" stroke-width="5" stroke-linejoin="round"/>
    <circle cx="62" cy="76" r="20" fill="#adb5bd" stroke="#6c757d" stroke-width="5"/><circle cx="62" cy="76" r="10" fill="#f8b4c4"/>
    <circle cx="46" cy="104" r="5" fill="#212529"/><circle cx="28" cy="122" r="6" fill="#e64980"/>
    <path d="M26 112 L2 104 M26 118 L2 120" stroke="#6c757d" stroke-width="3" stroke-linecap="round"/>`,
  // «Кошачья память»: a card face down and its pair face up
  memory: () => `${card(76, 104, -12, '#845ef7', '#5f3dc4', paw(0, 4, 0.9, '#e5dbff'))}
    ${card(130, 96, 10, '#fff', '#ced4da', '<path d="M0 22 C-30 4 -34 -20 -17 -27 C-8 -30 -2 -24 0 -17 C2 -24 8 -30 17 -27 C34 -20 30 4 0 22 Z" fill="#ff5d8f" stroke="#c2255c" stroke-width="4"/>')}`,
  // «Котопад»: a piece falling onto the pile
  tetris: () => `${[[74, 20], [106, 20], [138, 20], [106, 52]].map(([x, y]) => cell(x, y, '#ffa94d', '#d9480f')).join('')}
    <path d="M122 92 v14 m-8 -7 l8 8 l8 -8" fill="none" stroke="#d9480f" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity=".6"/>
    ${[[10, 148, '#74c0fc', '#1c7ed6'], [42, 148, '#74c0fc', '#1c7ed6'], [42, 116, '#69db7c', '#2f9e44'], [74, 148, '#69db7c', '#2f9e44'],
    [138, 148, '#b197fc', '#6741d9'], [170, 148, '#b197fc', '#6741d9'], [170, 116, '#b197fc', '#6741d9']].map(([x, y, f, e]) => cell(x, y, f, e)).join('')}`,
  // «Котики на пледе»: the checked plaid, a line of it full
  blocks: () => `<rect x="14" y="14" width="172" height="172" rx="18" fill="#ffe3e3" stroke="#e8590c" stroke-width="5"/>
    <path d="M14 71 H186 M14 129 H186 M71 14 V186 M129 14 V186" stroke="#ffa8a8" stroke-width="8" opacity=".8"/>
    ${[[24, 81], [81, 81], [138, 81], [24, 138]].map(([x, y]) => cell(x + 2, y + 2, '#ffd43b', '#e67700', 34)).join('')}`,
  // «Кошачий паровозик»: the little engine and its puff
  snake: () => `<circle cx="54" cy="34" r="14" fill="#dee2e6"/><circle cx="76" cy="22" r="10" fill="#e9ecef"/><circle cx="36" cy="18" r="8" fill="#f1f3f5"/>
    <rect x="40" y="56" width="22" height="34" rx="4" fill="#495057" stroke="#212529" stroke-width="5"/>
    <rect x="24" y="86" width="100" height="58" rx="14" fill="#ff6b6b" stroke="#c92a2a" stroke-width="5"/>
    <rect x="116" y="58" width="62" height="86" rx="10" fill="#ff8787" stroke="#c92a2a" stroke-width="5"/>
    <rect x="130" y="72" width="34" height="26" rx="6" fill="#d0ebff" stroke="#c92a2a" stroke-width="4"/>
    ${[52, 102, 154].map((x) => `<circle cx="${x}" cy="156" r="20" fill="#343a40"/><circle cx="${x}" cy="156" r="7" fill="#ced4da"/>`).join('')}`,
  // «Клубочки»: two balls of one colour and the thread between them
  yarn: () => `<path d="M52 56 H100 V144 H150" fill="none" stroke="#f06595" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
    ${[[50, 56], [150, 144]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="30" fill="#f783ac" stroke="#c2255c" stroke-width="5"/>
    <path d="M${x - 22} ${y - 8} Q${x} ${y + 14} ${x + 22} ${y - 10} M${x - 18} ${y + 14} Q${x + 2} ${y - 4} ${x + 20} ${y + 16}" fill="none" stroke="#c2255c" stroke-width="4" opacity=".55"/>`).join('')}`,
  // «Одной лапкой»: a figure of stars on the night, drawn in one golden line
  line: () => `<rect x="10" y="10" width="180" height="180" rx="40" fill="#1b2a62"/>
    <path d="M40 150 L62 52 L100 100 L140 44 L162 150 L100 100 Z" fill="none" stroke="#ffc95e" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
    ${[[40, 150], [62, 52], [100, 100], [140, 44], [162, 150]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="#fff3c8" stroke="#ffb54a" stroke-width="4"/>`).join('')}`,
};

// the part of the 200 × 200 square a prop takes, where it is not the whole square: the row of tiles is wide and low
const VIEW = { match3: [4, 66, 192, 68] };

/** The game's badge in the corner of the card: a white round plate with the prop. null: no such game. */
export function gameBadgeSVG(game, cx = 248, cy = 246, r = 68) {
  if (!GAMES[game] || !PROPS[game]) return null;
  const [vx, vy, vw, vh] = VIEW[game] || [0, 0, 200, 200];
  const w = vw === vh ? r * 1.56 : r * 1.78, h = (w * vh) / vw;
  return `<circle cx="${cx + 2}" cy="${cy + 4}" r="${r}" fill="#000" opacity=".12"/>
  <circle cx="${cx}" cy="${cy}" r="${r}" fill="#fff" stroke="#ffc9a3" stroke-width="5"/>
  <svg x="${(cx - w / 2).toFixed(1)}" y="${(cy - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" viewBox="${vx} ${vy} ${vw} ${vh}">${PROPS[game]()}</svg>`;
}

/** The picture as SVG. pet: petView(pet) of src/scene.js. game: «Похвастаться» puts that game's badge in the corner, and the cat
 *  sits a little smaller and to the left so the badge never hides the face. A kitten not adopted yet is in its box (its first frame). */
export function catCardSVG(pet, { game = null, pair = false } = {}) {
  const badge = game ? gameBadgeSVG(game) : null;
  const art = pet.status === 'egg'
    ? boxFrameSVG(pet.look, 0, { pair }).replace(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="\d+" height="\d+"/, `<svg x="${badge ? -22 : 0}" y="${badge ? -10 : 0}" width="${SIZE}" height="${SIZE}"`)
    : stickerSVG(pet, { kind: 'share' }).replace(/^<svg width="\d+" height="\d+"/, badge ? '<svg x="-4" y="30" width="266" height="266"' : '<svg x="16" y="22" width="288" height="288"');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs><radialGradient id="cardbg" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#fff7ec"/><stop offset="1" stop-color="#ffe1c2"/></radialGradient></defs>
  <rect width="${SIZE}" height="${SIZE}" fill="url(#cardbg)"/>
  ${art}
  ${badge || ''}
</svg>`;
}

const cache = new Map(); // svg → GIF: the same cat looks the same every time
/** The picture as a one-frame GIF (Telegram shows it the size of the box), or null without the renderer.
 *  A kitten not adopted yet is still in its box: the box of «Позвать», twitching, unless a game's badge goes on it. */
export async function cardGIF(pet, { pair = false, game = null } = {}) {
  if (pet.status === 'egg' && !game) return boxGIF(pet.look, { pair });
  const svg = catCardSVG(pet, { game, pair });
  if (cache.has(svg)) return cache.get(svg);
  const img = await renderRGBA(svg);
  if (!img) return null;
  const gif = encodeGIF([img.pixels], SIZE, SIZE, 100);
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  cache.set(svg, gif);
  return gif;
}

/**
 * The line and the button. kind: brag (a game result: { game, score, chatRank, chats, league } from game.bragFor),
 * care (come stroke our cat at the exhibition), fair (start a cat of your own and come to the exhibition). null: unknown.
 */
export function cardText(kind, { pet, title, brag, chatLink, gamesLink = chatLink, homeLink }) {
  // idea 28 (the owner, 1.01): a pair sends its score to friends, who have no place in the pair's home («Это чужой котёнок на
  // двоих»): the button takes them to their own cats. A group's friends are in the group: the button opens its «Игры»
  if (kind === 'brag') {
    return { caption: bragText(brag, brag.game, title), button: brag.league === 'pairs' ? { text: '🎮 Сыграть у себя', url: homeLink } : { text: '🎮 Сыграть', url: gamesLink } };
  }
  if (kind === 'care') {
    return { caption: g(pet.gender, `🐈 ${pet.name} на выставке! Зайди {его|её} погладить: чем больше нас, тем больше очков`), button: { text: '🤲 Погладить', url: chatLink } };
  }
  if (kind === 'fair') return { caption: '🐈 Заведи кошку своему чату и приходи на кошачью выставку!', button: { text: '🐈 Завести кошку', url: homeLink } };
  return null;
}
