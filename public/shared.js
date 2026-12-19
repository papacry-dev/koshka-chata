// Shared game definitions — imported by both the server and the Mini App.

export const LOOK = {
  shape: ['blob', 'round', 'tall', 'bean', 'pear'],
  color: ['#ff8fab', '#ffb703', '#8ecae6', '#90be6d', '#b8a1ff', '#f28482', '#ffd6a5', '#64dfdf', '#c9ada7', '#f4a261', '#9d4edd', '#e9ecef'],
  accent: ['#ffffff', '#3d405b', '#ffd166', '#ef476f', '#06d6a0', '#118ab2', '#f78c6b', '#2b2d42'],
  pattern: ['none', 'spots', 'stripes', 'belly', 'patch'],
  eyes: ['round', 'big', 'sleepy', 'cyclops', 'dots', 'angry'],
  mouth: ['smile', 'open', 'fang', 'tongue', 'cat'],
  top: ['none', 'cat', 'bunny', 'horns', 'antenna', 'sprout', 'bear'],
  cheeks: [true, false],
};

export const LOOK_LABELS = {
  shape: { title: 'Форма', blob: 'Капля', round: 'Шарик', tall: 'Столбик', bean: 'Боб', pear: 'Груша' },
  color: { title: 'Цвет' },
  accent: { title: 'Узор-цвет' },
  pattern: { title: 'Узор', none: 'Нет', spots: 'Пятна', stripes: 'Полоски', belly: 'Пузико', patch: 'Пятно на глазу' },
  eyes: { title: 'Глаза', round: 'Круглые', big: 'Огромные', sleepy: 'Сонные', cyclops: 'Циклоп', dots: 'Точки', angry: 'Хмурые' },
  mouth: { title: 'Рот', smile: 'Улыбка', open: 'Ротик', fang: 'Клык', tongue: 'Язык', cat: 'Котик' },
  top: { title: 'Макушка', none: 'Ничего', cat: 'Кошачьи ушки', bunny: 'Заячьи уши', horns: 'Рожки', antenna: 'Антенна', sprout: 'Росток', bear: 'Мишкины ушки' },
  cheeks: { title: 'Румянец' },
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

const NAMES_A = ['Пель', 'Бу', 'Кекс', 'Пух', 'Зефир', 'Буб', 'Мур', 'Хрум', 'Тыкв', 'Плюш', 'Нюх', 'Шмяк'];
const NAMES_B = ['мень', 'ля', 'ик', 'астик', 'ка', 'ри', 'чик', 'оня', 'ус', 'зик'];
export function randomName(rnd = Math.random) {
  return NAMES_A[Math.floor(rnd() * NAMES_A.length)] + NAMES_B[Math.floor(rnd() * NAMES_B.length)];
}

export const FOODS = {
  apple: { name: 'Яблоко', emoji: '🍎', hunger: 22, health: 4, desc: 'Полезно: +здоровье' },
  cake:  { name: 'Пирожное', emoji: '🍰', hunger: 18, mood: 12, desc: 'Вкусно: +настроение' },
  meat:  { name: 'Котлета', emoji: '🍖', hunger: 32, strength: 0.6, desc: 'Сытно: +сила' },
};

// Per-user daily limits (the whole chat must take care together)
export const LIMITS = { feed: 4, wash: 2, play: 3, heal: 1 };
export const REWARDED_GAMES_PER_DAY = 6;

export const STAGES = [
  { name: 'Яйцо', xp: 0 },
  { name: 'Малыш', xp: 0 },
  { name: 'Подросток', xp: 120 },
  { name: 'Взрослый', xp: 400 },
  { name: 'Легенда', xp: 1200 },
];

export const BRANCHES = {
  '': { name: 'Обычный', emoji: '🙂' },
  sweet: { name: 'Пухляш', emoji: '🍰', desc: 'Вырос на сладком' },
  sport: { name: 'Атлет', emoji: '💪', desc: 'Вырос на мини-играх' },
  dandy: { name: 'Франт', emoji: '🎩', desc: 'Вырос в чистоте' },
  punk:  { name: 'Панк', emoji: '🤘', desc: 'Вырос без внимания' },
};

export const SHOP = [
  { id: 'bow',     slot: 'head', name: 'Бантик',       emoji: '🎀', price: 40 },
  { id: 'flower',  slot: 'head', name: 'Цветочек',     emoji: '🌼', price: 50 },
  { id: 'cap',     slot: 'head', name: 'Кепка',        emoji: '🧢', price: 70 },
  { id: 'tophat',  slot: 'head', name: 'Цилиндр',      emoji: '🎩', price: 180 },
  { id: 'crown',   slot: 'head', name: 'Корона',       emoji: '👑', price: 400 },
  { id: 'glasses', slot: 'face', name: 'Очки',         emoji: '🕶️', price: 80 },
  { id: 'monocle', slot: 'face', name: 'Монокль',      emoji: '🧐', price: 150 },
  { id: 'scarf',   slot: 'neck', name: 'Шарфик',       emoji: '🧣', price: 60 },
  { id: 'bowtie',  slot: 'neck', name: 'Бабочка',      emoji: '🎗️', price: 90 },
  { id: 'medal',   slot: 'neck', name: 'Кулон-сердце', emoji: '💖', price: 120 },
];

export const GAMES = {
  catch: { name: 'Вкусный дождь', emoji: '🍩', stat: 'agility', desc: 'Лови вкусняшки, уворачивайся от бомб. 30 секунд.' },
  power: { name: 'Силомер', emoji: '💪', stat: 'strength', desc: 'Жми, когда стрелка в зелёной зоне. 3 жизни.' },
};

export const FAIR_CATEGORIES = {
  beauty: { name: 'Внешний вид', emoji: '✨', desc: 'Народное голосование «Кто милее?», ухоженность и наряд' },
  fitness: { name: 'Физическая форма', emoji: '💪', desc: 'Сила и ловкость из мини-игр, здоровье' },
  joy: { name: 'Радость жизни', emoji: '😊', desc: 'Среднее настроение за весь месяц' },
  friendship: { name: 'Дружба чата', emoji: '🤝', desc: 'Сколько разных людей заботились в этом месяце' },
};
export const FAIR_WEIGHTS = { beauty: 0.3, fitness: 0.25, joy: 0.3, friendship: 0.15 };
