// «Похвастаться» (games), «Пригласить» and «Зайди погладить» (the exhibition) as a card the player sends: the chat's cat —
// head and chest, as on a «мяу» sticker — on the soft square of the box card (box-card.js), one line under it and one button.
// A bare link made Telegram draw its big preview («Кошка чата / Cat»); the owner asked for the minimum, like «Позвать».
// The words are made here from the game's own numbers and never taken from the player: the card goes out via the bot.
import { stickerSVG } from './scene.js';
import { renderRGBA } from './picture.js';
import { encodeGIF } from './gif.js';
import { boxGIF, SIZE } from './box-card.js';
import { g } from '../public/shared.js';
import { bragText } from '../public/games.js';

export { SIZE };

/** The picture as SVG. pet: petView(pet) of src/scene.js. */
export function catCardSVG(pet) {
  const cat = stickerSVG(pet, { kind: 'share' }).replace(/^<svg width="\d+" height="\d+"/, '<svg x="16" y="22" width="288" height="288"');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
  <defs><radialGradient id="cardbg" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="#fff7ec"/><stop offset="1" stop-color="#ffe1c2"/></radialGradient></defs>
  <rect width="${SIZE}" height="${SIZE}" fill="url(#cardbg)"/>
  ${cat}
</svg>`;
}

const cache = new Map(); // svg → GIF: the same cat looks the same every time
/** The picture as a one-frame GIF (Telegram shows it the size of the box), or null without the renderer.
 *  A kitten not adopted yet is still in its box: the box of «Позвать». */
export async function cardGIF(pet, { pair = false } = {}) {
  if (pet.status === 'egg') return boxGIF(pet.look, { pair });
  const svg = catCardSVG(pet);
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
export function cardText(kind, { pet, title, brag, chatLink, homeLink }) {
  if (kind === 'brag') return { caption: bragText(brag, brag.game, title), button: { text: '🎮 Сыграть', url: chatLink } };
  if (kind === 'care') {
    return { caption: g(pet.gender, `🐈 ${pet.name} на выставке! Зайди {его|её} погладить: чем больше нас, тем больше очков`), button: { text: '🤲 Погладить', url: chatLink } };
  }
  if (kind === 'fair') return { caption: '🐈 Заведи кошку своему чату и приходи на кошачью выставку!', button: { text: '🐈 Завести кошку', url: homeLink } };
  return null;
}
