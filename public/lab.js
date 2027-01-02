// «🧪 Лаборатория»: new mini-games the author plays before players see them (the owner, 1.01: «предложи, я поиграю, опробую,
// будем дорабатывать и включать потом»). Only the author (ADMIN_IDS, /api/me admin) sees its card in «Игры»; with no game in
// it the card hides. A game runs in the usual shell (runGame: the countdown, the sounds, the cat) with no server, rewards or
// records; its best stays in this browser. A game is a module: def { name, emoji, desc, rules: [[icon, text]] (up to 3), how,
// par }, sfx [names in public/sfx/], play(g) → { preview(), start() } (g as for the games in games.js, with g.kit to draw
// with). test/game-lab.test.js checks each. Opened to players, it leaves the list for GAMES and games.js GAME_MODULES
// (2.01: «Котопад», «Котики на пледе», «Кошачий паровозик», public/play/).
export const LAB_GAMES = [];
