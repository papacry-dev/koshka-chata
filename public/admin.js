// The author's page: how the cats live and who plays. Data comes from GET /api/admin, the server decides who may see it.
import { mountCat } from './cat-live.js';
import { GAMES, g } from './shared.js';

const page = document.getElementById('page');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => Math.round(n).toLocaleString('ru-RU');
const plural = (n, one, few, many) => { const a = n % 100; const b = n % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; };
const date = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const KINDS = { pet: 'Погладили', feed: 'Покормили', play: 'Поиграли', litter: 'Убрали лоток', heal: 'Полечили', want: 'Откликнулись на «мяу»', game: 'Мини-игры', buy: 'Купили', stars: 'За звёзды', warm: 'Согрели котёнка', create: 'Открыли коробку', gift: 'Открыли подарок' };

const PEOPLE = ['человек', 'человека', 'человек'];

function says(cat) {
  if (cat.health < 35) return 'Мне плохо';
  if (cat.hunger < 25) return 'Хочу есть';
  if (cat.clean < 25) return 'Фу, лоток';
  if (cat.mood < 30) return 'Скучно';
  return '';
}

function flat(cat, i) {
  const words = says(cat);
  const who = cat.visitors ? `${cat.visitors} ${plural(cat.visitors, 'гость', 'гостя', 'гостей')} сегодня` : 'сегодня никого';
  const needs = [['Сытость', cat.hunger], ['Радость', cat.mood], ['Лоток', cat.clean], ['Здоровье', cat.health], ['Уровень', cat.level]];
  return `<button class="flat${cat.visitors ? ' lit' : ''}" data-cat="${i}" aria-expanded="false" style="--i:${i}">
    <span class="pane"><span class="actor"></span>${words ? `<span class="says">${words}</span>` : ''}<span class="needs">${needs.map(([k, v]) => `<span>${k}<b>${Math.round(v)}</b></span>`).join('')}</span></span>
    <span class="sill"><strong>${esc(cat.name)}</strong><span>${who}</span></span></button>`;
}

const sum = (days, key) => days.reduce((a, d) => a + d[key], 0);
const weekday = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('ru-RU', { weekday: 'short', timeZone: 'UTC' });

/** Seven days, a number over every bar. */
function week(days, key, since) {
  const max = Math.max(1, ...days.map((d) => d[key]));
  return `<div class="week ${key}">${days.map((d, i) => `<div${i === 6 ? ' class="now"' : ''}><b>${since && d.day < since ? '' : num(d[key])}</b><i style="--h:${d[key] / max}"></i><span>${i === 6 ? 'сейчас' : weekday(d.day)}</span></div>`).join('')}</div>`;
}

/** One line per item: name, bar, number. */
function ranks(list) {
  const max = Math.max(1, ...list.map(([, n]) => n));
  return `<div class="ranks">${list.map(([name, n]) => `<span>${esc(name)}</span><i><u style="width:${n / max * 100}%"></u></i><b>${num(n)}</b>`).join('')}</div>`;
}

function clock(hours) {
  const max = Math.max(1, ...hours);
  return `<div class="clock">${hours.map((n, h) => `<i style="--v:${(n / max).toFixed(2)}" title="${h}:00, дел: ${n}"></i>`).join('')}</div><div class="ends"><span>0:00</span><span>6:00</span><span>12:00</span><span>18:00</span><span>24:00</span></div>`;
}

const when = (at) => { const d = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 864e5); return d < 1 ? 'сегодня' : d === 1 ? 'вчера' : new Date(at).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' }); };
const FOLDERS = [['', 'Новые', 'Новых пожеланий нет. Игроки пишут их в игре, кнопка «💡 Идея»'], ['do', 'Делаем', 'Отметь пожелания кнопкой «Делаем», и здесь соберётся задание агенту'], ['sent', 'У агента', 'Сюда попадает то, что ты скопировал агенту'], ['later', 'Не сейчас', 'Пусто'], ['hide', 'Скрытые', 'Пусто']];
const DECISIONS = [['do', 'Делаем'], ['later', 'Не сейчас'], ['hide', 'Скрыть']];
const FIRST = 5; // the rest is behind a button, the numbers below must stay near
let folder = '';
let all = false;
let wishes = []; // as the server sent them last
let task = '';
let byHand = false; // the clipboard is closed: the task is shown to be copied by hand

function wishBox() {
  const list = wishes.filter((w) => w.status === folder);
  return `<h2>Пожелания игроков</h2>
    <div class="folders">${FOLDERS.map(([key, name]) => { const n = wishes.filter((w) => w.status === key).length; return `<button data-folder="${key}" aria-pressed="${key === folder}">${name}${n ? ` <b>${n}</b>` : ''}</button>`; }).join('')}</div>
    ${folder === 'do' && task ? byHand
    ? `<p>Телефон не дал скопировать сам. Выдели текст и скопируй:</p><textarea class="task" readonly rows="8">${esc(task)}</textarea><button class="copy" data-copied>Скопировано</button>`
    : `<button class="copy" data-copy>Скопировать задание агенту</button><p>Отправь его своему агенту. Он сделает pull request, вливаешь ты.</p>` : ''}
    ${(all ? list : list.slice(0, FIRST)).map((w) => `<div class="wish"><div class="word">${esc(w.text)}<small>${when(w.at)}, №${w.id}</small></div>
      <div class="decide">${DECISIONS.filter(([key]) => key !== w.status).map(([key, name]) => `<button class="${key}" data-wish="${w.id}" data-status="${key}">${name}</button>`).join('')}</div></div>`).join('') || `<p class="none">${FOLDERS.find(([key]) => key === folder)[2]}</p>`}
    ${!all && list.length > FIRST ? `<button class="more" data-all>Показать ещё ${list.length - FIRST}</button>` : ''}
    <p class="note" role="status"></p>`;
}
function showWishes(s) {
  if (s) ({ wishes, task } = s);
  document.getElementById('wishes').innerHTML = wishBox();
}
const note = (text) => { document.querySelector('#wishes .note').textContent = text; };

let saving = false;
async function decide(ids, status, done) {
  if (saving) return;
  saving = true;
  try {
    showWishes(await api('/api/admin/wishes', { ids, status }));
    if (done) note(done);
  } catch (err) { note(`Не сохранилось. ${err.message}`); } finally { saving = false; }
}
const chosen = () => wishes.filter((w) => w.status === 'do').map((w) => w.id);
async function handOver(ids = chosen()) {
  byHand = false;
  await decide(ids, 'sent', 'Скопировано. Вставь задание своему агенту');
}
async function copyTask() {
  const ids = chosen(); // exactly what is in the copied text
  try { await navigator.clipboard.writeText(task); } catch {
    byHand = true;
    showWishes();
    document.querySelector('#wishes .task').select();
    return;
  }
  await handOver(ids);
}

// «🎁 Подарки»: the author's gift to every home (src/gifts.js). What is inside, who gets it, «Разослать» with a second step.
const ICONS = { 'Снегурочка': 'winter_maiden', 'Ёлочка': 'winter_fir', 'Дед Мороз': 'winter_frost' };
let gift = null; // as the server sent it last
let confirming = false;
let sending = false;
const HOMES = ['дом', 'дома', 'домов'];
function giftBox() {
  if (!gift) return '';
  const { f, m } = gift.homes, all = f + m;
  const icon = (name) => (ICONS[name] ? `<img src="wardrobe-v2/atelier-icons/${ICONS[name]}.png" alt="" width="64" height="59">` : '');
  const set = (name) => `<span class="set">${icon(name)}<b>${esc(name)}</b></span>`;
  const inside = `<div class="sets"><div><small>Кошкам</small>${gift.items.f.map(set).join('')}</div><div><small>Котам</small>${gift.items.m.map(set).join('')}</div></div>`;
  const message = `<p class="msg">${esc(g('f', gift.text))}<br>${esc(g('m', gift.text))}<br><span>с кнопкой «🎁 Открыть подарок»: она открывает игру, а там коробка</span></p>`;
  if (gift.sentAt) {
    return `<h2>🎁 Подарки</h2><p>${esc(gift.title)}</p>${inside}
      <div class="sent"><span><b>${num(gift.sent)}</b>${plural(gift.sent, 'дом получил', 'дома получили', 'домов получили')}</span><span><b>${num(gift.opened)}</b>уже ${plural(gift.opened, 'открыл', 'открыли', 'открыли')}</span></div>
      ${gift.silent ? `<p>Из них ${num(gift.silent)} на «🔕 молчать»: без сообщения, подарок ждёт в игре</p>` : ''}
      <p>Разослано ${new Date(gift.sentAt).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}. Второй раз не отправится</p>`;
  }
  return `<h2>🎁 Подарки</h2><p>${esc(gift.title)}: наряды останутся у кошки навсегда</p>${inside}
    <p class="who"><b>${num(all)}</b> ${plural(all, ...HOMES)} получат подарок: ${num(f)} ${plural(f, 'кошка', 'кошки', 'кошек')} и ${num(m)} ${plural(m, 'кот', 'кота', 'котов')}</p>
    ${gift.homes.quiet ? `<p>${num(gift.homes.quiet)} из них на «🔕 молчать»: им без сообщения, подарок ждёт в игре</p>` : ''}
    ${message}
    ${confirming ? `<div class="sure"><p>Отправить в ${num(all)} ${plural(all, ...HOMES)}? Второй раз разослать нельзя</p><div class="decide"><button class="do" data-gift="send"${sending ? ' disabled' : ''}>Да, разослать</button><button data-gift="cancel">Отмена</button></div></div>`
    : `<button class="copy" data-gift="ask"${all ? '' : ' disabled'}>Разослать</button>`}`;
}
function showGift(g) {
  if (g) gift = g;
  const box = document.getElementById('gift');
  if (box) box.innerHTML = giftBox();
}
async function sendGift() {
  if (sending) return;
  sending = true;
  showGift();
  try {
    const s = await api('/api/admin/gift', { campaign: gift.id });
    confirming = false;
    showGift(s.gift);
  } catch (err) { confirming = false; showGift(); document.querySelector('#gift').insertAdjacentHTML('beforeend', `<p class="note">Не отправилось. ${esc(err.message)}</p>`); } finally { sending = false; }
}

let actors = [];
let seen;
function render(s, still) {
  const today = s.days.at(-1);
  const before = s.days.at(-2);
  const cats = s.cats.filter((c) => c.status === 'alive');
  const boxes = s.cats.filter((c) => c.status === 'egg');
  const asked = s.meow.answered + s.meow.ignored;
  const last = s.days.slice(-7);
  const earlier = s.days.slice(0, 7);
  const peak = s.hours.indexOf(Math.max(...s.hours));
  const tapsBefore = s.since.taps && s.since.taps <= s.days[0].day ? `, неделей раньше ${num(sum(earlier, 'taps'))}` : '';
  const fact = (n, text) => `<section class="fact"><b>${n}</b>${text}</section>`;
  const wrong = s.errors.server + s.errors.client;
  for (const a of actors) a.destroy();
  seen?.disconnect();
  ({ wishes, task } = s);
  gift = s.gift || null;
  page.className = still ? 'still' : '';
  page.innerHTML = `
    <div class="scene"><div class="moon"></div>
      <p class="to-stats"><a href="stats.html">📊 Статистика</a></p>
      <div class="count"><b>${num(today.played)}</b><p>${plural(today.played, 'человек зашёл', 'человека зашли', 'человек зашли')} сегодня к&nbsp;кошкам<small>Вчера ${num(before.played)}. Всего знакомы ${num(s.totals.people)}</small></p></div>
      <div class="house"><div class="chimney"><div class="smoke"></div><div class="smoke"></div></div>
        <div class="windows">${cats.map(flat).join('')}</div>
        <div class="porch"><div class="door"></div>${boxes.length ? `<div class="box"><i>📦</i>${boxes.length === 1 ? esc(boxes[0].name) : `${boxes.length} ${plural(boxes.length, 'котёнок', 'котёнка', 'котят')}`}<br>${boxes.length === 1 ? 'ждёт' : 'ждут'} дом</div>` : ''}</div>
      </div></div>
    <div class="yard">
      ${gift ? `<section class="wide" id="gift">${giftBox()}</section>` : ''}
      <section class="wide" id="wishes">${wishBox()}</section>
      <section class="half"><h2>Люди по дням</h2><p>За 7 дней ${num(s.week.people)} ${plural(s.week.people, ...PEOPLE)}, неделей раньше ${num(s.week.before)}</p>${week(last, 'played')}</section>
      <section class="half"><h2>Тапы по дням</h2><p>${s.since.taps ? `${s.since.taps > last[0].day ? `С ${date(s.since.taps)}` : 'За 7 дней'} ${num(sum(last, 'taps'))}${tapsBefore}` : 'Счёт начнётся с первого тапа'}</p>${week(last, 'taps', s.since.taps)}</section>
      ${fact(num(s.week.newcomers), `${plural(s.week.newcomers, 'новый игрок', 'новых игрока', 'новых игроков')} за 7 дней`)}
      ${fact(asked ? `${Math.round(s.meow.answered / asked * 100)}%` : '0', asked ? `«мяу» с ответом: ${s.meow.answered} из ${asked}` : '«мяу» с ответом пока не было')}
      ${fact(num(s.week.stars), `${plural(s.week.stars, 'звезда', 'звезды', 'звёзд')} потрачено за 7 дней`)}
      ${fact(num(wrong), wrong ? `${plural(wrong, 'ошибка', 'ошибки', 'ошибок')}: сервер ${num(s.errors.server)}, телефоны ${num(s.errors.client)}` : 'ошибок за 7 дней')}
      <section class="wide"><h2>Когда играют</h2><p>${s.hours[peak] ? `Чаще всего с ${peak}:00 до ${peak + 1}:00. Чем ярче, тем больше дел` : 'За 7 дней никто не играл'}</p>${clock(s.hours)}</section>
      <section class="half"><h2>Что делают</h2><p>Сколько раз за 7 дней</p>${ranks(s.kinds.map((k) => [KINDS[k.kind] || k.kind, k.n]))}</section>
      <div class="half stack">
        <section><h2>Любимые игры</h2><p>${s.games.length ? 'Сколько раз сыграли за 7 дней' : 'За 7 дней не играли'}</p>${ranks(s.games.map((g) => [GAMES[g.game]?.name || g.game, g.n]))}</section>
        ${s.ratings.n ? `<section><h2>Как вам кошка</h2><p>Средняя оценка ${s.ratings.avg.toFixed(1).replace('.', ',')} из 3, ответов за 7 дней: ${num(s.ratings.n)}</p></section>` : ''}
      </div>
    </div>`;
  const hosts = [...page.querySelectorAll('.actor')];
  actors = hosts.map((host, i) => mountCat(host, cats[i], { prefix: `house${i}`, onStroke() {}, onError: console.error }));
  // only the cats on the screen move
  seen = new IntersectionObserver((list) => { for (const e of list) actors[hosts.indexOf(e.target)]?.pause(!e.isIntersecting); });
  for (const [i, host] of hosts.entries()) { actors[i].pause(true); seen.observe(host); }
  page.onclick = (e) => {
    const gb = e.target.closest('#gift button');
    if (gb) {
      if (gb.dataset.gift === 'ask') { confirming = true; showGift(); }
      else if (gb.dataset.gift === 'cancel') { confirming = false; showGift(); }
      else if (gb.dataset.gift === 'send') sendGift();
      return;
    }
    const b = e.target.closest('#wishes button');
    if (b) {
      if (b.dataset.folder !== undefined) { folder = b.dataset.folder; all = byHand = false; showWishes(); }
      else if (b.dataset.all !== undefined) { all = true; showWishes(); }
      else if (b.dataset.wish) decide([Number(b.dataset.wish)], b.dataset.status);
      else if (b.dataset.copy !== undefined) copyTask();
      else handOver();
      return;
    }
    const window_ = e.target.closest('[data-cat]');
    if (window_) window_.setAttribute('aria-expanded', window_.getAttribute('aria-expanded') !== 'true');
  };
}

// a day-old login (the page stayed open): the server refuses it with «закрой и открой снова»; the page says it and stops asking
let stale = false;
async function api(path, body) {
  const tg = window.Telegram?.WebApp;
  const dev = new URLSearchParams(location.search);
  const headers = tg?.initData ? { authorization: `tma ${tg.initData}` } : dev.get('dev') ? { 'x-dev-user': `${Number(dev.get('uid')) || 1}:Dev` } : {};
  const res = await fetch(path, body ? { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(body) } : { headers });
  const data = await res.json();
  if (!res.ok) { if (data.stale) stale = true; throw new Error(data.error); }
  return data;
}

async function load(still = false) {
  try {
    const data = await api('/api/admin');
    if (still && (saving || byHand || confirming || sending)) return;
    render(data, still);
  } catch (err) {
    if (still && !stale) return; // the numbers on the screen are a minute old, that is better than an error
    page.innerHTML = `<p class="wait">${stale ? '' : 'Не открылось. '}${esc(err.message)}</p>`;
  }
}

window.Telegram?.WebApp?.ready();
load();
setInterval(() => { if (!stale && !document.hidden && !saving && !byHand && !page.querySelector('[aria-expanded=true]')) load(true); }, 60e3);
