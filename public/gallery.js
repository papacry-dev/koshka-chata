// Галерея-музей: портреты людей с наградами за заботу и картины кошки по возрастам.
// Нажал на рамку — она раскрывается во весь экран. Данные: GET /api/gallery, аватарки: GET /api/avatar.
import { catSVG } from './cat-live.js';
import { g } from './shared.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const date = (ts) => { const d = new Date(ts); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const STAGE_BG = ['#ffe6cf', '#ffe6cf', '#ffdbe8', '#dff1e4', '#e8e0ff'];
const AVA_BG = ['#ff7aa8', '#6aa8ff', '#ffb444', '#9b7bff', '#4cc38a', '#ff8a5c'];
const avatars = new Map(); // user_id -> data: URL | null (shared by every opening)
let seq = 0;

/** @param ctx {{ api, chat, pet, toast, haptic, share, tg }} */
export function openGallery(ctx) {
  const root = document.createElement('div');
  root.className = 'museum';
  document.body.append(root);
  document.body.classList.add('museum-open');
  let data = null, period = 'all';
  const pet = ctx.pet;
  const say = (html) => g(pet.gender, html);
  const close = () => { removeEventListener('resize', fit); root.remove(); document.body.classList.remove('museum-open'); ctx.tg?.BackButton?.offClick?.(onBack); ctx.tg?.BackButton?.hide?.(); };
  const onBack = () => (root.querySelector('.museum-zoom') ? root.querySelector('.museum-zoom').remove() : close());
  try { ctx.tg?.BackButton?.onClick(onBack); ctx.tg?.BackButton?.show(); } catch {}

  const cat = (stage, equipped, pose = 'idle') => catSVG({ ...pet, stage, equipped, branch: stage >= 2 ? pet.branch : null, want: null, sleeping: false }, pose, `gal${seq++}`);
  const face = (p, size) => {
    const src = avatars.get(p.user_id);
    const bg = AVA_BG[Math.abs(p.user_id) % AVA_BG.length];
    return `<div class="m-ava" data-ava="${p.user_id}" style="width:${size}px;height:${size}px;background:${bg};font-size:${Math.round(size * 0.42)}px">${src ? `<img src="${src}" alt="">` : esc([...p.name][0] || '?')}</div>`;
  };
  const lamp = '<i class="m-lamp"></i><i class="m-beam"></i>';
  const empty = (size) => `<div class="m-ava empty" style="width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px">?</div>`;
  const portrait = (p, big) => `<button class="m-frame${big ? ' big' : ''}"${p.user_id ? ` data-person="${p.user_id}"` : ''}>${lamp}
    <span class="m-gilt oval"><span class="m-in">${p.user_id ? face(p, big ? 60 : 46) : empty(big ? 60 : 46)}</span></span>
    <span class="m-plate"><b>${p.award.emoji} ${esc(p.award.title)}</b><span>${esc(p.award.line)}</span></span></button>`;
  const picture = (ph, i) => `<button class="m-frame" data-photo="${i}">${lamp}
    <span class="m-gilt"><span class="m-in m-ph" style="background:${STAGE_BG[ph.stage]}">${cat(ph.stage, ph.equipped)}</span></span>
    <span class="m-label"><b>${esc(ph.title)}</b><span>${date(ph.at)}</span></span></button>`;

  function speech() {
    const heart = data?.portraits[0]?.user_id ? data.portraits[0] : null;
    if (!data) return 'Сейчас всё покажу…';
    if (!heart) return period === 'week' ? 'На этой неделе обо мне ещё никто не заботился 😿' : 'Здесь будут портреты тех, кто обо мне заботится. Покормите, погладьте — и вы на стене!';
    const tail = data.photos.length > 1 ? ' А вон я совсем {малыш|малышка} 🐾' : '';
    return `Добро пожаловать в мой музей! В центре <b>${esc(heart.name)}</b>, сердце моего дома.${tail}`;
  }

  function draw() {
    const ps = data?.portraits || [];
    const wall = [ps[1], ps[0], ps[2]].filter(Boolean); // кормилец · сердце дома · почёсывания
    const photos = data?.photos || [];
    root.innerHTML = say(`<div class="m-wall"><div class="m-cornice"></div>
      <div class="m-top"><button class="m-back" data-x="close" aria-label="Назад">‹</button><div class="m-title"><small>галерея</small>${esc(pet.name)}</div></div>
      <div class="m-seg"><button class="${period === 'all' ? 'on' : ''}" data-period="all">Всё время</button><button class="${period === 'week' ? 'on' : ''}" data-period="week">Неделя</button></div>
      <div class="m-row m-people">${wall.map((p) => portrait(p, p === ps[0])).join('')}</div>
      <div class="m-row m-photos n${photos.length}">${photos.map(picture).join('')}</div>
      <div class="m-hint">${photos.length ? 'нажми на картину, чтобы рассмотреть' : ''}</div>
      <div class="m-wains">${'<i></i>'.repeat(4)}</div>
      <div class="m-floor"></div><div class="m-carpet"></div>
      <div class="m-post l"></div><div class="m-post r"></div>
      <div class="m-cat">${cat(pet.stage, pet.equipped, 'happy')}</div>
      <div class="m-bubble">${speech()}</div></div>`);
    root.querySelector('[data-x=close]').onclick = close;
    root.querySelectorAll('[data-period]').forEach((b) => { b.onclick = () => { if (b.dataset.period !== period) { period = b.dataset.period; ctx.haptic?.(); load(); } }; });
    root.querySelectorAll('[data-photo]').forEach((b) => { b.onclick = () => { ctx.haptic?.(); zoomPhoto(Number(b.dataset.photo)); }; });
    root.querySelectorAll('[data-person]').forEach((b) => { b.onclick = () => { ctx.haptic?.(); zoomPerson(Number(b.dataset.person)); }; });
    fit();
    loadFaces(wall.filter((p) => p.user_id));
  }

  // the hall is drawn 420×900 and scaled to the screen; the sides continue the wall and the floor
  function fit() {
    const w = root.querySelector('.m-wall');
    if (!w) return;
    const s = Math.min(innerWidth / 420, innerHeight / 900);
    const left = (innerWidth - 420 * s) / 2, top = (innerHeight - 900 * s) / 2;
    w.style.transform = `translate(${left}px, ${top}px) scale(${s})`;
    root.style.setProperty('--floor', `${top + 640 * s}px`);
    root.style.setProperty('--wains', `${top + 548 * s}px`);
  }
  addEventListener('resize', fit);

  function loadFaces(people) {
    for (const p of people) {
      if (avatars.has(p.user_id)) continue;
      avatars.set(p.user_id, null);
      ctx.api(`/api/avatar?chat=${ctx.chat}&user=${p.user_id}`).then(({ src }) => {
        if (!src) return;
        avatars.set(p.user_id, src);
        root.querySelectorAll(`[data-ava="${p.user_id}"]`).forEach((el) => { el.innerHTML = `<img src="${src}" alt="">`; });
      }).catch(() => avatars.delete(p.user_id));
    }
  }

  function zoom(html, bind) {
    root.querySelector('.museum-zoom')?.remove();
    const z = document.createElement('div');
    z.className = 'museum-zoom';
    z.innerHTML = say(`<button class="m-x" data-x="close" aria-label="Закрыть">✕</button>${html}`);
    root.append(z);
    z.querySelector('[data-x=close]').onclick = () => z.remove();
    z.onclick = (e) => { if (e.target === z) z.remove(); };
    bind?.(z);
  }

  function zoomPhoto(i) {
    const photos = data.photos;
    const ph = photos[i];
    const note = ph.stage === 1 ? 'первый день в чате' : 'день роста';
    zoom(`${photos.length > 1 ? `<button class="m-nav l" data-go="-1" aria-label="Раньше">‹</button><button class="m-nav r" data-go="1" aria-label="Позже">›</button>` : ''}
      <div class="m-bigf"><div class="m-pic" style="background:${STAGE_BG[ph.stage]}">${cat(ph.stage, ph.equipped)}</div></div>
      <div class="m-biglabel"><b>${esc(ph.title)}</b><span>${date(ph.at)} · ${note}</span></div>
      <button class="m-btn" data-x="share">↗ Поделиться</button>`, (z) => {
      z.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => zoomPhoto((i + Number(b.dataset.go) + photos.length) % photos.length); });
      z.querySelector('[data-x=share]').onclick = () => sharePhoto(ph);
    });
  }

  function zoomPerson(id) {
    const p = data.people.find((x) => x.user_id === id) || data.portraits.find((x) => x.user_id === id);
    if (!p) return;
    const counts = Object.entries(data.units).filter(([k]) => k !== 'heart' && p.counts?.[k]).map(([k, u]) => `<li><span>${u.emoji} ${esc(u.unit)}</span><b>${p.counts[k]}</b></li>`).join('');
    zoom(`<div class="m-bigf oval"><div class="m-pic">${face(p, 150)}</div></div>
      <div class="m-biglabel"><b>${esc(p.name)}</b>${(p.awards || []).map((a) => `<span>${a.emoji} ${esc(a.title)}</span>`).join('')}</div>
      ${counts ? `<ul class="m-counts">${counts}</ul>` : ''}`);
  }

  async function sharePhoto(ph) {
    const tg = ctx.tg;
    if (tg?.shareMessage && tg.isVersionAtLeast?.('8.0')) {
      try {
        const { id } = await ctx.api('/api/gallery/share', { chat: ctx.chat, stage: ph.stage });
        return tg.shareMessage(id, (sent) => { if (sent) ctx.toast('🖼 Картина отправлена'); });
      } catch (e) { console.warn('gallery share failed, falling back', e); }
    }
    ctx.share(`🖼 ${ph.title}, ${date(ph.at)}. Смотрите, как {вырос|выросла}!`);
  }

  async function load() {
    try { data = await ctx.api(`/api/gallery?chat=${ctx.chat}&period=${period}`); } catch (e) { ctx.toast(e.message); }
    draw();
  }
  draw();
  load();
}
