// «Котики в ряд»: the board of public/match3.js played in node — rows, figures, the five bombs, the ball of yarn, cascades,
// the shuffle, the seed, and the points of a minute of play (what GAMES.match3.par and max are chosen from).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  COLS, ROWS, N, GINGER, GREY, BLACK, WHITE, SIAMESE, YARN, BLAST, PAINT, CAT_PTS, rowPoints,
  newBoard, boardFrom, boardRows, clone, findMatches, findMoves, findMove, isMove, play, shuffle, bombArea, nearestOthers,
} from '../public/match3.js';
import { GAMES } from '../public/shared.js';

const at = (r, c) => r * COLS + c;
// Every cat differs from its four neighbours and no swap makes a row: (col + 2·row) mod 5 over «o g k w s».
const CALM = Array.from({ length: ROWS }, (_, r) => Array.from({ length: COLS }, (_, c) => 'ogkws'[(c + 2 * r) % 5]).join(''));
/** CALM with some cells changed: { 'r,c': letter } (see boardFrom). The fixture must have no rows of its own. */
function board(changes = {}, seed = 7) {
  const rows = CALM.map((s) => s.split(''));
  for (const [rc, ch] of Object.entries(changes)) { const [r, c] = rc.split(',').map(Number); rows[r][c] = ch; }
  const b = boardFrom(rows.map((x) => x.join('')), seed);
  assert.deepEqual(findMatches(b), [], 'the fixture has no rows of its own');
  return b;
}
const furCount = (b, f) => b.cells.filter((x) => x && x.k !== 'yarn' && x.c === f).length;
/** After every move: full, no rows, a move left. */
function settled(b) {
  assert.equal(b.cells.filter(Boolean).length, N);
  assert.deepEqual(findMatches(b), [], 'no rows left');
  assert.ok(findMove(b), 'a move left');
}
const swapped = (b, a, c) => { const t = clone(b); [t.cells[a], t.cells[c]] = [t.cells[c], t.cells[a]]; return t; };

test('a new board: full, no rows, at least one move', () => {
  assert.deepEqual([COLS, ROWS], [7, 8]);
  for (let seed = 1; seed <= 300; seed++) {
    const b = newBoard(seed);
    settled(b);
    assert.ok(b.cells.every((x) => x.k === 'cat' && x.c >= 0 && x.c < 5));
  }
});

test('only neighbours swap; the calm pattern has no move at all', () => {
  const b = board();
  assert.deepEqual(findMoves(b), []);
  assert.equal(findMove(b), null);
  assert.equal(isMove(newBoard(3), at(0, 6), at(1, 0)), false, 'the end of a row and the start of the next are not neighbours');
  assert.equal(play(b, at(3, 3), at(3, 5)), null, 'two apart');
  assert.equal(play(b, at(3, 3), at(4, 4)), null, 'diagonal');
});

test('rows of three across and down; four and five; an L and a T are one figure each', () => {
  const across = boardFrom(['oooksgw', ...CALM.slice(1)]);
  assert.deepEqual(findMatches(across).map((m) => [m.c, m.cells, m.kind]), [[GINGER, [0, 1, 2], null]]);
  const down = boardFrom(['kgkwsog', 'kwsogkw', 'kogkwso', ...CALM.slice(3)]);
  assert.deepEqual(findMatches(down).map((m) => [m.c, m.cells, m.kind]), [[BLACK, [at(0, 0), at(1, 0), at(2, 0)], null]]);
  assert.equal(findMatches(boardFrom(['ggggksw', ...CALM.slice(1)]))[0].kind, 'bomb');
  assert.equal(findMatches(boardFrom(['wwwwwko', ...CALM.slice(1)]))[0].kind, 'yarn');
  // an L: three across and three down from its end; a T: three down from the middle of three across
  const [l] = findMatches(boardFrom(['sssgkwo', 'sgkwoso', 'sowkgsw', ...CALM.slice(3)]));
  assert.deepEqual([l.c, l.cells, l.cross, l.kind], [SIAMESE, [0, 1, 2, 7, 14], 0, 'yarn']);
  const [t] = findMatches(boardFrom(['ksssgow', 'gwsogkw', 'okswgos', ...CALM.slice(3)]));
  assert.deepEqual([t.c, t.cells, t.cross, t.kind], [SIAMESE, [1, 2, 3, 9, 16], 2, 'yarn']);
  // two rows of one fur that do not touch stay two figures
  assert.equal(findMatches(boardFrom(['oookwsg', CALM[1], 'gksooow', ...CALM.slice(3)])).length, 2);
});

test('four in a line leaves a bomb of its fur where the cat was moved to', () => {
  const b = board({ '7,0': 'k', '7,1': 'k', '7,3': 'k', '6,2': 'k' }); // row 7: k k _ k, a black cat above the gap
  const r = play(b, at(6, 2), at(7, 2));
  const [w] = r.waves;
  assert.deepEqual(w.pops.map((p) => [p.c, p.cells, p.kind, p.pts]), [[BLACK, [at(7, 0), at(7, 1), at(7, 2), at(7, 3)], 'bomb', rowPoints(4)]]);
  assert.deepEqual(w.created.map((x) => [x.i, x.k, x.c]), [[at(7, 2), 'bomb', BLACK]]);
  assert.deepEqual([b.cells[at(7, 2)].k, b.cells[at(7, 2)].c], ['bomb', BLACK], 'nothing was cleared under it');
  assert.equal(r.points, r.waves.reduce((s, x) => s + x.points, 0));
  assert.deepEqual([rowPoints(3), rowPoints(4), rowPoints(5), rowPoints(3, 2)], [12, 20, 28, 24]);
  settled(b);
});

test('five in a line, an L or a T leave a ball of yarn (no fur) where the cat was moved to', () => {
  const five = board({ '7,0': 'k', '7,1': 'k', '7,3': 'k', '7,4': 'k', '6,2': 'k' });
  const r5 = play(five, at(6, 2), at(7, 2));
  assert.deepEqual(r5.waves[0].created.map((x) => [x.i, x.k, x.c]), [[at(7, 2), 'yarn', YARN]]);
  assert.equal(r5.waves[0].pops[0].pts, rowPoints(5));
  // an L: its corner cat comes from the left
  const L = board({ '7,0': 'k', '7,2': 'k', '5,1': 'k', '6,1': 'k' });
  const rl = play(L, at(7, 0), at(7, 1));
  assert.deepEqual(rl.waves[0].pops[0].cells, [at(5, 1), at(6, 1), at(7, 1), at(7, 2), at(7, 3)]);
  assert.deepEqual(rl.waves[0].created.map((x) => [x.i, x.k]), [[at(7, 1), 'yarn']]);
  // a T upside down: its crossing cat comes from below
  const T = board({ '3,1': 'o', '4,1': 'k', '5,1': 'k', '6,2': 'k', '7,1': 'k' });
  const rt = play(T, at(7, 1), at(6, 1));
  assert.deepEqual(rt.waves[0].pops[0].cells, [at(4, 1), at(5, 1), at(6, 0), at(6, 1), at(6, 2)]);
  assert.deepEqual(rt.waves[0].created.map((x) => [x.i, x.k]), [[at(6, 1), 'yarn']]);
  assert.equal(T.cells[at(6, 1)].k, 'yarn', 'the cat that went down holds it up');
});

test('a swap that makes no row is taken back: the board does not change', () => {
  const b = newBoard(11);
  const before = boardRows(b);
  const moves = new Set(findMoves(b).map(String));
  let tried = 0;
  for (let i = 0; i < N - 1; i++) {
    if (i % COLS === COLS - 1 || moves.has(String([i, i + 1]))) continue;
    assert.equal(play(b, i, i + 1), null);
    tried++;
  }
  assert.ok(tried > 10);
  assert.deepEqual(boardRows(b), before);
});

test('each fur blows up its own way: the row, the column, 3×3, both diagonals', () => {
  assert.deepEqual(BLAST, ['row', 'col', 'square', 'paint', 'diag']);
  assert.deepEqual(bombArea(at(3, 3), GINGER), [21, 22, 23, 24, 25, 26, 27]);
  assert.deepEqual(bombArea(at(3, 3), GREY), [3, 10, 17, 24, 31, 38, 45, 52]);
  assert.deepEqual(bombArea(at(3, 3), BLACK), [16, 17, 18, 23, 24, 25, 30, 31, 32]);
  assert.deepEqual(bombArea(at(0, 0), BLACK), [0, 1, 7, 8], 'in a corner: what is on the board');
  assert.deepEqual(bombArea(at(3, 3), SIAMESE), [0, 6, 8, 12, 16, 18, 24, 30, 32, 36, 40, 42, 48], '✖ through the bomb');
  assert.deepEqual(bombArea(at(3, 3), WHITE), [at(3, 3)], 'white clears only itself: it repaints');
  // a bomb of fur f at (7,2), a cat of f at (7,0), one more of f comes down into (7,1)
  const fixtures = {
    [GINGER]: { '7,0': 'o', '7,1': 'w', '7,2': 'O', '6,1': 'o' },
    [GREY]: { '7,0': 'g', '7,2': 'G', '6,1': 'g' },
    [BLACK]: { '7,0': 'k', '7,2': 'K', '6,1': 'k', '7,3': 'w' },
    [SIAMESE]: { '7,0': 's', '7,2': 'S', '6,1': 's' },
  };
  for (const [f, fx] of Object.entries(fixtures).map(([f, fx]) => [Number(f), fx])) {
    const b = board(fx);
    const r = play(b, at(6, 1), at(7, 1));
    const [w] = r.waves;
    assert.deepEqual(w.blasts.map((x) => [x.kind, x.i, x.c]), [[BLAST[f], at(7, 2), f]]);
    assert.deepEqual(w.pops.map((p) => p.cells), [[at(7, 0), at(7, 1), at(7, 2)]], BLAST[f]);
    const gone = w.cleared.map((x) => x.i);
    assert.deepEqual(gone, [...new Set([at(7, 0), at(7, 1), at(7, 2), ...bombArea(at(7, 2), f)])].sort((x, y) => x - y), BLAST[f]);
    assert.equal(w.blasts[0].n, gone.length - 3, 'the blast counts the cats outside the row');
    assert.equal(w.points, rowPoints(3) + w.blasts[0].n * CAT_PTS);
    settled(b);
  }
});

test('a white bomb repaints the six nearest cats of other furs, and their rows go off by themselves', () => {
  const b = board({ '7,0': 'w', '7,2': 'W' }); // (6,1) is white already, (7,1) is not
  const probe = swapped(b, at(6, 1), at(7, 1));
  for (const i of [at(7, 0), at(7, 1), at(7, 2)]) probe.cells[i] = null;
  const nearest = nearestOthers(probe, at(7, 2));
  assert.deepEqual(nearest, [at(6, 2), at(7, 3), at(6, 1), at(6, 3), at(5, 2), at(5, 1)], 'by distance; (7,4) is white already');
  const r = play(b, at(6, 1), at(7, 1));
  const [w] = r.waves;
  assert.deepEqual(w.blasts.map((x) => x.kind), ['paint']);
  assert.equal(w.painted.length, PAINT);
  assert.deepEqual(w.painted.map((p) => p.i), nearest);
  assert.ok(w.painted.every((p) => p.from !== WHITE && p.by === at(7, 2)));
  assert.ok(r.waves.length >= 2, 'the white cats meet in rows: the cascade goes on');
  assert.equal(r.waves[1].pops[0].c, WHITE);
  assert.equal(r.waves[1].k, 2);
  settled(b);
});

test('a bomb caught in a blast goes off too; a ball caught in one rolls away with the commonest fur', () => {
  const b = board({ '7,0': 'o', '7,1': 'w', '7,2': 'O', '6,1': 'o', '7,5': 'G' });
  const r = play(b, at(6, 1), at(7, 1));
  assert.deepEqual(r.waves[0].blasts.map((x) => [x.kind, x.i]), [['row', at(7, 2)], ['col', at(7, 5)]]);
  const gone = new Set(r.waves[0].cleared.map((x) => x.i));
  for (const j of [...bombArea(at(7, 2), GINGER), ...bombArea(at(7, 5), GREY)]) assert.ok(gone.has(j));
  settled(b);

  const y = board({ '7,0': 'o', '7,1': 'w', '7,2': 'O', '6,1': 'o', '7,5': '*' });
  const after = swapped(y, at(6, 1), at(7, 1));
  const left = [0, 1, 2, 3, 4].map((f) => after.cells.slice(0, at(7, 0)).filter((x) => x.c === f).length); // the row is gone
  const commonest = left.indexOf(Math.max(...left));
  const ry = play(y, at(6, 1), at(7, 1));
  const [row, ball] = ry.waves[0].blasts;
  assert.deepEqual([row.kind, ball.kind, ball.i, ball.c], ['row', 'yarn', at(7, 5), commonest]);
  assert.equal(ball.n, left[commonest]);
  settled(y);
});

test('a ball of yarn with a cat takes every cat of that fur', () => {
  const b = board({ '7,3': '*' });
  const f = b.cells[at(7, 4)].c;
  const all = furCount(b, f);
  const r = play(b, at(7, 3), at(7, 4));
  const [w] = r.waves;
  assert.equal(r.combo, 'yarn');
  assert.deepEqual(w.blasts.map((x) => [x.kind, x.c]), [['yarn', f]]);
  assert.equal(w.cleared.length, all + 1, 'every cat of the fur and the ball itself');
  assert.ok(w.cleared.every((x) => x.c === f || x.k === 'yarn'));
  assert.equal(w.points, (all + 1) * CAT_PTS);
  settled(b);
});

test('a ball of yarn with a bomb turns its fur into such bombs and sets them all off', () => {
  const b = board({ '7,3': '*', '7,4': 'O' });
  const ginger = furCount(b, GINGER);
  const r = play(b, at(7, 3), at(7, 4));
  const [w] = r.waves;
  assert.equal(r.combo, 'yarn-bomb');
  assert.equal(w.converted.length, ginger - 1, 'every plain ginger cat became a bomb');
  assert.equal(w.blasts.filter((x) => x.kind === 'row').length, ginger, 'and every one went off');
  const gone = new Set(w.cleared.map((x) => x.i));
  for (const x of w.converted) for (const j of bombArea(x.i, GINGER)) assert.ok(gone.has(j));
  settled(b);
  // with a white bomb every white cat repaints: the board turns white and the next wave is big
  const wb = board({ '7,3': '*', '7,4': 'W' });
  const rw = play(wb, at(7, 3), at(7, 4));
  assert.ok(rw.waves[0].painted.length > 20);
  assert.ok(rw.waves.length >= 2 && rw.waves[1].points > rw.waves[0].points);
  settled(wb);
});

test('two balls of yarn clear the whole board; two bombs both go off', () => {
  const b = board({ '4,3': '*', '4,4': '*' });
  const r = play(b, at(4, 3), at(4, 4));
  assert.equal(r.combo, 'yarns');
  assert.equal(r.waves[0].cleared.length, N);
  assert.equal(r.waves[0].points, N * CAT_PTS);
  assert.equal(r.waves[0].spawns.length, N, 'a whole new board drops in');
  settled(b);
  const bb = board({ '4,3': 'O', '4,4': 'G' });
  assert.equal(isMove(bb, at(4, 3), at(4, 4)), true, 'two bombs are always a move');
  const r2 = play(bb, at(4, 3), at(4, 4));
  assert.equal(r2.combo, 'bombs');
  assert.deepEqual(r2.waves[0].blasts.filter((x) => x.kind !== 'bombs').map((x) => [x.kind, x.i]), [['row', at(4, 4)], ['col', at(4, 3)]],
    'after the swap the ginger one is on the right');
  const gone = new Set(r2.waves[0].cleared.map((x) => x.i));
  for (const j of [...bombArea(at(4, 3), GREY), ...bombArea(at(4, 4), GINGER)]) assert.ok(gone.has(j));
  settled(bb);
  assert.equal(isMove(board({ '4,3': '*' }), at(4, 3), at(3, 3)), true, 'a ball with anything is a move');
});

test('a cascade wave counts ×2, the next ×3', () => {
  // column 3 rows 5..7 turn ginger; the grey cat that falls to (7,3) meets two greys on its right
  const b = board({ '5,3': 'o', '7,2': 'o', '7,4': 'g', '7,5': 'g' });
  const r = play(b, at(7, 2), at(7, 3));
  assert.deepEqual(r.waves.map((w) => w.k), r.waves.map((_, i) => i + 1));
  assert.deepEqual(r.waves[0].pops.map((p) => [p.c, p.cells, p.pts]), [[GINGER, [at(5, 3), at(6, 3), at(7, 3)], rowPoints(3, 1)]]);
  assert.deepEqual(r.waves[1].pops.map((p) => [p.c, p.cells, p.pts]), [[GREY, [at(7, 3), at(7, 4), at(7, 5)], rowPoints(3, 2)]]);
  settled(b);
  // every wave of many games: rows by rowPoints(n, k), blasts CAT_PTS × k a cat; a cascade of three is seen
  let deep = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const g = newBoard(seed);
    for (let m = 0; m < 15; m++) {
      const mv = findMoves(g);
      const res = play(g, ...mv[(seed + m) % mv.length]);
      if (res.waves.length >= 3) deep++;
      for (const w of res.waves) {
        for (const p of w.pops) assert.equal(p.pts, rowPoints(p.n, w.k));
        for (const x of w.blasts) assert.equal(x.pts, x.n * CAT_PTS * w.k);
        assert.equal(w.points, w.pops.reduce((s, p) => s + p.pts, 0) + w.blasts.reduce((s, x) => s + x.pts, 0));
      }
      settled(g);
    }
  }
  assert.ok(deep > 0);
});

test('no moves left: the board is shuffled — the same cats, no rows, a move', () => {
  const b = board();
  const ids = b.cells.map((x) => x.id).sort((x, y) => x - y);
  const furs = [0, 1, 2, 3, 4].map((f) => furCount(b, f));
  const moves = shuffle(b);
  settled(b);
  assert.deepEqual(b.cells.map((x) => x.id).sort((x, y) => x - y), ids);
  assert.deepEqual([0, 1, 2, 3, 4].map((f) => furCount(b, f)), furs);
  assert.equal(moves.length, N);
  assert.ok(moves.some((m) => m.from !== m.to));
  assert.ok(moves.every((m) => b.cells[m.to].id === m.id));
  // specials keep what they are
  const s = board({ '0,0': 'O', '3,3': '*' });
  shuffle(s);
  settled(s);
  assert.deepEqual([s.cells.filter((x) => x.k === 'bomb').length, s.cells.filter((x) => x.k === 'yarn').length], [1, 1]);
});

test('the same seed, the same game', () => {
  const run = (seed) => {
    const b = newBoard(seed);
    const log = [boardRows(b).join('/')];
    for (let m = 0; m < 20; m++) {
      const mv = findMoves(b);
      log.push(play(b, ...mv[m % mv.length]).points, boardRows(b).join('/'));
    }
    return log;
  };
  assert.deepEqual(run(2026), run(2026));
  assert.notDeepEqual(run(2026), run(2027));
});

// ---- a minute of play. A move every ~2.5 s is 24 moves. «random» takes any move; «greedy» looks one wave ahead (it
// cannot see what drops in) and likes bombs and balls of yarn.
function bot(seed, kind, moves = 24) {
  const b = newBoard(seed);
  let s = seed * 7 + 1;
  const rnd = () => { s = (s * 1103515245 + 12345) >>> 0; return s / 2 ** 32; };
  const value = ([a, c]) => {
    const [w] = play(clone(b), a, c).waves;
    return w.points + w.created.reduce((v, x) => v + (x.k === 'yarn' ? 12 : 4.5) * CAT_PTS, 0);
  };
  let score = 0;
  for (let m = 0; m < moves; m++) {
    const all = findMoves(b);
    let mv = all[Math.floor(rnd() * all.length)];
    if (kind === 'greedy') { const v = all.map(value); mv = all[v.indexOf(Math.max(...v))]; }
    score += play(b, ...mv).points;
  }
  return score;
}
const stats = (xs) => { const s = [...xs].sort((a, b) => a - b); return { avg: Math.round(s.reduce((a, b) => a + b, 0) / s.length), p50: s[s.length >> 1], max: s.at(-1) }; };

test('a minute of play: an average game 400–900, a strong one 1000–1500+; par and max are chosen from that', (t) => {
  const seeds = Array.from({ length: 80 }, (_, i) => 100 + i);
  const random = stats(seeds.map((s) => bot(s, 'random')));
  const greedy = stats(seeds.map((s) => bot(s, 'greedy')));
  const fast = stats(seeds.slice(0, 30).map((s) => bot(s, 'greedy', 45))); // a strong player twice as fast as the bot
  t.diagnostic(`24 moves: random ${JSON.stringify(random)}, greedy ${JSON.stringify(greedy)}; greedy, 45 moves ${JSON.stringify(fast)}`);
  assert.ok(random.avg >= 400 && random.avg <= 900, `random ${random.avg}`);
  assert.ok(greedy.avg >= 1000 && greedy.avg <= 2000, `greedy ${greedy.avg}`);
  const def = GAMES.match3;
  assert.ok(def.par > random.p50 && def.par < greedy.p50, 'par: an average game gets most of the gain, a strong one all of it');
  assert.ok(def.max >= 1.6 * greedy.max, `max ${def.max} far above the best greedy minute (${greedy.max})`);
  assert.ok(def.max > fast.max, `and above the best of 45 moves (${fast.max})`);
});

test('GAMES.match3: first in the list, a minute long, the rules card says what the code does', () => {
  const def = GAMES.match3;
  assert.equal(Object.keys(GAMES)[0], 'match3');
  assert.deepEqual([def.name, def.emoji, def.stat, def.day, def.minSec], ['Котики в ряд', '💎', 'strength', 0, 45]);
  assert.deepEqual(def.rules, [['3 в ряд', `+${rowPoints(3)}`], ['4', '💣'], ['5', '🧶']]);
  assert.equal(def.how, 'Меняй соседних котиков местами');
  const src = fs.readFileSync(new URL('../public/games.js', import.meta.url), 'utf8');
  const at0 = src.indexOf('function match3Game(');
  assert.ok(at0 > 0);
  const body = src.slice(at0, src.indexOf('\n}\n', at0));
  assert.match(body, /const DURATION = 60\b/);
  assert.match(src, /match3: match3Game/);
});
