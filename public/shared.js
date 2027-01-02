// Shared game definitions — imported by both the server and the Mini App.

// ---------- Внешность кошки ----------
export const LOOK = {
  fur: ['#f39a4c', '#9a9a9a', '#2e2a2b', '#f7f3ee', '#e8c9a0', '#7a4a2e', '#8c9db0', '#c9b3a3'],
  pattern: ['solid', 'tabby', 'tuxedo', 'calico', 'pointed', 'spots', 'tortie'],
  eyes: ['#7cc45a', '#f2c230', '#5aa9e6', '#d98a2b', 'odd'],
  ears: ['normal', 'fold', 'lynx', 'big'],
  coat: ['short', 'fluffy'],
  tail: ['normal', 'fluffy', 'short'],
  nose: ['#f59aab', '#3b2b2b'],
};

export const LOOK_LABELS = {
  fur: { title: 'Окрас', '#f39a4c': 'Рыжий', '#9a9a9a': 'Серый', '#2e2a2b': 'Чёрный', '#f7f3ee': 'Белый', '#e8c9a0': 'Кремовый', '#7a4a2e': 'Шоколадный', '#8c9db0': 'Голубой', '#c9b3a3': 'Лиловый' },
  pattern: { title: 'Рисунок', solid: 'Однотонная', tabby: 'Полосатая', tuxedo: 'Во фраке', calico: 'Трёхцветная', pointed: 'Сиамская', spots: 'Пятнистая', tortie: 'Черепаховая' },
  eyes: { title: 'Глаза', '#7cc45a': 'Зелёные', '#f2c230': 'Янтарные', '#5aa9e6': 'Голубые', '#d98a2b': 'Медные', odd: 'Разные' },
  ears: { title: 'Ушки', normal: 'Обычные', fold: 'Вислоухая', lynx: 'С кисточками', big: 'Большие' },
  coat: { title: 'Шерсть', short: 'Гладкая', fluffy: 'Пушистая' },
  tail: { title: 'Хвост', normal: 'Обычный', fluffy: 'Пушистый', short: 'Куцый' },
  nose: { title: 'Носик', '#f59aab': 'Розовый', '#3b2b2b': 'Тёмный' },
};

export function randomLook(rnd = Math.random) {
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const look = {};
  for (const k of Object.keys(LOOK)) look[k] = pick(LOOK[k]);
  return look;
}

export function sanitizeLook(input) {
  const look = {};
  for (const [k, opts] of Object.entries(LOOK)) {
    look[k] = input && opts.includes(input[k]) ? input[k] : opts[0];
  }
  return look;
}

// ---------- Пол: 70% кошек, 30% котов ----------
export const MALE_SHARE = 0.3;
export const randomGender = (rnd = Math.random) => (rnd() < MALE_SHARE ? 'm' : 'f');
/** Род в тексте: «поел{|а}», «{кот|кошка}» → первая часть для кота, вторая для кошки. */
export function g(gender, text) {
  return String(text).replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, m, f) => (gender === 'm' ? m : f));
}
/** Слово к числу: plural(3, 'игра', 'игры', 'игр') → «игры» (1 игра, 3 игры, 5 игр, 11 игр, 21 игра). */
export function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many;
}
const MALE_NAMES = ['Барсик', 'Мурзик', 'Васька', 'Рыжик', 'Тимоха', 'Пушок', 'Кузя', 'Феликс', 'Семён', 'Бублик', 'Пират', 'Тиша',
  'Маркиз', 'Боцман', 'Филя', 'Пельмень', 'Сырник', 'Черныш', 'Компот', 'Котлетос'];
const NAMES = ['Мурка', 'Пушинка', 'Багира', 'Луна', 'Симба', 'Персик', 'Зефирка', 'Ириска', 'Маркиза', 'Дуся', 'Фиса', 'Плюшка',
  'Тыковка', 'Сёмга', 'Кнопка', 'Булочка', 'Мася', 'Нюша', 'Котлета', 'Пельмешка', 'Сосиска', 'Шпрота', 'Клёпа', 'Варежка'];
export const isStockName = (name, gender) => (gender === 'm' ? MALE_NAMES : NAMES).includes(name);
export function randomName(rnd = Math.random, gender = 'f') {
  const list = gender === 'm' ? MALE_NAMES : NAMES;
  return list[Math.floor(rnd() * list.length)];
}

// ---------- Породы ----------
// Большинство котиков беспородные или метисы; породистые выпадают редко. Внешность — по стандартам пород.
// look: для каждого признака список допустимых значений (выбирается случайно). big — крупная порода (рисуется больше).
export const BREED_TIERS = {
  none:      { name: 'Без породы', note: 'единственн{ый такой|ая такая}', color: '#e07a5f', chance: 0.70 },
  mix:       { name: 'Метис', note: 'необычн{ый|ая}', color: '#2a9d8f', chance: 0.16 },
  rare:      { name: 'Редкая порода', note: 'редк{ий|ая}', color: '#3a86ff', chance: 0.09 },
  veryrare:  { name: 'Очень редкая порода', note: 'очень редк{ий|ая}', color: '#9d4edd', chance: 0.04 },
  legendary: { name: 'Легендарная порода', note: 'встречается 1 раз из 100', color: '#f4a100', chance: 0.01 },
};
const SKIN = '#eec4b4';
export const BREEDS = {
  british:  { tier: 'rare', name: 'Британская короткошёрстная', gen: 'британца', look: { fur: ['#8c9db0'], pattern: ['solid'], eyes: ['#d98a2b', '#f2c230'], ears: ['normal'], coat: ['short'], tail: ['normal'], nose: ['#3b2b2b'] } },
  fold:     { tier: 'rare', name: 'Шотландская вислоухая', gen: 'шотландца', look: { fur: ['#8c9db0', '#e8c9a0', '#9a9a9a', '#f39a4c'], pattern: ['solid', 'tabby'], eyes: ['#d98a2b', '#f2c230'], ears: ['fold'], coat: ['short'], tail: ['normal'] } },
  siamese:  { tier: 'rare', name: 'Сиамская', gen: 'сиамца', look: { fur: ['#7a4a2e', '#8c9db0', '#c9b3a3'], pattern: ['pointed'], eyes: ['#5aa9e6'], ears: ['big'], coat: ['short'], tail: ['normal'], nose: ['#3b2b2b'] } },
  russian:  { tier: 'rare', name: 'Русская голубая', gen: 'русской голубой', look: { fur: ['#8c9db0'], pattern: ['solid'], eyes: ['#7cc45a'], ears: ['big'], coat: ['short'], tail: ['normal'], nose: ['#3b2b2b'] } },
  abyssin:  { tier: 'rare', name: 'Абиссинская', gen: 'абиссинца', look: { fur: ['#c8783e', '#d9a066'], pattern: ['solid'], eyes: ['#7cc45a', '#f2c230'], ears: ['big'], coat: ['short'], tail: ['normal'], nose: ['#f59aab'] } },
  persian:  { tier: 'rare', name: 'Персидская', gen: 'перса', look: { fur: ['#f7f3ee', '#e8c9a0', '#8c9db0', '#2e2a2b'], pattern: ['solid'], eyes: ['#d98a2b'], ears: ['normal'], coat: ['fluffy'], tail: ['fluffy'] } },
  siberian: { tier: 'rare', name: 'Сибирская', gen: 'сибирской', look: { fur: ['#9a9a9a', '#f39a4c', '#7a4a2e'], pattern: ['tabby'], eyes: ['#7cc45a', '#f2c230'], ears: ['lynx', 'normal'], coat: ['fluffy'], tail: ['fluffy'] }, big: 1.05 },
  bengal:   { tier: 'veryrare', name: 'Бенгальская', gen: 'бенгала', look: { fur: ['#e0a35a', '#c9b3a3'], pattern: ['spots'], eyes: ['#7cc45a', '#f2c230'], ears: ['normal'], coat: ['short'], tail: ['normal'], nose: ['#3b2b2b'] } },
  norwegian:{ tier: 'veryrare', name: 'Норвежская лесная', gen: 'норвежской лесной', look: { fur: ['#9a9a9a', '#f7f3ee', '#2e2a2b', '#f39a4c'], pattern: ['tabby', 'tuxedo'], eyes: ['#7cc45a', '#f2c230'], ears: ['lynx'], coat: ['fluffy'], tail: ['fluffy'] }, big: 1.08 },
  ragdoll:  { tier: 'veryrare', name: 'Рэгдолл', gen: 'рэгдолла', look: { fur: ['#8c9db0', '#7a4a2e', '#c9b3a3'], pattern: ['pointed'], eyes: ['#5aa9e6'], ears: ['normal'], coat: ['fluffy'], tail: ['fluffy'] }, big: 1.08 },
  oriental: { tier: 'veryrare', name: 'Ориентальная', gen: 'ориентала', look: { fur: ['#2e2a2b', '#7a4a2e', '#8c9db0', '#f7f3ee'], pattern: ['solid'], eyes: ['#7cc45a'], ears: ['big'], coat: ['short'], tail: ['normal'] } },
  angora:   { tier: 'veryrare', name: 'Турецкая ангора', gen: 'ангоры', look: { fur: ['#f7f3ee'], pattern: ['solid'], eyes: ['odd', '#5aa9e6', '#f2c230'], ears: ['big'], coat: ['fluffy'], tail: ['fluffy'], nose: ['#f59aab'] } },
  mainecoon:{ tier: 'legendary', name: 'Мейн-кун', gen: 'мейн-куна', look: { fur: ['#7a4a2e', '#9a9a9a', '#f39a4c', '#2e2a2b'], pattern: ['tabby', 'tabby', 'solid'], eyes: ['#7cc45a', '#f2c230', '#d98a2b'], ears: ['lynx'], coat: ['fluffy'], tail: ['fluffy'] }, big: 1.12 },
  sphynx:   { tier: 'legendary', name: 'Сфинкс', gen: 'сфинкса', look: { fur: [SKIN], pattern: ['solid', 'spots'], eyes: ['#7cc45a', '#5aa9e6'], ears: ['big'], coat: ['short'], tail: ['normal'], nose: ['#f59aab'] } },
};

/** Roll a breed for a kitten from the box. Returns {breed, look}. breed: '' | 'mix:<id>' | '<id>'. */
export function rollBreed(rnd = Math.random) {
  const pickL = (a) => a[Math.floor(rnd() * a.length)];
  const look = randomLook(rnd);
  let r = rnd();
  let tier = 'none';
  for (const [k, t] of Object.entries(BREED_TIERS)) { if (r < t.chance) { tier = k; break; } r -= t.chance; }
  if (tier === 'none') return { breed: '', look };
  const pool = Object.entries(BREEDS).filter(([, b]) => b.tier === (tier === 'mix' ? 'rare' : tier) || (tier === 'mix' && b.tier !== 'legendary'));
  const [id, b] = pickL(pool);
  if (tier === 'mix') {
    // a mix inherits 2 of the breed's signature features
    const keys = Object.keys(b.look).filter((k) => b.look[k].length < 4).sort(() => rnd() - 0.5).slice(0, 2);
    for (const k of keys) look[k] = pickL(b.look[k]);
    return { breed: `mix:${id}`, look };
  }
  for (const [k, opts] of Object.entries(b.look)) look[k] = pickL(opts);
  return { breed: id, look };
}

/** Human label for a breed: {title, note, color, tier, big}. */
export function breedInfo(breed) {
  if (!breed) return { tier: 'none', title: BREED_TIERS.none.name, ...BREED_TIERS.none };
  if (breed.startsWith('mix:')) {
    const b = BREEDS[breed.slice(4)];
    return { tier: 'mix', ...BREED_TIERS.mix, title: b ? `Метис ${b.gen}` : 'Метис' };
  }
  const b = BREEDS[breed];
  if (!b) return { tier: 'none', title: BREED_TIERS.none.name, ...BREED_TIERS.none };
  return { tier: b.tier, ...BREED_TIERS[b.tier], title: b.name, big: b.big || 1 };
}

// ---------- Характер ----------
export const TRAITS = {
  cuddly:  { name: 'Ласков{ый|ая}', emoji: '🥰', desc: 'Часто просится на ручки. За отклик на «мяу» +5 🪙' },
  playful: { name: 'Игрив{ый|ая}', emoji: '🧶', desc: 'Вечно зовёт играть, быстро устаёт. Мини-игры дают +50% 🪙' },
  sleepy:  { name: 'Соня', emoji: '😴', desc: 'Спит больше обычного. Проснувшись, даёт всем +20 тапов' },
  glutton: { name: 'Обжора', emoji: '🍗', desc: 'Быстро голодает и громко об этом сообщает. За кормление +5 🪙' },
  aloof:   { name: 'Независим{ый|ая}', emoji: '😼', desc: 'Просит редко, за отклик благодар{ен|на} вдвойне, но каждое третье поглаживание — отворачивается' },
  chatty:  { name: '{Болтун|Болтушка}', emoji: '💬', desc: 'Отвечает на «мяу» и «кис-кис». За отклик на «мяу» +3 🪙' },
  naughty: { name: 'Хулиган{|ка}', emoji: '😈', desc: 'Шалит, если скучно. В каждой третьей шалости находит монеты или игрушку' },
  neat:    { name: 'Чистюля', emoji: '🧼', desc: 'Не терпит грязный лоток. За уборку +5 🪙' },
};
// Плюс к минусу черты: чем черта мешает, тем и платит.
// 31.12 the owner evened out two traits: «Независимый» turns away from every third stroke, «Болтун» earns for an answered «мяу».
export const TRAIT_PERKS = { cuddlyCoins: 5, playfulGames: 1.5, sleepyEnergy: 20, gluttonCoins: 5, neatCoins: 5, neatXp: 10, naughtyEvery: 3, naughtyCoins: [10, 20], chattyCoins: 3, aloofTurnEvery: 3 };
// Что черта даёт и что отнимает, словами для карточки кошки (public/cat-card.js). Числа те же, что в src/game.js и src/life.js:
// меняешь там множитель — поправь строку здесь (test/cat-card.test.js сверяет с TRAIT_PERKS).
const P = TRAIT_PERKS;
export const TRAIT_EFFECTS = {
  cuddly:  { plus: `+${P.cuddlyCoins} 🪙 за каждый отклик на «мяу», от ласки настроение растёт сильнее`, minus: 'Чаще просится на ручки — больше «мяу»' },
  playful: { plus: `Мини-игры дают на ${Math.round((P.playfulGames - 1) * 100)}% больше 🪙`, minus: 'Чаще зовёт играть и устаёт на 25% быстрее' },
  sleepy:  { plus: `Проснувшись, дарит всем +${P.sleepyEnergy} тапов`, minus: 'Спит чаще и дольше: спящего не покормить и не позвать играть' },
  glutton: { plus: `+${P.gluttonCoins} 🪙 за каждое кормление`, minus: 'Голодает на 30% быстрее и чаще просит есть' },
  aloof:   { plus: 'За ласку благодар{ен|на} вдвое, а без ответа обижается вдвое меньше', minus: `Каждое ${P.aloofTurnEvery}-е поглаживание — отворачивается; просит на 15% реже` },
  chatty:  { plus: `+${P.chattyCoins} 🪙 за каждый отклик на «мяу», отвечает в чате на «мяу» и «кис-кис»`, minus: 'Просит на 10% чаще' },
  naughty: { plus: `Каждая ${P.naughtyEvery}-я шалость — находка: ${P.naughtyCoins[0]}⁠–⁠${P.naughtyCoins[1]} 🪙 или мышка`, minus: 'Шалит вдвое чаще, ремонт стоит 5⁠–⁠15 🪙' },
  neat:    { plus: `+${P.neatCoins} 🪙 за каждую уборку лотка`, minus: 'Грязный лоток быстро портит настроение, чаще просит убрать' },
};

// ---------- Редкость и магазин ----------
// Повседневное есть всегда, необычное — за монетки 🪙, редкое и выше — за Telegram Stars ⭐. Чем реже, тем дороже.
export const RARITY = {
  common:    { name: 'Повседневное', color: '#8d99ae' },
  uncommon:  { name: 'Необычное', color: '#2a9d8f' },
  rare:      { name: 'Редкое', color: '#3a86ff' },
  epic:      { name: 'Эпическое', color: '#9d4edd' },
  legendary: { name: 'Легендарное', color: '#f4a100' },
};

// day: с какого дня жизни питомца вещь появляется в магазине (растёт — появляются новые вещи).
// kind: food (расходуется, pack штук за покупку), toy (uses — сколько игр выдержит; 0 = вечная),
// tray (лоток: множитель скорости загрязнения), boost (временный, days), home (мебель навсегда), wear (одежда).
// price: { coins } или { stars }; без price — есть у каждой кошки с самого начала.
export const ITEMS = {
  // Еда
  kibble:   { kind: 'food', rarity: 'common', name: 'Сухой корм', emoji: '🥣', hunger: 25, desc: 'Хрустящая классика на каждый день' },
  pouch:    { kind: 'food', rarity: 'uncommon', name: 'Пауч с соусом', emoji: '🥫', hunger: 30, mood: 6, pack: 3, price: { coins: 15 }, desc: 'Нежные кусочки в соусе' },
  chicken:  { kind: 'food', rarity: 'uncommon', name: 'Куриная грудка', emoji: '🍗', hunger: 35, mood: 8, health: 3, pack: 3, price: { coins: 25 }, desc: 'Белок на здоровье' },
  pate:     { kind: 'food', rarity: 'rare', name: 'Паштет из кролика', emoji: '🐇', hunger: 35, mood: 15, health: 6, pack: 5, price: { stars: 3 }, desc: 'Угощение для гурманов' },
  shrimp:   { kind: 'food', rarity: 'rare', name: 'Королевские креветки', emoji: '🍤', hunger: 25, mood: 22, pack: 5, price: { stars: 6 }, desc: 'Мурчит от восторга' },
  salmon:   { day: 5, kind: 'food', rarity: 'epic', name: 'Стейк лосося', emoji: '🐟', hunger: 45, mood: 28, health: 12, xp: 20, pack: 5, price: { stars: 15 }, desc: 'Рыбный ужин для крепкого здоровья' },
  catnip:   { day: 10, kind: 'food', rarity: 'epic', name: 'Кошачья мята', emoji: '🌿', hunger: 0, mood: 40, energy: 20, pack: 3, price: { stars: 9 }, desc: 'Кайф и тыгыдык на весь день. Котята к ней равнодушны' },
  tuna:     { day: 15, kind: 'food', rarity: 'legendary', name: 'Тунец блюфин', emoji: '🍣', hunger: 50, mood: 45, health: 20, xp: 50, feast: true, pack: 3, price: { stars: 39 }, desc: 'Праздник: сутки {кот|кошка} почти не грустит и не голодает' },
  // Игрушки
  paper:    { kind: 'toy', rarity: 'common', name: 'Бумажный шарик', emoji: '📄', mood: 10, desc: 'Шуршит, катится — восторг' },
  mouse:    { kind: 'toy', rarity: 'uncommon', name: 'Мышка-погремушка', emoji: '🐭', mood: 15, agility: 0.2, uses: 20, price: { coins: 30 }, desc: 'Гремит и удирает' },
  feather:  { kind: 'toy', rarity: 'uncommon', name: 'Пёрышко', emoji: '🪶', mood: 16, agility: 0.25, uses: 25, price: { coins: 45 }, desc: 'Щекочет нос' },
  wand:     { day: 3, kind: 'toy', rarity: 'rare', name: 'Удочка-дразнилка', emoji: '🎣', mood: 22, agility: 0.4, uses: 40, price: { stars: 6 }, desc: 'Тренирует прыжки' },
  laser:    { day: 5, kind: 'toy', rarity: 'rare', name: 'Лазерная указка', emoji: '🔴', mood: 25, agility: 0.5, uses: 50, price: { stars: 12 }, desc: 'Сводит с ума' },
  tunnel:   { day: 10, kind: 'toy', rarity: 'epic', name: 'Шуршащий тоннель', emoji: '🌀', mood: 28, agility: 0.5, uses: 0, price: { stars: 25 }, desc: 'Прятки без конца' },
  robofish: { day: 20, kind: 'toy', rarity: 'legendary', name: 'Рыбка-робот', emoji: '🐠', mood: 35, agility: 0.8, strength: 0.4, uses: 0, price: { stars: 69 }, desc: 'Вечная любимица, лучшая из игрушек' },
  // Лотки
  tray:       { kind: 'tray', rarity: 'common', name: 'Обычный лоток', emoji: '🟫', dirt: 1, desc: 'Стоит в уголке и ждёт уборки' },
  tray_house: { kind: 'tray', rarity: 'uncommon', name: 'Лоток-домик', emoji: '🏠', dirt: 0.8, price: { coins: 100 }, desc: 'Уютнее, грязь копится на 20% дольше' },
  silica:     { kind: 'boost', rarity: 'rare', name: 'Силикагель на месяц', emoji: '💎', dirt: 0.6, days: 30, price: { stars: 9 }, desc: 'Месяц свежести: уборка нужна реже' },
  tray_smart: { day: 10, kind: 'tray', rarity: 'epic', name: 'Умный лоток', emoji: '🤖', dirt: 0.5, price: { stars: 35 }, desc: 'Пачкается вдвое реже' },
  tray_gold:  { day: 20, kind: 'tray', rarity: 'legendary', name: 'Золотой самоочищающийся трон', emoji: '👑', dirt: 0.25, price: { stars: 99 }, desc: 'Уборка почти не нужна. Роскошь!' },
  // Дом
  scratcher: { kind: 'home', rarity: 'uncommon', name: 'Когтеточка', emoji: '🪵', price: { coins: 60 }, desc: 'Больше не дерёт диван' },
  bed:       { kind: 'home', rarity: 'uncommon', name: 'Лежанка', emoji: '🛏️', price: { coins: 90 }, desc: 'Высыпается быстрее' },
  window:    { day: 10, kind: 'home', rarity: 'rare', name: 'Гамак на окне', emoji: '🪟', price: { stars: 15 }, desc: 'Смотрит на птичек: грустит медленнее' },
  tree:      { day: 15, kind: 'home', rarity: 'epic', name: 'Кошачье дерево', emoji: '🌳', price: { stars: 29 }, desc: 'Не скучает и почти не шалит' },
  fountain:  { day: 5, kind: 'home', rarity: 'epic', name: 'Фонтанчик для воды', emoji: '⛲', price: { stars: 19 }, desc: 'Здоровье восстанавливается вдвое быстрее' },
  // Одежда
  bow:     { kind: 'wear', slot: 'head', rarity: 'uncommon', name: 'Бантик', emoji: '🎀', price: { coins: 30 } },
  flower:  { kind: 'wear', slot: 'head', rarity: 'uncommon', name: 'Цветочек', emoji: '🌼', price: { coins: 35 } },
  bell:    { kind: 'wear', slot: 'neck', rarity: 'uncommon', name: 'Ошейник с бубенчиком', emoji: '🔔', price: { coins: 45 } },
  scarf:   { kind: 'wear', slot: 'neck', rarity: 'uncommon', name: 'Шарфик', emoji: '🧣', price: { coins: 50 } },
  glasses: { day: 7, kind: 'wear', slot: 'face', rarity: 'uncommon', name: 'Очки', emoji: '🕶️', price: { coins: 65 } },
  bowtie:  { day: 5, kind: 'wear', slot: 'neck', rarity: 'rare', name: 'Бабочка', emoji: '🎗️', price: { stars: 6 } },
  tophat:  { day: 10, kind: 'wear', slot: 'head', rarity: 'rare', name: 'Цилиндр', emoji: '🎩', price: { stars: 9 } },
  monocle: { day: 20, kind: 'wear', slot: 'face', rarity: 'epic', name: 'Монокль', emoji: '🧐', price: { stars: 19 } },
  crown:   { day: 30, kind: 'wear', slot: 'head', rarity: 'legendary', name: 'Корона', emoji: '👑', price: { stars: 55 } },
};
export const SHOP_TABS = [
  { kind: 'wear', emoji: '👗', name: 'Наряды' }, { kind: 'food', emoji: '🍗', name: 'Еда' }, { kind: 'toy', emoji: '🧶', name: 'Игрушки' },
  { kind: 'tray', emoji: '🚽', name: 'Лоток' }, { kind: 'home', emoji: '🏠', name: 'Дом' },
];
/** How many times a toy plays: «20 раз», «3 раза» (not «игр»: those are the mini-games, designer 31.12). */
export const toyTimes = (n) => `${n} ${plural(n, 'раз', 'раза', 'раз')}`;
const WEAR_PLACE = { head: 'на голову', neck: 'на шею', face: 'на мордочку' };
/**
 * What a shop item does, in the units of the «Кошка» screen and from the numbers above: ['🍗 +30', '😸 +6'], ['😸 +15', '🐾 +0.2', '20 раз'],
 * ['🧹 реже вдвое']. Furniture and the plain tray get [] (their effect lives in game.js): the shop shows their `desc` instead.
 */
export function itemEffects(it) {
  const num = (v) => String(+v.toFixed(2));
  const out = [];
  if (it.kind === 'food') {
    if (it.hunger) out.push(`🍗 +${it.hunger}`);
    if (it.mood) out.push(`😸 +${it.mood}`);
    if (it.health) out.push(`❤️ +${it.health}`);
    if (it.energy) out.push(`⚡ +${it.energy}`);
    if (it.feast) out.push('🎉 сутки праздник');
  } else if (it.kind === 'toy') {
    out.push(`😸 +${it.mood}`);
    if (it.agility) out.push(`🐾 +${num(it.agility)}`);
    if (it.strength) out.push(`💪 +${num(it.strength)}`);
    if (it.uses) out.push(toyTimes(it.uses));
    else if (it.uses === 0) out.push('навсегда');
  } else if (it.dirt < 1) { // a tray or the filler: the box gets dirty slower, so it is cleaned less often
    out.push(`🧹 реже ${it.dirt === 0.5 ? 'вдвое' : it.dirt === 0.25 ? 'вчетверо' : `на ${Math.round((1 - it.dirt) * 100)}%`}`);
    if (it.days) out.push(`на ${it.days} ${plural(it.days, 'день', 'дня', 'дней')}`);
  } else if (it.kind === 'wear' && WEAR_PLACE[it.slot]) out.push(WEAR_PLACE[it.slot]);
  return out;
}

// Переезд в другую группу
export const MOVE = { cooldownHours: 24, minAffinity: 10, revealStars: 5 };

// Per-user daily limits (the whole chat must take care together)
export const LIMITS = { feed: 5, play: 4, pet: 8, litter: 3, heal: 1 };
export const REWARDED_GAMES_PER_DAY = 6;

// Возраст: «день роста» каждые GROW_DAYS дней; стадия зависит от числа прошедших периодов роста
export const GROW_DAYS = 5;
export const STAGES = [
  { name: 'В коробке', grow: 0 },
  { name: 'Котёнок', grow: 0 },
  { name: 'Подросток', grow: 1 },
  { name: 'Взросл{ый|ая}', grow: 3 },
  { name: 'Мудр{ый кот|ая кошка}', grow: 8 },
];
export const stageForGrowth = (n) => (n >= 8 ? 4 : n >= 3 ? 3 : n >= 1 ? 2 : 1);

// Привычки появляются с возрастом (day — с какого дня после того, как приютили).
// pair — текст для пары «на двоих»: чата у неё нет, «мяу» приходит каждому в личку.
export const HABITS = [
  { id: 'meow', day: 0, emoji: '🐾', name: 'Мяукает в чат, когда что-то нужно', pair: 'Мяукает в личку, когда что-то нужно' },
  { id: 'naps', day: 0, emoji: '😴', name: 'Засыпает где попало' },
  { id: 'door', day: 5, emoji: '🚪', name: 'Просится на балкон и залезает на шкаф' },
  { id: 'mischief', day: 7, emoji: '😼', name: 'Шалит, когда скучно или обидно' },
  { id: 'gifts', day: 10, emoji: '🎁', name: 'Приносит подарки любимчикам и ждёт похвалы' },
  { id: 'alarm', day: 15, emoji: '⏰', name: 'Будит чат по утрам: «Мяу! Завтрак!»', pair: 'Будит вас по утрам: «Мяу! Завтрак!»' },
  { id: 'keyboard', day: 20, emoji: '⌨️', name: 'Ходит по клавиатуре и «пишет» в чат', pair: 'Ходит по клавиатуре и «пишет» вам' },
  { id: 'zoomies', day: 30, emoji: '🌪', name: 'Вечерний тыгыдык в 22:00 — зовёт всех играть', pair: 'Вечерний тыгыдык в 22:00 — зовёт вас играть' },
  { id: 'fortune', day: 45, emoji: '🔮', name: 'Мудрость: предсказание для чата на неделю', pair: 'Мудрость: предсказание вам на неделю' },
];
/** The habit as this home reads it: a pair «на двоих» gets its own words where a group's speak of the chat. */
export const habitName = (h, pair = false) => (pair && h.pair) || h.name;


export const BRANCHES = {
  '': { name: 'Обычн{ый|ая}', emoji: '🐈' },
  sweet: { name: 'Пухляш', emoji: '🍰', desc: 'Вырос{|ла} на деликатесах' },
  sport: { name: 'Спортсмен{|ка}', emoji: '💪', desc: 'Вырос{|ла} на мини-играх' },
  dandy: { name: 'Аристократ{|ка}', emoji: '🎩', desc: 'Вырос{|ла} в чистоте и ласке' },
  punk:  { name: 'Дворов{ый|ая}', emoji: '🤘', desc: 'Вырос{|ла} без внимания' },
};

// ---------- Желания: кошка пишет в чат «мяу», кто-то должен откликнуться ----------
// need — сколько разных людей должны откликнуться; ttl — минут на отклик.
// game — на «мяу» отвечают мини-игрой, любой: засчитывается доигранная в этом доме, пока «мяу» открыто (finishGame).
// Кнопка в чате тогда не отвечает, а открывает игру на вкладке «Игры» (владелец, 31.12: «обязательно должен сыграть в мини-игру»).
export const WANTS = {
  food:   { emoji: '🍽', button: '🥣 Покормить', ask: 'просит есть', need: 1, ttl: 40, done: 'покормил(а)',
    texts: ['Мяу! Миска пустая 😾', 'Мяяяу… Кто-нибудь покормит {бедного котика|бедную кошечку}?', 'МЯУ. Я умираю с голоду (поел{|а} час назад)', 'Сижу у миски и гипнотизирую её. Не помогает. Мяу!'] },
  play:   { emoji: '🧶', button: '🎮 Сыграть в мини-игру', ask: 'зовёт в мини-игру', game: true, need: 1, ttl: 40, done: 'поиграл(а) с',
    texts: ['Мяу! Сыграй со мной в мини-игру 🎮', 'Тыгыдык-тыгыдык! Во что сыграем?', 'Мяу! Хочу играть. Выбирай игру, любую.', '{Принёс|Принесла} вам джойстик. Это намёк. Мяу!'] },
  cuddle: { emoji: '🤲', button: '🤲 Погладить', ask: 'хочет на ручки', need: 3, ttl: 50, done: 'погладил(а)',
    texts: ['Мрр… Хочу на ручки. Нужно трое желающих 🥺', '{Лёг|Легла} пузом кверху. Это ловушка? Проверьте втроём', 'Мяу! Сегодня мне нужно много любви. Хотя бы от троих'] },
  litter: { emoji: '🚽', button: '🧹 Убрать лоток', ask: 'просит убрать лоток', need: 1, ttl: 40, done: 'убрал(а) лоток за',
    texts: ['Мяу! В лотке катастрофа 🙀', 'Я туда не пойду. Уберите. Иначе тапки в опасности', 'Мяу… Лоток. Срочно. Не спрашивайте.'] },
  sleep:  { emoji: '😴', button: '🛏 Уложить спать', ask: 'хочет спать', need: 1, ttl: 30, done: 'уложил(а) спать',
    texts: ['Мяу… Хочу спать, но холодно. Кто пустит под одеяло?', 'Глазки слипаются… Мур… Где моя лежанка?', 'Зеваю так, что видно все зубы. Уложите меня'] },
  door:   { emoji: '🚪', button: '🚪 Открыть дверь', ask: 'просит открыть дверь', need: 1, ttl: 30, done: 'открыл(а) дверь для',
    texts: ['Мяу! Откройте дверь! Очень надо!', '(сидит у закрытой двери) …мяу', 'Хочу на балкон смотреть на птичек! Мяу!'] },
  stuck:  { emoji: '🙀', button: '🪜 Спасти', ask: 'застрял{|а}! Спасите', need: 1, ttl: 30, done: 'спас(ла)',
    texts: ['МЯУ!! Залез{|ла} на шкаф и не могу слезть!', 'Застрял{|а} в коробке. Помогите (не помогайте, мне тут нравится)', 'Забрал{ся|ась} на ёлку… то есть на штору. Спасите!'] },
  praise: { emoji: '🐭', button: '👏 Похвалить', ask: 'ждёт похвалы', need: 3, ttl: 45, done: 'похвалил(а)',
    texts: ['Мяу! Я поймал{|а} муху! Где аплодисменты? (нужно трое)', '{Принёс|Принесла} вам носок. Это подарок. Хвалите!', 'Я сегодня сходил{|а} в лоток с первого раза. Жду оваций 👏'] },
};

// Монеты каждому, кто откликнулся на «мяу»
export const WANT_COINS = 10;

// Монеты за мини-игру ступеньками: слабая игра ничего не даёт; побитый свой рекорд недели +10 (если дошёл до первой ступеньки)
export const GAME_COIN_STEPS = [{ score: 200, coins: 5 }, { score: 400, coins: 10 }, { score: 600, coins: 20 }, { score: 800, coins: 30 }];
export const GAME_RECORD_BONUS = 10;
export function gameCoins(score, record = false) {
  const step = GAME_COIN_STEPS.findLast((x) => score >= x.score);
  return step ? step.coins + (record ? GAME_RECORD_BONUS : 0) : 0;
}
/** The next step's score, or null at the top. */
export const nextCoinStep = (score) => GAME_COIN_STEPS.find((x) => score < x.score)?.score ?? null;

// Общая шкала очков (2.01, три игры из «🧪 Лаборатории»): в «Котопаде» и «Котиках на пледе» очки другого размера (хорошая партия
// 4–5 тысяч, долгая десятки тысяч), поэтому GAMES.scale их очков дают одно очко общей шкалы. По общей шкале считаются турнир
// (src/game.js weekRanking), монеты, мурры и опыт за игру; рекорды группы, мира и недели остаются в очках самой игры.
// Больше GAME_POINTS_MAX одна игра одному человеку в турнир не даёт (потолок «Котиков в ряд», у старых игр ничего не меняется).
export const GAME_POINTS_MAX = 8000;
/** The points of the common scale a score of this game is worth. */
export const gamePoints = (game, score) => Math.min(GAME_POINTS_MAX, Math.floor((Number(score) || 0) / (GAMES[game]?.scale || 1)));
/** The coin steps in the game's own points: «Котопад» 1000+, 2000+… */
export const gameCoinSteps = (game) => GAME_COIN_STEPS.map((x) => ({ ...x, score: x.score * (GAMES[game]?.scale || 1) }));

// Все мини-игры открыты с первого дня (владелец 30.12: «не будем ждать, пока кошечка подрастёт»). par — результат «на отлично», max — потолок (античит), minSec — меньше нельзя.
// rules и how — карточка правил на отсчёте 3-2-1: [значок или слово, очки], «−» в начале красным. Числа те же, что в коде
// игры в public/games.js (сверяет test/games-screen.test.js). short — подпись плитки в блоке «🎮 Мини-игры» на «Кошке»
// (games.js catGames), не длиннее 6 букв: шесть плиток в ряд на 320 px.
// retired: убрана из меню, плиток, рекордов и подсказок, новая партия не начинается (владелец 2.01: три самые непопулярные
// по game_scores). id не удалять: он записан в game_scores и actions. Вернуть игру: убрать retired.
export const GAMES = {
  // «Котики в ряд» (поле в public/match3.js): par и max выбраны по минуте игры ботов в test/match3.test.js
  match3: { name: 'Котики в ряд', short: 'В ряд', emoji: '💎', stat: 'strength', day: 0, par: 1000, max: 8000, minSec: 45, desc: 'Меняй котиков местами: три в ряд пропадают, из четырёх бомба, из пяти клубок. 60 секунд.',
    rules: [['3 в ряд', '+12'], ['4', '💣'], ['5', '🧶']], how: 'Меняй соседних котиков местами' },
  catch:  { name: 'Рыбный дождь', short: 'Рыбки', emoji: '🐟', stat: 'agility', day: 0, par: 600, max: 1500, minSec: 20, desc: 'Лови рыбок, уворачивайся от огурцов. 30 секунд.',
    rules: [['🐟', '+10'], ['⭐', '+25'], ['🥒', '−20']], how: 'Води пальцем где угодно' },
  laser:  { name: 'Лазерная точка', short: 'Лазер', emoji: '🔴', stat: 'agility', day: 0, par: 600, max: 1500, minSec: 20, desc: 'Лови красную точку, пока она не убежала. 30 секунд.',
    rules: [['🔴', '+10'], ['4 подряд', '×2']], how: 'Тапай по точке' },
  power:  { retired: true, name: 'Прыжок на шкаф', short: 'Прыжок', emoji: '🐈', stat: 'strength', day: 0, par: 800, max: 6000, perSec: 100, desc: 'Жми, когда стрелка в зелёной зоне. 3 жизни.',
    rules: [['🟩', '+10'], ['центр', '+25'], ['мимо', '−❤️']], how: 'Жми, когда стрелка в зелёном' },
  mice:   { retired: true, name: 'Охота на мышей', short: 'Мыши', emoji: '🐭', stat: 'strength', day: 0, par: 600, max: 1500, minSec: 20, desc: 'Хватай мышей из норок, не трогай пса. 30 секунд.',
    rules: [['🐭', '+10'], ['🐭⭐', '+30'], ['🐶', '−20']], how: 'Хватай, пока не спрятались' },
  memory: { retired: true, name: 'Кошачья память', short: 'Память', emoji: '🧠', stat: 'agility', day: 0, par: 800, max: 1200, minSec: 8, desc: 'Найди пары: чем быстрее и точнее, тем больше очков.',
    rules: [['✨', '8 пар'], ['ошибка', '−25']], how: 'Чем быстрее, тем больше очков' },
  // Три игры из «🧪 Лаборатории» (владелец 2.01: открыть всем). Игра в своём модуле public/play/<id>.js (games.js GAME_MODULES),
  // name, emoji, desc, rules, how и par те же, что в его def (сверяет test/new-games.test.js). Числа по ботам тестов
  // (test/tetris.test.js, blocks.test.js, snake.test.js): par из def, max с большим запасом над лучшим ботом, который играет
  // быстрее человека (партия идёт минуты, очки растут к концу), perSec вдвое-втрое выше его очков в секунду, minSec меньше
  // самой короткой честной партии. scale: см. gamePoints. newUntil: до этого дня (по Москве) у игры пометка «новое».
  // «Котопад»: раунды по 60 с, проигрыш раунда конец; аккуратный бот 5272 за 4,5 мин, быстрый 11 тыс., очень быстрый (0,4 с на
  // фигуру) 104 тыс. за 13 мин при 131 очке в секунду.
  tetris: { name: 'Котопад', short: 'Падают', emoji: '🙀', stat: 'strength', day: 0, par: 4500, max: 150000, minSec: 45, perSec: 250, scale: 5, newUntil: '2027-01-16',
    desc: 'Котики падают в коробку фигурами по четыре: собери ряд, и он уйдёт. Ряд одного окраса ×3, клубок уводит котиков своего окраса. Раунды по 60 секунд: собери нужные ряды, и следующий быстрее.',
    rules: [['ряд', '+10'], ['один окрас', '×3'], ['🧶 клубок', 'уводит окрас']], how: 'Тап — поворот, веди — сдвиг, смахни вниз — бросок' },
  // «Котики на пледе»: 60 с на часах, уровень +20 с; хороший бот 2800 за 3,5 мин, быстрый (1 с на ход) 17,7 тыс.,
  // очень быстрый (0,7 с) 41 тыс. за 15 мин при 46 очках в секунду; самая короткая партия новичка 40–50 с.
  blocks: { name: 'Котики на пледе', short: 'Плед', emoji: '🧩', stat: 'strength', day: 0, par: 4500, max: 80000, minSec: 30, perSec: 150, scale: 5, newUntil: '2027-01-16',
    desc: 'Укладывай котиков на плед: полная строка или столбец — котики выпрыгивают. На часах 60 с, новый уровень +20 с, рыбка ещё секунды.',
    rules: [['линия', '+10'], ['новый уровень', '+20 с'], ['🐟', '+4 с']], how: 'Тащи фигуру из лотка на плед' },
  // «Кошачий паровозик»: 120 с или до крыши; сильный бот 3400 (видит всё, не ошибается), крыша пройдена не раньше 69 с,
  // 49 очков в секунду. Очки того же размера, что у старых игр: scale нет.
  snake:  { name: 'Кошачий паровозик', short: 'Поезд', emoji: '🚂', stat: 'agility', day: 0, par: 800, max: 6000, minSec: 45, perSec: 100, newUntil: '2027-01-16',
    desc: 'Змейка из котят без стен: за край — и с другой стороны. Веди котят к двери, не врезаясь в вещи и в свой хвост. Трое одного окраса подряд бегут домой. 4 комнаты.',
    rules: [['🐱\uFE0F', '+10'], ['трое одного окраса', '+30'], ['🐟', '+25']], how: 'Свайпай в любую сторону или тапай, куда свернуть. За край можно: выйдешь с другой стороны' },
  // «Клубочки» (2.01): 75 с на часах, связанный плед +15…20 с; боты в темпе человека: новичок 2,6 пледа и 316 очков,
  // средний 5,6 и 978, сильный 10,9 и 3634. Очки того же размера, что у «Котиков в ряд»: scale нет.
  yarn:   { name: 'Клубочки', short: 'Клубки', emoji: '🧶', stat: 'agility', day: 0, par: 1000, max: 20000, minSec: 45, perSec: 60, newUntil: '2027-01-16',
    desc: 'Протяни нитку от клубка к клубку того же цвета. Нитки не пересекаются, плед заполнен целиком. На часах 75 с, каждый плед ещё секунды.',
    rules: [['плед', '+100…280'], ['быстро', 'до +50%'], ['связал плед', '+15…20 с']], how: 'Веди пальцем от клубка по клеткам' },
  // «Одной лапкой»: 60 с на часах, фигура +12 с (каждые три фигуры на секунду меньше, не меньше 4). Боты в test/line.test.js:
  // новичок 510 очков (4 фигуры, 107 с), средний 1550 (9, 159 с), сильный 5010 (18, 231 с), быстрый 14,8 тыс. (42 фигуры,
  // 5,6 мин) при 44,5 очка в секунду. scale 3: par 3000 это 1000 общих очков.
  line:   { name: 'Одной лапкой', short: 'Лапкой', emoji: '⭐', stat: 'agility', day: 0, par: 3000, max: 60000, minSec: 45, perSec: 120, scale: 3, newUntil: '2027-01-16',
    desc: 'Проведи лапкой всю фигуру из звёзд одной линией, не проходя линию дважды. На часах 60 с, каждая фигура добавляет секунды, без ошибок — очки ×2.',
    rules: [['линия', '+10'], ['без ошибок', '×2'], ['фигура', 'до +12 с']], how: 'Веди пальцем от звезды к звезде' },
};
/** «новое» on the game's row in «Игры» until its newUntil (a day of Moscow time), then nothing. No message anywhere. */
export const isNewGame = (game, now = Date.now()) => !!GAMES[game]?.newUntil && now < Date.parse(`${GAMES[game].newUntil}T00:00:00+03:00`);
/** The games people can play now: GAMES without the retired ones. Lists and menus go over these; a lookup by id uses GAMES. */
export const PLAY_GAMES = Object.fromEntries(Object.entries(GAMES).filter(([, x]) => !x.retired));
// Games offered under the kitten while it waits in the box (the owner, 31.12: «ещё пару игр там из тех, что есть»):
// they count like any game, the coins wait in the kitten's piggy bank (game.finishGame).
export const WAIT_GAMES = ['catch', 'laser', 'match3'];

// Турнир недели идёт в двух лигах: группы с группами, пары «на двоих» с парами (src/game.js weekRanking). В каждой лиге
// тройке монеты и медаль навсегда, остальным по WEEK_PRIZE_REST (finalizeWeekIfNeeded). Медали лиги пар только в неделю,
// когда в ней играло не меньше PAIR_LEAGUE_MEDALS_MIN пар; монеты парам всегда (владелец 30.12).
export const WEEK_PRIZES = [300, 200, 100];
export const WEEK_PRIZE_REST = 20;
export const PAIR_LEAGUE_MEDALS_MIN = 5;
/** Does the league's top three get medals this week: groups always, pairs from PAIR_LEAGUE_MEDALS_MIN pairs. */
export const leagueMedals = (league, count) => league !== 'pairs' || count >= PAIR_LEAGUE_MEDALS_MIN;


// pair — имя для пары «на двоих»: чата у неё нет (как HABITS.pair)
export const FAIR_CATEGORIES = {
  beauty: { name: 'Красота', emoji: '✨', desc: 'Народное голосование «Кто милее?», ухоженность и наряд' },
  fitness: { name: 'Грация', emoji: '🐾', desc: 'Сила и ловкость из мини-игр, здоровье' },
  joy: { name: 'Радость жизни', emoji: '😸', desc: 'Среднее настроение за весь месяц' },
  friendship: { name: 'Любовь чата', pair: 'Любовь дома', emoji: '💞', desc: 'Сколько разных людей заботились в этом месяце' },
};
export const FAIR_WEIGHTS = { beauty: 0.3, fitness: 0.25, joy: 0.3, friendship: 0.15 };
/** The category as this home reads it: a pair's «Любовь чата» is «Любовь дома». */
export const fairCategoryName = (k, pair = false) => (pair && FAIR_CATEGORIES[k].pair) || FAIR_CATEGORIES[k].name;

// Выставка с января 2027 тоже в двух лигах, как турнир недели: группы с группами, пары «на двоих» с парами (владелец 31.12,
// «в — своя выставка»). Места, «N-е из M», пары «Кто милее?», итоги, награды и монеты считаются внутри лиги (src/game.js
// fair*); монеты за места и категории всегда, как в турнире, а медали выставки пар только в месяц, когда в ней не меньше
// PAIR_LEAGUE_MEDALS_MIN пар (leagueMedals; владелец 31.12: «как в турнире»). «Любовь чата» считается как раньше. Выставка декабря 2026 подводится как раньше, одним списком.
export const FAIR_LEAGUES_FROM = '2027-01';
/** Is that month's show ('2027-01') in two leagues. */
export const fairSplit = (month) => month >= FAIR_LEAGUES_FROM;

// ---------- tapping: levels by purrs ever earned, upgrades bought by the whole chat (src/clicker.js) ----------
/** Purrs for each act of care and each rewarded game; taps give their own. */
export const CARE_PURRS = 10;
export const CARE_KINDS = ['warm', 'feed', 'play', 'pet', 'litter', 'heal', 'want'];
// «На двоих» (владелец 30.12): тап, золотая лапка и забота дают кошке пары во столько раз больше мурр. Моторчик как у всех,
// шкала уровней одна (переезд между парой и группой ничего не ломает), личный счёт людей не умножается (src/clicker.js).
export const PAIR_PURRS = 2;
/** Мини-игра с наградой даёт мурр за очки: 1 очко = 1 мурр, у пары «на двоих» PAIR_PURRS (src/game.js finishGame). */
export const purrRule = (pair) => (pair ? `1 очко = ${PAIR_PURRS} мурр 💞` : '1 очко = 1 мурр');
// 30 levels by every purr the chat's cat ever got (clicker.total). The owner's scale (28–29.12, the numbers below): the average
// cat of 29.12 (31 565 purrs) stood at level 1.75, and each next level needs ×1.15 more purrs than the one before (three
// significant digits). Nobody went down: a cat keeps the level it had on the old 10-level scale until this one catches up
// (clicker.floor). 31.12 the owner halved every threshold, for groups and pairs alike, «чтобы пользователи не переставали
// играть»; the full scale may come back later together with a tap bonus for watching ads. The cats got the rewards of their
// new levels at the next start (catchUpLevelRewards).
export const CLICK_LEVEL_SCALE = 0.5;
export const CLICK_LEVELS = [
  { from: 0, name: 'Присматривается' }, { from: 42100, name: 'Подставляет ушко' }, { from: 90500, name: 'Тёплый бок' },
  { from: 146000, name: 'Трётся о ноги' }, { from: 210000, name: 'Спит на клавиатуре' }, { from: 284000, name: 'Пузо не ловушка' },
  { from: 368000, name: 'Хозяйская подушка' }, { from: 466000, name: 'Мурчит на весь дом' }, { from: 578000, name: 'Встречает у двери' },
  { from: 706000, name: 'Хвост трубой' }, { from: 855000, name: 'Мурчит громче будильника' }, { from: 1020000, name: 'Трактор' },
  { from: 1220000, name: 'Ловит солнечных зайчиков' }, { from: 1450000, name: 'Владыка подоконника' }, { from: 1700000, name: 'Тепло на коленях' },
  { from: 2000000, name: 'Мурчит на весь подъезд' }, { from: 2340000, name: 'Пушистый талисман' }, { from: 2740000, name: 'Душа компании' },
  { from: 3190000, name: 'Мурчит на весь двор' }, { from: 3710000, name: 'Легенда двора' }, { from: 4310000, name: 'Пушистое величество' },
  { from: 5000000, name: 'Мурчит на весь квартал' }, { from: 5790000, name: 'Звезда чата' }, { from: 6700000, name: 'Мурчащий вулкан' },
  { from: 7750000, name: 'Мурчит на весь город' }, { from: 8960000, name: 'Кошачья мудрость' }, { from: 10300000, name: 'Мурчит на всю страну' },
  { from: 11900000, name: 'Пушистая вселенная' }, { from: 13800000, name: 'Мурчит на всю планету' }, { from: 15900000, name: 'Божество чата' },
].map((l) => ({ ...l, from: Math.round(l.from * CLICK_LEVEL_SCALE) }));
/** Every new level gives the chat's cat coins; levels 3, 6 … 27 a thing nobody can buy; 10, 20 and 30 a set (clothes, hat, collar). */
export const CLICK_REWARD_COINS = 50;
export const CLICK_REWARDS = {
  3: ['glasses_23_01'], 6: ['jewelry_23_01'], 9: ['leashes_24_01'], 10: ['clothes_24_03', 'hats_22_03', 'collars_21_03'],
  12: ['backs_21_01'], 15: ['glasses_22_02'], 18: ['jewelry_21_02'], 20: ['clothes_22_02', 'hats_23_02', 'collars_23_02'],
  21: ['leashes_21_02'], 24: ['backs_23_02'], 27: ['costumes_22_02'], 30: ['clothes_23_01', 'hats_24_01', 'collars_24_01'],
};
const REWARD_LEVEL = new Map(Object.entries(CLICK_REWARDS).flatMap(([lv, ids]) => ids.map((id) => [id, Number(lv)])));
/** The tapping level that gives this thing, or 0. Such things are not sold: the shop shows «🏆 ур. N» instead of a price. */
export const rewardLevel = (id) => REWARD_LEVEL.get(id) || 0;
export const CLICK_UPGRADES = {
  paw: { emoji: '🤲', name: 'Мягкая ладонь', cost: 50, growth: 1.6, step: 1, max: 30 },
  stamina: { emoji: '👆', name: 'Терпение', cost: 80, growth: 1.8, step: 100, max: 10 },
  motor: { emoji: '🛋️', name: 'Моторчик', cost: 120, growth: 1.6, step: 60, max: 30 },
};

// ---------- «Твои котики»: строка дома (public/app.js chatsScreen, данные из src/game.js userChats) ----------
const TOGETHER = { 2: 'двое', 3: 'трое', 4: 'четверо', 5: 'пятеро', 6: 'шестеро', 7: 'семеро' };
/** Under the kitten's places for caresses: «Останется в чате, когда приласкают двое»; a pair: «у вас, когда приласкаете оба». */
export function warmRule(need, pair = false) {
  if (need <= 1) return pair ? 'Останется у вас, когда {его|её} приласкаете' : 'Останется в чате, когда {его|её} приласкают';
  return pair ? 'Останется у вас, когда приласкаете оба' : `Останется в чате, когда приласкают ${TOGETHER[need] || `${need} человек`}`;
}

/** «Барсика унесли»: the name in the accusative where the rule is sure, else null (Дымок → Дымка, Лев → Льва, «Сэр Мурлыка»). */
export function nameAcc(name, gender) {
  const n = String(name ?? '').trim();
  if (!/^[А-ЯЁа-яё][а-яё]+$/.test(n)) return null;
  if (/[бвгджзклмнпрстфхцчшщ]а$/.test(n)) return `${n.slice(0, -1)}у`; // Мурка → Мурку, Тиша → Тишу
  if (/я$/.test(n)) return `${n.slice(0, -1)}ю`; // Кузя → Кузю
  if (/[оеёиыуюэ]$/.test(n)) return n; // Мими
  if (gender !== 'm' || /а$/.test(n)) return null;
  if (n === 'Пушок') return 'Пушка';
  if (n === 'Пельмень') return 'Пельменя';
  if (n.length < 4 || /(ок|ёк|ек|ец|ел|ёл|ер|ёр|ев|ёв|ень|онь|[вб]ей)$/.test(n)) return null; // a vowel may drop out
  return /[йь]$/.test(n) ? `${n.slice(0, -1)}я` : `${n}а`; // Тимофей → Тимофея, Барсик → Барсика
}

/**
 * A home in «Твои котики» (c is a row of game.userChats): the chat's name, a line about the cat under it, and one pill
 * on the right only where you are awaited — a «мяу» you have not answered, a kitten you have not caressed, a pair
 * without its half, a kitten waiting for the others, a closed box. The forms are resolved for the home's own cat.
 * A group home one cannot get into — c.botGone (the bot was removed, from the server) or c.shut (it did not open just now,
 * app.js) — says why and has nothing waiting: del, its row offers «🗑 Удалить». Never a pair: one is in it by invitation.
 * Returns { title, sub, pill: { cls: 'hot' | 'wait' | 'go', text } | null } and del: true for such a home.
 */
export function homeRow(c) {
  const alone = c.kind === 'pair' && c.people < 2;
  let sub;
  if (c.status && alone) sub = `${c.pet_name} · ждёт половинку`;
  else if (c.status === 'egg') sub = `${c.pet_name} в коробке`;
  else if (c.status) sub = `${c.pet_name} · ${g(c.gender, STAGES[c.stage]?.name || '').toLowerCase()}`;
  else if (alone) sub = 'Половинка ещё не пришла';
  else if (c.moved) {
    const acc = nameAcc(c.moved.name, c.moved.gender);
    sub = acc ? `${acc} унесли` : `${g(c.moved.gender, '{Кота|Кошку}')} ${c.moved.name} унесли`;
  } else sub = 'Кто-то шуршит в коробке';
  if (c.kind !== 'pair' && (c.botGone || c.shut)) { // the reason stays whole on a narrow screen: the line breaks only before it
    return { title: c.title, sub: `${sub} · ${c.botGone ? 'бота\u00a0нет\u00a0в\u00a0группе' : 'не\u00a0открывается'}`, pill: null, del: true };
  }
  if (c.house) sub += ` · 🏠 «${c.house}»`;
  const w = c.want, e = c.egg;
  let pill = null;
  if (w && !w.mine) pill = { cls: 'hot', text: `${WANTS[w.kind]?.emoji || '🐾'} Мяу!` };
  else if (e && !e.mine) pill = { cls: 'hot', text: '🤲 Приласкать' };
  else if (alone) pill = { cls: 'go', text: '💌 Позвать' };
  else if (e) pill = { cls: 'wait', text: `🤲 ${e.have} из ${e.need}` };
  else if (!c.status) pill = { cls: 'go', text: '📦 Открыть' };
  return { title: c.title, sub, pill };
}
