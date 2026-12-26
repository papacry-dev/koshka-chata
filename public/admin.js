// The author's page: how the cats live and who plays. Data comes from GET /api/admin, the server decides who may see it.
import { catSVG } from './cat-live.js';

const page = document.getElementById('page');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => Math.round(n).toLocaleString('ru-RU');
const plural = (n, one, few, many) => { const a = n % 100; const b = n % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; };
const date = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const KINDS = { pet: 'Погладили', feed: 'Покормили', play: 'Поиграли', litter: 'Убрали лоток', heal: 'Полечили', want: 'Откликнулись на «мяу»', game: 'Мини-игры', buy: 'Купили', stars: 'За звёзды', warm: 'Согрели котёнка', create: 'Открыли коробку' };

function need(cat) {
  if (cat.status === 'egg') return ['Ждёт, что приютят', false];
  if (cat.health < 35) return ['Болеет', true];
  if (cat.hunger < 25) return ['Голодает', true];
  if (cat.clean < 25) return ['Грязный лоток', true];
  if (cat.mood < 30) return ['Грустит', true];
  return [cat.sleeping ? 'Спит' : 'Всё хорошо', false];
}

function catCard(cat, i) {
  const [text, bad] = need(cat);
  const picture = cat.status === 'egg' ? '<div class="box">📦</div>' : catSVG(cat, undefined, `a${i}`);
  const about = cat.status === 'egg' ? 'в коробке' : `уровень ${cat.level} · ${cat.days} ${plural(cat.days, 'день', 'дня', 'дней')}`;
  return `<div class="card cat">${picture}<strong>${esc(cat.name)}</strong><div class="note">${about}</div><div class="need${bad ? ' bad' : ''}">${text}</div></div>`;
}

function chart(id, title, days, key, words, since) {
  const max = Math.max(1, ...days.map((d) => d[key]));
  const bars = days.map((d, i) => `<button data-chart="${id}" data-i="${i}" aria-pressed="${i === days.length - 1}" aria-label="${date(d.day)}: ${num(d[key])}"><i style="height:${d[key] ? Math.max(2, d[key] / max * 100) : 0}%"></i></button>`).join('');
  const started = since === undefined ? '' : since ? (since > days[0].day ? `Считаем с ${date(since)}` : '') : 'Пока нет данных: счёт начнётся с первого нажатия';
  return { id, days, key, words, html: `<section class="card"><h2>${title}</h2><p class="note">${started || 'За две недели'}</p><div class="bars">${bars}</div><div class="ends note"><span>${date(days[0].day)}</span><span>сегодня</span></div><p class="pick" id="pick-${id}" aria-live="polite"></p></section>` };
}

function pick(c, i) {
  const d = c.days[i];
  document.getElementById(`pick-${c.id}`).textContent = `${i === c.days.length - 1 ? 'Сегодня' : date(d.day)}: ${num(d[c.key])} ${plural(d[c.key], ...c.words)}`;
  for (const b of page.querySelectorAll(`[data-chart="${c.id}"]`)) b.setAttribute('aria-pressed', Number(b.dataset.i) === i);
}

function render(s) {
  const today = s.days.at(-1);
  const before = s.days.at(-2);
  const tile = (key, title) => `<div class="card"><b>${num(today[key])}</b><span>${title}</span><div class="note">вчера ${num(before[key])}</div></div>`;
  const charts = [
    chart('played', 'Сколько людей играло', s.days, 'played', ['человек', 'человека', 'человек']),
    chart('taps', 'Сколько раз тапнули кошку', s.days, 'taps', ['тап', 'тапа', 'тапов'], s.since.taps),
  ];
  const most = Math.max(1, ...s.kinds.map((k) => k.n));
  const asked = s.meow.answered + s.meow.ignored;
  page.innerHTML = `
    <header><div><h1>Как живут кошки</h1><p class="note">Сейчас ${new Date(s.now).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}</p></div><button class="refresh">Обновить</button></header>
    <div class="today">${tile('played', 'играло сегодня')}${tile('actions', 'дел с кошкой')}${tile('taps', 'тапов')}</div>
    <h2>${s.totals.cats} ${plural(s.totals.cats, 'кошка живёт', 'кошки живут', 'кошек живёт')} в чатах</h2>
    <p class="note">Всего игроков: ${num(s.totals.people)} · чатов: ${num(s.totals.chats)} · в коробке: ${num(s.totals.boxes)} · ушли: ${num(s.totals.gone)}</p>
    <div class="cats">${s.cats.map(catCard).join('')}</div>
    <div class="grid">
      ${charts.map((c) => c.html).join('')}
      <section class="card"><h2>Что делают</h2><p class="note">За 7 дней</p>${s.kinds.length ? `<div class="kinds">${s.kinds.map((k) => `<span>${esc(KINDS[k.kind] || k.kind)}</span><div><i style="width:${k.n / most * 100}%"></i></div><b>${num(k.n)}</b>`).join('')}</div>` : '<p class="pick">Пока ничего не делали</p>'}</section>
      <section class="card"><h2>Как дела у игры</h2><p class="note">За 7 дней</p><ul class="lines">
        <li>${asked ? `На «мяу» откликнулись ${s.meow.answered} из ${asked}` : '«Мяу» с ответом пока не было'}</li>
        <li>Ошибки сервера: ${num(s.errors.server)}</li><li>Ошибки на телефонах: ${num(s.errors.client)}</li></ul></section>
      <section class="card"><h2>Что пишут люди</h2><p class="note">Из команды /feedback</p><ul class="lines">${s.feedback.map((f) => `<li>${f.rating ? `Оценка ${f.rating} из 3. ` : ''}${esc(f.text)}</li>`).join('') || '<li>Отзывов пока нет</li>'}</ul></section>
    </div>`;
  for (const c of charts) pick(c, c.days.length - 1);
  page.onclick = (e) => {
    const bar = e.target.closest('[data-chart]');
    if (bar) pick(charts.find((c) => c.id === bar.dataset.chart), Number(bar.dataset.i));
    if (e.target.closest('.refresh')) load();
  };
}

async function load() {
  const tg = window.Telegram?.WebApp;
  const dev = new URLSearchParams(location.search);
  const headers = tg?.initData ? { authorization: `tma ${tg.initData}` } : dev.get('dev') ? { 'x-dev-user': `${Number(dev.get('uid')) || 1}:Dev` } : {};
  try {
    const res = await fetch('/api/admin', { headers });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    render(data);
  } catch (err) {
    page.innerHTML = `<h1>Не открылось</h1><p class="note">${esc(err.message)}</p>`;
  }
}

window.Telegram?.WebApp?.ready();
load();
