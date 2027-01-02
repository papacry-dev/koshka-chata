// «🧪 Лаборатория»: new mini-games the author plays before players see them (the owner, 1.01: «предложи, я поиграю, опробую,
// будем дорабатывать и включать потом»). Only the author (ADMIN_IDS, /api/me admin) sees its card in «Игры». A game runs in the
// usual shell (runGame: the countdown, the sounds, the cat) with no server, rewards or records; its best stays in this browser.
// A game is public/lab/<id>.js: def { name, emoji, desc, rules: [[icon, text]] (up to 3), how, par }, sfx [names in public/sfx/],
// play(g) → { preview(), start() } (g as for the games in games.js, with g.kit to draw with). test/game-lab.test.js checks each.
export const LAB_GAMES = [
  { id: 'tetris', load: () => import('./lab/tetris.js') }, // «Котопад»: кошачий тетрис
  { id: 'blocks', load: () => import('./lab/blocks.js') }, // «Котики на пледе»: блок-пазл 8×8
  { id: 'snake', load: () => import('./lab/snake.js') }, // «Кошачий паровозик»: змейка из котят, 4 комнаты
  { id: 'yarn', load: () => import('./lab/yarn.js') }, // «Клубочки»: нитки от клубка к клубку, плед без пустых клеток
];
