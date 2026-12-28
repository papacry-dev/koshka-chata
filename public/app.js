import { petSVG } from './pet.js';
import { catSVG, poseFor, emotionFor } from './cat-live.js';
import { runGame } from './games.js';
import { createClicker, clickHud, clickRow } from './clicker.js';
import { catSfx, sound } from './sfx.js';
import {
  LOOK, LOOK_LABELS, randomLook, randomName, randomGender, g, MOVE, ITEMS, SHOP_TABS, RARITY, TRAITS, WANTS, LIMITS, STAGES, HABITS, BRANCHES, GAMES, GROW_DAYS, breedInfo, FAIR_CATEGORIES, FAIR_WEIGHTS, REWARDED_GAMES_PER_DAY,
} from './shared.js';
import { V3_TOYS } from './wardrobe-v2/toys.js';
import { SECTIONS, SECTION_MODELS, SLOT_FRAMES, PRICES, COLORS_PER_MODEL, WARDROBE, wardrobeId, wardrobeSVG } from './wardrobe.js';

const tg = window.Telegram?.WebApp;
const qs = new URLSearchParams(location.search);
const DEV = qs.has('dev');
const PAIRS = true; // «котёнок на двоих»: дом-пара по приглашению, «мяу» обоим в личку
const initData = tg?.initData || '';
const $app = document.getElementById('app');

const S = { me: null, chat: null, state: null, tab: 'pet', shopTab: 'food', wSec: 'classic', wModel: null, wColor: 1, tour: null, fair: null, pair: null, ctor: null, busy: false };

// ------------------------------------------------------------------ helpers
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const haptic = (t = 'light') => { try { tg?.HapticFeedback?.impactOccurred(t); } catch {} };
const hapticN = (t) => { try { tg?.HapticFeedback?.notificationOccurred(t); } catch {} };
const MONTHS_GEN = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];

function ago(ts) {
  const s = Math.max(0, (Date.now() - ts) / 1000);
  if (s < 60) return 'только что';
  if (s < 3600) return `${Math.floor(s / 60)} мин назад`;
  if (s < 86400) return `${Math.floor(s / 3600)} ч назад`;
  return `${Math.floor(s / 86400)} дн назад`;
}
function fmtLeft(ms) {
  const m = Math.max(0, Math.floor(ms / 60000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mm = m % 60;
  return d ? `${d}д ${h}ч` : h ? `${h}ч ${mm}м` : `${mm} мин`;
}
function toast(text) {
  const t = document.getElementById('toast');
  t.textContent = g(S.state?.pet?.gender, text);
  t.classList.add('show');
  clearTimeout(toast.tm);
  toast.tm = setTimeout(() => t.classList.remove('show'), 2600);
}

async function api(path, body) {
  const headers = { 'content-type': 'application/json' };
  if (initData) headers.authorization = `tma ${initData}`;
  else if (DEV) {
    const uid = qs.get('uid') || '1';
    headers['x-dev-user'] = `${uid}:${encodeURIComponent(qs.get('name') || `Игрок ${uid}`)}`;
  }
  const res = await fetch(path, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined, keepalive: path === '/api/tap' });
  const data = await res.json().catch(() => ({ error: 'Сеть недоступна' }));
  if (!res.ok) { const e = new Error(data.error || 'Ошибка'); e.status = res.status; throw e; }
  return data;
}

async function guarded(fn) {
  if (S.busy) return;
  S.busy = true;
  try { await fn(); } catch (e) { hapticN('error'); toast(e.message); } finally { S.busy = false; }
}

function share(text) {
  const link = S.state?.link;
  if (!link) { toast('Ссылка появится, когда бот запущен'); return; }
  const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;
  if (tg?.openTelegramLink) tg.openTelegramLink(url); else window.open(url, '_blank');
}

// A still picture of a cat outside its room. The box with a kitten is still drawn by pet.js.
let pics = 0;
function catPic(pet, { size = 200, ...opts } = {}) {
  if (pet.status === 'egg' || pet.stage === 0) return petSVG(pet, { size, ...opts });
  const full = { health: 100, hunger: 100, mood: 60, ...pet };
  const svg = catSVG({ health: 100, hunger: 100, ...pet }, poseFor(full), `pic${++pics}`, emotionFor(full));
  return svg.replace('<svg ', `<svg class="pet" width="${Math.round(size * 1.14)}" height="${Math.round(size * 1.055)}" `);
}

function floatFx(text, color = '#ff4d8d') {
  const wrap = document.querySelector('.pet-stage');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'float-fx';
  el.style.color = color;
  el.style.marginLeft = `${Math.round(Math.random() * 120 - 60)}px`;
  el.textContent = text;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}
function poke() {
  const w = document.querySelector('.pet-wrap');
  if (!w) return;
  w.classList.remove('poke'); void w.offsetWidth; w.classList.add('poke');
}

let clearWardrobePreview;
function openSheet(html, bind) {
  clearWardrobePreview?.();
  clearWardrobePreview = undefined;
  const sheet = document.getElementById('sheet');
  sheet.querySelector('.sheet-body').innerHTML = g(S.state?.pet?.gender, html);
  sheet.classList.remove('hidden');
  sheet.querySelector('.sheet-bg').onclick = closeSheet;
  bind?.(sheet.querySelector('.sheet-body'));
}
function closeSheet() {
  clearWardrobePreview?.();
  clearWardrobePreview = undefined;
  document.getElementById('sheet').classList.add('hidden');
}

const petData = (p) => ({ ...p, sleeping: p.sleeping, want: p.want?.kind || null });
const bar = (v, color) => `<div class="bar"><i style="width:${Math.max(2, Math.round(v))}%;background:${color}"></i></div>`;
const needColor = (v) => (v > 60 ? 'var(--green)' : v > 30 ? 'var(--yellow)' : 'var(--red)');

// ------------------------------------------------------------------ boot
/** The header matches the dark loading picture first, the light game later. */
function chrome(color) { try { tg?.setHeaderColor(color); tg?.setBackgroundColor(color); } catch {} }
async function boot() {
  if (tg) {
    tg.ready(); tg.expand();
    chrome('#230c1c');
    try { tg.disableVerticalSwipes?.(); } catch {}
  }
  if (!initData && !DEV) {
    window.bootScreen('Открой игру из Telegram');
    return;
  }
  try {
    S.me = await api(`/api/me${DEV && qs.get('invite') ? `?invite=${encodeURIComponent(qs.get('invite'))}` : ''}`);
    if (PAIRS && S.me.invite && !S.me.invite.mine) { $app.innerHTML = inviteScreen(); bind(); return; }
    if (S.me.invite?.mine) { S.chat = S.me.invite.chat; await loadState(); return; }
    if (PAIRS && (S.me.goPair || (DEV && qs.get('go') === 'pair'))) { history.replaceState(null, '', location.pathname); return handlers.createPair(); }
    const fromUrl = Number(qs.get('chat')) || null;
    const last = Number(localStorage.getItem('chat')) || null;
    S.chat = fromUrl || S.me.startChat || (S.me.chats.find((c) => c.chat_id === last) ? last : null) || (S.me.chats.length === 1 ? S.me.chats[0].chat_id : null);
    if (S.chat) await loadState(); else render();
  } catch (e) {
    window.bootScreen(e instanceof TypeError ? 'Нет связи с кошкой' : e.message, 'retry');
  } finally {
    if (!document.querySelector('.boot')) chrome('#fff7ec');
  }
  setInterval(() => { if (!document.hidden && S.chat && S.tab === 'pet' && !S.busy && !document.querySelector('.game-overlay')) loadState().catch(() => {}); }, 30000);
}

async function loadState() {
  S.state = await api(`/api/state?chat=${S.chat}`);
  localStorage.setItem('chat', S.chat);
  render();
}

// ------------------------------------------------------------------ render dispatcher (keeps scroll positions)
let liveRoom;
let taps = 0, tapAt = 0;
const clicker = createClicker({
  api, toast, haptic, hapticN, openSheet,
  chat: () => S.chat, state: () => S.state, reload: () => loadState(),
  onGold: () => catSfx.coin(),
});

function startRoom(host, pet) {
  const room = liveRoom = { host, id: pet.id };
  function fallback(error) {
    if (room !== liveRoom) return;
    console.warn('Не удалось отрисовать комнату', error);
    room.controller?.destroy();
    room.controller = null;
    room.failed = true;
    host.classList.remove('ready');
    showStaticCat(host, S.state.pet);
    bind(host);
  }
  room.fallback = fallback;
  import('./room.js').then(({ mountRoom }) => {
    // The player can leave the tab while the module is loading.
    if (room !== liveRoom) return;
    room.controller = mountRoom(host, S.state.pet, {
      onError: fallback,
      onStroke() {
        if (room !== liveRoom || S.busy || !(S.state.me.limits.pet > 0)) return;
        doAct('pet');
      },
    });
    if (room.pending) {
      room.controller.update(S.state.pet, room.pending, room.pendingItem);
      room.pendingItem = undefined;
      room.pending = null;
    }
    host.classList.add('ready');
    bind(host);
  }).catch(fallback);
}

function showStaticCat(host, pet) {
  host.innerHTML = `<button class="pet-wrap" data-a="poke" aria-label="Коснуться питомца">${petSVG(petData(pet), { size: 210, animate: false })}</button>`;
}

function render(reaction, playedItem) {
  const keep = {};
  document.querySelectorAll('[data-keep]').forEach((el) => { keep[el.dataset.keep] = el.scrollLeft; });
  const y = window.scrollY;
  const st = S.state;
  let html;
  if (!S.chat) html = chatsScreen();
  else if (!st.pet) html = boxScreen();
  else if (st.pet.status === 'egg') html = S.ctor ? customScreen() : eggScreen();
  else html = mainScreen();
  if (DEV && S.chat) html += `<button class="dev-fab" data-a="devPanel">🧪</button>`;
  html = st?.pet ? g(st.pet.gender, html) : html;
  if (liveRoom && S.chat && S.tab === 'pet' && st?.pet?.status === 'alive' && liveRoom.id === st.pet.id) {
    // Keep the room connected, including pointer capture and the animation clock.
    const next = document.createElement('template');
    next.innerHTML = html;
    for (const selector of ['.topbar', '.room-identity', '.click-hud', '.pet-panel']) {
      $app.querySelector(selector).replaceWith(next.content.querySelector(selector));
    }
    try {
      if (liveRoom.failed) showStaticCat(liveRoom.host, st.pet);
      else if (liveRoom.controller) liveRoom.controller.update(st.pet, reaction, playedItem);
      else if (reaction) { liveRoom.pending = reaction; liveRoom.pendingItem = playedItem; }
    } catch (error) { liveRoom.fallback(error); }
  } else {
    liveRoom?.controller?.destroy();
    liveRoom = null;
    $app.innerHTML = html;
    const host = $app.querySelector('.live-room');
    if (host) startRoom(host, st.pet);
  }
  document.querySelectorAll('[data-keep]').forEach((el) => { if (keep[el.dataset.keep]) el.scrollLeft = keep[el.dataset.keep]; });
  window.scrollTo(0, y);
  bind();
  clicker.sync();
  if (S.tab === 'shop' && S.shopTab === 'wear') fitThumbs();
}

// event delegation: data-a="action" data-v="value"
function bind(root = $app) {
  root.querySelectorAll('[data-a]').forEach((el) => {
    el.onclick = (e) => { e.stopPropagation(); handlers[el.dataset.a]?.(el.dataset.v, el, e); };
  });

}

// ------------------------------------------------------------------ screens
const channelBtn = () => (S.me?.bot ? `<button class="btn secondary block channel-btn" data-a="openChannel">📣 Подписаться на разработчика</button>` : '');

function chatsScreen() {
  const chats = S.me.chats;
  if (!chats.length) {
    // first visit: the whole screen is one action — send the box with a kitten to a group
    return `<div class="screen"><div class="card pet-stage box-stage" style="margin-top:20px">
      <div class="pet-wrap rustle" data-a="addToGroup">${catPic({ status: 'egg', look: randomLook() }, { size: 210, warmers: 0 })}</div>
      <h2 class="pet-name">В коробке кто-то шуршит…</h2>
      <p class="muted" style="margin:4px 0 16px">Это котёнок, и ему нужен дом. Отправь коробку в свою группу — там котёнка приютят всем чатом: будете кормить, играть и откликаться на его «мяу».</p>
      <button class="btn block big-cta" data-a="addToGroup">📦 Отправить коробку в группу</button>
      <p class="muted center" style="margin:10px 0 0;font-size:13px">Выбери группу — котёнок появится там сразу</p>
      ${PAIRS ? `<button class="btn blue block" style="margin-top:10px" data-a="createPair">💞 Котёнок на двоих</button>
      <p class="muted center" style="margin:6px 0 0;font-size:13px">Растите котёнка вдвоём с кем-то особенным: он будет мяукать вам обоим в личку</p>` : ''}
      ${channelBtn()}
      ${DEV ? `<button class="btn secondary block" style="margin-top:10px" data-a="pickChat" data-v="-100500">🧪 Тестовый чат</button>` : ''}
    </div></div>`;
  }
  return `<div class="screen">
    <div class="center" style="margin:20px 0 10px">${catPic({ look: randomLook(), stage: 3, mood: 90 }, { size: 150 })}</div>
    <h2 class="center" style="margin:0 0 6px">Кошка чата</h2>
    <p class="center muted" style="margin:0 0 18px">Общая кошка для вашей группы. Она мяукает в чат, когда ей что-то нужно — выхаживайте её вместе и соревнуйтесь с другими чатами!</p>
    <div class="section-title">Твои котики</div>${chats.map((c) => `<button class="chat-item" data-a="pickChat" data-v="${c.chat_id}">
      ${c.look ? catPic({ look: c.look, stage: c.stage, status: c.status, mood: 80 }, { size: 46, animate: false }) : '<span style="font-size:36px">🐾</span>'}
      <div><b>${c.kind === 'pair' ? '💞 ' : ''}${esc(c.title)}</b><div class="muted">${c.pet_name ? esc(c.pet_name) : 'Пока без котика'}</div></div></button>`).join('')}
    <button class="btn block" style="margin-top:12px" data-a="addToGroup">📦 Отправить коробку в другую группу</button>
    ${PAIRS ? `<button class="btn blue block" style="margin-top:10px" data-a="createPair">💞 Котёнок на двоих</button>
      <p class="muted center" style="margin:6px 0 0;font-size:13px">Растите котёнка вдвоём с кем-то особенным: он будет мяукать вам обоим в личку</p>` : ''}
    ${channelBtn()}
    ${DEV ? `<button class="btn secondary block" style="margin-top:10px" data-a="pickChat" data-v="-100500">🧪 Тестовый чат</button>` : ''}
  </div>`;
}

function optChips(key) {
  const opts = LOOK[key];
  const cur = S.ctor.look[key];
  const L = LOOK_LABELS[key];
  if (key === 'fur' || key === 'eyes' || key === 'nose') {
    const bg = (v) => (v === 'odd' ? 'linear-gradient(90deg,#5aa9e6 50%,#f2c230 50%)' : v);
    return `<div class="opt-row"><div class="lbl">${L.title}: <b>${L[cur] || ''}</b></div><div class="chips" data-keep="${key}">${opts.map((v) => `<button class="swatch ${v === cur ? 'on' : ''}" title="${L[v] || ''}" style="background:${bg(v)}" data-a="setLook" data-v="${key}|${v}"></button>`).join('')}</div></div>`;
  }
  return `<div class="opt-row"><div class="lbl">${L.title}</div><div class="chips" data-keep="${key}">${opts.map((v) => `<button class="chip ${v === cur ? 'on' : ''}" data-a="setLook" data-v="${key}|${v}">
    ${catPic({ look: { ...S.ctor.look, [key]: v }, stage: 3, mood: 80 }, { size: 54, animate: false })}${L[v] || v}</button>`).join('')}</div></div>`;
}

function inviteScreen() {
  const inv = S.me.invite;
  if (inv.full) {
    const pet = inv.pet;
    const art = pet && pet.status !== 'egg' ? catPic({ ...pet, mood: 90 }, { size: 190 }) : catPic({ status: 'egg', look: randomLook() }, { size: 200, warmers: 2 });
    return `<div class="screen"><div class="card pet-stage box-stage" style="margin-top:20px">
      <div class="pet-wrap">${art}</div>
      <h2 class="pet-name">💞 ${esc(inv.names.join(' и '))}</h2>
      <p class="muted" style="margin:4px 0 14px">${pet ? `Это их общий котёнок${pet.status === 'egg' ? '' : ` — ${esc(pet.name)}`}.` : 'У них уже есть общий дом.'} Котёнок на двоих растёт только у двоих — но можно завести своего и позвать кого-то особенного.</p>
      <button class="btn block big-cta" data-a="createPair">💞 Завести своего на двоих</button>
      <button class="btn secondary block" style="margin-top:10px" data-a="switchChat">К моим котикам</button>
    </div></div>`;
  }
  return `<div class="screen"><div class="card pet-stage box-stage" style="margin-top:20px">
    <div class="pet-wrap rustle">${catPic({ status: 'egg', look: randomLook() }, { size: 200, warmers: 1 })}</div>
    <h2 class="pet-name">💞 ${esc(inv.from)} зовёт тебя</h2>
    <p class="muted" style="margin:4px 0 14px">Растить котёнка вместе: кормить, играть, откликаться на его «мяу». Он будет писать вам обоим в личку.</p>
    <button class="btn block big-cta" data-a="acceptInvite">💞 Принять приглашение</button>
  </div></div>`;
}

function pairInviteCard() {
  const c = S.state.chat;
  if (!PAIRS || c?.kind !== 'pair' || (c.members || []).length >= 2) return '';
  return `<div class="card invite-card"><h3>💌 Позови свою половинку</h3>
    <p class="muted" style="margin:-4px 0 10px">Котёнок на двоих — отправь ссылку тому, с кем будете его растить. Приласкать котёнка нужно вдвоём.</p>
    <div class="row"><button class="btn" style="flex:2" data-a="sharePair">💌 Отправить приглашение</button><button class="btn secondary" style="flex:1" data-a="copyPair">🔗 Ссылка</button></div></div>`;
}

const pairLink = () => S.state.inviteLink || `${location.origin}/?dev=1&uid=2&name=${encodeURIComponent('Половинка')}&invite=${S.state.chat.invite}`;
const askDm = () => { try { tg?.requestWriteAccess?.(() => {}); } catch {} };

function departedCard() {
  const dep = S.state.departed || [];
  if (!dep.length) return '';
  return `<div class="card"><h3>🧳 Уехали в другие группы</h3>${dep.map((d) => `<div class="hist-row">${catPic({ look: d.look, stage: d.stage, status: 'alive', mood: 70 }, { size: 52, animate: false })}
    <div style="flex:1"><b>${esc(d.name)}</b> → «${esc(d.to)}»<div class="muted">${ago(d.at)} · унёс(ла): ${d.who ? `<b>${esc(d.who)}</b>` : '🔒 секрет'}</div></div>
    ${d.who ? '' : `<button class="btn small star" data-a="reveal" data-v="${d.id}">⭐ ${MOVE.revealStars}</button>`}</div>`).join('')}
    <p class="muted" style="margin:6px 0 0">Узнать, кто унёс, можно за звёзды — увидишь только ты 🤫</p></div>`;
}

function boxScreen() {
  S.boxLook ??= randomLook();
  const mem = S.state.memorial;
  return `<div class="screen">
    <div class="topbar"><div class="chat-title"><b>${esc(S.state.chat?.title)}</b></div></div>
    ${pairInviteCard()}
    <div class="card pet-stage box-stage">
      <div class="pet-wrap rustle" data-a="openBox">${catPic({ status: 'egg', look: S.boxLook }, { size: 220, warmers: 0 })}</div>
      <h2 class="pet-name">Кто-то шуршит в коробке…</h2>
      <p class="muted" style="margin:4px 0 14px">${S.state.chat?.kind === 'pair' ? 'К вашему дому прибился бездомный котёнок и спрятался. Загляни — кто там?' : 'К вашему чату прибился бездомный котёнок и спрятался. Загляни — кто там?'}</p>
      <button class="btn block big-cta" data-a="openBox">📦 Открыть коробку</button>
      ${channelBtn()}
    </div>
    ${departedCard()}
    ${mem.length ? `<div class="card"><h3>🕯️ Они жили у вас</h3><div class="memorial">${mem.map((m) => `<div class="m">${catPic({ ...m, mood: 50 }, { size: 60, animate: false })}<div>${esc(m.name)}</div></div>`).join('')}</div><p class="muted" style="margin:6px 0 0">Ушли к соседке, которая их кормила. С новой кошкой будьте внимательнее 💛</p></div>` : ''}
  </div>`;
}

function customScreen() {
  const c = S.ctor;
  return `<div class="screen">
    <div class="topbar"><div class="chat-title">🎨 Собираем котёнка</div></div>
    <div class="card"><div class="ctor-preview"><div class="pet-wrap">${catPic({ look: c.look, stage: 1, mood: 85 }, { size: 170 })}</div></div>
      <div class="opt-row"><div class="lbl">Кто это</div><div class="chips">${[['f', '🐈 Кошечка'], ['m', '🐈‍⬛ Котик']].map(([v, t]) => `<button class="chip ${c.gender === v ? 'on' : ''}" style="flex-direction:row;padding:10px 14px;font-size:14px" data-a="setGender" data-v="${v}">${t}</button>`).join('')}</div></div>
      ${['fur', 'pattern', 'eyes', 'ears', 'coat', 'tail', 'nose'].map(optChips).join('')}</div>
    <p class="grow-note" style="margin:-4px 0 10px">Котёнок, собранный своими руками, — без породы (зато единственный такой). Породистые попадаются только в коробке 🎲</p>
    <div class="row"><button class="btn secondary" style="flex:1" data-a="customCancel">Отмена</button><button class="btn" style="flex:2" data-a="customSave">✅ Готово</button></div>
  </div>`;
}

function eggScreen() {
  const { pet, egg } = S.state;
  const jump = S.jump ? 'jump-out' : '';
  const invite = pairInviteCard();
  S.jump = false;
  return `<div class="screen">
    <div class="topbar"><div class="chat-title"><b>${esc(S.state.chat?.title)}</b></div></div>
    ${invite}
    <div class="card pet-stage">
      <div class="pet-wrap ${jump}" data-a="poke">${catPic({ ...pet, status: 'alive', stage: 1, mood: 70 }, { size: 210 })}</div>
      <h2 class="pet-name">${esc(pet.name)}</h2>
      ${breedBadge(pet)}
      <p class="muted" style="margin:4px 0 12px">{Выпрыгнул|Выпрыгнула} из коробки и осторожно осматривается. Чтобы {он остался|она осталась} в чате, {его|её} должны приласкать ${egg.need} разных человека</p>
      <div style="width:80%;margin-bottom:12px">${bar((egg.warmers.length / egg.need) * 100, 'linear-gradient(90deg,#ffb703,#ff4d8d)')}<div class="center muted" style="margin-top:4px">🤲 ${egg.warmers.length} / ${egg.need}${egg.warmers.length ? ` · ${egg.warmers.map(esc).join(', ')}` : ''}</div></div>
      ${egg.iWarmed ? `<button class="btn block" data-a="shareEgg">📣 Позвать чат приласкать</button>` : `<button class="btn block big-cta" data-a="warm">🤲 Приласкать</button>`}
      <button class="btn secondary block" style="margin-top:10px" data-a="play" data-v="catch">🎮 Пока ждём — поиграть в «Рыбный дождь»</button>
      <div class="subtle-row">
        <button class="link" data-a="rename">✏️ Переименовать</button>
        <button class="link" data-a="reroll">🔄 Другой котёнок</button>
        <button class="link" data-a="customOpen">🎨 Собрать самому</button>
      </div>
      <p class="grow-note">🌱 Котёнок будет расти каждые ${GROW_DAYS} дней — с ним появятся новые игры, вещи и привычки</p>
      ${channelBtn()}
    </div>
  </div>`;
}

function mainScreen() {
  const body = { pet: petTab, games: gamesTab, fair: fairTab, shop: shopTab }[S.tab]();
  const tabs = [['pet', '🐈', 'Кошка'], ['games', '🎮', 'Игры'], ['fair', '🏆', 'Выставка'], ['shop', '🛍️', 'Магазин']];
  return `<div class="screen${S.tab === 'pet' ? ' live-screen' : ''}">
    <div class="topbar"><div class="chat-title"><span data-a="switchChat">⇄ </span><b>${esc(S.state.chat?.title)}</b></div><div class="row" style="gap:6px;align-items:center"><button class="wish-btn" data-a="wish">💡 Идея</button><button class="sound-btn" data-a="toggleSound" title="Звук">${sound.on ? '🔊' : '🔇'}</button><div class="coins">🪙 ${S.state.pet.coins}</div></div></div>
    ${body}
  </div>
  <nav class="tabbar">${tabs.map(([k, e, t]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-a="tab" data-v="${k}"><span class="em">${e}</span>${t}</button>`).join('')}</nav>`;
}

const itemEm = (id) => ITEMS[id]?.emoji || '🎁';
const FEED_TEXT = {
  create: () => 'нашёл(ла) бездомного котёнка 🐾', warm: () => 'приласкал(а) котёнка 🤲', play: (d) => `поиграл(а) ${itemEm(d)}`,
  pet: () => 'погладил(а) 🤲', litter: () => 'убрал(а) лоток 🧹', heal: () => 'дал(а) лекарство 💊',
  feed: (d) => `покормил(а) ${itemEm(d)}`,
  game: (d) => { const [g, s] = (d || '').split(':'); return `${GAMES[g]?.emoji || '🎮'} набрал(а) ${s}`; },
  buy: (d) => `купил(а) ${itemEm(d)}`,
  stars: (d) => `подарил(а) ⭐ ${itemEm(d)}`,
  want: (d) => `откликнулся(ась) на «мяу» ${WANTS[d]?.emoji || ''}`,
};

function wantBanner(pet) {
  const w = pet.want;
  if (!w) return '';
  const def = WANTS[w.kind];
  const left = Math.max(0, w.need - w.responders.length);
  return `<div class="want-banner"><div class="wb-head"><span class="wb-em">${def.emoji}</span><div><b>Мяу!</b> ${esc(w.text)}
    <div class="muted">Осталось ${fmtLeft(w.expires_at - Date.now())}${w.need > 1 ? ` · откликнулись ${w.responders.length}/${w.need}${w.responders.length ? `: ${w.responders.map(esc).join(', ')}` : ''}` : ''}</div></div></div>
    ${w.mine ? `<div class="center muted" style="margin-top:8px">✅ Ты откликнулся(ась)${left ? ` — нужно ещё ${left}. Позови чат!` : ''}</div>` : `<button class="btn block" style="margin-top:10px" data-a="want" data-v="${w.id}">${def.button}</button>`}</div>`;
}

function breedBadge(pet) {
  const b = breedInfo(pet.breed);
  const icon = { none: '🐾', mix: '🧬', rare: '🏅', veryrare: '💎', legendary: '👑' }[b.tier];
  const tag = b.tier === 'none' ? b.note : b.tier === 'mix' ? b.note : `${b.name.replace(' порода', '')}${b.tier === 'legendary' ? ' · 1 из 100' : ''}`;
  return `<div class="breed breed-${b.tier}" style="--bc:${b.color}">${icon} <b>${esc(b.title)}</b><span class="tier">${tag}</span></div>`;
}

function ageText(d) {
  if (d < 7) return `${d} ${d % 10 === 1 && d % 100 !== 11 ? 'день' : [2, 3, 4].includes(d % 10) && ![12, 13, 14].includes(d % 100) ? 'дня' : 'дней'}`;
  const w = Math.floor(d / 7);
  if (w < 9) return `${w} нед.`;
  return `${Math.floor(d / 30)} мес.`;
}

function habitsCard(pet) {
  const d = pet.age.days;
  const open = HABITS.filter((h) => d >= h.day);
  const next = HABITS.filter((h) => d < h.day).slice(0, 2);
  return `<div class="card"><h3>✨ Привычки</h3><ul class="habits">${open.map((h) => `<li><span>${h.emoji}</span>${h.name}</li>`).join('')}
    ${next.map((h) => `<li class="locked"><span>🔒</span>${h.name}<em>через ${h.day - d} дн</em></li>`).join('')}</ul>
    <p class="muted" style="margin:6px 0 0">Чем старше питомец, тем больше у {него|неё} привычек и мини-игр</p></div>`;
}

function historyCard() {
  const h = S.state.history;
  if (!h) return '';
  const days = (a, b) => { const d = Math.max(0, Math.round(((b ?? Date.now()) - a) / 86400000)); return d < 1 ? 'меньше дня' : `${d} дн`; };
  return `<div class="card"><h3>🧳 Где жил{|а} ${esc(S.state.pet.name)}</h3>
    <ul class="journey">${h.stays.map((st, i) => `<li><span class="dot">${st.to ? '🏠' : '📍'}</span><div><b>${esc(st.title)}</b> <span class="muted">· ${days(st.from, st.to)}${st.to ? '' : ' · сейчас'}</span>
      ${h.moves[i] ? `<div class="mv">🚚 Унёс(ла): ${h.moves[i].who ? `<b>${esc(h.moves[i].who)}</b>${h.moves[i].mine ? ' (это ты)' : ''}` : `🔒 секрет <button class="btn small star" data-a="reveal" data-v="${h.moves[i].id}">Узнать ⭐ ${MOVE.revealStars}</button>`}</div>` : ''}</div></li>`).join('')}</ul>
    <button class="btn secondary block" style="margin-top:8px" data-a="moveCat">🧳 Отнести в другую группу</button></div>`;
}

function petTab() {
  const { pet, me, feed, favorites = [] } = S.state;
  const b = BRANCHES[pet.branch] || BRANCHES[''];
  const lim = me.limits;
  const sleepLeft = pet.sleeping ? fmtLeft(pet.sleep_until - Date.now()) : '';
  const age = pet.age;
  const blocked = (k) => pet.sleeping && (k === 'feed' || k === 'play');
  const act = (kind, em, t, left, alert) => `<button class="act ${left === 0 || blocked(kind) ? 'off' : ''} ${alert ? 'alert' : ''}" data-a="act" data-v="${kind}">
    <svg aria-hidden="true"><use href="#room-icon-${kind}" width="100%" height="100%"/></svg><span class="em">${em}</span>
    <span class="t">${t}</span><span class="n">${left}/${LIMITS[kind]}</span>
    <span class="track"><i style="width:${100*left/LIMITS[kind]}%"></i></span></button>`;
  return `
  <section class="pet-stage room-stage" aria-label="Комната">
    <div class="live-room"></div>
    <div class="room-identity">
      <svg viewBox="-22 -22 44 44" aria-hidden="true"><use href="#room-paw" transform="rotate(-12)"/></svg>
      <div><h2 class="pet-name${pet.name.length > 10 ? ' long' : ''}">${esc(pet.name)}</h2>
      <div>${STAGES[pet.stage].name} · ${ageText(age.days)}</div></div>
    </div>
    ${clickHud()}
  </section>
  <div class="pet-panel">
  ${clickRow()}
  ${wantBanner(pet)}
  <div class="actions">
    ${act('feed', '🍗', 'Кормить', lim.feed, pet.hunger < 30)}
    ${act('play', '🧶', 'Играть', lim.play, pet.mood < 30)}
    ${act('pet', '🤲', 'Гладить', lim.pet, pet.offended)}
    ${act('litter', '🧹', 'Лоток', lim.litter, pet.clean < 30)}
  </div>
  <p class="muted center" style="margin:-4px 0 12px">${pet.sleeping ? '{Спящего|Спящую} не кормят и не зовут играть. Погладить можно — но может проснуться 😾' : 'У каждого свои лимиты в день — заботьтесь всем чатом 💛'}</p>
  ${pet.health < 70 ? `<div class="heal-banner"><span>${pet.health < 35 ? '🤒 {Кот болеет|Кошка болеет}!' : '🤧 {Коту|Кошке} нездоровится'} Нужны лекарства от разных людей</span><button class="btn small" data-a="act" data-v="heal" ${lim.heal ? '' : 'disabled'}>💊 ${lim.heal}/${LIMITS.heal}</button></div>` : ''}
  <div class="card"><div class="needs">
    ${[['hunger', '🍗 Сытость'], ['mood', '😸 Настроение'], ['clean', '🚽 Лоток'], ['energy', '⚡ Энергия']].map(([k, l]) => `<div class="need"><div class="lbl"><span>${l}</span><span>${Math.round(pet[k])}</span></div>${bar(pet[k], needColor(pet[k]))}</div>`).join('')}
    <div class="need full"><div class="lbl"><span>❤️ Здоровье</span><span>${Math.round(pet.health)}</span></div>${bar(pet.health, needColor(pet.health))}</div>
  </div></div>
  ${pairInviteCard()}
  <div class="card pet-details">
    ${breedBadge(pet)}
    <div class="badges">${pet.branch ? `<span class="badge">${b.emoji} ${b.name}</span>` : ''}${pet.traits.map((t) => `<span class="badge" title="${esc(TRAITS[t]?.desc)}">${TRAITS[t]?.emoji} ${TRAITS[t]?.name}</span>`).join('')}</div>
    <div class="badges">${pet.sleeping ? `<span class="badge">😴 спит ещё ${sleepLeft}</span>` : ''}${pet.offended ? '<span class="badge">😾 обидел{ся|ась}</span>' : ''}${pet.boosts.feast ? '<span class="badge">🎉 праздник</span>' : ''}</div>
    ${pet.medals.length ? `<div class="medals">${pet.medals.slice(-4).map((m) => `<span class="medal">${esc(m.label)}</span>`).join('')}</div>` : ''}
    <div class="age-row"><span>🎂 ${ageText(age.days)}</span><span>📏 ${age.size} см</span></div>
    <div class="xp"><div class="xp-bar"><i style="width:${Math.round(age.weekProgress * 100)}%"></i></div><div class="center muted" style="margin-top:3px">📅 День роста через ${fmtLeft(age.nextGrowAt - Date.now())}${age.care != null ? ` · уход: ${age.care >= 70 ? 'отличный 💪' : age.care >= 45 ? 'нормальный' : 'слабый 😿'}` : ''}</div></div>
    <p class="grow-note">🌱 Растёт каждые ${GROW_DAYS} дней — открываются новые игры, вещи и привычки</p>
  </div>
  <button class="btn secondary block" style="margin-bottom:12px" data-a="tab" data-v="games">🎮 Мини-игры с {котиком|кошечкой}</button>
  ${favorites.length ? `<div class="card"><h3>💞 Кого больше всех любит ${esc(pet.name)}</h3><ul class="lb">${favorites.map((f, i) => `<li class="${f.user_id === S.me.user.id ? 'me' : ''}"><span class="pos">${['😻', '😺', '🐱'][i]}</span><span class="name">${esc(f.name)}</span><span class="sc">${f.affinity} 💗</span></li>`).join('')}</ul><p class="muted" style="margin:6px 0 0">Любовь растёт от заботы и откликов на «мяу». Любимчикам {кот|кошка} чаще приносит подарки</p></div>` : ''}
  ${habitsCard(pet)}
  ${historyCard()}
  <div class="card"><h3>📜 Лента чата</h3>
    <ul class="feed">${feed.length ? feed.map((f) => `<li><span><b>${esc(f.name || 'Кто-то')}</b> ${FEED_TEXT[f.kind]?.(f.detail) || f.kind}</span><span class="when">${ago(f.created_at)}</span></li>`).join('') : '<li class="muted">Пока пусто</li>'}</ul>
  </div>
  <div class="card"><h3>📊 Характеристики</h3><div class="needs">
    <div class="need"><div class="lbl"><span>💪 Сила</span><span>${pet.strength.toFixed(1)}</span></div>${bar(pet.strength, 'var(--blue)')}</div>
    <div class="need"><div class="lbl"><span>🐾 Ловкость</span><span>${pet.agility.toFixed(1)}</span></div>${bar(pet.agility, 'var(--blue)')}</div>
  </div><p class="muted" style="margin:8px 0 0">Тренируются в мини-играх и с игрушками — важны для выставки</p></div>
  </div>`;
}

function gamesTab() {
  const t = S.tour;
  if (!t) { loadTour(); return `<div class="card center muted">Загрузка турнира...</div>`; }
  const left = S.state.me.limits.games;
  return `
  <div class="hero"><h2>🏆 Турнир чатов</h2>
    ${t.mine ? `<div class="row between"><div><div class="big">${t.mine.rank} место</div><div class="muted">из ${t.totalChats} чатов · ${t.mine.score} очков</div></div><div style="font-size:52px">${['🥇', '🥈', '🥉'][t.mine.rank - 1] || '⚔️'}</div></div>
      ${t.mine.rank > 1 ? `<div style="margin-top:8px;font-weight:700">До ${t.mine.rank - 1} места: ${t.mine.gapUp} очков</div><div class="muted">Впереди ${esc(t.mine.ahead)}</div>` : '<div style="margin-top:8px;font-weight:700">Вы лидеры! Держите позицию 🔥</div>'}`
    : `<div class="big" style="font-size:28px">Ваш чат ещё не в игре</div><div class="muted">Сыграйте, чтобы попасть в таблицу</div>`}
    <div class="muted" style="margin-top:8px">⏳ До конца недели: ${fmtLeft(t.endsAt - Date.now())} · в зачёт идут 5 лучших игроков чата</div>
  </div>
  <p class="grow-note" style="margin:-2px 0 10px">🌱 Чем старше {котик|кошечка}, тем больше игр</p>
  <div class="games">${Object.entries(GAMES).map(([k, g]) => S.state.pet.age.days < g.day ? `<div class="card game-card locked"><div class="gem">🔒</div><div class="info"><b>${g.emoji} ${g.name}</b><div class="muted">Откроется, когда {коту|кошке} будет ${g.day} дн — через ${g.day - S.state.pet.age.days} дн</div></div></div>` : `<div class="card game-card"><div class="gem">${g.emoji}</div><div class="info"><b>${g.name}</b><div class="muted">${g.desc}</div><div class="muted">Твой рекорд недели: <b>${t.myBest[k] || 0}</b></div></div><button class="btn small" data-a="play" data-v="${k}">Играть</button></div>`).join('')}</div>
  <p class="muted center">${left > 0 ? `Награды {коту|кошке} (монеты, опыт, сила/ловкость): ещё ${left} из ${REWARDED_GAMES_PER_DAY} игр сегодня` : 'Награды на сегодня собраны — но очки в турнир идут всегда!'}</p>
  ${t.overtaken ? `<div class="card overtaken">😾 Вас обогнали! Впереди теперь <b>${esc(t.overtaken.by)}</b>: было ${t.overtaken.from} место, стало ${t.overtaken.to}. Сыграйте, чтобы вернуть!</div>` : ''}
  <div class="card"><h3>🌍 Топ кошек недели</h3><ul class="lb lb-cats">${t.top.length ? t.top.map(topRow).join('') : '<li class="muted">Никто ещё не играл — станьте первыми!</li>'}</ul>
    <p class="muted" style="margin:8px 0 0">Кошка играет за свой чат. 🏆🥈🥉 Тройке недели — медаль навсегда и 300/200/100 🪙</p></div>
  <div class="card"><h3>👥 Игроки вашего чата</h3><ul class="lb">${t.players.length ? t.players.map((p, i) => `<li class="${p.user_id === S.me.user.id ? 'me' : ''}"><span class="pos">${i + 1}</span><span class="name">${esc(p.name)}</span><span class="muted">${Object.entries(GAMES).filter(([k]) => p[k]).map(([k, gm]) => `${gm.emoji}${p[k]}`).join(' ')}</span></li>`).join('') : '<li class="muted">Пока никто</li>'}</ul></div>
  ${t.lastWeek ? `<p class="muted center">Прошлая неделя: ${t.lastWeek.rank} место (${t.lastWeek.score} очков)</p>` : ''}`;
}

/** One row of the weekly top: the cat plays for its chat; only my own chat shows its title. */
function topRow(r) {
  const [name, tag] = r.cat.split(' · ');
  const pic = r.pet ? catPic({ ...r.pet, mood: 80, sleeping: false }, { size: 30, animate: false }) : '🐾';
  return `<li class="${r.chat_id === S.chat ? 'me' : ''}"><span class="pos">${['🥇', '🥈', '🥉'][r.rank - 1] || r.rank}</span><span class="lb-pic">${pic}</span>`
    + `<span class="name">${esc(name)}${tag || r.title ? `<span class="lb-sub">${esc([tag, r.title].filter(Boolean).join(' · '))}</span>` : ''}</span><span class="muted">👥${r.players}</span><span class="sc">${r.score}</span></li>`;
}

const MEDAL_ICON = { cup: '🏆', week2: '🥈', week3: '🥉', gold: '🥇', silver: '🥈', bronze: '🥉', beauty: '✨', fitness: '🐾', joy: '😸', friendship: '💞', people: '❤️' };

function fairTab() {
  const f = S.fair;
  if (!f) { loadFair(); return `<div class="card center muted">Загрузка выставки...</div>`; }
  const pet = S.state.pet;
  const mIdx = Number(f.month.split('-')[1]) - 1;
  const prevIdx = Number(f.prevMonth.split('-')[1]) - 1;
  const cats = Object.entries(FAIR_CATEGORIES);
  return `
  <div class="hero fair"><h2>🏆 Кошачья выставка ${MONTHS_GEN[mIdx]}</h2>
    <div class="muted">Итоги через ${fmtLeft(f.endsAt - Date.now())} · участников: ${f.participants}</div>
    ${f.registered ? `<div style="margin-top:10px;font-weight:800">✅ ${esc(pet.name)} участвует${f.place ? ` · сейчас ${f.place} место` : ''}</div>` : `<button class="btn secondary block" style="margin-top:12px" data-a="fairRegister">📝 Заявка на выставку · ${esc(pet.name)}</button>`}
  </div>
  ${f.preview ? `<div class="card"><h3>📋 Оценки жюри (сейчас)</h3>${cats.map(([k, c]) => `<div class="cat"><div class="lbl"><span>${c.emoji} ${c.name} <span class="muted">×${FAIR_WEIGHTS[k] * 100}%</span></span><span>${f.preview[k]}</span></div>${bar(f.preview[k], 'linear-gradient(90deg,#ff9f43,#ff4d8d)')}<div class="desc">${c.desc}</div></div>`).join('')}
    <div class="row between" style="margin-top:8px;font-weight:900;font-size:18px"><span>⭐ Итоговый балл</span><span>${f.preview.total}</span></div></div>` : ''}
  <div class="card"><h3>❤️ Кто милее?</h3>
    <p class="muted" style="margin:-4px 0 10px">Выбирай кошек других чатов — это и есть народная оценка внешнего вида. +1 🪙 в копилку за голос. Сегодня: ${f.votesToday}/${f.votesMax}</p>
    ${voteBlock()}
  </div>
  ${f.podium.length ? `<div class="card"><h3>🏅 Победители выставки ${MONTHS_GEN[prevIdx]}</h3>
    <div class="podium">${[1, 0, 2].map((i) => f.podium[i]).map((r, j) => r ? `<div class="p">${catPic({ look: r.look, stage: 3, mood: 90 }, { size: 74, animate: false })}<b>${esc(r.pet_name)}</b><span class="muted">${r.total}</span><div class="step" style="height:${[46, 64, 34][j]}px;background:${['#c0c0c0', '#ffc300', '#cd7f32'][j]}">${[2, 1, 3][j]}</div></div>` : '<div></div>').join('')}</div>
    ${f.myLast ? `<p style="margin:12px 0 0;font-weight:700">Ваш результат: ${f.myLast.rank} место · ${f.myLast.total} баллов</p>${JSON.parse(f.myLast.awards || '[]').map((a) => `<span class="medal">${esc(a.label)}</span>`).join(' ')}` : ''}
  </div>` : ''}
  <div class="card"><h3>📖 Как проходит выставка</h3>
    <p class="muted" style="margin:0">Весь месяц: записывайтесь и голосуйте в «Кто милее?». 1-го числа следующего месяца жюри подводит итоги по 4 категориям.<br><br>
    🥇🥈🥉 Топ-3 по итоговому баллу — медали и 1000/600/400 🪙<br>✨🐾😸💞 Лучший в каждой категории — свой титул и 250 🪙<br>❤️ «Народный любимец» — лидер голосования<br>Каждый участник получает 50 🪙. Медали навсегда остаются у кошки.</p></div>`;
}

function voteBlock() {
  const p = S.pair;
  if (p === false) return '<p class="muted center">...</p>';
  if (p === undefined || p === null) { loadPair(); return '<p class="muted center">...</p>'; }
  if (!p.pair && p.allVoted) return '<p class="center">Ты оценил(а) все пары кошек ✨ Новые появятся, когда на выставку запишутся ещё кошки.</p>';
  if (!p.pair) return `<p class="muted center">Пока мало участников из других чатов. Позовите друзей завести кошек! 🐈</p><button class="btn secondary block" data-a="shareFair">📣 Пригласить</button>`;
  if (S.fair.votesToday >= S.fair.votesMax) return '<p class="center">На сегодня голоса закончились — возвращайся завтра! 💤</p>';
  return `<div class="vote">${p.pair.map((c) => `<button class="vote-card" data-a="vote" data-v="${c.chat_id}">${catPic({ ...c, status: 'alive', sleeping: false }, { size: 120, animate: false })}<span class="vn">${esc(c.name)}</span><span class="vc">${esc(breedInfo(c.breed).title)}${(c.medals || []).length ? ` · ${c.medals.map((m) => MEDAL_ICON[m.type] || '🏅').slice(-6).join('')}` : ''}</span></button>`).join('')}</div>`;
}

function ownedInfo(pet, id, it) {
  if (it.kind === 'food') return pet.inv[id] ? `в запасе: ${pet.inv[id]}` : '';
  if (it.kind === 'toy') return pet.toys[id] === -1 ? 'есть навсегда' : pet.toys[id] ? `осталось игр: ${pet.toys[id]}` : '';
  if (it.kind === 'boost') return pet.boosts[id] ? `действует ещё ${fmtLeft(pet.boosts[id] - Date.now())}` : '';
  return pet.items.includes(id) ? 'есть' : '';
}

function shopTab() {
  const pet = S.state.pet;
  const kind = S.shopTab;
  const wearing = kind === 'wear' && S.wSec !== 'classic';
  const list = Object.entries(ITEMS).filter(([, it]) => (it.kind === kind && !it.section) || (kind === 'tray' && it.kind === 'boost'));
  const hints = {
    food: 'Деликатесы поднимают настроение и здоровье — а {кот запоминает, кто его|кошка запоминает, кто её} угостил',
    toy: 'С любимой игрушкой веселее, а ловкость растёт быстрее. Только со временем всё рвётся',
    tray: 'Хороший лоток пачкается медленнее — меньше «мяу, уберите!» и испорченных тапок',
    home: 'Мебель навсегда: меньше шалостей, крепче сон, лучше настроение',
    wear: 'Наряд даёт баллы в категории «Красота» на выставке',
  };
  return `
  <div class="card pet-stage"><div class="pet-wrap">${catPic(tryOn(petData(pet)), { size: 150 })}</div></div>
  <div class="shop-tabs" data-keep="shoptabs">${SHOP_TABS.map((t) => `<button class="chip ${t.kind === kind ? 'on' : ''}" data-a="shopTab" data-v="${t.kind}">${t.name}</button>`).join('')}</div>
  ${kind === 'wear' ? wardrobeChips() : ''}
  <p class="muted" style="margin:0 4px 6px">${hints[kind]}</p>
  ${DEV && qs.has('wardrobe') && pet.status === 'alive' ? '<button class="btn secondary block" data-a="previewWardrobe">Примерочная · 960 вещей и 50 игрушек</button>' : ''}
  ${wearing ? wardrobeSection(pet) : `<p class="grow-note" style="margin:0 4px 10px">🌱 Подрастёт — появятся новые вещи</p>
  <div class="shop2">${list.map(([id, it]) => {
    const r = RARITY[it.rarity];
    const info = ownedInfo(pet, id, it);
    const permanentOwned = ['wear', 'home', 'tray'].includes(it.kind) && pet.items.includes(id) || (it.kind === 'toy' && pet.toys[id] === -1);
    const lockedDays = it.day ? it.day - pet.age.days : 0;
    let btn;
    if (lockedDays > 0) btn = `<span class="free">🔒 через ${lockedDays} дн</span>`;
    else if (!it.price) btn = '<span class="free">✅ Есть</span>';
    else btn = buyButton(pet, id, it, permanentOwned);
    return `<div class="item2 ${lockedDays > 0 ? 'locked' : ''}" style="--rc:${r.color}"><span class="em">${it.emoji}</span><div class="nfo"><b>${it.name}${it.pack ? ` ×${it.pack}` : ''}</b>
      <div class="rar">${r.name}</div><div class="muted">${esc(it.desc || '')}</div>${info ? `<div class="own">${info}</div>` : ''}</div>${btn}</div>`;
  }).join('')}</div>`}
  <p class="muted center" style="margin-top:14px">🪙 Монетки общие для чата: за мини-игры, отклики на «мяу», турниры и выставку.<br>⭐ Покупки за звёзды — подарок {коту|кошке} от тебя, весь чат увидит 💛</p>`;
}

/** Buy (coins or stars), put on or take off: one button for a permanent thing. */
function buyButton(pet, id, it, owned) {
  if (it.kind === 'wear' && owned) { const on = pet.equipped[it.slot] === id; return `<button class="btn small ${on ? 'secondary' : 'green'}" data-a="equip" data-v="${id}|${on ? 0 : 1}">${on ? 'Снять' : 'Надеть'}</button>`; }
  if (owned) return '<span class="free">✅ Есть</span>';
  if (it.price.coins) return `<button class="btn small" data-a="buy" data-v="${id}" ${pet.coins < it.price.coins ? 'disabled' : ''}>🪙 ${it.price.coins}</button>`;
  return `<button class="btn small star" data-a="buyStars" data-v="${id}" ${S.state.stars ? '' : 'disabled'}>⭐ ${it.price.stars}</button>`;
}

// ---------- wardrobe: section chips → model cards → 5 colours tried on the cat ----------
/** Placeholders (draft) are only shown in DEV: their art will change under the same id. */
const wardrobeModels = (section) => SECTION_MODELS[section]
  .map((m, i) => ({ m, n: i + 1 }))
  .filter(({ m, n }) => WARDROBE[wardrobeId(section, n, 1)] && (DEV || !m.draft));
const wardrobeSlot = () => SECTIONS[S.wSec]?.slot;
const priceLabel = (p) => (p.coins ? `🪙 ${p.coins}` : `⭐ ${p.stars}`);

/** The shop preview wears the colour being looked at. */
function tryOn(pet) {
  const slot = wardrobeSlot();
  if (S.tab !== 'shop' || S.shopTab !== 'wear' || !slot || S.wModel == null) return pet;
  return { ...pet, equipped: { ...pet.equipped, [slot]: wardrobeId(S.wSec, S.wModel, S.wColor) } };
}

function wardrobeChips() {
  const chips = [['classic', '✨', 'Классика'], ...Object.entries(SECTIONS).map(([k, s]) => [k, s.emoji, s.name])];
  return `<div class="shop-tabs wsec" data-keep="wsec">${chips.map(([k, e, n]) => `<button class="chip ${k === S.wSec ? 'on' : ''}" data-a="wSec" data-v="${k}">${e} ${n}</button>`).join('')}</div>`;
}

function wardrobeThumb(id, cls = 'wthumb') {
  const it = WARDROBE[id];
  return `<svg class="${cls}" viewBox="${SLOT_FRAMES[it.slot]}" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><g>${wardrobeSVG(id, `t-${id}-`)}</g></svg>`;
}

function wardrobeSection(pet) {
  const section = S.wSec;
  const models = wardrobeModels(section);
  if (!models.length) return '<p class="center muted" style="margin:24px 0">✂️ Скоро здесь появятся наряды</p>';
  const ids = (n) => Array.from({ length: COLORS_PER_MODEL }, (_, k) => wardrobeId(section, n, k + 1)).filter((id) => WARDROBE[id]);
  if (S.wModel == null || !models.some(({ n }) => n === S.wModel)) {
    return `<div class="wgrid">${models.map(({ m, n }) => {
      const all = ids(n);
      const owned = all.filter((id) => pet.items.includes(id));
      const on = all.find((id) => pet.equipped[wardrobeSlot()] === id);
      const shown = on || owned[0] || all[0];
      const it = WARDROBE[shown];
      return `<button class="wcard" style="--rc:${RARITY[it.rarity].color}" data-a="wModel" data-v="${n}">
        ${wardrobeThumb(shown)}<b>${esc(m.name)}</b>
        <span class="wprice">${on ? '👗 надето' : owned.length ? `✅ ${owned.length}/${all.length}` : priceLabel(PRICES[n - 1])}</span>${m.draft ? '<i class="wdraft">черновик</i>' : ''}</button>`;
    }).join('')}</div>`;
  }
  const n = S.wModel;
  const all = ids(n);
  const id = WARDROBE[wardrobeId(section, n, S.wColor)] ? wardrobeId(section, n, S.wColor) : all[0];
  const it = WARDROBE[id];
  const model = SECTION_MODELS[section][n - 1];
  const r = RARITY[it.rarity];
  return `<div class="wdetail" style="--rc:${r.color}">
    <button class="btn secondary small" data-a="wModel" data-v="">← Все модели</button>
    <h3>${esc(model.name)}</h3><div class="rar">${r.name} · ${priceLabel(it.price)}</div>
    <div class="wcolors">${all.map((cid) => {
      const c = model.colors[WARDROBE[cid].color - 1];
      return `<button class="wswatch ${cid === id ? 'on' : ''}" data-a="wColor" data-v="${WARDROBE[cid].color}" aria-label="${esc(c.name[model.gender])}"
        style="--a:${c.light};--b:${c.base};--c:${c.dark};--d:${c.accent}">${pet.items.includes(cid) ? '✓' : ''}</button>`;
    }).join('')}</div>
    <div class="item2" style="--rc:${r.color}">${wardrobeThumb(id, 'wthumb small')}<div class="nfo"><b>${esc(it.name)}</b>
      <div class="muted">${pet.equipped[it.slot] === id ? 'надето' : pet.items.includes(id) ? 'есть в гардеробе' : 'примерка: так будет на {коте|кошке}'}</div></div>
      ${buyButton(pet, id, it, pet.items.includes(id))}</div>
    ${it.slot === 'body' ? '<p class="muted center">Одежда и костюмы надеваются по одному</p>' : ''}
  </div>`;
}

/** Shop cards show the thing alone: fit the picture to what was drawn. */
function fitThumbs() {
  for (const svg of document.querySelectorAll('svg.wthumb')) {
    try {
      const b = svg.firstElementChild.getBBox();
      if (b.width && b.height) {
        const pad = Math.max(b.width, b.height) * .08;
        svg.setAttribute('viewBox', `${b.x - pad} ${b.y - pad} ${b.width + 2 * pad} ${b.height + 2 * pad}`);
      }
    } catch {}
  }
}

// ------------------------------------------------------------------ data loaders
async function loadTour() { try { S.tour = await api(`/api/tournament?chat=${S.chat}`); if (S.tab === 'games') render(); } catch (e) { toast(e.message); } }
async function loadFair() { try { S.fair = await api(`/api/fair?chat=${S.chat}`); if (S.tab === 'fair') render(); } catch (e) { toast(e.message); } }
async function loadPair() {
  S.pair = false;
  try { S.pair = await api(`/api/fair/pair?chat=${S.chat}`); } catch (e) { S.pair = { pair: null }; }
  if (S.tab === 'fair') render();
}

// ------------------------------------------------------------------ handlers
const handlers = {
  previewWardrobe: () => guarded(async () => {
    if (!DEV || !qs.has('wardrobe') || S.state?.pet?.status !== 'alive') return;
    const pet = S.state.pet;
    const { mountWardrobePreview } = await import('./wardrobe-v2/shop.js');
    if (S.state?.pet !== pet || S.tab !== 'shop') return;
    // DEV: buying, wearing and toys go through the usual game API (the server checks gender, covers, price, test mode)
    const after = (st) => { S.state = st; render(); return petData(S.state.pet); };
    const actions = {
      buy: async (item, currency) => {
        if (currency === 'coins') return after((await api('/api/buy', { chat: S.chat, item })).state);
        const r = await api('/api/stars/invoice', { chat: S.chat, item });
        if (!r.devPaid) throw new Error('Оплата звёздами здесь выключена');
        return after(r.state);
      },
      equip: async (item, on) => after(await api('/api/equip', { chat: S.chat, item, on })),
      toy: async (toy) => after(await api('/api/toy', { chat: S.chat, toy })),
      devToys: async () => after(await api('/api/dev/v3toys', { chat: S.chat })),
    };
    openSheet('<div data-wd-preview></div>', el => { clearWardrobePreview = mountWardrobePreview(el.firstElementChild, petData(pet), closeSheet, actions); });
    document.querySelector('#sheet .sheet-body').scrollTop = 0;
  }),
  pickChat: (v) => guarded(async () => { S.chat = Number(v); S.ctor = null; S.boxLook = null; S.tour = S.fair = S.pair = null; S.tab = 'pet'; await loadState(); }),
  openChannel: () => { const u = `https://t.me/${S.me.bot}?start=sub`; haptic(); u.startsWith('https://t.me/') && tg?.openTelegramLink ? tg.openTelegramLink(u) : window.open(u, '_blank'); },
  toggleSound: () => { sound.on = !sound.on; haptic(); render(); toast(sound.on ? '🔊 Звук включён' : '🔇 Без звука'); },
  switchChat: () => { S.chat = null; S.state = null; render(); },
  addToGroup: () => {
    const url = `https://t.me/${S.me.bot}?startgroup=cat`;
    if (!S.me.bot) return toast('Бот не запущен');
    tg?.openTelegramLink ? tg.openTelegramLink(url) : window.open(url);
  },
  tab: (v) => { S.tab = v; haptic(); if (v === 'games') S.tour = null; if (v === 'fair') { S.fair = null; S.pair = null; } render(); window.scrollTo(0, 0); },
  upgrades: () => { haptic(); clicker.sheet(); },
  // Tapping earns purrs (clicker.js), never coins or needs.
  poke: (_v, _el, event) => {
    const now = Date.now(), pet = S.state.pet;
    taps = now - tapAt < 1200 ? taps + 1 : 1;
    tapAt = now;
    poke(); haptic(taps % 10 ? 'soft' : 'medium');
    if (taps < 4 || taps % 5 === 0) catSfx.tap(pet);
    if (pet.status !== 'alive') return;
    if (clicker.tap(event) && taps % 10 === 0 && !pet.sleeping) liveRoom?.controller?.update(pet, 'pet');
  },
  shopTab: (v) => { S.shopTab = v; haptic(); render(); },
  wSec: (v) => { S.wSec = v; S.wModel = null; S.wColor = 1; haptic(); render(); },
  wModel: (v) => {
    S.wModel = v ? Number(v) : null;
    if (S.wModel) { // start from the colour already worn or owned
      const ids = Array.from({ length: COLORS_PER_MODEL }, (_, k) => wardrobeId(S.wSec, S.wModel, k + 1));
      const pet = S.state.pet;
      const mine = ids.find((id) => pet.equipped[wardrobeSlot()] === id) || ids.find((id) => pet.items.includes(id));
      S.wColor = mine ? WARDROBE[mine].color : 1;
    }
    haptic(); render(); if (S.wModel) document.querySelector('.pet-stage')?.scrollIntoView({ block: 'start' });
  },
  wColor: (v) => { S.wColor = Number(v); haptic(); render(); },
  createPair: () => guarded(async () => {
    askDm();
    const r = await api('/api/pair/create', {});
    S.me = await api('/api/me');
    S.chat = r.chat; S.tab = 'pet'; S.tour = S.fair = S.pair = null;
    await loadState(); hapticN('success');
  }),
  acceptInvite: () => guarded(async () => {
    askDm();
    const r = await api('/api/pair/join', { code: S.me.invite.code });
    S.me = await api('/api/me');
    S.me.invite = null;
    S.chat = r.chat; S.tab = 'pet';
    await loadState(); hapticN('success'); toast('💞 Теперь у вас общий котёнок!');
  }),
  sharePair: async () => {
    // Telegram 8.0+: send a card with a button that opens the game right in the private chat
    if (tg?.shareMessage && tg.isVersionAtLeast?.('8.0') && S.state.inviteLink) {
      try {
        const { id } = await api('/api/pair/share', { chat: S.chat });
        return tg.shareMessage(id, (sent) => { if (sent) { hapticN('success'); toast('💌 Приглашение отправлено'); } });
      } catch (e) { console.warn('shareMessage failed, falling back', e); }
    }
    const url = `https://t.me/share/url?url=${encodeURIComponent(pairLink())}&text=${encodeURIComponent('💞 Давай вместе растить котёнка? Он будет мяукать нам обоим 🐾')}`;
    if (tg?.openTelegramLink && S.state.inviteLink) tg.openTelegramLink(url); else window.open(url, '_blank');
  },
  copyPair: async () => { try { await navigator.clipboard.writeText(pairLink()); toast('🔗 Ссылка скопирована'); } catch { prompt('Скопируй ссылку:', pairLink()); } },
  devPanel: async () => {
    const { log } = await api(`/api/dev/log?chat=${S.chat}`).catch(() => ({ log: [] }));
    const pet = S.state.pet;
    openSheet(`<h3>🧪 Пробная версия</h3>
      <p class="muted" style="margin-top:-4px">Тут всё отдельно от настоящего бота. Покупки за ⭐ бесплатные. Кнопки перематывают время, чтобы быстро посмотреть рост, привычки и игры.</p>
      <div class="dev-grid">
        <button class="btn small" data-d="advance:1">⏩ +1 день</button>
        <button class="btn small" data-d="advance:7">⏩ +7 дней</button>
        <button class="btn small" data-d="advance:30">⏩ +30 дней</button>
        <button class="btn small blue" data-d="meow">🐾 Мяу сейчас</button>
        <button class="btn small green" data-d="coins">🪙 +300 монет</button>
        <button class="btn small secondary" data-d="reset">🔄 Начать заново</button>
      </div>
      ${pet ? `<p class="muted center">Возраст: ${pet.age ? pet.age.days : 0} дн</p>` : ''}
      <h3 style="margin-top:14px">💬 Что бот написал бы в чат</h3>
      <div class="dev-log">${log.length ? log.map((m) => `<div class="msg"><div>${esc(m.text).replace(/\n/g, '<br>')}</div><span>${ago(m.at)}</span></div>`).join('') : '<p class="muted">Пока ничего</p>'}</div>`,
    (el) => el.querySelectorAll('[data-d]').forEach((b) => { b.onclick = () => guarded(async () => {
      const [cmd, arg] = b.dataset.d.split(':');
      if (cmd === 'reset' && !confirm('Удалить питомца и начать с коробки?')) return;
      S.state = await api(`/api/dev/${cmd}`, { chat: S.chat, days: Number(arg) });
      S.tour = S.fair = S.pair = null; S.ctor = null;
      closeSheet(); render(); toast(cmd === 'advance' ? `⏩ +${arg} дн` : 'Готово');
      if (cmd === 'advance' || cmd === 'meow') setTimeout(() => handlers.devPanel(), 400);
    }); }));
  },
  want: (id) => guarded(async () => {
    const reaction = { food: 'feed', play: 'play', cuddle: 'pet', litter: 'litter' }[S.state.pet.want?.kind];
    const r = await api('/api/want', { chat: S.chat, id: Number(id) });
    S.state = r.state; hapticN('success'); render(r.done ? reaction : undefined); r.done ? catSfx.pet(S.state.pet) : catSfx.tap(S.state.pet); poke(); floatFx(r.done ? '😻' : '💗'); toast(r.toast);
  }),
  buyStars: (id) => buyStars(id, '⭐ Спасибо! Подарок уже у {кота|кошки} 😻'),

  setLook: (v) => {
    const [k, val] = v.split('|');
    S.ctor.look[k] = k === 'cheeks' ? val === 'true' : val;
    haptic(); render();
  },
  openBox: () => guarded(async () => {
    S.state = await api('/api/create', { chat: S.chat, random: true });
    S.boxLook = null; S.jump = true; hapticN('success'); render(); rareToast(); catSfx.hatch();
  }),
  reroll: () => guarded(async () => { S.state = await api('/api/restyle', { chat: S.chat, random: true }); S.jump = true; haptic('medium'); render(); rareToast(); catSfx.hatch(); }),
  rename: () => {
    const pet = S.state.pet;
    openSheet(`<h3>✏️ Как назовём?</h3><input class="name-input" id="newName" maxlength="20" value="${esc(pet.name)}">
      <button class="btn block" style="margin-top:12px" data-x="ok">Сохранить</button>`, (el) => {
      const inp = el.querySelector('#newName'); setTimeout(() => inp.focus(), 50);
      el.querySelector('[data-x=ok]').onclick = () => guarded(async () => { S.state = await api('/api/restyle', { chat: S.chat, name: inp.value }); closeSheet(); render(); toast(`Теперь {его|её} зовут ${S.state.pet.name} 💕`); });
    });
  },
  wish: () => {
    haptic();
    openSheet(`<h3>💡 Чего не хватает игре?</h3><textarea class="name-input wish-input" id="wish" rows="3" maxlength="1000" placeholder="Например: хочу лежанку у окна"></textarea>
      <button class="btn block" style="margin-top:12px" data-x="ok">Отправить</button>
      <p class="muted center" style="margin:10px 0 0">Прочтёт автор игры, твоего имени он не увидит.<br>Стереть свои пожелания: /feedback delete боту</p>`, (el) => {
      const inp = el.querySelector('#wish');
      inp.value = S.wish || ''; // a tap past the sheet must not lose the words
      inp.oninput = () => { S.wish = inp.value; };
      setTimeout(() => inp.focus(), 50);
      el.querySelector('[data-x=ok]').onclick = () => guarded(async () => {
        await api('/api/wish', { chat: S.chat, text: inp.value });
        S.wish = ''; closeSheet(); hapticN('success'); toast('😻 Мрр, запомнил{|а}!');
      });
    });
  },
  customOpen: () => { S.ctor = { look: { ...S.state.pet.look }, gender: S.state.pet.gender }; haptic(); render(); window.scrollTo(0, 0); },
  customCancel: () => { S.ctor = null; render(); },
  setGender: (v) => { S.ctor.gender = v; haptic(); render(); },
  customSave: () => guarded(async () => { S.state = await api('/api/restyle', { chat: S.chat, look: S.ctor.look, gender: S.ctor.gender }); S.ctor = null; S.jump = true; hapticN('success'); render(); window.scrollTo(0, 0); }),
  reveal: (id) => buyStars(`reveal:${id}`, '🔓 Раскрыто!'),
  moveCat: () => guarded(async () => {
    const pet = S.state.pet;
    const mv = S.state.move;
    const { targets } = await api(`/api/move/targets?chat=${S.chat}`);
    openSheet(`<h3>🧳 Переезд в другую группу</h3>
      <p class="muted" style="margin-top:-4px">{Кот переедет|Кошка переедет} со всеми вещами, монетками и медалями. Здесь станет пусто — можно будет взять нового котёнка. В каждой группе — только одна кошка.</p>
      <p class="muted">🤫 Чаты не узнают, что это ты… если кто-то не заплатит ⭐, чтобы узнать.</p>
      ${!mv.ok ? `<div class="heal-banner">${esc(mv.reason)}</div>` : ''}
      ${targets.length ? targets.map((t) => `<button class="food" data-to="${t.chat_id}" ${t.busy || !mv.ok ? 'disabled' : ''}><span class="em">${t.busy ? '🐈' : '🏠'}</span><div style="flex:1"><b>${esc(t.title)}</b><div class="muted">${t.busy ? `там уже живёт ${esc(t.pet_name || 'кошка')}` : 'свободно — можно переехать'}</div></div></button>`).join('')
        : '<p class="center">Других групп с ботом пока нет.</p>'}
      <p class="muted center">Нет нужной группы? Добавь туда бота и открой игру оттуда — она появится в списке.</p>
      <button class="btn secondary block" data-x="add">➕ Добавить бота в группу</button>`,
    (el) => {
      el.querySelector('[data-x=add]').onclick = () => handlers.addToGroup();
      el.querySelectorAll('[data-to]').forEach((b) => { b.onclick = () => {
        const title = b.querySelector('b').textContent;
        el.innerHTML = `<h3>Точно унести {кота|кошку} в «${esc(title)}»?</h3><p class="muted">Вернуть можно будет не раньше чем через ${MOVE.cooldownHours} ч.</p>
          <div class="row"><button class="btn secondary" style="flex:1" data-y="no">Остаться</button><button class="btn" style="flex:1" data-y="yes">🧳 Унести</button></div>`;
        el.querySelector('[data-y=no]').onclick = closeSheet;
        el.querySelector('[data-y=yes]').onclick = () => guarded(async () => {
          const r = await api('/api/move', { chat: S.chat, to: Number(b.dataset.to) });
          closeSheet(); hapticN('success');
          S.me = await api('/api/me');
          S.chat = r.to; S.tour = S.fair = S.pair = null; S.tab = 'pet';
          await loadState(); toast(`🧳 ${pet.name} переехала!`);
        });
      }; });
    });
  }),
  warm: () => guarded(async () => {
    const r = await api('/api/warm', { chat: S.chat });
    S.state = r.state; hapticN('success'); render();
    r.hatched ? catSfx.hatch() : catSfx.warm();
    toast(r.hatched ? '🏠 Приютили! Теперь это {кот|кошка} чата' : `🤲 Мрр! ${r.warmers}/${r.need}`);
  }),
  shareEgg: () => share(`🥺 К нашему чату прибился котёнок «${S.state.pet.name}»! Зайди приласкать — нужно, чтобы он решился остаться 🐈`),
  shareFair: () => share('🐈 Заведи кошку своему чату и приходи на кошачью выставку!'),

  act: (kind) => {
    const pet = S.state.pet;
    if (pet.sleeping && (kind === 'feed' || kind === 'play')) { toast(`${pet.name} спит 😴 Тсс!`); return; }
    if (kind === 'feed' || kind === 'play') {
      const k = kind === 'feed' ? 'food' : 'toy';
      const free = kind === 'feed' ? 'kibble' : 'paper';
      const own = (id) => id === free || (kind === 'feed' ? pet.inv[id] > 0 : !!pet.toys[id]);
      const list = Object.entries(ITEMS).filter(([id, it]) => it.kind === k && own(id));
      // V3 toys (toy_01…toy_50): the one the cat played with last comes first
      if (kind === 'play') {
        const v3 = Object.entries(V3_TOYS).filter(([id]) => own(id)).map(([id, t]) => [id, { ...t, icon: `./wardrobe-v2/svg/toys/${id}.svg` }]);
        v3.sort(([a], [b]) => (b === pet.activeToy) - (a === pet.activeToy));
        list.unshift(...v3);
      }
      const cnt = (id) => (id === free ? '∞' : kind === 'feed' ? `×${pet.inv[id]}` : pet.toys[id] === -1 ? '∞' : `${pet.toys[id]} игр`);
      openSheet(`<h3>${kind === 'feed' ? `Что съест ${esc(pet.name)}?` : `С чем поиграет ${esc(pet.name)}?`}</h3>${list.map(([id, it]) => `<button class="food" data-it="${id}"><span class="em">${it.icon ? `<img src="${it.icon}" alt="" width="30" height="30" onerror="this.replaceWith('${it.emoji}')">` : it.emoji}</span><div style="flex:1"><b>${it.name}</b><div class="muted">${esc(it.desc || '')}</div></div><span class="muted">${cnt(id)}</span></button>`).join('')}
        <button class="btn secondary block" data-shop="1" style="margin-top:6px">🛍️ ${kind === 'feed' ? 'Деликатесы' : 'Игрушки'} в магазине</button>
        <p class="muted center">Осталось сегодня: ${S.state.me.limits[kind]}/${LIMITS[kind]}</p>`,
        (el) => {
          el.querySelectorAll('[data-it]').forEach((b) => { b.onclick = () => { closeSheet(); doAct(kind, b.dataset.it); }; });
          el.querySelector('[data-shop]').onclick = () => { closeSheet(); S.tab = 'shop'; S.shopTab = k; render(); window.scrollTo(0, 0); };
        });
      return;
    }
    doAct(kind);
  },
  play: (game) => startGame(game),
  buy: (id) => guarded(async () => { const r = await api('/api/buy', { chat: S.chat, item: id }); S.state = r.state; hapticN('success'); toast(`Куплено: ${r.got} ✨`); render(); }),
  equip: (v) => guarded(async () => { const [id, on] = v.split('|'); S.state = { ...S.state, ...(await api('/api/equip', { chat: S.chat, item: id, on: on === '1' })) }; haptic(); render(); }),
  fairRegister: () => guarded(async () => { S.fair = await api('/api/fair/register', { chat: S.chat }); hapticN('success'); toast('Записаны на выставку! 🏆'); render(); }),
  vote: (v, el) => guarded(async () => {
    el.classList.add('win'); haptic('medium');
    const r = await api('/api/fair/vote', { chat: S.chat, winner: Number(v) });
    S.fair.votesToday = r.votesToday;
    S.state.pet.coins += 1;
    await new Promise((res) => setTimeout(res, 250));
    S.pair = null; render();
  }),
};

function rareToast() {
  const b = breedInfo(S.state.pet?.breed);
  if (['rare', 'veryrare', 'legendary'].includes(b.tier)) { hapticN('success'); toast(`${b.tier === 'legendary' ? '👑 Невероятно!' : '✨ Повезло!'} ${b.title} — ${b.name.toLowerCase()}`); }
}

function buyStars(item, thanks) {
  return guarded(async () => {
    const r = await api('/api/stars/invoice', { chat: S.chat, item });
    if (r.devPaid) { S.state = r.state; hapticN('success'); toast(`(тест) ${thanks}`); render(); return; }
    if (!tg?.openInvoice) { toast('Оплата доступна только в Telegram'); return; }
    tg.openInvoice(r.link, (status) => {
      if (status === 'paid') { hapticN('success'); toast(thanks); setTimeout(() => loadState().catch(() => {}), 1200); }
      else if (status === 'failed') toast('Оплата не прошла');
    });
  });
}

async function doAct(kind, item) {
  await guarded(async () => {
    const r = await api('/api/act', { chat: S.chat, kind, food: kind === 'feed' ? item : undefined, toy: kind === 'play' ? item : undefined });
    S.state = r.state;
    render(kind, kind === 'play' ? item : undefined);
    hapticN('success');
    catSfx[kind]?.(S.state.pet);
    poke();
    floatFx(r.msg);
    if (r.want?.toast) setTimeout(() => toast(`«Мяу» услышано! ${r.want.toast}`), 300);
  });
}

async function startGame(game) {
  if (S.busy) return;
  let sid;
  try { ({ sid } = await api('/api/game/start', { chat: S.chat, game })); } catch (e) { toast(e.message); return; }
  runGame(game, {
    color: S.state.pet.look.fur,
    pet: S.state.pet,
    onEnd: async (score) => {
      if (score === null) return;
      try {
        const r = await api('/api/game/finish', { sid, score });
        const g = GAMES[game];
        const rw = r.rewards;
        openSheet(`<h3>${g.emoji} ${g.name}</h3>
          <div class="result-big">${r.score}</div>
          <p class="center" style="margin:0;font-weight:700">${r.newRecord ? '🎉 Новый рекорд недели!' : `Рекорд недели: ${r.best}`}</p>
          ${rw ? `<div class="rewards"><span>+${rw.coins} 🪙</span><span>+${rw.xp} опыта</span><span>+${rw.gain} ${rw.stat === 'strength' ? '💪 силы' : '🐾 ловкости'}</span><span>+${rw.mood} 😸</span></div>${rw.next ? `<p class="muted center" style="margin:4px 0 0">${rw.coins ? 'Больше монет' : 'Монеты'} с ${rw.next} очков</p>` : ''}` : (S.state.pet.status === 'egg' ? '<p class="muted center">Очки пошли в турнир чатов. Монеты и опыт начнутся, когда котёнка приютят 🐾</p>' : '<p class="muted center">Награды на сегодня собраны, но очки в турнир засчитаны</p>')}
          ${r.chatRank ? `<p class="center">Ваш чат: <b>${r.chatRank} место</b> из ${r.chats}</p>` : ''}
          <div class="row"><button class="btn secondary" style="flex:1" data-x="share">📣 Похвастаться</button><button class="btn" style="flex:1" data-x="again">🔁 Ещё раз</button></div>`,
        (el) => {
          el.querySelector('[data-x=again]').onclick = () => { closeSheet(); startGame(game); };
          el.querySelector('[data-x=share]').onclick = () => share(`${g.emoji} Я набрал ${r.score} в «${g.name}» за чат «${S.state.chat.title}»! Наш чат на ${r.chatRank} месте. Побьёшь? 😏`);
        });
        S.tour = null;
        S.state = await api(`/api/state?chat=${S.chat}`);
        render();
      } catch (e) { toast(e.message); }
    },
  });
}

boot();
