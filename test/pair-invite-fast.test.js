// «💌 Позвать половинку» stayed silent (the owner, 1.01 15:52: «позвать половинку не нажимается»). The log had three taps, the first
// answered in 14 s: the server drew the twitching box (the GIF encoder held the whole server), and Telegram opens its chat picker
// only right after a tap. Now the encoder is quick, and the card is made while its button is on screen, so a tap shares at once.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { encodeGIF, medianCut } from '../src/gif.js';
import { boxGIF, FRAMES, DELAY } from '../src/box-card.js';

/** The delay of each frame of a GIF made by encodeGIF (a global table of 256 colours, no local ones). */
function frameDelays(gif) {
  let p = 6 + 7 + 3 * 256, delay = null;
  const out = [];
  const skipBlocks = () => { while (gif[p]) p += gif[p] + 1; p += 1; };
  while (p < gif.length && gif[p] !== 0x3b) {
    if (gif[p] === 0x21) {
      const label = gif[p + 1];
      p += 2;
      if (label === 0xf9) delay = gif.readUInt16LE(p + 2);
      skipBlocks();
    } else if (gif[p] === 0x2c) {
      p += 10 + 1; // the image descriptor, the LZW code size
      skipBlocks();
      out.push(delay);
    } else throw new Error(`unknown block ${gif[p]} at ${p}`);
  }
  return out;
}

/** The median cut as it was (every box measured again for every cut): the palette must not change. */
function medianCutBefore(px, n) {
  let boxes = [px];
  while (boxes.length < n) {
    let best = -1, range = -1, ch = 0;
    boxes.forEach((b, i) => {
      if (b.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const p of b) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; }
        if (hi - lo > range) { range = hi - lo; best = i; ch = c; }
      }
    });
    if (best < 0 || range <= 0) break;
    const b = boxes[best].sort((x, y) => x[ch] - y[ch]);
    const mid = b.length >> 1;
    boxes.splice(best, 1, b.slice(0, mid), b.slice(mid));
  }
  const pal = boxes.map((b) => {
    const s = [0, 0, 0];
    for (const p of b) { s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; }
    return s.map((v) => Math.round(v / b.length));
  });
  while (pal.length < n) pal.push([0, 0, 0]);
  return pal;
}

test('the palette is the same as before, found without measuring every box again for every cut', () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const points = () => Array.from({ length: 6000 }, (_, i) => (i % 3
    ? [Math.floor(rnd() * 256), Math.floor(rnd() * 256), Math.floor(rnd() * 256)]
    : [200 + Math.floor(rnd() * 20), 90 + Math.floor(rnd() * 10), 120])); // a cluster, as the pink of the box
  const px = points(), copy = () => px.map((c) => [...c]); // both cut the same pixels (a cut sorts them in place)
  for (const n of [256, 16]) assert.deepEqual(medianCut(copy(), n), medianCutBefore(copy(), n), `${n} colours`);
  assert.deepEqual(medianCut([[5, 5, 5], [5, 5, 5]], 4), medianCutBefore([[5, 5, 5], [5, 5, 5]], 4), 'one colour only');
});

test('frames that repeat the one before are one frame that waits longer: the same loop, less work', () => {
  const w = 16, h = 8, f = (c) => Buffer.alloc(w * h * 4, c);
  assert.deepEqual(frameDelays(encodeGIF([f(40), f(40), f(40), f(200), f(120), f(120)], w, h, 6)), [18, 6, 12]);
  assert.deepEqual(frameDelays(encodeGIF([f(40), f(200), f(120)], w, h, 5)), [5, 5, 5], 'all different: as before');
  assert.deepEqual(frameDelays(encodeGIF([f(40), f(200), f(40)], w, h, 5)), [5, 5, 5], 'only the one right before counts');
});

test('the pair box: the still frames before the rustle are one, the loop keeps its length', async (t) => {
  const gif = await boxGIF({ fur: '#f39a4c' }, { pair: true });
  if (!gif) return t.skip('no renderer here (@resvg/resvg-js is optional)');
  const delays = frameDelays(gif);
  assert.ok(delays.length < FRAMES, `${delays.length} frames of ${FRAMES}`);
  assert.equal(delays.reduce((a, b) => a + b, 0), FRAMES * DELAY, 'the loop is as long as it was');
});

const app = fs.readFileSync(new URL('../public/app.js', import.meta.url), 'utf8');

/** prepareShare / takePrepared from app.js, with a Telegram, a server and a clock of the test's own. */
function prepared({ version = true } = {}) {
  const src = app.slice(app.indexOf('const PREP_TTL'), app.indexOf('/** The box\'s call buttons on screen'));
  const calls = [];
  let answer = { id: 'card-1' }, now = 1e12;
  const api = (route, body) => { calls.push([route, body]); return Promise.resolve(answer); };
  const tg = { shareMessage() {}, isVersionAtLeast: (v) => version && v === '8.0' };
  const clock = { now: () => now };
  const S = { chat: -5000000000123 };
  const made = new Function('api', 'tg', 'S', 'Date', `${src}; return { prepareShare, takePrepared };`)(api, tg, S, clock);
  return { ...made, calls, tick: (ms) => { now += ms; }, answer: (a) => { answer = a; } };
}

test('the card is made while its button is on screen, once; a tap takes it at once and the next one is made', async () => {
  const p = prepared();
  p.prepareShare('/api/pair/share');
  p.prepareShare('/api/pair/share');
  assert.deepEqual(p.calls, [['/api/pair/share', { chat: -5000000000123 }]], 'one card while the server draws');
  assert.equal(p.takePrepared('/api/pair/share'), null, 'not ready yet: the tap opens the picker with the link');
  await new Promise((r) => setTimeout(r, 0));
  p.prepareShare('/api/pair/share');
  assert.equal(p.calls.length, 1, 'a ready card is not made again');
  p.answer({ id: 'card-2' });
  assert.equal(p.takePrepared('/api/pair/share'), 'card-1');
  assert.equal(p.calls.length, 2, 'the next tap gets a fresh card');
  await new Promise((r) => setTimeout(r, 0));
  p.tick(21 * 60e3);
  assert.equal(p.takePrepared('/api/pair/share'), null, 'an old card is not sent: its picture is gone from the server');
});

test('an older Telegram makes no card; a failed one leaves the link', async () => {
  const old = prepared({ version: false });
  old.prepareShare('/api/pair/share');
  assert.deepEqual(old.calls, []);
  const dev = prepared();
  dev.answer({ dev: true }); // a server without a bot token
  dev.prepareShare('/api/box/share');
  await new Promise((r) => setTimeout(r, 0));
  assert.equal(dev.takePrepared('/api/box/share'), null);
  dev.prepareShare('/api/box/share');
  assert.equal(dev.calls.length, 2, 'it may try again later');
});

test('the two box buttons never wait for the server on a tap', () => {
  for (const [name, route] of [['sharePair', '/api/pair/share'], ['shareEgg', '/api/box/share']]) {
    const start = app.indexOf(`  ${name}: () => {`);
    assert.ok(start > 0, `${name} is not async`);
    const body = app.slice(start, app.indexOf('\n  },\n', start));
    assert.doesNotMatch(body, /\bawait\b/, `${name}: nothing to wait for between the tap and the picker`);
    assert.match(body, new RegExp(`const id = takePrepared\\('${route.replace(/\//g, '\\/')}'\\);\\s*if \\(id\\) return tg\\.shareMessage\\(id`));
  }
  assert.match(app, /bind\(\);\n\s*prepareShares\(\);/, 'every screen with the buttons gets their cards ready');
  assert.match(app, /if \(\$app\.querySelector\('\[data-a=sharePair\]'\)\) prepareShare\('\/api\/pair\/share'\)/);
  assert.match(app, /if \(\$app\.querySelector\('\[data-a=shareEgg\]'\)\) prepareShare\('\/api\/box\/share'\)/);
});
