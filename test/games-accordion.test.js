// «🏅 Мои рекорды» opens like an accordion (the owner, 31.12): «нажимает на игру — там список топ-5 и твоё место, и кнопка
// «играть»; в другую игру заходишь — предыдущая закрывается». The rows as pure HTML; which one is open lives in app.js (S.gameOpen).
// Since idea 26 (designer 01.01, the owner: «делай, вливай») the row itself starts the game, like the tile on «Кошка», and the
// records open from its right part, «860 ▾»; the panel and its «▶ Играть» stay as they were.
import test from 'node:test';
import assert from 'node:assert/strict';
import { g } from '../public/shared.js';
import { gameItem, gamePanel } from '../public/games.js';

const five = {
  top: [{ user_id: 2, name: 'Аня', best: 1240 }, { user_id: 5, name: 'Боря', best: 980 }, { user_id: 3, name: 'Вика Соколова-Длиннофамильная', best: 760 },
    { user_id: 7, name: 'Гоша', best: 720 }, { user_id: 9, name: '<b>Даша</b>', best: 650 }],
  me: { rank: 7, user_id: 1, name: 'Зоя', best: 540 },
};

test('an opened game: the five of the group with faces, me under them with my place, and «▶ Играть»', () => {
  const h = gamePanel(five, 'catch');
  assert.match(h, /^<h4 class="gp-title">🏆 Рекорды группы<\/h4><ol class="lb rec-lb">/);
  assert.equal(h.match(/<li/g).length, 6);
  assert.match(h, /<li><span class="pos">👑<\/span><span class="ava" data-ava="2"[^>]*>А<\/span><span class="name">Аня<\/span><span class="sc">1240<\/span><\/li>/);
  assert.match(h, /<li class="me below"><span class="pos">7<\/span><span class="ava" data-ava="1"[^>]*>З<\/span><span class="name">Зоя<\/span><span class="sc">540<\/span><\/li><\/ol>/);
  assert.match(h, /&lt;b&gt;Даша&lt;\/b&gt;/);
  assert.match(h, /<button class="btn block gp-play" data-a="play" data-v="catch">▶ Играть<\/button>$/);
});

test('me in the five: marked there, no row of my own', () => {
  const h = gamePanel({ ...five, me: { rank: 2, user_id: 5, name: 'Боря', best: 980 } }, 'laser');
  assert.equal(h.match(/<li/g).length, 5);
  assert.match(h, /<li class="me"><span class="pos">2<\/span><span class="ava" data-ava="5"[^>]*>Б<\/span><span class="name">Боря<\/span>/);
  assert.doesNotMatch(h, /below/);
  assert.match(h, /data-a="play" data-v="laser"/);
});

test('nobody played the game: an invitation and the button', () => {
  for (const rec of [{ top: [], me: null }, undefined]) {
    assert.equal(gamePanel(rec, 'mice'), '<p class="gp-empty">Пока никто не играл — будь первым!</p><button class="btn block gp-play" data-a="play" data-v="mice">▶ Играть</button>');
  }
});

test('a pair «на двоих»: «Рекорды у вас», no group', () => {
  const h = gamePanel({ top: [{ user_id: 1, name: 'Ира', best: 300 }, { user_id: 2, name: 'Олег', best: 200 }], me: { rank: 2, user_id: 2, name: 'Олег', best: 200 } }, 'catch', { pairs: true });
  assert.match(h, /^<h4 class="gp-title">🏆 Рекорды у вас<\/h4>/);
  assert.doesNotMatch(h, /групп|чат/i);
  assert.equal(h.match(/<li/g).length, 2);
  assert.match(h, /<li class="me"><span class="pos">2<\/span>/);
});

test('a row starts its game in one tap, ▶ on its tile; the face and «👑 Имя очки» stay; «540 ▾» on the right opens the records; closed, the panel is inert', () => {
  const closed = gameItem('catch', { rec: five, best: 540 });
  const [line] = closed.split('<div class="game-panel"');
  assert.match(closed, /^<div class="game-item" data-game="catch"><div class="gi-line"><button class="fair-cat game-row" data-a="play" data-v="catch" aria-label="Играть: Рыбный дождь">/);
  assert.match(closed, /<span class="game-tile" aria-hidden="true">🐟<i class="gt-play">▶<\/i><\/span>/, '▶ on the tile: a tap plays');
  assert.match(closed, /<span class="nm">Рыбный дождь<\/span><span class="game-crown"><span class="ava" data-ava="2"[^>]*>А<\/span>👑 <span class="who">Аня<\/span> 1240<\/span>/);
  assert.match(closed, /<span class="go"><span class="game-stat">🐾 ловкость<\/span><\/span><\/span><\/button>/);
  assert.match(closed, /<\/button><button class="fair-cat gi-rec" data-a="gameOpen" data-v="catch" aria-expanded="false" aria-label="Рекорды: Рыбный дождь"><span class="pts"><b>540<\/b><\/span><span class="chev" aria-hidden="true">▾<\/span><\/button><\/div><div class="game-panel" inert>/);
  // two buttons side by side, one action each: the row plays and does not open, «540 ▾» opens and does not play
  assert.equal(line.match(/<button/g).length, 2);
  assert.equal(line.match(/data-a="play"/g).length, 1);
  assert.equal(line.match(/data-a="gameOpen"/g).length, 1);
  assert.match(closed, /<div class="game-panel" inert><div class="gp-in"><div class="gp-box"><h4 class="gp-title">/);
  const open = gameItem('catch', { rec: five, best: 540, open: true });
  assert.match(open, /^<div class="game-item open" data-game="catch">/);
  assert.match(open, /data-a="gameOpen" data-v="catch" aria-expanded="true"/);
  assert.match(open, /<div class="game-panel"><div class="gp-in">/);
  assert.match(open, /data-a="play" data-v="catch">▶ Играть<\/button><\/div><\/div><\/div><\/div>$/, '«▶ Играть» stays in the opened panel');
  const empty = gameItem('mice', { rec: { top: [], me: null } });
  assert.doesNotMatch(empty, /game-crown/, 'nobody played: no crown under the name');
  assert.match(empty, /Пока никто не играл — будь первым!/);
  assert.match(gameItem('memory', { rec: five, pairs: true }), /Рекорды у вас/);
  for (const s of ['m', 'f'].map((sex) => g(sex, open))) assert.doesNotMatch(s, /[{}|]/, 'nothing for the gender forms to eat');
});

test('my week on the right: a game not played this week reads «—», not «0»', () => {
  assert.match(gameItem('mice', { rec: { top: [], me: null } }), /<span class="pts"><b class="none">—<\/b><\/span><span class="chev"/);
  assert.match(gameItem('mice', { rec: five, best: 0 }), /<b class="none">—<\/b>/);
  assert.doesNotMatch(gameItem('mice', { rec: five, best: 0 }), /<b>0<\/b>/);
  assert.match(gameItem('mice', { rec: five, best: 1 }), /<span class="pts"><b>1<\/b><\/span>/);
});

test('«· всё в зачёт» in green under the name where my points go to the chat whole; elsewhere nothing', () => {
  const whole = gameItem('power', { rec: five, whole: true });
  assert.match(whole, /<span class="go"><span class="game-stat">💪 сила<\/span><span class="gi-free">· всё в зачёт<\/span><\/span>/);
  assert.doesNotMatch(gameItem('power', { rec: five }), /gi-free|в зачёт/);
  for (const s of ['m', 'f'].map((sex) => g(sex, whole))) assert.doesNotMatch(s, /[{}|]/);
});
