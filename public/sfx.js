// Cat sounds and the mini-games' sounds (WebAudio). Files in /sfx are made with earshot; webm (Opus) where the browser plays
// it, else mp3. Unlocked on the first touch (mobile webviews start the audio context suspended): the cat's sounds load then, a
// game's own when it opens (preload). Every sound goes through one bus: a compressor holds down a cascade of many sounds at once
// (one alone passes untouched), and one sound rings at most a few times at once, the oldest copy gives way.
const AC = window.AudioContext || window.webkitAudioContext;
let ctx = null, bus = null;
const buffers = {};
const loading = {};
const voices = {}; // name → its copies still ringing: [{ src, gain, end }]
const started = {}; // name → when its last copy starts (context seconds)
const ext = (() => { try { return new Audio().canPlayType('audio/webm; codecs="opus"') ? 'webm' : 'mp3'; } catch { return 'mp3'; } })();
const NAMES = ['meow1', 'meow2', 'meow3', 'purr', 'crunch', 'pour', 'squeak', 'bell', 'litter', 'chirp'];
const COPIES = 4;

export const sound = {
  get on() { return localStorage.getItem('sound') !== 'off'; },
  set on(v) { localStorage.setItem('sound', v ? 'on' : 'off'); if (!v) stopPurr(); },
};

function ensure() {
  if (!AC) return null;
  if (!ctx) {
    ctx = new AC();
    // the bus: untouched under -8 dBFS, a louder sum is held down (8:1, a soft knee); the make-up gain the compressor adds by
    // itself (+3 dB at these settings, as the Web Audio spec computes it) is taken back, so a sound alone plays as loud as before
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -8; comp.knee.value = 6; comp.ratio.value = 8; comp.attack.value = 0.003; comp.release.value = 0.15;
    const out = ctx.createGain();
    out.gain.value = 0.707;
    comp.connect(out).connect(ctx.destination);
    bus = comp;
    NAMES.forEach(load);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}
async function load(name) {
  if (buffers[name] || loading[name]) return loading[name];
  loading[name] = fetch(`sfx/${name}.${ext}`).then((r) => r.arrayBuffer())
    .then((b) => new Promise((res, rej) => ctx.decodeAudioData(b, res, rej)))
    .then((buf) => { buffers[name] = buf; })
    .catch(() => {});
  return loading[name];
}
['pointerdown', 'touchstart', 'keydown'].forEach((ev) => window.addEventListener(ev, ensure, { once: true, passive: true }));
// iOS lets audio start from a touch that ends or a click: a context still (or again) suspended comes back on the next one
['touchend', 'click'].forEach((ev) => window.addEventListener(ev, () => { if (ctx && ctx.state !== 'running' && ctx.state !== 'closed') ctx.resume().catch(() => {}); }, { passive: true }));

/** A game's sounds, loaded as it opens (the cat's own come on the first touch): resolves once they are in, or after `ms`. Muted: nothing loads. */
export function preload(names, ms = 800) {
  if (!sound.on || !ensure()) return Promise.resolve();
  return Promise.race([Promise.all(names.map(load)), new Promise((done) => setTimeout(done, ms))]);
}

let purrSrc = null;
function stopPurr() { try { purrSrc?.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15); purrSrc?.src.stop(ctx.currentTime + 0.6); } catch {} purrSrc = null; }

/** play('meow1', {rate, vol, delay}) — silently does nothing when muted, unsupported or not loaded yet. A game passes wait: false
 *  (a sound late is worse than none: one still loading is skipped), gap (ms: not again sooner) and max (copies at once). */
export async function play(name, { rate = 1, vol = 1, delay = 0, wait = true, gap = 0, max = COPIES } = {}) {
  if (!sound.on || !ensure()) return null;
  if (!buffers[name]) {
    if (!wait) { load(name); return null; }
    await load(name);
  }
  const buf = buffers[name];
  if (!buf) return null;
  const now = ctx.currentTime, at = now + delay;
  if (gap && at - (started[name] ?? -Infinity) < gap / 1000) return null;
  started[name] = at;
  const alive = (voices[name] || []).filter((v) => v.end > now);
  while (alive.length >= max) { // the oldest copy gives way, faded in a few milliseconds (no click)
    const v = alive.shift();
    try { v.gain.gain.cancelScheduledValues(now); v.gain.gain.setTargetAtTime(0, now, 0.01); v.src.stop(now + 0.05); } catch {}
  }
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  src.buffer = buf;
  src.playbackRate.value = rate;
  gain.gain.value = vol;
  src.connect(gain).connect(bus);
  src.start(at);
  alive.push({ src, gain, end: at + buf.duration / rate });
  voices[name] = alive;
  return { src, gain };
}

const r = (a, b) => a + Math.random() * (b - a);
const meow = (o = {}) => play(`meow${1 + Math.floor(Math.random() * 3)}`, { rate: r(0.95, 1.12) * (o.rate || 1), vol: o.vol ?? 0.8, delay: o.delay || 0 });

/** A purr that fades in and out (one at a time). */
export async function purr({ vol = 0.7, delay = 0 } = {}) {
  if (purrSrc) return;
  const p = await play('purr', { vol: 0, delay, rate: r(0.95, 1.05) });
  if (!p) return;
  purrSrc = p;
  const t = ctx.currentTime + delay;
  p.gain.gain.setValueAtTime(0, t);
  p.gain.gain.linearRampToValueAtTime(vol, t + 0.4);
  p.gain.gain.setValueAtTime(vol, t + 2.1);
  p.gain.gain.linearRampToValueAtTime(0, t + 2.8);
  p.src.onended = () => { if (purrSrc === p) purrSrc = null; };
}

const content = (pet) => pet && pet.hunger >= 70 && pet.mood >= 65;

/** Sounds for what the cat just went through. `pet` is the state after the action. */
export const catSfx = {
  // a tap on the cat
  tap(pet) {
    if (!pet || pet.status === 'egg') return meow({ rate: 1.25, vol: 0.6 }); // kitten: higher, quieter
    if (pet.sleeping) return purr({ vol: 0.35 });
    if (content(pet) && Math.random() < 0.5) return purr({ vol: 0.6 });
    return meow({ rate: pet.stage <= 1 ? 1.2 : 1 });
  },
  feed(pet) {
    play('pour', { vol: 0.55, rate: r(1.1, 1.25) });
    for (let i = 0; i < 4; i++) play('crunch', { delay: 0.55 + i * r(0.17, 0.24), rate: r(1.2, 1.6), vol: r(0.5, 0.75) });
    if (content(pet)) purr({ delay: 1.5 });
    else meow({ delay: 1.5, vol: 0.6 });
  },
  pet(pet) { purr({ vol: 0.75 }); if (Math.random() < 0.4) meow({ delay: 1.2, vol: 0.5, rate: 1.1 }); },
  play() { play('squeak', { rate: r(0.9, 1.2), vol: 0.7 }); play('bell', { delay: 0.25, rate: r(1.3, 1.6), vol: 0.45 }); play('squeak', { delay: 0.5, rate: r(1.0, 1.3), vol: 0.55 }); },
  litter() { play('litter', { rate: r(0.9, 1.1), vol: 0.9 }); play('litter', { delay: 0.35, rate: r(1.0, 1.2), vol: 0.8 }); play('chirp', { delay: 0.9, vol: 0.6 }); },
  heal() { meow({ rate: 0.9, vol: 0.5 }); },
  warm() { meow({ rate: 1.3, vol: 0.6 }); purr({ delay: 0.9, vol: 0.5 }); },
  hatch() { meow({ rate: 1.25 }); play('chirp', { delay: 0.2 }); },
  coin() { play('chirp', { vol: 0.7, rate: 1.2 }); },
  // the author's gift opens: a magic swell, a burst of sparkles and a happy chord (the owner chose it, 31.12), then she is
  // pleased with herself. The file loads when the box appears (giftReady), so it starts with the lid.
  giftReady() { if (ensure()) load('gift'); },
  gift() { play('gift', { vol: 0.9 }); meow({ delay: 2.2, rate: 1.1, vol: 0.55 }); },
};
