// «Игры» says before a game that its points become purrs (designer 31.12, idea 19): «💗 1 очко = 1 мурр», a pair «= 2 мурр 💞»
// next to «🪙 монеты с 200 очков»; the result sheet of a pair says why it got twice the points: «+1 220 мурр · 💞×2».
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { openDb } from '../src/db.js';
import { Game } from '../src/game.js';
import { config } from '../src/config.js';
import { GAME_COIN_STEPS, PAIR_PURRS, g, purrRule } from '../public/shared.js';
import { rewardsLine, resultSheet } from '../public/games.js';

/** What the player reads: no tags, any run of spaces (a no-break one too) is one space. */
const seen = (html) => html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

test('the rule in words: a point is a purr, in a pair PAIR_PURRS of them', () => {
  assert.equal(purrRule(false), '1 очко = 1 мурр');
  assert.equal(purrRule(true), `1 очко = ${PAIR_PURRS} мурр 💞`);
  assert.equal(purrRule(true), '1 очко = 2 мурр 💞');
});

test('under «Мои рекорды»: the purr rule next to the coins while games pay; none left: as before', () => {
  const group = rewardsLine(5);
  assert.match(seen(group), new RegExp(`с наградой ещё 5 из 6 💗 1 очко = 1 мурр 🪙 монеты с ${GAME_COIN_STEPS[0].score} очков`));
  const pair = rewardsLine(5, true);
  assert.match(seen(pair), /с наградой ещё 5 из 6 💗 1 очко = 2 мурр 💞 🪙 монеты с 200 очков/);
  // each of the two is one piece: on a narrow screen it moves to the next line whole, no emoji is left alone at a line's end
  assert.match(pair, /<span class="purr-rate">💗 1 очко = 2 мурр 💞<\/span>/);
  assert.match(pair, /<span class="coins-from">🪙 монеты с 200 очков<\/span>/);
  for (const over of [rewardsLine(0), rewardsLine(0, true)]) {
    assert.equal(seen(over), 'награды завтра 🏆 очки идут в турнир');
    assert.doesNotMatch(over, /мурр|монеты/);
  }
});

test('the two pieces of the line do not break inside', () => {
  const css = fs.readFileSync(new URL('../public/style.css', import.meta.url), 'utf8');
  const rule = (sel) => new RegExp(`(^|[}\\s])${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`).exec(css)?.[2] ?? '';
  assert.match(rule('.games-bonus .purr-rate'), /white-space: nowrap/);
  assert.match(rule('.games-bonus .coins-from'), /white-space: nowrap/);
});

test('«Игры» tells a pair its own rule', () => {
  const src = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');
  assert.match(src, /rewardsLine\(S\.state\.me\.limits\.games, inPair\(\)\)/);
});

/** A group (-1) and a pair, each with an adopted cat. */
function world(gender = 'f') {
  const game = new Game(openDb(':memory:'), { notify: () => {}, edit: () => {}, react: () => {}, remove: () => {} });
  game.upsertChat(-1, 'Чат');
  for (const id of [1, 2]) game.touchMember(-1, { id, first_name: `U${id}` });
  game.createPet(-1, 1, { name: 'Луна', gender });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(-1, 1 + i);
  const { chat: pair, invite } = game.createPair({ id: 11, first_name: 'U11' });
  game.joinPair(invite, { id: 12, first_name: 'U12' });
  game.createPet(pair, 11, { name: 'Пух', gender });
  for (let i = 0; i < config.hatchWarmers; i++) game.warmEgg(pair, 11 + i);
  return { game, pair };
}

test('the line promises what a game really gives, in a group and in a pair', () => {
  const { game, pair } = world();
  const play = (chat, user, score) => {
    const { sid } = game.startGame(chat, user, 'catch');
    game.db.prepare('UPDATE game_sessions SET started_at = ? WHERE sid = ?').run(Date.now() - 61e3, sid);
    return game.finishGame(user, sid, score);
  };
  const perPoint = (pairHome) => Number(/1 очко = (\d+) мурр/.exec(purrRule(pairHome))[1]);
  assert.equal(play(-1, 2, 450).rewards.purrs, 450 * perPoint(false));
  assert.equal(play(pair, 12, 610).rewards.purrs, 610 * perPoint(true));
});

const alive = { status: 'alive', traits: [] };
const done = (over) => ({ score: 610, best: 620, newRecord: false, rewards: { coins: 20, xp: 18, stat: 'agility', gain: 2.8, mood: 8, purrs: 610, next: 800 },
  chatRank: 1, chats: 4, chatWas: 1, chatGain: 0, ...over });

test('the result of a pair says why the purrs are twice the points; a group\'s stays as it was', () => {
  for (const gender of ['m', 'f']) {
    const pet = { ...alive, gender };
    const pair = g(gender, resultSheet(done({ league: 'pairs', rewards: { ...done().rewards, purrs: 1220 } }), 'catch', { left: 4, pet }));
    assert.match(pair, /<span class="purr">\+1\s220 мурр · 💞×2<\/span>/);
    const group = g(gender, resultSheet(done({ league: 'groups' }), 'catch', { left: 4, pet }));
    assert.match(group, /<span class="purr">\+610 мурр<\/span>/);
    assert.doesNotMatch(group, /×2|💞/);
    assert.doesNotMatch(g(gender, resultSheet(done({ league: 'pairs', rewards: null }), 'catch', { left: 0, pet })), /мурр|×2/, 'no reward: nothing to explain');
  }
});
