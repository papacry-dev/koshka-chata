// The score in a game's corner shows the game's own icon (designer, 1.01, idea 30): ⭐ is Telegram's stars and the level
// («⭐ уровень 2!»), 💪 the cat's strength («+1.4 💪 силы» after the game). «Лазер» 🔴 and «Мыши» 🐭 already did so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GAMES, PLAY_GAMES } from '../public/shared.js';
import { GAME_MODULES } from '../public/games.js';

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
/** The first thing of every text put into the score's corner: `g.hudL.textContent = \`💎 ${…}` → '💎'. */
const icons = (src) => [...src.matchAll(/hudL\.textContent = [`'](\S+) /g)].map((m) => m[1]);

test('a game of its own module shows its own emoji in the corner', () => {
  for (const [k, f] of Object.entries(GAME_MODULES)) {
    const got = icons(read(f.slice(2)));
    assert.ok(got.length >= 2, `${k}: the preview and the play`);
    for (const i of got) assert.equal(i, GAMES[k].emoji, k);
  }
});

test('the games of games.js: their own emoji, never ⭐ nor 💪', () => {
  const got = icons(read('games.js'));
  for (const i of got) assert.ok(!['⭐', '💪'].includes(i), i);
  for (const k of ['match3', 'catch', 'laser']) assert.ok(got.includes(GAMES[k].emoji), `${k}: ${GAMES[k].emoji}`);
  for (const k of Object.keys(PLAY_GAMES)) assert.ok(k in GAME_MODULES || ['match3', 'catch', 'laser'].includes(k), `${k}: checked above`);
});
