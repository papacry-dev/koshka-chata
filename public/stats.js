// The author's statistics (stats.html): numbers from GET /api/stats for the period in the address (?p=7d, ?from=…&to=…,
// &s=groups), so a link opens the same view and «назад» returns to the period before. The server decides who may look:
// Telegram's initData, or the browser link from /stats in the bot. That link carries its key after #: the page keeps it
// on this device until it expires and takes it out of the address.
import { plural } from './shared.js';
import { catHeadSVG, petSVG } from './pet.js';

const tg = window.Telegram?.WebApp;
const start = new URLSearchParams(location.search);
const DEV = start.get('dev') === '1';
const $ = (id) => document.getElementById(id);
const page = $('page');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => Math.round(n ?? 0).toLocaleString('ru-RU');
/** 12 345 as is, 123 тыс., 1,2 млн: for tiles and axis ticks; the exact number is in the tooltip and the table */
const short = (n) => {
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toLocaleString('ru-RU', { maximumFractionDigits: a >= 1e7 ? 0 : 1 })} млн`;
  if (a >= 1e5) return `${Math.round(n / 1e3).toLocaleString('ru-RU')} тыс.`;
  return num(n);
};
const dec = (n) => (Math.round(n * 10) / 10).toLocaleString('ru-RU');

// ---------- dates (the server's days are the game's, YYYY-MM-DD) ----------
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MON = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const WEEK = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const ymd = (day) => day.split('-').map(Number);
const dateLong = (day) => { const [, m, d] = ymd(day); return `${d} ${MONTHS[m - 1]}`; };
const dateShort = (day) => { const [, m, d] = ymd(day); return `${d} ${MON[m - 1]}`; };
const weekday = (day) => WEEK[new Date(`${day}T12:00:00Z`).getUTCDay()];
function span(from, to) {
  const [y1, m1, d1] = ymd(from), [y2, m2, d2] = ymd(to);
  if (from === to) return dateLong(from);
  if (y1 !== y2) return `${d1} ${MONTHS[m1 - 1]} ${y1} – ${d2} ${MONTHS[m2 - 1]} ${y2}`;
  if (m1 !== m2) return `${d1} ${MONTHS[m1 - 1]} – ${d2} ${MONTHS[m2 - 1]}`;
  return `${d1}–${d2} ${MONTHS[m2 - 1]}`;
}
const clock = (ts, tz) => { const d = new Date(ts + tz * 3600e3); return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}`; };
const DAYS = ['день', 'дня', 'дней'];

// ---------- the view in the address ----------
const PRESETS = [['today', 'Сегодня'], ['yesterday', 'Вчера'], ['7d', '7 дней'], ['30d', '30 дней'], ['90d', '90 дней'], ['all', 'Всё время'], ['custom', '📅 Свои даты']];
const SCOPES = [['all', '🏠 Все дома'], ['groups', '👥 Группы'], ['pairs', '💞 Пары']];
const isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
function fromAddress() {
  const q = new URLSearchParams(location.search);
  const custom = isDay(q.get('from')) && isDay(q.get('to'));
  const p = custom ? 'custom' : PRESETS.some(([k]) => k === q.get('p')) && q.get('p') !== 'custom' ? q.get('p') : '7d';
  return { p, from: custom ? q.get('from') : null, to: custom ? q.get('to') : null, s: SCOPES.some(([k]) => k === q.get('s')) ? q.get('s') : 'all' };
}
function address(v) {
  const q = new URLSearchParams();
  if (DEV) for (const k of ['dev', 'uid']) if (start.get(k)) q.set(k, start.get(k));
  if (v.p === 'custom') { q.set('from', v.from); q.set('to', v.to); } else if (v.p !== '7d') q.set('p', v.p);
  if (v.s !== 'all') q.set('s', v.s);
  const query = q.toString();
  return `${location.pathname}${query ? `?${query}` : ''}`;
}
const apiQuery = (v) => {
  const q = new URLSearchParams(v.p === 'custom' ? { from: v.from, to: v.to } : { p: v.p });
  if (v.s !== 'all') q.set('s', v.s);
  return q;
};

// ---------- who is looking ----------
const LINK = 'stats-link';
/** The key of a browser link (#t=…): kept on this device until it expires, and taken out of the address */
function takeLink() {
  const m = /(?:^#|&)t=([\w.-]{20,120})/.exec(location.hash);
  if (!m) return;
  try { localStorage.setItem(LINK, JSON.stringify({ t: m[1], exp: Number(m[1].split('.')[1]) * 1000 })); } catch {}
  history.replaceState(history.state, '', location.pathname + location.search);
}
function link() {
  try {
    const v = JSON.parse(localStorage.getItem(LINK) || 'null');
    if (v?.t && v.exp > Date.now()) return v.t;
    localStorage.removeItem(LINK);
  } catch {}
  return null;
}
function headers() {
  if (tg?.initData) return { authorization: `tma ${tg.initData}` };
  const t = link();
  if (t) return { authorization: `Link ${t}` };
  return DEV ? { 'x-dev-user': `${Number(start.get('uid')) || 1}:Dev` } : {};
}
async function api(v) {
  const res = await fetch(`/api/stats?${apiQuery(v)}`, { headers: headers(), cache: 'no-store' });
  let body = {};
  try { body = await res.json(); } catch {}
  if (!res.ok) throw Object.assign(new Error(body.error || 'Не открылось'), { status: res.status });
  return body;
}

// ---------- small pieces ----------
const COLORS = { people: ['#f1537d', '#f9b3c7'], homes: ['#7b5bff'], levels: ['#3d7be0', '#9dbdf2'], shop: ['#c27a00'], care: ['#1f9e6e'] };
let D = null; // the answer on the screen
let view = fromAddress();

/** ▲ 12% / ▼ 5% / ×3,4 against the period before; bad: up is worse (the bot removed, cats gone). The title says what it was. */
function delta(cur, prev, { bad = false } = {}) {
  if (prev == null || cur == null || !D?.prev) return '';
  const was = `${prevWords(D.period)}: ${num(prev)}`;
  if (cur === prev || (prev && Math.round((Math.abs(cur - prev) / prev) * 100) === 0)) return `<span class="delta same" title="${esc(was)}">≈ как было</span>`;
  const up = cur > prev;
  const text = !prev ? 'было 0' : cur / prev >= 3 ? `×${dec(cur / prev)}` : `${Math.round((Math.abs(cur - prev) / prev) * 100)}%`;
  return `<span class="delta ${up !== bad ? 'good' : 'bad'}" title="${esc(was)}">${up ? '▲' : '▼'} ${text}</span>`;
}
function prevWords(p) {
  if (p.preset === 'today') return 'вчера к этому часу';
  if (p.preset === 'yesterday') return 'позавчера';
  return `за ${p.days} ${plural(p.days, ...DAYS)} до этого`;
}
function periodWords(p) {
  const dates = span(p.from, p.to);
  if (p.preset === 'today') return `Сегодня, ${dates}${p.partial ? `, до ${clock(p.until, D.tz)}` : ''}`;
  if (p.preset === 'yesterday') return `Вчера, ${dates}`;
  if (p.preset === 'all') return `Всё время: с ${dateLong(p.from)}`;
  return `${p.preset === 'custom' ? '' : `${p.days} ${plural(p.days, ...DAYS)}: `}${dates}`;
}
function lead(p) {
  if (p.preset === 'today') return 'Сегодня в игре';
  if (p.preset === 'yesterday') return 'Вчера в игре';
  if (p.preset === 'all') return 'За всё время в игре';
  if (p.from === p.to) return `${dateLong(p.from)} в игре`;
  return p.preset === 'custom' ? `С ${dateLong(p.from)} по ${dateLong(p.to)} в игре` : `За ${p.days} ${plural(p.days, ...DAYS)} в игре`;
}
const sinceNote = (day) => (day && day > D.period.from ? ` · считаем с ${dateLong(day)}` : '');

function stat(label, value, { note = '', d = '', title = '' } = {}) {
  return `<div class="stat"><span class="lbl">${label}${note ? `<small>${note}</small>` : ''}</span><b${title ? ` title="${esc(title)}"` : ''}>${value}</b>${d}</div>`;
}
const share = (part, all) => (all ? `${Math.round((part / all) * 100)}%` : '—');

// ---------- charts: one column a day (a week past 45 days), one baseline, a value on the highest and the last ----------
const charts = new Map();
let chartN = 0;
function buckets(days, lines, agg) {
  if (days.length <= 45) return days.map((day, i) => ({ from: day, to: day, values: lines.map((l) => l[i]) }));
  const out = [];
  days.forEach((day, i) => {
    if (!out.length || new Date(`${day}T12:00:00Z`).getUTCDay() === 1) out.push({ from: day, to: day, sums: lines.map(() => 0), n: 0 });
    const b = out.at(-1);
    b.to = day; b.n++;
    lines.forEach((l, k) => { b.sums[k] += l[i]; });
  });
  return out.map((b) => ({ from: b.from, to: b.to, values: b.sums.map((s) => (agg === 'avg' ? s / b.n : s)) }));
}
function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1, 2, 2.5, 5, 10].map((m) => m * p).find((m) => v <= m);
}
/**
 * lines: one series, or two stacked (the first at the bottom). names: what each one is. agg: weeks add up (sum) or show the
 * day's average (avg: people a day). fmt formats a value.
 */
function chart({ title, lines, names, colors, agg = 'sum', fmt = short, exact = num }) {
  const id = `c${++chartN}`;
  const days = D.days;
  const bs = buckets(days, lines, agg);
  const weekly = days.length > 45;
  const totals = bs.map((b) => b.values.reduce((s, v) => s + v, 0));
  const top = Math.max(...totals);
  const max = niceMax(top);
  const n = bs.length;
  const peak = totals.indexOf(top);
  charts.set(id, { title, names, colors, bs, totals, weekly, agg, exact, days, lines });
  const cols = bs.map((b, i) => {
    const t = totals[i];
    const capAt = b.values.findLastIndex((v) => v > 0); // the top of the column is rounded, the baseline stays square
    const segs = b.values.map((v, k) => (v > 0 ? `<i class="seg${k === capAt ? ' cap' : ''}" style="--h:${(v / max).toFixed(4)};--c:${colors[k]}"></i>` : '')).join('');
    const label = t > 0 && (i === peak || i === n - 1) ? `<em style="--t:${(t / max).toFixed(4)}">${fmt(t)}</em>` : '';
    return `<div class="col" data-i="${i}">${segs}${label}</div>`;
  }).join('');
  const ticks = [1, 0.5].filter((y) => y === 1 || Number.isInteger(max / 2) || max >= 10).map((y) => `<span style="--y:${y}"><em>${short(max * y)}</em></span>`).join('');
  const every = n <= 8 ? 1 : Math.ceil(n / 5);
  const axis = bs.map((b, i) => {
    if (n > 8 && i % every && i !== n - 1) return '';
    if (n > 8 && i !== n - 1 && n - 1 - i < every * 0.6) return ''; // too close to the last one
    const cls = i === 0 && n > 1 ? ' class="first"' : i === n - 1 && n > 1 ? ' class="end"' : '';
    const text = n <= 8 && !weekly ? `${weekday(b.from)} ${ymd(b.from)[2]}` : dateShort(b.from);
    return `<span${cls} style="left:${((i + 0.5) / n) * 100}%">${text}</span>`;
  }).join('');
  const legend = names.length > 1 ? `<p class="legend">${names.map((nm, k) => `<span><i style="--c:${colors[k]}"></i>${esc(nm)}</span>`).join('')}</p>` : '';
  const empty = top <= 0 ? '<p class="nothing">В эти дни пусто 🐾</p>' : '';
  return `<figure class="chart">
    <figcaption>${esc(title)}${weekly ? `<small>${agg === 'avg' ? 'по неделям, в среднем за день' : 'по неделям'}</small>` : ''}</figcaption>${legend}
    <div class="plot" tabindex="0" data-chart="${id}" role="img" aria-label="${esc(`${title}: самое большое ${exact(top)}${agg === 'sum' ? `, всего ${exact(totals.reduce((s, v) => s + v, 0))}` : ''}. Стрелками по дням`)}">
      <div class="grid">${ticks}<span style="--y:0"></span></div>
      <div class="cols" style="--n:${n}">${cols}</div>${empty}
    </div>
    <div class="axis">${axis}</div>
    <details class="table" data-chart="${id}"><summary>Таблицей по дням</summary><div class="rows"></div></details>
  </figure>`;
}
function tableOf(c) {
  const head = `<tr><th>День</th>${c.names.map((nm) => `<th>${esc(nm)}</th>`).join('')}${c.names.length > 1 ? '<th>Всего</th>' : ''}</tr>`;
  const rows = c.days.map((day, i) => {
    const vals = c.lines.map((l) => l[i]);
    return `<tr><td>${weekday(day)}, ${dateShort(day)}</td>${vals.map((v) => `<td>${c.exact(v)}</td>`).join('')}${c.names.length > 1 ? `<td>${c.exact(vals.reduce((s, v) => s + v, 0))}</td>` : ''}</tr>`;
  }).reverse().join('');
  return `<table><thead>${head}</thead><tbody>${rows}</tbody></table>`;
}

const tip = $('tip');
function showTip(plot, i) {
  const c = charts.get(plot.dataset.chart);
  if (!c) return;
  const b = c.bs[i];
  plot.querySelectorAll('.col.on').forEach((el) => el.classList.remove('on'));
  const col = plot.querySelector(`.col[data-i="${i}"]`);
  col?.classList.add('on');
  plot.dataset.on = i;
  const when = c.weekly ? `${dateShort(b.from)} – ${dateShort(b.to)}${c.agg === 'avg' ? ', в среднем за день' : ''}` : `${weekday(b.from)}, ${dateLong(b.from)}`;
  const today = !c.weekly && b.from === D.period.today && D.period.partial ? ` (до ${clock(D.period.until, D.tz)})` : '';
  const exact = (v) => (c.agg === 'avg' && c.weekly ? dec(v) : c.exact(v));
  const lines = c.names.length > 1
    ? `<b>${exact(c.totals[i])}</b> всего${c.names.map((nm, k) => `<span class="ln"><i style="--c:${c.colors[k]}"></i>${exact(b.values[k])} ${esc(nm)}</span>`).join('')}`
    : `<b>${exact(c.totals[i])}</b> ${esc(c.names[0])}`;
  tip.innerHTML = `${lines}<span class="when">${when}${today}</span>`;
  tip.hidden = false;
  const r = (col || plot).getBoundingClientRect();
  const w = tip.offsetWidth, h = tip.offsetHeight;
  tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  const top = plot.getBoundingClientRect().top - h - 8;
  tip.style.top = `${top > 8 ? top : plot.getBoundingClientRect().bottom + 8}px`;
}
function hideTip(plot) {
  tip.hidden = true;
  if (plot) { plot.querySelectorAll('.col.on').forEach((el) => el.classList.remove('on')); delete plot.dataset.on; }
}
function colAt(plot, x) {
  const cols = plot.querySelector('.cols');
  const r = cols.getBoundingClientRect();
  const n = Number(getComputedStyle(cols).getPropertyValue('--n')) || 1;
  return Math.max(0, Math.min(n - 1, Math.floor(((x - r.left) / r.width) * n)));
}
page.addEventListener('pointermove', (e) => { const plot = e.target.closest('.plot'); if (plot) showTip(plot, colAt(plot, e.clientX)); });
page.addEventListener('pointerdown', (e) => { const plot = e.target.closest('.plot'); if (plot) showTip(plot, colAt(plot, e.clientX)); });
page.addEventListener('pointerout', (e) => { const plot = e.target.closest('.plot'); if (plot && !plot.contains(e.relatedTarget) && e.pointerType === 'mouse') hideTip(plot); });
document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.plot')) hideTip(page.querySelector('.plot[data-on]')); });
page.addEventListener('keydown', (e) => {
  const plot = e.target.closest('.plot');
  if (!plot) return;
  const n = charts.get(plot.dataset.chart)?.bs.length || 1;
  const i = plot.dataset.on === undefined ? n - 1 : Number(plot.dataset.on);
  if (e.key === 'ArrowLeft') { e.preventDefault(); showTip(plot, Math.max(0, i - 1)); }
  else if (e.key === 'ArrowRight') { e.preventDefault(); showTip(plot, Math.min(n - 1, i + 1)); }
  else if (e.key === 'Escape') hideTip(plot);
});
page.addEventListener('focusin', (e) => { const plot = e.target.closest?.('.plot'); if (plot) showTip(plot, charts.get(plot.dataset.chart).bs.length - 1); });
page.addEventListener('focusout', (e) => { const plot = e.target.closest?.('.plot'); if (plot) hideTip(plot); });
page.addEventListener('toggle', (e) => {
  const box = e.target.closest?.('details.table');
  if (box?.open && !box.querySelector('table')) box.querySelector('.rows').innerHTML = tableOf(charts.get(box.dataset.chart));
}, true);
addEventListener('scroll', () => { if (!tip.hidden) hideTip(page.querySelector('.plot[data-on]')); }, { passive: true });

/** A list of names with a thin bar each, largest first; the bar goes under the name, so a narrow phone keeps both. */
function ranks(rows, color, fmt = num) {
  if (!rows.length) return '<p class="nothing">Пусто 🐾</p>';
  const max = Math.max(1, ...rows.map((r) => r.v));
  return `<div class="ranks">${rows.map((r) => `<div class="rank"><span class="nm">${r.label}</span><b>${fmt(r.v)}</b>
    <span class="bar"><u style="width:${Math.max(1.5, (r.v / max) * 100).toFixed(1)}%;--c:${color}"></u></span>${r.note ? `<small>${r.note}</small>` : ''}</div>`).join('')}</div>`;
}

// ---------- the sections ----------
const CAT = { look: { fur: '#f39a4c', pattern: 'tabby', eyes: '#7cc45a', ears: 'normal', coat: 'fluffy', tail: 'fluffy', nose: '#f59aab' } };
const KINDS = {
  pet: '🤲 Погладили', feed: '🍗 Покормили', play: '🧶 Поиграли', litter: '🧹 Убрали лоток', heal: '💊 Полечили', want: '🐾 Откликнулись на «мяу»',
  game: '🎮 Сыграли в мини-игры', buy: '🪙 Купили за монеты', stars: '⭐ Подарили за звёзды', warm: '🤗 Приласкали котёнка', create: '📦 Открыли коробку', gift: '🎁 Открыли подарок',
};
const homeWord = (s) => (s === 'groups' ? 'Новые группы' : s === 'pairs' ? 'Новые пары' : 'Новые группы и пары');

function hero(d) {
  const c = d.cur, p = d.prev;
  return `<section class="hero">
    <div class="hero-text">
      <p class="lead">${lead(d.period)}${d.period.scope === 'groups' ? ', в группах' : d.period.scope === 'pairs' ? ', у пар' : ''}</p>
      <p class="big">${num(c.players)}</p>
      <p class="unit">${plural(c.players, 'человек был', 'человека были', 'человек были')}${p ? ` <span class="vs">${delta(c.players, p.players) || '≈'} <small>${esc(prevWords(d.period))}</small></span>` : ''}</p>
      <p class="minis"><span>🐣 ${num(c.newcomers)} ${plural(c.newcomers, 'новый', 'новых', 'новых')}</span><span>🔁 ${num(c.returning)} ${plural(c.returning, 'вернулся', 'вернулись', 'вернулись')}</span><span>📅 ${dec(c.dau)} в день</span></p>
    </div>
    <div class="hero-cat" aria-hidden="true">${petSVG({ ...CAT, stage: 3, mood: 95, hunger: 90, health: 100 }, { size: 112, animate: false })}</div>
  </section>`;
}

function kpis(d) {
  const c = d.cur, p = d.prev || {};
  const tile = (href, label, value, dd) => `<a class="kpi" href="#${href}"><span class="lbl">${label}</span><b>${value}</b>${dd || '<span class="delta same">&nbsp;</span>'}</a>`;
  return `<section class="kpis" aria-label="Главное за период">
    ${tile('homes', `🏠 ${homeWord(d.period.scope)}`, num(c.groups + c.pairs), delta(c.groups + c.pairs, d.prev && p.groups + p.pairs))}
    ${tile('levels', '🐾 Уровней взяли', num(c.levels), delta(c.levels, p.levels))}
    ${tile('shop', '⭐ Звёзд получено', num(c.stars), delta(c.stars, p.stars))}
    ${tile('care', '💛 Дел для кошек', short(c.deeds), delta(c.deeds, p.deeds))}
  </section>`;
}

function people(d) {
  const c = d.cur, p = d.prev || {}, s = d.series;
  const back = (r) => (r.cohort ? `${share(r.came, r.cohort)} <small>${num(r.came)} из ${num(r.cohort)}</small>` : '<small>ещё рано</small>');
  return `<section class="card" id="people">
    <h2>👥 Игроки</h2><p class="sub">Игрок — кто открыл игру, тапал или позаботился о кошке</p>
    ${chart({ title: 'Игроки по дням', lines: [s.newcomers, s.players.map((v, i) => v - s.newcomers[i])], names: ['новые', 'вернулись'], colors: COLORS.people, agg: 'avg' })}
    <div class="stats">
      ${stat('🐣 Новые игроки', num(c.newcomers), { d: delta(c.newcomers, p.newcomers), note: 'впервые за всё время' })}
      ${stat('🔁 Вернулись', num(c.returning), { d: delta(c.returning, p.returning), note: 'бывали раньше' })}
      ${stat('📅 В среднем за день', dec(c.dau))}
      ${stat('🗓 За 7 дней', num(c.week), { note: `по ${dateLong(d.period.to)}` })}
      ${stat('🗓 За 30 дней', num(c.month), { note: `по ${dateLong(d.period.to)}` })}
      ${stat('↩️ Пришли на следующий день', back(c.d1), { note: 'из новых за период' })}
      ${stat('↩️ Пришли через неделю', back(c.d7), { note: 'из новых за период' })}
      ${stat('🔔 Подписались на бота', num(c.subscribers), { d: delta(c.subscribers, p.subscribers), note: `нажали Start в личке · всего ${num(d.now.subscribers)}` })}
    </div>
  </section>`;
}

function homes(d) {
  const c = d.cur, p = d.prev || {}, n = d.now, s = d.period.scope;
  return `<section class="card" id="homes">
    <h2>🏠 Группы и пары</h2><p class="sub">Сейчас: ${[s !== 'pairs' && `${num(n.groups)} ${plural(n.groups, 'группа', 'группы', 'групп')} с ботом`, s !== 'groups' && `${num(n.pairs)} ${plural(n.pairs, 'пара', 'пары', 'пар')}`, `${num(n.cats)} ${plural(n.cats, 'кошка', 'кошки', 'кошек')} дома`, n.boxes && `${num(n.boxes)} ${plural(n.boxes, 'коробка ждёт', 'коробки ждут', 'коробок ждут')}`].filter(Boolean).join(' · ')}</p>
    ${chart({ title: `${homeWord(s)} по дням`, lines: [d.series.homes], names: ['новых домов'], colors: COLORS.homes })}
    <div class="stats">
      ${s !== 'pairs' ? stat('👥 Новые группы', num(c.groups), { d: delta(c.groups, p.groups), note: 'бота добавили в группу' }) : ''}
      ${s !== 'groups' ? stat('💞 Новые пары', num(c.pairs), { d: delta(c.pairs, p.pairs), note: 'котёнок на двоих' }) : ''}
      ${stat('✨ Живые дома', num(c.live), { d: delta(c.live, p.live), note: 'там кто-то тапал или заботился' })}
      ${s !== 'pairs' ? stat('🚪 Удалили бота', num(c.removed), { d: delta(c.removed, p.removed, { bad: true }), note: `из группы${sinceNote(d.since.events)}` }) : ''}
      ${s !== 'pairs' ? stat('🔙 Вернули бота', num(c.readded), { note: `в группу, где его удаляли${sinceNote(d.since.readded)}` }) : ''}
      ${stat('📦 Открыли коробку', num(c.boxes), { d: delta(c.boxes, p.boxes), note: 'котёнок пришёл в дом' })}
      ${stat('🏡 Приютили котят', num(c.adopted), { d: delta(c.adopted, p.adopted) })}
      ${stat('💔 Ушли к соседке', num(c.gone), { d: delta(c.gone, p.gone, { bad: true }), note: 'кошку забыли' })}
      ${stat('🧳 Переезды', num(c.moves), { note: 'кошку унесли в другую группу' })}
    </div>
  </section>`;
}

function levels(d) {
  const c = d.cur, p = d.prev || {};
  const where = d.levels.filter((l) => l.n).reverse().map((l) => ({ label: `${l.level} · ${esc(l.name)}`, v: l.n }));
  return `<section class="card" id="levels">
    <h2>🐾 Уровни и тапы</h2><p class="sub">Этапы, которые кошки прошли за мурр от тапов и заботы</p>
    ${chart({ title: 'Уровней за день', lines: [d.series.levels], names: ['уровней'], colors: [COLORS.levels[0]] })}
    <div class="stats">
      ${stat('🏆 Уровней взяли', num(c.levels), { d: delta(c.levels, p.levels), note: c.giftLevels ? `и ещё ${num(c.giftLevels)} дала игра при смене шкалы` : 'тапами и заботой' })}
      ${stat('🐈 Кошек выросли в уровне', num(c.leveled), { d: delta(c.leveled, p.leveled) })}
      ${stat('⛰ Самый высокий уровень', c.topLevel ? num(c.topLevel) : '—', { note: 'до какого дошли за период' })}
      ${stat('👆 Тапов', short(c.taps), { d: delta(c.taps, p.taps), title: num(c.taps), note: `тапали ${num(c.tappers)} ${plural(c.tappers, 'человек', 'человека', 'человек')}${sinceNote(d.since.taps)}` })}
      ${stat('✨ Золотых лапок', num(c.golden), { d: delta(c.golden, p.golden), note: `поймали${sinceNote(d.since.golden)}` })}
    </div>
    ${chart({ title: 'Тапов за день', lines: [d.series.taps], names: ['тапов'], colors: [COLORS.levels[1]] })}
    <h3>Где кошки сейчас</h3>
    ${ranks(where, COLORS.levels[0])}
  </section>`;
}

function shop(d) {
  const c = d.cur, p = d.prev || {}, l = d.lists;
  const item = (it) => ({ label: `${it.emoji} ${esc(it.name)}`, v: it.sum, note: `${num(it.n)} ${plural(it.n, 'покупка', 'покупки', 'покупок')} · ${num(it.buyers)} ${plural(it.buyers, 'покупатель', 'покупателя', 'покупателей')}` });
  const sections = l.sections.map((s) => ({ label: esc(s.section), v: s.stars, note: [s.coins && `${num(s.coins)} 🪙`, `${num(s.n)} ${plural(s.n, 'покупка', 'покупки', 'покупок')}`].filter(Boolean).join(' · ') }));
  return `<section class="card" id="shop">
    <h2>⭐ Покупки</h2><p class="sub">Звёзды Telegram — только оплаченные; монеты — внутри игры</p>
    ${chart({ title: 'Звёзд за день', lines: [d.series.stars], names: ['⭐'], colors: COLORS.shop })}
    <div class="stats">
      ${stat('⭐ Звёзд получено', num(c.stars), { d: delta(c.stars, p.stars) })}
      ${stat('🧾 Покупок за звёзды', num(c.starBuys), { d: delta(c.starBuys, p.starBuys), note: `${num(c.starBuyers)} ${plural(c.starBuyers, 'покупатель', 'покупателя', 'покупателей')}${c.unpaid ? ` · ещё ${num(c.unpaid)} ${plural(c.unpaid, 'счёт', 'счёта', 'счетов')} не оплатили` : ''}` })}
      ${c.refund ? stat('↩️ На возврат', `${num(c.refundStars)} ⭐`, { note: `оплатили, но подарок не выдался: ${num(c.refund)} · /paysupport` }) : ''}
      ${stat('🪙 Покупок за монеты', num(c.coinBuys), { d: delta(c.coinBuys, p.coinBuys), note: `${num(c.coinBuyers)} ${plural(c.coinBuyers, 'покупатель', 'покупателя', 'покупателей')}` })}
      ${stat('🪙 Монет потрачено', num(c.coins), { d: delta(c.coins, p.coins), note: 'по нынешним ценам' })}
    </div>
    <h3>За звёзды</h3>${ranks(l.starItems.map(item), COLORS.shop[0], (v) => `${num(v)} ⭐`)}
    <h3>За монеты</h3>${ranks(l.coinItems.map(item), COLORS.shop[0], (v) => `${num(v)} 🪙`)}
    <h3>По разделам магазина</h3>${ranks(sections, COLORS.shop[0], (v) => `${num(v)} ⭐`)}
  </section>`;
}

function care(d) {
  const c = d.cur, p = d.prev || {}, l = d.lists;
  const closed = c.meowsDone + c.meowsHalf + c.meowsIgnored;
  const answered = c.meowsDone + c.meowsHalf;
  const prevClosed = d.prev ? p.meowsDone + p.meowsHalf + p.meowsIgnored : null;
  const rate = closed ? Math.round((answered / closed) * 100) : null;
  const prevRate = prevClosed ? Math.round(((p.meowsDone + p.meowsHalf) / prevClosed) * 100) : null;
  const rateWas = rate != null && prevRate != null && rate !== prevRate
    ? `<span class="delta ${rate > prevRate ? 'good' : 'bad'}" title="${esc(prevWords(d.period))}">${rate > prevRate ? '▲' : '▼'} было ${prevRate}%</span>` : '';
  const games = l.games.map((x) => ({ label: `${x.emoji} ${esc(x.name)}`, v: x.n, note: `${num(x.players)} ${plural(x.players, 'игрок', 'игрока', 'игроков')} · средний счёт ${num(x.avg)}` }));
  return `<section class="card" id="care">
    <h2>💛 Забота и игры</h2><p class="sub">Что люди делают для кошек</p>
    ${chart({ title: 'Дел за день', lines: [d.series.deeds], names: ['дел'], colors: COLORS.care })}
    <div class="stats">
      ${stat('🐾 «Мяу» с откликом', rate == null ? '—' : `${rate}%`, { d: rateWas, note: `${num(answered)} из ${num(closed)}${c.meowsIgnored ? ` · без ответа ${num(c.meowsIgnored)}` : ''}${c.meowMinutes != null ? ` · отвечают за ${num(c.meowMinutes)} мин` : ''}` })}
      ${stat('🎮 Партий в мини-игры', num(c.plays), { d: delta(c.plays, p.plays) })}
      ${stat('🗳 Голосов на выставке', num(c.votes), { d: delta(c.votes, p.votes), note: `«Кто милее?» · ${num(c.voters)} ${plural(c.voters, 'человек', 'человека', 'человек')}` })}
      ${stat('⭐ Оценка игры', c.rating == null ? '—' : `${dec(c.rating)} из 3`, { note: `${num(c.ratings)} ${plural(c.ratings, 'ответ', 'ответа', 'ответов')} на «как вам кошка?»` })}
      ${stat('💡 Пожелания', num(c.wishes), { note: '<a href="admin.html">разобрать в «Кошкином доме»</a>' })}
    </div>
    <h3>Что делают</h3>${ranks(l.kinds.map((k) => ({ label: KINDS[k.kind] || esc(k.kind), v: k.n })), COLORS.care[0])}
    <h3>Мини-игры</h3>${ranks(games, COLORS.care[0], (v) => `${num(v)} ${plural(v, 'партия', 'партии', 'партий')}`)}
  </section>`;
}

function top(d) {
  const rows = d.lists.top;
  return `<section class="card wide" id="top">
    <h2>🏆 Самые живые дома</h2><p class="sub">Больше всего людей за период, потом дел</p>
    ${rows.length ? `<ol class="homes-top">${rows.map((h, i) => `<li>
      <span class="pos">${['🥇', '🥈', '🥉'][i] || i + 1}</span>
      <span class="face">${h.cat ? catHeadSVG(h.cat, { size: 44, happy: true }) : '📦'}</span>
      <span class="who"><b>${esc(h.cat?.name || 'Без кошки')}${h.cat?.status === 'alive' ? ` <small>ур. ${num(h.cat.level)}</small>` : h.cat?.status === 'egg' ? ' <small>в коробке</small>' : ''}</b><i>${h.pair ? '💞 на двоих' : `👥 ${esc(h.title)}`}</i></span>
      <span class="nums"><b>${num(h.people)} <small>${plural(h.people, 'человек', 'человека', 'человек')}</small></b><i>🐾 ${short(h.deeds)} · 👆 ${short(h.taps)}${h.stars ? ` · ⭐ ${num(h.stars)}` : ''}</i></span>
    </li>`).join('')}</ol>` : '<p class="nothing">В эти дни дома молчали 🐾</p>'}
  </section>`;
}

function foot(d) {
  const keep = d.since.events ? `Заходы, тапы и «мяу» хранятся ${d.keepDays} дней: сейчас с ${dateLong(d.since.events)}.` : '';
  return `<footer class="foot wide">
    <p>Дни считаются по времени игры (UTC${d.tz >= 0 ? '+' : ''}${d.tz}). Обновлено в ${clock(d.at, d.tz)}, цифры живут минуту. ${keep}
    Золотые лапки и «вернули бота» считаются с этой версии. Названия групп видны только здесь.</p>
  </footer>`;
}

// ---------- the page ----------
function filters() {
  const p = D?.period;
  $('presets').innerHTML = PRESETS.map(([k, name]) => `<button type="button" class="chip" data-p="${k}" aria-pressed="${view.p === k}">${name}</button>`).join('');
  $('scopes').innerHTML = SCOPES.map(([k, name]) => `<button type="button" class="chip" data-s="${k}" aria-pressed="${view.s === k}">${name}</button>`).join('');
  const form = $('custom');
  form.hidden = view.p !== 'custom';
  if (p) {
    for (const input of form.querySelectorAll('input')) { input.min = p.first; input.max = p.today; }
    if (!form.from.value) form.from.value = view.from || p.from;
    if (!form.to.value) form.to.value = view.to || p.to;
  }
  $('when').textContent = p ? periodWords(p) : 'Кошка чата';
}

function render() {
  charts.clear();
  chartN = 0;
  hideTip();
  filters();
  page.innerHTML = [hero(D), kpis(D), people(D), homes(D), levels(D), shop(D), care(D), top(D), foot(D)].join('');
  document.title = `Статистика · ${periodWords(D.period)}`;
}

function trouble(err) {
  const locked = err.status === 403;
  if (locked && !tg?.initData) { try { localStorage.removeItem(LINK); } catch {} }
  const why = locked
    ? (tg?.initData ? 'Эта страница только для автора игры.' : 'Ссылка не подошла или устарела. Напиши боту /stats в личке — он пришлёт новую на сутки.')
    : err.status === 429 ? 'Слишком часто. Подожди минутку 🙂' : `Не открылось. ${esc(err.message)}`;
  page.innerHTML = `<section class="card wide trouble"><span class="face">${catHeadSVG(CAT, { size: 72 })}</span><p>${locked ? '🔒 ' : ''}${why}</p>${locked ? '' : '<button type="button" class="chip" data-retry>Ещё раз</button>'}</section>`;
}

let asked = 0;
async function load({ quiet = false } = {}) {
  const mine = ++asked;
  if (D && !quiet) page.classList.add('loading');
  try {
    const data = await api(view);
    if (mine !== asked) return; // a newer period is on its way
    D = data;
    view = { ...view, from: view.p === 'custom' ? D.period.from : null, to: view.p === 'custom' ? D.period.to : null };
    render();
  } catch (err) {
    if (mine !== asked || (quiet && D)) return; // a minute-old screen is better than an error
    trouble(err);
  } finally {
    if (mine === asked) page.classList.remove('loading');
  }
}

/** A new view goes into the address (push: «назад» returns to the one before) and is shown */
function go(next, push = true) {
  view = next;
  const url = address(view);
  if (url !== location.pathname + location.search) history[push ? 'pushState' : 'replaceState']({ depth: (history.state?.depth || 0) + (push ? 1 : 0) }, '', url);
  filters();
  load();
}

document.querySelector('.filters').addEventListener('click', (e) => {
  const b = e.target.closest('button[data-p], button[data-s]');
  if (!b) return;
  if (b.dataset.s) return go({ ...view, s: b.dataset.s });
  if (b.dataset.p === 'custom') {
    view = { ...view, p: 'custom' };
    filters();
    $('custom').from.focus();
    return;
  }
  go({ ...view, p: b.dataset.p, from: null, to: null });
});
$('custom').addEventListener('submit', (e) => {
  e.preventDefault();
  const f = e.target;
  let [from, to] = [f.from.value, f.to.value];
  if (!isDay(from) || !isDay(to)) return;
  if (from > to) [from, to] = [to, from];
  go({ ...view, p: 'custom', from, to });
});
page.addEventListener('click', (e) => { if (e.target.closest('[data-retry]')) load(); });
addEventListener('popstate', () => { view = fromAddress(); $('custom').reset(); filters(); load(); });

// the period with today in it refreshes itself every minute while the page is in front
setInterval(() => { if (!document.hidden && D?.period.partial) load({ quiet: true }); }, 60e3);

takeLink();
$('logo').innerHTML = catHeadSVG(CAT, { size: 46, happy: true });
if (tg?.initData) {
  tg.ready();
  tg.expand();
  try { tg.setHeaderColor('#fff7ec'); tg.setBackgroundColor('#fff7ec'); } catch {}
  $('to-home').hidden = false;
  try {
    tg.BackButton.onClick(() => (history.state?.depth > 0 ? history.back() : location.assign('admin.html')));
    tg.BackButton.show();
  } catch {}
}
if (!history.state) history.replaceState({ depth: 0 }, '', location.pathname + location.search);
filters();
load();
