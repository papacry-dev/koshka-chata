// The author's page: how the cats live and who plays. Data comes from GET /api/admin, the server decides who may see it.
import { mountCat } from './cat-live.js';

const page = document.getElementById('page');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => Math.round(n).toLocaleString('ru-RU');
const plural = (n, one, few, many) => { const a = n % 100; const b = n % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; };
const date = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const KINDS = { pet: 'Погладили', feed: 'Покормили', play: 'Поиграли', litter: 'Убрали лоток', heal: 'Полечили', want: 'Откликнулись на «мяу»', game: 'Мини-игры', buy: 'Купили', stars: 'За звёзды', warm: 'Согрели котёнка', create: 'Открыли коробку' };

const PAW = '<svg viewBox="0 0 24 24"><ellipse cx="12" cy="16.5" rx="6" ry="5"/><circle cx="4.5" cy="11" r="2.6"/><circle cx="9" cy="5.6" r="2.8"/><circle cx="15" cy="5.6" r="2.8"/><circle cx="19.5" cy="11" r="2.6"/></svg>';
const PEOPLE = ['человек', 'человека', 'человек'];
const TAPS = ['тап', 'тапа', 'тапов'];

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

// each paw is one person, or several when there are too many to fit
function paws(days) {
  const unit = Math.ceil(Math.max(1, ...days.map((d) => d.played)) / 8);
  return { unit, html: days.map((d, i) => day('played', d, i, d.played ? PAW.repeat(Math.ceil(d.played / unit)) : '<i></i>')).join('') };
}
function purrs(days) {
  const max = Math.max(1, ...days.map((d) => d.taps));
  return days.map((d, i) => day('taps', d, i, `<i class="${d.taps ? '' : 'none'}" style="height:${d.taps / max * 100}%"></i>`)).join('');
}
const day = (key, d, i, inner) => `<button data-key="${key}" data-i="${i}" aria-label="${date(d.day)}: ${num(d[key])}">${inner}</button>`;

function pick(days, key, i) {
  const d = days[i];
  document.getElementById(`pick-${key}`).textContent = `${i === days.length - 1 ? 'Сегодня' : date(d.day)}: ${num(d[key])} ${plural(d[key], ...(key === 'taps' ? TAPS : PEOPLE))}`;
  for (const b of page.querySelectorAll(`[data-key="${key}"]`)) b.setAttribute('aria-pressed', Number(b.dataset.i) === i);
}

let actors = [];
let seen;
function render(s, still) {
  const today = s.days.at(-1);
  const before = s.days.at(-2);
  const cats = s.cats.filter((c) => c.status === 'alive');
  const boxes = s.cats.filter((c) => c.status === 'egg');
  const trail = paws(s.days);
  const asked = s.meow.answered + s.meow.ignored;
  const ends = `<div class="ends"><span>${date(s.days[0].day)}</span><span>сегодня</span></div>`;
  const wrong = s.errors.server + s.errors.client;
  for (const a of actors) a.destroy();
  seen?.disconnect();
  page.className = still ? 'still' : '';
  page.innerHTML = `
    <div class="scene"><div class="moon"></div>
      <div class="count"><b>${num(today.played)}</b><p>${plural(today.played, 'человек зашёл', 'человека зашли', 'человек зашли')} сегодня к&nbsp;кошкам<small>Вчера ${num(before.played)}. Всего знакомы ${num(s.totals.people)}</small></p></div>
      <div class="house"><div class="chimney"><div class="smoke"></div><div class="smoke"></div></div>
        <div class="windows">${cats.map(flat).join('')}</div>
        <div class="porch"><div class="door"></div>${boxes.length ? `<div class="box"><i>📦</i>${boxes.length === 1 ? esc(boxes[0].name) : `${boxes.length} ${plural(boxes.length, 'котёнок', 'котёнка', 'котят')}`}<br>${boxes.length === 1 ? 'ждёт' : 'ждут'} дом</div>` : ''}</div>
      </div></div>
    <div class="yard">
      <section><h2>Следы за две недели</h2><p class="picked" id="pick-played" aria-live="polite"></p><div class="days paws">${trail.html}</div>${ends}${trail.unit > 1 ? `<div class="ends">Одна лапка: до ${trail.unit} человек</div>` : ''}</section>
      <section><h2>Сколько намурчали</h2><p class="picked" id="pick-taps" aria-live="polite"></p><div class="days purr">${purrs(s.days)}</div>${ends}${s.since.taps ? (s.since.taps > s.days[0].day ? `<div class="ends">Тапы считаем с ${date(s.since.taps)}</div>` : '') : '<div class="ends">Счёт начнётся с первого тапа</div>'}</section>
      ${s.kinds.length ? `<section><h2>Чем занимались 7 дней</h2><ul class="top">${s.kinds.map((k) => `<li><span>${esc(KINDS[k.kind] || k.kind)}</span><b>${num(k.n)}</b></li>`).join('')}</ul></section>` : ''}
      <section><h2>Что говорят люди</h2>${s.feedback.map((f) => `<div class="word">${esc(f.text)}${f.rating ? `<small>Оценка ${f.rating} из 3</small>` : ''}</div>`).join('') || '<p class="picked">Пока молчат. Отзыв можно оставить командой /feedback</p>'}</section>
      <p class="health">За 7 дней: ${asked ? `на «мяу» ответили ${s.meow.answered} из ${asked}, ` : ''}${wrong ? `ошибок на сервере ${num(s.errors.server)}, на телефонах ${num(s.errors.client)}` : 'ошибок нет'}. Ушли от людей за всё время: ${num(s.totals.gone)}.</p>
    </div>`;
  const hosts = [...page.querySelectorAll('.actor')];
  actors = hosts.map((host, i) => mountCat(host, cats[i], { prefix: `house${i}`, onStroke() {}, onError: console.error }));
  // only the cats on the screen move
  seen = new IntersectionObserver((list) => { for (const e of list) actors[hosts.indexOf(e.target)]?.pause(!e.isIntersecting); });
  for (const [i, host] of hosts.entries()) { actors[i].pause(true); seen.observe(host); }
  pick(s.days, 'played', s.days.length - 1);
  pick(s.days, 'taps', s.days.length - 1);
  page.onclick = (e) => {
    const bar = e.target.closest('[data-key]');
    if (bar) pick(s.days, bar.dataset.key, Number(bar.dataset.i));
    const window_ = e.target.closest('[data-cat]');
    if (window_) window_.setAttribute('aria-expanded', window_.getAttribute('aria-expanded') !== 'true');
  };
}

async function load(still = false) {
  const tg = window.Telegram?.WebApp;
  const dev = new URLSearchParams(location.search);
  const headers = tg?.initData ? { authorization: `tma ${tg.initData}` } : dev.get('dev') ? { 'x-dev-user': `${Number(dev.get('uid')) || 1}:Dev` } : {};
  try {
    const res = await fetch('/api/admin', { headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    render(data, still);
  } catch (err) {
    if (still) return; // the numbers on the screen are a minute old, that is better than an error
    page.innerHTML = `<p class="wait">Не открылось. ${esc(err.message)}</p>`;
  }
}

window.Telegram?.WebApp?.ready();
load();
setInterval(() => { if (!document.hidden && !page.querySelector('[aria-expanded=true]')) load(true); }, 60e3);
