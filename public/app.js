import { petSVG } from './pet.js';
import { runGame } from './games.js';
import {
  LOOK, LOOK_LABELS, randomLook, randomName, FOODS, LIMITS, STAGES, BRANCHES, SHOP, GAMES, FAIR_CATEGORIES, FAIR_WEIGHTS, REWARDED_GAMES_PER_DAY,
} from './shared.js';

const tg = window.Telegram?.WebApp;
const qs = new URLSearchParams(location.search);
const DEV = qs.has('dev');
const initData = tg?.initData || '';
const $app = document.getElementById('app');

const S = { me: null, chat: null, state: null, tab: 'pet', tour: null, fair: null, pair: null, ctor: null, busy: false };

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
  t.textContent = text;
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
  const res = await fetch(path, { method: body ? 'POST' : 'GET', headers, body: body ? JSON.stringify(body) : undefined });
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

function floatFx(text, color = '#ff4d8d') {
  const wrap = document.querySelector('.pet-stage');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'float-fx';
  el.style.color = color;
  el.textContent = text;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}
function poke() {
  const w = document.querySelector('.pet-wrap');
  if (!w) return;
  w.classList.remove('poke'); void w.offsetWidth; w.classList.add('poke');
}

function openSheet(html, bind) {
  const sheet = document.getElementById('sheet');
  sheet.querySelector('.sheet-body').innerHTML = html;
  sheet.classList.remove('hidden');
  sheet.querySelector('.sheet-bg').onclick = closeSheet;
  bind?.(sheet.querySelector('.sheet-body'));
}
function closeSheet() { document.getElementById('sheet').classList.add('hidden'); }

const petData = (p) => ({ ...p, sleeping: p.sleeping });
const bar = (v, color) => `<div class="bar"><i style="width:${Math.max(2, Math.round(v))}%;background:${color}"></i></div>`;
const needColor = (v) => (v > 60 ? 'var(--green)' : v > 30 ? 'var(--yellow)' : 'var(--red)');

// ------------------------------------------------------------------ boot
async function boot() {
  if (tg) {
    tg.ready(); tg.expand();
    try { tg.setHeaderColor('#fff7ec'); tg.setBackgroundColor('#fff7ec'); tg.disableVerticalSwipes?.(); } catch {}
  }
  if (!initData && !DEV) {
    $app.innerHTML = `<div class="loading"><div class="spinner">🐾</div>Открой игру из Telegram</div>`;
    return;
  }
  try {
    S.me = await api('/api/me');
    const fromUrl = Number(qs.get('chat')) || null;
    const last = Number(localStorage.getItem('chat')) || null;
    S.chat = fromUrl || S.me.startChat || (S.me.chats.find((c) => c.chat_id === last) ? last : null) || (S.me.chats.length === 1 ? S.me.chats[0].chat_id : null);
    if (S.chat) await loadState(); else render();
  } catch (e) {
    $app.innerHTML = `<div class="loading"><div class="spinner">😿</div>${esc(e.message)}</div>`;
  }
  setInterval(() => { if (!document.hidden && S.chat && S.tab === 'pet' && !S.busy && !document.querySelector('.game-overlay')) loadState().catch(() => {}); }, 30000);
}

async function loadState() {
  S.state = await api(`/api/state?chat=${S.chat}`);
  localStorage.setItem('chat', S.chat);
  render();
}

// ------------------------------------------------------------------ render dispatcher (keeps scroll positions)
function render() {
  const keep = {};
  document.querySelectorAll('[data-keep]').forEach((el) => { keep[el.dataset.keep] = el.scrollLeft; });
  const y = window.scrollY;
  const st = S.state;
  let html;
  if (!S.chat) html = chatsScreen();
  else if (!st.pet) html = ctorScreen();
  else if (st.pet.status === 'egg') html = eggScreen();
  else html = mainScreen();
  $app.innerHTML = html;
  document.querySelectorAll('[data-keep]').forEach((el) => { if (keep[el.dataset.keep]) el.scrollLeft = keep[el.dataset.keep]; });
  window.scrollTo(0, y);
  bind();
}

// event delegation: data-a="action" data-v="value"
function bind() {
  $app.querySelectorAll('[data-a]').forEach((el) => {
    el.onclick = (e) => { e.stopPropagation(); handlers[el.dataset.a]?.(el.dataset.v, el); };
  });
  const name = $app.querySelector('.name-input');
  if (name) name.oninput = () => { S.ctor.name = name.value; };
}

// ------------------------------------------------------------------ screens
function chatsScreen() {
  const chats = S.me.chats;
  return `<div class="screen">
    <div class="center" style="margin:20px 0 10px">${petSVG({ look: randomLook(), stage: 3, mood: 90 }, { size: 150 })}</div>
    <h2 class="center" style="margin:0 0 6px">Питомец чата</h2>
    <p class="center muted" style="margin:0 0 18px">Общий тамагочи для вашей группы. Растите питомца всем чатом и соревнуйтесь с другими чатами!</p>
    ${chats.length ? `<div class="section-title">Твои чаты</div>${chats.map((c) => `<button class="chat-item" data-a="pickChat" data-v="${c.chat_id}">
      ${c.look ? petSVG({ look: c.look, stage: c.stage, status: c.status, mood: 80 }, { size: 46, animate: false }) : '<span style="font-size:36px">🥚</span>'}
      <div><b>${esc(c.title)}</b><div class="muted">${c.pet_name ? esc(c.pet_name) : 'Нет питомца'}</div></div></button>`).join('')}` : ''}
    <button class="btn block" style="margin-top:12px" data-a="addToGroup">➕ Добавить в группу</button>
    ${DEV ? `<button class="btn secondary block" style="margin-top:10px" data-a="pickChat" data-v="-100500">🧪 Тестовый чат</button>` : ''}
  </div>`;
}

function optChips(key) {
  const opts = LOOK[key];
  const cur = S.ctor.look[key];
  const L = LOOK_LABELS[key];
  if (key === 'color' || key === 'accent') {
    return `<div class="opt-row"><div class="lbl">${L.title}</div><div class="chips" data-keep="${key}">${opts.map((v) => `<button class="swatch ${v === cur ? 'on' : ''}" style="background:${v}" data-a="setLook" data-v="${key}|${v}"></button>`).join('')}</div></div>`;
  }
  if (key === 'cheeks') {
    return `<div class="opt-row"><div class="lbl">${L.title}</div><div class="chips">${[true, false].map((v) => `<button class="chip ${v === cur ? 'on' : ''}" style="padding:10px 16px" data-a="setLook" data-v="cheeks|${v}">${v ? 'Да ☺️' : 'Нет'}</button>`).join('')}</div></div>`;
  }
  return `<div class="opt-row"><div class="lbl">${L.title}</div><div class="chips" data-keep="${key}">${opts.map((v) => `<button class="chip ${v === cur ? 'on' : ''}" data-a="setLook" data-v="${key}|${v}">
    ${petSVG({ look: { ...S.ctor.look, [key]: v }, stage: 3, mood: 80 }, { size: 54, animate: false })}${L[v] || v}</button>`).join('')}</div></div>`;
}

function ctorScreen() {
  S.ctor ??= { look: randomLook(), name: randomName() };
  const mem = S.state.memorial;
  return `<div class="screen">
    <div class="topbar"><div class="chat-title">Новый питомец для <b>${esc(S.state.chat?.title)}</b></div></div>
    ${mem.length ? `<div class="card"><h3>🕯️ Мемориал</h3><div class="memorial">${mem.map((m) => `<div class="m">${petSVG({ ...m, mood: 50 }, { size: 60, animate: false })}<div>${esc(m.name)}</div></div>`).join('')}</div><p class="muted" style="margin:6px 0 0">Они ушли без заботы. С новым питомцем будьте внимательнее 💛</p></div>` : ''}
    <div class="card">
      <div class="ctor-preview"><div class="pet-wrap">${petSVG({ look: S.ctor.look, stage: 3, mood: 90 }, { size: 190 })}</div></div>
      <input class="name-input" maxlength="20" placeholder="Имя питомца" value="${esc(S.ctor.name)}">
      <div class="row" style="margin-top:10px"><button class="btn secondary" style="flex:1" data-a="randomize">🎲 Случайно</button></div>
    </div>
    <div class="card">${['shape', 'color', 'pattern', 'accent', 'eyes', 'mouth', 'top', 'cheeks'].map(optChips).join('')}</div>
    <button class="btn block" data-a="create">🥚 Создать яйцо</button>
    <button class="btn blue block" style="margin-top:10px" data-a="createRandom">🎁 Сюрприз-яйцо (внешность — секрет)</button>
    <p class="muted center">Яйцо вылупится, когда его согреют несколько человек из чата</p>
  </div>`;
}

function eggScreen() {
  const { pet, egg } = S.state;
  return `<div class="screen">
    <div class="topbar"><div class="chat-title"><b>${esc(S.state.chat?.title)}</b></div></div>
    <div class="card pet-stage">
      <div class="pet-wrap" data-a="poke">${petSVG(pet, { size: 200, warmers: egg.warmers.length })}</div>
      <h2 class="pet-name">Яйцо «${esc(pet.name)}»</h2>
      <p class="muted" style="margin:4px 0 12px">Нужно тепло ${egg.need} разных людей из чата</p>
      <div style="width:80%;margin-bottom:12px">${bar((egg.warmers.length / egg.need) * 100, 'linear-gradient(90deg,#ffb703,#ff4d8d)')}<div class="center muted" style="margin-top:4px">🔥 ${egg.warmers.length} / ${egg.need}</div></div>
      ${egg.warmers.length ? `<p class="muted">Согрели: ${egg.warmers.map(esc).join(', ')}</p>` : ''}
      <button class="btn block" data-a="warm" ${egg.iWarmed ? 'disabled' : ''}>${egg.iWarmed ? '✅ Ты уже согрел' : '🔥 Согреть яйцо'}</button>
      <button class="btn secondary block" style="margin-top:10px" data-a="shareEgg">📣 Позвать чат</button>
    </div>
  </div>`;
}

function mainScreen() {
  const body = { pet: petTab, games: gamesTab, fair: fairTab, shop: shopTab }[S.tab]();
  const tabs = [['pet', '🐾', 'Питомец'], ['games', '🎮', 'Игры'], ['fair', '🎪', 'Ярмарка'], ['shop', '🛍️', 'Магазин']];
  return `<div class="screen">
    <div class="topbar"><div class="chat-title">${S.me.chats.length > 1 ? `<span data-a="switchChat">⇄ </span>` : ''}<b>${esc(S.state.chat?.title)}</b></div><div class="coins">🪙 ${S.state.pet.coins}</div></div>
    ${body}
  </div>
  <nav class="tabbar">${tabs.map(([k, e, t]) => `<button class="tab ${S.tab === k ? 'on' : ''}" data-a="tab" data-v="${k}"><span class="em">${e}</span>${t}</button>`).join('')}</nav>`;
}

const FEED_TEXT = {
  create: () => 'создал(а) яйцо 🥚', warm: () => 'согрел(а) яйцо 🔥', wash: () => 'искупал(а) 🛁', play: () => 'поиграл(а) 💞',
  sleep: () => 'уложил(а) спать 😴', heal: () => 'дал(а) лекарство 💊',
  feed: (d) => `покормил(а) ${FOODS[d]?.emoji || ''}`,
  game: (d) => { const [g, s] = (d || '').split(':'); return `${GAMES[g]?.emoji || '🎮'} набрал(а) ${s}`; },
  buy: (d) => `купил(а) ${SHOP.find((i) => i.id === d)?.emoji || '🎁'}`,
};

function petTab() {
  const { pet, me, feed } = S.state;
  const b = BRANCHES[pet.branch] || BRANCHES[''];
  const lim = me.limits;
  const sleepLeft = pet.sleeping ? fmtLeft(pet.sleep_until - Date.now()) : '';
  const xpPct = pet.nextXp ? ((pet.xp - pet.stageXp) / (pet.nextXp - pet.stageXp)) * 100 : 100;
  const act = (kind, em, t, left, alert) => `<button class="act ${left === 0 || pet.sleeping ? 'off' : ''} ${alert ? 'alert' : ''}" data-a="act" data-v="${kind}"><span class="em">${em}</span><span class="t">${t}</span><span class="n">${left === null ? '&nbsp;' : `${left}/${LIMITS[kind]}`}</span></button>`;
  return `
  <div class="card pet-stage">
    <div class="pet-wrap" data-a="poke">${petSVG(petData(pet), { size: 210 })}</div>
    <h2 class="pet-name">${esc(pet.name)}</h2>
    <div class="badges"><span class="badge">${STAGES[pet.stage].name}</span>${pet.branch ? `<span class="badge">${b.emoji} ${b.name}</span>` : ''}${pet.sleeping ? `<span class="badge">😴 спит ещё ${sleepLeft}</span>` : ''}</div>
    ${pet.medals.length ? `<div class="medals">${pet.medals.slice(-4).map((m) => `<span class="medal">${esc(m.label)}</span>`).join('')}</div>` : ''}
    <div class="xp"><div class="xp-bar"><i style="width:${xpPct}%"></i></div><div class="center muted" style="margin-top:3px">${pet.nextXp ? `${pet.xp} / ${pet.nextXp} опыта до «${STAGES[pet.stage + 1].name}»` : 'Максимальная стадия 🌟'}</div></div>
  </div>
  ${pet.health < 70 ? `<div class="heal-banner"><span>${pet.health < 35 ? '🤒 Питомец болеет!' : '🤧 Питомцу нездоровится'} Нужны лекарства от разных людей</span><button class="btn small" data-a="act" data-v="heal" ${lim.heal ? '' : 'disabled'}>💊 ${lim.heal}/${LIMITS.heal}</button></div>` : ''}
  <div class="card"><div class="needs">
    ${[['hunger', '🍖 Сытость'], ['mood', '😊 Настроение'], ['clean', '🛁 Чистота'], ['energy', '⚡ Энергия']].map(([k, l]) => `<div class="need"><div class="lbl"><span>${l}</span><span>${Math.round(pet[k])}</span></div>${bar(pet[k], needColor(pet[k]))}</div>`).join('')}
    <div class="need full"><div class="lbl"><span>❤️ Здоровье</span><span>${Math.round(pet.health)}</span></div>${bar(pet.health, needColor(pet.health))}</div>
  </div></div>
  <div class="actions" style="margin-bottom:12px">
    ${act('feed', '🍖', 'Кормить', lim.feed, pet.hunger < 30)}
    ${act('wash', '🛁', 'Мыть', lim.wash, pet.clean < 30)}
    ${act('play', '🧸', 'Играть', lim.play, pet.mood < 30)}
    ${act('sleep', '🌙', 'Спать', null, pet.energy < 25)}
  </div>
  <p class="muted center" style="margin:-4px 0 12px">У каждого свои лимиты в день — заботьтесь всем чатом 💛</p>
  <div class="card"><h3>📜 Лента чата</h3>
    <ul class="feed">${feed.length ? feed.map((f) => `<li><span><b>${esc(f.name || 'Кто-то')}</b> ${FEED_TEXT[f.kind]?.(f.detail) || f.kind}</span><span class="when">${ago(f.created_at)}</span></li>`).join('') : '<li class="muted">Пока пусто</li>'}</ul>
  </div>
  <div class="card"><h3>📊 Характеристики</h3><div class="needs">
    <div class="need"><div class="lbl"><span>💪 Сила</span><span>${pet.strength.toFixed(1)}</span></div>${bar(pet.strength, 'var(--blue)')}</div>
    <div class="need"><div class="lbl"><span>🤸 Ловкость</span><span>${pet.agility.toFixed(1)}</span></div>${bar(pet.agility, 'var(--blue)')}</div>
  </div><p class="muted" style="margin:8px 0 0">Тренируются в мини-играх — важны для ярмарки</p></div>`;
}

function gamesTab() {
  const t = S.tour;
  if (!t) { loadTour(); return `<div class="card center muted">Загрузка турнира...</div>`; }
  const left = S.state.me.limits.games;
  const myId = S.chat;
  return `
  <div class="hero"><h2>🏆 Турнир чатов</h2>
    ${t.mine ? `<div class="row between"><div><div class="big">${t.mine.rank} место</div><div class="muted">из ${t.totalChats} чатов · ${t.mine.score} очков</div></div><div style="font-size:52px">${['🥇', '🥈', '🥉'][t.mine.rank - 1] || '⚔️'}</div></div>
      ${t.mine.rank > 1 ? `<div style="margin-top:8px;font-weight:700">До ${t.mine.rank - 1} места: ${t.mine.gapUp} очков</div>` : '<div style="margin-top:8px;font-weight:700">Вы лидеры! Держите позицию 🔥</div>'}`
    : `<div class="big" style="font-size:28px">Ваш чат ещё не в игре</div><div class="muted">Сыграйте, чтобы попасть в таблицу</div>`}
    <div class="muted" style="margin-top:8px">⏳ До конца недели: ${fmtLeft(t.endsAt - Date.now())} · в зачёт идут 5 лучших игроков чата</div>
  </div>
  <div class="games">${Object.entries(GAMES).map(([k, g]) => `<div class="card game-card"><div class="gem">${g.emoji}</div><div class="info"><b>${g.name}</b><div class="muted">${g.desc}</div><div class="muted">Твой рекорд недели: <b>${t.myBest[k] || 0}</b></div></div><button class="btn small" data-a="play" data-v="${k}">Играть</button></div>`).join('')}</div>
  <p class="muted center">${left > 0 ? `Награды питомцу (монеты, опыт, ${'сила/ловкость'}): ещё ${left} из ${REWARDED_GAMES_PER_DAY} игр сегодня` : 'Награды на сегодня собраны — но очки в турнир идут всегда!'}</p>
  <div class="card"><h3>🌍 Топ чатов недели</h3><ul class="lb">${t.top.length ? t.top.map((r) => `<li class="${r.chat_id === myId ? 'me' : ''}"><span class="pos">${['🥇', '🥈', '🥉'][r.rank - 1] || r.rank}</span><span class="name">${esc(r.title)}</span><span class="muted">👥${r.players}</span><span class="sc">${r.score}</span></li>`).join('') : '<li class="muted">Никто ещё не играл — станьте первыми!</li>'}</ul></div>
  <div class="card"><h3>👥 Игроки вашего чата</h3><ul class="lb">${t.players.length ? t.players.map((p, i) => `<li class="${p.user_id === S.me.user.id ? 'me' : ''}"><span class="pos">${i + 1}</span><span class="name">${esc(p.name)}</span><span class="muted">${GAMES.catch.emoji}${p.catch} ${GAMES.power.emoji}${p.power}</span></li>`).join('') : '<li class="muted">Пока никто</li>'}</ul></div>
  ${t.lastWeek ? `<p class="muted center">Прошлая неделя: ${t.lastWeek.rank} место (${t.lastWeek.score} очков)</p>` : ''}`;
}

function fairTab() {
  const f = S.fair;
  if (!f) { loadFair(); return `<div class="card center muted">Загрузка ярмарки...</div>`; }
  const pet = S.state.pet;
  const mIdx = Number(f.month.split('-')[1]) - 1;
  const prevIdx = Number(f.prevMonth.split('-')[1]) - 1;
  const cats = Object.entries(FAIR_CATEGORIES);
  return `
  <div class="hero fair"><h2>🎪 Ярмарка ${MONTHS_GEN[mIdx]}</h2>
    <div class="muted">Итоги через ${fmtLeft(f.endsAt - Date.now())} · участников: ${f.participants}</div>
    ${f.registered ? `<div style="margin-top:10px;font-weight:800">✅ ${esc(pet.name)} участвует${f.place ? ` · сейчас ${f.place} место` : ''}</div>` : `<button class="btn secondary block" style="margin-top:12px" data-a="fairRegister">📝 Записать ${esc(pet.name)} на ярмарку</button>`}
  </div>
  ${f.preview ? `<div class="card"><h3>📋 Оценки жюри (сейчас)</h3>${cats.map(([k, c]) => `<div class="cat"><div class="lbl"><span>${c.emoji} ${c.name} <span class="muted">×${FAIR_WEIGHTS[k] * 100}%</span></span><span>${f.preview[k]}</span></div>${bar(f.preview[k], 'linear-gradient(90deg,#ff9f43,#ff4d8d)')}<div class="desc">${c.desc}</div></div>`).join('')}
    <div class="row between" style="margin-top:8px;font-weight:900;font-size:18px"><span>⭐ Итоговый балл</span><span>${f.preview.total}</span></div></div>` : ''}
  <div class="card"><h3>❤️ Кто милее?</h3>
    <p class="muted" style="margin:-4px 0 10px">Выбирай питомцев других чатов — это и есть народная оценка внешнего вида. +1 🪙 в копилку за голос. Сегодня: ${f.votesToday}/${f.votesMax}</p>
    ${voteBlock()}
  </div>
  ${f.podium.length ? `<div class="card"><h3>🏅 Победители ярмарки ${MONTHS_GEN[prevIdx]}</h3>
    <div class="podium">${[1, 0, 2].map((i) => f.podium[i]).map((r, j) => r ? `<div class="p">${petSVG({ look: r.look, stage: 3, mood: 90 }, { size: 74, animate: false })}<b>${esc(r.pet_name)}</b><span class="muted">${r.total}</span><div class="step" style="height:${[46, 64, 34][j]}px;background:${['#c0c0c0', '#ffc300', '#cd7f32'][j]}">${[2, 1, 3][j]}</div></div>` : '<div></div>').join('')}</div>
    ${f.myLast ? `<p style="margin:12px 0 0;font-weight:700">Ваш результат: ${f.myLast.rank} место · ${f.myLast.total} баллов</p>${JSON.parse(f.myLast.awards || '[]').map((a) => `<span class="medal">${esc(a.label)}</span>`).join(' ')}` : ''}
  </div>` : ''}
  <div class="card"><h3>📖 Как проходит ярмарка</h3>
    <p class="muted" style="margin:0">Весь месяц: записывайтесь и голосуйте в «Кто милее?». 1-го числа следующего месяца жюри подводит итоги по 4 категориям.<br><br>
    🥇🥈🥉 Топ-3 по итоговому баллу — медали и 1000/600/400 🪙<br>✨💪😊🤝 Лучший в каждой категории — свой титул и 250 🪙<br>❤️ «Народный любимец» — лидер голосования<br>Каждый участник получает 50 🪙. Медали навсегда остаются у питомца.</p></div>`;
}

function voteBlock() {
  const p = S.pair;
  if (p === false) return '<p class="muted center">...</p>';
  if (p === undefined || p === null) { loadPair(); return '<p class="muted center">...</p>'; }
  if (!p.pair) return `<p class="muted center">Пока мало участников из других чатов. Позовите друзей завести питомцев! 🐣</p><button class="btn secondary block" data-a="shareFair">📣 Пригласить</button>`;
  if (S.fair.votesToday >= S.fair.votesMax) return '<p class="center">На сегодня голоса закончились — возвращайся завтра! 💤</p>';
  return `<div class="vote">${p.pair.map((c) => `<button class="vote-card" data-a="vote" data-v="${c.chat_id}">${petSVG({ ...c, status: 'alive', sleeping: false }, { size: 120, animate: false })}<span class="vn">${esc(c.name)}</span><span class="vc">${esc(c.title)}</span></button>`).join('')}</div>`;
}

function shopTab() {
  const pet = S.state.pet;
  const eq = pet.equipped;
  return `
  <div class="card pet-stage"><div class="pet-wrap">${petSVG(petData(pet), { size: 170 })}</div>
    <p class="muted" style="margin:4px 0 0">Наряд даёт баллы в категории «Внешний вид» на ярмарке</p></div>
  <div class="shop">${SHOP.map((it) => {
    const owned = pet.items.includes(it.id);
    const on = eq[it.slot] === it.id;
    return `<div class="item ${on ? 'on' : ''}"><span class="em">${it.emoji}</span><span class="nm">${it.name}</span>
      ${owned ? `<button class="btn small ${on ? 'secondary' : 'green'}" data-a="equip" data-v="${it.id}|${on ? 0 : 1}">${on ? 'Снять' : 'Надеть'}</button>`
        : `<button class="btn small" data-a="buy" data-v="${it.id}" ${pet.coins < it.price ? 'disabled' : ''}>🪙 ${it.price}</button>`}</div>`;
  }).join('')}</div>
  <p class="muted center" style="margin-top:14px">Монеты общие для всего чата: их приносят мини-игры, турниры, ярмарка и голосование</p>`;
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
  pickChat: (v) => guarded(async () => { S.chat = Number(v); S.tour = S.fair = S.pair = null; S.tab = 'pet'; await loadState(); }),
  switchChat: () => { S.chat = null; S.state = null; render(); },
  addToGroup: () => {
    const url = `https://t.me/${S.me.bot}?startgroup=pet`;
    if (!S.me.bot) return toast('Бот не запущен');
    tg?.openTelegramLink ? tg.openTelegramLink(url) : window.open(url);
  },
  tab: (v) => { S.tab = v; haptic(); if (v === 'games') S.tour = null; if (v === 'fair') { S.fair = null; S.pair = null; } render(); window.scrollTo(0, 0); },
  poke: () => { poke(); haptic('soft'); const p = S.state.pet; if (p.status === 'alive') floatFx(p.sleeping ? '💤' : ['💗', '😊', '✨', '🎵'][Math.floor(Math.random() * 4)]); },

  setLook: (v) => {
    const [k, val] = v.split('|');
    S.ctor.look[k] = k === 'cheeks' ? val === 'true' : val;
    haptic(); render();
  },
  randomize: () => { S.ctor = { look: randomLook(), name: randomName() }; haptic('medium'); render(); },
  create: () => guarded(async () => { S.state = await api('/api/create', { chat: S.chat, name: S.ctor.name, look: S.ctor.look }); hapticN('success'); S.ctor = null; render(); }),
  createRandom: () => guarded(async () => { S.state = await api('/api/create', { chat: S.chat, name: S.ctor.name, random: true }); hapticN('success'); S.ctor = null; render(); }),
  warm: () => guarded(async () => {
    const r = await api('/api/warm', { chat: S.chat });
    S.state = r.state; hapticN('success'); render();
    toast(r.hatched ? '🐣 Вылупился!' : `🔥 Тепло! ${r.warmers}/${r.need}`);
  }),
  shareEgg: () => share(`🥚 Наш питомец «${S.state.pet.name}» ещё в яйце! Помоги его согреть 🔥`),
  shareFair: () => share('🎪 Заведи питомца своему чату и приходи на ярмарку питомцев!'),

  act: (kind) => {
    const pet = S.state.pet;
    if (pet.sleeping) { toast(`${pet.name} спит 😴`); return; }
    if (kind === 'feed') {
      openSheet(`<h3>Чем угостить ${esc(pet.name)}?</h3>${Object.entries(FOODS).map(([k, f]) => `<button class="food" data-food="${k}"><span class="em">${f.emoji}</span><div><b>${f.name}</b><div class="muted">${f.desc}</div></div></button>`).join('')}<p class="muted center">Осталось кормлений сегодня: ${S.state.me.limits.feed}/${LIMITS.feed}</p>`,
        (el) => el.querySelectorAll('[data-food]').forEach((b) => { b.onclick = () => { closeSheet(); doAct('feed', b.dataset.food); }; }));
      return;
    }
    doAct(kind);
  },
  play: (game) => startGame(game),
  buy: (id) => guarded(async () => { S.state = { ...S.state, ...(await api('/api/buy', { chat: S.chat, item: id })) }; hapticN('success'); toast('Куплено и надето! ✨'); render(); }),
  equip: (v) => guarded(async () => { const [id, on] = v.split('|'); S.state = { ...S.state, ...(await api('/api/equip', { chat: S.chat, item: id, on: on === '1' })) }; haptic(); render(); }),
  fairRegister: () => guarded(async () => { S.fair = await api('/api/fair/register', { chat: S.chat }); hapticN('success'); toast('Записаны на ярмарку! 🎪'); render(); }),
  vote: (v, el) => guarded(async () => {
    el.classList.add('win'); haptic('medium');
    const r = await api('/api/fair/vote', { chat: S.chat, winner: Number(v) });
    S.fair.votesToday = r.votesToday;
    S.state.pet.coins += 1;
    await new Promise((res) => setTimeout(res, 250));
    S.pair = null; render();
  }),
};

async function doAct(kind, food) {
  await guarded(async () => {
    const r = await api('/api/act', { chat: S.chat, kind, food });
    S.state = r.state;
    render();
    hapticN('success');
    poke();
    floatFx(r.msg);
  });
}

async function startGame(game) {
  if (S.busy) return;
  let sid;
  try { ({ sid } = await api('/api/game/start', { chat: S.chat, game })); } catch (e) { toast(e.message); return; }
  runGame(game, {
    color: S.state.pet.look.color,
    onEnd: async (score) => {
      if (score === null) return;
      try {
        const r = await api('/api/game/finish', { sid, score });
        const g = GAMES[game];
        const rw = r.rewards;
        openSheet(`<h3>${g.emoji} ${g.name}</h3>
          <div class="result-big">${r.score}</div>
          <p class="center" style="margin:0;font-weight:700">${r.newRecord ? '🎉 Новый рекорд недели!' : `Рекорд недели: ${r.best}`}</p>
          ${rw ? `<div class="rewards"><span>+${rw.coins} 🪙</span><span>+${rw.xp} опыта</span><span>+${rw.gain} ${rw.stat === 'strength' ? '💪 силы' : '🤸 ловкости'}</span><span>+${rw.mood} 😊</span></div>` : '<p class="muted center">Награды на сегодня собраны, но очки в турнир засчитаны</p>'}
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
