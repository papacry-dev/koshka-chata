import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { weekKey } from '../src/config.js';
import { catCardSVG, cardGIF, cardText, gameBadgeSVG, SIZE } from '../src/share-card.js';
import { GAMES } from '../public/shared.js';
import { petView } from '../src/scene.js';

// «Похвастаться» and the exhibition's two calls used to send a bare link, and Telegram drew its big preview under it
// («Кошка чата / Cat»). Now the bot prepares a card like the box of «Позвать»: the cat, one line, one button.

const links = { chatLink: 'https://t.me/cat_bot/pet?startapp=g500', gamesLink: 'https://t.me/cat_bot/pet?startapp=g500-games', homeLink: 'https://t.me/cat_bot/pet' };
const tom = { name: 'Барсик', gender: 'm' }, she = { name: 'Мурка', gender: 'f' };

test('the brag card: the score, the game, the chat and its place; a pair keeps its names at home', () => {
  const brag = { game: 'match3', score: 252, chatRank: 7, chats: 7, league: 'groups' };
  const c = cardText('brag', { pet: tom, title: 'Офис', brag, ...links });
  assert.equal(c.caption, '💎 252 очка в игре «Котики в ряд» за чат «Офис»! Побьёшь? 😏', 'the last place is no boast');
  assert.equal(cardText('brag', { pet: tom, title: 'Офис', brag: { ...brag, chatRank: 6 }, ...links }).caption,
    '💎 252 очка в игре «Котики в ряд» за чат «Офис»! Мы на 6-м месте из 7. Побьёшь? 😏');
  // idea 28: the group's friends are in the group, the button opens its «Игры»
  assert.deepEqual(c.button, { text: '🎮 Сыграть', url: links.gamesLink });
  const pair = cardText('brag', { pet: she, title: 'Аня 💞 Дима', brag: { ...brag, chatRank: 2, chats: 6, league: 'pairs' }, ...links });
  assert.equal(pair.caption, '💎 252 очка в игре «Котики в ряд»! Мы на 2-м месте из 6 пар. Побьёшь? 😏');
  // a pair's friends have no place in its home («Это чужой котёнок на двоих»): their own cats
  assert.deepEqual(pair.button, { text: '🎮 Сыграть у себя', url: links.homeLink });
});

test('the server gives the brag card the home\'s «Игры» and one\'s own cats', () => {
  const server = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(server, /chatLink: appLink\(c\), gamesLink: appLink\(c, 'games'\), homeLink: appLink\(null\)/);
});

test('the exhibition: «Зайди погладить» by the cat\'s gender, «Пригласить» opens the game for a new chat', () => {
  assert.equal(cardText('care', { pet: tom, ...links }).caption, '🐈 Барсик на выставке! Зайди его погладить: чем больше нас, тем больше очков');
  assert.equal(cardText('care', { pet: she, ...links }).caption, '🐈 Мурка на выставке! Зайди её погладить: чем больше нас, тем больше очков');
  assert.deepEqual(cardText('care', { pet: she, ...links }).button, { text: '🤲 Погладить', url: links.chatLink });
  assert.deepEqual(cardText('fair', { pet: she, ...links }), { caption: '🐈 Заведи кошку своему чату и приходи на кошачью выставку!', button: { text: '🐈 Завести кошку', url: links.homeLink } });
  assert.equal(cardText('other', { pet: she, ...links }), null);
});

test('the brag numbers come from the game: no higher than the week\'s best, the chat\'s place now', () => {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {} });
  const add = (chat, user, best) => game.db.prepare('INSERT INTO game_scores (week, chat_id, user_id, game, best, plays) VALUES (?, ?, ?, ?, ?, 1)')
    .run(weekKey(), chat, user, 'catch', best);
  for (const c of [-100500, -100600]) game.upsertChat(c, `Чат ${c}`);
  add(-100500, 1, 300); add(-100600, 2, 900);
  assert.deepEqual(game.bragFor(-100500, 1, 'catch', 250), { game: 'catch', score: 250, league: 'groups', chatRank: 2, chats: 2 });
  assert.equal(game.bragFor(-100500, 1, 'catch', 99999).score, 300, 'a claim above the best becomes the best');
  assert.equal(game.bragFor(-100500, 1, 'catch', 'abc').score, 300);
  assert.throws(() => game.bragFor(-100500, 1, 'mice', 10), /Сначала сыграй/);
  assert.throws(() => game.bragFor(-100500, 1, 'nope', 10), /Нет такой игры/);
});

test('the picture: the cat on the box card\'s square; a kitten not adopted yet shows its box', async (t) => {
  const pet = petView({ status: 'alive', stage: 3, mood: 80, hunger: 80, health: 100, clean: 100, look: {}, equipped: {} });
  const svg = catCardSVG(pet);
  assert.match(svg, new RegExp(`^<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}"`));
  assert.match(svg, /<svg x="\d+" y="\d+" width="\d+" height="\d+"/, 'the sticker\'s cat sits inside');
  const gif = await cardGIF(pet);
  if (!gif) return t.skip('no renderer here (@resvg/resvg-js is optional)');
  assert.equal(gif.subarray(0, 6).toString(), 'GIF89a');
  assert.equal((await cardGIF({ ...pet, status: 'egg' })).subarray(0, 6).toString(), 'GIF89a');
});

test('the app sends the three as cards and keeps the link only for old Telegram', () => {
  const src = readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(src, /shareFair: \(\) => shareCard\('fair'/);
  assert.match(src, /shareCare: \(\) => shareCard\('care'/);
  assert.match(src, /shareCard\('brag', \{ game, score: r\.score \}/);
  assert.match(src, /api\('\/api\/share\/card'/);
});

test('«Похвастаться» shows the game it boasts of: a badge with that game\'s prop in the corner, for every game', async (t) => {
  const pet = petView({ status: 'alive', stage: 3, mood: 80, hunger: 80, health: 100, clean: 100, look: {}, equipped: {} });
  for (const game of Object.keys(GAMES)) {
    const badge = gameBadgeSVG(game);
    assert.ok(badge && badge.includes('<circle') && /<svg x="[\d.-]+" y="[\d.-]+" width="[\d.]+" height="[\d.]+" viewBox=/.test(badge), game);
    assert.ok(catCardSVG(pet, { game }).includes(badge), `${game}: the badge is on the card`);
  }
  assert.equal(gameBadgeSVG('nope'), null);
  assert.ok(!catCardSVG(pet).includes('#ffc9a3'), 'the exhibition\'s cards have no badge');
  const egg = catCardSVG({ ...pet, status: 'egg' }, { game: 'match3' });
  assert.ok(egg.includes(gameBadgeSVG('match3')) && egg.includes('<svg x="-22"'), 'a kitten in its box boasts too');
  const gif = await cardGIF({ ...pet, status: 'egg' }, { game: 'catch' });
  if (!gif) return t.skip('no renderer here (@resvg/resvg-js is optional)');
  assert.equal(gif.subarray(0, 6).toString(), 'GIF89a');
});

test('the server puts the game of the boast on the card', () => {
  const src = readFileSync(new URL('../server.js', import.meta.url), 'utf8');
  assert.match(src, /cardGIF\(petView\(pet\), \{ pair: game\.isPair\(c\), game: kind === 'brag' \? String\(body\.game\) : null \}\)/);
});
