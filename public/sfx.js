// Cat sounds (WebAudio). Files in /sfx are made with earshot; webm (Opus) where the browser plays it, else mp3.
// Unlocked on the first touch (mobile webviews start the audio context suspended).
const AC = window.AudioContext || window.webkitAudioContext;
let ctx = null;
const buffers = {};
const loading = {};
const ext = (() => { try { return new Audio().canPlayType('audio/webm; codecs="opus"') ? 'webm' : 'mp3'; } catch { return 'mp3'; } })();
const NAMES = ['meow1', 'meow2', 'meow3', 'purr', 'crunch', 'pour', 'squeak', 'bell', 'litter', 'chirp'];

export const sound = {
  get on() { return localStorage.getItem('sound') !== 'off'; },
  set on(v) { localStorage.setItem('sound', v ? 'on' : 'off'); if (!v) stopPurr(); },
};

function ensure() {
  if (!AC) return null;
  if (!ctx) { ctx = new AC(); NAMES.forEach(load); }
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

let purrSrc = null;
function stopPurr() { try { purrSrc?.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15); purrSrc?.src.stop(ctx.currentTime + 0.6); } catch {} purrSrc = null; }

/** play('meow1', {rate, vol, delay}) — silently does nothing when muted, unsupported or not loaded yet. */
export async function play(name, { rate = 1, vol = 1, delay = 0 } = {}) {
  if (!sound.on || !ensure()) return null;
  if (!buffers[name]) await load(name);
  const buf = buffers[name];
  if (!buf) return null;
  const src = ctx.createBufferSource();
  const gain = ctx.createGain();
  src.buffer = buf;
  src.playbackRate.value = rate;
  gain.gain.value = vol;
  src.connect(gain).connect(ctx.destination);
  src.start(ctx.currentTime + delay);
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
