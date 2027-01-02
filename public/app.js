import { petSVG } from './pet.js';
import { catSVG, poseFor, emotionFor } from './cat-live.js';
import { runGame, STAT_LABEL, leftTime, tourStatus, rewardsLine, playerRows, resultSheet, bragText, leagueTabs, leaguePrizes, gameItem, newFirst, faceCache, fillAvatars, fairStatus, fairPrizes, catGames, wholeGames, tourGo } from './games.js';
import { createClicker, clickHud, clickRow } from './clicker.js';
import { catSfx, sound } from './sfx.js';
import { shopEarn } from './shop-earn.js';
import {
  LOOK, LOOK_LABELS, randomLook, randomName, randomGender, g, MOVE, ITEMS, SHOP_TABS, RARITY, WANTS, LIMITS, STAGES, HABITS, habitName, GAMES, PLAY_GAMES, gamePoints, GROW_DAYS, breedInfo, FAIR_CATEGORIES, FAIR_WEIGHTS, fairCategoryName, plural, itemEffects, CLICK_REWARD_COINS,
  homeRow, warmRule, WAIT_GAMES, purrRule, toyTimes, TRAIT_PERKS,
} from './shared.js';
import { V3_TOYS } from './wardrobe-v2/toys.js';
import { thumbnail } from './wardrobe-v2/render.js';
import { startHints, earlyChat, firstChat, chatOfStart, tabOfStart } from './boot-chat.js';

const tg = window.Telegram?.WebApp;
const qs = new URLSearchParams(location.search);
const DEV = qs.has('dev');
const PAIRS = true; // «котёнок на двоих»: дом-пара по приглашению, «мяу» обоим в личку
const initData = tg?.initData || '';
const $app = document.getElementById('app');

// shut: group homes that did not open this time (their row in «Твои котики» offers «🗑 Удалить», homeRow); toWant: «Игры» opened for
// the play «мяу», scrolled to it once the tournament is in (render)
const S = { me: null, chat: null, state: null, tab: 'pet', shopTab: 'wear', tour: null, league: null, gameOpen: null, toWant: false, fair: null, pair: null, fairLeague: null, ctor: null, busy: false, shut: new Set() };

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
  if (stale) return; // the whole screen already says it (staleLogin)
  const t = document.getElementById('toast');
  t.textContent = g(S.state?.pet?.gender, text);
  t.classList.add('show');
  clearTimeout(toast.tm);
  toast.tm = setTimeout(() => t.classList.remove('show'), 2600);
}

/** A part of the game loaded on demand (the room, the gallery, the card, the gift, the fitting room). An update restarts the
 *  server for about a minute; a load that fails then is kept failed by the browser until the page reloads, and the player saw
 *  «Failed to fetch dynamically imported module» (the owner, 31.12). So: one more try with a fresh address, then the app
 *  reloads itself (at most once in 30 s), and the words on the screen are the game's own. */
const LAZY_RELOAD = 'lazy-reload-at';
async function lazy(path) {
  try { return await import(path); } catch {}
  await new Promise((r) => setTimeout(r, 1500));
  try { return await import(`${path}?retry=${Date.now()}`); } catch {}
  let again = false;
  try { again = Date.now() - Number(sessionStorage.getItem(LAZY_RELOAD) || 0) > 30e3; if (again) sessionStorage.setItem(LAZY_RELOAD, String(Date.now())); } catch {}
  if (again) { setTimeout(() => location.reload(), 1200); throw new Error('🔄 Игра обновилась — перезагружаю…'); }
  throw new Error('Нет связи с игрой. Попробуй через минуту 🐾');
}

/** Telegram's login lives a day (src/telegram.js). An app left open longer is refused every request, and a reload keeps the
 *  same old login: the whole screen says to open the game again, with a button that closes it, and nothing more is asked
 *  (its poll every 30 s filled the server's log, 1.01; taps were lost under «Открой игру из Telegram»). */
let stale = '';
function staleLogin(text) {
  if (stale) return;
  stale = text;
  chrome('#230c1c');
  window.bootScreen(text, 'close');
}

async function api(path, body) {
  if (stale) throw new Error(stale);
  const headers = { 'content-type': 'application/json' };
  if (initData) headers.authorization = `tma ${initData}`;
  else if (DEV) {
    const uid = qs.get('uid') || '1';
    headers['x-dev-user'] = `${uid}:${encodeURIComponent(qs.get('name') || `Игрок ${uid}`)}`;
  }
  let res;
  try {
    res = await fetch(path, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined, keepalive: path === '/api/tap' });
  } catch {
    // no answer at all: no network, or the server restarting after an update (about a minute). The browser's words
    // («Failed to fetch», «Load failed») are not for players; a TypeError still, boot() says «Нет связи с кошкой» by it.
    throw new TypeError('Нет связи с игрой. Попробуй через минуту 🐾');
  }
  const data = await res.json().catch(() => ({ error: 'Сеть недоступна' }));
  if (!res.ok) {
    const e = new Error(data.error || 'Ошибка'); e.status = res.status;
    if (res.status === 401 && data.stale) staleLogin(e.message);
    throw e;
  }
  return data;
}

async function guarded(fn) {
  if (S.busy) return;
  S.busy = true;
  try { await fn(); } catch (e) { hapticN('error'); toast(e.message); } finally { S.busy = false; }
}

// link: this home by default; an invitation to other chats gets the game without a home (homeLink), or they land in a stranger's
function share(text, link = S.state?.link) {
  if (!link) { toast('Ссылка появится, когда бот запущен'); return; }
  const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent(text)}`;
  if (tg?.openTelegramLink) tg.openTelegramLink(url); else window.open(url, '_blank');
}

/** «Похвастаться», «Пригласить», «Зайди погладить»: Telegram 8.0+ sends a card the server makes (the cat, one line, one button),
 *  like the box of «Позвать». A bare link got Telegram's big preview under it; older apps and a failure still send it. */
async function shareCard(kind, extra, text, link) {
  if (tg?.shareMessage && tg.isVersionAtLeast?.('8.0')) {
    try {
      const r = await api('/api/share/card', { chat: S.chat, kind, ...extra });
      if (!r.id) { toast('(тест) Карточка готова, бот без токена её не отправил'); return; }
      return tg.shareMessage(r.id, (sent) => { if (sent) { hapticN('success'); toast('📣 Отправлено'); } });
    } catch (e) { console.warn('card share failed, falling back', e); }
  }
  share(text, link);
}

// Telegram opens its chat picker (shareMessage) only right after a tap, and the card behind it (the twitching box) takes the server a
// while to draw: 14 s on a first «💌 Позвать половинку» (the owner, 1.01: «не нажимается»). So the card is made while its button is
// on screen (render → prepareShares), and a tap shares it at once; not ready yet, the tap opens Telegram's picker with the link.
const PREP_TTL = 20 * 60e3; // the picture behind the card waits on the server for an hour (keepPic)
const prepared = new Map(); // `${route} ${chat}` -> { id, at } or { wait } while the server draws
function prepareShare(route) {
  if (!tg?.shareMessage || !tg.isVersionAtLeast?.('8.0')) return;
  const key = `${route} ${S.chat}`, have = prepared.get(key);
  if (have && (have.wait || Date.now() - have.at < PREP_TTL)) return;
  const wait = api(route, { chat: S.chat })
    .then((r) => { if (r?.id) prepared.set(key, { id: r.id, at: Date.now() }); else prepared.delete(key); })
    .catch(() => prepared.delete(key));
  prepared.set(key, { wait });
}
/** The card made for this home, used once: the next tap gets a fresh one. */
function takePrepared(route) {
  const key = `${route} ${S.chat}`, have = prepared.get(key);
  if (!have?.id) return null;
  prepared.delete(key);
  if (Date.now() - have.at >= PREP_TTL) return null;
  prepareShare(route);
  return have.id;
}
/** The box's call buttons on screen get their card ready. */
function prepareShares() {
  if ($app.querySelector('[data-a=sharePair]')) prepareShare('/api/pair/share');
  if ($app.querySelector('[data-a=shareEgg]')) prepareShare('/api/box/share');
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
let onSheetClose; // what a sheet leaves running stops with it (the microphone of «💡 Идея»)
function openSheet(html, bind) {
  clearWardrobePreview?.();
  clearWardrobePreview = undefined;
  onSheetClose?.();
  onSheetClose = undefined;
  const sheet = document.getElementById('sheet');
  sheet.querySelector('.sheet-body').classList.remove('tall');
  sheet.querySelector('.sheet-body').innerHTML = g(S.state?.pet?.gender, html);
  sheet.classList.remove('hidden');
  sheet.querySelector('.sheet-bg').onclick = closeSheet;
  bind?.(sheet.querySelector('.sheet-body'));
}
function closeSheet() {
  clearWardrobePreview?.();
  clearWardrobePreview = undefined;
  onSheetClose?.();
  onSheetClose = undefined;
  document.getElementById('sheet').classList.add('hidden');
}

const petData = (p) => ({ ...p, sleeping: p.sleeping, want: p.want?.kind || null });

const fmtSec = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
/** A screenshot or a photo for a wish: at most 1600 px on its long side, a JPEG of a few hundred KB (src/wishes.js takes 2.5 MB). */
async function shrinkPicture(file) {
  const url = URL.createObjectURL(file);
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    const k = Math.min(1, 1600 / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    for (const q of [0.82, 0.7, 0.55]) { const d = c.toDataURL('image/jpeg', q); if (d.length < 3.2e6) return d; }
    throw new Error('Картинка слишком большая');
  } catch (e) { throw new Error(e.message === 'Картинка слишком большая' ? e.message : 'Не получилось открыть картинку'); }
  finally { URL.revokeObjectURL(url); }
}
/** A voice of a minute at most for a wish, recorded in the app: the recorder, or null where the app gives no microphone (then
 *  the chat with the bot). done({ data, sec, url }) once stopped, null for a slip of a second; tick(seconds) while it records. */
async function startVoice(done, tick) {
  const type = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm;codecs=opus', 'audio/webm'].find((t) => window.MediaRecorder?.isTypeSupported?.(t));
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return null; }
  let rec;
  try { rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined); } catch { stream.getTracks().forEach((t) => t.stop()); return null; }
  const chunks = [], t0 = Date.now();
  const iv = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); tick(s); if (s >= 60 && rec.state === 'recording') rec.stop(); }, 250);
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  rec.onstop = () => {
    clearInterval(iv);
    stream.getTracks().forEach((t) => t.stop());
    const blob = new Blob(chunks, { type: (rec.mimeType || type || 'audio/webm').split(';')[0] });
    const sec = Math.max(1, Math.round((Date.now() - t0) / 1000));
    if (blob.size < 800) return done(null);
    const r = new FileReader();
    r.onload = () => done({ data: r.result, sec, url: URL.createObjectURL(blob) });
    r.onerror = () => done(null);
    r.readAsDataURL(blob);
  };
  rec.start(250);
  tick(0);
  return rec;
}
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
  // A home known before /api/me (?chat, a «g…» link, the last visit) gets its cat asked for at the same time (boot-chat.js).
  // A miss stays silent: the answer is dropped and the usual request follows, with its reason for a stranger's home.
  const hints = startHints({ initData, search: location.search, dev: DEV, last: localStorage.getItem('chat'), lastBy: localStorage.getItem('chatBy') });
  const early = earlyChat(hints);
  try {
    const me = api(`/api/me${DEV && qs.get('invite') ? `?invite=${encodeURIComponent(qs.get('invite'))}` : ''}`);
    const earlyState = early && api(`/api/state?chat=${early}`).catch(() => null);
    S.me = await me;
    if (PAIRS && S.me.invite && !S.me.invite.mine) { $app.innerHTML = inviteScreen(); bind(); return; }
    if (S.me.invite?.mine) { S.chat = S.me.invite.chat; await openFirstChat(); return; }
    if (PAIRS && (S.me.goPair || (DEV && qs.get('go') === 'pair'))) { history.replaceState(null, '', location.pathname); return handlers.createPair(); }
    S.chat = firstChat(S.me, hints);
    // a button that names a tab too («g…-games»: the play «мяу» in the chat) opens its home there
    if (S.chat && S.chat === chatOfStart(hints.start)) S.tab = tabOfStart(hints.start) || S.tab;
    S.toWant = S.tab === 'games';
    if (S.chat) await openFirstChat(S.chat === early ? earlyState : null); else render();
  } catch (e) {
    window.bootScreen(e instanceof TypeError ? 'Нет связи с кошкой' : e.message, 'retry');
  } finally {
    if (!document.querySelector('.boot')) chrome('#fff7ec');
  }
  setInterval(() => { if (!document.hidden && S.chat && S.tab === 'pet' && !S.busy && !document.querySelector('.game-overlay')) loadState().catch(() => {}); }, 30000);
}

/** The cat of S.chat on the screen. `early`: its state asked for at start together with /api/me, null if that failed. */
async function loadState(early) {
  S.state = (await early) || await api(`/api/state?chat=${S.chat}`);
  // a group that became a supergroup answers under its new id (an old button in the chat named the old one): the home is that one
  if (S.state.chat?.id && S.state.chat.id !== S.chat) S.chat = S.state.chat.id;
  S.shut.delete(S.chat);
  localStorage.setItem('chat', S.chat);
  localStorage.setItem('chatBy', S.me.user.id); // the next start asks for this home early only for the same person
  render();
}

/** The first cat at start. A button from someone else's home (a forwarded «мяу», a shared score, a chat the bot left)
 * must not end on an error whose «Позвать ещё раз» opens the same home again: show the player's own cats and why. */
async function openFirstChat(early) {
  try {
    await loadState(early);
  } catch (e) {
    if (e.status !== 400) throw e;
    if (Number(localStorage.getItem('chat')) === S.chat) localStorage.removeItem('chat');
    S.shut.add(S.chat); // one of the player's own homes gets «🗑 Удалить» in the list
    S.chat = null; S.state = null; S.notice = e.message;
    render();
  }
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
  lazy('./room.js').then(({ mountRoom }) => {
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

/** The name over the room gets smaller until it fits its pill, so a word never breaks inside.
 * A long name of several words may take two lines, broken between the words. The age line shrinks the same way. */
function fitIdentity() {
  const name = $app.querySelector('.room-identity .pet-name');
  if (!name) return;
  const lines = (el) => { const r = document.createRange(); r.selectNodeContents(el); return r.getClientRects().length; };
  const fit = (el, min) => {
    let k = 1;
    el.style.removeProperty('--fit');
    while (k > min && (el.scrollWidth > el.clientWidth + 1 || (el.classList.contains('two') && lines(el) > 2))) {
      k = Math.round((k - 0.03) * 100) / 100;
      el.style.setProperty('--fit', k);
    }
    return k;
  };
  name.classList.remove('two');
  if (fit(name, 0.4) < 0.7 && /\s/.test(name.textContent.trim())) { name.classList.add('two'); fit(name, 0.4); }
  fit(name.nextElementSibling, 0.6);
}
addEventListener('resize', fitIdentity);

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
  fitIdentity();
  document.querySelectorAll('[data-keep]').forEach((el) => { if (keep[el.dataset.keep]) el.scrollLeft = keep[el.dataset.keep]; });
  window.scrollTo(0, y);
  // came for the play «мяу» (its button here or in the chat): the «мяу» and the games under it in sight, once
  if (S.toWant && S.tab === 'games' && S.tour) {
    S.toWant = false;
    const want = $app.querySelector('.game-want');
    if (want) window.scrollTo(0, want.getBoundingClientRect().top + window.scrollY - 6);
  }
  fitTopbar();
  bind();
  prepareShares();
  clicker.sync();
  maybeGift();
  syncMuseum();
  // faces as they are seen: who holds each game's record (before «👑 Аня 1240») and the opened game's five; a closed one waits
  if (S.tab === 'games' && S.tour) for (const el of $app.querySelectorAll('.game-crown, .game-item.open .game-panel')) fillAvatars(el, faceOf);
}

/** Under the gallery's hall (it covers the screen above the tab bar); seen only if the hall could not open. */
function galleryTab() {
  return `<div class="card gallery-wait"><p class="muted">🖼️ Галерея {котика|кошечки} не открылась</p><button class="btn block" data-a="gallery">Открыть ещё раз</button></div>`;
}

/** The gallery is a tab (the owner, 1.01): its hall (public/gallery.js) opens with the tab over the screen, the tab bar stays
 *  on top; another tab or another home closes it, and its own «back» (Telegram's button) returns to the tab before. */
let museum = null, beforeGallery = 'pet';
function syncMuseum() {
  const want = !!S.chat && S.tab === 'gallery' && S.state?.pet?.status === 'alive';
  if (museum && (!want || museum.chat !== S.chat)) { const m = museum; museum = null; m.close(); }
  if (want && !museum) openMuseum();
}
function openMuseum() {
  const m = museum = { chat: S.chat, close: () => {} };
  lazy('./gallery.js').then(({ openGallery }) => {
    if (museum !== m) return; // the tab was left while the hall loaded
    return openGallery({
      api, chat: S.chat, me: S.me.user.id, pair: S.state.chat?.kind === 'pair', pet: petData(S.state.pet), toast, haptic, share, homeLink: S.state.homeLink, tg,
      tab: true, handle: m,
      title: S.state.chat?.title, onHome: () => handlers.switchChat(), goTab: (t) => handlers.tab(t),
      onClose: () => { if (museum !== m) return; museum = null; if (S.tab === 'gallery') { S.tab = beforeGallery; render(); } },
    });
  }).catch((e) => { if (museum === m) museum = null; toast(e.message); });
}

/** A box from the author waits in this home (state.gift, src/gifts.js): the overlay of public/gift.js, once per visit.
 *  The first one to tap it opens it for the cat; anyone later sees what was inside and who opened it, once. */
let giftShown = null;
function maybeGift() {
  const gift = S.state?.gift, pet = S.state?.pet;
  if (!gift || pet?.status !== 'alive' || !S.chat) return;
  const key = `${S.chat}:${pet.id}:${gift.campaign}`;
  if (giftShown === key) return;
  giftShown = key;
  catSfx.giftReady(); // the magic sound is ready when the lid flies off
  const chat = S.chat;
  lazy('./gift.js').then(({ showGift }) => {
    if (S.chat !== chat || S.state?.pet?.id !== pet.id) return;
    showGift({
      gift, pet: petData(pet), toast, sfx: () => { catSfx.gift(); hapticN('success'); },
      open: async () => { const r = await api('/api/gift/open', { chat }); S.state = r.state; return r; },
      wear: async (id) => { S.state = await api('/api/equip', { chat, item: id, on: true }); toast('Надето 👗'); },
      close: () => { if (S.chat === chat) render(); },
    });
  }).catch((e) => console.warn('gift', e));
}

/** The chat name in the back button matters more than the word «Идея»: when the name is cut, 💡 stays alone.
 *  When only a few letters are left even then (the admin's 🔔 chip, a long coin count, 320 px), the pills get slimmer. */
function fitTopbar() {
  const bar = $app.querySelector('.topbar'), name = bar?.querySelector('.chat-back b');
  if (!name || !bar.querySelector('.wish-word')) return;
  bar.classList.remove('tight', 'tighter');
  const cut = () => name.scrollWidth > name.clientWidth + 1;
  bar.classList.toggle('tight', cut());
  bar.classList.toggle('tighter', cut() && name.clientWidth < 3.5 * parseFloat(getComputedStyle(name).fontSize));
}
addEventListener('resize', fitTopbar);

// event delegation: data-a="action" data-v="value"
function bind(root = $app) {
  root.querySelectorAll('[data-a]').forEach((el) => {
    el.onclick = (e) => { e.stopPropagation(); handlers[el.dataset.a]?.(el.dataset.v, el, e); };
  });

}

// ------------------------------------------------------------------ screens
const channelBtn = () => (S.me?.bot ? `<button class="btn secondary block channel-btn" data-a="openChannel">📣 Подписаться на разработчика</button>` : '');
/** Back to «Твои котики»: a game button with the chat's name; `dot` is the blinking «назвать дом» for the heart of the home. */
const backBtn = (dot = '') => {
  const title = esc(S.state.chat?.title);
  return `<button class="chat-back" data-a="switchChat" aria-label="К моим котикам: ${title}"><svg class="cb-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5.5 8 12l6.5 6.5"/></svg>${dot}<b>${title}</b></button>`;
};

function chatsScreen() {
  const chats = S.me.chats;
  const notice = S.notice ? `<p class="notice" role="status">🐾 ${esc(S.notice)}</p>` : '';
  if (!chats.length) {
    // first visit: the whole screen is one action — send the box with a kitten to a group
    return `<div class="screen">${notice}<div class="card pet-stage box-stage" style="margin-top:20px">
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
  // the order is the last visit's; a row says who lives there and, on the right, only what waits for you (homeRow)
  return `<div class="screen">${notice}
    <div class="homes-head"><h2>Твои котики</h2><span>${chats.length}</span></div>
    ${chats.map(homeCard).join('')}
    <div class="section-title">Ещё котик</div>
    <div class="more-cats">
      <button class="btn" data-a="addToGroup">📦 В группу<small>котёнок всему чату</small></button>
      ${PAIRS ? '<button class="btn blue" data-a="createPair">💞 На двоих<small>мяукает вам в личку</small></button>' : ''}
    </div>
    ${channelBtn()}
    ${DEV ? `<button class="btn secondary block" style="margin-top:10px" data-a="pickChat" data-v="-100500">🧪 Тестовый чат</button>` : ''}
  </div>`;
}

/** A home in «Твои котики»: the whole row opens it; the heart of the home names the house in a strip at the bottom.
 *  A group home one cannot get into (homeRow's del) is grey and has «🗑 Удалить» on the right instead. */
function homeCard(c) {
  const { title, sub, pill, del } = homeRow({ ...c, shut: S.shut.has(c.chat_id) });
  const pic = c.status === 'egg' ? catPic({ status: 'egg', look: c.look }, { size: 50, warmers: 1, animate: false }) // the kitten peeks out
    : c.status ? catPic({ look: c.look, stage: c.stage, status: c.status, breed: c.breed, mood: 80 }, { size: 47, animate: false })
    : catPic({ status: 'egg', look: {} }, { size: 50, warmers: 0, animate: false }); // the closed box
  return `<div class="home${del ? ' gone' : ''}"><button class="home-row" data-a="pickChat" data-v="${c.chat_id}">
      <span class="home-pic">${pic}</span><span class="home-txt"><b>${esc(title)}</b><i>${esc(sub)}</i></span>
      ${del ? '' : pill ? `<span class="home-pill ${pill.cls}">${pill.text}</span>` : '<span class="home-chev" aria-hidden="true">›</span>'}</button>
    ${del ? `<button class="home-del" data-a="forgetHome" data-v="${c.chat_id}" aria-label="Удалить «${esc(title)}» из списка">🗑<span class="word">Удалить</span></button>`
    : c.canNameHouse ? `<button class="house-band" data-a="nameHouse" data-v="${c.chat_id}">🏠 ${c.house ? 'Переименовать дом' : 'Назвать дом'}<em>вы сердце дома ›</em></button>` : ''}</div>`;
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
    <button class="btn block big-cta" data-a="acceptInvite">📦 Открыть коробку</button>
  </div></div>`;
}

function pairInviteCard() {
  const c = S.state.chat;
  if (!PAIRS || c?.kind !== 'pair' || (c.members || []).length >= 2) return '';
  return `<div class="card invite-card"><h3>💌 Позови свою половинку</h3>
    <p class="muted" style="margin:-4px 0 10px">Котёнок на двоих — отправь ссылку тому, с кем будете его растить. Приласкать котёнка нужно вдвоём.</p>
    <div class="row"><button class="btn" style="flex:2" data-a="sharePair">💌 Отправить приглашение</button><button class="btn secondary" style="flex:1" data-a="copyPair" aria-label="Скопировать ссылку">🔗<span class="word">Ссылка</span></button></div></div>`;
}

const pairLink = () => S.state.inviteLink || (tg ? null : `${location.origin}/?dev=1&uid=2&name=${encodeURIComponent('Половинка')}&invite=${S.state.chat.invite}`); // a test link only outside Telegram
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
    <div class="topbar">${backBtn()}</div>
    ${pairInviteCard()}
    <div class="card pet-stage box-stage">
      <div class="pet-wrap rustle" data-a="openBox">${catPic({ status: 'egg', look: S.boxLook }, { size: 220, warmers: 0 })}</div>
      <h2 class="pet-name">Кто-то шуршит в коробке…</h2>
      <p class="muted" style="margin:4px 0 14px">${S.state.chat?.kind === 'pair' ? 'К вашему дому прибился бездомный котёнок и спрятался. Загляни — кто там?' : 'К вашему чату прибился бездомный котёнок и спрятался. Загляни — кто там?'}</p>
      <button class="btn block big-cta" data-a="openBox">📦 Открыть коробку</button>
    </div>
    ${departedCard()}
    ${mem.length ? `<div class="card"><h3>🕯️ Они жили у вас</h3><div class="memorial">${mem.map((m) => `<div class="m">${catPic({ ...m, mood: 50 }, { size: 60, animate: false })}<div>${esc(m.name)}</div></div>`).join('')}</div><p class="muted" style="margin:6px 0 0">Ушли к соседке, которая их кормила. С новой кошкой будьте внимательнее 💛</p></div>` : ''}
    ${channelBtn()}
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

/** A kitten for two whose half has not come yet: the only way to call them is the invite. */
const waitsHalf = () => PAIRS && S.state.chat?.kind === 'pair' && (S.state.chat.members || []).length < 2;

/** «Позвать» under the kitten. While the half has not come, one button sends the invite (it opens the box for them
 * and home for the one already in the pair), and the link to it can be copied. */
function eggCall(egg) {
  const pair = S.state.chat?.kind === 'pair';
  const gap = egg.iWarmed ? '' : ' style="margin-top:10px"';
  if (waitsHalf()) {
    return `<button class="btn block"${gap} data-a="sharePair">💌 Позвать половинку</button>
      <button class="link copy-invite" data-a="copyPair">🔗 Скопировать ссылку-приглашение</button>`;
  }
  return egg.iWarmed ? `<button class="btn block" data-a="shareEgg">${pair ? '💞 Позвать половинку' : '📣 Позвать чат приласкать'}</button>` : '';
}

function eggScreen() {
  const { pet, egg } = S.state;
  const pair = S.state.chat?.kind === 'pair';
  const jump = S.jump ? 'jump-out' : '';
  S.jump = false;
  // places for caresses, like the «мяу»: a name per person who caressed, an empty circle per person still missing
  const slots = `${egg.warmers.map((n) => `<span class="ws-who">🤲 ${esc(n)}</span>`).join('')}${'<span class="ws-slot" aria-hidden="true">?</span>'.repeat(Math.max(0, egg.need - egg.warmers.length))}`;
  return `<div class="screen">
    <div class="topbar">${backBtn()}</div>
    <div class="card pet-stage">
      <div class="pet-wrap ${jump}" data-a="poke">${catPic({ ...pet, status: 'alive', stage: 1, mood: 70 }, { size: 210 })}</div>
      <h2 class="pet-name">${esc(pet.name)}</h2>
      ${breedBadge(pet)}
      <div class="warm-slots">${slots}</div>
      <p class="warm-rule">${warmRule(egg.need, pair)}</p>
      ${egg.iWarmed ? '' : `<button class="btn block big-cta" data-a="warm">🤲 Приласкать</button>`}${eggCall(egg)}
      <p class="wait-title">🎮 Поиграть, пока ждём</p>
      <p class="wait-note"><span class="bank">в копилке <span>🪙 <b>${pet.coins}</b></span>${egg.purrs ? `<span class="p">· 💗 <b>${egg.purrs.toLocaleString('ru-RU')}</b> мурр</span>` : ''}</span></p>
      <div class="wait-games">${WAIT_GAMES.map((k) => `<button class="wait-play" data-a="play" data-v="${k}"><span class="em">${GAMES[k].emoji}</span>${GAMES[k].name.replace(/ (\S{1,2}) /g, ' $1\u00a0')}</button>`).join('')}</div>
      <p class="restyle-title">Пока не приютили:</p>
      <div class="restyle">
        <button data-a="rename">✏️ Имя</button>
        <button data-a="reroll">🔄 Другой</button>
        <button data-a="customOpen">🎨 Собрать</button>
      </div>
      <p class="grow-note">🌱 Растёт каждые ${GROW_DAYS} дней: новые вещи и привычки</p>
    </div>
    ${channelBtn()}
  </div>`;
}

function mainScreen() {
  const body = { pet: petTab, games: gamesTab, gallery: galleryTab, fair: fairTab, shop: shopTab }[S.tab]();
  // the gallery is a main tab too (the owner, 1.01: «перенесём в середину между играми и выставкой»)
  const tabs = [['pet', '🐈', '{Кот|Кошка}'], ['games', '🎮', 'Игры'], ['gallery', '🖼️', 'Галерея'], ['fair', '🏆', 'Выставка'], ['shop', '🛍️', 'Магазин']];
  return `<div class="screen${S.tab === 'pet' ? ' live-screen' : ''}">
    <div class="topbar">${backBtn(S.state.me?.canNameHouse && !S.state.chat?.house ? '<i class="house-dot" title="Можно назвать дом"></i>' : '')}<div class="row" style="gap:6px;align-items:center">${freqChip()}<button class="wish-btn" data-a="wish" aria-label="Идея">💡<span class="wish-word"> Идея</span></button><button class="sound-btn" data-a="toggleSound" title="Звук">${sound.on ? '🔊' : '🔇'}</button><div class="coins">🪙 ${S.state.pet.coins}</div></div></div>
    ${body}
  </div>
  <nav class="tabbar">${tabs.map(([k, e, t]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-a="tab" data-v="${k}"><span class="em">${e}</span>${t}</button>`).join('')}</nav>`;
}

// How often the cat writes into the group (server: FREQ_MODES in src/config.js). Only the group's admins choose.
const FREQ_UI = {
  normal: { icon: '🔔', title: 'Обычно', desc: () => 'До 4 сообщений в день: 3 «мяу» и 1 новость (подрос, подарок, выставка)' },
  daily: { icon: '🌙', title: 'Раз в день', desc: () => 'Одно «мяу» днём. Остальное только в игре' },
  pause: { icon: '🔕', title: 'Пауза', desc: (name) => `${name} молчит в чате. Всё, что нужно, — в игре. Включить обратно можно в любой момент` },
};
/** The chip in the cat tab's top bar: «🔔 4», «🌙 1», «🔕». Only admins of the group see it; a pair has none (state.freq is null).
 *  Not on the other tabs: their bigger pills would leave no room for the chat's name at 320 px. */
function freqChip() {
  const f = S.state.freq;
  if (!f?.admin || S.tab !== 'pet') return '';
  const m = FREQ_UI[f.mode] || FREQ_UI.normal;
  return `<button class="freq-chip" data-a="freq" aria-label="Сколько ${esc(S.state.pet.name)} пишет в чат: ${m.title.toLowerCase()}">${m.icon}${f.limit ? ` ${f.limit}` : ''}</button>`;
}
/** «Сегодня Мурка написала 2 из 4»; after a switch to a quieter mode the count may be past the new limit. */
function freqToday({ sent, limit }, name) {
  if (sent <= limit && limit > 0) return `Сегодня ${name} написал{|а} ${sent} из ${limit}`;
  return sent ? `Сегодня ${name} написал{|а} ${sent}, дальше молчит` : `Сегодня ${name} молчит в чате`;
}

const itemEm = (id) => ITEMS[id]?.emoji || '🎁';
// a wardrobe thing comes named by the server (game.state: «👓 Кругозор»), an old shop thing shows its emoji
const thing = (d, f) => (f?.label ? `<span class="thing">${esc(f.label)}</span>` : itemEm(d));
const FEED_TEXT = {
  create: () => 'нашёл(ла) бездомного котёнка 🐾', warm: () => 'приласкал(а) котёнка 🤲', play: (d, f) => `поиграл(а) ${thing(d, f)}`,
  pet: () => 'погладил(а) 🤲', litter: () => 'убрал(а) лоток 🧹', heal: () => 'дал(а) лекарство 💊',
  feed: (d) => `покормил(а) ${itemEm(d)}`,
  game: (d) => { const [g, s] = (d || '').split(':'); return `${GAMES[g]?.emoji || '🎮'} набрал(а) ${s}`; },
  buy: (d, f) => `купил(а) ${thing(d, f)}`,
  stars: (d, f) => `подарил(а) ⭐ ${thing(d, f)}`,
  gift: () => 'открыл(а) новогодний подарок 🎁',
  want: (d) => `откликнулся(ась) на «мяу» ${WANTS[d]?.emoji || ''}`,
  // a new tapping level: who reached it, or nobody for the gift of 29.12 (the old level's rewards)
  level: (d) => { const [a, b = a] = String(d || '').split('-'); return `🎁 ${a === b ? `уровень ${b}` : `уровни ${a}–${b}`}: +${(b - a + 1) * CLICK_REWARD_COINS} 🪙`; },
  // a new name from the card (src/cat-card.js renamePet): «✏️ Аня переименовал(а): Рыжик → Огонёк», the ✏️ before the name
  rename: (d) => { let r = {}; try { r = JSON.parse(d) || {}; } catch {} return `переименовал(а): ${esc(r.from)} → ${esc(r.to)}`; },
};

// A pair «на двоих» has no group chat: the home is for two, the «мяу» comes to each of them privately (the designer, 30.12).
// call: under the «мяу» after my own answer. The half has it in private already, so a pair is not told to call (idea 18, 31.12)
const HOME_WORDS = {
  group: {
    call: 'Позови чат!', feed: '📜 Лента чата',
    stars: '⭐ Звёзды — подарок {коту|кошке} от тебя, чат увидит 💛', adopted: '🏠 Приютили! Теперь это {кот|кошка} чата',
  },
  pair: {
    call: 'ждём половинку', feed: '📜 Лента дома',
    stars: '⭐ Звёзды — подарок {коту|кошке} от тебя, половинка увидит 💛', adopted: '🏠 Приютили! Теперь это ваш{|а} {кот|кошка}',
  },
};
const inPair = () => S.state?.chat?.kind === 'pair';
const homeWords = () => HOME_WORDS[inPair() ? 'pair' : 'group'];

function wantBanner(pet) {
  const w = pet.want;
  if (!w) return '';
  const def = WANTS[w.kind];
  const left = Math.max(0, w.need - w.responders.length);
  // time left, then who answered: a name per person, an empty circle per person still missing. A pair is two people, the
  // server says which of them the «мяу» still waits for (waitingFor): «✓ Аня» answered, the half's circle carries the
  // half's name, mine «ты» (the designer's idea 18, 31.12)
  const pair = inPair();
  const named = pair ? (w.waitingFor || []).slice(0, left).map((p) => `<span class="wb-slot named">${p.id === S.state.me.id ? 'ты' : esc(p.name)}</span>`) : [];
  const who = w.need > 1 ? `${w.responders.map((n) => `<span class="wb-who">${pair ? '✓ ' : ''}${esc(n)}</span>`).join('')}${named.join('')}${'<span class="wb-slot" aria-hidden="true"></span>'.repeat(left - named.length)}` : '';
  // after my own answer: a group is told how many more and to call the chat. A pair's circles show who is missing, and the
  // half has this «мяу» in private already (notify writes to both): we only wait, with no word about the person's gender
  const answered = pair ? `✅ Ты уже тут${left ? ` · ${homeWords().call}` : ''}` : `✅ Ты откликнулся(ась)${left ? ` — нужно ещё ${left}. ${homeWords().call}` : ''}`;
  // the play «мяу» is answered by a mini-game, any (WANTS.play.game): its button leads to «Игры»
  const answer = def.game ? 'data-a="wantGames"' : `data-a="want" data-v="${w.id}"`;
  return `<div class="want-banner"><div class="wb-head"><span class="wb-em">${def.emoji}</span><div><b>Мяу!</b> ${esc(w.text)}
    <div class="wb-meta${pair ? ' wb-pair' : ''}"><span class="wb-time" title="Осталось">⏳ ${fmtLeft(w.expires_at - Date.now())}</span>${who}</div></div></div>
    ${w.mine ? `<div class="center muted" style="margin-top:8px">${answered}</div>` : `<button class="btn block" style="margin-top:10px" ${answer}>${def.button}</button>`}</div>`;
}

/** On «Игры» while the cat's play «мяу» waits for this player: the same «мяу» over the list, any game in it answers it. */
function gameWant(pet) {
  const w = pet.want;
  if (!w || !WANTS[w.kind]?.game || w.mine || w.expires_at <= Date.now()) return '';
  return `<div class="want-banner game-want" role="status"><div class="wb-head"><span class="wb-em">${WANTS[w.kind].emoji}</span><div><b>Мяу!</b> ${esc(w.text)}
    <div class="wb-meta"><span class="wb-time" title="Осталось">⏳ ${fmtLeft(w.expires_at - Date.now())}</span><span class="wb-any">🎮 Любая игра ниже</span></div></div></div></div>`;
}

/** Sickness and sleep stand by the «мяу»: what the cat needs right now is on top. */
function statusBanners(pet, lim) {
  const heal = pet.health < 70 ? `<div class="heal-banner"><span>${pet.health < 35 ? '🤒 {Кот болеет|Кошка болеет}!' : '🤧 {Коту|Кошке} нездоровится.'} Нужны лекарства от разных людей</span><button class="btn small" data-a="act" data-v="heal" ${lim.heal ? '' : 'disabled'} aria-label="Дать лекарство: у тебя ещё ${lim.heal} из ${LIMITS.heal} сегодня">${lim.heal ? '💊 Лечить' : '✓ Ты дал(а)'}</button></div>` : '';
  const sleep = pet.sleeping ? `<div class="sleep-banner"><span class="sb-em">😴</span><div><b>Спит ещё ${fmtLeft(pet.sleep_until - Date.now())}</b><div>{Спящего|Спящую} не кормят и не зовут играть. Погладить можно — но может проснуться 😾</div></div></div>` : '';
  return heal + sleep;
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
  return `<div class="card"><h3>✨ Привычки</h3><ul class="habits">${open.map((h) => `<li><span>${h.emoji}</span>${habitName(h, inPair())}</li>`).join('')}
    ${next.map((h) => `<li class="locked"><span>🔒</span>${habitName(h, inPair())}<em>через ${h.day - d} дн</em></li>`).join('')}</ul></div>`;
}

function historyCard() {
  const h = S.state.history;
  if (!h) return '';
  // a cat that never moved has nothing to tell: only the button
  if (!h.moves.length) return '<button class="btn secondary block" style="margin-bottom:12px" data-a="moveCat">🧳 Отнести в другую группу</button>';
  const days = (a, b) => { const d = Math.max(0, Math.round(((b ?? Date.now()) - a) / 86400000)); return d < 1 ? 'меньше дня' : `${d} дн`; };
  return `<div class="card"><h3>🧳 Где жил{|а} ${esc(S.state.pet.name)}</h3>
    <ul class="journey">${h.stays.map((st, i) => `<li><span class="dot">${st.to ? '🏠' : '📍'}</span><div><b>${esc(st.title)}</b> <span class="muted">· ${days(st.from, st.to)}${st.to ? '' : ' · сейчас'}</span>
      ${h.moves[i] ? `<div class="mv">🚚 Унёс(ла): ${h.moves[i].who ? `<b>${esc(h.moves[i].who)}</b>${h.moves[i].mine ? ' (это ты)' : ''}` : `🔒 секрет <button class="btn small star" data-a="reveal" data-v="${h.moves[i].id}">Узнать ⭐ ${MOVE.revealStars}</button>`}</div>` : ''}</div></li>`).join('')}</ul>
    <button class="btn secondary block" style="margin-top:8px" data-a="moveCat">🧳 Отнести в другую группу</button></div>`;
}

// the line under the rings until one is opened: they became buttons on 1.01 (handlers.need)
const NEED_TIP = 'needTip';
const needTip = () => { try { return !localStorage.getItem(NEED_TIP); } catch { return false; } };

/** The cat's tab: the room, then what she needs now, what I can do (care, the mini-games), what comes next, who is around. Who
 *  she is (breed, traits, medals, strength, who she loves) is in her card behind the name plate, not repeated here (idea 16). */
function petTab() {
  const { pet, me, feed } = S.state;
  const lim = me.limits;
  const age = pet.age;
  const blocked = (k) => pet.sleeping && (k === 'feed' || k === 'play');
  // a dot per care left today for me (everyone has their own limit), not the cat's fullness
  const act = (kind, em, t, left, alert) => `<button class="act ${left === 0 || blocked(kind) ? 'off' : ''} ${alert ? 'alert' : ''}" data-a="act" data-v="${kind}" aria-label="${t}: у тебя ещё ${left} из ${LIMITS[kind]} сегодня">
    <svg aria-hidden="true"><use href="#room-icon-${kind}" width="100%" height="100%"/></svg><span class="em">${em}</span>
    <span class="t">${t}</span><span class="dots" aria-hidden="true">${'<i class="on"></i>'.repeat(left)}${'<i></i>'.repeat(Math.max(0, LIMITS[kind] - left))}</span></button>`;
  const feedRows = S.feedAll === S.chat ? feed : feed.slice(0, 5);
  return `
  <section class="pet-stage room-stage" aria-label="Комната">
    <div class="live-room"></div>
    <button class="room-identity" data-a="petCard" aria-haspopup="dialog">
      <svg viewBox="-22 -22 44 44" aria-hidden="true"><use href="#room-paw" transform="rotate(-12)"/></svg>
      <span class="ri-txt"><span class="pet-name">${esc(pet.name)}</span>
      <span class="ri-age">${STAGES[pet.stage].name} · ${ageText(age.days)}</span></span>
      <span class="ri-more" aria-hidden="true">›</span></button>
    ${clickHud()}
  </section>
  <div class="pet-panel">
  ${clickRow()}
  ${wantBanner(pet)}
  ${statusBanners(pet, lim)}
  <div class="actions">
    ${act('feed', '🍗', 'Кормить', lim.feed, pet.hunger < 30)}
    ${act('play', '🧶', 'Играть', lim.play, pet.mood < 30)}
    ${act('pet', '🤲', 'Гладить', lim.pet, pet.offended)}
    ${act('litter', '🧹', 'Лоток', lim.litter, pet.clean < 30)}
  </div>
  <div class="card need-rings">
    ${[['hunger', '🍗', 'Сытость'], ['mood', '😸', 'Настроение'], ['clean', '🚽', 'Лоток'], ['energy', '⚡', 'Энергия'], ['health', '❤️', 'Здоровье']].map(([k, em, l]) => {
      const v = Math.round(pet[k]);
      // a tap opens how to raise it (handlers.need)
      return `<button class="need-ring" data-a="need" data-v="${k}" aria-haspopup="dialog" aria-label="${l}: ${v} из 100. Как поднять?"><span class="ring" style="--fill:${v / 100}turn;--c:${needColor(v)}" aria-hidden="true">${em}</span><b>${v}</b><span class="nl">${l}</span></button>`;
    }).join('')}
    ${needTip() ? '<p class="need-tip">👆 Нажми на кружок — подскажу, как поднять</p>' : ''}
  </div>
  ${catGames(lim.games, purrRule(inPair()), { days: age.days })}
  ${pairInviteCard()}
  <div class="card grow-card">
    <div class="grow-row"><span class="grow-day">📅 День роста через ${fmtLeft(age.nextGrowAt - Date.now())}</span>${pet.offended ? '<span class="badge">😾 обидел{ся|ась}</span>' : ''}${pet.boosts.feast ? '<span class="badge">🎉 праздник</span>' : ''}</div>
    <div class="xp"><div class="xp-bar"><i style="width:${Math.round(age.weekProgress * 100)}%"></i></div></div>
  </div>
  ${habitsCard(pet)}
  <div class="card"><h3>${homeWords().feed}</h3>
    <ul class="feed">${feedRows.length ? feedRows.map((f) => `<li><span>${f.kind === 'rename' ? '✏️ ' : ''}${f.kind === 'level' && !f.name ? '' : `<b>${esc(f.name || 'Кто-то')}</b> `}${FEED_TEXT[f.kind]?.(f.detail, f) || f.kind}</span><span class="when">${ago(f.created_at)}</span></li>`).join('') : '<li class="muted">Пока пусто</li>'}</ul>
    ${feed.length > feedRows.length ? `<button class="link more" data-a="feedAll">Ещё ${feed.length - feedRows.length} ›</button>` : ''}
  </div>
  ${historyCard()}
  </div>`;
}

// «Игры» in the form of «Выставка»: the tournament card with the cat's face, records in one card (a row per game, like the
// show's categories), games for later in one strip (like the shop), the top with its prizes, the chat's players.
// Idea 26: a row plays in one tap; «· всё в зачёт» where my points go to the chat whole, and the card's button to the best of them.
function gamesTab() {
  const t = S.tour;
  if (!t) { loadTour(); return `<div class="card center muted">Загрузка турнира...</div>`; }
  const pet = S.state.pet, days = pet.age.days;
  const open = Object.entries(PLAY_GAMES).filter(([, x]) => days >= x.day);
  const later = Object.entries(PLAY_GAMES).filter(([, x]) => days < x.day);
  const mine = open.reduce((a, [k]) => a + gamePoints(k, t.myBest[k] || 0), 0); // as the tournament counts (shared.js gamePoints)
  const whole = wholeGames(t, open.map(([k]) => k));
  // two leagues: groups and pairs «на двоих»; the own one is open at first, the toggle shows the other
  const own = t.league || 'groups', shown = ['groups', 'pairs'].includes(S.league) ? S.league : own;
  const lg = t.leagues?.[shown] || { top: t.top, total: t.totalChats };
  return `
  <div class="hero fair tour">
    <div class="row between"><h2>Турнир недели</h2><span class="fair-live tour-left">⏳ ${leftTime(t.endsAt - Date.now())}</span></div>
    <div class="fair-now"><div class="fair-pic">${catFace(pet)}</div><div>${tourStatus(t)}</div></div>
    ${t.overtaken ? `<div class="tour-over">😾 Вас обогнали: впереди ${esc(t.overtaken.by)} · было ${t.overtaken.from}-е</div>` : ''}
    ${tourGo(t, whole)}
  </div>
  ${gameWant(pet)}
  <div class="card fair-score my-games">
    <div class="row between"><h3>🏅 Мои рекорды</h3><div class="fair-sum mg-sum"><b>${mine}</b><small>за неделю</small></div></div>
    <div class="games-bonus">${rewardsLine(S.state.me.limits.games, inPair())}</div>
    ${newFirst(open.map(([k]) => k)).map((k) => gameItem(k, { rec: t.records?.[k], world: t.world?.[k], best: t.myBest[k] || 0, open: S.gameOpen === k, pairs: own === 'pairs', whole: whole.includes(k) })).join('')}
  </div>
  ${later.length ? `<div class="card shop-later"><b>🌱 Подрастёт — откроется</b><div>${later.map(([k, x]) => `<button data-a="soonGame" data-v="${k}"><span>${x.emoji}</span>${x.day - days} дн</button>`).join('')}</div></div>` : ''}
  ${labCard()}
  <div class="card"><h3>🌍 Топ кошек недели</h3>${leagueTabs(shown)}
    <ul class="lb lb-cats">${lg.top.length ? lg.top.map((r) => topRow(r, shown === 'pairs')).join('') : `<li class="muted">${shown === own ? 'Никто ещё не играл — станьте первыми!' : 'Пока никто не играл'}</li>`}</ul>
    ${leaguePrizes(shown, lg.total)}</div>
  <div class="card tour-players"><div class="tour-players-head"><h3>👥 Наши игроки</h3><span class="muted">${own === 'pairs' ? 'в зачёт рекорды обоих' : 'в зачёт 5 лучших в каждой игре'}</span></div>
    <ul class="lb">${playerRows(t.players, S.me.user.id)}</ul></div>
  ${t.lastWeek ? `<p class="muted center">Прошлая неделя: ${t.lastWeek.rank}-е место · ${t.lastWeek.score} ${pointsWord(t.lastWeek.score)}</p>` : ''}`;
}

/** «🧪 Лаборатория» (public/lab.js): new games only the author sees, played with no rewards before they open to players. Their
 *  names load once the card is first shown; the best of each stays in this browser. */
let labGames = null, labDefs = {}; // public/lab.js: loaded for the author only, players never fetch it
function labCard() {
  if (!S.me?.admin) return '';
  if (!labGames) {
    labGames = [];
    lazy('./lab.js').then(({ LAB_GAMES }) => Promise.all(LAB_GAMES.map((x) => x.load().then((m) => { labDefs[x.id] = m.def; }).catch(() => {})))
      .then(() => { labGames = LAB_GAMES; if (S.tab === 'games') render(); })).catch(() => {});
  }
  if (!labGames.length) return '';
  const rows = labGames.map((x) => {
    const d = labDefs[x.id], best = Number(localStorage.getItem(`lab-best:${x.id}`)) || 0;
    return `<button class="lab-row" data-a="lab" data-v="${x.id}"><span class="lab-em">${d?.emoji || '🧪'}</span><span class="lab-t"><b>${esc(d?.name || x.id)}</b><small>${esc(d?.desc || 'загружается…')}</small></span><span class="lab-best">${best ? `🏅 ${best}` : '▶'}</span></button>`;
  }).join('');
  return `<div class="card lab-card"><div class="row between"><h3>🧪 Лаборатория</h3><span class="muted">видно только вам</span></div>
    <p class="muted">Новые игры до выкладки: без наград и рекордов. Играйте и пишите, что доработать.</p>${rows}</div>`;
}
async function startLab(id) {
  const entry = labGames?.find((x) => x.id === id);
  if (!entry || S.busy || document.querySelector('.game-overlay')) return;
  let mod;
  try { mod = await entry.load(); } catch (e) { toast(e.message); return; }
  runGame(id, {
    lab: { def: mod.def, sfx: mod.sfx || [], play: mod.play },
    color: S.state.pet.look.fur,
    pet: S.state.pet,
    onEnd: (score) => {
      if (score === null) return;
      const key = `lab-best:${id}`, was = Number(localStorage.getItem(key)) || 0;
      if (score > was) localStorage.setItem(key, String(score));
      const note = score > was ? (was ? `новый лучший · был ${was}` : 'первая партия') : `лучший ${was}`;
      openSheet(`<h3>🧪 ${mod.def.emoji || ''} ${esc(mod.def.name)}</h3><div class="lab-score"><b>${score}</b><span class="muted">${note}</span></div>
        <p class="muted center">Игроки эту игру пока не видят, очки никуда не идут.</p><button class="btn block" data-x="again">▶ Ещё раз</button>`, (el) => {
        el.querySelector('[data-x=again]').onclick = () => { closeSheet(); startLab(id); };
      });
      if (S.tab === 'games') render();
    },
  });
}

/** One row of the weekly top: the cat plays for its chat; only my own chat shows its title. A group's row says how many
 *  played; a pair's does not: «👥2» on every row says nothing (idea 26). */
function topRow(r, pairs = false) {
  const [name, tag] = r.cat.split(' · ');
  const pic = r.pet ? catPic({ ...r.pet, mood: 80, sleeping: false }, { size: 30, animate: false }) : '🐾';
  return `<li class="${r.chat_id === S.chat ? 'me' : ''}"><span class="pos">${['🥇', '🥈', '🥉'][r.rank - 1] || r.rank}</span><span class="lb-pic">${pic}</span>`
    + `<span class="name">${esc(name)}${tag || r.house || r.title ? `<span class="lb-sub">${esc([tag, r.house ? `из дома «${r.house}»` : r.title].filter(Boolean).join(' · '))}</span>` : ''}</span>${pairs ? '' : `<span class="muted">👥${r.players}</span>`}<span class="sc">${r.score}</span></li>`;
}

const MEDAL_ICON = { cup: '🏆', week2: '🥈', week3: '🥉', gold: '🥇', silver: '🥈', bronze: '🥉', beauty: '✨', fitness: '🐾', joy: '😸', friendship: '💞', people: '❤️' };

// Every category is a button to the place where it grows.
const FAIR_CARDS = {
  beauty: { cls: 'pink', go: 'Нарядить', act: 'data-a="fairGo" data-v="shop:wear"' },
  fitness: { cls: 'orange', go: 'Играть', act: 'data-a="fairGo" data-v="games"' },
  joy: { cls: 'violet', go: 'Порадовать', act: 'data-a="fairGo" data-v="pet"' },
  friendship: { cls: 'blue', go: 'Позвать своих', pairGo: 'Позвать половинку', act: 'data-a="shareCare"' },
};
/** From January 2027 a pair «на двоих» is in the pairs' own show (S.fair.split): it reads its own words there. */
const pairShow = (f) => !!f?.split && f.league === 'pairs';
/** «👥 Группы · 💞 Пары» over «Кто милее?»: the cats of which league are judged; the home's own at first. */
const fairShown = () => (['groups', 'pairs'].includes(S.fairLeague) ? S.fairLeague : S.fair?.league || 'groups');
const pointsWord = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'очко' : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? 'очка' : 'очков');

/** Scores 0..100 become points out of the category's weight; whole numbers that add up to the rounded total. */
function fairPoints(scores) {
  const rows = Object.keys(FAIR_CATEGORIES).map((k) => {
    const max = Math.round(FAIR_WEIGHTS[k] * 100), exact = scores[k] * FAIR_WEIGHTS[k];
    return { k, max, exact, pts: Math.floor(exact) };
  });
  const total = Math.round(scores.total);
  let rest = total - rows.reduce((a, r) => a + r.pts, 0);
  for (const r of [...rows].sort((a, b) => (b.exact - b.pts) - (a.exact - a.pts))) if (rest > 0 && r.pts < r.max) { r.pts++; rest--; }
  return { rows, total };
}

function clockCells(ms) {
  const s = Math.max(0, Math.floor(ms / 1000)), two = (n) => String(n).padStart(2, '0');
  return [[Math.floor(s / 86400), 'дн'], [two(Math.floor(s / 3600) % 24), 'час'], [two(Math.floor(s / 60) % 60), 'мин'], [two(s % 60), 'сек']]
    .map(([n, t]) => `<span><b>${n}</b>${t}</span>`).join('');
}
setInterval(() => { const el = document.querySelector('.fair-clock'); if (el && !document.hidden) el.innerHTML = clockCells(Number(el.dataset.ends) - Date.now()); }, 1000);

function fairScore(f) {
  const { rows, total } = fairPoints(f.preview);
  const mostLeft = Math.max(...rows.map(({ max, pts }) => max - pts));
  return `<div class="card fair-score">
    <div class="row between"><h3>⚡ Очки</h3><div class="fair-sum"><b>${total}</b> / 100</div></div>
    ${rows.map(({ k, max, pts }) => {
      const { cls, act } = FAIR_CARDS[k], go = (pairShow(f) && FAIR_CARDS[k].pairGo) || FAIR_CARDS[k].go;
      const { emoji } = FAIR_CATEGORIES[k], name = fairCategoryName(k, pairShow(f));
      const tip = mostLeft > 0 && max - pts === mostLeft ? `<span class="tip">до +${mostLeft}</span>` : '';
      return `<button class="fair-cat ${cls}" ${act}>
        <span class="ring" aria-hidden="true" style="--fill:${pts / max}turn">${emoji}</span>
        <span class="info"><span class="nm">${name}</span><span class="go">${go} ›${tip}</span></span>
        <span class="pts"><b>${pts}</b> / ${max}</span>
      </button>`;
    }).join('')}
  </div>`;
}

/** Only the head: the still picture framed closer. */
const catFace = (pet) => catPic({ ...petData(pet), sleeping: false }, { animate: false }).replace(/viewBox="-200 -340 400 370"/, 'viewBox="-125 -350 250 250"');

function fairTab() {
  const f = S.fair;
  if (!f) { loadFair(); return `<div class="card center muted">Загрузка выставки...</div>`; }
  const pet = S.state.pet;
  const [year, month] = f.month.split('-').map(Number);
  const prevIdx = Number(f.prevMonth.split('-')[1]) - 1;
  const monthMs = new Date(year, month, 0).getDate() * 86400000;
  const gone = Math.min(100, Math.max(0, 100 - (f.endsAt - Date.now()) / monthMs * 100));
  // from January 2027 two shows, like the tournament: the place, the prizes and (from February) last month's podium are of
  // the home's league; «👥 Группы · 💞 Пары» picks whose cats «Кто милее?» shows
  const podiumHead = f.prevSplit
    ? `<div class="row between podium-head"><h3>🏅 Победители ${MONTHS_GEN[prevIdx]}</h3><span class="muted">${f.league === 'pairs' ? 'среди пар' : 'среди групп'}</span></div>`
    : `<h3>🏅 Победители ${MONTHS_GEN[prevIdx]}</h3>`;
  return `
  <div class="hero fair">
    <div class="row between"><h2>Выставка ${MONTHS_GEN[month - 1]}</h2><span class="fair-live">Идёт</span></div>
    <div class="fair-now"><div class="fair-pic">${catFace(pet)}</div><div>${fairStatus(f)}</div></div>
    <div class="fair-final"><span>До финала</span><div class="fair-clock" data-ends="${f.endsAt}">${clockCells(f.endsAt - Date.now())}</div></div>
    <div class="fair-track"><i style="width:${gone}%"></i><em style="left:${gone}%">🐾</em><strong>🏆</strong></div>
    ${f.registered ? '' : '<button class="btn secondary block" style="margin-top:16px" data-a="fairRegister">🏆 Участвовать</button>'}
  </div>
  ${f.preview ? fairScore(f) : ''}
  <div class="card"><div class="row between vote-head"><div><h3>❤️ Кто милее?</h3><div class="vote-coin">+1 🪙 за голос</div></div><div class="fair-sum"><b>${f.votesToday}</b> / ${f.votesMax}</div></div>
    ${f.split ? leagueTabs(fairShown(), 'fairLeague') : ''}
    ${voteBlock()}
  </div>
  ${f.podium.length ? `<div class="card">${podiumHead}
    <div class="podium">${[1, 0, 2].map((i) => f.podium[i]).map((r, j) => r ? `<div class="p">${catPic({ look: r.look, stage: 3, mood: 90 }, { size: 74, animate: false })}<b>${esc(r.pet_name)}</b><span class="muted">${r.total}</span><div class="step" style="height:${[46, 64, 34][j]}px;background:${['#c0c0c0', '#ffc300', '#cd7f32'][j]}">${[2, 1, 3][j]}</div></div>` : '<div></div>').join('')}</div>
    ${f.myLast ? `<p style="margin:12px 0 0;font-weight:700">Вы: ${f.myLast.rank} место · ${f.myLast.total}</p>${JSON.parse(f.myLast.awards || '[]').map((a) => `<span class="medal">${esc(a.label)}</span>`).join(' ')}` : ''}
  </div>` : ''}
  ${fairPrizes(f.split ? f.league : 'groups', f.participants)}`;
}

function voteBlock() {
  const p = S.pair;
  if (p === false) return '<p class="muted center">...</p>';
  if (p === undefined || p === null) { loadPair(); return '<p class="muted center">...</p>'; }
  // the pairs' show is small: its cats run out first, the groups' are a tap away
  const toGroups = p.league === 'pairs' ? '<button class="btn secondary block" data-a="fairLeague" data-v="groups">👥 Оценить группы</button>' : '';
  if (!p.pair && p.allVoted) return `<p class="center">Ты оценил(а) все пары кошек ✨ Новые появятся, когда на выставку запишутся ещё кошки.</p>${toGroups}`;
  if (!p.pair && toGroups) return `<p class="muted center">Пока на выставке мало пар 💞</p>${toGroups}`;
  if (!p.pair) return `<p class="muted center">Пока мало участников из других чатов. Позовите друзей завести кошек! 🐈</p><button class="btn secondary block" data-a="shareFair">📣 Пригласить</button>`;
  if (S.fair.votesToday >= S.fair.votesMax) return '<p class="center">На сегодня голоса закончились — возвращайся завтра! 💤</p>';
  return `<div class="vote"><span class="vs">VS</span>${p.pair.map((c) => `<button class="vote-card" data-a="vote" data-v="${c.chat_id}">${catPic({ ...c, status: 'alive', sleeping: false }, { size: 120, animate: false })}<span class="vn">${esc(c.name)}</span><span class="vc">${esc(breedInfo(c.breed).title)}${(c.medals || []).length ? ` · ${c.medals.map((m) => MEDAL_ICON[m.type] || '🏅').slice(-6).join('')}` : ''}</span></button>`).join('')}</div>`;
}

/** What the cat already has of this thing (green, next to the effects). */
function ownedInfo(pet, id, it) {
  if (it.kind === 'food') return pet.inv[id] ? `в запасе ${pet.inv[id]}` : '';
  if (it.kind === 'toy') return pet.toys[id] > 0 ? `осталось ${pet.toys[id]}` : '';
  if (it.kind === 'boost') return pet.boosts[id] > Date.now() ? `ещё ${fmtLeft(pet.boosts[id] - Date.now())}` : '';
  if (it.kind === 'wear') return pet.equipped[it.slot] === id ? 'надето' : '';
  return '';
}

/** One of the three places of an outfit for «Красота»: a thing on the cat or an empty dashed circle. */
function wornSlot(id) {
  if (!id) return '<i></i>';
  if (ITEMS[id]) return `<i class="on">${ITEMS[id].emoji}</i>`;
  let art = '';
  try { art = thumbnail(id); } catch {}
  return `<i class="on">${art ? `<img src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(art)}" alt="">` : '✨'}</i>`;
}

// «самоочищающийся», «восстанавливается»: wider than the name column on a narrow phone, so they break with a hyphen
const hyphenate = (text) => (/[а-яё]{13,}/i.test(text || '') ? 'hy' : '');

const SHOP_WHY = {
  food: '{Кот запоминает, кто его|Кошка запоминает, кто её} угостил 💛',
  toy: 'Для «🧶 Играть»: с игрушкой веселее, и ловкость растёт',
  tray: 'Меньше «мяу, уберите!» и испорченных тапок',
  home: 'Мебель остаётся навсегда',
};

function shopTab() {
  const pet = S.state.pet;
  const kind = S.shopTab;
  const all = Object.entries(ITEMS).filter(([, it]) => (it.kind === kind && !it.section) || (kind === 'tray' && it.kind === 'boost'));
  const wait = (it) => (it.day ? it.day - pet.age.days : 0);
  const open = all.filter(([, it]) => wait(it) <= 0);
  const later = all.filter(([, it]) => wait(it) > 0).sort(([, a], [, b]) => a.day - b.day);
  const worn = Object.values(pet.equipped);
  const why = kind === 'wear'
    ? `<b>✨ Красота на выставке</b><span class="shop-slots">${[0, 1, 2].map((i) => wornSlot(worn[i])).join('')}<em>надето ${Math.min(worn.length, 3)} из 3</em></span>`
    : SHOP_WHY[kind];
  return `
  <div class="card shop-head"><div class="shop-pic">${catFace(pet)}</div><div class="shop-why">${why}</div></div>
  <div class="shop-tabs">${SHOP_TABS.map((t) => `<button class="shop-tab ${t.kind === kind ? 'on' : ''}" data-a="shopTab" data-v="${t.kind}"><span class="em">${t.emoji}</span>${t.name}</button>`).join('')}</div>
  ${kind === 'wear' && pet.status === 'alive' ? '<button class="btn block big-cta shop-try" data-a="previewWardrobe">🪞 Примерить наряды</button>' : ''}
  ${open.length ? `<div class="card shop-list">${open.map(([id, it]) => {
    const r = RARITY[it.rarity];
    const fx = itemEffects(it);
    const info = ownedInfo(pet, id, it);
    const permanentOwned = ['wear', 'home', 'tray'].includes(it.kind) && pet.items.includes(id) || (it.kind === 'toy' && pet.toys[id] === -1);
    const btn = it.price ? buyButton(pet, id, it, permanentOwned) : '<span class="free">✓ есть</span>';
    return `<div class="item2" style="--rt:${r.color}1f;--rb:${r.color}73"><span class="em">${it.emoji}</span>
      <div class="nfo"><b class="${hyphenate(it.name)}">${it.name}${it.pack ? ` <small>×${it.pack}</small>` : ''}</b>
      <div class="fx">${fx.length ? fx.map((f) => `<span>${f}</span>`).join('') : `<span class="say ${hyphenate(it.desc)}">${esc(it.desc || '')}</span>`}${info ? `<span class="own">${info}</span>` : ''}</div></div>${btn}</div>`;
  }).join('')}</div>` : ''}
  ${pet.status === 'alive' ? shopEarn({ left: S.state.me.limits.games, pair: inPair(), days: pet.age.days, need: shopNeed(pet, kind),
    mult: pet.traits?.includes('playful') ? TRAIT_PERKS.playfulGames : 1 }) : ''}
  ${later.length ? `<div class="card shop-later"><b>🌱 Подрастёт — откроется</b><div>${later.map(([id, it]) => `<button data-a="soon" data-v="${id}"><span>${it.emoji}</span>${wait(it)} дн</button>`).join('')}</div></div>` : ''}
  <p class="muted center shop-stars" style="margin:0">${homeWords().stars}</p>`;
}

/** Coins still short for the thing whose «ещё N» was tapped on this tab (S.shopNeed): the card «Монетки за игры» shows the step. */
function shopNeed(pet, kind) {
  const it = ITEMS[S.shopNeed];
  return it && (it.kind === kind || (kind === 'tray' && it.kind === 'boost')) ? Math.max(0, (it.price?.coins || 0) - pet.coins) : 0;
}

/** Buy (coins or stars), put on or take off: one button for a permanent thing. Short of coins: the price says how many more. */
function buyButton(pet, id, it, owned) {
  if (it.kind === 'wear' && owned) { const on = pet.equipped[it.slot] === id; return `<button class="btn small ${on ? 'secondary' : 'green'}" data-a="equip" data-v="${id}|${on ? 0 : 1}">${on ? 'Снять' : 'Надеть'}</button>`; }
  if (owned) return '<span class="free">✓ есть</span>';
  const short = (it.price.coins || 0) - pet.coins;
  if (it.price.coins && short > 0) return `<button class="btn small secondary short" data-a="needCoins" data-v="${id}">🪙 ${it.price.coins}<small>ещё ${short}</small></button>`;
  if (it.price.coins) return `<button class="btn small" data-a="buy" data-v="${id}">🪙 ${it.price.coins}</button>`;
  return `<button class="btn small star" data-a="buyStars" data-v="${id}" ${S.state.stars ? '' : 'disabled'}>⭐ ${it.price.stars}</button>`;
}

// ------------------------------------------------------------------ data loaders
// «Игры» keep the tournament they showed while a fresh one comes (idea 27): no «Загрузка турнира...» on every visit, and after a game
// the page does not shrink and jump to the top. One request at a time; an answer for a chat left meanwhile is dropped.
let tourLoading = null; // { chat, p }
function loadTour() {
  const chat = S.chat;
  if (tourLoading?.chat === chat) return tourLoading.p;
  const p = api(`/api/tournament?chat=${chat}`)
    .then((t) => { if (S.chat !== chat) return; S.tour = t; if (S.tab === 'games') render(); }, (e) => toast(e.message))
    .finally(() => { if (tourLoading?.p === p) tourLoading = null; });
  tourLoading = { chat, p };
  return p;
}
/** Faces in the records (the gallery's own photo or Telegram's, /api/avatar): the list, the countdown and the result share them,
 *  one request per person; the list asks first, so the countdown has them at once. */
const faceOf = faceCache((userId) => api(`/api/avatar?chat=${S.chat}&user=${userId}`).then((r) => r.src));
async function loadFair() { try { S.fair = await api(`/api/fair?chat=${S.chat}`); if (S.tab === 'fair') render(); } catch (e) { toast(e.message); } }
async function loadPair() {
  S.pair = false;
  const league = S.fair?.split ? `&league=${fairShown()}` : '';
  try { S.pair = await api(`/api/fair/pair?chat=${S.chat}${league}`); } catch (e) { S.pair = { pair: null }; }
  if (S.tab === 'fair') render();
}

/** The cat's card (the name plate over the room): `view` is public/cat-card.js, `card` the server's numbers. Its lines lead to
 *  their tabs; «✏️ Переименовать» turns the sheet into the name input, «Отмена» brings the card back. */
function showCard(view, card) {
  openSheet(view.cardHTML(S.state, card, { face: catFace(S.state.pet) }), (el) => {
    el.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { closeSheet(); handlers.tab(b.dataset.go); }; });
    el.querySelector('[data-x=rename]').onclick = () => {
      haptic();
      openSheet(view.renameHTML(S.state.pet), (f) => {
        const inp = f.querySelector('#newName');
        setTimeout(() => { inp.focus(); inp.select(); }, 50);
        const save = () => guarded(async () => {
          const r = await api('/api/pet/rename', { chat: S.chat, name: inp.value });
          S.state = r.state; closeSheet(); hapticN('success'); render(); toast(`✏️ Теперь {его|её} зовут ${r.to}`);
        });
        f.querySelector('[data-x=ok]').onclick = save;
        inp.onkeydown = (e) => { if (e.key === 'Enter') save(); };
        f.querySelector('[data-x=back]').onclick = () => showCard(view, card);
      });
    };
  });
  document.querySelector('#sheet .sheet-body').scrollTop = 0;
}

// ------------------------------------------------------------------ handlers
const handlers = {
  previewWardrobe: () => guarded(async () => {
    if (S.state?.pet?.status !== 'alive') return;
    const pet = S.state.pet;
    const { mountWardrobePreview } = await lazy('./wardrobe-v2/shop.js');
    if (S.state?.pet !== pet || S.tab !== 'shop') return;
    // Buying, wearing and toys go through the usual game API: the server checks gender, covers, price and ownership
    const after = (st) => { S.state = st; render(); return petData(S.state.pet); };
    const actions = {
      toast, // «Куплено», payment errors: the game's toast over the sheet, not a line below the edge
      buy: async (item, currency) => {
        if (currency === 'coins') return after((await api('/api/buy', { chat: S.chat, item })).state);
        const r = await api('/api/stars/invoice', { chat: S.chat, item });
        if (r.devPaid) return after(r.state);
        if (!tg?.openInvoice) throw new Error('Оплата доступна только в Telegram');
        const status = await new Promise((done) => tg.openInvoice(r.link, done));
        if (status !== 'paid') throw new Error(status === 'failed' ? 'Оплата не прошла' : 'Покупка отменена');
        hapticN('success');
        await new Promise((t) => setTimeout(t, 1200)); // the bot grants the thing when Telegram reports the payment
        S.state = await api(`/api/state?chat=${S.chat}`);
        render();
        return petData(S.state.pet);
      },
      equip: async (item, on) => after(await api('/api/equip', { chat: S.chat, item, on })),
      toy: async (toy) => after(await api('/api/toy', { chat: S.chat, toy })),
      // idea 32: the cat's ask to play opens «Игры»; a tapping reward shows the purrs left by the cat's clicker
      games: () => { closeSheet(); handlers.tab('games'); },
      clicker: () => ({ level: S.state?.clicker?.level, total: S.state?.clicker?.total, pair: inPair() }),
      ...(DEV ? { devToys: async () => after(await api('/api/dev/v3toys', { chat: S.chat })) } : { devLooks: false }),
    };
    openSheet('<div data-wd-preview></div>', el => {
      el.classList.add('tall'); // the fitting room takes almost the whole screen: room for the things
      clearWardrobePreview = mountWardrobePreview(el.firstElementChild, petData(pet), closeSheet, actions);
    });
    document.querySelector('#sheet .sheet-body').scrollTop = 0;
  }),
  // a home that does not open (the bot was removed from the group) leaves the player where they were, with the reason in a toast;
  // its row gets «🗑 Удалить» at once
  pickChat: (v) => guarded(async () => {
    const back = S.chat; S.chat = Number(v); S.ctor = null; S.boxLook = null; S.tour = S.fair = S.pair = null; S.tab = 'pet'; S.notice = null;
    try { await loadState(); } catch (e) {
      S.chat = back;
      if (e.status === 400) { S.shut.add(Number(v)); if (!S.chat) render(); }
      throw e;
    }
  }),
  // «🗑 Удалить»: the home leaves only this player's list, the server checks one cannot get in. The forms are this home's cat's
  forgetHome: (v) => {
    const c = S.me.chats.find((x) => String(x.chat_id) === String(v));
    if (!c) return;
    haptic();
    openSheet(g(c.gender, `<h3>🗑 Удалить из списка?</h3>
      <p class="muted center forget-txt">«${esc(c.title)}» пропадёт только у тебя: ${c.pet_name ? `${esc(c.pet_name)} и все в группе` : 'в группе'} ничего не заметят. Откроешь игру из группы — дом вернётся.</p>
      <button class="btn block" data-x="ok">🗑 Удалить</button>
      <button class="btn secondary block" style="margin-top:10px" data-x="no">Оставить</button>`), (el) => {
      el.querySelector('[data-x=no]').onclick = closeSheet;
      el.querySelector('[data-x=ok]').onclick = () => guarded(async () => {
        let r;
        try { r = await api('/api/chats/forget', { chat: c.chat_id }); } catch (e) {
          if (e.status === 400) { S.shut.delete(c.chat_id); closeSheet(); handlers.switchChat(); } // it opens after all: the list asks again
          throw e;
        }
        S.me.chats = r.chats; S.shut.delete(c.chat_id);
        if (Number(localStorage.getItem('chat')) === c.chat_id) localStorage.removeItem('chat');
        closeSheet(); hapticN('success'); render(); toast('🗑 Убрали из списка');
      });
    });
  },
  openChannel: () => { const u = `https://t.me/${S.me.bot}?start=sub`; haptic(); u.startsWith('https://t.me/') && tg?.openTelegramLink ? tg.openTelegramLink(u) : window.open(u, '_blank'); },
  toggleSound: () => { sound.on = !sound.on; haptic(); render(); toast(sound.on ? '🔊 Звук включён' : '🔇 Без звука'); },
  // what waits in each home changes while you are in one (a «мяу» answered, a kitten caressed): the list asks again
  switchChat: () => {
    S.chat = null; S.state = null; S.notice = null; render();
    api('/api/me').then(({ chats }) => {
      const changed = JSON.stringify(chats) !== JSON.stringify(S.me.chats);
      S.me.chats = chats;
      if (changed && !S.chat) render();
    }).catch(() => {});
  },
  // the heart of the home names the house: «Луна из дома «…»» in the top
  nameHouse: (v) => {
    const c = S.me.chats.find((x) => String(x.chat_id) === String(v));
    if (!c) return;
    openSheet(`<h3>🏠 Название дома</h3><p class="muted center" style="margin:-6px 0 10px">В топе кошек будет «${esc(c.pet_name || 'Кошка')} из дома «…»». Назвать может только сердце дома.</p>
      <input class="name-input" id="houseName" maxlength="24" placeholder="Например: Тёплая лежанка" value="${esc(c.house || '')}">
      <button class="btn block" style="margin-top:12px" data-x="ok">Сохранить</button>${c.house ? '<button class="btn secondary block" style="margin-top:8px" data-x="clear">Убрать название</button>' : ''}`, (el) => {
      const inp = el.querySelector('#houseName'); setTimeout(() => inp.focus(), 50);
      const save = (name) => guarded(async () => {
        await api('/api/house', { chat: c.chat_id, name });
        S.me = await api('/api/me');
        closeSheet(); hapticN('success'); toast(name ? `🏠 Дом «${name}»` : 'Название убрано'); render();
      });
      el.querySelector('[data-x=ok]').onclick = () => save(inp.value.trim());
      el.querySelector('[data-x=clear]')?.addEventListener('click', () => save(''));
    });
  },
  addToGroup: () => {
    const url = `https://t.me/${S.me.bot}?startgroup=cat`;
    if (!S.me.bot) return toast('Бот не запущен');
    tg?.openTelegramLink ? tg.openTelegramLink(url) : window.open(url);
  },
  tab: (v) => { if (v === 'gallery' && S.tab !== 'gallery') beforeGallery = S.tab; S.tab = v; haptic(); if (v === 'games') { S.league = null; if (S.tour) loadTour(); } if (v === 'fair') { S.fair = null; S.pair = null; S.fairLeague = null; } render(); window.scrollTo(0, 0); },
  // the weekly top: «👥 Группы · 💞 Пары» (S.pair is the show's vote, not this)
  league: (v) => { if (v === S.league || !['groups', 'pairs'].includes(v)) return; S.league = v; haptic(); render(); },
  upgrades: () => { haptic(); clicker.sheet(); },
  // the bar under the taps once they ran out (clicker.js): to the mini-games on this tab if they are here, else to «Игры»
  restGames: () => {
    const games = document.getElementById('catGames');
    if (!games) return handlers.tab('games');
    haptic();
    games.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  },
  feedAll: () => { S.feedAll = S.chat; haptic(); render(); }, // the feed shows 5 rows until asked for the rest
  // the name plate over the room opens the cat's card; its module comes on the first tap, together with the numbers
  petCard: () => guarded(async () => {
    haptic();
    const [view, card] = await Promise.all([lazy('./cat-card.js'), api(`/api/pet/card?chat=${S.chat}`)]);
    if (S.tab === 'pet' && S.state?.pet?.status === 'alive') showCard(view, card);
  }),
  gallery: () => handlers.tab('gallery'), // a tab now; the button under it opens the hall again if it failed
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
  shopTab: (v) => { S.shopTab = v; S.shopNeed = null; haptic(); render(); },
  // «ещё 15» on a price: to «🎮 Монетки за игры» under the list, the step that pays it outlined (designer 31.12, idea 21)
  needCoins: (id) => {
    S.shopNeed = id; haptic(); render();
    const card = document.getElementById('shopEarn');
    card?.classList.add('flash');
    card?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
  },
  soonGame: (k) => { const x = GAMES[k]; haptic(); toast(`${x.emoji} ${x.name} · ${STAT_LABEL[x.stat]} — через ${x.day - S.state.pet.age.days} дн`); },
  soon: (id) => { const it = ITEMS[id], p = it.price || {}; haptic(); toast(`${it.emoji} ${it.name}${p.coins ? ` · 🪙 ${p.coins}` : p.stars ? ` · ⭐ ${p.stars}` : ''} — через ${it.day - S.state.pet.age.days} дн`); },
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
    await loadState();
    // the button said «Открыть коробку»: if nobody has opened it yet, open it now (the kitten jumps out)
    if (S.state.chat?.kind === 'pair' && !S.state.pet) {
      S.state = await api('/api/create', { chat: S.chat, random: true });
      S.boxLook = null; S.jump = true; render(); rareToast(); catSfx.hatch();
    }
    hapticN('success'); toast('💞 Теперь у вас общий котёнок!');
  }),
  sharePair: () => {
    // Telegram 8.0+: the card made while the button was on screen (prepareShare), its button opens the game in the private chat
    const id = takePrepared('/api/pair/share');
    if (id) return tg.shareMessage(id, (sent) => { if (sent) { hapticN('success'); toast('💌 Приглашение отправлено'); } });
    const link = pairLink();
    if (!link) {
      // the invite rides with every state; one that came without it (an older server) asks once more, for the next tap
      if (tg) api(`/api/state?chat=${S.chat}`).then((st) => { S.state = st; render(); }).catch(() => {});
      toast('Ссылка появится, когда бот запущен'); return;
    }
    // older apps, or the card is not ready yet: Telegram's own chat picker with the invite link, at once
    const url = `https://t.me/share/url?url=${encodeURIComponent(link)}&text=${encodeURIComponent('💞 Давай вместе растить котёнка? Он будет мяукать нам обоим 🐾')}`;
    if (tg?.openTelegramLink) tg.openTelegramLink(url); else window.open(url, '_blank');
  },
  copyPair: async () => {
    if (!S.state.inviteLink && tg) S.state = await api(`/api/state?chat=${S.chat}`).catch(() => S.state);
    const link = pairLink();
    if (!link) { toast('Ссылка появится, когда бот запущен'); return; }
    try { await navigator.clipboard.writeText(link); toast('🔗 Ссылка скопирована'); } catch { prompt('Скопируй ссылку:', link); }
  },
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
  // a wish: words, up to 3 screenshots or photos and a voice of a minute (the owner, 1.01); the author gets them in the bot's chat
  wish: () => {
    haptic();
    const att = S.wishAtt ||= { photos: [], voice: null }; // like the words, what is attached waits if the sheet closes
    openSheet(`<h3>💡 Чего не хватает игре?</h3><textarea class="name-input wish-input" id="wish" rows="3" maxlength="1000" placeholder="Идея или что сломалось: например, хочу лежанку у окна"></textarea>
      <div class="wish-att"></div>
      <div class="wish-tools"><label class="btn secondary wish-tool">📷 Скриншот<input type="file" accept="image/*" multiple hidden></label><button class="btn secondary wish-tool" data-x="voice">🎤 Голосом</button></div>
      <button class="btn block" style="margin-top:12px" data-x="ok">Отправить</button>
      <p class="muted center" style="margin:10px 0 0">Прочтёт автор игры, твоего имени он не увидит.<br>Стереть свои пожелания: /feedback delete боту</p>`, (el) => {
      const inp = el.querySelector('#wish'), box = el.querySelector('.wish-att'), pick = el.querySelector('input[type=file]'), mic = el.querySelector('[data-x=voice]');
      inp.value = S.wish || ''; // a tap past the sheet must not lose the words
      inp.oninput = () => { S.wish = inp.value; };
      const draw = () => {
        box.innerHTML = att.photos.map((p, i) => `<span class="wish-pic"><img src="${p}" alt=""><button data-rm="${i}" aria-label="Убрать">✕</button></span>`).join('')
          + (att.voice ? `<span class="wish-voice"><button data-play aria-label="Послушать">▶</button>🎤 ${fmtSec(att.voice.sec)}<button data-rm="v" aria-label="Убрать">✕</button></span>` : '');
        box.querySelectorAll('[data-rm]').forEach((b) => { b.onclick = () => { if (b.dataset.rm === 'v') att.voice = null; else att.photos.splice(Number(b.dataset.rm), 1); draw(); }; });
        const play = box.querySelector('[data-play]');
        if (play) play.onclick = () => new Audio(att.voice.url).play().catch(() => {});
        pick.closest('label').classList.toggle('off', att.photos.length >= 3);
      };
      draw();
      pick.onchange = () => guarded(async () => {
        const files = [...pick.files].slice(0, 3 - att.photos.length);
        pick.value = '';
        for (const f of files) att.photos.push(await shrinkPicture(f));
        draw();
      });
      let rec = null;
      onSheetClose = () => rec?.stop(); // the microphone never stays on behind a closed sheet
      mic.onclick = async () => {
        if (rec) { rec.stop(); return; }
        rec = await startVoice((voice) => { rec = null; mic.classList.remove('rec'); mic.textContent = '🎤 Голосом'; if (voice) { att.voice = voice; draw(); } },
          (sec) => { mic.textContent = `⏹ Стоп · ${fmtSec(sec)}`; });
        if (rec) { haptic(); mic.classList.add('rec'); }
        else { // the app gives no microphone here: Telegram's own voice message, in the chat with the bot
          toast('🎤 Запиши голосовое в чате с ботом — передам автору');
          const link = S.me?.bot && `https://t.me/${S.me.bot}?start=wish`;
          if (link) { try { tg?.openTelegramLink ? tg.openTelegramLink(link) : window.open(link, '_blank'); } catch {} }
        }
      };
      el.querySelector('[data-x=ok]').onclick = () => guarded(async () => {
        if (rec) { toast('Сначала останови запись ⏹'); return; }
        await api('/api/wish', { chat: S.chat, text: inp.value, photos: att.photos, voice: att.voice?.data });
        S.wish = ''; S.wishAtt = null; closeSheet(); hapticN('success'); toast('😻 Мрр, запомнил{|а}!');
      });
    });
  },
  // how often the cat writes into the group: the server asks Telegram again whether this is an admin
  freq: () => {
    const f = S.state.freq, name = esc(S.state.pet.name);
    if (!f?.admin) return;
    haptic();
    openSheet(`<h3>🔔 Сколько ${name} пишет в чат</h3>
      <p class="muted center freq-sub">Меняет только админ группы. Уход и «мяу» в игре работают всегда.</p>
      ${Object.entries(FREQ_UI).map(([k, m]) => `<button class="food freq-opt${k === f.mode ? ' on' : ''}" data-mode="${k}" aria-pressed="${k === f.mode}"><span class="em">${m.icon}</span><div style="flex:1"><b>${m.title}</b><div class="muted">${m.desc(name)}</div></div>${k === f.mode ? '<span class="freq-check" aria-hidden="true">✓</span>' : ''}</button>`).join('')}
      <p class="freq-today">${freqToday(f, name)}</p>`, (el) => {
      el.querySelectorAll('[data-mode]').forEach((b) => { b.onclick = () => {
        if (b.dataset.mode === S.state.freq?.mode) { closeSheet(); return; }
        guarded(async () => {
          try {
            const r = await api('/api/chat/freq', { chat: S.chat, mode: b.dataset.mode });
            S.state = r.state; closeSheet(); hapticN('success'); render(); if (r.said) toast(r.said);
          } catch (e) { closeSheet(); loadState().catch(() => {}); throw e; } // no longer an admin: the chip goes away
        });
      }; });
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
        // the sheet's second screen goes past openSheet(): the forms are expanded here
        el.innerHTML = g(pet.gender, `<h3>Точно унести {кота|кошку} в «${esc(title)}»?</h3><p class="muted">Вернуть можно будет не раньше чем через ${MOVE.cooldownHours} ч.</p>
          <div class="row"><button class="btn secondary" style="flex:1" data-y="no">Остаться</button><button class="btn" style="flex:1" data-y="yes">🧳 Унести</button></div>`);
        el.querySelector('[data-y=no]').onclick = closeSheet;
        el.querySelector('[data-y=yes]').onclick = () => guarded(async () => {
          const r = await api('/api/move', { chat: S.chat, to: Number(b.dataset.to) });
          closeSheet(); hapticN('success');
          S.me = await api('/api/me');
          S.chat = r.to; S.tour = S.fair = S.pair = null; S.tab = 'pet';
          await loadState(); toast(`🧳 ${pet.name} переехал{|а}!`);
        });
      }; });
    });
  }),
  warm: () => guarded(async () => {
    const r = await api('/api/warm', { chat: S.chat });
    S.state = r.state; hapticN('success'); render();
    r.hatched ? catSfx.hatch() : catSfx.warm();
    toast(r.hatched ? homeWords().adopted : `🤲 Мрр! ${r.warmers}/${r.need}`);
  }),
  // Telegram 8.0+: the box that twitches with one line and a button, made while it was on screen (prepareShare); else the text with the link
  shareEgg: () => {
    const pair = S.state.chat?.kind === 'pair', name = S.state.pet.name;
    const id = takePrepared('/api/box/share');
    if (id) return tg.shareMessage(id, (sent) => { if (sent) { hapticN('success'); toast('📣 Отправлено'); } });
    // a pair's link is the invite: the home itself would show the half «Это чужой котёнок на двоих»
    share(pair ? `💞 Котёнок «${name}» ждёт нас двоих — загляни в коробку 🐾` : `🥺 К нашему чату прибился котёнок «${name}»! Зайди приласкать — нужно, чтобы он решился остаться 🐈`,
      pair ? S.state.inviteLink : S.state.link);
  },
  shareFair: () => shareCard('fair', {}, '🐈 Заведи кошку своему чату и приходи на кошачью выставку!', S.state?.homeLink),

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
      const cnt = (id) => (id === free ? '∞' : kind === 'feed' ? `×${pet.inv[id]}` : pet.toys[id] === -1 ? '∞' : toyTimes(pet.toys[id]).replace(' ', '\u00a0'));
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
  // a ring under the room (Сытость … Здоровье): how to raise that need and the care that does it now (needs.js; the owner, 1.01:
  // «можно было нажимать и узнавать, как это поправить»). A button in the sheet does what the same tile on the tab does.
  need: (k) => guarded(async () => {
    haptic();
    try { localStorage.setItem(NEED_TIP, '1'); } catch {}
    $app.querySelector('.need-tip')?.remove();
    const { needSheet } = await lazy('./needs.js');
    const { pet, me } = S.state;
    openSheet(needSheet(k, { pet, lim: me.limits, pair: inPair() }), (el) => {
      el.querySelectorAll('[data-do]').forEach((b) => {
        b.onclick = () => { closeSheet(); const [a, v] = b.dataset.do.split(':'); handlers[a]?.(v); };
      });
    });
  }),
  play: (game) => startGame(game),
  lab: (id) => startLab(id), // «🧪 Лаборатория»: only the author sees its card
  // «🎮 Сыграть в мини-игру» on the play «мяу»: «Игры», scrolled to the «мяу» over the list (render)
  wantGames: () => { S.toWant = true; handlers.tab('games'); },
  // «🏅 Мои рекорды»: «540 ▾» at the right of a game (its row itself plays, idea 26) opens its records and «▶ Играть» under the
  // row, the one open before closes; a second tap closes it. In place, without render(), so the panel slides; S.gameOpen keeps
  // it open through every redraw.
  gameOpen: (game) => {
    haptic();
    // against the one open on the screen: a game started from its row has already set S.gameOpen for after it (startGame)
    const shown = $app.querySelector('.game-item.open')?.dataset.game || null;
    S.gameOpen = shown === game ? null : game;
    for (const item of $app.querySelectorAll('.game-item')) {
      const on = item.dataset.game === S.gameOpen, panel = item.querySelector('.game-panel');
      item.classList.toggle('open', on);
      item.querySelector('.gi-rec').setAttribute('aria-expanded', on);
      panel.inert = !on;
      if (!on) continue;
      fillAvatars(panel, faceOf);
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      // «▶ Играть» in sight: the button, not the row, is what must clear the tab bar (an open row can be taller than the screen)
      setTimeout(() => item.querySelector('.gp-play')?.scrollIntoView({ block: 'nearest', behavior: still ? 'auto' : 'smooth' }), still ? 0 : 260);
    }
  },
  buy: (id) => guarded(async () => { const r = await api('/api/buy', { chat: S.chat, item: id }); S.state = r.state; hapticN('success'); toast(`Куплено: ${r.got} ✨`); render(); }),
  equip: (v) => guarded(async () => { const [id, on] = v.split('|'); S.state = { ...S.state, ...(await api('/api/equip', { chat: S.chat, item: id, on: on === '1' })) }; haptic(); render(); }),
  fairGo: (v) => { const [tab, kind] = v.split(':'); if (kind) S.shopTab = kind; handlers.tab(tab); },
  // «Кто милее?» of the other league: a new pair of its cats
  fairLeague: (v) => { if (v === fairShown() || !['groups', 'pairs'].includes(v)) return; S.fairLeague = v; S.pair = null; haptic(); render(); },
  shareCare: () => shareCard('care', {}, g(S.state.pet.gender, `🐈 ${S.state.pet.name} на выставке! Зайди {его|её} погладить: чем больше нас, тем больше очков`)),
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
  let sid, records;
  try { ({ sid, records } = await api('/api/game/start', { chat: S.chat, game })); } catch (e) { toast(e.message); return; }
  S.gameOpen = game; // back on «Игры», the game just played stays open
  const coins = S.state.pet.coins; // before the game: «теперь хватает» in the result is what its coins put in reach (idea 25)
  Promise.resolve(runGame(game, {
    load: lazy, // a game of its own module (games.js GAME_MODULES) comes as it opens
    color: S.state.pet.look.fur,
    pet: S.state.pet,
    records, // «👑 Аня — 1240» over the rules
    avatar: faceOf,
    onEnd: async (score) => {
      if (score === null) return;
      try {
        const r = await api('/api/game/finish', { sid, score });
        if (r.want?.done) catSfx.pet(S.state.pet); // the play «мяу» is answered: she purrs
        openSheet(resultSheet(r, game, { left: r.gamesLeft ?? Math.max(0, S.state.me.limits.games - 1), pet: { ...S.state.pet, coins: Math.min(coins, S.state.pet.coins) } }), (el) => {
          fillAvatars(el, faceOf);
          el.querySelector('[data-x=again]').onclick = () => { closeSheet(); startGame(game); };
          el.querySelector('[data-x=share]').onclick = () => shareCard('brag', { game, score: r.score }, bragText(r, game, S.state.chat?.title));
          const shop = el.querySelector('[data-x=shop]'); // «🛍️ теперь хватает…»: the shop on the first thing's tab
          if (shop) shop.onclick = () => { closeSheet(); S.tab = 'shop'; S.shopTab = shop.dataset.v; render(); window.scrollTo(0, 0); };
        });
        S.state = await api(`/api/state?chat=${S.chat}`);
        render();
        // the played row stays where it was, in sight (as a fold-out opens); the fresh tournament comes under the sheet. Its
        // records may have a row more (my first score of the week), the open panel grows down: in sight again, or «▶ Играть»
        // goes under the tab bar
        const inSight = () => { if (S.tab === 'games' && S.gameOpen === game) $app.querySelector(`.game-item[data-game="${game}"] .gp-play`)?.scrollIntoView({ block: 'nearest' }); };
        inSight();
        loadTour().then(inSight);
      } catch (e) { toast(e.message); }
    },
  })).catch((e) => toast(e.message)); // lazy's own words: «Нет связи с игрой…»
}

boot();
