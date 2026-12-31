// Карточка кошки: плашка с именем над комнатой открывает её листом (app.js handlers.petCard). Только HTML из данных, без DOM
// (test/cat-card.test.js). state — как у комнаты (кошка, тапы, любимцы), card — GET /api/pet/card (src/cat-card.js):
// что кошка прожила, турнир, выставка и кто может дать новое имя. Порядок: кто это, успехи, самочувствие, жизнь, кого любит.
import { g, plural, breedInfo, STAGES, TRAITS, TRAIT_EFFECTS, BRANCHES, GAMES, CLICK_LEVELS } from './shared.js';
import { big, powerText } from './clicker.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const MONTHS_IN = ['январе', 'феврале', 'марте', 'апреле', 'мае', 'июне', 'июле', 'августе', 'сентябре', 'октябре', 'ноябре', 'декабре'];
const NEEDS = [['hunger', '🍗', 'Сытость'], ['mood', '😸', 'Настроение'], ['clean', '🚽', 'Лоток'], ['energy', '⚡', 'Энергия'], ['health', '❤️', 'Здоровье']];
// the room's four buttons, counted: how many times people did it for the cat in all its life
const CARE = [['feed', '🍗', 'покормили'], ['play', '🧶', 'поиграли'], ['pet', '🤲', 'погладили'], ['litter', '🧹', 'убрали']];
const BREED_ICON = { none: '🐾', mix: '🧬', rare: '🏅', veryrare: '💎', legendary: '👑' };
const needColor = (v) => (v > 60 ? 'var(--green)' : v > 30 ? 'var(--yellow)' : 'var(--red)');
const pct = (v) => Math.max(0, Math.min(100, Math.round(Number(v) || 0)));

/** «19 декабря»; another year than today's: «1 января 2025». Days are the game's (dayKey on the server). */
export function dayText(day, today = '') {
  const [y, m, d] = String(day).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]}${String(today).slice(0, 4) === String(y) ? '' : ` ${y}`}`;
}
const andList = (names) => (names.length > 1 ? `${names.slice(0, -1).join(', ')} и ${names.at(-1)}` : names.join(''));

/** A line of the card: emoji, words, the number on the right. `go`: a tab it leads to (the line is a button with «›»). */
function row({ ic, t, sub = '', v = '', vs = '', go = '' }) {
  const inner = `<span class="cc-ic" aria-hidden="true">${ic}</span><span class="cc-t"><b>${t}</b>${sub ? `<small>${sub}</small>` : ''}</span>`
    + (v || vs ? `<span class="cc-v">${v}${vs ? `<small>${vs}</small>` : ''}</span>` : '');
  return go ? `<button class="cc-row go" data-go="${go}">${inner}<span class="cc-go" aria-hidden="true">›</span></button>` : `<div class="cc-row">${inner}</div>`;
}
const nb = (text) => `<span class="nb">${text}</span>`; // «💎 2 785» never breaks between the emoji and the number

function who(pet, card) {
  const stage = STAGES[pet.stage]?.name || '';
  const b = breedInfo(pet.breed);
  const tag = b.tier === 'none' || b.tier === 'mix' ? b.note : `${b.name.replace(' порода', '')}${b.tier === 'legendary' ? ' · 1 из 100' : ''}`;
  const branch = pet.branch && BRANCHES[pet.branch];
  const tags = [branch && `${branch.emoji} ${branch.name}`, ...(pet.traits || []).map((t) => TRAITS[t] && `${TRAITS[t].emoji} ${TRAITS[t].name}`)].filter(Boolean);
  const by = card.adopted?.by?.length ? `: ${andList(card.adopted.by.map(esc))}` : '';
  const facts = [
    card.adopted?.day && `🎂 Приютили ${dayText(card.adopted.day, card.today)}${by}`,
    card.came && `📦 У вас с ${dayText(card.came, card.today)}`,
    card.house && `🏠 Дом «${esc(card.house)}»`,
  ].filter(Boolean);
  return `<div class="cc-head"><span class="cc-face" aria-hidden="true">${card.face || ''}</span><div class="cc-who">
      <h3 class="cc-name">${esc(pet.name)}</h3>
      <p class="cc-sub">${pet.stage >= 4 ? stage : `{Кот|Кошка} · ${stage.toLowerCase()}`} · ${pet.age.days} ${plural(pet.age.days, 'день', 'дня', 'дней')}</p>
      <p class="breed breed-${b.tier} cc-breed" style="--bc:${b.color}">${BREED_ICON[b.tier]} <b>${esc(b.title)}</b><span class="tier">${tag}</span></p>
    </div></div>
    ${tags.length ? `<div class="badges cc-tags">${tags.map((t) => `<span class="badge">${t}</span>`).join('')}</div>` : ''}
    ${facts.length ? `<ul class="cc-facts">${facts.map((f) => `<li>${f}</li>`).join('')}</ul>` : ''}`;
}

/** «🧬 Характер»: what each trait gives (+) and takes (−), and how the cat grew up (a branch is only the look). */
function character(pet) {
  const traits = (pet.traits || []).filter((t) => TRAITS[t]);
  const branch = pet.branch && BRANCHES[pet.branch];
  if (!traits.length && !branch) return '';
  const item = (title, lines) => `<div class="cc-trait"><b>${title}</b>${lines}</div>`;
  return `<section class="cc-box cc-char"><h4>🧬 Характер</h4>
    ${traits.map((t) => item(`${TRAITS[t].emoji} ${TRAITS[t].name}`,
      `<p class="plus"><i aria-label="плюс">+</i>${TRAIT_EFFECTS[t].plus}</p><p class="minus"><i aria-label="минус">−</i>${TRAIT_EFFECTS[t].minus}</p>`)).join('')}
    ${branch ? item(`${branch.emoji} ${branch.name}`, `<p class="same"><i aria-hidden="true">·</i>${branch.desc}. Это только вид — на игру не влияет</p>`) : ''}
  </section>`;
}

function success(pet, card, clicker) {
  const lv = clicker?.level || 1;
  const t = card.tour || {};
  const pairs = t.league === 'pairs';
  const tour = t.rank
    ? row({ ic: '🎮', t: 'Турнир недели', sub: pairs ? 'среди пар' : 'среди групп', v: `<b>${t.rank}-е</b>`, vs: `из ${t.of}${pairs ? ` ${plural(t.of, 'пары', 'пар', 'пар')}` : ''}`, go: 'games' })
    : row({ ic: '🎮', t: 'Турнир недели', sub: 'Ещё не играли', v: '<em>Играть</em>', go: 'games' });
  const f = card.fair || {};
  const [, fm] = String(f.month || '').split('-').map(Number);
  const last = f.shows?.[0];
  // a show in two leagues (from January 2027): a pair's place is among pairs, «в январе 2-е из 5 пар»
  const of = last && `${last.of}${last.league === 'pairs' ? ` ${plural(last.of, 'пары', 'пар', 'пар')}` : ''}`;
  const prev = last ? nb(`в ${MONTHS_IN[Number(last.month.split('-')[1]) - 1]} ${last.rank}-е из ${of}`) : '';
  // whether the cat is in this month's show goes under the title: on the right «не записана» left the title no room at 320 px
  const now = f.entered ? '<em class="ok">записан{|а} ✓</em>' : '<em>не записан{|а}</em>';
  const show = row({ ic: '🏆', t: `Выставка ${MONTHS[fm - 1] || ''}`.trim(), sub: [nb(now), prev].filter(Boolean).join(' · '), go: 'fair' });
  const medals = pet.medals || [];
  return `<section class="cc-box"><h4>🏅 Успехи</h4>
    ${row({ ic: '⭐', t: esc(CLICK_LEVELS[lv - 1]?.name || ''), sub: clicker ? `${nb(powerText(clicker))} · ${nb(`всего ${big(clicker.total)} мурр`)}` : '', v: `<b>${lv}</b>`, vs: 'ур.' })}
    ${tour}${show}
    ${medals.length ? `<div class="medals cc-medals">${medals.slice(-4).reverse().map((m) => `<span class="medal">${esc(m.label)}</span>`).join('')}${medals.length > 4 ? `<span class="medal more">+${medals.length - 4}</span>` : ''}</div>` : ''}
  </section>`;
}

function body(pet, card) {
  const care = pet.age.care == null ? '' : `Уход за неделю: ${pet.age.care >= 70 ? 'отличный 💪' : pet.age.care >= 45 ? 'нормальный' : 'слабый 😿'} · `;
  const bar = (cls, label, v) => `<div class="cc-bar ${cls}"><span>${label}</span><i><i style="width:${pct(v)}%"></i></i><b>${Math.round(Number(v) || 0)}</b></div>`;
  return `<section class="cc-box"><h4>❤️ Самочувствие</h4>
    <div class="cc-rings">${NEEDS.map(([k, em, l]) => {
      const v = pct(pet[k]);
      return `<div class="cc-ring"><span class="ring" style="--fill:${v / 100}turn;--c:${needColor(v)}" aria-hidden="true">${em}</span><b>${v}</b><small>${l}</small></div>`;
    }).join('')}</div>
    <div class="cc-bars">${bar('str', 'Сила', pet.strength)}${bar('agi', 'Ловкость', pet.agility)}${bar('gra', 'Грация', card.grace)}</div>
    <p class="cc-line">${care}${nb(`📏 ${String(pet.age.size).replace('.', ',')} см`)}</p>
  </section>`;
}

function life(pet, card) {
  const did = card.did || {};
  const m = card.meows || {};
  const wear = (pet.items || []).length, worn = Object.keys(pet.equipped || {}).length;
  const bests = (card.games || []).slice(0, 3).map((x) => nb(`${GAMES[x.game]?.emoji || '🎮'} ${big(x.best)}`)).join(' · ');
  const rows = [
    m.asked > 0 && row({ ic: '🔔', t: '«Мяу» услышали', v: `<b>${m.heard}</b> из ${m.asked}` }),
    did.game > 0 && row({ ic: '🎮', t: 'Мини-игры', sub: bests && `рекорды ${bests}`, v: `<b>${big(did.game)}</b>` }),
    wear > 0 && row({ ic: '🎁', t: 'Вещи', sub: worn ? `надето ${worn}` : '', v: `<b>${wear}</b>` }),
  ].filter(Boolean);
  // the rarer things in one quiet line
  const more = [
    card.sweet > 0 && `🍰 ${card.sweet} ${plural(card.sweet, 'деликатес', 'деликатеса', 'деликатесов')}`,
    did.heal > 0 && `💊 ${did.heal} ${plural(did.heal, 'лекарство', 'лекарства', 'лекарств')}`,
    did.stars > 0 && `⭐ ${did.stars} ${plural(did.stars, 'подарок', 'подарка', 'подарков')} за звёзды`,
    card.mischiefs > 0 && `😼 ${card.mischiefs} ${plural(card.mischiefs, 'шалость', 'шалости', 'шалостей')}`,
    card.moves > 0 && `🧳 ${card.moves} ${plural(card.moves, 'переезд', 'переезда', 'переездов')}`,
  ].filter(Boolean);
  return `<section class="cc-box"><h4>📜 За всю жизнь</h4>
    <div class="cc-care">${CARE.map(([k, em, l]) => `<div class="cc-c ${k}"><span aria-hidden="true">${em}</span><b>${big(did[k] || 0)}</b><small>${l}</small></div>`).join('')}</div>
    ${rows.join('')}${more.length ? `<p class="cc-more">${more.map((x) => `<span>${x}</span>`).join('')}</p>` : ''}
  </section>`;
}

/** «💞 Любит больше всех» and, under the list, how the love grows and what it gives (it was under the list on «Кошка» till 31.12). */
function love(favorites, me) {
  return `<section class="cc-box"><h4>💞 Любит больше всех</h4>
    ${favorites.length ? `<ul class="lb cc-love">${favorites.map((f, i) => `<li class="${f.user_id === me?.id ? 'me' : ''}"><span class="pos">${['😻', '😺', '🐱'][i] || ''}</span><span class="name">${esc(f.name)}</span><span class="sc">${f.affinity} 💗</span></li>`).join('')}</ul>
    <p class="cc-line cc-love-note">${nb('💗 растёт от заботы и «мяу»')} · ${nb('любимчикам чаще подарки 🎁')}</p>`
      : '<p class="cc-line">Пока ни к кому не привязал{ся|ась}: гладьте и откликайтесь на «мяу»</p>'}
  </section>`;
}

/** The whole card. face: the cat's face as app.js draws it (catFace). The «Переименовать» button is data-x="rename",
 *  the lines that lead to a tab are data-go. Forms {кот|кошка} are resolved here. */
export function cardHTML({ me, pet, favorites = [], clicker }, card, { face = '' } = {}) {
  const r = card.rename || { can: false, note: '' };
  return g(pet.gender, `<div class="cc">
    ${who(pet, { ...card, face })}
    <button class="btn secondary block cc-rename" data-x="rename"${r.can ? '' : ' disabled'}>✏️ Переименовать</button>
    ${r.note ? `<p class="cc-note">${esc(r.note)}</p>` : ''}
    ${character(pet)}${success(pet, card, clicker)}${body(pet, card)}${life(pet, card)}${love(favorites, me)}
  </div>`);
}

/** «✏️ Переименовать»: the box's input (20 characters) and the rule. Saving is data-x="ok", going back data-x="back". */
export function renameHTML(pet) {
  return g(pet.gender, `<h3>✏️ Как назовём?</h3>
    <input class="name-input" id="newName" maxlength="20" value="${esc(pet.name)}" autocomplete="off" enterkeyhint="done" aria-label="Новое имя {кота|кошки}">
    <p class="cc-hint">Новое имя — раз в сутки. Кто переименовал, увидят в ленте</p>
    <button class="btn block" data-x="ok">Сохранить</button>
    <button class="btn secondary block cc-back" data-x="back">Отмена</button>`);
}
