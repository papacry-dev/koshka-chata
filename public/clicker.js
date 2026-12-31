// The tapping layer of the pet tab: counter, level, energy, upgrades, golden paw.
// Numbers change at once on the screen; taps go to the server in batches and the server's answer wins.
import { CLICK_LEVELS, CLICK_UPGRADES, CLICK_REWARD_COINS, CLICK_REWARDS, purrRule } from './shared.js';

const BATCH_MS = 1500;
const MAX_BATCH = 100;
const GOLD_SHOWN = 9000;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function big(n) {
  const short = (v, unit) => `${(Math.floor(v * 10) / 10).toLocaleString('ru-RU')} ${unit}`;
  if (n >= 1e9) return short(n / 1e9, 'млрд');
  if (n >= 1e6) return short(n / 1e6, 'млн');
  if (n >= 1e5) return short(n / 1e3, 'тыс');
  return Math.floor(n).toLocaleString('ru-RU');
}

const NBSP = '\u00a0'; // no line break here: «у каждого», «без вас», «300 →» (a narrow row breaks after the arrow)

/** What an upgrade gives now → after one more level, in numbers, as chunks of its row (like itemEffects in the shop):
 *  «👆 +1 → +2 мурр за тап», «300 → 400 тапов у каждого», «0 → 60 мурр в час без вас» + «копится до 3 ч» (IDLE_CAP).
 *  The number after buying is bold; at the top level only what it gives. The numbers are the server's view plus one step. */
export function upgradeFx(id, view) {
  const { level, cost } = view.upgrades[id];
  const { step } = CLICK_UPGRADES[id];
  // a pair's tap counts ×pairX, and so does every paw level: «+14 → +16»; the motor is the same for everyone
  const [now, sign, unit, note, by = step] = {
    paw: [view.power, '+', `мурр за${NBSP}тап`, null, step * (view.pairX || 1)],
    stamina: [view.energyMax, '', `тапов у${NBSP}каждого`],
    motor: [level * step, '', `мурр в${NBSP}час без${NBSP}вас`, `копится до${NBSP}3${NBSP}ч`],
  }[id];
  const n = (v) => `${sign}${big(v)}`;
  const nums = cost === null ? n(now) : `${n(now)}${NBSP}→ <b>${n(now + by)}</b>`;
  return [`${id === 'paw' ? `👆${NBSP}` : ''}${nums} ${unit}`, ...(note ? [note] : [])];
}

/** Under the taps: «+7 за тап», in a pair «+14 за тап · 💞 ×2» (view.power already counts the pair's ×). */
export const powerText = (view) => `+${big(view.power)} за тап${view.pairX > 1 ? ` · 💞 ×${view.pairX}` : ''}`;

/** «30 мин», «1 ч 5 мин»: how long until the taps are full again, rounded up to a minute; a number keeps its unit. */
export function refillIn(ms) {
  const m = Math.max(1, Math.ceil(ms / 60e3));
  return (m < 60 ? `${m} мин` : `${Math.floor(m / 60)} ч${m % 60 ? ` ${m % 60} мин` : ''}`).replaceAll(' ', NBSP);
}

/** Under the taps once they ran out («💤»): when they are full again, and while games still pay (games > 0) that a mini-game's
 *  points are purrs, a pair's twice (designer 31.12). The whole bar leads to the mini-games (app.js restGames). */
export function restBar(ms, { pair = false, games = 0 } = {}) {
  return `<span class="em" aria-hidden="true">🎮</span><span class="tr-txt">Тапы вернутся через${NBSP}${refillIn(ms)}`
    + `${games > 0 ? `<small>а мини-игры: <span class="nw">${purrRule(pair)}</span></small>` : ''}</span><span class="go" aria-hidden="true">›</span>`;
}

/** The toast of a price the chat has not tapped up to yet. */
export const needPurrs = (n) => `Не хватает ${big(n)} мурр — потапайте {кота|кошку}`;

/** «Улучшения чата»: the shared purrs, a row per upgrade like the shop (numbers, a 44 px price, «ещё N» when short),
 *  then who tapped most. Buying (`data-up`) and the toast (`data-short`) are bound by sheet().
 *  A pair «на двоих» has no chat: its purrs are «общие на двоих». */
export function upgradesSheet(view, pair = false) {
  const rows = Object.entries(CLICK_UPGRADES).map(([id, up]) => {
    const { level, cost } = view.upgrades[id];
    const short = cost - view.purrs;
    const price = cost === null ? '<span class="free">максимум</span>'
      : short > 0 ? `<button class="btn small secondary short" data-short="${short}">💗 ${big(cost)}<small>ещё ${big(short)}</small></button>`
        : `<button class="btn small" data-up="${id}">💗 ${big(cost)}</button>`;
    return `<div class="item2"><span class="em">${up.emoji}</span><div class="nfo"><b>${up.name} <small>ур. ${level}</small></b>`
      + `<div class="fx">${upgradeFx(id, view).map((f) => `<span>${f}</span>`).join('')}</div></div>${price}</div>`;
  }).join('');
  const top = view.top.length ? `<h3 style="margin-top:14px">🐾 Кто больше старался</h3><p class="muted" style="margin-top:-4px">Сколько раз тапали и ухаживали. Улучшения тут не считаются</p>
    <ul class="lb">${view.top.map((t, i) => `<li class="${t.me ? 'me' : ''}"><span class="pos">${i + 1}</span><span class="name">${esc(t.name)}</span><span class="sc">${big(t.taps)}</span></li>`).join('')}</ul>` : '';
  // on a narrow phone the line breaks only after the dash: «💗 123,4 тыс мурр —» / «общие на весь чат»
  const sum = `<b>${big(view.purrs)}</b> мурр —`.replaceAll(' ', NBSP);
  const [title, whose] = pair ? ['⬆️ Улучшения', 'общие на двоих'] : ['⬆️ Улучшения чата', 'общие на весь чат'];
  return `<h3>${title}</h3><p class="up-sum">💗${NBSP}${sum} ${whose.replaceAll(' ', NBSP)}</p><div class="card shop-list up-list">${rows}</div>${top}`;
}

export const clickHud = () => `<div class="click-hud">
  <div class="click-level"><div><b data-c="level"></b><span data-c="left"></span></div><i class="click-bar"><i data-c="progress"></i></i><small data-c="title"></small></div>
  <div class="click-count"><b data-c="purrs"></b><small>мурр</small></div>
</div>`;
export const clickRow = () => `<div class="click-row">
  <div class="click-energy"><div><span>👆 <b data-c="energy"></b></span><span class="click-power" data-c="power"></span></div><i class="click-bar"><i data-c="energybar"></i></i></div>
  <button class="click-up" data-a="upgrades">⬆️ Улучшить<i data-c="can" hidden></i></button>
</div>
<button class="tap-rest" data-a="restGames" hidden></button>`;

/** @param io {api, chat(): current chat id, state(): last server state, toast, haptic, hapticN, openSheet, onGold} */
export function createClicker(io) {
  let base = null, at = 0, chat = null, cat = null;
  let waiting = 0, sending = 0; // taps the server has not answered for yet
  let timer, goldTimer, inFlight = null, level = null;
  // a tap found none left («💤»): the bar under the taps stays until they are full again. They come back one every 6 s:
  // a bar gone at the first one would blink and shift the screen under the finger.
  let rest = false, restEl = null, restHtml = '';

  const stage = () => document.querySelector('.room-stage');
  const unsent = () => waiting + sending;
  const energy = () => Math.max(0, Math.min(base.energyMax, base.energy + (Date.now() - at) * base.energyMax / base.refill) - unsent());
  const purrs = () => base.purrs + unsent() * base.power;

  function adopt(view, sameCat = true) {
    base = view; at = Date.now();
    if (sameCat && level && view.level > level) celebrate(level);
    level = view.level;
  }

  function paint() {
    if (!base) return;
    const put = (key, fn) => document.querySelectorAll(`[data-c="${key}"]`).forEach(fn);
    const text = (key, v) => put(key, (el) => { if (el.textContent !== v) el.textContent = v; });
    const total = base.total + unsent() * base.power;
    text('purrs', big(purrs()));
    text('power', powerText(base));
    text('level', `Ур. ${base.level}`);
    text('title', CLICK_LEVELS[base.level - 1].name);
    text('left', base.next ? `ещё ${big(Math.max(0, base.next - total))}` : 'максимум');
    // a cat that kept its old level may have fewer purrs than the level starts with: the bar waits at 0
    put('progress', (el) => { el.style.width = `${base.next ? Math.max(0, Math.min(100, (total - base.from) / (base.next - base.from) * 100)) : 100}%`; });
    text('energy', `${Math.floor(energy())} / ${base.energyMax}`);
    put('energybar', (el) => { el.style.width = `${energy() / base.energyMax * 100}%`; });
    put('can', (el) => { el.hidden = !Object.values(base.upgrades).some((u) => u.cost !== null && u.cost <= purrs()); });
    paintRest();
  }

  function paintRest() {
    const left = (base.energyMax - energy()) * base.refill / base.energyMax; // ms until full, by the server's numbers
    if (left <= 0) rest = false;
    const bar = document.querySelector('.tap-rest');
    if (!bar) return;
    bar.hidden = !rest;
    if (!rest) return;
    const st = io.state();
    const html = restBar(left, { pair: st?.chat?.kind === 'pair', games: st?.me?.limits?.games });
    if (bar !== restEl || html !== restHtml) { bar.innerHTML = html; restEl = bar; restHtml = html; }
  }

  /** Call after every render: picks up the state and fills the numbers. */
  function sync() {
    const state = io.state();
    const view = state?.clicker;
    if (!view) { flush(); base = level = cat = null; rest = false; clearTimeout(goldTimer); goldTimer = null; return; }
    if (chat !== io.chat() || cat !== state.pet.id) {
      flush();
      waiting = 0; level = null; rest = false;
      chat = io.chat(); cat = state.pet.id;
      clearTimeout(goldTimer); goldTimer = null;
    }
    if (view !== base) adopt(view);
    paint();
    if (base.idle > 0 && !inFlight) flush({ claim: true });
    planGold(base.goldenIn);
  }

  function fx(x, y, text, cls = '') {
    const host = stage();
    if (!host) return;
    const old = host.querySelectorAll('.click-fx');
    if (old.length > 14) old[0].remove();
    const box = host.getBoundingClientRect();
    const el = document.createElement('div');
    el.className = `click-fx ${cls}`;
    el.textContent = text;
    el.style.left = `${Math.max(30, Math.min(box.width - 30, x - box.left + Math.random() * 24 - 12))}px`;
    el.style.top = `${y - box.top}px`;
    host.appendChild(el);
    setTimeout(() => el.remove(), 850);
  }

  /** @returns false when the person has no energy left */
  function tap(event) {
    if (!base) return true;
    const box = document.querySelector('.live-actor')?.getBoundingClientRect();
    // a tap from the keyboard has no coordinates
    const x = event?.clientX || (box ? box.left + box.width / 2 : 0);
    const y = event?.clientY || (box ? box.top + box.height / 3 : 0);
    if (energy() < 1) {
      fx(x, y, '💤');
      const row = document.querySelector('.click-energy');
      row?.classList.remove('empty'); void row?.offsetWidth; row?.classList.add('empty');
      rest = true; paintRest();
      return false;
    }
    waiting += 1;
    fx(x, y, `+${big(base.power)}`);
    paint();
    if (waiting >= MAX_BATCH) flush();
    else timer ??= setTimeout(flush, BATCH_MS);
    return true;
  }

  async function flush({ golden = false, claim = false } = {}) {
    clearTimeout(timer); timer = null;
    while (inFlight) await inFlight;
    if (!chat || (!waiting && !golden && !claim)) return null;
    const to = chat, n = Math.min(waiting, MAX_BATCH);
    waiting -= n; sending = n;
    const job = (async () => {
      try {
        const r = await io.api('/api/tap', { chat: to, n, golden });
        if (to !== chat || !base) return r;
        sending = 0;
        io.state().clicker = r.clicker;
        adopt(r.clicker);
        if (r.idle >= 5) io.toast(`😽 Намурчал{|а} без вас: +${big(r.idle)}`);
        return r;
      } catch (e) {
        if (to === chat) io.toast(e.message);
        return null;
      } finally { sending = 0; }
    })();
    inFlight = job;
    const r = await job;
    inFlight = null;
    paint();
    if (waiting) timer ??= setTimeout(flush, BATCH_MS);
    return r;
  }

  function planGold(wait) {
    if (goldTimer || document.querySelector('.gold-paw')) return;
    goldTimer = setTimeout(() => {
      goldTimer = null;
      const host = stage();
      if (!host || document.hidden || !base) return planGold(20e3);
      const el = document.createElement('button');
      el.className = 'gold-paw';
      el.type = 'button';
      el.setAttribute('aria-label', 'Золотая лапка');
      el.innerHTML = '<svg viewBox="-20 -20 40 40" aria-hidden="true"><use href="#room-paw"/></svg>';
      el.style.left = `${Math.random() < 0.5 ? 6 + Math.random() * 6 : 78 + Math.random() * 6}%`;
      el.style.top = `${46 + Math.random() * 20}%`;
      const gone = setTimeout(() => { el.remove(); planGold(40e3); }, GOLD_SHOWN);
      el.onclick = async (e) => {
        e.stopPropagation();
        clearTimeout(gone); el.remove();
        io.hapticN('success');
        const { clientX: x, clientY: y } = e;
        const r = await flush({ golden: true });
        if (r?.gold) { fx(x, y, `+${big(r.gold)}`, 'gold'); io.onGold?.(); }
        planGold(r?.clicker.goldenIn ?? 60e3);
      };
      host.appendChild(el);
    }, wait + 8e3 + Math.random() * 15e3);
  }

  /** What the levels after `from` gave: «+50 🪙», a thing nobody can buy or a whole set (CLICK_REWARDS). */
  function rewardLine(from) {
    let coins = 0, things = 0, set = false;
    for (let lv = from + 1; lv <= base.level; lv++) {
      coins += CLICK_REWARD_COINS;
      things += (CLICK_REWARDS[lv] || []).length;
      if ((CLICK_REWARDS[lv] || []).length > 1) set = true;
    }
    return `+${coins} 🪙${things ? ` · 🎁 ${set ? 'комплект' : 'вещь'}, которую не купить` : ''}`;
  }

  function celebrate(from = base.level - 1) {
    const host = stage();
    if (!host) return;
    host.querySelector('.click-levelup')?.remove();
    const el = document.createElement('div');
    el.className = 'click-levelup';
    el.setAttribute('role', 'status');
    el.innerHTML = `<b>Уровень ${base.level}!</b><span>${esc(CLICK_LEVELS[base.level - 1].name)}</span><small>${rewardLine(from)}</small><small>теперь +${big(base.power)} за тап</small>`;
    host.appendChild(el);
    io.hapticN('success');
    setTimeout(() => el.remove(), 2600);
  }

  async function sheet() {
    await flush();
    if (!base) return;
    io.openSheet(upgradesSheet(base, io.state()?.chat?.kind === 'pair'), (el) => {
      el.querySelectorAll('[data-short]').forEach((b) => { b.onclick = () => { io.haptic(); io.toast(needPurrs(Number(b.dataset.short))); }; });
      el.querySelectorAll('[data-up]').forEach((b) => { b.onclick = async () => {
        b.disabled = true;
        const id = b.dataset.up, to = chat;
        try {
          const r = await io.api('/api/tap/upgrade', { chat: to, id, level: base.upgrades[id].level });
          if (to !== chat) return;
          io.state().clicker = r.clicker;
          adopt(r.clicker); io.hapticN('success');
        } catch (e) { io.toast(e.message); await io.reload(); }
        paint();
        sheet();
      }; });
    });
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  window.addEventListener('pagehide', () => flush());
  setInterval(() => { if (!document.hidden) paint(); }, 1000);
  return { sync, tap, sheet, flush };
}
