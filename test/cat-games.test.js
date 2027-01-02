// «🎮 Мини-игры» on «Кошка» (designer, 31.12, idea 16; the owner: «внедряй»). Since 31.12 a rewarded mini-game gives purrs
// for its points (PR #105), yet «Кошка» showed no game, only «Тренировать ›» at the end of a card that repeated the cat's card
// (PR #100): breed, traits, medals, care, height, strength, agility, «Кого больше всех любит». Now the games are tiles under the
// rings and a tap starts one; of that card only the day of growth stays, the «💗» footnote went into the cat's card.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAMES, PLAY_GAMES, REWARDED_GAMES_PER_DAY, PAIR_PURRS, purrRule, g } from '../public/shared.js';
import { catGames } from '../public/games.js';

const app = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
const petTab = app.slice(app.indexOf('function petTab()'), app.indexOf('function gamesTab()'));
const tiles = (h) => [...h.matchAll(/<button class="cg-tile" data-a="play" data-v="(\w+)" aria-label="([^"]+)">.*?<small>([^<]+)<\/small><\/button>/g)]
  .map(([, k, name, short]) => ({ k, name, short }));

test('the block: a tile per game in the order of «Игры», the short name under it; a tap starts the game at once', () => {
  const h = catGames(5, purrRule(false));
  assert.match(h, /^<div class="card cat-games" id="catGames">/, 'other screens scroll to #catGames');
  assert.match(h, /<h3>🎮 Мини-игры<\/h3>/);
  const all = tiles(h);
  assert.deepEqual(all.map((x) => x.k), Object.keys(PLAY_GAMES), 'the retired games get no tile (test/retired-games.test.js)');
  assert.deepEqual(all.map((x) => x.short), ['В ряд', 'Рыбки', 'Лазер', 'Падают', 'Плед', 'Поезд', 'Клубки', 'Лапкой'], 'the names the owner took, the three out of the lab, «Клубочки» and «Одной лапкой»');
  assert.deepEqual(all.map((x) => x.name), Object.values(PLAY_GAMES).map((x) => x.name), 'the full name for a screen reader');
  for (const { k } of all) assert.match(h, new RegExp(`data-v="${k}" aria-label="[^"]+"><span class="game-tile" aria-hidden="true">${GAMES[k].emoji}</span>`));
});

test('every game has a short name for its tile: at most 6 letters, so six tiles fit in a row at 320 px', () => {
  for (const [k, x] of Object.entries(GAMES)) {
    assert.ok(x.short, `GAMES.${k}.short`);
    assert.ok([...x.short].length <= 6, `GAMES.${k}.short «${x.short}» is longer than 6`);
    assert.notEqual(x.short, x.name, `GAMES.${k}: shorter than its name`);
  }
});

test('a group: «1 очко = 1 мурр» on the right, a dot per rewarded game left under the tiles', () => {
  const h = catGames(5, purrRule(false));
  assert.match(h, /<span class="cg-rate">1 очко = 1 мурр<\/span>/);
  assert.equal(h.match(/<i class="on"><\/i>/g).length, 5);
  assert.equal(h.match(/<i[ >]/g).length, REWARDED_GAMES_PER_DAY);
  assert.match(h, new RegExp(`<span>с наградой ещё 5 из ${REWARDED_GAMES_PER_DAY}</span>`));
  assert.doesNotMatch(h, /турнир|завтра/);
});

test('a pair «на двоих»: the points give PAIR_PURRS times the purrs (src/clicker.js creditCare)', () => {
  assert.equal(purrRule(true), `1 очко = ${PAIR_PURRS} мурр 💞`);
  const h = catGames(4, purrRule(true));
  assert.match(h, new RegExp(`<span class="cg-rate">1 очко = ${PAIR_PURRS} мурр 💞</span>`));
  assert.equal(h.match(/<i class="on"><\/i>/g).length, 4);
  assert.match(h, /с наградой ещё 4 из 6/);
});

test('rewards over for today: the points still go to the tournament, the dots are empty, «награды завтра»; the games stay', () => {
  for (const pair of [false, true]) {
    const h = catGames(0, purrRule(pair));
    assert.match(h, /<span class="cg-rate">🏆 очки в турнир<\/span>/);
    assert.doesNotMatch(h, /мурр/, 'no purrs promised');
    assert.equal(h.match(/<i class="on">/g), null);
    assert.equal(h.match(/<i[ >]/g).length, REWARDED_GAMES_PER_DAY);
    assert.match(h, /<span>награды завтра<\/span>/);
    assert.equal(tiles(h).length, Object.keys(PLAY_GAMES).length, 'every game can still be played');
  }
});

test('a game the cat is too young for gets no tile (all are open from the first day now, GAMES.day 0)', (t) => {
  const was = GAMES.laser.day;
  t.after(() => { GAMES.laser.day = was; });
  GAMES.laser.day = 10;
  assert.deepEqual(tiles(catGames(6, purrRule(false), { days: 9 })).map((x) => x.k), Object.keys(PLAY_GAMES).filter((k) => k !== 'laser'));
  assert.equal(tiles(catGames(6, purrRule(false), { days: 10 })).length, Object.keys(PLAY_GAMES).length);
});

test('«Кошка»: the block right under the rings; my games left, the rule of a pair from the home', () => {
  const rings = petTab.indexOf('class="card need-rings"'), block = petTab.indexOf('${catGames('), gallery = petTab.indexOf('data-a="gallery"');
  assert.ok(rings > 0 && rings < block, 'rings → games');
  assert.equal(gallery, -1, 'the gallery is a tab of its own now (test/gallery-tab.test.js), not a button here');
  assert.match(petTab, /\$\{catGames\(lim\.games, purrRule\(inPair\(\)\), \{ days: age\.days \}\)\}/);
  assert.match(app, /const inPair = \(\) => S\.state\?\.chat\?\.kind === 'pair';/);
  assert.match(app, /^\s+play: \(game\) => startGame\(game\),$/m, 'data-a="play" starts the game, as under the kitten in the box');
  assert.doesNotMatch(petTab, /pet\.sleeping[^\n]*catGames|catGames[^\n]*pet\.sleeping/, 'a sleeping or sick cat keeps the block');
});

test('«Кошка» no longer repeats the cat\'s card: the day of growth with its bar stays, a mood of the moment in its line', () => {
  for (const gone of ['breedBadge(', 'TRAITS[', 'BRANCHES[', 'pet.medals', 'Сила', 'Ловкость', 'Тренировать', 'favorites', 'Кого больше всех любит', 'любимчикам', 'age.size', 'age.care']) {
    assert.ok(!petTab.includes(gone), `«${gone}» left «Кошка» for the card`);
  }
  assert.match(petTab, /<div class="card grow-card">/);
  const row = petTab.match(/<div class="grow-row">(.*?)<\/div>/s)?.[1];
  assert.ok(row, 'the line of the day of growth');
  assert.match(row, /^<span class="grow-day">📅 День роста через \$\{fmtLeft\(age\.nextGrowAt - Date\.now\(\)\)\}<\/span>/);
  const offended = row.match(/pet\.offended \? '<span class="badge">(.*?)<\/span>' : ''/)?.[1];
  assert.ok(offended, '«😾 обиделась» in the same line');
  assert.equal(g('m', offended), '😾 обиделся');
  assert.equal(g('f', offended), '😾 обиделась');
  assert.match(row, /pet\.boosts\.feast \? '<span class="badge">🎉 праздник<\/span>' : ''/);
  assert.match(petTab, /<div class="xp"><div class="xp-bar"><i style="width:\$\{Math\.round\(age\.weekProgress \* 100\)\}%"><\/i><\/div><\/div>/);
});
