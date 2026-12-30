// The author's gift in a home (src/gifts.js): a wrapped box that wobbles over the game. A tap opens it: the lid flies off,
// confetti, and the cat comes out in the gifted outfit (кошки get two: both are shown, one after another, a chip picks one).
// «👗 Надеть» puts the picked one on, «Потом» closes. Whoever comes after the first opener sees it once, with who opened it.
// Without motion (prefers-reduced-motion): no wobble and no confetti, the box opens at once.
import { mountCat } from './cat-live.js';
import { g } from './shared.js';
import { atelierItem } from './wardrobe-v2/atelier.js';

const CSS = `
.gift-overlay { position: fixed; inset: 0; z-index: 90; display: flex; align-items: center; justify-content: center; padding: 16px 14px calc(16px + env(safe-area-inset-bottom));
  background: radial-gradient(120% 80% at 50% 30%, #3b2a6e 0%, #1d1541 55%, #120c2a 100%); color: #fff; animation: fadein .25s; overflow: hidden; }
.gift-overlay::before { content: ""; position: absolute; inset: 0; pointer-events: none; opacity: .75;
  background: radial-gradient(2px 2px at 12% 14%, #fff, transparent), radial-gradient(1.5px 1.5px at 30% 8%, #fffc, transparent), radial-gradient(2px 2px at 62% 12%, #fff, transparent),
  radial-gradient(1.5px 1.5px at 84% 20%, #fffb, transparent), radial-gradient(2px 2px at 92% 44%, #fff, transparent), radial-gradient(1.5px 1.5px at 6% 52%, #fffa, transparent),
  radial-gradient(1.5px 1.5px at 20% 78%, #fff9, transparent), radial-gradient(2px 2px at 76% 86%, #fffa, transparent); }
.gift-card { position: relative; width: 100%; max-width: 380px; display: flex; flex-direction: column; align-items: center; text-align: center; }
.gift-title { margin: 0; font-size: 24px; font-weight: 900; line-height: 1.15; letter-spacing: -.01em; }
.gift-sub { margin: 6px 0 0; min-height: 21px; font-size: 16px; font-weight: 700; color: #ffd98a; }
.gift-stage { position: relative; width: min(300px, 84vw); height: min(300px, 84vw, 46vh); margin: 10px 0 4px; }
.gift-box { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; border: 0; padding: 0; background: none; cursor: pointer; -webkit-tap-highlight-color: transparent; }
.gift-box svg { width: 78%; height: 78%; overflow: visible; transform-origin: 50% 88%; animation: gift-wobble 2.2s ease-in-out infinite; filter: drop-shadow(0 14px 18px #0007); }
.gift-box:focus-visible { outline: 3px solid #ffd98a; outline-offset: -6px; border-radius: 24px; }
.gift-lid, .gift-base { transition: transform .75s cubic-bezier(.2,.8,.25,1), opacity .6s; transform-box: fill-box; transform-origin: 50% 100%; }
.gift-cat { position: absolute; inset: -4% -6% 0; opacity: 0; transform: translateY(36px) scale(.55); transform-origin: 50% 100%; pointer-events: none; }
.gift-cat svg { width: 100%; height: 100%; display: block; }
.gift-glow { position: absolute; left: 50%; top: 56%; width: 92%; aspect-ratio: 1; translate: -50% -50%; border-radius: 50%; background: radial-gradient(#ffe7a3aa, #ffb34700 66%); opacity: 0; pointer-events: none; }
.gift-hint { margin: 2px 0 0; font-size: 15px; font-weight: 700; color: #d9cdfb; }
.gift-picks { display: flex; gap: 8px; justify-content: center; margin-top: 4px; }
.gift-picks button { min-height: 44px; padding: 8px 14px; border-radius: 14px; border: 2px solid #ffffff40; background: #ffffff14; color: #fff; font: inherit; font-size: 15px; font-weight: 800; }
.gift-picks button[aria-pressed=true] { border-color: #ffd98a; background: #ffd98a2e; color: #ffe7b0; }
.gift-actions { display: flex; gap: 10px; width: 100%; margin-top: 14px; }
.gift-actions .btn { flex: 1; min-height: 48px; }
.gift-actions .later { flex: 0 0 34%; background: #ffffff1f; color: #fff; box-shadow: 0 4px 0 #0005; }
.gift-x { position: absolute; z-index: 2; top: calc(10px + env(safe-area-inset-top)); right: 10px; width: 44px; height: 44px; border: 0; border-radius: 50%; background: #ffffff1f; color: #fff; font-size: 18px; }
.gift-overlay.open .gift-x { display: none; }
.gift-overlay.open .gift-box { pointer-events: none; }
.gift-overlay.open .gift-box svg { animation: none; }
.gift-overlay.open .gift-lid { transform: translate(46%, -150%) rotate(38deg); opacity: 0; }
.gift-overlay.open .gift-base { transform: translateY(18%) scale(.92); opacity: 0; transition-delay: .25s; }
.gift-overlay.open .gift-cat { opacity: 1; transform: none; transition: transform .7s .3s cubic-bezier(.2,1.3,.4,1), opacity .4s .3s; }
.gift-overlay.open .gift-glow { opacity: 1; transition: opacity .6s .2s; }
.gift-overlay.open .gift-picks, .gift-overlay.open .gift-actions, .gift-overlay.open .gift-title, .gift-overlay.open .gift-sub { animation: fadein .45s .55s both; }
.gift-bit { position: absolute; left: 50%; top: 52%; width: 9px; height: 15px; border-radius: 2px; background: var(--c); opacity: 0; pointer-events: none;
  animation: gift-burst 1.25s cubic-bezier(.15,.7,.3,1) forwards; animation-delay: var(--d); }
.gift-bit.star { width: auto; height: auto; background: none; font-size: 18px; }
@keyframes gift-wobble { 0%, 46%, 100% { transform: none } 52% { transform: rotate(-7deg) } 60% { transform: rotate(6deg) } 68% { transform: rotate(-4deg) } 76% { transform: rotate(3deg) } 84% { transform: rotate(-1deg) } }
@keyframes gift-burst { 0% { opacity: 1; transform: translate(-50%, -50%) } 100% { opacity: 0; transform: translate(calc(-50% + var(--x)), calc(-50% + var(--y))) rotate(var(--r)) } }
@media (prefers-reduced-motion: reduce) {
  .gift-overlay { animation: none; }
  .gift-box svg { animation: none; }
  .gift-lid, .gift-base, .gift-overlay.open .gift-cat, .gift-overlay.open .gift-glow { transition: none !important; }
  .gift-bit { display: none; }
  .gift-overlay.open .gift-picks, .gift-overlay.open .gift-actions, .gift-overlay.open .gift-title, .gift-overlay.open .gift-sub { animation: none; }
}`;

// a wrapped present: the box and the lid are separate, so the lid can fly off
const BOX = `<svg viewBox="0 0 200 200" aria-hidden="true">
  <ellipse cx="100" cy="188" rx="74" ry="9" fill="#0005"/>
  <g class="gift-base"><rect x="30" y="84" width="140" height="102" rx="10" fill="#e4334f" stroke="#7d1730" stroke-width="4"/>
    <path d="M30 104h140" stroke="#a81f3c" stroke-width="3" opacity=".5"/>
    <rect x="88" y="84" width="24" height="102" fill="#ffd34d" stroke="#b07a00" stroke-width="3"/>
    <path d="M44 118l7 7M150 140l7 7M60 160l6 6M134 108l6 6" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity=".55"/></g>
  <g class="gift-lid"><rect x="20" y="58" width="160" height="32" rx="9" fill="#ff5470" stroke="#7d1730" stroke-width="4"/>
    <rect x="86" y="58" width="28" height="32" fill="#ffd34d" stroke="#b07a00" stroke-width="3"/>
    <path d="M100 58C76 18 40 22 52 46C60 60 86 60 100 58ZM100 58C124 18 160 22 148 46C140 60 114 60 100 58Z" fill="#ffd34d" stroke="#b07a00" stroke-width="4" stroke-linejoin="round"/>
    <path d="M100 58c-8-16-24-26-36-22M100 58c8-16 24-26 36-22" stroke="#fff3b0" stroke-width="3" fill="none" stroke-linecap="round"/>
    <circle cx="100" cy="57" r="9" fill="#ffc21a" stroke="#b07a00" stroke-width="4"/></g>
</svg>`;
const COLORS = ['#ff5470', '#ffd34d', '#5ee4b0', '#64b5ff', '#c792ff', '#ffffff'];

let styled = false;
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

/**
 * Shows the gift over the game. gift: state.gift ({ items, opened, by }); pet: state.pet.
 * open(): POST /api/gift/open, resolves when the server has the box opened (rejects: the box stays closed, the toast says why).
 * wear(id): puts that set on. close(): the overlay is gone. Returns a function that removes it.
 */
export function showGift({ gift, pet, open, wear, close, toast = () => {}, sfx = () => {} }) {
  if (!styled) { const s = el('style'); s.id = 'gift-css'; s.textContent = CSS; document.head.append(s); styled = true; }
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const items = gift.items.filter((id) => atelierItem(id));
  const say = (t) => g(pet.gender, t);
  const root = el('div', 'gift-overlay');
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.setAttribute('aria-label', 'Подарок');
  const card = el('div', 'gift-card');
  const title = el('h2', 'gift-title', '🎁 Новогодний подарок');
  // the first opener is not known by gender: people's verbs are written «открыл(а)» as everywhere in the game
  const sub = el('p', 'gift-sub', gift.by ? `${gift.by} открыл(а) подарок` : say('Для {вашего кота|вашей кошечки}'));
  const stage = el('div', 'gift-stage');
  const glow = el('div', 'gift-glow');
  const catHost = el('div', 'gift-cat');
  const box = el('button', 'gift-box');
  box.type = 'button';
  box.innerHTML = BOX;
  box.setAttribute('aria-label', 'Открыть подарок');
  stage.append(glow, catHost, box);
  const hint = el('p', 'gift-hint', 'Нажмите на коробку');
  const picks = el('div', 'gift-picks');
  const actions = el('div', 'gift-actions');
  picks.hidden = true; actions.hidden = true;
  card.append(title, sub, stage, hint, picks, actions);
  const x = el('button', 'gift-x', '✕'); // not now: the box waits for the next visit
  x.type = 'button';
  x.setAttribute('aria-label', 'Закрыть');
  root.append(x, card);
  document.body.append(root);
  box.focus({ preventScroll: true });

  let live = null, shown = items[0], chosen = false, timer, calm, busy = false, gone = false;
  const dressed = (id) => ({ ...pet, sleeping: false, emotion: null, equipped: { ...pet.equipped, body: id } });
  function dress(id) {
    shown = id;
    for (const b of picks.children) b.setAttribute('aria-pressed', String(b.dataset.id === id));
    // a new outfit: surprised for a moment, then just pleased
    live?.update(dressed(id), 'happy', 'surprised');
    clearTimeout(calm);
    calm = setTimeout(() => { if (!gone) live?.update(dressed(shown), 'happy', null); }, 1500);
  }
  function confetti() {
    if (still) return;
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + Math.random() * .3, d = 110 + Math.random() * 90;
      const bit = el('i', i % 6 === 0 ? 'gift-bit star' : 'gift-bit', i % 6 === 0 ? '✨' : '');
      bit.style.cssText = `--c:${COLORS[i % COLORS.length]};--x:${Math.round(Math.cos(a) * d)}px;--y:${Math.round(Math.sin(a) * d - 40)}px;--r:${Math.round(Math.random() * 720 - 360)}deg;--d:${(Math.random() * .12).toFixed(2)}s`;
      stage.append(bit);
    }
  }
  function remove() {
    if (gone) return;
    gone = true;
    clearTimeout(timer); clearTimeout(calm);
    live?.destroy();
    root.remove();
  }
  function reveal(got) {
    const list = got?.items?.length ? got.items.filter((id) => atelierItem(id)) : items;
    shown = list[0];
    try {
      live = mountCat(catHost, dressed(shown), { prefix: 'gift', onStroke() {}, onError() {} });
      dress(shown);
    } catch (e) { console.warn('gift cat', e); }
    root.classList.add('open');
    sfx();
    confetti();
    title.textContent = list.map((id) => atelierItem(id).name).join(' и ');
    sub.textContent = gift.by ? `${gift.by} открыл(а) подарок` : say(list.length > 1 ? 'Два наряда для {кота|кошки}!' : 'Наряд для {кота|кошки}!');
    hint.hidden = true;
    if (list.length > 1) {
      for (const id of list) {
        const b = el('button', '', atelierItem(id).name);
        b.type = 'button'; b.dataset.id = id;
        b.onclick = () => { chosen = true; clearTimeout(timer); dress(id); };
        picks.append(b);
      }
      picks.hidden = false;
      dress(shown);
      // both outfits are shown: the second one after a moment, unless a chip was tapped
      if (!still) timer = setTimeout(() => { if (!chosen && !gone) dress(list[1]); }, 2200);
    }
    const wearBtn = el('button', 'btn', '👗 Надеть');
    wearBtn.type = 'button';
    const later = el('button', 'btn later', 'Потом');
    later.type = 'button';
    wearBtn.onclick = async () => {
      if (busy) return;
      busy = true; wearBtn.disabled = true;
      try { await wear(shown); remove(); close(); } catch (e) { toast(e.message); wearBtn.disabled = false; } finally { busy = false; }
    };
    later.onclick = () => { remove(); close(); };
    actions.append(wearBtn, later);
    actions.hidden = false;
    wearBtn.focus({ preventScroll: true });
  }
  x.onclick = () => { remove(); close(); };
  box.onclick = async () => {
    if (busy || root.classList.contains('open')) return;
    busy = true;
    try { reveal(await open()); } catch (e) { toast(e.message); } finally { busy = false; }
  };
  return remove;
}
