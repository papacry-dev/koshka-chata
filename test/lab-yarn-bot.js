// «Клубочки»: a player at a human pace, for test/lab-yarn.test.js (what the clock, the points and def.par are chosen from).
// It pulls every thread through the board's rules (grab, pull, release) cell by cell, along the board's own answer, and
// counts the seconds a person would spend: a look at the board first, a think before each thread (longer on a bigger board,
// shorter for a short thread), the pull itself cell by cell; now and then a thread pulled the wrong way first and let go.
import * as Y from '../public/lab/yarn-board.js';

/** Paces in seconds: look (the first look at a board), think (before a thread on a 5×5), cell (a cell of the pull), miss
 *  (how often a thread goes the wrong way first). */
export const PACES = {
  weak: { look: 3, think: 3.2, cell: 0.2, miss: 0.35 },
  medium: { look: 2, think: 1.9, cell: 0.14, miss: 0.18 },
  strong: { look: 1.2, think: 1.0, cell: 0.1, miss: 0.07 },
};

/** Pull thread k of the board along its answer; a miss first pulls a few cells astray (own rules: may cut, then goes back). */
function pullThread(b, k, rand, pace, astray) {
  const sol = b.sol[k];
  let sec = 0;
  const d = Y.grab(b, sol[0]);
  if (astray) { // a few cells the wrong way, then let go and start again
    let head = sol[0], steps = 0;
    for (let s = 0; s < 3; s++) {
      const nb = Y.around(b.n, head).filter((i) => b.endAt[i] < 0 && !d.path.includes(i) && !sol.includes(i));
      if (!nb.length) break;
      head = nb[Math.floor(rand() * nb.length)];
      if (Y.step(b, d, head).type === 'blocked') break;
      steps++;
    }
    Y.release(b, d);
    sec += steps * pace.cell + pace.think * 0.8;
    return sec + pullThread(b, k, rand, pace, false);
  }
  for (const i of sol.slice(1)) Y.pull(b, d, i);
  const r = Y.release(b, d);
  return sec + (sol.length - 1) * pace.cell + (r.joined.includes(k) ? 0 : 1);
}

/** One board as a person: its seconds. Short threads first (as people do). */
export function solveBoard(b, rand, pace) {
  const hard = (b.n / 5) ** 1.6;
  let sec = pace.look * hard;
  const order = b.sol.map((s, k) => [s.length, k]).sort((x, y) => x[0] - y[0]).map(([, k]) => k);
  const done = [];
  for (const k of order) {
    sec += pace.think * hard * (0.6 + Math.min(1, b.sol[k].length / 10));
    sec += pullThread(b, k, rand, pace, rand() < pace.miss);
    done.push(k);
    // a thread the miss went over is cut: it is pulled again (a short think, the cells again)
    for (const j of done) if (!Y.joined(b, j)) sec += pace.think * 0.5 + pullThread(b, j, rand, pace, false);
  }
  if (!Y.solved(b)) throw new Error('the bot did not solve the board');
  return sec;
}

/** A whole round on the clock: { score, boards, sec (played), sizes: [n…] }. A board not solved when time is up gives nothing. */
export function playRound(seed, paceName) {
  const pace = PACES[paceName], R = Y.newRound(seed), rand = Y.rng(seed ^ 0x5bd1e995);
  let t = 0;
  for (;;) {
    const need = solveBoard(R.board, rand, pace);
    if (t + need > Y.START_SEC + R.seconds) { t = Y.START_SEC + R.seconds; break; }
    t += need;
    Y.finishBoard(R, need);
  }
  return { score: R.score, boards: R.k, sec: t, sizes: R.log.map((x) => x.n), log: R.log };
}
