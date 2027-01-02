// «🎮 Монетки за игры» in the shop under the list (designer 31.12, idea 21, second pass of the shop): the coins come mostly from
// the mini-games, so the shop shows them right there. A tile per game starts it at once (data-a="play", the result opens over
// the shop), the coin steps are the result sheet's (games.js coinLadder: the same numbers, a playful cat +50%), the dots say how
// many games with a reward are left. «ещё 15» on a price scrolls here: the step that is enough is outlined, under it
// «ещё 15 🪙 — игра на 600 очков». Nothing here changes a number: it only shows GAME_COIN_STEPS, GAMES.scale and the day's games.
import { PLAY_GAMES, REWARDED_GAMES_PER_DAY, plural } from './shared.js';
import { coinLadder, rewardDots } from './games.js';

const points = (n) => `${n.toLocaleString('ru-RU')} ${plural(n, 'очко', 'очка', 'очков')}`;

/** What a short `need` of coins takes: the first step that pays that much, or a few games on the top one. */
export function coinsNeed(need, steps) {
  const at = steps.findIndex((s) => s.coins >= need);
  if (at >= 0) return { at, text: `ещё ${need} 🪙 — игра на ${points(steps[at].score)}` };
  const top = steps.length - 1, n = Math.ceil(need / steps[top].coins);
  return { at: top, text: `ещё ${need} 🪙 — ${n} ${plural(n, 'игра', 'игры', 'игр')} на ${points(steps[top].score)}` };
}

/** Games whose points are of another size (GAMES.scale): «в 🙀 🧩 очки ×5 · в ⭐ ×3», so the steps read right for them too. */
export function scaleNote(games = PLAY_GAMES) {
  const by = new Map();
  for (const x of Object.values(games)) if (x.scale > 1) by.set(x.scale, [...(by.get(x.scale) || []), x.emoji]);
  return [...by].sort(([a], [b]) => b - a).map(([k, em], i) => `в ${em.join(' ')} ${i ? '' : 'очки '}×${k}`).join(' · ');
}

/**
 * The card. left: games with a reward left today (me.limits.games); pair: a home for two («общие на двоих»); mult: the cat's
 * coin multiplier (a playful cat); need: coins short for the thing whose «ещё N» was tapped, or 0.
 */
export function shopEarn({ left = 0, pair = false, mult = 1, need = 0, days = Infinity } = {}) {
  const { steps } = coinLadder(-1, mult);
  const want = need > 0 ? coinsNeed(need, steps) : null;
  const tile = ([k, x]) => `<button class="cg-tile" data-a="play" data-v="${k}" aria-label="${x.name}"><span class="game-tile" aria-hidden="true">${x.emoji}</span><small>${x.short || x.name}</small></button>`;
  const step = (s, i) => `<span${want && i === want.at ? ' class="next"' : ''}><b>🪙 ${s.coins}</b>${s.score}+</span>`;
  const note = scaleNote();
  return `<div class="card cat-games shop-earn" id="shopEarn">`
    + `<div class="cg-head"><h3>🎮 Монетки за игры</h3><span class="se-who">🪙 общие ${pair ? 'на двоих' : 'для чата'}</span></div>`
    + `<div class="cg-tiles">${Object.entries(PLAY_GAMES).filter(([, x]) => days >= x.day).map(tile).join('')}</div>`
    + `<div class="coin-steps se-steps${left > 0 ? '' : ' off'}">${steps.map(step).join('')}</div>`
    + (note ? `<p class="se-scale">${note}</p>` : '')
    + (want ? `<p class="se-need">${want.text}</p>` : '')
    + `<div class="cg-foot">${rewardDots(left)}<span>${left > 0 ? `с наградой ещё ${left} из ${REWARDED_GAMES_PER_DAY}` : 'награды завтра · 🏆 очки в турнир'}</span></div></div>`;
}
