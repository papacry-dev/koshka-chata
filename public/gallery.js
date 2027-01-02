// Галерея-музей: оформление из Koshka_Museum.zip (public/museum/: нарисованный зал 1080×2400, рамы, компонент CatMuseum).
// Логика игры: три портрета (кормит · сердце дома · гладит) и три возраста кошки. Данные: GET /api/gallery, аватарки: GET /api/avatar.
import { catSVG, mountCat } from './cat-live.js';
import { g } from './shared.js';

const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const date = (ts) => { const d = new Date(ts); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };
const AVA_BG = ['#ff7aa8', '#6aa8ff', '#ffb444', '#9b7bff', '#4cc38a', '#ff8a5c'];
const avatars = new Map(); // user_id -> Promise<{ src, own }> (shared by every opening)
const BASE = new URL('./museum/', import.meta.url).href;

/** A neutral local stand-in: the first letter on a colour, or «?» for an empty frame. No made-up names or faces. */
function letter(ch, bg) {
  const t = String(ch).replace(/[<&>"]/g, '');
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 120"><rect width="100" height="120" fill="${bg}"/><text x="50" y="76" font-size="54" font-family="Georgia,serif" font-weight="700" text-anchor="middle" fill="#fff">${t}</text></svg>`);
}

// The four medals under the wall (designer idea 36, 2.01): how their count reads, and where each award grows.
const COUNT = {
  game: ['мини-игра', 'мини-игры', 'мини-игр'],
  want: ['отклик на «мяу»', 'отклика на «мяу»', 'откликов на «мяу»'],
  play: ['игра с игрушкой', 'игры с игрушкой', 'игр с игрушкой'],
  litter: ['уборка лотка', 'уборки лотка', 'уборок лотка'],
};
const GO = { game: ['🎮 Сыграть', 'games'], want: ['🔔 К «мяу»', 'pet'], play: ['🧶 Поиграть', 'pet'], litter: ['🧹 Убрать лоток', 'pet'] };
const plural = (n, [one, few, many]) => {
  const d = n % 10, h = n % 100;
  return d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
};
export const countText = (kind, n) => `${n} ${plural(n, COUNT[kind])}`;

/** The plates and the open medal: the first name («Ты» for the one looking, «свободно» for nobody), what for, how many. */
export function medalsView(data, me, period) {
  const when = period === 'week' ? 'за неделю' : 'за всё время';
  return (data.medals || []).map((m) => {
    const free = !m.user_id, mine = !free && m.user_id === me;
    return {
      kind: m.kind, emoji: m.emoji, free, me: mine,
      plate: free ? 'свободно' : mine ? 'Ты' : m.name.split(' ')[0],
      title: free ? `${m.emoji} ${m.title}` : m.name,
      note: free ? "Пока никто\nНачни, и медаль твоя" : `${m.emoji} ${m.title}\n${countText(m.kind, m.n)} ${when}`, // two lines, as in the mock
      go: { text: GO[m.kind][0], tab: GO[m.kind][1] },
    };
  });
}

const MINE = {
  heart: 'Ты сердце моего дома 💛', feed: 'Ты кормишь меня вкуснее всех 🍗', pet: 'Ты гладишь меня лучше всех 🤲',
  game: 'Ты звезда моих мини-игр 🎮', want: 'Ты слышишь каждое моё «мяу» 🔔', play: 'Ты играешь со мной больше всех 🧶',
  litter: 'Ты хранитель моего лотка 🧹', heal: 'Ты лечишь меня лучше всех 💊',
};
/** The bubble speaks to the one looking about their own award (the heart first); null when they have none. */
export function watcherLine(data, me) {
  const kinds = (data.people || []).find((p) => p.user_id === me)?.awards.map((a) => a.kind) || [];
  for (const m of data.medals || []) if (m.user_id === me) kinds.push(m.kind);
  const k = kinds.find((x) => MINE[x]);
  return k ? MINE[k] : null;
}

let loading;
function loadComponent() {
  return (loading ??= new Promise((done, fail) => {
    if (window.CatMuseum) return done();
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = BASE + 'museum.css';
    document.head.append(css);
    const js = document.createElement('script');
    js.src = BASE + 'museum.js'; js.onload = () => done(); js.onerror = () => { loading = null; fail(new Error('Галерея не загрузилась')); };
    document.head.append(js);
  }));
}

/** @param ctx {{ api, chat, pet, toast, haptic, share, tg }} */
export async function openGallery(ctx) {
  const pet = ctx.pet;
  const say = (t) => g(pet.gender, t);
  const shell = document.createElement('div');
  shell.className = ctx.tab ? 'museum museum--tab' : 'museum'; // a tab: the hall above the tab bar (app.js syncMuseum)
  shell.innerHTML = '<div class="museum-fit"></div>';
  shell.style.setProperty('--hall', `url("${BASE}gallery-hall.webp")`);
  document.body.append(shell);
  document.body.classList.add('museum-open');
  if (ctx.tab) document.body.classList.add('museum-tab');
  const fit = shell.firstElementChild;
  let museum = null, period = 'all', gone = false, ownPhoto = false;
  const close = () => {
    if (gone) return;
    gone = true;
    museum?.destroy();
    shell.remove();
    document.body.classList.remove('museum-open', 'museum-tab');
    try { ctx.tg?.BackButton?.offClick?.(onBack); ctx.tg?.BackButton?.hide?.(); } catch {}
    ctx.onClose?.();
  };
  if (ctx.handle) ctx.handle.close = close; // the tab bar closes the hall when another tab is chosen
  const onBack = () => (museum?.isOpen() ? museum.close() : close());
  try { ctx.tg?.BackButton?.onClick(onBack); ctx.tg?.BackButton?.show(); } catch {}

  async function face(p) {
    if (!p.user_id) return letter('?', '#6b3a3a');
    if (!avatars.has(p.user_id)) {
      avatars.set(p.user_id, ctx.api(`/api/avatar?chat=${ctx.chat}&user=${p.user_id}`).catch(() => ({ src: null })));
    }
    // a slow photo must not hold the hall: after 2.5 s the letter stays
    const r = await Promise.race([avatars.get(p.user_id), new Promise((t) => setTimeout(() => t(null), 2500))]);
    if (p.user_id === ctx.me) ownPhoto = !!r?.own;
    return r?.src || letter([...p.name][0] || '?', AVA_BG[Math.abs(p.user_id) % AVA_BG.length]);
  }

  function speech(data) {
    const mine = watcherLine(data, ctx.me);
    if (mine) return mine;
    const heart = data.portraits[0]?.user_id ? data.portraits[0] : null;
    if (!heart) return period === 'week' ? 'На этой неделе обо мне никто не заботился 😿' : 'Позаботьтесь обо мне — и вы на стене!';
    return `${[...heart.name].slice(0, 16).join('')} — сердце моего дома 💛`;
  }

  async function sharePhoto(ph) {
    const tg = ctx.tg;
    if (tg?.shareMessage && tg.isVersionAtLeast?.('8.0')) {
      try {
        const { id } = await ctx.api('/api/gallery/share', { chat: ctx.chat, stage: ph.stage });
        return tg.shareMessage(id, (sent) => { if (sent) ctx.toast('🖼 Картина отправлена'); });
      } catch (e) { console.warn('gallery share failed, falling back', e); }
    }
    ctx.share(say(`🖼 ${ph.title}, ${date(ph.at)}. Смотрите, как {вырос|выросла}!`), ctx.homeLink);
  }

  /** The person on the wall puts a photo from the phone into their frame: shrunk to a small JPEG here, checked on the server. */
  function pickPhoto(index) {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const img = await new Promise((done, fail) => { const i = new Image(); i.onload = () => done(i); i.onerror = () => fail(new Error('Не получилось открыть фото')); i.src = URL.createObjectURL(file); });
        const W = 240, H = 288, k = Math.max(W / img.naturalWidth, H / img.naturalHeight);
        const c = document.createElement('canvas'); c.width = W; c.height = H;
        const w = img.naturalWidth * k, h = img.naturalHeight * k;
        c.getContext('2d').drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
        URL.revokeObjectURL(img.src);
        let image = c.toDataURL('image/jpeg', 0.82);
        if (image.length > 58000) image = c.toDataURL('image/jpeg', 0.6);
        await ctx.api('/api/portrait', { chat: ctx.chat, image });
        avatars.delete(ctx.me);
        ctx.toast('📷 Фото в рамке');
        await show();
        museum?.open(index);
      } catch (e) { ctx.toast(e.message); }
    };
    input.click();
  }

  function askPost(p) {
    const text = `Показать в группе портрет «${p.award.title}» — ${p.name}? ${say('Бот пришлёт картинку с {котом|кошкой}.')}`;
    const go = async (ok) => {
      if (!ok) return;
      try {
        const r = await ctx.api('/api/gallery/post', { chat: ctx.chat, kind: p.award.kind, period });
        ctx.toast(r.dev ? '(тест) Картинка готова, бот без токена её не отправил' : '📣 Отправлено в группу');
      } catch (e) { ctx.toast(e.message); }
    };
    try { if (ctx.tg?.showConfirm && ctx.tg.isVersionAtLeast?.('6.2')) return ctx.tg.showConfirm(text, go); } catch {}
    go(window.confirm(text));
  }

  /** A pair has no group: the player sends the same loop to a chat of their choice (Telegram 8.0+), else a plain text. */
  async function sharePortrait(p) {
    const tg = ctx.tg;
    if (tg?.shareMessage && tg.isVersionAtLeast?.('8.0')) {
      try {
        const r = await ctx.api('/api/gallery/share-portrait', { chat: ctx.chat, kind: p.award.kind, period });
        if (r.dev) return ctx.toast('(тест) Картинка готова, бот без токена её не отправил');
        return tg.shareMessage(r.id, (sent) => { if (sent) ctx.toast('💛 Отправлено'); });
      } catch (e) { console.warn('portrait share failed, falling back', e); }
    }
    ctx.share(say(`💛 ${pet.name}: «${p.name}${{ heart: ', ты сердце моего дома!', feed: ' кормит меня вкуснее всех!', pet: ' гладит меня лучше всех!' }[p.award.kind] || ''}» 🖼`), ctx.homeLink);
  }

  async function show() {
    let data;
    try { data = await ctx.api(`/api/gallery?chat=${ctx.chat}&period=${period}`); } catch (e) { ctx.toast(e.message); if (!museum) close(); return; }
    if (gone) return;
    const [heart, feed, strokes] = data.portraits;
    const wall = [feed, heart, strokes]; // left · centre (crown) · right
    const srcs = await Promise.all(wall.map(face));
    if (gone) return;
    // Three ages: the kitten, the teen and the latest; an age not reached yet waits as «скоро».
    const ph = data.photos;
    const ages = [ph.find((p) => p.stage === 1), ph.find((p) => p.stage === 2), ph.length > 2 ? ph[ph.length - 1] : null];
    const nextNames = ['Котёнок', 'Подросток', say('Взросл{ый|ая}')];
    const exhibits = [
      ...wall.map((p, i) => ({
        name: p.user_id ? p.name : '—', src: srcs[i],
        // why this person hangs here: 🍗 on the left frame, 🤲 on the right (the centre keeps the drawn crown);
        // one person may hang twice, and the plate is too narrow for more than the name
        badge: p.award.emoji,
        // the name is the heading; the award and its count under it (two lines on a narrow phone; the dash never starts a line)
        title: p.user_id ? p.name : `${p.award.emoji} ${p.award.title}`,
        note: p.user_id ? `${p.award.emoji} ${p.award.title}: ${p.award.line.split(': ').pop()}` : say('Позаботьтесь о {коте|кошке} — и рама займётся'),
      })),
      ...ages.map((a, i) => (a
        ? { name: a.title.slice(0, a.title.length - pet.name.length).trim(), title: a.title.slice(0, a.title.length - pet.name.length).trim(),
          // the date never breaks: on a narrow phone it takes the second line of the plaque whole
          note: `${pet.name} · ${date(a.at).replace(/ /g, '\u00a0')}`,
          snapshot: { stage: a.stage, equipped: a.equipped, branch: a.stage >= 2 ? pet.branch : null, emotion: null, want: null, sleeping: false } }
        : { name: 'Скоро', title: nextNames[i], note: say(`Картина появится, когда ${pet.name} подрастёт`), src: letter('?', '#c99a6b') })),
    ];
    museum?.destroy();
    fit.replaceChildren();
    museum = window.CatMuseum.mount(fit, {
      catSVG, mountCat, assetBase: BASE, emptyButton: false,
      pet: { ...pet, want: null, sleeping: false, emotion: null }, // the cat stands in the clothes the players put on
      line: speech(data), title: ctx.title, onBack: ctx.onHome || close, exhibits,
      // the medals under the wall: a tap opens what it is for and a button to where it grows
      medals: medalsView(data, ctx.me, period).map((m) => ({ ...m, extra: [{ text: m.go.text, onClick: () => ctx.goTab?.(m.go.tab) }] })),
      extra: (i) => {
        if (i >= 3) return ages[i - 3] ? [{ text: '↗ Поделиться', onClick: () => sharePhoto(ages[i - 3]) }] : [];
        const p = wall[i], out = [];
        // an open portrait: post it to the group (the person in the frame and the cat that loves them)
        if (p.user_id && !ctx.pair) out.push({ text: '📣 В группу', onClick: () => askPost(p) });
        if (p.user_id && ctx.pair) out.push({ text: '↗ Поделиться', onClick: () => sharePortrait(p) }); // a pair has no group
        if (p.user_id === ctx.me) out.push({ text: ownPhoto ? '📷 Другое фото' : '📷 Своё фото', onClick: () => pickPhoto(i) });
        return out;
      },
    });
    // «Всё время / Неделя» under the title, in the same 1080×2400 coordinates as the hall
    const seg = document.createElement('div');
    seg.className = 'museum-seg';
    for (const [key, text] of [['all', 'Всё время'], ['week', 'Неделя']]) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = text; b.className = key === period ? 'on' : '';
      b.onclick = () => { if (key !== period) { period = key; ctx.haptic?.(); show(); } };
      seg.append(b);
    }
    fit.querySelector('.layer')?.append(seg);
  }

  try { await loadComponent(); } catch (e) { ctx.toast(e.message); close(); return; }
  if (!gone) await show();
}
