// «Одной лапкой»: the figures and the rules of public/play/line.js without the DOM, so test/line.test.js plays them in node.
// A figure is stars and the lines between them; the player draws it all in one stroke: from a star along a line to the next,
// every line exactly once. A figure is a walk over one of the cat pictures below (PICTURES: a cat's head, a fish, a paw…):
// the walk is its solution, so every figure can be done. A walk that ends where it began makes a figure with every star of an
// even number of lines (start anywhere); one that ends elsewhere leaves two stars with an odd number, and only from one of
// them the stroke goes through. The figures grow as a round goes on (linesFor), the pictures' lines that are not in the
// figure show as the faint rest of the constellation when it is done. Every random choice comes from a seed: the same seed,
// the same figures.

/** The clock: START_SEC at the start; the k-th figure done (0 the first) gives figSec(k) more: FIG_SEC for the first three,
 *  then a second less every three figures, never under FIG_SEC_MIN (the figures grow, so even a fast game ends). */
export const START_SEC = 60, FIG_SEC = 12, FIG_SEC_MIN = 4;
export const figSec = (k) => Math.max(FIG_SEC_MIN, FIG_SEC - Math.floor(k / 3));
/** A line passed LINE_PTS; a figure done with no step back and no restart doubles its lines' points (CLEAN_MULT). */
export const LINE_PTS = 10, CLEAN_MULT = 2;
/** Quick: done in under quickSec(lines) seconds, every second left QUICK_PTS. */
export const QUICK_PTS = 5;
export const quickSec = (lines) => Math.round(3 + lines * 1.2);
/** Lines of the k-th figure of a round (0 the first): 5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 14, 14, 15, 16, then 16 on. */
const SIZES = [5, 6, 7, 8, 9, 10, 11, 12, 12, 13, 14, 14, 15, 16];
export const linesFor = (k) => SIZES[Math.min(k, SIZES.length - 1)];
/** The first CIRCUITS figures end where they began: any star is a good start. Later most do not. */
export const CIRCUITS = 2;
/** How far apart the stars stay, and how far a line keeps from a star that is not its own (parts of the figure's box). */
export const MIN_GAP = 0.17, CLEAR = 0.075;
/** Lines crossing between stars (not at one) confuse: a figure has this many at most. */
export const MAX_CROSS = 3;

// ---- the pictures, on a 10×10 sheet (y down): points, the outline (what the picture is), more lines that may be in a figure
const P = (name, pts, outline, extra) => ({ name, pts, outline, extra });
export const PICTURES = [
  P('Кошачья мордочка',
    [[1.5, 0.5], [3.8, 2.8], [6.2, 2.8], [8.5, 0.5], [9.3, 5.2], [7, 8.8], [3, 8.8], [0.7, 5.2], [5, 5.6]],
    [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0]],
    [[1, 8], [2, 8], [8, 5], [8, 6], [7, 8], [8, 4], [1, 7], [2, 4], [6, 1], [5, 2], [0, 2], [3, 1]]),
  P('Рыбка',
    [[0.3, 1.8], [0.3, 8.2], [2.6, 5], [5.2, 1.6], [5.2, 8.4], [9.8, 5], [6.8, 5]],
    [[0, 2], [2, 1], [1, 0], [2, 3], [3, 5], [5, 4], [4, 2]],
    [[3, 4], [3, 6], [6, 4], [6, 5], [2, 6], [0, 3], [1, 4]]),
  P('Рыбья косточка',
    [[0.2, 2.4], [0.2, 7.6], [2, 5], [4.5, 5], [7, 5], [9.6, 5], [3.3, 1.8], [5.8, 1.8], [8.2, 2.6], [3.3, 8.2], [5.8, 8.2], [8.2, 7.4]],
    [[0, 2], [1, 2], [2, 3], [3, 4], [4, 5], [2, 6], [3, 7], [4, 8], [2, 9], [3, 10], [4, 11]],
    [[6, 7], [7, 8], [8, 5], [9, 10], [10, 11], [11, 5], [6, 3], [9, 3], [7, 4], [10, 4], [0, 1], [0, 6], [1, 9]]),
  P('Кошкин дом',
    [[5, 0.3], [1, 4], [9, 4], [1, 9.7], [9, 9.7], [5, 7], [5, 4]],
    [[0, 1], [0, 2], [1, 6], [6, 2], [1, 3], [2, 4], [3, 4]],
    [[1, 5], [2, 5], [3, 5], [4, 5], [6, 5], [0, 6]]),
  P('Клубок',
    [[5, 0.6], [8.8, 2.8], [8.8, 7.2], [5, 9.4], [1.2, 7.2], [1.2, 2.8], [5, 5], [9.8, 9.8]],
    [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 0], [2, 7]],
    [[0, 6], [1, 6], [2, 6], [3, 6], [4, 6], [5, 6], [0, 2], [2, 4], [4, 0], [1, 3], [3, 5], [5, 1], [3, 7]]),
  P('Лапка',
    [[2.4, 6], [5, 4.6], [7.6, 6], [7.1, 9.6], [2.9, 9.6], [0.6, 3.2], [3.4, 0.8], [6.6, 0.8], [9.4, 3.2]],
    [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [5, 0], [6, 1], [7, 1], [8, 2], [5, 6], [6, 7], [7, 8]],
    [[0, 2], [1, 3], [1, 4], [0, 3], [2, 4], [5, 1], [8, 1], [6, 0], [7, 2]]),
  P('Мышка',
    [[0.4, 6.6], [3, 3.6], [6.6, 3.6], [9, 6.6], [5, 8.8], [4.3, 0.8], [9.8, 1.4], [2.6, 8.6]],
    [[0, 1], [1, 2], [2, 3], [3, 4], [4, 7], [7, 0], [1, 5], [5, 2], [3, 6]],
    [[1, 4], [2, 4], [0, 2], [1, 3], [1, 7], [2, 6], [0, 4], [2, 7]]),
  P('Миска',
    [[0.2, 3.6], [5, 3.6], [9.8, 3.6], [8, 8.6], [2, 8.6], [5, 0.6], [5, 9.8], [2.3, 1.6], [7.7, 1.6]],
    [[0, 1], [1, 2], [2, 3], [3, 4], [4, 0], [7, 5], [5, 8], [4, 6], [6, 3]],
    [[1, 4], [1, 3], [5, 1], [0, 7], [8, 2], [7, 1], [8, 1], [1, 6]]),
  P('Бантик',
    [[5, 5], [0.4, 1.6], [0.4, 8.4], [9.6, 1.6], [9.6, 8.4], [3.4, 9.8], [6.6, 9.8], [2.2, 5], [7.8, 5]],
    [[0, 1], [1, 7], [7, 2], [2, 0], [0, 3], [3, 8], [8, 4], [4, 0], [0, 5], [0, 6]],
    [[7, 0], [8, 0], [1, 3], [2, 4], [5, 6], [2, 5], [4, 6]]),
  P('Звезда',
    [[5, 0.2], [9.8, 3.7], [8, 9.5], [2, 9.5], [0.2, 3.7], [6.15, 3.7], [6.85, 6.1], [5, 7.5], [3.15, 6.1], [3.85, 3.7], [5, 5.2]],
    [[0, 5], [5, 1], [1, 6], [6, 2], [2, 7], [7, 3], [3, 8], [8, 4], [4, 9], [9, 0]],
    [[5, 6], [6, 7], [7, 8], [8, 9], [9, 5], [10, 5], [10, 6], [10, 7], [10, 8], [10, 9], [0, 1], [1, 2], [2, 3], [3, 4], [4, 0]]),
  P('Сердечко',
    [[5, 2.6], [2.5, 0.4], [0.2, 2.8], [1.4, 6.4], [5, 9.8], [8.6, 6.4], [9.8, 2.8], [7.5, 0.4], [5, 5.8]],
    [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 7], [7, 0]],
    [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 6], [8, 7], [1, 7], [1, 3], [7, 5]]),
  P('Кот на окне',
    [[2.6, 0.2], [4.5, 1.6], [6.4, 0.2], [2.4, 3.4], [6.6, 3.4], [1.6, 6], [7.2, 6], [1.2, 9.8], [7.6, 9.8], [9.9, 7]],
    [[3, 0], [0, 1], [1, 2], [2, 4], [4, 3], [3, 5], [4, 6], [5, 7], [7, 8], [8, 6], [8, 9]],
    [[5, 6], [3, 6], [4, 5], [5, 8], [6, 7], [1, 3], [1, 4], [0, 2], [6, 9], [3, 7], [4, 8]]),
];

// ---- numbers: a seeded generator (mulberry32)
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- geometry
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
/** How far point p is from the segment a–b. */
export function segDist(p, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
  const t = L2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)) : 0;
  return Math.hypot(p[0] - a[0] - t * dx, p[1] - a[1] - t * dy);
}
/** Do segments a–b and c–d cross inside (not at a shared end)? */
export function crosses(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}
const key = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** The lines of a picture that may be in a figure: no other of its points too close to them (at the given points). */
function usableLines(pic, pts) {
  const all = [...pic.outline.map((e) => [...e, true]), ...pic.extra.map((e) => [...e, false])], seen = new Set(), out = [];
  for (const [a, b, line] of all) {
    const k = key(a, b);
    if (a === b || seen.has(k)) continue;
    seen.add(k);
    if (pts.some((p, i) => i !== a && i !== b && segDist(p, pts[a], pts[b]) < CLEAR * 10)) continue;
    out.push({ a, b, outline: line });
  }
  return out;
}

/**
 * The k-th figure of the round of `seed`: { pts: [[x, y]] in 0..1, edges: [[a, b]], name, rest: [[x, y, x, y]] (the outline's
 * other lines, for the picture when done), odd: [the stars with an odd number of lines], lines, walk (a solution) }.
 */
export function makeFigure(seed, k) {
  const r = rng((seed * 7919 + k * 104729 + 17) >>> 0), want = linesFor(k), circuit = k < CIRCUITS;
  // the round's deck of pictures (shuffled by the seed alone): figure k takes the k-th that has lines enough, so the pictures go round
  const d = rng((seed * 31 + 7) >>> 0), deck = PICTURES.map((p, i) => [d(), i]).sort((x, y) => x[0] - y[0]).map(([, i]) => i);
  for (let n = 0; n < PICTURES.length; n++) {
    const pic = PICTURES[deck[(k + n * 5) % deck.length]]; // a picture short of lines: one 5 on (5 and 12 coprime: all come; the one before took another)
    let best = null, found = 0;
    for (let tries = 0; tries < 80 && found < 12; tries++) {
      const flip = r() < 0.5;
      const pts = pic.pts.map(([x, y]) => [flip ? 10 - x : x, y].map((v) => v + (r() - 0.5) * 0.5));
      const lines = usableLines(pic, pts);
      if (lines.length < want) continue;
      const w = walk(lines, pts, want, circuit, r);
      if (!w) continue;
      const fig = build(pic, pts, lines, w);
      if (!fig || fig.crossings > MAX_CROSS) continue;
      if (!circuit && fig.odd.length === 0 && r() < 0.8) continue; // most later figures need the right start
      found++;
      // a good figure: stars where the way forks (more to think about), few crossings (less to confuse)
      const score = fig.deg.filter((x) => x >= 3).length - fig.crossings * 0.7 + (fig.odd.length === 2 && !circuit ? 0.5 : 0);
      if (!best || score > best.score) best = { ...fig, score };
    }
    if (best) { delete best.score; delete best.deg; return best; }
  }
  throw new Error(`no figure for ${seed}/${k}`);
}

/** A walk of `want` lines, each once (outline lines liked more): the path of picture points, or null. */
function walk(lines, pts, want, circuit, r) {
  const at = new Map();
  lines.forEach((l, i) => { for (const p of [l.a, l.b]) { if (!at.has(p)) at.set(p, []); at.get(p).push(i); } });
  const starts = [...at.keys()];
  for (let t = 0; t < 30; t++) {
    const s = starts[Math.floor(r() * starts.length)], used = new Set(), path = [s];
    let cur = s;
    while (used.size < want) {
      const opts = at.get(cur).filter((i) => !used.has(i));
      if (!opts.length) break;
      const left = want - used.size;
      // closing a circuit: on the last line go home if it can
      let pick = null;
      if (circuit && left === 1) pick = opts.find((i) => (lines[i].a === cur ? lines[i].b : lines[i].a) === s) ?? null;
      if (pick === null) {
        const ws = opts.map((i) => (lines[i].outline ? 3 : 1)), sum = ws.reduce((x, y) => x + y, 0);
        let q = r() * sum, j = 0;
        while (q > ws[j]) q -= ws[j++];
        pick = opts[Math.min(j, opts.length - 1)];
      }
      used.add(pick);
      cur = lines[pick].a === cur ? lines[pick].b : lines[pick].a;
      path.push(cur);
    }
    if (used.size === want && (!circuit || cur === s)) return path;
  }
  return null;
}

/** The figure of a walk over the picture, renumbered and fitted into 0..1; null if its stars sit too close. */
function build(pic, pts, lines, path) {
  const ids = [...new Set(path)], idx = new Map(ids.map((p, i) => [p, i]));
  const raw = ids.map((p) => pts[p]);
  const xs = raw.map((p) => p[0]), ys = raw.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys), span = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0, 4);
  const ox = (span - (Math.max(...xs) - x0)) / 2, oy = (span - (Math.max(...ys) - y0)) / 2;
  const fit = ([x, y]) => [(x - x0 + ox) / span, (y - y0 + oy) / span];
  const fp = raw.map(fit);
  const edges = [], seen = new Set();
  for (let i = 1; i < path.length; i++) {
    const a = idx.get(path[i - 1]), b = idx.get(path[i]);
    seen.add(key(path[i - 1], path[i]));
    edges.push([a, b]);
  }
  for (let i = 0; i < fp.length; i++) for (let j = i + 1; j < fp.length; j++) if (dist(fp[i], fp[j]) < MIN_GAP) return null;
  for (const [a, b] of edges) if (fp.some((p, i) => i !== a && i !== b && segDist(p, fp[a], fp[b]) < CLEAR)) return null;
  const deg = fp.map(() => 0);
  for (const [a, b] of edges) { deg[a]++; deg[b]++; }
  let crossings = 0;
  for (let i = 0; i < edges.length; i++) for (let j = i + 1; j < edges.length; j++) {
    const [a, b] = edges[i], [c, d] = edges[j];
    if (a !== c && a !== d && b !== c && b !== d && crosses(fp[a], fp[b], fp[c], fp[d])) crossings++;
  }
  const rest = pic.outline.filter(([a, b]) => !seen.has(key(a, b))).map(([a, b]) => [...fit(pts[a]), ...fit(pts[b])]);
  return { name: pic.name, pts: fp, edges, rest, odd: deg.flatMap((d, i) => (d % 2 ? [i] : [])), lines: edges.length, walk: path.map((p) => idx.get(p)), deg, crossings };
}

// ---- the stroke
/** The line between stars a and b (its index), or -1. */
export const edgeOf = (fig, a, b) => fig.edges.findIndex(([x, y]) => (x === a && y === b) || (x === b && y === a));
/** A new stroke on a figure: nothing drawn yet. */
export const newStroke = (fig) => ({ fig, path: [], used: fig.edges.map(() => false), passed: [], mistakes: 0 });
export const strokeEnd = (s) => (s.path.length ? s.path[s.path.length - 1] : -1);
export const isDone = (s) => s.passed.length === s.fig.edges.length;
/** Stuck: started, not done, and no line left from the end. */
export const isStuck = (s) => s.path.length > 0 && !isDone(s) && !s.fig.edges.some(([a, b], i) => !s.used[i] && (a === strokeEnd(s) || b === strokeEnd(s)));
/**
 * The finger is on star d: 'start' (the stroke begins there), 'line' (a line passed), 'back' (d is the star before the end:
 * the last line undone), 'used' (that line is drawn already), 'none' (no line there), 'same' (it is the end).
 */
export function touch(s, d) {
  if (d < 0 || d >= s.fig.pts.length) return 'none';
  if (!s.path.length) { s.path.push(d); return 'start'; }
  const end = strokeEnd(s);
  if (d === end) return 'same';
  const e = edgeOf(s.fig, end, d);
  if (e >= 0 && !s.used[e]) { s.used[e] = true; s.passed.push(e); s.path.push(d); return 'line'; }
  if (s.passed.length && s.path[s.path.length - 2] === d && e === s.passed[s.passed.length - 1]) { undo(s); return 'back'; }
  return e >= 0 ? 'used' : 'none';
}
/** One line back (a mistake: the figure is not clean any more). With no line, the start is let go. */
export function undo(s) {
  if (s.passed.length) { s.used[s.passed.pop()] = false; s.path.pop(); s.mistakes++; return true; }
  if (s.path.length) { s.path.pop(); return true; }
  return false;
}
/** All over again (a mistake if anything was drawn). */
export function restart(s) {
  if (s.passed.length) s.mistakes++;
  s.path = []; s.passed = []; s.used = s.fig.edges.map(() => false);
}
/** Where the stroke can still go through from here (start: true from star d when nothing is drawn). Used for the hint. */
export function goodStarts(fig) {
  return fig.odd.length === 2 ? [...fig.odd] : fig.pts.map((_, i) => i);
}

// ---- the points of a figure done
/** A figure of n lines done in `sec` seconds with `mistakes` steps back or restarts: { lines, clean, quick, total }. */
export function figurePoints(n, sec, mistakes) {
  const lines = n * LINE_PTS, clean = mistakes ? 0 : lines * (CLEAN_MULT - 1);
  const quick = Math.max(0, Math.floor(quickSec(n) - sec)) * QUICK_PTS;
  return { lines, clean, quick, total: lines + clean + quick };
}

// ---- a round: figures one after another on the clock (the game keeps the time, a bot or a test too)
export function newRound(seed) {
  const fig = makeFigure(seed, 0);
  return { seed, k: 0, fig, stroke: newStroke(fig), score: 0, seconds: 0, solved: 0, clean: 0, lines: 0, figT0: 0 };
}
/** The points the stroke in hand is worth now (its lines), shown with the score; they count at the end too. */
export const strokePoints = (R) => R.stroke.passed.length * LINE_PTS;
/** The figure is done at `now` (seconds of the round): its points and seconds go in, the next figure comes. */
export function figureDone(R, now) {
  const pts = figurePoints(R.fig.lines, now - R.figT0, R.stroke.mistakes);
  R.score += pts.total; R.seconds += figSec(R.k); R.solved++; R.lines += R.fig.lines;
  if (!R.stroke.mistakes) R.clean++;
  R.k++;
  R.fig = makeFigure(R.seed, R.k);
  R.stroke = newStroke(R.fig);
  return pts;
}
/** The time left at `now`. */
export const timeLeft = (R, now) => START_SEC + R.seconds - now;
/** The score with the stroke in hand (what the round ends with). */
export const roundScore = (R) => R.score + strokePoints(R);
