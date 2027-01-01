// Idea 33 of the designer's round 10 (1.01; the owner: «Да-да, супер, поддерживаю идею, сразу исправляй и выкладывай»): in all six
// mini-games the cat at the bottom was pet.js's spare head (catHeadSVG, nothing on), while the room, the show and the tournament
// draw her with cat-live.js in her hat, glasses and collar; it looked as if someone else's cat played. Now the games draw her as
// in her room, in her things: the head and chest of catSVG (cat-live.js headPicture), calm and happy, and her own paws on the
// edge. pet.js stays the spare picture: a kitten still in its box, or a cat whose picture the browser could not draw.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { catSVG, headAnchor, headPicture, pawPicture } from '../public/cat-live.js';
import { makeFace, faceReady, drawFace, peekCat } from '../public/games.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const round = (v) => Math.round(v * 100) / 100;
const look = (over = {}) => ({ fur: '#e8c9a0', pattern: 'tabby', eyes: '#d98a2b', ears: 'normal', coat: 'fluffy', tail: 'fluffy', nose: '#f59aab', ...over });
// Маркиза of the designer's round: a grown cat in a wreath, glasses, a sweater and a collar (wardrobe V3)
const dressed = { status: 'alive', stage: 3, gender: 'f', mood: 80, hunger: 90, health: 100, look: look(), equipped: { head: 'hats_02_01', body: 'clothes_02_03', face: 'glasses_01_01', neck: 'collars_01_01' } };
// Пряник, the tom of a pair «на двоих», in his collar
const tom = { status: 'alive', stage: 3, gender: 'm', mood: 70, hunger: 80, health: 90, look: look({ fur: '#f7f3ee', pattern: 'spots', coat: 'short', tail: 'normal', ears: 'big', eyes: '#5aa9e6' }), equipped: { neck: 'collars_02_04' } };
const calm = (pet) => ({ ...pet, sleeping: false, offended: false, surprised: false, want: null, emotion: null, health: 100, hunger: 100, mood: 90 });
const part = (svg, name) => svg.match(new RegExp(`data-part="${name}"((?: [\\w-]+="[^"]*")*)`))?.[1] ?? null;
const url = (svg) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Ids are unique and every url(#…) / href="#…" points at one of them; nothing unfilled. */
function wellFormed(svg, what) {
  const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, `${what}: duplicate ids`);
  for (const [, id] of svg.matchAll(/(?:url\(#|href="#)([\w-]+)/g)) assert.ok(ids.includes(id), `${what}: #${id} is not defined`);
  assert.doesNotMatch(svg, /NaN|undefined|Infinity|@|\[object/, what);
  assert.ok(svg.startsWith('<svg ') && svg.endsWith('</svg>'), what);
}

test('her head for the games is her room\'s drawing with her things on, framed where pet.js\'s head was', () => {
  for (const pet of [dressed, tom]) {
    const svg = headPicture(pet);
    wellFormed(svg, pet.gender);
    for (const id of Object.values(pet.equipped)) assert.ok(svg.includes(`data-wear="${id}"`), `${id} is on her`);
    // pet.js's head box (catHeadSVG: radius 52 in -80…80 × -104…64) laid over her head in the room: the games draw it as before
    const { x, y, r } = headAnchor(calm(pet), 'idle');
    const k = r / 52;
    const box = [x - 80 * k, y - 104 * k, 160 * k, 168 * k].map(round).join(' ');
    const root = svg.slice(0, svg.indexOf('>'));
    assert.ok(root.includes(`viewBox="${box}" width="320" height="336"`), root);
    assert.match(root, /stroke-linejoin="round" stroke-linecap="round"/, 'her outlines stay round, as in the room');
    // the very pose and face of the room's still picture (catSVG)
    assert.equal(part(svg, 'head'), part(catSVG(calm(pet), 'idle', 'x'), 'head'));
    // a picture of its own has no page around it: the room's light (--glint) takes its fallback, whatever a browser makes of
    // CSS variables inside an SVG picture
    assert.match(catSVG(calm(pet), 'idle', 'x'), /var\(--glint,#ffeab1\)/);
    for (const one of [svg, headPicture(pet, { happy: true }), pawPicture(pet, -1), pawPicture(pet, 1)]) assert.doesNotMatch(one, /var\(/);
    assert.match(svg, /stop-color="#ffeab1"/);
  }
});

test('her chest fades out under the chin; the tail beside her cheek and a wise cat\'s glow are left out', () => {
  const svg = headPicture(dressed);
  const { x, y, r } = headAnchor(calm(dressed), 'idle');
  const mask = svg.match(/<g mask="url\(#([\w-]+)\)">/);
  assert.ok(mask, 'the drawing is under a mask');
  assert.match(svg, new RegExp(`<mask id="${mask[1]}"[^>]*>`));
  const fade = svg.match(/<radialGradient id="[\w-]+" gradientUnits="userSpaceOnUse" cx="([-\d.]+)" cy="([-\d.]+)" r="([-\d.]+)">/);
  assert.ok(fade, 'a round fade');
  assert.equal(Number(fade[1]), x, 'round her head');
  assert.ok(Number(fade[2]) < y && Number(fade[3]) > r, 'a little above its middle, wider than the head');
  assert.match(svg, /<\/g><\/svg>$/, 'the mask closes round the whole drawing');
  assert.match(part(svg, 'tail'), /^ visibility="hidden"/);
  assert.doesNotMatch(part(catSVG(calm(dressed), 'idle', 'x'), 'tail'), /visibility/, 'the room shows it');
  const wise = { ...dressed, stage: 4, equipped: { head: 'flower', face: 'monocle', neck: 'bell' } };
  assert.match(catSVG(calm(wise), 'idle', 'x'), /aura\)"\/>/, 'the room draws a wise cat\'s glow');
  assert.doesNotMatch(headPicture(wise), /aura\)"/, 'cropped, it would be a blot (as on the «мяу» sticker)');
  // the old shop's things have no data-wear: their own colours (cat-live.js oldHat, faceItem, neckItem)
  for (const [id, mark] of [['flower', 'stroke="#ad5b59"'], ['monocle', 'stroke="#763d2a"'], ['bell', 'fill="#ffc433"']]) assert.ok(headPicture(wise).includes(mark), id);
});

test('she plays calm and awake whatever she feels in her room; happy, she shuts her eyes in joy', () => {
  const upset = { ...dressed, sleeping: true, offended: true, surprised: true, health: 20, hunger: 10, mood: 5, clean: 0, want: { kind: 'food' }, emotion: 'sad' };
  assert.equal(headPicture(upset), headPicture(dressed), 'no sleep, tears, thermometer or «мяу» in a game');
  assert.equal(headPicture(upset, { happy: true }), headPicture(dressed, { happy: true }));
  const normal = headPicture(dressed), happy = headPicture(dressed, { happy: true });
  assert.notEqual(happy, normal);
  assert.equal(part(happy, 'head'), part(catSVG(calm(dressed), 'happy', 'x'), 'head'), 'the happy pose of the room');
  for (const i of [0, 1]) {
    assert.match(part(normal, `blink${i}`), /visibility="visible"/, 'calm: her eyes open');
    assert.match(part(normal, `lid${i}`), /visibility="hidden"/);
    assert.match(part(happy, `blink${i}`), /visibility="hidden"/, 'happy: the eyes shut…');
    assert.match(part(happy, `lid${i}`), /visibility="visible"/);
    assert.match(part(happy, `lashes${i}`), / d="M-25 4Q0 -22 25 4"/, '…in an arc, ^^ as pet.js\'s happy face had them');
  }
  wellFormed(happy, 'happy');
  // the room's still picture is untouched: no motion given, the eyes stay open in the happy pose
  assert.match(part(catSVG(calm(dressed), 'happy', 'x'), 'blink0'), /visibility="visible"/);
});

test('every kind of cat: kittens and wise cats, toms, breeds, furs and patterns', () => {
  const breeds = ['', 'sphynx', 'fold', 'mainecoon', 'siamese', 'persian'];
  const patterns = ['solid', 'tabby', 'tuxedo', 'calico', 'pointed', 'spots', 'tortie'];
  let n = 0;
  for (const stage of [1, 2, 3, 4]) for (const breed of breeds) for (const pattern of patterns) {
    const pet = { status: 'alive', stage, breed, gender: n % 3 ? 'f' : 'm', look: look({ pattern, fur: ['#2e2a2b', '#f39a4c', '#f7f3ee', '#8c9db0'][n % 4], ears: ['normal', 'fold', 'lynx', 'big'][n % 4] }), equipped: n % 2 ? { head: 'crown', neck: 'scarf' } : {} };
    for (const happy of [false, true]) wellFormed(headPicture(pet, { happy }), `${stage} ${breed} ${pattern}`);
    for (const side of [-1, 1]) wellFormed(pawPicture(pet, side), `paw ${stage} ${breed} ${pattern}`);
    n++;
  }
});

test('her paws: the front paw of her room drawing, in her colours', () => {
  const paw = (svg) => svg.match(/<radialGradient id="([\w-]+-paw)"[^>]*>(.*?)<\/radialGradient>/s);
  const middle = (pet, side = 1) => paw(pawPicture(pet, side))[2].match(/<stop offset="0.5" stop-color="(#[0-9a-f]{6})"/)[1];
  assert.equal(middle({ look: look({ fur: '#2e2a2b', pattern: 'calico' }) }), '#fff3df', 'a calico\'s paws are white socks, not her black patch');
  assert.equal(middle({ look: look({ fur: '#2e2a2b', pattern: 'tuxedo' }) }), '#fff3df');
  assert.equal(middle({ look: look({ fur: '#2e2a2b', pattern: 'solid' }) }), '#38303b', 'a black cat\'s paws are black');
  assert.equal(middle({ look: look({ fur: '#f39a4c', pattern: 'solid' }) }), '#f39a4c');
  const tortie = { look: look({ fur: '#2e2a2b', pattern: 'tortie' }) };
  const toe = (svg) => svg.match(/<path d="M-19 -15C-16 -32 14 -32 20 -16Q27 2 1 2Q-24 3 -19 -15Z" fill="url\(#[\w-]+-(\w+)\)"/)[1];
  assert.equal(toe(pawPicture(tortie, -1)), 'spot', 'a tortie\'s left paw is ginger, as in her room');
  assert.equal(toe(pawPicture(tortie, 1)), 'paw');
  assert.equal(toe(catSVG(tortie, 'idle', 'x')), 'spot', 'the room: the same paw drawing (the left leg comes first)');
  assert.doesNotMatch(pawPicture(dressed, 1), /data-part="pads/, 'a paw resting on the edge shows no pads');
  assert.match(pawPicture(dressed, -1), /<g transform="scale\(-1 1\)">/, 'the left paw is the right one mirrored');
});

// ---------- the games (public/games.js), in node with a stand-in Image and canvas ----------
/** new Image(): loads its src a moment later; fail(src) says which addresses the browser could not draw, never() that none comes. */
function fakeImages({ fail = () => false, never = false } = {}) {
  const made = [];
  globalThis.Image = class {
    constructor() { made.push(this); this.complete = false; this.naturalWidth = 0; }
    set src(v) {
      this.url = v;
      if (never) return;
      setTimeout(() => { if (fail(decodeURIComponent(v))) this.onerror?.(new Error('bad')); else { this.complete = true; this.naturalWidth = 320; this.onload?.(); } }, 1);
    }
    get src() { return this.url; }
    decode() { return Promise.resolve(); }
  };
  return made;
}
/** A 2d context that writes down what is drawn with what. */
function recorder(log = []) {
  const ctx = { log, drawn: [] };
  return new Proxy(ctx, {
    get(t, k) {
      if (k in t) return t[k];
      if (k === 'getTransform') return () => ({ a: 1 });
      return (...a) => { if (k === 'drawImage') t.drawn.push(a[0]); t.log.push([k, ...a]); };
    },
    set(t, k, v) { t.log.push([`=${String(k)}`, v]); return true; },
  });
}
function fakeCanvases() {
  const made = [];
  globalThis.document = { createElement(tag) { assert.equal(tag, 'canvas'); const c = { width: 0, height: 0, ctx: recorder() }; c.getContext = () => c.ctx; made.push(c); return c; } };
  return made;
}
const cleanUp = () => { delete globalThis.Image; delete globalThis.document; };

test('makeFace: a grown cat is drawn with her live head, calm and happy, and her two paws', async (t) => {
  t.after(cleanUp);
  fakeImages();
  for (const pet of [dressed, tom]) {
    const face = makeFace(pet);
    await face.ready;
    assert.equal(face.normal.src, url(headPicture(pet)));
    assert.equal(face.happy.src, url(headPicture(pet, { happy: true })));
    assert.equal(face.pawL.src, url(pawPicture(pet, -1)));
    assert.equal(face.pawR.src, url(pawPicture(pet, 1)));
  }
});

test('makeFace: a kitten still in its box keeps pet.js\'s spare head, without paw pictures', async (t) => {
  t.after(cleanUp);
  fakeImages();
  for (const box of [{ status: 'egg', stage: 0, look: look() }, { status: 'alive', stage: 0, look: look() }]) {
    const face = makeFace(box);
    await face.ready;
    for (const k of ['normal', 'happy']) assert.match(decodeURIComponent(face[k].src), /^data:image\/svg\+xml;charset=utf-8,<svg viewBox="-80 -104 160 168" width="320" height="336"/, k);
    assert.doesNotMatch(decodeURIComponent(face.normal.src), /data-part=/, 'not the live drawing');
    assert.equal(face.pawL, undefined);
    assert.equal(face.pawR, undefined);
  }
});

test('a picture the browser could not draw: the spare head of pet.js instead, and the countdown waits for it', async (t) => {
  t.after(cleanUp);
  fakeImages({ fail: (src) => src.includes('data-part=') }); // the live drawing fails, pet.js's head loads
  const face = makeFace(dressed);
  await faceReady(face, 2000);
  assert.match(decodeURIComponent(face.normal.src), /<svg viewBox="-80 -104 160 168"/);
  assert.match(decodeURIComponent(face.happy.src), /<svg viewBox="-80 -104 160 168"/);
  assert.equal(face.pawL, undefined, 'plain paws go with the spare head');
  const ctx = recorder();
  fakeCanvases();
  assert.equal(drawFace(ctx, face, 100, 100, 52), true, 'the game draws the spare head');
});

test('faceReady: pictures that never come do not hold the game up, the countdown starts after a moment', async (t) => {
  t.after(cleanUp);
  fakeImages({ never: true });
  const face = makeFace(dressed);
  const t0 = Date.now();
  await faceReady(face, 60);
  assert.ok(Date.now() - t0 < 1000);
  assert.equal(drawFace(recorder(), face, 100, 100, 52), false, 'the plain stand-in is drawn meanwhile');
  assert.equal(await faceReady(null), undefined, 'no cat at all: nothing to wait for');
});

test('a frame copies pixels: each picture is drawn from its SVG once, into a canvas of the size it is drawn at', async (t) => {
  t.after(cleanUp);
  fakeImages();
  const canvases = fakeCanvases();
  const face = makeFace(dressed);
  await face.ready;
  const ctx = recorder();
  for (let i = 0; i < 90; i++) assert.equal(drawFace(ctx, face, 196, 800, 60, i % 4 === 0), true);
  assert.equal(canvases.length, 2, 'the calm and the happy head, baked together on the first frame');
  for (const c of canvases) {
    assert.deepEqual([c.width, c.height], [Math.round((160 * 60) / 52), Math.round((168 * 60) / 52)]);
    assert.equal(c.ctx.drawn.length, 1, 'its SVG drawn once');
  }
  assert.deepEqual(canvases.map((c) => c.ctx.drawn[0]), [face.normal, face.happy]);
  assert.equal(ctx.drawn.length, 90);
  assert.ok(ctx.drawn.every((im) => canvases.includes(im)), 'every frame draws a baked canvas, never the SVG');
  assert.equal(ctx.drawn.filter((im) => im === canvases[1]).length, 23, 'the happy one when she is happy');
  drawFace(ctx, face, 196, 800, 40);
  assert.equal(canvases.length, 4, 'another size (a resized board): baked again, once');
});

test('her paws on the edge go with her head; with the spare head or none yet, the plain paws in the fur colour', async (t) => {
  t.after(cleanUp);
  fakeImages();
  const canvases = fakeCanvases();
  const face = makeFace({ ...dressed, look: look({ fur: '#2e2a2b', pattern: 'calico' }) });
  await face.ready;
  const ctx = recorder();
  for (let i = 0; i < 30; i++) peekCat(ctx, 196, 804, 60, '#2e2a2b', 100, 300, { paw: i % 3 ? 0 : 1, happy: false, face });
  assert.equal(canvases.length, 4, 'the two heads and the two paws, baked once');
  assert.deepEqual(canvases.slice(2).map((c) => c.ctx.drawn[0]), [face.pawL, face.pawR]);
  assert.equal(ctx.drawn.length, 90, 'a head and two paws a frame');
  assert.ok(!ctx.log.some(([k, v]) => k === '=fillStyle' && v === '#2e2a2b'), 'no plain paws in the calico\'s black patch');
  // a kitten in its box: the spare head and the plain paws, as before
  const box = makeFace({ status: 'egg', stage: 0, look: look({ fur: '#f39a4c' }) });
  await box.ready;
  const ctx2 = recorder();
  peekCat(ctx2, 196, 804, 60, '#f39a4c', 100, 300, { face: box });
  assert.equal(ctx2.drawn.length, 1, 'the head');
  assert.ok(ctx2.log.some(([k, v]) => k === '=fillStyle' && v === '#f39a4c'), 'the plain paws');
  // pictures not in yet: the stand-in head with the plain paws
  const ctx3 = recorder();
  peekCat(ctx3, 196, 804, 60, '#f39a4c', 100, 300, { face: { baked: {} } });
  assert.equal(ctx3.drawn.length, 0);
  assert.ok(ctx3.log.some(([k, v]) => k === '=fillStyle' && v === '#f39a4c'));
});

test('games.js loads without a browser: the server imports it too (src/share-card.js), and now cat-live.js with it', () => {
  const r = spawnSync(process.execPath, ['--no-warnings', '--input-type=module', '-e',
    "const m = await import('./public/games.js'); if (typeof m.runGame !== 'function' || typeof m.makeFace !== 'function') process.exit(3);"], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
