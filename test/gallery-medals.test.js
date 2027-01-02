import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { medalsView, watcherLine, countText } from '../public/gallery.js';

// Designer idea 36 (2.01), approved by the owner as is: four medals on the lower wall, a plate with the name
// («Ты» for the one looking, «свободно» when empty); a tap opens what it is for, the count, and where it grows.
const medals = [
  { kind: 'game', emoji: '🎮', title: 'Звезда мини-игр', user_id: 4, name: 'Гоша Длиннофамильный', n: 28 },
  { kind: 'want', emoji: '🔔', title: 'Слышит каждое «мяу»', user_id: 1, name: 'Аня', n: 1 },
  { kind: 'play', emoji: '🧶', title: 'Мастер игр', user_id: null, name: null, n: 0 },
  { kind: 'litter', emoji: '🧹', title: 'Хранитель лотка', user_id: 7, name: 'Миша', n: 3 },
];

test('the plates: the first name, «Ты» for the one looking, «свободно» for nobody', () => {
  const v = medalsView({ medals }, 1, 'all');
  assert.deepEqual(v.map((m) => m.plate), ['Гоша', 'Ты', 'свободно', 'Миша']);
  assert.deepEqual(v.map((m) => [m.me, m.free]), [[false, false], [true, false], [false, true], [false, false]]);
  assert.deepEqual(v.map((m) => m.go.tab), ['games', 'pet', 'pet', 'pet']);
  assert.deepEqual(v.map((m) => m.go.text), ['🎮 Сыграть', '🔔 К «мяу»', '🧶 Поиграть', '🧹 Убрать лоток']);
});

test('the open medal: who, for what, how many and over which time', () => {
  const [game, want, play, litter] = medalsView({ medals }, 1, 'all');
  assert.equal(game.title, 'Гоша Длиннофамильный');
  assert.equal(game.note, '🎮 Звезда мини-игр\n28 мини-игр за всё время');
  assert.equal(want.note, '🔔 Слышит каждое «мяу»\n1 отклик на «мяу» за всё время');
  assert.equal(play.title, '🧶 Мастер игр');
  assert.equal(play.note, "Пока никто\nНачни, и медаль твоя");
  assert.equal(medalsView({ medals }, 1, 'week')[3].note, '🧹 Хранитель лотка\n3 уборки лотка за неделю');
  assert.deepEqual([1, 2, 5, 11, 21, 22, 112].map((n) => countText('game', n)),
    ['1 мини-игра', '2 мини-игры', '5 мини-игр', '11 мини-игр', '21 мини-игра', '22 мини-игры', '112 мини-игр']);
  for (const m of medalsView({ medals }, 1, 'all')) assert.doesNotMatch(m.title + m.note + m.plate, /чат|[{}|]/);
});

test('the bubble speaks to the one looking about their own award; otherwise it names the heart of the home', () => {
  const people = [
    { user_id: 1, name: 'Аня', awards: [{ kind: 'heart' }, { kind: 'pet' }] },
    { user_id: 4, name: 'Гоша', awards: [{ kind: 'game' }] },
    { user_id: 9, name: 'Лена', awards: [] },
  ];
  const portraits = [{ user_id: 1, name: 'Аня' }];
  assert.equal(watcherLine({ people, portraits, medals }, 1), 'Ты сердце моего дома 💛');
  assert.equal(watcherLine({ people, portraits, medals }, 4), 'Ты звезда моих мини-игр 🎮');
  assert.equal(watcherLine({ people, portraits, medals }, 9), null);
  // a medal the server holds for someone not among the twelve people still counts
  assert.equal(watcherLine({ people, portraits, medals }, 7), 'Ты хранитель моего лотка 🧹');
});

test('the hall: the home\'s name as its title, «‹» to «мои котики», no arrows through the medals', () => {
  const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  const gallery = readFileSync(new URL('../public/gallery.js', import.meta.url), 'utf8');
  const museum = readFileSync(new URL('../public/museum/museum.js', import.meta.url), 'utf8');
  assert.match(app, /title: S\.state\.chat\?\.title, onHome: \(\) => handlers\.switchChat\(\), goTab: \(t\) => handlers\.tab\(t\),/);
  assert.match(gallery, /title: ctx\.title, onBack: ctx\.onHome \|\| close,/);
  assert.match(museum, /prev\.hidden=next\.hidden=medal/, 'an open medal has no arrows');
});
