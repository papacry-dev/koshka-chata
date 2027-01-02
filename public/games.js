// Canvas mini-games. runGame(name, {color, pet, records, avatar, onEnd(score)}) shows a fullscreen overlay, with each game's
// own sounds (GAME_SFX, public/sfx/) and one rule for all of them: the longer the streak, the bigger the sound (comboVoice).
// At the end: the «Игры» screen pieces (tournament card, records, rules card, result sheet) as pure functions for app.js,
// and the «Выставка» pieces that share the two leagues with the tournament (the show card, its prizes).

import { catHeadSVG } from './pet.js';
import { headPicture, pawPicture } from './cat-live.js';
import { ITEMS, GAMES, PLAY_GAMES, GAME_COIN_STEPS, gamePoints, gameCoinSteps, isNewGame, REWARDED_GAMES_PER_DAY, TRAIT_PERKS, WEEK_PRIZES, WEEK_PRIZE_REST, PAIR_LEAGUE_MEDALS_MIN, PAIR_PURRS, leagueMedals, plural, purrRule } from './shared.js';
import { COLS, ROWS, WHITE, BLAST, newBoard, play, findMoves, adjacent, boardFrom, boardRows } from './match3.js';
import * as art from './games-art.js';

// The player's own cat as in her room (cat-live.js): her head in her hat, glasses and collar, calm and happy, and her two front
// paws. pet.js's spare head draws a kitten still in its box, and a cat whose picture the browser could not draw. Each picture
// is decoded once a game and drawn from its SVG once more, into a canvas of the size it is shown at (baked): frames copy pixels.
export function makeFace(pet) {
  const face = { baked: {} };
  const load = (svgs) => Promise.all(Object.values(svgs).map(picture)).then((ims) => { Object.keys(svgs).forEach((k, i) => { face[k] = ims[i]; }); });
  const spare = () => load({ normal: catHeadSVG(pet, { size: 320 }), happy: catHeadSVG(pet, { size: 320, happy: true }) });
  let live = null;
  try {
    if (pet.status !== 'egg' && pet.stage !== 0) live = { normal: headPicture(pet), happy: headPicture(pet, { happy: true }), pawL: pawPicture(pet, -1), pawR: pawPicture(pet, 1) };
  } catch {}
  face.ready = (live ? load(live).catch(spare) : spare()).catch(() => {}); // nothing loads: the plain stand-in stays
  return face;
}
/** A picture of SVG markup, decoded; it fails when the browser cannot draw it. */
const picture = (svg) => new Promise((done, fail) => {
  const im = new Image();
  im.onload = () => Promise.resolve(im.decode?.()).catch(() => {}).then(() => done(im));
  im.onerror = () => fail(new Error('picture'));
  im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
});
/** The countdown draws the cat once: wait (a moment at most) until her pictures are decoded, or a beige stand-in is drawn. */
export function faceReady(face, ms = 800) {
  if (!face) return Promise.resolve();
  return Promise.race([face.ready, new Promise((done) => setTimeout(done, ms))]);
}
/** Draw the cat's head centred at (x, y) with radius r. Returns false if the pictures are not ready yet. */
export function drawFace(ctx, face, x, y, r, happy = false) {
  const k = r / 52; // head radius in the picture is 52 units; its box is -80..80 × -104..64 (pet.js catHeadSVG, cat-live.js headPicture)
  const normal = baked(face, 'normal', 160 * k, 168 * k), joy = baked(face, 'happy', 160 * k, 168 * k); // both at once: happy never waits
  const im = happy ? joy : normal;
  if (!im) return false;
  ctx.drawImage(im, x - 80 * k, y - 104 * k, 160 * k, 168 * k);
  return true;
}
/** A picture drawn from its SVG once, into a canvas of the size it is shown at; kept while the size stays. */
function baked(face, key, w, h) {
  const im = face?.[key];
  if (!im || face.raw) return im || null;
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const pw = Math.max(1, Math.round(w * dpr)), ph = Math.max(1, Math.round(h * dpr));
  const have = face.baked[key];
  if (have?.width === pw && have.height === ph) return have;
  try {
    const c = document.createElement('canvas');
    c.width = pw; c.height = ph;
    c.getContext('2d').drawImage(im, 0, 0, pw, ph);
    return (face.baked[key] = c);
  } catch { face.raw = true; return im; } // no canvas to spare: the picture itself, as before
}

const haptic = (t = 'light') => { try { window.Telegram?.WebApp?.HapticFeedback?.impactOccurred(t); } catch {} };
const hapticN = (t) => { try { window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(t); } catch {} };

// ---------------------------------------------------------------- sounds (the owner, 1.01: «звуки поинтереснее… чем круче комбинация, тем круче звук»)
/** Each game's own sounds and the shell's (public/sfx/, made with earshot): loaded when the game opens (sfx.js preload). */
export const GAME_SFX = {
  shell: ['count', 'go', 'tick', 'whistle', 'fanfare', 'fanfare2', 'sparkle', 'chord', 'wow'],
  catch: ['blub', 'splash', 'hiss'],
  match3: ['mew', 'fuse', 'boom', 'harp', 'bom', 'litter'],
  mice: ['pi', 'woof', 'rustle'],
  laser: ['pew', 'powerup', 'swoosh'],
  power: ['whoosh', 'land', 'ding', 'fall'],
  memory: ['flip', 'chime', 'bom'],
};
/** Games of their own module (out of «🧪 Лаборатория», 2.01): loaded as the game opens (runGame opts.load, app.js lazy); their
 *  def, play and sounds come with the module, as a lab game's. */
export const GAME_MODULES = { tetris: './play/tetris.js', blocks: './play/blocks.js', snake: './play/snake.js', yarn: './play/yarn.js', line: './play/line.js' };
/** The steps a streak climbs: the major pentatonic up to the octave, semitones over the game's own note. */
const PENTA = [0, 2, 4, 7, 9, 12];
/** From this hit in a row on nothing grows: the note is at the top and every layer is in. */
export const COMBO_TOP = 8;
/**
 * «Чем круче комбинация, тем круче звук», one rule for every game. The n-th hit in a row (in «Котики в ряд» a wave's
 * waveCombo) plays the game's own sound a step higher on the major pentatonic, up to the octave, a little louder, and gathers
 * layers: sparkles from 3, a chord from 5, «вау» from 8 (COMBO_TOP, the ceiling). A miss, a cucumber, the dog or a wrong card
 * start the streak over: each game keeps its own, the rule only hears it.
 */
export function comboVoice(n) {
  const k = Math.min(COMBO_TOP, Math.max(1, Math.floor(n) || 1));
  const semi = PENTA[Math.min(k, PENTA.length) - 1];
  return { n: k, semi, rate: 2 ** (semi / 12), vol: 0.8 + (0.2 * (k - 1)) / (COMBO_TOP - 1), sparkle: k >= 3, chord: k >= 5, wow: k >= COMBO_TOP };
}
/**
 * The result's fanfare, on «Готово!»: 0 a small one, 1 the big one when the game's par is reached or my own record here is
 * beaten, 2 the big one with «вау» for a record of the group (the countdown's records, src/game.js gameRecords; nobody has
 * played here yet: mine is the first). No points, no fanfare: -1. Records unknown: no record is claimed.
 */
export function fanfareTier(score, game, records, par = GAMES[game]?.par) {
  if (!(score > 0)) return -1;
  const top = records ? records.top?.[0]?.best || 0 : Infinity;
  if (score > top) return 2;
  return score >= (par ?? Infinity) || score > (records?.me?.best || Infinity) ? 1 : 0;
}

export function runGame(name, opts) {
  if (GAME_MODULES[name] && !opts.lab) {
    return (opts.load || ((p) => import(p)))(GAME_MODULES[name])
      .then((m) => runGame(name, { ...opts, lab: { def: m.def, sfx: m.sfx || [], play: m.play } }));
  }
  const overlay = document.createElement('div');
  overlay.className = 'game-overlay';
  overlay.innerHTML = `<canvas></canvas><div class="game-hud"><span class="hud-l"></span><span class="hud-r"></span></div>
    <button class="game-close" aria-label="Выйти">✕</button><div class="game-center"></div>`;
  document.body.appendChild(overlay);
  const canvas = overlay.querySelector('canvas');
  const ctx = canvas.getContext('2d');
  const hudL = overlay.querySelector('.hud-l');
  const hudR = overlay.querySelector('.hud-r');
  const center = overlay.querySelector('.game-center');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let W, H;
  const resize = () => {
    W = overlay.clientWidth; H = overlay.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };
  resize();
  window.addEventListener('resize', resize);

  let stopped = false;
  const cleanup = () => { stopped = true; window.removeEventListener('resize', resize); overlay.remove(); };
  overlay.querySelector('.game-close').onclick = () => { cleanup(); opts.onEnd?.(null); };

  // the game's sounds (public/sfx.js knows the 🔊 switch), imported here: node tests import this file too. They load as the game
  // opens; one not in yet is skipped, not played late.
  let sfx = null;
  if (opts.lab) GAME_SFX[name] = opts.lab.sfx || []; // a game of «🧪 Лаборатория» loads its sounds the same way (its id is its own)
  const sfxReady = import('./sfx.js').then((m) => { sfx = m; return m.preload([...GAME_SFX.shell, ...(GAME_SFX[name] || [])]); }).catch(() => {});
  const sound = (id, o) => { try { sfx?.play(id, { wait: false, ...o })?.catch?.(() => {}); } catch {} };
  /** A hit of a streak (comboVoice): `id` at the streak's note with its layers. o.chord 'self': the chord is of the hit's own
   *  sound, under the note (a fourth and a sixth lower: a major chord with the climbing note on top). */
  const combo = (n, id, o = {}) => {
    const v = comboVoice(n), d = o.delay || 0, vol = (o.vol ?? 1) * v.vol, rate = (o.rate || 1) * v.rate;
    sound(id, { ...o, rate, vol, delay: d });
    if (v.sparkle) sound('sparkle', { rate: v.rate, vol: 0.5, delay: d + 0.03, max: 3 });
    if (v.chord && o.chord === 'self') [-5, -8].forEach((st, i) => sound(id, { ...o, rate: rate * 2 ** (st / 12), vol: vol * 0.6, delay: d + 0.025 * (i + 1) }));
    else if (v.chord) sound('chord', { rate: v.rate, vol: 0.55, delay: d + 0.02, max: 2 });
    if (v.wow) sound('wow', { vol: 0.7, delay: d + 0.06, gap: 4000, max: 1 }); // at the top a long streak hears it now and then, not every hit
  };
  /** A game with a clock tells its seconds left every frame: the last five tick, the last one higher. */
  let ticked = 0;
  const clock = (left) => {
    const sec = Math.ceil(left);
    if (sec >= 1 && sec <= 5 && sec !== ticked) { ticked = sec; sound('tick', { rate: sec === 1 ? 1.26 : 1, vol: sec === 1 ? 1 : 0.8, max: 1 }); }
  };
  /** The result's fanfare (fanfareTier), once a game: at «Готово!», or earlier when a game is done before its end (all pairs found). */
  let fanfared = false;
  const fanfare = (score, delay = 0) => {
    if (fanfared) return;
    fanfared = true;
    const tier = fanfareTier(score, name, opts.records, opts.lab?.def?.par);
    if (tier < 0) return;
    sound(tier ? 'fanfare2' : 'fanfare', { vol: 0.85, delay, max: 1 });
    if (tier === 2) { sound('sparkle', { delay: delay + 0.45, vol: 0.7 }); sound('wow', { delay: delay + 0.55, vol: 0.75, max: 1 }); }
  };

  /** The end: the whistle (a game that ends on its own, with no clock, says whistle: false), then the fanfare `after` seconds on. */
  const finish = (score, { whistle = true, after = 0.4 } = {}) => {
    if (stopped) return;
    stopped = true;
    hapticN('success');
    if (whistle && !fanfared) sound('whistle', { vol: 0.75, max: 1 });
    fanfare(score, after);
    center.innerHTML = `<div class="game-over">Готово!<b>${score}</b></div>`;
    setTimeout(() => { cleanup(); opts.onEnd?.(score); }, 1100);
  };

  // countdown then start; the rules card stays for the whole 3-2-1, over it who holds the group's record (opts.records)
  let n = 3;
  center.classList.add('intro');
  center.innerHTML = `<div class="countdown">${n}</div>${recordLine(opts.records)}${rulesCard(opts.lab?.def || GAMES[name])}`;
  if (opts.avatar) fillAvatars(center, opts.avatar);
  const draw0 = { match3: match3Game, catch: catchGame, power: powerGame, laser: laserGame, mice: miceGame, memory: memoryGame }[name] || catchGame;
  const face = opts.pet ? makeFace(opts.pet) : null;
  // a game of «🧪 Лаборатория» (public/lab.js) brings its own play(g), rules and sounds
  const play = opts.lab?.play || draw0;
  const game = play({ ctx, get W() { return W; }, get H() { return H; }, color: opts.color, face, hudL, hudR, finish, isStopped: () => stopped, canvas, sound, combo, clock, fanfare, kit });
  // the 3-2-1 waits for the cat's picture and the sounds, a moment at most each (faceReady, preload)
  Promise.all([faceReady(face), sfxReady]).then(() => {
    if (stopped) return;
    game.preview();
    sound('count');
    const iv = setInterval(() => {
      n--;
      if (stopped) return clearInterval(iv);
      if (n > 0) { center.querySelector('.countdown').outerHTML = `<div class="countdown">${n}</div>`; haptic(); sound('count'); }
      else { clearInterval(iv); center.classList.remove('intro'); center.innerHTML = ''; game.start(); haptic('medium'); sound('go'); }
    }, 700);
  });
}

function catEars(ctx, x, y, r, color) {
  ctx.save();
  ctx.fillStyle = color; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 4; ctx.lineJoin = 'round';
  for (const s of [-1, 1]) {
    ctx.beginPath(); ctx.moveTo(x + s * r * 0.95, y - r * 0.15); ctx.lineTo(x + s * r * 0.8, y - r * 1.35); ctx.lineTo(x + s * r * 0.15, y - r * 0.85); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffb3c6'; ctx.beginPath(); ctx.moveTo(x + s * r * 0.75, y - r * 0.4); ctx.lineTo(x + s * r * 0.72, y - r * 1.05); ctx.lineTo(x + s * r * 0.35, y - r * 0.75); ctx.closePath(); ctx.fill();
    ctx.fillStyle = color;
  }
  ctx.restore();
}

// ---------------------------------------------------------------- «Рыбный дождь»
function catchGame(g) {
  const FOODS = ['🐟', '🐠', '🦐', '🍗', '🧀', '🥛', '🐡'];
  const DURATION = 30;
  let items = [], score = 0, combo = 0, px = g.W / 2, targetX = px, t0 = 0, last = 0, spawnAcc = 0, shake = 0, floaters = [];
  const R = 30;
  // the look (public/games-art.js): the pond under a rainy sky, the sparks of a catch, the cat's little hop, the title
  const back = art.backdrop(g), fx = art.sparks(), still = art.calm(), dpr = Math.min(2, window.devicePixelRatio || 1);
  let sky = null, bump = 0, intro = null;
  const scene = (ctx, dt) => {
    const { W, H } = g;
    if (!sky || sky.W !== W || sky.H !== H) sky = { ...art.pondSky(W, H), W, H };
    back.draw(ctx, `${W}x${H}`, () => art.bakePond(W, H, dpr));
    art.drawPondSky(ctx, sky, W, H, dt, still);
  };
  const SPARK = { star: ['#ffd60a', '#fff', '#ffb703'], food: ['#7fd3ff', '#fff', '#ffd6a5'], bomb: ['#6ab04c', '#a3d977', '#e63946'] };

  // relative control, like a trackpad: drag anywhere — the cat moves by the same distance, the finger never covers it
  let dragFrom = null, dragStart = 0;
  const clientX = (e) => (e.touches ? e.touches[0].clientX : e.clientX);
  g.canvas.addEventListener('pointerdown', (e) => { dragFrom = clientX(e); dragStart = targetX; });
  g.canvas.addEventListener('pointermove', (e) => {
    if (dragFrom === null) { if (e.pointerType === 'mouse') { const r = g.canvas.getBoundingClientRect(); targetX = e.clientX - r.left; } return; }
    targetX = Math.max(R, Math.min(g.W - R, dragStart + (clientX(e) - dragFrom) * 1.3));
  });
  const end = () => { dragFrom = null; };
  g.canvas.addEventListener('pointerup', end);
  g.canvas.addEventListener('pointercancel', end);
  g.canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  function drawPlayer() {
    const { ctx, H } = g;
    const y = H - 150 - Math.sin(Math.min(1, bump) * Math.PI) * 6; // room below for the finger; a little hop as she catches
    const s = 1 + Math.sin(Math.min(1, bump) * Math.PI) * 0.08;
    ctx.save(); ctx.globalAlpha = 0.22; ctx.fillStyle = '#5a3418'; ctx.beginPath(); ctx.ellipse(px, art.pondOf(H).deck + 6, R * 1.3, 5, 0, 0, 7); ctx.fill(); ctx.restore();
    if (drawFace(ctx, g.face, px, y, R * 1.25 * s, combo >= 3)) return;
    ctx.save();
    catEars(ctx, px, y, R, g.color);
    ctx.fillStyle = g.color; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(px, y, R, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    for (const dx of [-10, 10]) { ctx.beginPath(); ctx.arc(px + dx, y - 6, 7, 0, 7); ctx.fill(); }
    ctx.fillStyle = '#2b2d42';
    for (const dx of [-10, 10]) { ctx.beginPath(); ctx.arc(px + dx + 1, y - 5, 3.5, 0, 7); ctx.fill(); }
    ctx.beginPath(); ctx.arc(px, y + 8, 9, 0, Math.PI); ctx.fillStyle = '#7a2335'; ctx.fill();
    ctx.restore();
  }

  function frame(ts) {
    if (g.isStopped()) return;
    const { ctx, W, H } = g;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    const el = (ts - t0) / 1000;
    const left = Math.max(0, DURATION - el);
    px += (targetX - px) * Math.min(1, dt * 14);
    px = Math.max(R, Math.min(W - R, px));

    const rate = 1.3 + el * 0.07; // items per second
    spawnAcc += dt * rate;
    while (spawnAcc > 1) {
      spawnAcc--;
      const r = Math.random();
      const type = r < 0.07 ? 'star' : r < 0.07 + Math.min(0.3, 0.12 + el * 0.006) ? 'bomb' : 'food';
      items.push({ x: 24 + Math.random() * (W - 48), y: -30, v: 170 + el * 9 + Math.random() * 80, type, e: type === 'star' ? '⭐' : type === 'bomb' ? '🥒' : FOODS[Math.floor(Math.random() * FOODS.length)], rot: Math.random() * 6 });
    }

    const py = H - 150;
    for (const it of items) {
      it.y += it.v * dt; it.rot += dt * 2;
      if (!it.hit && Math.abs(it.x - px) < R + 14 && Math.abs(it.y - py) < R + 10) {
        it.hit = true;
        if (it.type === 'bomb') {
          score = Math.max(0, score - 20); combo = 0; shake = 0.35; haptic('heavy'); floaters.push({ x: it.x, y: it.y, t: '-20', c: '#e63946', a: 1 }); g.sound('hiss', { vol: 0.9, rate: rnd(0.96, 1.06) });
          fx.burst(it.x, it.y, SPARK.bomb, 9, { kind: 'drop', speed: 190, g: 420, up: 60, size: 4.5 }); fx.ring(it.x, it.y, 'rgba(230,57,70,.8)', 12, 56, 0.35, 5);
        } else {
          combo++; bump = 0.0001;
          fx.burst(it.x, it.y, SPARK[it.type === 'star' ? 'star' : 'food'], it.type === 'star' ? 10 : 6, { speed: it.type === 'star' ? 210 : 150, size: it.type === 'star' ? 6 : 4.5, max: 0.45 });
          fx.ring(it.x, it.y, it.type === 'star' ? 'rgba(255,200,40,.9)' : 'rgba(255,255,255,.9)', 10, it.type === 'star' ? 60 : 40, 0.35, it.type === 'star' ? 5 : 3.5);
          if (combo === 10 || combo === 20) fx.word(px, H - 225, `×${combo >= 20 ? 3 : 2}!`, '#ff7b00', 34, 0.6);
          const pts = (it.type === 'star' ? 25 : 10) * (combo >= 20 ? 3 : combo >= 10 ? 2 : 1);
          score += pts; haptic();
          floaters.push({ x: it.x, y: it.y, t: `+${pts}`, c: it.type === 'star' ? '#ffb703' : '#2a9d8f', a: 1 });
          if (it.type === 'star') { g.sound('splash', { vol: 0.9 }); g.sound('sparkle', { vol: 0.75, delay: 0.05 }); g.combo(combo, 'blub', { vol: 0.55 }); }
          else g.combo(combo, 'blub', { vol: 0.9 });
        }
      } else if (!it.hit && it.y > H + 30 && it.type !== 'bomb') combo = 0;
      if (!it.hit && !it.wet && it.y > art.pondOf(H).water + 10) { it.wet = true; fx.burst(it.x, it.y - 4, ['#d7f1ff', '#fff'], 5, { kind: 'drop', speed: 90, up: 110, g: 500, size: 2.6, max: 0.5 }); fx.ring(it.x, it.y, 'rgba(255,255,255,.7)', 4, 22, 0.45, 2); }
    }
    items = items.filter((it) => !it.hit && it.y < H + 40);

    ctx.save();
    if (shake > 0) { shake -= dt; ctx.translate((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14); }
    ctx.clearRect(-20, -20, W + 40, H + 40);
    scene(ctx, dt);
    if (bump) bump = bump >= 1 ? 0 : bump + dt / 0.22;
    ctx.font = '34px system-ui, "Apple Color Emoji", "Segoe UI Emoji", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const it of items) { ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(Math.sin(it.rot) * 0.3); ctx.fillText(it.e, 0, 0); ctx.restore(); }
    drawPlayer();
    fx.draw(ctx, dt);
    ctx.font = '900 23px system-ui, sans-serif'; ctx.lineJoin = 'round'; ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.92)';
    for (const f of floaters) { f.y -= 50 * dt; f.a -= dt * 1.4; ctx.globalAlpha = Math.max(0, f.a); ctx.fillStyle = f.c; ctx.strokeText(f.t, f.x, f.y); ctx.fillText(f.t, f.x, f.y); }
    ctx.globalAlpha = 1;
    floaters = floaters.filter((f) => f.a > 0);
    ctx.restore();

    g.hudL.textContent = `🐟 ${score}${combo >= 10 ? `  ×${combo >= 20 ? 3 : 2}` : ''}`;
    g.hudR.textContent = `⏱ ${Math.ceil(left)}`;
    g.clock(left);
    if (left <= 0) { back.release(); return g.finish(score); }
    requestAnimationFrame(frame);
  }

  // ---- the title scene: the name over the rules, fish raining slowly into the pond, the cat on the jetty watching them
  function introFrame(ts) {
    if (!intro || g.isStopped()) { if (g.isStopped()) back.release(); return; }
    const { ctx, W, H } = g, dt = Math.min(0.05, (ts - intro.last) / 1000 || 0), t = (performance.now() - intro.t0) / 1000;
    intro.last = ts;
    if (!intro.logo || intro.key !== `${W}x${H}`) { intro.key = `${W}x${H}`; intro.logo = art.bakeLogo(art.LOGOS.catch.lines, art.LOGOS.catch, W, art.introSlots(W, H, art.introRects(g)).logo, dpr); }
    ctx.clearRect(0, 0, W, H);
    scene(ctx, dt);
    ctx.font = `30px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const P = art.pondOf(H);
    for (const f of intro.fish) {
      if (!still) { f.y += f.v * dt; f.rot += dt * 2; }
      if (f.y > P.water + 12) { fx.burst(f.x, P.water + 8, ['#d7f1ff', '#fff'], 5, { kind: 'drop', speed: 80, up: 110, g: 500, size: 2.6 }); fx.ring(f.x, P.water + 12, 'rgba(255,255,255,.7)', 4, 22, 0.45, 2); Object.assign(f, { x: rnd(30, W - 30), y: -30, v: rnd(70, 110) }); }
      ctx.save(); ctx.translate(f.x + Math.sin(t * 1.5 + f.ph) * 10, f.y); ctx.rotate(Math.sin(f.rot) * 0.3); ctx.fillText(f.e, 0, 0); ctx.restore();
    }
    art.drawLogo(ctx, intro.logo, t, still);
    const near = intro.fish.reduce((a, f) => (f.y > a.y ? f : a), intro.fish[0]);
    targetX = clamp(near.x, R, W - R); px += (targetX - px) * Math.min(1, dt * (still ? 0 : 1.6));
    drawPlayer();
    fx.draw(ctx, dt);
    requestAnimationFrame(introFrame);
  }

  return {
    preview() {
      g.hudL.textContent = '🐟 0'; g.hudR.textContent = `⏱ ${DURATION}`;
      intro = { t0: performance.now(), last: 0, fish: [0.2, 0.5, 0.8, 0.35].map((k, i) => ({ x: g.W * [0.2, 0.75, 0.45, 0.88][i], y: -30 + k * g.H * 0.8, v: rnd(70, 110), e: FOODS[i], rot: rnd(0, 6), ph: rnd(0, 6) })) };
      requestAnimationFrame(introFrame);
    },
    start() { intro = null; px = targetX = g.W / 2; t0 = performance.now(); last = t0; requestAnimationFrame(frame); },
  };
}

// ---------------------------------------------------------------- «Прыжок на шкаф»
function powerGame(g) {
  let score = 0, lives = 3, combo = 0, pos = 0, dir = 1, speed = 0.55, zoneW = 0.26, zoneX = 0.5, last = 0, running = false, flash = 0, flashC = '', bounce = 0, floaters = [];

  const newZone = () => { zoneX = zoneW / 2 + 0.05 + Math.random() * (1 - zoneW - 0.1); };
  newZone();

  const tap = (e) => {
    e.preventDefault();
    if (!running || g.isStopped()) return;
    const d = Math.abs(pos - zoneX);
    if (d <= zoneW / 2) {
      const perfect = d <= zoneW / 6;
      combo++;
      const pts = (perfect ? 25 : 10) + Math.min(20, combo * 2);
      score += pts;
      floaters.push({ t: perfect ? `ИДЕАЛЬНО +${pts}` : `+${pts}`, a: 1, y: 0, c: perfect ? '#ffb703' : '#2a9d8f' });
      flash = 0.25; flashC = perfect ? 'rgba(255,183,3,.25)' : 'rgba(42,157,143,.2)';
      bounce = 1;
      haptic(perfect ? 'heavy' : 'medium');
      g.sound('whoosh', { vol: 0.75, rate: rnd(0.95, 1.08) }); // up she goes; she lands when the jump comes down (bounce: 0.33 s)
      g.combo(combo, 'land', { delay: 0.3, vol: 0.9 });
      if (perfect) { g.sound('ding', { delay: 0.3, vol: 0.8, rate: comboVoice(combo).rate }); g.sound('sparkle', { delay: 0.33, vol: 0.75 }); }
      speed = Math.min(2.6, speed * 1.07);
      zoneW = Math.max(0.07, zoneW * 0.94);
      newZone();
    } else {
      lives--; combo = 0;
      flash = 0.35; flashC = 'rgba(230,57,70,.3)';
      hapticN('error');
      floaters.push({ t: 'Мимо!', a: 1, y: 0, c: '#e63946' });
      g.sound('fall', { vol: 0.9 });
      // the fall is the end: no whistle over it, the fanfare once she is down
      if (lives <= 0) { running = false; setTimeout(() => g.finish(score, { whistle: false, after: 0.75 }), 300); }
    }
  };
  g.canvas.addEventListener('pointerdown', tap);

  function draw(dt) {
    const { ctx, W, H } = g;
    ctx.clearRect(0, 0, W, H);
    if (flash > 0) { flash -= dt; ctx.fillStyle = flashC; ctx.fillRect(0, 0, W, H); }
    // the cat jumps onto the wardrobe
    const cx = W / 2, cy = H * 0.42 - Math.sin(Math.min(1, bounce) * Math.PI) * 70;
    bounce = Math.max(0, bounce - dt * 3);
    ctx.fillStyle = '#b07d4f'; ctx.fillRect(W / 2 - 110, H * 0.12, 220, 26);
    ctx.fillStyle = '#8a5a33'; ctx.fillRect(W / 2 - 100, H * 0.12 + 26, 200, 12);
    if (!drawFace(ctx, g.face, cx, cy, 52, combo > 0)) {
      catEars(ctx, cx, cy, 52, g.color);
      ctx.fillStyle = g.color; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(cx, cy, 52, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2b2d42';
      for (const dx of [-16, 16]) { ctx.beginPath(); ctx.arc(cx + dx, cy - 8, 6, 0, 7); ctx.fill(); }
      ctx.beginPath(); ctx.arc(cx, cy + 16, 10, 0, Math.PI, combo === 0); ctx.strokeStyle = '#2b2d42'; ctx.lineWidth = 4; ctx.stroke();
    }

    // the meter
    const bx = 24, bw = W - 48, by = H * 0.66, bh = 46;
    ctx.fillStyle = '#e9ecef'; roundRect(ctx, bx, by, bw, bh, 23); ctx.fill();
    ctx.fillStyle = '#80ed99'; roundRect(ctx, bx + (zoneX - zoneW / 2) * bw, by, zoneW * bw, bh, 12); ctx.fill();
    ctx.fillStyle = '#38b000'; roundRect(ctx, bx + (zoneX - zoneW / 6) * bw, by, (zoneW / 3) * bw, bh, 8); ctx.fill();
    const mx = bx + pos * bw;
    ctx.fillStyle = '#2b2d42'; roundRect(ctx, mx - 4, by - 14, 8, bh + 28, 4); ctx.fill();

    ctx.textAlign = 'center'; ctx.font = 'bold 26px system-ui, sans-serif';
    for (const f of floaters) { f.y += dt * 40; f.a -= dt * 1.3; ctx.globalAlpha = Math.max(0, f.a); ctx.fillStyle = f.c; ctx.fillText(f.t, W / 2, by - 40 - f.y); }
    ctx.globalAlpha = 1;
    floaters = floaters.filter((f) => f.a > 0);
    ctx.font = '16px system-ui, sans-serif'; ctx.fillStyle = '#6c757d';
    ctx.fillText('Жми, когда стрелка в зелёной зоне', W / 2, by + bh + 40);
    g.hudL.textContent = `🐈 ${score}${combo > 2 ? `  🔥${combo}` : ''}`;
    g.hudR.textContent = '❤️'.repeat(lives) + '🤍'.repeat(3 - lives);
  }

  function frame(ts) {
    if (g.isStopped()) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    if (running) {
      pos += dir * speed * dt;
      if (pos > 1) { pos = 1; dir = -1; }
      if (pos < 0) { pos = 0; dir = 1; }
    }
    draw(dt);
    if (running || floaters.length) requestAnimationFrame(frame);
  }

  return {
    preview() { draw(0); },
    start() { running = true; last = performance.now(); requestAnimationFrame(frame); },
  };
}

function roundRect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

// ---------------------------------------------------------------- shared bits for the newer games
const EMOJI_FONT = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif';
const rnd = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function canvasXY(g, e) {
  const r = g.canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

// The player's cat peeking from the bottom edge; eyes follow (lx, ly). paw: 0..1 raises the right paw.
export function peekCat(ctx, x, y, r, color, lx, ly, { paw = 0, happy = false, face = null } = {}) {
  ctx.save();
  if (drawFace(ctx, face, x, y, r, happy)) { drawPaws(ctx, x, y, r, color, paw, face); ctx.restore(); return; }
  catEars(ctx, x, y, r, color);
  ctx.fillStyle = color; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  const a = Math.atan2(ly - (y - r * 0.15), lx - x);
  for (const s of [-1, 1]) {
    const ex = x + s * r * 0.36, ey = y - r * 0.18;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(ex, ey, r * 0.2, r * 0.23, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#2b2d42';
    if (happy) { ctx.lineWidth = 3.5; ctx.strokeStyle = '#2b2d42'; ctx.beginPath(); ctx.arc(ex, ey + 3, r * 0.12, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); ctx.fillStyle = '#fff'; }
    else {
      ctx.beginPath(); ctx.arc(ex + Math.cos(a) * r * 0.08, ey + Math.sin(a) * r * 0.1, r * 0.11, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(ex + Math.cos(a) * r * 0.08 + 2.5, ey + Math.sin(a) * r * 0.1 - 2.5, 2.2, 0, 7); ctx.fill();
    }
  }
  ctx.fillStyle = '#ff8fab';
  ctx.beginPath(); ctx.moveTo(x - 6, y + r * 0.1); ctx.lineTo(x + 6, y + r * 0.1); ctx.lineTo(x, y + r * 0.2); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(43,45,66,.55)'; ctx.lineWidth = 2;
  for (const s of [-1, 1]) for (const k of [-1, 0, 1]) {
    ctx.beginPath(); ctx.moveTo(x + s * r * 0.3, y + r * 0.22 + k * 5); ctx.lineTo(x + s * r * 0.85, y + r * 0.16 + k * 9); ctx.stroke();
  }
  drawPaws(ctx, x, y, r, color, paw);
  ctx.restore();
}

function drawPaws(ctx, x, y, r, color, paw, face = null) {
  // paws resting on the bottom edge: her own (cat-live.js pawPicture) with her head, else plain ones in her fur colour
  const u = (r * 0.58) / 44; // the paw is ~44 of its 56 × 38 units wide: as wide as a plain one
  const pics = [baked(face, 'pawL', 56 * u, 38 * u), baked(face, 'pawR', 56 * u, 38 * u)];
  for (const s of [-1, 1]) {
    const up = s === 1 ? paw : 0;
    const px = x + s * r * (0.62 + up * 0.45), py = y + r * 0.6 - up * r * 0.55;
    if (pics[0] && pics[1]) { ctx.drawImage(pics[s < 0 ? 0 : 1], px - 28 * u, py - 20 * u, 56 * u, 38 * u); continue; }
    ctx.fillStyle = color; ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(px, py, r * 0.3, r * 0.24, 0, 0, 7); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 2;
    for (const k of [-1, 1]) { ctx.beginPath(); ctx.moveTo(px + k * r * 0.09, py - r * 0.2); ctx.lineTo(px + k * r * 0.09, py - r * 0.04); ctx.stroke(); }
  }
}

function pawPrint(ctx, x, y, s, color, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(0, s * 0.25, s * 0.42, s * 0.34, 0, 0, 7); ctx.fill();
  for (const [tx, ty] of [[-0.45, -0.22], [-0.16, -0.5], [0.16, -0.5], [0.45, -0.22]]) {
    ctx.beginPath(); ctx.ellipse(tx * s, ty * s, s * 0.15, s * 0.19, tx * 0.6, 0, 7); ctx.fill();
  }
  ctx.restore();
}

function drawFloaters(ctx, floaters, dt) {
  ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = 'bold 24px system-ui, sans-serif';
  ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineJoin = 'round';
  for (const f of floaters) {
    f.y -= 55 * dt; f.a -= dt * 1.3;
    ctx.globalAlpha = clamp(f.a, 0, 1); ctx.fillStyle = f.c;
    const fx = clamp(f.x, 50, ctx.canvas.clientWidth - 50);
    ctx.strokeText(f.t, fx, f.y); ctx.fillText(f.t, fx, f.y);
  }
  ctx.restore();
  return floaters.filter((f) => f.a > 0);
}

function floorBand(ctx, W, H, h) {
  ctx.fillStyle = '#f1dcc0'; ctx.fillRect(0, H - h, W, h);
  ctx.fillStyle = '#e6c9a3';
  for (let x = -40; x < W; x += 80) ctx.fillRect(x + ((H / 10) % 40), H - h, 3, h);
  ctx.fillStyle = '#d9b88d'; ctx.fillRect(0, H - h, W, 5);
}

// ---------------------------------------------------------------- «Лазерная точка»
function laserGame(g) {
  const DURATION = 30, HIT_R = 34, MAX = 1500, FLOOR = 120;
  let score = 0, combo = 0, t0 = 0, last = 0, running = false, el = 0;
  let bursts = [], floaters = [], trail = [], pawUp = 0, missFlash = 0, nextDash = 2;
  const dot = { x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, dash: 0, cool: 0 };
  const top = () => 80, bottom = () => g.H - FLOOR - 40;
  const pick = (far) => {
    for (let i = 0; i < 12; i++) {
      dot.tx = rnd(36, g.W - 36); dot.ty = rnd(top(), bottom());
      if (!far || Math.hypot(dot.tx - dot.x, dot.ty - dot.y) > Math.min(g.W, g.H) * 0.45) break;
    }
  };
  dot.x = g.W / 2; dot.y = (top() + bottom()) / 2; pick(false);
  const mult = () => (combo >= 12 ? 4 : combo >= 8 ? 3 : combo >= 4 ? 2 : 1);
  // the look (public/games-art.js): the dusky room with its lamp, dust in the light, the sparks of a catch, the title
  const back = art.backdrop(g), fx = art.sparks(), still = art.calm(), dpr = Math.min(2, window.devicePixelRatio || 1);
  const dust = art.motes(14, 9);
  let intro = null;
  const scene = (ctx, dt, now) => {
    const { W, H } = g;
    back.draw(ctx, `${W}x${H}`, () => art.bakeDusk(W, H, FLOOR, dpr));
    art.drawMotes(ctx, dust, { x0: 0, x1: W * 0.6, y0: H * 0.25, y1: H - FLOOR }, 'rgba(255,220,170,.9)', dt, now, still);
  };
  const drawDot = (ctx, x, y, pulse) => {
    const gl = art.laserGlow(dpr), r = 34 * pulse;
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.drawImage(gl, x - r, y - r, r * 2, r * 2); ctx.restore();
    ctx.fillStyle = '#ff1f1f'; ctx.beginPath(); ctx.arc(x, y, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffd6d6'; ctx.beginPath(); ctx.arc(x - 2, y - 2, 3, 0, 7); ctx.fill();
  };

  g.canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!running || g.isStopped()) return;
    const p = canvasXY(g, e);
    if (dot.cool <= 0 && Math.hypot(p.x - dot.x, p.y - dot.y) <= HIT_R) {
      const was = mult();
      combo++;
      const pts = 10 * mult();
      score = Math.min(MAX, score + pts);
      floaters.push({ x: dot.x, y: dot.y - 30, t: `+${pts}`, c: mult() > 1 ? '#ff7b00' : '#2a9d8f', a: 1 });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + rnd(0, 0.5); bursts.push({ x: p.x, y: p.y, vx: Math.cos(a) * 140, vy: Math.sin(a) * 140, rot: a + Math.PI / 2, a: 1, s: 13 }); }
      fx.ring(dot.x, dot.y, 'rgba(255,90,90,.95)', 8, 44 + 6 * mult(), 0.32, 5); fx.burst(dot.x, dot.y, ['#ff4d4d', '#ffd6d6', '#fff'], 8, { speed: 200, size: 4.5, max: 0.4 });
      pawUp = 1; haptic(mult() > 2 ? 'medium' : 'light');
      g.combo(combo, 'pew', { vol: 0.85 });
      if (mult() > was) { g.sound('powerup', { vol: 0.85, rate: 2 ** ((mult() - 2) / 6) }); fx.word(clamp(dot.x, 60, g.W - 60), Math.max(110, dot.y - 70), `×${mult()}!`, '#ff7b00', 36, 0.6); }
      dot.cool = 0.3; dot.dash = 0.4; pick(true); // the dot runs away
    } else {
      combo = 0; missFlash = 0.15;
      bursts.push({ x: p.x, y: p.y, vx: 0, vy: 0, rot: 0, a: 0.7, s: 18, miss: true });
      fx.ring(p.x, p.y, 'rgba(200,190,220,.6)', 6, 26, 0.3, 2.5);
      haptic('soft');
      g.sound('swoosh', { vol: 0.7, rate: rnd(0.9, 1.1) });
    }
  });

  function update(dt) {
    const speed = 150 + el * 8;
    dot.cool -= dt; dot.dash -= dt;
    nextDash -= dt;
    if (nextDash <= 0) { nextDash = rnd(1.4, 3.2); dot.dash = 0.35; pick(true); }
    const dashing = dot.dash > 0;
    const sp = dashing ? speed * 3.4 : speed;
    const dx = dot.tx - dot.x, dy = dot.ty - dot.y, d = Math.hypot(dx, dy) || 1;
    const turn = dashing ? 9 : 2.6;
    dot.vx += ((dx / d) * sp - dot.vx) * Math.min(1, dt * turn);
    dot.vy += ((dy / d) * sp - dot.vy) * Math.min(1, dt * turn);
    dot.x += dot.vx * dt; dot.y += dot.vy * dt;
    if (dot.x < 20 || dot.x > g.W - 20) { dot.vx *= -0.6; dot.x = clamp(dot.x, 20, g.W - 20); }
    if (dot.y < top() - 20 || dot.y > bottom() + 20) { dot.vy *= -0.6; dot.y = clamp(dot.y, top() - 20, bottom() + 20); }
    if (d < 40) pick(false);
    trail.push({ x: dot.x, y: dot.y }); if (trail.length > 14) trail.shift();
  }

  function draw(dt) {
    const { ctx, W, H } = g, now = performance.now();
    ctx.clearRect(0, 0, W, H);
    scene(ctx, dt, now);
    if (missFlash > 0) { missFlash -= dt; ctx.fillStyle = 'rgba(230,57,70,.1)'; ctx.fillRect(0, 0, W, H); }
    // trail + dot
    for (let i = 0; i < trail.length; i++) {
      const t = trail[i]; ctx.globalAlpha = (i / trail.length) * 0.45;
      ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(t.x, t.y, 3 + (i / trail.length) * 5, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawDot(ctx, dot.x, dot.y, 1 + Math.sin(now / 90) * 0.12);
    // paw-print bursts
    for (const b of bursts) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.9; b.vy *= 0.9; b.a -= dt * (b.miss ? 2 : 1.6);
      ctx.globalAlpha = clamp(b.a, 0, 1);
      pawPrint(ctx, b.x, b.y, b.s, b.miss ? 'rgba(108,117,125,.6)' : g.color, b.rot);
    }
    ctx.globalAlpha = 1;
    bursts = bursts.filter((b) => b.a > 0);
    pawUp = Math.max(0, pawUp - dt * 4);
    peekCat(ctx, W / 2, H - 48, 60, g.color, dot.x, dot.y, { paw: pawUp, happy: pawUp > 0.5, face: g.face });
    fx.draw(ctx, dt);
    floaters = drawFloaters(ctx, floaters, dt);
    if (!running && el === 0) {
      ctx.fillStyle = '#e9ddf5'; ctx.font = '17px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Тапай по красной точке!', W / 2, H - FLOOR - 70);
    }
    g.hudL.textContent = `🔴 ${score}${mult() > 1 ? `  ×${mult()}` : ''}`;
    g.hudR.textContent = `⏱ ${Math.ceil(Math.max(0, DURATION - el))}`;
  }

  function frame(ts) {
    if (g.isStopped()) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    el = (ts - t0) / 1000;
    update(dt); draw(dt);
    g.clock(DURATION - el);
    if (el >= DURATION) { running = false; back.release(); return g.finish(Math.min(MAX, score)); }
    requestAnimationFrame(frame);
  }

  // ---- the title scene: the name over the rules, the dot drawing slow loops on the floor, the cat's eyes after it, a swipe now and then
  function introFrame(ts) {
    if (!intro || running || g.isStopped()) { if (g.isStopped()) back.release(); return; }
    const { ctx, W, H } = g, now = performance.now(), dt = Math.min(0.05, (ts - intro.last) / 1000 || 0), t = still ? 0.8 : (now - intro.t0) / 1000;
    intro.last = ts;
    const S = art.introSlots(W, H, intro.rects);
    if (!intro.logo || intro.key !== `${W}x${H}`) { intro.key = `${W}x${H}`; intro.logo = art.bakeLogo(art.LOGOS.laser.lines, art.LOGOS.laser, W, S.logo, dpr); }
    ctx.clearRect(0, 0, W, H);
    scene(ctx, dt, now);
    const cy = (S.below.top + H - FLOOR - 30) / 2, ay = Math.max(14, (H - FLOOR - 30 - S.below.top) * 0.32);
    const x = W / 2 + Math.sin(t * 0.9) * W * 0.34, y = cy + Math.sin(t * 1.8) * ay;
    intro.trail.push({ x, y }); if (intro.trail.length > 14) intro.trail.shift();
    intro.trail.forEach((p, i) => { ctx.globalAlpha = (i / intro.trail.length) * 0.45; ctx.fillStyle = '#ff3b3b'; ctx.beginPath(); ctx.arc(p.x, p.y, 3 + (i / intro.trail.length) * 5, 0, 7); ctx.fill(); });
    ctx.globalAlpha = 1;
    drawDot(ctx, x, y, 1 + Math.sin(now / 90) * 0.12);
    art.drawLogo(ctx, intro.logo, t, still);
    if (!still && (intro.swipe -= dt) <= 0) { intro.swipe = rnd(1.1, 1.8); pawUp = 1; fx.burst(x, y, ['#ff4d4d', '#ffd6d6', '#fff'], 6, { speed: 150, size: 4, max: 0.4 }); }
    pawUp = Math.max(0, pawUp - dt * 4);
    peekCat(ctx, W / 2, H - 48, 60, g.color, x, y, { paw: pawUp, happy: pawUp > 0.5, face: g.face });
    fx.draw(ctx, dt);
    requestAnimationFrame(introFrame);
  }

  return {
    preview() {
      art.lightHud(g);
      g.hudL.textContent = '🔴 0'; g.hudR.textContent = `⏱ ${DURATION}`;
      intro = { t0: performance.now(), last: 0, swipe: 1.2, trail: [], rects: art.introRects(g) };
      requestAnimationFrame(introFrame);
    },
    start() { intro = null; pawUp = 0; running = true; t0 = performance.now(); last = t0; requestAnimationFrame(frame); },
  };
}

// ---------------------------------------------------------------- «Охота на мышей»
function miceGame(g) {
  const DURATION = 30, MAX = 1500, FLOOR = 110;
  let score = 0, combo = 0, t0 = 0, last = 0, running = false, el = 0, spawnAcc = 0.4, shake = 0, floaters = [], pawUp = 0, look = null;
  const holes = Array.from({ length: 9 }, () => ({ kind: null, t: 0, life: 0, hit: false, bonk: 0 }));

  function layout() {
    const { W, H } = g;
    const gw = Math.min(W - 24, 460), cw = gw / 3;
    const avail = H - 90 - FLOOR - 70;
    const ch = Math.min(cw * 1.1, avail / 3);
    const top = 90 + (avail - ch * 3) / 2;
    return holes.map((h, i) => ({ x: (W - gw) / 2 + cw * (i % 3 + 0.5), y: top + ch * (Math.floor(i / 3) + 0.72), rx: cw * 0.36, ry: cw * 0.13, cw }));
  }
  const pop = (h) => {
    if (!h.kind) return 0;
    const k = h.hit ? Math.max(0, 1 - h.bonk / 0.25) : h.t < 0.13 ? h.t / 0.13 : h.t > h.life - 0.13 ? Math.max(0, (h.life - h.t) / 0.13) : 1;
    if (h.hit) return k;
    const c = 1.7; const u = k - 1; return 1 + (c + 1) * u * u * u + c * u * u; // ease-out-back
  };

  g.canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!running || g.isStopped()) return;
    const p = canvasXY(g, e), L = layout();
    let best = -1, bd = 1e9;
    holes.forEach((h, i) => {
      if (!h.kind || h.hit || pop(h) < 0.25) return;
      const d = Math.hypot(p.x - L[i].x, p.y - (L[i].y - L[i].cw * 0.28));
      if (d < L[i].cw * 0.5 && d < bd) { bd = d; best = i; }
    });
    if (best < 0) return;
    const h = holes[best], P = L[best];
    h.hit = true; h.bonk = 0; pawUp = 1; look = P;
    if (h.kind === 'dog') {
      score = Math.max(0, score - 20); combo = 0; shake = 0.35; hapticN('error');
      g.sound('woof', { vol: 0.95, rate: rnd(0.96, 1.06) });
      floaters.push({ x: P.x, y: P.y - P.cw * 0.6, t: 'Гав! −20', c: '#e63946', a: 1.2 });
    } else {
      combo++;
      const pts = h.kind === 'gold' ? 30 : 10 + Math.min(10, Math.floor(combo / 3) * 2);
      score = Math.min(MAX, score + pts);
      haptic(h.kind === 'gold' ? 'heavy' : 'light');
      if (h.kind === 'gold') { g.combo(combo, 'pi', { vol: 0.9, rate: 1.12 }); g.sound('sparkle', { vol: 0.8, delay: 0.03 }); }
      else g.combo(combo, 'pi', { vol: 0.85 });
      floaters.push({ x: P.x, y: P.y - P.cw * 0.6, t: `+${pts}`, c: h.kind === 'gold' ? '#f4a300' : '#2a9d8f', a: 1 });
    }
  });

  function update(dt) {
    const k = clamp(el / DURATION, 0, 1);
    spawnAcc -= dt;
    if (spawnAcc <= 0) {
      spawnAcc = rnd(0.42, 0.75) * (1 - k * 0.35);
      const free = holes.filter((h) => !h.kind);
      if (free.length > 2) {
        const h = free[Math.floor(Math.random() * free.length)];
        const r = Math.random();
        h.kind = r < 0.06 ? 'gold' : r < 0.06 + 0.13 + k * 0.1 ? 'dog' : 'mouse';
        h.t = 0; h.hit = false; h.bonk = 0;
        h.life = (1.2 - k * 0.6) * rnd(0.85, 1.1) + (h.kind === 'dog' ? 0.3 : 0);
        h.life = clamp(h.life, 0.6, 1.5);
        look = layout()[holes.indexOf(h)];
      }
    }
    for (const h of holes) {
      if (!h.kind) continue;
      h.t += dt;
      if (h.hit) { h.bonk += dt; if (h.bonk > 0.3) h.kind = null; }
      else if (h.t >= h.life) {
        if (h.kind === 'mouse') combo = 0;
        if (h.kind !== 'dog') g.sound('rustle', { vol: 0.8, rate: rnd(0.9, 1.15) }); // a mouse dives back into its hole
        h.kind = null;
      }
    }
  }

  function draw(dt) {
    const { ctx, W, H } = g;
    ctx.save();
    ctx.clearRect(-20, -20, W + 40, H + 40);
    if (shake > 0) { shake -= dt; ctx.translate(rnd(-7, 7), rnd(-7, 7)); }
    // grass lawn
    const lw = Math.min(W - 16, 520); ctx.fillStyle = '#d8f3dc'; roundRect(ctx, (W - lw) / 2, 76, lw, H - 76 - FLOOR - 40, 28); ctx.fill();
    floorBand(ctx, W, H, FLOOR);
    const L = layout();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    holes.forEach((h, i) => {
      const P = L[i];
      ctx.fillStyle = '#b7e4c7'; ctx.beginPath(); ctx.ellipse(P.x, P.y + 6, P.rx * 1.3, P.ry * 1.9, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#c69c6d'; ctx.beginPath(); ctx.ellipse(P.x, P.y + 2, P.rx * 1.12, P.ry * 1.45, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#3d2817'; ctx.beginPath(); ctx.ellipse(P.x, P.y, P.rx, P.ry, 0, 0, 7); ctx.fill();
      const k = pop(h);
      if (h.kind && k > 0) {
        const size = P.cw * 0.56;
        const ey = P.y + size * 0.55 - k * size * 1.05;
        ctx.save();
        ctx.beginPath(); ctx.moveTo(P.x + P.rx, P.y); ctx.lineTo(P.x + P.rx, P.y - P.cw * 1.2); ctx.lineTo(P.x - P.rx, P.y - P.cw * 1.2); ctx.lineTo(P.x - P.rx, P.y);
        ctx.ellipse(P.x, P.y, P.rx, P.ry, 0, Math.PI, 0, true); ctx.closePath(); ctx.clip();
        if (h.kind === 'gold') {
          const gl = ctx.createRadialGradient(P.x, ey, 0, P.x, ey, size * 0.9);
          gl.addColorStop(0, 'rgba(255,214,10,.85)'); gl.addColorStop(1, 'rgba(255,214,10,0)');
          ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(P.x, ey, size * 0.9, 0, 7); ctx.fill();
        }
        ctx.font = `${size}px ${EMOJI_FONT}`;
        if (h.hit) { ctx.translate(P.x, ey); ctx.scale(1.15, 0.8); ctx.fillText(h.kind === 'dog' ? '🐶' : '🐭', 0, 0); }
        else ctx.fillText(h.kind === 'dog' ? '🐶' : '🐭', P.x, ey);
        ctx.restore();
        if (h.kind === 'gold' && !h.hit) { ctx.font = `${size * 0.45}px ${EMOJI_FONT}`; ctx.fillText('⭐', P.x + size * 0.45, ey - size * 0.5); }
        if (h.hit && h.kind !== 'dog') { ctx.font = `${size * 0.5}px ${EMOJI_FONT}`; ctx.globalAlpha = k; ctx.fillText('💫', P.x, ey - size * 0.6); ctx.globalAlpha = 1; }
      }
      // front rim of the hole
      ctx.strokeStyle = '#a77b4f'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(P.x, P.y, P.rx, P.ry, 0, 0, Math.PI); ctx.stroke();
    });
    pawUp = Math.max(0, pawUp - dt * 4);
    const lk = look || { x: W / 2, y: H / 2 };
    peekCat(ctx, W / 2, H - 46, 58, g.color, lk.x, lk.y, { paw: pawUp, happy: pawUp > 0.5, face: g.face });
    floaters = drawFloaters(ctx, floaters, dt);
    if (!running && el === 0) {
      ctx.fillStyle = '#6c757d'; ctx.font = '17px system-ui, sans-serif';
      ctx.fillText('Хватай мышек, не трогай пса!', W / 2, H - FLOOR - 56);
    }
    ctx.restore();
    g.hudL.textContent = `🐭 ${score}${combo >= 3 ? `  🔥${combo}` : ''}`;
    g.hudR.textContent = `⏱ ${Math.ceil(Math.max(0, DURATION - el))}`;
  }

  function frame(ts) {
    if (g.isStopped()) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    el = (ts - t0) / 1000;
    update(dt); draw(dt);
    g.clock(DURATION - el);
    if (el >= DURATION) { running = false; return g.finish(Math.min(MAX, score)); }
    requestAnimationFrame(frame);
  }

  return {
    preview() { draw(0); },
    start() { running = true; t0 = performance.now(); last = t0; requestAnimationFrame(frame); },
  };
}

// ---------------------------------------------------------------- «Кошачья память»
function memoryGame(g) {
  const FACES = ['🐟', '🧶', '🐭', '🥛', '🐾', '🎀', '🧀', '🪶'];
  const LIMIT = 60, MIN_SEC = 8.5, FLOOR = 100;
  const deck = FACES.concat(FACES).map((f) => ({ f, up: false, done: false, open: 0, glow: 0 }));
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]]; }
  let first = -1, second = -1, lock = 0, mistakes = 0, pairs = 0, t0 = 0, last = 0, el = 0, running = false;
  let doneAt = 0, result = null, floaters = [], happy = 0, lookAt = null;
  let streak = 0; // pairs in a row, for the sound only (comboVoice): a wrong card starts it over

  function layout() {
    const { W, H } = g;
    const gap = 10, availH = H - 80 - FLOOR - 40;
    let cw = Math.min((W - 24 - gap * 3) / 4, 110), ch = cw * 1.22;
    if (ch * 4 + gap * 3 > availH) { ch = (availH - gap * 3) / 4; cw = ch / 1.22; }
    const x0 = (W - (cw * 4 + gap * 3)) / 2, y0 = 80 + (availH - (ch * 4 + gap * 3)) / 2;
    return deck.map((c, i) => ({ x: x0 + (i % 4) * (cw + gap), y: y0 + Math.floor(i / 4) * (ch + gap), w: cw, h: ch }));
  }
  const scoreNow = () => clamp(Math.round(1200 - 12 * el - 25 * mistakes), 0, 1200);

  g.canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!running || g.isStopped() || result !== null || lock > 0) return;
    const p = canvasXY(g, e);
    const i = layout().findIndex((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
    if (i < 0 || deck[i].up || deck[i].done) return;
    deck[i].up = true; haptic('light');
    g.sound('flip', { vol: 0.8, rate: rnd(0.94, 1.08) });
    const R = layout()[i]; lookAt = { x: R.x + R.w / 2, y: R.y + R.h / 2 };
    if (first < 0) { first = i; return; }
    second = i;
    if (deck[first].f === deck[second].f) {
      deck[first].done = deck[second].done = true; deck[first].glow = deck[second].glow = 1;
      pairs++; happy = 0.8; haptic('medium');
      streak++;
      g.combo(streak, 'chime', { chord: 'self', delay: 0.1, vol: 0.9 });
      floaters.push({ x: lookAt.x, y: R.y, t: 'Пара!', c: '#2a9d8f', a: 1 });
      first = second = -1;
      if (pairs === FACES.length) { result = scoreNow(); doneAt = el; hapticN('success'); g.fanfare(result, 0.45); } // all found: the fanfare now
    } else {
      mistakes++; lock = 0.7; hapticN('warning');
      streak = 0;
      g.sound('bom', { delay: 0.12, vol: 0.9 });
    }
  });

  function drawCard(ctx, c, r, dt) {
    c.open += ((c.up || c.done ? 1 : 0) - c.open) * Math.min(1, dt * 14);
    c.glow = Math.max(0, c.glow - dt * 1.5);
    const sx = Math.abs(Math.cos(c.open * Math.PI));
    const face = c.open > 0.5;
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    const s = 1 + Math.sin(c.glow * Math.PI) * 0.08;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(Math.max(0.02, sx) * s, s);
    ctx.fillStyle = 'rgba(0,0,0,.12)'; roundRect(ctx, -r.w / 2, -r.h / 2 + 4, r.w, r.h, 14); ctx.fill();
    if (face) {
      ctx.fillStyle = c.done ? '#e9fbe9' : '#fff'; roundRect(ctx, -r.w / 2, -r.h / 2, r.w, r.h, 14); ctx.fill();
      ctx.strokeStyle = c.done ? '#80ed99' : '#ffd6a5'; ctx.lineWidth = 3; ctx.stroke();
      ctx.globalAlpha = c.done ? 0.85 : 1;
      ctx.font = `${r.w * 0.52}px ${EMOJI_FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(c.f, 0, 2);
      ctx.globalAlpha = 1;
    } else {
      const grad = ctx.createLinearGradient(0, -r.h / 2, 0, r.h / 2);
      grad.addColorStop(0, g.color); grad.addColorStop(1, shade(g.color, -0.18));
      ctx.fillStyle = grad; roundRect(ctx, -r.w / 2, -r.h / 2, r.w, r.h, 14); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,.7)'; ctx.lineWidth = 3; roundRect(ctx, -r.w / 2 + 5, -r.h / 2 + 5, r.w - 10, r.h - 10, 10); ctx.stroke();
      ctx.globalAlpha = 0.5; pawPrint(ctx, 0, 2, r.w * 0.3, '#fff'); ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function draw(dt) {
    const { ctx, W, H } = g;
    ctx.clearRect(0, 0, W, H);
    floorBand(ctx, W, H, FLOOR);
    const L = layout();
    deck.forEach((c, i) => drawCard(ctx, c, L[i], dt));
    happy = Math.max(0, happy - dt);
    const lk = lookAt || { x: W / 2, y: H / 2 };
    peekCat(ctx, W / 2, H - 42, 54, g.color, lk.x, lk.y, { paw: happy > 0.4 ? 1 : 0, happy: happy > 0 || result !== null, face: g.face });
    floaters = drawFloaters(ctx, floaters, dt);
    if (result !== null) {
      ctx.fillStyle = '#2a9d8f'; ctx.font = 'bold 20px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Все пары найдены! 🎉', W / 2, H - FLOOR - 24);
    } else if (!running && el === 0) {
      ctx.fillStyle = '#6c757d'; ctx.font = '17px system-ui, sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('Найди все пары', W / 2, H - FLOOR - 24);
    }
    const t = result !== null ? doneAt : el;
    g.hudL.textContent = `✨ ${pairs}/8  ❌ ${mistakes}`;
    g.hudR.textContent = `⏱ ${Math.ceil(Math.max(0, LIMIT - t))}`;
  }

  function frame(ts) {
    if (g.isStopped()) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    el = (ts - t0) / 1000;
    if (lock > 0) {
      lock -= dt;
      if (lock <= 0 && second >= 0) { deck[first].up = deck[second].up = false; first = second = -1; }
    }
    draw(dt);
    if (result === null) g.clock(LIMIT - el);
    if (result !== null && el >= Math.max(MIN_SEC, doneAt + 0.6)) { running = false; return g.finish(result); }
    if (result === null && el >= LIMIT) { running = false; return g.finish(40 * pairs); }
    requestAnimationFrame(frame);
  }

  return {
    preview() { draw(0); },
    start() { running = true; t0 = performance.now(); last = t0; requestAnimationFrame(frame); },
  };
}

function shade(hex, k) {
  const n = parseInt(String(hex).replace('#', '').padEnd(6, '0').slice(0, 6), 16);
  const f = (v) => clamp(Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k), 0, 255);
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// ---------------------------------------------------------------- «Котики в ряд» (the board itself: public/match3.js)
// Five furs drawn as the game's own cats (catHeadSVG), each on a tile of its own colour so they differ at a glance; a bomb
// wears a collar, glows and shows what it does in its corner; the ball of yarn is wound of all five colours. The pictures
// are baked into small canvases once per cell size: a frame only copies them.
export const M3_FURS = [
  { look: { fur: '#f39a4c', pattern: 'tabby', eyes: '#7cc45a', ears: 'normal', coat: 'short', nose: '#f59aab' }, tile: '#ffd4a8', ring: '#f08427', ink: '#b9560c' },
  { look: { fur: '#9a9a9a', pattern: 'solid', eyes: '#f2c230', ears: 'fold', coat: 'short', nose: '#3b2b2b' }, tile: '#cfe3fa', ring: '#4d8ed8', ink: '#245f9e' },
  { look: { fur: '#2e2a2b', pattern: 'solid', eyes: '#f2c230', ears: 'normal', coat: 'short', nose: '#3b2b2b' }, tile: '#e2d5fb', ring: '#8456d8', ink: '#55309e' },
  { look: { fur: '#f7f3ee', pattern: 'solid', eyes: '#5aa9e6', ears: 'normal', coat: 'fluffy', nose: '#f59aab' }, tile: '#ffcfe0', ring: '#e4578f', ink: '#ad2862' },
  { look: { fur: '#7a4a2e', pattern: 'pointed', eyes: '#5aa9e6', ears: 'big', coat: 'short', nose: '#3b2b2b' }, tile: '#c9eed5', ring: '#2f9f5c', ink: '#1b6e3e' },
];
const M3_YARN = { tile: '#fff1dc', ring: '#ff5fa2', ink: '#c2185b' };
/** Said once a game, when the first bomb of that fur (or the first ball) appears. */
const M3_NOTE = ['↔ вся строка', '↕ весь столбец', 'всё вокруг', 'соседи станут белыми', '✖ две диагонали'];
const M3_POP = 240, M3_SWAP = 120, M3_G = 95; // ms, ms, cells/s² of the fall
/** How big a wave of «Котики в ряд» sounds (comboVoice): its step in the cascade, one more for each bomb going off in it (two
 *  at most), two for a ball of yarn, four for two balls at once. A plain row in the first wave is the lowest meow. */
export function waveCombo(w) {
  const kinds = (w.blasts || []).map((b) => b.kind);
  return w.k + Math.min(2, kinds.filter((k) => BLAST.includes(k)).length) + (kinds.includes('all') ? 4 : kinds.includes('yarn') ? 2 : 0);
}

/** Tiles for one cell size: { cat: [5], happy: [5], bomb: [5], yarn, glow: [5 + yarn] }. heads: [[normal, happy] × 5] or null. */
function bakeM3(S, dpr, heads) {
  const canvas = (size = S) => {
    const c = document.createElement('canvas');
    c.width = c.height = Math.round(size * dpr);
    const x = c.getContext('2d');
    x.scale(dpr, dpr);
    return [c, x];
  };
  const k = (S * 0.86) / 132; // the head with its whiskers is ~132 units wide in catHeadSVG's viewBox
  const X = (v) => S / 2 + v * k, Y = (v) => S / 2 + (v + 13) * k;
  const pad = S * 0.045, r = S * 0.27, h = S - 2 * pad;
  function tile(x, f, bomb) {
    roundRect(x, pad, pad + S * 0.045, h, h - S * 0.045, r); x.fillStyle = bomb ? f.ink : f.ring; x.globalAlpha = bomb ? 0.9 : 0.42; x.fill();
    x.globalAlpha = 1;
    const gr = x.createLinearGradient(0, pad, 0, S - pad);
    gr.addColorStop(0, bomb ? shade(f.ring, 0.55) : shade(f.tile, 0.45));
    gr.addColorStop(1, bomb ? f.ring : f.tile);
    roundRect(x, pad, pad, h, h - S * 0.045, r); x.fillStyle = gr; x.fill();
    if (bomb) { x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = Math.max(1.5, S * 0.045); roundRect(x, pad + S * 0.05, pad + S * 0.05, h - S * 0.1, h - S * 0.145, r * 0.8); x.stroke(); }
  }
  function head(x, f, im) {
    if (im && im.complete && im.naturalWidth) { x.drawImage(im, X(-80), Y(-104), 160 * k, 168 * k); return; }
    x.fillStyle = f.look.fur; x.strokeStyle = 'rgba(0,0,0,.25)'; x.lineWidth = 2; // a plain face until the pictures are decoded
    x.beginPath(); x.arc(S / 2, S / 2 + S * 0.04, S * 0.3, 0, 7); x.fill(); x.stroke();
  }
  function badge(x, f, c) { // what the bomb does, in its bottom right corner
    const R = S * 0.165, bx = S - pad - R * 0.9, by = S - pad - S * 0.045 - R * 0.9;
    x.fillStyle = f.ink; x.strokeStyle = '#fff'; x.lineWidth = Math.max(1.2, S * 0.035);
    x.beginPath(); x.arc(bx, by, R, 0, 7); x.fill(); x.stroke();
    x.strokeStyle = '#fff'; x.fillStyle = '#fff'; x.lineWidth = Math.max(1.4, R * 0.24); x.lineCap = 'round'; x.lineJoin = 'round';
    const a = R * 0.55, t = R * 0.3;
    const arrow = (dx, dy) => { // a line through the middle with heads at both ends
      x.beginPath(); x.moveTo(bx - dx * a, by - dy * a); x.lineTo(bx + dx * a, by + dy * a);
      for (const s of [-1, 1]) { const ex = bx + s * dx * a, ey = by + s * dy * a; x.moveTo(ex - s * dx * t - dy * t, ey - s * dy * t - dx * t); x.lineTo(ex, ey); x.lineTo(ex - s * dx * t + dy * t, ey - s * dy * t + dx * t); }
      x.stroke();
    };
    if (c === 0) arrow(1, 0);
    else if (c === 1) arrow(0, 1);
    else if (c === 2) { x.strokeRect(bx - a * 0.8, by - a * 0.8, a * 1.6, a * 1.6); x.beginPath(); x.arc(bx, by, R * 0.13, 0, 7); x.fill(); }
    else if (c === 4) { x.beginPath(); x.moveTo(bx - a * 0.75, by - a * 0.75); x.lineTo(bx + a * 0.75, by + a * 0.75); x.moveTo(bx + a * 0.75, by - a * 0.75); x.lineTo(bx - a * 0.75, by + a * 0.75); x.stroke(); }
    else { x.beginPath(); x.moveTo(bx, by - a * 1.05); x.bezierCurveTo(bx + a * 0.95, by - a * 0.05, bx + a * 0.8, by + a * 0.95, bx, by + a * 0.95); x.bezierCurveTo(bx - a * 0.8, by + a * 0.95, bx - a * 0.95, by - a * 0.05, bx, by - a * 1.05); x.fill(); }
  }
  function collar(x, f) {
    x.lineCap = 'round';
    x.strokeStyle = f.ink; x.lineWidth = 8 * k;
    x.beginPath(); x.moveTo(X(-31), Y(27)); x.quadraticCurveTo(X(0), Y(47), X(31), Y(27)); x.stroke();
    x.fillStyle = '#ffd60a'; x.strokeStyle = '#b88a00'; x.lineWidth = 2.4 * k;
    x.beginPath(); x.arc(X(0), Y(43), 8.5 * k, 0, 7); x.fill(); x.stroke();
  }
  const out = { cat: [], happy: [], bomb: [], glow: [], S };
  M3_FURS.forEach((f, c) => {
    for (const [key, bomb, happy] of [['cat', false, 0], ['happy', false, 1], ['bomb', true, 0]]) {
      const [cv, x] = canvas();
      tile(x, f, bomb); head(x, f, heads?.[c][happy]);
      if (bomb) { collar(x, f); badge(x, f, c); }
      out[key][c] = cv;
    }
  });
  // the ball of yarn: a strand of every fur's colour, a loose end
  const [yc, y] = canvas();
  tile(y, M3_YARN, false);
  const cx = S / 2, cy = S / 2 + S * 0.01, R = S * 0.3;
  y.save(); y.beginPath(); y.arc(cx, cy, R, 0, 7);
  const bg = y.createRadialGradient(cx - R * 0.3, cy - R * 0.35, R * 0.1, cx, cy, R); bg.addColorStop(0, '#fffaf4'); bg.addColorStop(1, '#ffd9e8');
  y.fillStyle = bg; y.fill(); y.clip();
  y.lineWidth = Math.max(1.6, S * 0.06); y.lineCap = 'round';
  M3_FURS.forEach((f, i) => { y.strokeStyle = f.ring; y.beginPath(); y.ellipse(cx, cy, R * 1.05, R * 0.42, (i / 5) * Math.PI, 0, 7); y.stroke(); });
  y.restore();
  y.strokeStyle = M3_YARN.ink; y.lineWidth = Math.max(1, S * 0.03); y.beginPath(); y.arc(cx, cy, R, 0, 7); y.stroke();
  y.strokeStyle = M3_FURS[3].ring; y.lineWidth = Math.max(1.4, S * 0.045);
  y.beginPath(); y.moveTo(cx + R * 0.7, cy + R * 0.72); y.bezierCurveTo(cx + R * 1.15, cy + R * 1.05, cx + R * 1.35, cy + R * 0.55, cx + R * 1.45, cy + R * 0.95); y.stroke();
  y.fillStyle = 'rgba(255,255,255,.85)'; y.beginPath(); y.ellipse(cx - R * 0.42, cy - R * 0.45, R * 0.2, R * 0.12, -0.6, 0, 7); y.fill();
  out.yarn = yc;
  // a soft halo that pulses under bombs and balls
  [...M3_FURS, M3_YARN].forEach((f, i) => {
    const [gc, gx] = canvas(S * 1.6);
    const gr = gx.createRadialGradient(S * 0.8, S * 0.8, S * 0.3, S * 0.8, S * 0.8, S * 0.8);
    gr.addColorStop(0, `${f.ring}00`); gr.addColorStop(0.45, `${f.ring}cc`); gr.addColorStop(1, `${f.ring}00`);
    gx.fillStyle = gr; gx.fillRect(0, 0, S * 1.6, S * 1.6);
    out.glow[i] = gc;
  });
  return out;
}

/** A four-point sparkle. */
function sparkle(ctx, x, y, s, color, rot) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? s * 0.32 : s; ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  ctx.closePath(); ctx.fill(); ctx.restore();
}

function match3Game(g) {
  const DURATION = 60, HINT_MS = 5000, MAX = GAMES.match3.max;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  let board = newBoard();
  let sprites = new Map(), steps = [], parts = [], fx = [], floaters = [], notes = [], banner = null;
  let score = 0, shown = 0, t0 = 0, last = 0, el = 0, running = false, ended = false, finished = false, busy = false;
  let selected = -1, drag = null, hint = null, idleSince = 0, shake = null, happyUntil = 0, pawUp = 0, look = null;
  const noted = new Set();
  // the look (public/games-art.js): a cosy room round the board, the board on a wooden tray, dust in the window's light, the rim
  // glowing warm on a cascade, the title
  const back = art.backdrop(g), still = art.calm(), dust = art.motes(12, 4);
  let tray = null, rim = 0, intro = null;

  // the five heads, normal and happy, decoded once
  let decoded = false, tiles = null;
  const heads = M3_FURS.map((f) => [false, true].map((happy) => {
    const im = new Image();
    im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(catHeadSVG({ look: f.look }, { size: 240, happy }))}`;
    return im;
  }));
  Promise.all(heads.flat().map((im) => (im.decode ? im.decode() : Promise.resolve()).catch(() => {}))).then(() => {
    decoded = true; tiles = null;
    if (!running && !g.isStopped() && !intro) draw(0);
  });

  function layout() {
    const { W, H } = g;
    const top = 64, floor = clamp(H * 0.14, 70, 120);
    const availH = H - top - floor - 12;
    const S = Math.max(24, Math.floor(Math.min((W - 16) / COLS, availH / ROWS, 64)));
    const bw = S * COLS, bh = S * ROWS;
    return { S, bw, bh, floor, cat: clamp(floor * 0.5, 34, 58), x0: Math.round((W - bw) / 2), y0: Math.round(top + Math.max(0, (availH - bh) * 0.35)) };
  }
  const cellPx = (L, col, row) => ({ x: L.x0 + (col + 0.5) * L.S, y: L.y0 + (row + 0.5) * L.S });
  const cellOf = (i) => ({ col: i % COLS, row: Math.floor(i / COLS) });
  const make = (x, i, row = Math.floor(i / COLS)) => ({ id: x.id, c: x.c, k: x.k || 'cat', col: i % COLS, row, tw: null, pop: 0, born: 0, flash: 0, land: 0, wob: 0, happy: false });
  const reset = () => { sprites = new Map(board.cells.map((x, i) => [x.id, make(x, i)])); };
  reset();

  const later = (ms, fn) => steps.push({ at: performance.now() + ms, fn });
  const inOut = (p) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);
  function tween(sp, to, d, ease = inOut, fall = false) {
    const { col, row } = cellOf(to);
    sp.tw = { c0: sp.col, r0: sp.row, c1: col, r1: row, t0: performance.now(), d, ease, fall };
  }
  const fallMs = (rows) => (rows > 0 ? Math.sqrt((2 * rows) / M3_G) * 1000 : 0);

  /** The board and its pictures must agree after every move: whatever went astray is put where the board says. */
  function sync() {
    const ids = new Set();
    board.cells.forEach((x, i) => {
      ids.add(x.id);
      const sp = sprites.get(x.id) || make(x, i), col = i % COLS, row = Math.floor(i / COLS);
      Object.assign(sp, { c: x.c, k: x.k, pop: 0, happy: false });
      if (!(sp.tw && sp.tw.c1 === col && sp.tw.r1 === row)) Object.assign(sp, { col, row, tw: null }); // a late frame: let it land
      sprites.set(x.id, sp);
    });
    for (const id of [...sprites.keys()]) if (!ids.has(id)) sprites.delete(id);
  }

  function burst(L, sp) {
    if (parts.length > 420) return;
    const { x, y } = cellPx(L, sp.col, sp.row);
    const color = sp.k === 'yarn' ? M3_YARN.ring : M3_FURS[sp.c].ring;
    for (let i = 0; i < 5; i++) {
      const a = rnd(0, Math.PI * 2), v = rnd(70, 170);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 50, life: 0, max: rnd(0.35, 0.65), c: i ? color : '#fff', s: rnd(2.5, 4.8), paw: false, rot: a });
    }
    if (Math.random() < 0.45) parts.push({ x, y, vx: rnd(-40, 40), vy: rnd(-130, -70), life: 0, max: 0.75, c: color, s: L.S * 0.2, paw: true, rot: rnd(-0.6, 0.6) });
  }

  /** Sparks that fly out of a bomb the way it blows: along the row, the column, the diagonals, or all around. */
  function sparks(L, bl) {
    const { x, y } = cellPx(L, bl.col, bl.row);
    const color = bl.c >= 0 ? M3_FURS[bl.c].ring : M3_YARN.ring;
    const dirs = bl.kind === 'row' ? [0, Math.PI] : bl.kind === 'col' ? [Math.PI / 2, -Math.PI / 2] : bl.kind === 'diag' ? [1, 3, 5, 7].map((k) => (k * Math.PI) / 4)
      : Array.from({ length: 10 }, (_, k) => (k * Math.PI) / 5);
    for (const a of dirs) for (let n = 0; n < (dirs.length > 4 ? 1 : 4); n++) {
      const v = rnd(380, 720);
      parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: rnd(0.3, 0.5), c: n % 2 ? '#fff' : color, s: rnd(3.5, 6), paw: false, rot: a, drag: true });
    }
  }

  function popWave(w) {
    const now = performance.now(), L = layout();
    for (const x of w.cleared) { const sp = sprites.get(x.id); if (sp) { sp.pop = now; sp.happy = true; burst(L, sp); } }
    const many = w.blasts.length > 3; // a ball with a bomb sets off a dozen: draw them lighter
    for (const bl of w.blasts) if (bl.kind !== 'bombs') { fx.push({ ...bl, t0: now, d: bl.kind === 'yarn' || bl.kind === 'all' ? 560 : 440, many }); if (!many) sparks(L, bl); }
    for (const p of w.pops) floaters.push({ ...cellPx(L, p.col, p.row), t: `+${p.pts}`, c: M3_FURS[p.c].ink, a: 1.15 });
    const blastPts = w.blasts.reduce((a, bl) => a + bl.pts, 0);
    if (blastPts > 0) { const bl = w.blasts[0]; floaters.push({ ...cellPx(L, bl.col, bl.row - 0.5), t: `+${blastPts}`, c: bl.c >= 0 ? M3_FURS[bl.c].ink : M3_YARN.ink, a: 1.4 }); }
    score += w.points;
    if (w.k >= 2) banner = { t: `Мурр ×${w.k}!`, t0: now, d: 950, c: '#f08427' };
    if (w.k >= 2 || w.blasts.length) rim = Math.max(rim, w.k >= 3 || w.blasts.some((b) => b.kind === 'yarn' || b.kind === 'all') ? 1 : 0.6);
    const kinds = w.blasts.map((b) => b.kind);
    const yarn = kinds.includes('yarn') || kinds.includes('all');
    if (yarn) hapticN('success');
    else if (kinds.length) haptic('medium');
    else haptic('light');
    // the cats' piano: the wave's meow a step higher each cascade and each blast in it, a chord of meows from 5 (waveCombo)
    g.combo(waveCombo(w), 'mew', { chord: 'self', vol: 0.9, max: 8 });
    const booms = kinds.filter((k) => BLAST.includes(k)).length + (kinds.includes('all') ? 4 : 0);
    if (booms) g.sound('boom', { vol: booms > 3 ? 1 : 0.85, rate: booms > 3 ? 0.86 : rnd(0.94, 1.06), max: 2 });
    if (yarn) { // the ball: a harp's glissando, a choir of meows up the chord (two balls: from lower)
      g.sound('harp', { vol: 0.85 });
      (kinds.includes('all') ? [-5, 0, 4, 7, 12] : [0, 4, 7, 12]).forEach((st, i) => g.sound('mew', { rate: 2 ** (st / 12), vol: 0.5, delay: 0.12 + i * 0.07, max: 8 }));
    }
    if (kinds.length) shake = { t0: now, d: kinds.includes('all') ? 480 : yarn ? 340 : 230, amp: kinds.includes('all') ? 10 : yarn ? 6 : 4 };
    if (w.k >= 2 || kinds.length) { happyUntil = now + 1300; pawUp = 1; }
    const at = w.blasts[0] || w.pops[0];
    if (at) look = cellPx(L, at.col, at.row);
  }

  function newcomers(w) {
    const now = performance.now(), L = layout();
    for (const x of w.created) {
      const sp = make(x, x.i); sp.born = now; sprites.set(x.id, sp);
      const key = x.k === 'yarn' ? 'yarn' : x.c;
      if (!noted.has(key)) { noted.add(key); notes.push({ x: L.x0 + L.bw / 2, y: Math.max(62, L.y0 - L.S * 0.45), t: x.k === 'yarn' ? '🧶 клубок: поменяй с котиком' : `💣 ${M3_NOTE[x.c]}`, c: x.k === 'yarn' ? M3_YARN.ink : M3_FURS[x.c].ink, t0: now, d: 1900 }); }
    }
    for (const p of w.painted) { const sp = sprites.get(p.id); if (sp) { sp.c = WHITE; sp.flash = now; } }
    for (const by of new Set(w.painted.map((p) => p.by))) { // white paint runs from the bomb to every cat it repaints
      fx.push({ kind: 'paintTo', col: by % COLS, row: Math.floor(by / COLS), c: WHITE, cells: w.painted.filter((p) => p.by === by).map((p) => p.i), t0: now, d: 420 });
    }
    if (w.created.some((x) => x.k === 'bomb')) g.sound('fuse', { vol: 0.8 }); // a bomb is lit
    if (w.created.some((x) => x.k === 'yarn')) g.sound('harp', { vol: 0.6, rate: 1.19 }); // a ball is wound
    if (w.painted.length) g.sound('sparkle', { vol: 0.8, rate: 0.84 }); // white paint runs over the neighbours
  }

  function fallWave(w) {
    for (const f of w.falls) { const sp = sprites.get(f.id); if (sp) tween(sp, f.to, fallMs(Math.floor(f.to / COLS) - sp.row), (p) => p * p, true); }
    for (const s of w.spawns) {
      const sp = make({ ...s, k: 'cat' }, s.to, s.from);
      sprites.set(s.id, sp);
      tween(sp, s.to, fallMs(Math.floor(s.to / COLS) - s.from), (p) => p * p, true);
    }
  }

  /** Plays one move on the board at once, then shows it wave by wave. */
  function tryMove(a, c) {
    if (!running || busy || ended || !adjacent(a, c)) return;
    hint = null; selected = -1; idleSince = performance.now();
    const sa = sprites.get(board.cells[a].id), sc = sprites.get(board.cells[c].id);
    const res = play(board, a, c);
    busy = true;
    look = cellPx(layout(), c % COLS, Math.floor(c / COLS));
    tween(sa, c, M3_SWAP); tween(sc, a, M3_SWAP);
    if (!res) { // nothing matched: back again with a little shake
      haptic('soft');
      g.sound('bom', { vol: 0.5, rate: 1.5 });
      later(M3_SWAP + 10, () => { tween(sa, a, M3_SWAP); tween(sc, c, M3_SWAP); });
      later(2 * M3_SWAP + 20, () => { sa.wob = sc.wob = performance.now(); });
      later(2 * M3_SWAP + 220, done);
      return;
    }
    let t = M3_SWAP + 10;
    for (const w of res.waves) {
      if (w.converted?.length) {
        later(t, () => { const now = performance.now(); for (const x of w.converted) { const sp = sprites.get(x.id); if (sp) { sp.k = 'bomb'; sp.flash = now; } } haptic('medium'); g.sound('harp', { vol: 0.7, rate: 1.12 }); g.sound('fuse', { vol: 0.9 }); });
        t += 380;
      }
      later(t, () => popWave(w));
      t += M3_POP;
      if (w.created.length || w.painted.length) { later(t, () => newcomers(w)); t += w.painted.length ? 300 : 150; }
      later(t, () => fallWave(w));
      const longest = Math.max(0, ...w.falls.map((f) => Math.floor(f.to / COLS) - Math.floor(f.from / COLS)), ...w.spawns.map((s) => Math.floor(s.to / COLS) - s.from));
      t += fallMs(longest) + 60;
    }
    if (res.shuffled) {
      later(t, () => {
        banner = { t: 'Перемешиваю!', t0: performance.now(), d: 1200, c: '#3a86ff' };
        for (const m of res.shuffled) { const sp = sprites.get(m.id); if (sp && m.from !== m.to) tween(sp, m.to, 520); }
        g.sound('litter', { vol: 0.6 });
      });
      t += 700;
    }
    later(t, done);
  }
  function done() {
    busy = false; idleSince = performance.now();
    sync();
    if (ended) end();
  }
  function end() {
    if (finished) return;
    finished = true; selected = -1; hint = null; drag = null;
    later(450, () => g.finish(Math.min(MAX, score)));
  }

  // ---- the finger: drag a cat onto a neighbour, or tap one and then a neighbour
  const cellAt = (L, x, y) => {
    const c = Math.floor((x - L.x0) / L.S), r = Math.floor((y - L.y0) / L.S);
    return c >= 0 && c < COLS && r >= 0 && r < ROWS ? r * COLS + c : -1;
  };
  g.canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (!running || ended || g.isStopped()) return;
    const p = canvasXY(g, e), i = cellAt(layout(), p.x, p.y);
    idleSince = performance.now(); hint = null;
    if (i < 0) { selected = -1; return; }
    try { g.canvas.setPointerCapture(e.pointerId); } catch {}
    drag = { i, x: p.x, y: p.y, id: e.pointerId, moved: false };
  });
  g.canvas.addEventListener('pointermove', (e) => {
    if (!drag || drag.moved || e.pointerId !== drag.id) return;
    const L = layout(), p = canvasXY(g, e), dx = p.x - drag.x, dy = p.y - drag.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < L.S * 0.3) return;
    drag.moved = true;
    const r = Math.floor(drag.i / COLS), c = drag.i % COLS;
    const [nr, nc] = Math.abs(dx) > Math.abs(dy) ? [r, c + Math.sign(dx)] : [r + Math.sign(dy), c];
    if (nr >= 0 && nr < ROWS && nc >= 0 && nc < COLS) { selected = -1; tryMove(drag.i, nr * COLS + nc); }
  });
  const up = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag; drag = null;
    if (d.moved || busy || ended) return;
    if (selected < 0 || selected === d.i) selected = selected === d.i ? -1 : d.i;
    else if (adjacent(selected, d.i)) { const s = selected; selected = -1; tryMove(s, d.i); }
    else selected = d.i;
  };
  g.canvas.addEventListener('pointerup', up);
  g.canvas.addEventListener('pointercancel', (e) => { if (drag && e.pointerId === drag.id) drag = null; });
  g.canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });

  // ---- drawing
  function drawSprite(ctx, L, sp, now, ids) {
    let s = 1, sx = 1, sy = 1, a = 1, rot = 0, dx = 0;
    if (sp.tw) {
      const p = clamp((now - sp.tw.t0) / sp.tw.d, 0, 1), e = sp.tw.ease(p);
      sp.col = sp.tw.c0 + (sp.tw.c1 - sp.tw.c0) * e; sp.row = sp.tw.r0 + (sp.tw.r1 - sp.tw.r0) * e;
      if (p >= 1) { if (sp.tw.fall && sp.tw.r1 !== sp.tw.r0) sp.land = now; sp.tw = null; }
    }
    if (sp.pop) {
      const p = (now - sp.pop) / M3_POP;
      if (p >= 1) return false;
      s = p < 0.3 ? 1 + p * 0.6 : 1.18 * (1 - (p - 0.3) / 0.7); a = p < 0.55 ? 1 : 1 - (p - 0.55) / 0.45;
    }
    if (sp.born) { const p = Math.min(1, (now - sp.born) / 240); s *= p < 0.65 ? (p / 0.65) * 1.25 : 1.25 - 0.25 * ((p - 0.65) / 0.35); }
    if (sp.land) { const p = (now - sp.land) / 150; if (p < 1) { const q = Math.sin(p * Math.PI) * 0.1; sx = 1 + q; sy = 1 - q; } else sp.land = 0; }
    if (sp.wob) { const p = (now - sp.wob) / 220; if (p < 1) dx = Math.sin(p * Math.PI * 6) * L.S * 0.07 * (1 - p); else sp.wob = 0; }
    if (ids.hint.has(sp.id)) { rot = Math.sin(now / 90) * 0.13; s *= 1.05 + Math.sin(now / 180) * 0.03; }
    if (ids.picked.has(sp.id)) s *= 1.08;
    const { x, y } = cellPx(L, sp.col, sp.row);
    if (y < L.y0 - L.S) return true; // still above the board
    const S = L.S;
    if (sp.k !== 'cat' && !sp.pop) { // the glow of a bomb or a ball
      ctx.globalAlpha = 0.55 + 0.35 * Math.sin(now / 170 + sp.id);
      ctx.drawImage(tiles.glow[sp.k === 'yarn' ? 5 : sp.c], x - S * 0.8, y - S * 0.8, S * 1.6, S * 1.6);
    }
    const im = sp.k === 'yarn' ? tiles.yarn : sp.k === 'bomb' ? tiles.bomb[sp.c] : sp.happy ? tiles.happy[sp.c] : tiles.cat[sp.c];
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    ctx.translate(x + dx, y + S * 0.5 * (1 - sy)); ctx.rotate(rot); ctx.scale(s * sx, s * sy);
    ctx.drawImage(im, -S / 2, -S / 2, S, S);
    if (ids.picked.has(sp.id)) {
      roundRect(ctx, -S / 2 + 1, -S / 2 + 1, S - 2, S - 2, S * 0.28);
      ctx.strokeStyle = sp.k === 'yarn' ? M3_YARN.ink : M3_FURS[sp.c].ink; ctx.lineWidth = 6; ctx.stroke();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    }
    if (sp.flash) { const p = (now - sp.flash) / 380; if (p < 1) { ctx.globalAlpha = (1 - p) * 0.85; ctx.fillStyle = '#fff'; roundRect(ctx, -S / 2 + 2, -S / 2 + 2, S - 4, S - 4, S * 0.27); ctx.fill(); } else sp.flash = 0; }
    ctx.restore();
    return true;
  }

  function drawFx(ctx, L, now) {
    const S = L.S, bx = L.x0, by = L.y0;
    fx = fx.filter((f) => now < f.t0 + f.d);
    for (const f of fx) {
      const p = (now - f.t0) / f.d, { x, y } = cellPx(L, f.col, f.row);
      const color = f.c >= 0 ? M3_FURS[f.c].ring : M3_YARN.ring;
      ctx.save();
      ctx.globalAlpha = 1 - p;
      const beam = (x1, y1, x2, y2) => { // shoots out of the bomb, then thins away
        const q = Math.min(1, p * 4), w = S * 0.46 * (1 - p) + 2;
        const ax = x + (x1 - x) * q, ay = y + (y1 - y) * q, bx2 = x + (x2 - x) * q, by2 = y + (y2 - y) * q;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx2, by2);
        ctx.globalAlpha = (1 - p) * 0.35; ctx.strokeStyle = color; ctx.lineWidth = w * 2.2; ctx.stroke();
        ctx.globalAlpha = 1 - p * 0.7; ctx.lineWidth = w; ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = w * 0.42; ctx.stroke();
      };
      if (f.kind === 'row') beam(bx + S * 0.15, y, bx + L.bw - S * 0.15, y);
      else if (f.kind === 'col') beam(x, by + S * 0.15, x, by + L.bh - S * 0.15);
      else if (f.kind === 'diag') {
        const d = Math.max(L.bw, L.bh);
        beam(x - d, y - d, x + d, y + d); beam(x - d, y + d, x + d, y - d);
      } else if (f.kind === 'square') {
        const half = S * (0.5 + 1.0 * Math.min(1, p * 2.5));
        ctx.globalAlpha = (1 - p) * (f.many ? 0.12 : 0.3); ctx.fillStyle = color; roundRect(ctx, x - half, y - half, half * 2, half * 2, S * 0.3); ctx.fill();
        ctx.globalAlpha = (1 - p) * (f.many ? 0.5 : 1); ctx.strokeStyle = color; ctx.lineWidth = S * 0.12 * (1 - p) + 1.5; ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = S * 0.04 * (1 - p) + 0.5; ctx.stroke();
      } else if (f.kind === 'paintTo') {
        ctx.lineCap = 'round';
        for (const j of f.cells) {
          const to = cellPx(L, j % COLS, Math.floor(j / COLS)), q = Math.min(1, p * 2.5);
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (to.x - x) * q, y + (to.y - y) * q);
          ctx.strokeStyle = M3_FURS[3].ring; ctx.lineWidth = S * 0.16 * (1 - p) + 1; ctx.stroke();
          ctx.strokeStyle = '#fff'; ctx.lineWidth = S * 0.09 * (1 - p) + 0.5; ctx.stroke();
          ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + (to.x - x) * q, y + (to.y - y) * q, S * 0.12 * (1 - p) + 1, 0, 7); ctx.fill();
        }
      } else if (f.kind === 'paint') {
        for (const q of [0, 0.22]) {
          const pp = clamp(p - q, 0, 1), rr = S * (0.3 + 2.2 * pp);
          ctx.globalAlpha = (1 - pp) * 0.9; ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(x, y, rr, 0, 7); ctx.fill();
          ctx.strokeStyle = M3_FURS[3].ring; ctx.lineWidth = 3; ctx.stroke();
        }
      } else if (f.kind === 'yarn' || f.kind === 'all') {
        if (f.kind === 'all') { ctx.globalAlpha = (1 - p) * 0.75; ctx.fillStyle = '#fff'; ctx.fillRect(bx, by, L.bw, L.bh); ctx.globalAlpha = 1 - p; }
        ctx.lineWidth = Math.max(1.5, S * 0.06); ctx.lineCap = 'round';
        (f.cells || []).forEach((j, n) => {
          const to = cellPx(L, j % COLS, Math.floor(j / COLS)), q = Math.min(1, p * 2.2);
          ctx.strokeStyle = f.kind === 'all' ? M3_FURS[n % 5].ring : color;
          const mx = (x + to.x) / 2 + (to.y - y) * 0.25, my = (y + to.y) / 2 - (to.x - x) * 0.25;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(mx, my, x + (to.x - x) * q, y + (to.y - y) * q); ctx.stroke();
        });
      }
      ctx.restore();
    }
  }

  function drawParts(ctx, dt) {
    for (const p of parts) {
      p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.drag) { p.vx *= 0.9; p.vy *= 0.9; } else { p.vy += 300 * dt; p.vx *= 0.98; }
      const a = 1 - p.life / p.max;
      if (a <= 0) continue;
      ctx.globalAlpha = a;
      if (p.paw) pawPrint(ctx, p.x, p.y, p.s, p.c, p.rot); else sparkle(ctx, p.x, p.y, p.s, p.c, p.rot);
    }
    ctx.globalAlpha = 1;
    parts = parts.filter((p) => p.life < p.max);
  }

  function drawText(ctx, L, now) {
    notes = notes.filter((n) => now < n.t0 + n.d);
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (const n of notes) {
      const p = (now - n.t0) / n.d;
      ctx.font = `900 ${Math.round(clamp(L.S * 0.36, 14, 19))}px system-ui, sans-serif`;
      const w = ctx.measureText(n.t).width, x = clamp(n.x, w / 2 + 10, g.W - w / 2 - 10), y = n.y;
      ctx.globalAlpha = p > 0.8 ? (1 - p) / 0.2 : Math.min(1, p * 8);
      ctx.fillStyle = 'rgba(255,255,255,.94)'; roundRect(ctx, x - w / 2 - 9, y - 14, w + 18, 28, 14); ctx.fill();
      ctx.fillStyle = n.c; ctx.fillText(n.t, x, y + 1);
    }
    if (banner) {
      const p = (now - banner.t0) / banner.d;
      if (p >= 1) banner = null;
      else {
        const s = p < 0.14 ? 0.6 + (p / 0.14) * 0.5 : p < 0.24 ? 1.1 - ((p - 0.14) / 0.1) * 0.1 : 1;
        ctx.globalAlpha = p > 0.75 ? (1 - p) / 0.25 : 1;
        ctx.font = `900 ${Math.round(L.S * 0.8)}px system-ui, sans-serif`;
        const fit = Math.min(1, (L.bw * 0.9) / ctx.measureText(banner.t).width); // «Перемешиваю!» on a narrow board
        ctx.translate(L.x0 + L.bw / 2, L.y0 + L.bh * 0.45 - p * 16); ctx.scale(s * fit, s * fit);
        ctx.lineWidth = 8; ctx.strokeStyle = '#fff'; ctx.strokeText(banner.t, 0, 0);
        ctx.fillStyle = banner.c; ctx.fillText(banner.t, 0, 0);
      }
    }
    ctx.restore();
  }

  function draw(dt, now = performance.now()) {
    const { ctx, W, H } = g, L = layout();
    if (!tiles || tiles.S !== L.S || tiles.decoded !== decoded) { tiles = bakeM3(L.S, dpr, decoded ? heads : null); tiles.decoded = decoded; }
    ctx.clearRect(0, 0, W, H);
    back.draw(ctx, `${W}x${H}:${L.S}`, () => art.bakeRoom(W, H, L.floor, dpr, L));
    if (!tray || tray.key !== `${L.S}`) tray = { key: `${L.S}`, c: art.bakeTray(L, COLS, ROWS, dpr) };
    art.drawMotes(ctx, dust, { x0: 0, x1: W, y0: 0, y1: H - L.floor }, 'rgba(255,244,215,.95)', dt, now, still);
    pawUp = Math.max(0, pawUp - dt * 2.5);
    const lk = look || { x: W / 2, y: L.y0 + L.bh / 2 };
    peekCat(ctx, W / 2, H - L.cat * 0.82, L.cat, g.color, lk.x, lk.y, { paw: pawUp, happy: now < happyUntil || finished, face: g.face });
    ctx.save();
    if (shake && now < shake.t0 + shake.d) { const k = shake.amp * (1 - (now - shake.t0) / shake.d); ctx.translate(rnd(-k, k), rnd(-k, k)); }
    const px0 = L.x0 - 7, py0 = L.y0 - 7, pw = L.bw + 14, ph = L.bh + 14;
    ctx.drawImage(tray.c, px0, py0, pw, ph + 6);
    if (rim > 0) { art.trayGlow(ctx, L, rim); rim = Math.max(0, rim - dt * 1.8); }
    const ids = {
      hint: new Set(hint ? hint.map((i) => board.cells[i]?.id) : []),
      picked: new Set([selected, drag && !drag.moved ? drag.i : -1].filter((i) => i >= 0 && !busy).map((i) => board.cells[i]?.id)),
    };
    ctx.save(); roundRect(ctx, px0, py0, pw, ph, 22); ctx.clip();
    const gone = [];
    const order = [...sprites.values()].sort((p, q) => (p.pop ? 1 : 0) - (q.pop ? 1 : 0) || (p.k === 'cat' ? 0 : 1) - (q.k === 'cat' ? 0 : 1));
    for (const sp of order) if (!drawSprite(ctx, L, sp, now, ids)) gone.push(sp.id);
    for (const id of gone) sprites.delete(id);
    drawFx(ctx, L, now);
    ctx.restore();
    drawParts(ctx, dt);
    ctx.restore();
    floaters = drawFloaters(ctx, floaters, dt);
    drawText(ctx, L, now);
  }

  function frame(ts) {
    if (g.isStopped()) return;
    const dt = Math.min(0.05, (ts - last) / 1000 || 0);
    last = ts;
    const now = performance.now();
    el = (now - t0) / 1000;
    const due = steps.filter((s) => s.at <= now);
    if (due.length) { steps = steps.filter((s) => s.at > now); due.sort((p, q) => p.at - q.at).forEach((s) => s.fn()); }
    if (g.isStopped()) return back.release();
    if (!ended && el >= DURATION) { ended = true; selected = -1; drag = null; hint = null; if (!busy) end(); }
    if (!busy && !ended && !hint && now - idleSince > HINT_MS) { const all = findMoves(board); hint = all.length ? all[Math.floor(Math.random() * all.length)] : null; }
    if (shown < score) shown = Math.min(score, shown + Math.max(1, Math.ceil((score - shown) * dt * 9)));
    draw(dt, now);
    const left = Math.max(0, Math.ceil(DURATION - el));
    if (!ended) g.clock(DURATION - el);
    g.hudL.textContent = `💎 ${shown}`;
    g.hudR.textContent = `⏱ ${left}`;
    g.hudR.classList.toggle('hurry', left <= 10 && left > 0);
    requestAnimationFrame(frame);
  }

  if (typeof location !== 'undefined' && /[?&]dev\b/.test(location.search)) { // DEV: a test can read the board and lay its own
    window.__match3 = {
      rows: () => boardRows(board), moves: () => findMoves(board), busy: () => busy, score: () => score, banner: () => banner?.t || null, layout,
      load(rows, seed = Math.floor(Math.random() * 2 ** 32)) { board = boardFrom(rows, seed); reset(); hint = null; selected = -1; },
    };
  }

  // ---- the title scene: the name over the rules, the five cats in a row on the floor bobbing in a wave, one hopping with a sparkle
  // now and then, and her own cat peeking at them
  let introFx = null;
  function introFrame(ts) {
    if (!intro || running || g.isStopped()) { if (g.isStopped()) back.release(); return; }
    const { ctx, W, H } = g, L = layout(), now = performance.now(), dt = Math.min(0.05, (ts - intro.last) / 1000 || 0), t = still ? 0.8 : (now - intro.t0) / 1000;
    intro.last = ts;
    const S = art.introSlots(W, H, intro.rects);
    if (!intro.logo || intro.key !== `${W}x${H}`) { intro.key = `${W}x${H}`; intro.logo = art.bakeLogo(art.LOGOS.match3.lines, art.LOGOS.match3, W, S.logo, dpr); }
    const T = Math.round(clamp(W * 0.15, 40, 62));
    if (!intro.tiles || intro.tiles.S !== T || intro.tiles.decoded !== decoded) { intro.tiles = bakeM3(T, dpr, decoded ? heads : null); intro.tiles.decoded = decoded; }
    ctx.clearRect(0, 0, W, H);
    back.draw(ctx, `${W}x${H}:intro`, () => art.bakeRoom(W, H, L.floor, dpr));
    art.drawMotes(ctx, dust, { x0: 0, x1: W, y0: 0, y1: H - L.floor }, 'rgba(255,244,215,.95)', dt, now, still);
    art.drawLogo(ctx, intro.logo, t, still);
    const catTop = H - L.cat * 1.9, y0 = Math.min(catTop - T * 0.75, Math.max(S.below.top + T * 0.6, (S.below.top + catTop) / 2));
    if (!still && (intro.hop -= dt) <= 0) { intro.hop = rnd(0.9, 1.5); intro.who = Math.floor(Math.random() * 5); intro.at = now; }
    const gap = T * 1.06, x0 = W / 2 - gap * 2;
    let lk = null;
    for (let i = 0; i < 5; i++) {
      const hop = intro.at && intro.who === i ? clamp((now - intro.at) / 450, 0, 1) : 1, up = Math.sin(hop * Math.PI) * T * 0.45;
      const x = x0 + i * gap, y = y0 + (still ? 0 : Math.sin(t * 2.4 - i * 0.7) * T * 0.08) - up;
      if (hop < 1 && !intro.sparked) { intro.sparked = true; introFx.burst(x, y, [M3_FURS[i].ring, '#fff', '#ffd60a'], 8, { speed: 150, size: 5, max: 0.5 }); }
      if (hop >= 1 && intro.who === i) intro.sparked = false;
      if (hop < 1) lk = { x, y };
      ctx.save(); ctx.globalAlpha = 0.18; ctx.fillStyle = '#7a4320'; ctx.beginPath(); ctx.ellipse(x, y0 + T * 0.52, T * 0.36 * (1 - up / T * 0.6), 4, 0, 0, 7); ctx.fill(); ctx.restore();
      ctx.drawImage(hop < 1 ? intro.tiles.happy[i] : intro.tiles.cat[i], x - T / 2, y - T / 2, T, T);
    }
    introFx.draw(ctx, dt);
    peekCat(ctx, W / 2, H - L.cat * 0.82, L.cat, g.color, (lk || { x: W / 2 }).x, (lk || { y: y0 }).y, { happy: !!lk, face: g.face });
    requestAnimationFrame(introFrame);
  }

  return {
    preview() {
      g.hudL.textContent = '💎 0'; g.hudR.textContent = `⏱ ${DURATION}`;
      introFx = art.sparks();
      intro = { t0: performance.now(), last: 0, hop: 0.9, who: -1, at: 0, sparked: false, rects: art.introRects(g) };
      requestAnimationFrame(introFrame);
    },
    start() { intro = null; running = true; t0 = performance.now(); last = t0; idleSince = t0; requestAnimationFrame(frame); },
  };
}

// ---------------------------------------------------------------- the «Игры» screen: pieces for app.js (test/games-screen.test.js)
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const points = (n) => plural(n, 'очко', 'очка', 'очков');
/** What a game trains, under its name: «🐾 ловкость». */
export const STAT_LABEL = { agility: '🐾 ловкость', strength: '💪 сила' };

/** Time to the end of the week: «5 дн 0 ч»; the last day «3 ч 20 мин». */
export function leftTime(ms) {
  const m = Math.max(0, Math.floor(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  return d ? `${d} дн ${h} ч` : h ? `${h} ч ${m % 60} мин` : `${m % 60} мин`;
}

// The tournament has two leagues (src/game.js weekRanking): a group's place is among groups («4-е из 9»), a pair's among
// pairs («2-е из 6 пар»). `league` comes with the tournament and with a finished game.
const isPairs = (x) => x?.league === 'pairs';
/** «из 9» for a group, «из 6 пар» / «из 21 пары» for a pair. */
const ofLeague = (n, pairs) => `из ${n}${pairs ? ` ${plural(n, 'пары', 'пар', 'пар')}` : ''}`;

/** The tournament card says where the chat is, like the show's card: no medal until the week is over, the leader sees the lead. */
export function tourStatus(t) {
  const m = t.mine, pairs = isPairs(t);
  if (!m) return `<div class="big">Ждём вас!</div><div class="sub">${t.totalChats ? `${pairs ? 'Пар' : 'Чатов'} в турнире: ${t.totalChats}` : 'Сыграйте первыми'}</div>`;
  const lead = m.rank === 1 && t.top[1] ? t.top[0].score - t.top[1].score : 0;
  const sub = m.rank > 1 ? `Ещё ${m.gapUp} ${points(m.gapUp)}, и вы ${m.rank - 1}-е`
    : t.totalChats < 2 ? 'Пока без соперников'
    : lead > 0 ? `Отрыв ${lead} ${points(lead)}` : 'Поровну со 2-м местом';
  return `<div class="sub">Сейчас</div><div class="big">${m.rank}-е <span class="of">${ofLeague(t.totalChats, pairs)}</span></div><div class="sub">${sub}</div>`;
}

/** «👥 Группы · 💞 Пары» over the weekly top (or the show's vote: action 'fairLeague'): the league shown is on, at first the home's own. */
export function leagueTabs(shown, action = 'league') {
  return `<div class="league-tabs" role="tablist">${[['groups', '👥 Группы'], ['pairs', '💞 Пары']].map(([k, label]) =>
    `<button class="league-tab${k === shown ? ' on' : ''}" role="tab" aria-selected="${k === shown}" data-a="${action}" data-v="${k}">${label}</button>`).join('')}</div>`;
}

/** Under the weekly top: the shown league's prizes. Coins the same in both; a pair's medal waits for enough pairs in the week. */
export function leaguePrizes(league, total) {
  const pairs = league === 'pairs';
  const medal = leagueMedals(league, total) ? 'и медаль навсегда'
    : `и медаль, когда в лиге ${PAIR_LEAGUE_MEDALS_MIN} ${plural(PAIR_LEAGUE_MEDALS_MIN, 'пара', 'пары', 'пар')}`;
  return `<div class="prizes tour-prizes">${WEEK_PRIZES.map((n, i) => `<div><span>${['🥇', '🥈', '🥉'][i]}</span><b>${n}</b></div>`).join('')}</div>
    <p class="muted tour-prize-note"><span>${medal}</span> · <span>остальным ${pairs ? 'парам' : 'чатам'} по ${WEEK_PRIZE_REST} 🪙</span></p>`;
}

// The monthly show has the same two leagues from January 2027 (src/game.js fair, `split`): a pair's place is among pairs
// («2-е из 3 пар»), its medals wait for PAIR_LEAGUE_MEDALS_MIN pairs. December 2026 is one show for everyone, as before.
/** The show card says where the cat is, like the tournament's: no medal until the month is over. */
export function fairStatus(f) {
  const pairs = !!f.split && isPairs(f);
  if (!f.registered) return `<div class="big">Ждём вас!</div><div class="sub">${pairs ? 'Пар на выставке' : 'Соперников'}: ${f.participants}</div>`;
  if (!f.place) return `<div class="big">В игре</div><div class="sub">${pairs ? 'Пар на выставке' : 'Участников'}: ${f.participants}</div>`;
  const gap = Math.max(1, Math.ceil(f.gapUp || 0));
  const sub = f.place > 1 ? `Ещё ${gap} ${points(gap)}, и вы ${f.place - 1}-е` : f.participants > 1 ? 'Впереди всех! Держитесь 🔥' : 'Пока без соперников';
  return `<div class="sub">Сейчас</div><div class="big">${f.place}-е <span class="of${pairs ? ' pairs' : ''}">${ofLeague(f.participants, pairs)}</span></div><div class="sub">${sub}</div>`;
}

/** The show's prizes, of the home's league: the same coins in both, always (like the tournament, the owner 31.12); a pair
 *  show of fewer than PAIR_LEAGUE_MEDALS_MIN pairs gives no medals, the line says why (src/game.js fairResults). */
export function fairPrizes(league, count) {
  const wait = !leagueMedals(league, count);
  const note = wait ? `Медали — когда на выставке ${PAIR_LEAGUE_MEDALS_MIN} ${plural(PAIR_LEAGUE_MEDALS_MIN, 'пара', 'пары', 'пар')}`
    : 'Медали остаются у {кота|кошки} навсегда';
  return `<div class="card"><div class="row between" style="margin-bottom:10px"><h3 style="margin:0">🎁 Призы, 🪙</h3><span class="muted">итоги 1-го числа</span></div>
    <div class="prizes">${[['🥇', 1000], ['🥈', 600], ['🥉', 400]].map(([e, n]) => `<div><span>${e}</span><b>${n}</b></div>`).join('')}</div>
    <div class="prize-row"><span>✨ 🐾 😸 💞 Лучшие в категории</span><b>по 250</b></div>
    <div class="prize-row"><span>❤️ Народный любимец</span><b>250</b></div>
    <div class="prize-row"><span>🐈 Каждому участнику</span><b>50</b></div>
    <p class="muted" style="margin:8px 0 0">${note}</p></div>`;
}

/** Games with a reward left today: ●●●○○○. */
export const rewardDots = (left) => `<span class="reward-dots" aria-hidden="true">${'<i class="on"></i>'.repeat(left)}${'<i></i>'.repeat(Math.max(0, REWARDED_GAMES_PER_DAY - left))}</span>`;

/** Under «Мои рекорды»: how many games still pay, that their points become purrs (a pair's twice: pair) and from what score
 *  coins come; when none: points still go to the tournament. The purrs and the coins share a line while it has room, and
 *  each moves to the next one whole. */
export function rewardsLine(left, pair = false) {
  return left > 0
    ? `${rewardDots(left)}<span>с наградой ещё ${left} из ${REWARDED_GAMES_PER_DAY}</span><span class="gb-line"><span class="purr-rate">💗 ${purrRule(pair)}</span>`
      + `<span class="coins-from">🪙 монеты с ${GAME_COIN_STEPS[0].score} ${points(GAME_COIN_STEPS[0].score)}</span></span>`
    : `${rewardDots(0)}<span>награды завтра</span><span class="to-tour">🏆 очки идут в турнир</span>`;
}

// The tournament counts the five best of ours in each game (src/game.js weekRanking, «g.rn <= 5»); a pair is two people.
const COUNTED = 5;
/** Who of ours played the game this week: a record above zero (a game played for 0 holds no place among the five). */
const playedBy = (players, k) => players.filter((p) => p[k] > 0);

/** «Наши игроки»: the sum of the records in a column, each game's record small under the name (a long name gets «…», not the
 *  numbers). A record lower than five of ours in its game goes nowhere: it is struck through, the rule in a form (idea 26). */
export function playerRows(players, meId) {
  if (!players.length) return '<li class="muted">Пока никто</li>';
  const sum = (p) => Object.keys(GAMES).reduce((a, k) => a + gamePoints(k, p[k] || 0), 0); // as weekRanking counts
  const out = new Set(Object.keys(GAMES).flatMap((k) => playedBy(players, k).sort((a, b) => b[k] - a[k]).slice(COUNTED).map((p) => `${p.user_id}:${k}`)));
  const rec = (p, k, gm) => `<i${out.has(`${p.user_id}:${k}`) ? ' class="out"' : ''}>${gm.emoji} ${gamePoints(k, p[k])}</i>`;
  return players.map((p, i) => `<li${p.user_id === meId ? ' class="me"' : ''}><span class="pos">${i + 1}</span><span class="name">${esc(p.name)}<span class="lb-sub">${Object.entries(GAMES).filter(([k]) => p[k]).map(([k, gm]) => rec(p, k, gm)).join(' ')}</span></span><span class="sc">${sum(p)}</span></li>`).join('');
}

/** The games (of `games`, those open to the cat) where my points go to the chat whole this week (idea 26): I have not played
 *  it yet and fewer than five of ours have, so whatever I score is added, nobody is pushed out. A pair: every game I have not
 *  played. When it is so for every game (nobody played yet) none is marked: a mark on all of them says nothing. */
export function wholeGames(t, games = Object.keys(PLAY_GAMES)) {
  const whole = games.filter((k) => !(t.myBest?.[k] > 0) && playedBy(t.players || [], k).length < COUNTED);
  return whole.length < games.length ? whole : [];
}

/** The tournament card's button to the points that are missing (idea 26): of the games where mine go in whole the one that gives
 *  the most (the biggest GAMES.par on the common scale, gamePoints; the same: the first), one tap to play. Not for the leader, nor when no game is marked. */
export function tourGo(t, whole) {
  if (!whole.length || !(t.mine?.rank > 1)) return '';
  const k = whole.reduce((a, b) => (gamePoints(b, GAMES[b].par) > gamePoints(a, GAMES[a].par) ? b : a));
  const def = GAMES[k];
  return `<button class="btn secondary block tour-go" data-a="play" data-v="${k}"><span aria-hidden="true">▶</span><span class="tg-name">${def.emoji} ${def.short || def.name}</span><span class="tg-free">· всё в зачёт</span></button>`;
}

/** The rules card on the countdown, from GAMES[name].rules: an icon big or a word small, the points; a loss in red. */
export function rulesCard(def) {
  if (!def?.rules) return '';
  const item = ([what, pts]) => `<span${pts.startsWith('−') ? ' class="bad"' : ''}>${/[\p{L}\d]/u.test(what) ? `<small>${what}</small>` : what}<b>${pts}</b></span>`;
  return `<div class="game-rules"><div class="items">${def.rules.map(item).join('')}</div><p class="how">👆 ${def.how}</p></div>`;
}

// Records of the group in each game, all time (src/game.js gameRecords): { top: up to five { user_id, name, best }, me: my
// place or null }. A person is a round face: the first letter on a colour (the gallery's) until the photo comes (fillAvatars).
const AVA_BG = ['#ff7aa8', '#6aa8ff', '#ffb444', '#9b7bff', '#4cc38a', '#ff8a5c'];
function avatar(p) {
  const ch = ([...String(p.name || '').trim()][0] || '?').toUpperCase();
  return `<span class="ava" data-ava="${p.user_id}" style="background:${AVA_BG[Math.abs(p.user_id) % AVA_BG.length]}" aria-hidden="true">${esc(ch)}</span>`;
}
const holder = (rec) => { const p = rec?.top?.[0]; return p && { ...p, who: rec.me?.user_id === p.user_id ? 'Ты' : esc(p.name) }; };

/** Over the rules on the countdown, one line: who holds the record here, and mine when it is not me. */
export function recordLine(rec) {
  const p = holder(rec);
  if (!p) return '';
  const mine = rec.me && rec.me.rank > 1 ? `<span class="mine">у тебя ${rec.me.best}</span>` : '';
  return `<div class="game-record">${avatar(p)}<span class="who">👑 ${p.who}</span><b>— ${p.best}</b>${mine}</div>`;
}

/** Under a game's name in «Мои рекорды»: the face of who holds the group's record and «👑 Аня 1240», when anyone played it. */
export function recordSub(rec) {
  const p = holder(rec);
  return p ? `<span class="game-crown">${avatar(p)}👑 <span class="who">${p.who}</span> ${p.best}</span>` : '';
}

/** On the result sheet: the five best of the group (a pair: the two of us), me marked; me lower than five on a row of my own.
 *  «за всё время»: the record of the week is the one over the coin steps (idea 26). */
export function recordsCard(rec, { pairs = false, fresh = false } = {}) {
  if (!rec?.top?.length) return '';
  return `<div class="rs-records"><h4>🏆 Рекорды ${pairs ? 'у вас' : 'группы'} <small>за всё время</small></h4>${fresh ? `<p class="rec-new">👑 Новый рекорд ${pairs ? 'у вас' : 'группы'}!</p>` : ''}${recordRows(rec)}</div>`;
}

/** The five (place, face, name, points), me marked; me lower than five on a row of my own. The result card and an opened game. */
function recordRows(rec) {
  const meId = rec.me?.user_id;
  const row = (p, rank, cls = p.user_id === meId ? 'me' : '') => `<li${cls ? ` class="${cls}"` : ''}><span class="pos">${rank === 1 ? '👑' : rank}</span>${avatar(p)}<span class="name">${esc(p.name)}</span><span class="sc">${p.best}</span></li>`;
  const below = rec.me && rec.me.rank > rec.top.length ? row(rec.me, rec.me.rank, 'me below') : '';
  return `<ol class="lb rec-lb">${rec.top.map((p, i) => row(p, i + 1)).join('')}${below}</ol>`;
}

/** «🌍 Лучшие во всех чатах» (src/game.js worldRecords): people of every chat and pair, a name and the points; the face is the
 *  letter only (no photos of strangers), its colour from the name. Me marked; me lower than the ten on a row of my own. */
function worldRows(w) {
  const face = (name) => { let h = 0; for (const c of String(name)) h = (h * 31 + c.codePointAt(0)) | 0; return avatar({ name, user_id: h }).replace(/ data-ava="[^"]*"/, ''); };
  const row = (p, rank, cls = p.me ? 'me' : '') => `<li${cls ? ` class="${cls}"` : ''}><span class="pos">${rank === 1 ? '👑' : rank}</span>${face(p.name)}<span class="name">${p.me ? 'Ты' : esc(p.name)}</span><span class="sc">${p.best}</span></li>`;
  const below = w.me && w.me.rank > w.top.length ? row({ name: 'Ты', best: w.me.best, me: true }, w.me.rank, 'me below') : '';
  return `<ol class="lb rec-lb world-lb">${w.top.map((p, i) => row(p, i + 1)).join('')}${below}</ol>`;
}

/** The title over them: how many people play this game in all the chats. */
const worldTitle = (w) => `<h4 class="gp-title world-title">🌍 Лучшие во всех чатах <small>${w.players} ${plural(w.players, 'игрок', 'игрока', 'игроков')}</small></h4>`;

/** On the result sheet, under the group's records: the ten of all the chats. */
export function worldCard(w) {
  if (!w?.top?.length) return '';
  return `<div class="rs-records rs-world">${worldTitle(w)}${worldRows(w)}</div>`;
}

/** An opened game in «🏅 Мои рекорды»: the group's five of all time (a pair: the two of us), my place, the ten of all the
 *  chats (the owner, 2.01) and «▶ Играть». */
export function gamePanel(rec, game, { pairs = false, world = null } = {}) {
  const list = rec?.top?.length ? `<h4 class="gp-title">🏆 Рекорды ${pairs ? 'у вас' : 'группы'}</h4>${recordRows(rec)}` : '<p class="gp-empty">Пока никто не играл — будь первым!</p>';
  const all = world?.top?.length ? `${worldTitle(world)}${worldRows(world)}` : '';
  return `${list}${all}<button class="btn block gp-play" data-a="play" data-v="${game}">▶ Играть</button>`;
}

/** «🏅 Мои рекорды» in order: the games still «новое» first, the rest as they were (the owner, 2.01, idea 38). */
export const newFirst = (keys, now = Date.now()) => [...keys.filter((k) => isNewGame(k, now)), ...keys.filter((k) => !isNewGame(k, now))];

/** A game in «🏅 Мои рекорды»: the row starts it at once, ▶ on its tile, like the tile on «Кошка» (idea 26); its right part,
 *  my best of the week «540 ▾» («—» not played yet), opens the records and «▶ Играть» under them, one game at a time (the owner,
 *  31.12; app.js S.gameOpen). The row keeps who holds the record and, when my points would go to the chat whole (wholeGames),
 *  «· всё в зачёт». A closed panel is inert, out of reach. */
export function gameItem(game, { rec, world = null, best = 0, open = false, pairs = false, whole = false, now = Date.now() } = {}) {
  const def = GAMES[game], fresh = isNewGame(game, now);
  return `<div class="game-item${open ? ' open' : ''}" data-game="${game}"><div class="gi-line">`
    + `<button class="fair-cat game-row" data-a="play" data-v="${game}" aria-label="Играть: ${def.name}${fresh ? ', новая игра' : ''}">`
    + `<span class="game-tile" aria-hidden="true">${def.emoji}<i class="gt-play">▶</i>${fresh ? '<span class="gi-new">новое</span>' : ''}</span>`
    + `<span class="info"><span class="nm">${def.name}</span>${recordSub(rec)}<span class="go"><span class="game-stat">${STAT_LABEL[def.stat]}</span>${whole ? '<span class="gi-free">· всё в зачёт</span>' : ''}</span></span></button>`
    + `<button class="fair-cat gi-rec" data-a="gameOpen" data-v="${game}" aria-expanded="${open}" aria-label="Рекорды: ${def.name}">`
    + `<span class="pts">${best > 0 ? `<b>${best}</b>` : '<b class="none">—</b>'}</span><span class="chev" aria-hidden="true">▾</span></button></div>`
    + `<div class="game-panel"${open ? '' : ' inert'}><div class="gp-in"><div class="gp-box">${gamePanel(rec, game, { pairs, world })}</div></div></div></div>`;
}

/** «🎮 Мини-игры» on «Кошка», under the rings (designer, 31.12, idea 16): a tile per game, a tap starts it at once (data-a="play",
 *  as under the kitten in the box). On the right what the points give while games with a reward are left (`rate`: purrRule of
 *  the home), after them that the points still go to the tournament; under the tiles a dot per game with a reward left. A game
 *  the cat is too young for (`days` under its GAMES.day) has no tile. Other screens scroll to #catGames. */
export function catGames(left, rate, { days = Infinity } = {}) {
  const tile = ([k, x]) => `<button class="cg-tile" data-a="play" data-v="${k}" aria-label="${x.name}"><span class="game-tile" aria-hidden="true">${x.emoji}</span><small>${x.short || x.name}</small></button>`;
  return `<div class="card cat-games" id="catGames"><div class="cg-head"><h3>🎮 Мини-игры</h3><span class="cg-rate">${left > 0 ? rate : '🏆 очки в турнир'}</span></div>`
    + `<div class="cg-tiles">${Object.entries(PLAY_GAMES).filter(([, x]) => days >= x.day).map(tile).join('')}</div>`
    + `<div class="cg-foot">${rewardDots(left)}<span>${left > 0 ? `с наградой ещё ${left} из ${REWARDED_GAMES_PER_DAY}` : 'награды завтра'}</span></div></div>`;
}

/** A face per person, asked once a visit whoever shows it (the list, the countdown, the result): ask(user_id) → a data:
 *  address or null. A person without a photo, or one the server would not show, keeps the letter. */
export function faceCache(ask) {
  const faces = new Map();
  return (userId) => {
    if (!faces.has(userId)) faces.set(userId, Promise.resolve().then(() => ask(userId)).then((src) => src || null, () => null));
    return faces.get(userId);
  };
}

/** Faces instead of letters once the photos come (load: faceCache). A photo seen before goes in at once: no letter blinks. */
export function fillAvatars(root, load) {
  for (const el of root.querySelectorAll('.ava[data-ava]')) {
    load(Number(el.dataset.ava)).then((src) => {
      if (!src || !el.isConnected) return;
      const im = new Image();
      im.alt = '';
      const put = () => { el.textContent = ''; el.append(im); el.classList.add('photo'); };
      im.src = src;
      if (im.complete && im.naturalWidth) put(); else im.onload = put;
    });
  }
}

/** Coin steps of one game (in its own points, gameCoinSteps) as this cat is paid (src/game.js: a playful cat +50%): the reached step and the next one. */
export function coinLadder(score, mult = 1, game) {
  const steps = gameCoinSteps(game).map((s) => ({ ...s, coins: Math.round(s.coins * mult) }));
  const at = steps.findLastIndex((s) => score >= s.score);
  return { steps, at, next: steps[at + 1] || null };
}

/** Strength or agility gained, one decimal: «+0.5»; nothing when it rounds to zero. */
export const gainText = (gain) => { const v = Math.round(gain * 10) / 10; return v > 0 ? `+${v}` : ''; };

/** What the game did for the chat (a pair: «Паре +80 · 2-е из 6 пар»): its place and what goes to the tournament, or the points it added and the place it left. */
export function chatLine(r, name) {
  if (!r.chatRank) return '';
  const pairs = isPairs(r);
  if (!(r.chatGain > 0)) return `${pairs ? 'Пара' : 'Чат'}: <b>${r.chatRank}-е</b> ${ofLeague(r.chats, pairs)} · в турнир идёт ${GAMES[name]?.scale > 1 ? gamePoints(name, r.best) : `рекорд ${r.best}`}`;
  const up = r.chatWas && r.chatRank < r.chatWas ? ` <span class="up">▲ было ${r.chatWas}-е</span>` : '';
  return `${pairs ? 'Паре' : 'Чату'} <b>+${r.chatGain}</b> · <b>${r.chatRank}-е</b> ${ofLeague(r.chats, pairs)}${up}`;
}

/** Under the chat line, next to «🔁 Ещё раз» (idea 26): how far the next place is, «ещё 41 — и 2-е» (src/game.js finishGame
 *  chatGap, counted as the tournament card's «Ещё 41 очко»); the leader reads its lead, «отрыв 710». Alone or level: nothing. */
export function gapLine(r) {
  if (!(r.chatRank > 0)) return '';
  if (r.chatRank > 1) return r.chatGap > 0 ? `ещё ${r.chatGap} — и ${r.chatRank - 1}-е` : '';
  return r.chatLead > 0 ? `отрыв ${r.chatLead}` : '';
}

/** The cat's play «мяу» and this game (r.want, src/life.js gameAnswersWant): answered, she is pleased; a game too short
 *  (a quit, no points) leaves her waiting. The forms {он|она} are resolved by the sheet (openSheet in app.js). */
export function wantLine(w, pet = {}) {
  if (!w) return '';
  const name = pet.name ? esc(pet.name) : '{Он|Она}';
  if (w.waits) return `<p class="rs-want wait">🧶 ${name} ещё ждёт: игра без очков не в счёт</p>`;
  if (!w.done) return `<p class="rs-want">✅ Записано! Нужно ещё ${w.left}</p>`;
  return `<p class="rs-want">😻 ${name} довол{ен|ьна}: поиграли!${w.coins ? ` <span>+${w.coins} 🪙</span>` : ''}</p>`;
}

/** The result sheet: score, record, the cat's «мяу» it answered, coin steps (got filled, next dashed), rewards, the chat and how far
 *  its next place is, games with a reward left, the buttons; under them the group's records of all time (a short screen keeps both
 *  buttons in sight, the records are a scroll away). */
/** What this game's coins put in reach (idea 25): things for 🪙 of the shop the home could not buy with the coins it had before the
 *  game and can now, not owned for good, not too young for; the ones that stay first, the dearer first; two at most. The box
 *  has none: its coins go to the kitten's piggy bank. `pet` is the state before the game (its coins without `won`). */
export function nowAffordable(pet, won) {
  if (pet?.status !== 'alive' || !(won > 0) || typeof pet.coins !== 'number') return [];
  const before = pet.coins, after = before + won, days = pet.age?.days ?? 0;
  const stays = (it) => ['wear', 'home', 'tray'].includes(it.kind) || (it.kind === 'toy' && it.uses === 0);
  const owned = (id, it) => (['wear', 'home', 'tray'].includes(it.kind) && (pet.items || []).includes(id)) || (it.kind === 'toy' && pet.toys?.[id] === -1);
  return Object.entries(ITEMS)
    .filter(([id, it]) => it.price?.coins > before && it.price.coins <= after && !it.section && !(it.day > days) && !owned(id, it))
    .sort(([, a], [, b]) => stays(b) - stays(a) || b.price.coins - a.price.coins)
    .slice(0, 2);
}

export function resultSheet(r, name, { left = 0, pet = {} } = {}) {
  const def = GAMES[name], rw = r.rewards;
  const { steps, at, next } = coinLadder(r.score, pet.traits?.includes('playful') ? TRAIT_PERKS.playfulGames : 1, name);
  const bonus = rw && r.newRecord ? rw.coins - (at >= 0 ? steps[at].coins : 0) : 0; // +10 for a beaten record of the week
  const rec = r.newRecord ? `🎉 Новый рекорд ${bonus > 0 ? `<span class="nw">недели · +${bonus} 🪙</span>` : 'недели'}` : `рекорд недели <b>${r.best}</b>`;
  const tile = (s, i) => `<span${i === at ? ' class="got"' : i < at ? ' class="past"' : i === at + 1 ? ' class="next"' : ''}><b>🪙 ${s.coins}</b>${s.score}+</span>`;
  const gain = rw && gainText(rw.gain);
  const chips = rw ? [rw.coins > 0 ? `<span class="coin">+${rw.coins} 🪙</span>` : '', rw.purrs ? `<span class="purr">+${Number(rw.purrs).toLocaleString('ru-RU')} мурр${isPairs(r) ? ` · 💞×${PAIR_PURRS}` : ''}</span>` : '',
    rw.level ? `<span class="purr">⭐ уровень ${rw.level}!</span>` : '', // no «опыт»: it shows nowhere and grows nothing (idea 29)
    gain ? `<span>${gain} ${rw.stat === 'strength' ? '💪 силы' : '🐾 ловкости'}</span>` : '', rw.mood ? `<span>+${rw.mood} 😸</span>` : ''].join('') : '';
  const chat = chatLine(r, name), gap = gapLine(r);
  const egg = pet.status === 'egg';
  const afford = nowAffordable(pet, rw?.coins);
  const shop = afford.length ? `<button class="rs-shop" data-x="shop" data-v="${afford[0][1].kind === 'boost' ? 'tray' : afford[0][1].kind}"><span class="em">🛍️</span><span>теперь хватает<b>${afford.map(([, it]) => `<em>${it.emoji} ${it.name}</em>`).join(' · ')}</b></span><i>›</i></button>` : '';
  return `<h3>${def.emoji} ${def.name}</h3>
    <div class="result-big">${r.score}</div>
    <p class="rs-rec">${rec}</p>
    ${wantLine(r.want, pet)}
    ${rw ? `<div class="coin-steps">${steps.map(tile).join('')}</div><p class="coin-next">${next ? `ещё ${next.score - r.score} ${points(next.score - r.score)} — и 🪙 ${next.coins} за игру` : 'высшая ступень 🎉'}</p><div class="rewards">${chips}</div>${shop}` : ''}
    ${egg && rw?.coins > 0 ? '<p class="muted center">🪙 копятся в копилке котёнка: потратите, когда его приютят 🐾</p>' : ''}
    ${chat ? `<p class="rs-chat">${chat}${gap ? `<span class="rs-gap">${gap}</span>` : ''}</p>` : ''}
    <p class="rs-left">${rewardDots(left)}${left > 0 ? `с наградой ещё ${left} из ${REWARDED_GAMES_PER_DAY}` : 'награды завтра'}</p>
    <div class="row rs-btns"><button class="btn" data-x="again">🔁 Ещё раз</button><button class="btn secondary" data-x="share">📣 Похвастаться</button></div>
    ${recordsCard(r.records, { pairs: isPairs(r), fresh: r.groupRecord })}
    ${worldCard(r.world)}`;
}

/** «Похвастаться»: no «я набрал(а)», the same words whoever writes. A pair's title is the two names: it stays at home.
 *  The last place is no boast: then only the score and the challenge (the owner, 30.12). */
export function bragText(r, name, title) {
  const def = GAMES[name], pairs = isPairs(r);
  const last = r.chats > 1 && r.chatRank >= r.chats;
  const place = r.chatRank > 0 && !last ? ` Мы на ${r.chatRank}-м месте ${ofLeague(r.chats, pairs)}.` : '';
  return `${def.emoji} ${r.score} ${points(r.score)} в игре «${def.name}»${title && !pairs ? ` за чат «${title}»` : ''}!${place} Побьёшь? 😏`;
}

/** What a game of «🧪 Лаборатория» (public/lab/<id>.js) or of its own module (GAME_MODULES) draws with: the same pieces the games here use (g.kit). */
export const kit = { drawFace, peekCat, roundRect, drawFloaters, sparkle, shade, floorBand, pawPrint, bakeM3, M3_FURS };
