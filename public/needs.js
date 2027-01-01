// The rings under the room (Сытость … Здоровье) are buttons: a tap opens how to raise that need and what lowers it, with the care
// that raises it now (app.js handlers.need; the owner, 1.01: «можно было нажимать и узнавать, как это поправить»). The numbers are
// the game's own: test/need-hints.test.js holds them to src/game.js. Words about the cat carry {кот|кошка}: openSheet() opens them.
import { LIMITS, plural } from './shared.js';

/** The rings in their order: key in the cat's state, emoji, name (app.js petTab draws the same five). */
export const NEEDS = [['hunger', '🍗', 'Сытость'], ['mood', '😸', 'Настроение'], ['clean', '🚽', 'Лоток'], ['energy', '⚡', 'Энергия'], ['health', '❤️', 'Здоровье']];

/** src/game.js: 💊 gives `heal` to a cat below `healBelow`; hunger, mood or the litter below `sickBelow` takes health away, all three
 *  above `wellAbove` give back `regen` an hour. */
export const CARE_NUMBERS = { heal: 20, healBelow: 70, sickBelow: 15, wellAbove: 40, regen: 2 };

const times = (n) => `${n} ${plural(n, 'раз', 'раза', 'раз')}`;
const ringColor = (v) => (v > 60 ? 'var(--green)' : v > 30 ? 'var(--yellow)' : 'var(--red)'); // as the rings (needColor)
const up = (text) => `<p class="plus"><i aria-label="поднимает">+</i><span>${text}</span></p>`;
const down = (text) => `<p class="minus"><i aria-label="роняет">−</i><span>${text}</span></p>`;
const button = (todo, text, second) => `<button class="btn block${second ? ' secondary' : ''}" data-do="${todo}">${text}</button>`;
const note = (text) => `<p class="nh-note">${text}</p>`;

/** The sheet behind one ring. pet: the state's cat (sleeping, the needs); lim: my care left today (me.limits); pair: a home for two. */
export function needSheet(key, { pet, lim, pair }) {
  const [, emoji, name] = NEEDS.find(([k]) => k === key) || [];
  if (!name) return '';
  const v = Math.round(pet[key]);
  const { heal, healBelow, sickBelow, wellAbove, regen } = CARE_NUMBERS;
  const ill = down(`Ниже ${sickBelow} — {кот|кошка} начинает болеть`);
  const others = pair ? 'попроси половинку' : 'попроси других в чате';
  const spent = (kind) => note(`Твои ${times(LIMITS[kind])} на сегодня кончились — завтра снова`);
  let rows = [], todo = '';
  switch (key) {
    case 'hunger':
      rows = [up(`<b>Покормить</b> — ${times(LIMITS.feed)} в день у каждого. Корм бесплатный, вкусности из магазина сытнее`),
        down('Падает само, во сне медленнее'), ill];
      todo = pet.sleeping ? note('😴 Спит — покормишь, когда проснётся') : lim.feed ? button('act:feed', '🍗 Покормить') : spent('feed');
      break;
    case 'mood':
      rows = [up(`<b>Погладить</b> — ${times(LIMITS.pet)} в день, <b>поиграть</b> игрушкой — ${times(LIMITS.play)}`),
        up('<b>Мини-игры</b> и ответ на «мяу»'),
        down('Падает само, быстрее — когда {кот устал|кошка устала} или {обижен|обижена}'), ill];
      todo = (lim.pet ? button('act:pet', '🤲 Погладить') : '') + button('restGames', '🎮 Мини-игры', true);
      break;
    case 'clean':
      rows = [up('<b>Убрать лоток</b> — снова 100. Хватит раза в день'), down('Пачкается, когда {кот|кошка} в него ходит'), ill];
      todo = pet.clean > 85 ? note('✨ Сейчас чистый') : lim.litter ? button('act:litter', '🧹 Убрать лоток') : spent('litter');
      break;
    case 'energy':
      rows = [up('<b>Сон</b>: {кот|кошка} спит {сам|сама}, чаще ночью. С лежанкой высыпается быстрее'),
        down('Тратится, пока {кот|кошка} не спит, и на игры'), down('Без сил засыпает где угодно, а грустит быстрее')];
      todo = pet.sleeping ? note('😴 Сейчас спит — энергия возвращается') : '';
      break;
    case 'health':
      rows = [up(`<b>Лекарство: +${heal}</b>. Каждый даёт одно в день — ${others}`),
        up(`<b>Само: +${regen} в час</b>, пока сытость, настроение и лоток выше ${wellAbove}`),
        down(`Падает, когда сытость, настроение или лоток ниже ${sickBelow}`), down('На нуле {кот уйдёт|кошка уйдёт} к соседке')];
      todo = pet.health >= healBelow ? note(`Здоров{|а}: лекарство нужно, когда ниже ${healBelow}`)
        : lim.heal ? button('act:heal', '💊 Дать лекарство') : note(`Своё лекарство ты сегодня уже дал(а) — ${others}`);
      break;
  }
  return `<div class="need-sheet">
    <div class="nh-head"><span class="nh-ring" style="--fill:${v / 100}turn;--c:${ringColor(v)}" aria-hidden="true">${emoji}</span>
      <div><h3>${name}</h3><div class="nh-val"><b>${v}</b> из 100</div></div></div>
    <div class="nh-box">${rows.join('')}</div>
    ${todo ? `<div class="nh-do">${todo}</div>` : ''}
  </div>`;
}
