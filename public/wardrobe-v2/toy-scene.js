/**
 * Копировать как public/wardrobe-v2/toy-scene.js, рядом с папкой svg.
 * Клиентская отрисовка. Не выдаёт вещи, не пишет состояние и не вызывает API.
 *
 * room.js: импортировать mountToyScene из './wardrobe-v2/toy-scene.js'.
 * Внутри mountRoom после host.innerHTML = scene создать
 *   const floor = mountToyScene(host);
 *   let playedToy;
 * Третьим аргументом update(next, reaction, item) принимать выбранный id.
 * В существующем if (REACTIONS[reaction]) сохранить
 *   playedToy = reaction === 'play' ? item : undefined;
 * Не сбрасывать playedToy на обычных обновлениях без реакции.
 * В display() после host.dataset.mood = state вызывать
 *   floor.update(pet, state, playedToy);
 * В visibility() рядом с actor.pause — floor.pause(document.hidden).
 * В destroy() перед host.replaceChildren() — floor.destroy().
 *
 * app.js: только после успешного /api/act передавать из doAct
 *   render(kind, kind === 'play' ? item : undefined);
 * В render(reaction, item) передавать item в controller.update(st.pet, reaction, item).
 * При отложенном импорте комнаты одновременно с pending сохранить pendingItem,
 * передать его третьим аргументом в update и очистить оба значения.
 * Отдельный маршрут play: (game) => startGame(game) не менять.
 */

import { isNbToy, nbSrc } from '../wardrobe-nb/art.js';

// Виды движения для toy_01 … toy_50, по порядку. Игровые свойства остаются в ITEMS.
const actions = [
  'roll', 'swat', 'pounce', 'bounce', 'cuddle', 'bounce', 'chase', 'hide', 'pounce', 'roll',
  'cuddle', 'chase', 'puzzle', 'swat', 'hide', 'pounce', 'cuddle', 'puzzle', 'swat', 'bounce',
  'puzzle', 'chase', 'hide', 'swat', 'cuddle', 'puzzle', 'pounce', 'chase', 'roll', 'cuddle',
  'bounce', 'hide', 'chase', 'puzzle', 'swat', 'pounce', 'cuddle', 'roll', 'hide', 'bounce',
  'puzzle', 'pounce', 'swat', 'chase', 'roll', 'swat', 'cuddle', 'bounce', 'puzzle', 'hide',
];

const nbActions = ['swat', 'bounce', 'cuddle', 'pounce', 'chase']; // nb_toy_01 … nb_toy_50, по кругу

const transforms = {
  roll:    ['rotate(0deg)', 'rotate(-72deg)', 'rotate(0deg)'],
  bounce:  ['translateY(0)', 'translateY(-25%)', 'translateY(0)', 'translateY(-10%)', 'translateY(0)'],
  chase:   ['translateX(0)', 'translateX(8%)', 'translateX(-12%)', 'translateX(0)'],
  pounce:  ['translateY(0) rotate(0deg)', 'translateY(-12%) rotate(9deg)', 'translateY(0) rotate(-5deg)', 'translateY(0) rotate(0deg)'],
  cuddle:  ['rotate(0deg)', 'rotate(-9deg)', 'rotate(4deg)', 'rotate(0deg)'],
  puzzle:  ['rotate(0deg)', 'rotate(5deg)', 'rotate(-4deg)', 'rotate(0deg)'],
  swat:    ['rotate(0deg)', 'rotate(16deg)', 'rotate(-12deg)', 'rotate(0deg)'],
  hide:    ['scaleY(1)', 'scaleY(.92)', 'scaleY(1)'],
};

function valid(id) {
  return isNbToy(id) || typeof id === 'string' && /^toy_(?:0[1-9]|[1-4][0-9]|50)$/.test(id);
}

function owned(toys, id) {
  if (!valid(id) || !Object.hasOwn(toys, id)) return false;
  const uses = toys[id];
  return uses === -1 || (Number.isInteger(uses) && uses > 0);
}

// При последнем использовании сервер уже удалил ключ из pet.toys.
// До конца подтверждённой реакции показываем именно использованную вещь.
export function floorToyId(pet, pose, playedId) {
  if (!pet || (pet.status && pet.status !== 'alive')) return null;
  if (pose === 'play' && !pet.sleeping && playedId != null) {
    return valid(playedId) ? playedId : null; // paper и старые предметы сохраняют клубок.
  }
  const toys = pet.toys || {};
  if (owned(toys, pet.activeToy)) return pet.activeToy;
  return Object.keys(toys).find(id => owned(toys, id)) || null;
}

export function mountToyScene(host) {
  // Штатная кнопка справа у лап. room.css подвигает её к правой лапе
  // при игре, прячет за лотком и учитывает пропорции сцены и рост кошки.
  // Не трогаем .live-actor и .room-gear, их содержимое заменяет рендер.
  const svg = host.querySelector('.prop.yarn[data-a="act"][data-v="play"] > svg');
  const original = svg ? Array.from(svg.querySelectorAll('.roll, #room-thread, [href="#room-thread"]')) : [];
  const idle = () => {};
  if (!svg || !svg.querySelector('.roll')) return { update: idle, pause: idle, destroy: idle };
  const display = original.map(el => el.style.display);
  const doc = host.ownerDocument;
  const reduced = doc.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
  let id = null;
  let image = null;
  let motion = null;
  let ready = false;
  let playing = false;
  let paused = doc.hidden;
  let destroyed = false;

  function stop() {
    motion?.cancel();
    motion = null;
  }

  function sync() {
    if (!ready || !playing || reduced?.matches || !image?.animate) return stop();
    if (paused) {
      motion?.pause();
      return;
    }
    if (motion) {
      if (motion.playState === 'paused') motion.play();
      return;
    }
    // 1,34 с — тот же период, что у reach в cat-live.js и room-nudge в room.css.
    // Саму длительность игры задаёт уже существующий REACTIONS.play.
    const action = isNbToy(id) ? nbActions[(Number(id.slice(-2)) - 1) % nbActions.length] : actions[Number(id.slice(4)) - 1];
    image.style.transformOrigin = action === 'roll' ? '50% 52%' : '50% 90%';
    try {
      motion = image.animate(transforms[action].map(transform => ({ transform })), {
        duration: 1340, iterations: Infinity, easing: 'ease-in-out',
      });
    } catch {
      // В старых WebView SVG может не поддерживать Web Animations.
      // Само изображение продолжит двигаться вместе со штатной кнопкой.
    }
  }

  function clear() {
    stop();
    if (image) {
      image.onload = image.onerror = null;
      image.remove();
    }
    image = null;
    ready = false;
    original.forEach((el, i) => { el.style.display = display[i]; });
  }

  function update(pet, pose, playedId) {
    if (destroyed) return;
    playing = pose === 'play' && !pet?.sleeping;
    const next = floorToyId(pet, pose, playedId);
    if (id === next) return sync();
    clear();
    id = next;
    if (!id) return;

    const node = doc.createElementNS('http://www.w3.org/2000/svg', 'image');
    image = node;
    // .yarn > svg имеет viewBox="-42 -42 84 84" и тень cy=29.
    // У картинок игрушек пол на y≈184 из 200. -43 + 78 × .92 ≈ 29.
    for (const [attr, value] of Object.entries({
      x: -39, y: -43, width: 78, height: 78, preserveAspectRatio: 'xMidYMid meet',
      'aria-hidden': 'true', 'pointer-events': 'none', focusable: 'false',
    })) node.setAttribute(attr, String(value));
    node.style.transformBox = 'fill-box';
    node.style.opacity = '0';
    node.onload = () => {
      if (destroyed || image !== node) return;
      original.forEach(el => { el.style.display = 'none'; });
      ready = true;
      node.style.opacity = '1';
      sync();
    };
    node.onerror = () => {
      if (image === node) clear(); // До смены выбора оставляем исходный клубок.
    };
    svg.appendChild(node);
    node.setAttribute('href', isNbToy(id) ? nbSrc(id) : new URL('./svg/toys/' + id + '.svg', import.meta.url).href);
  }

  function pause(value) {
    if (destroyed) return;
    paused = Boolean(value);
    sync();
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    reduced?.removeEventListener?.('change', sync);
    clear();
  }

  reduced?.addEventListener?.('change', sync);
  return { update, pause, destroy };
}
