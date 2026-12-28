// Preview of one wardrobe section on the cat, for whoever draws it.
//   node scripts/wardrobe-preview.mjs <section> [out.png]     (default shots/wardrobe-<section>.png)
// Rows: every model in its 5 colours on a stage-3 ginger tabby; then each model on a teen siamese
// with big ears, a wise fluffy black tom, a kitten, and a few poses (sleep, eat, want, play).
// CHROME=/path/to/chrome overrides the Playwright Chromium.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { catSVG } from '../public/cat-live.js';
import { SECTIONS, SECTION_MODELS, COLORS_PER_MODEL, MODELS_PER_SECTION, WARDROBE, wardrobeId } from '../public/wardrobe.js';

const ROOT = path.resolve(import.meta.dirname, '..');
const [section, outArg] = process.argv.slice(2);
if (!SECTIONS[section]) {
  console.error(`usage: node scripts/wardrobe-preview.mjs <${Object.keys(SECTIONS).join('|')}> [out.png]`);
  process.exit(1);
}
const out = path.resolve(outArg || path.join(ROOT, 'shots', `wardrobe-${section}.png`));
const { slot, name } = SECTIONS[section];
const models = SECTION_MODELS[section];

const ginger = { name: 'Мурка', gender: 'f', breed: '', stage: 3, mood: 80, hunger: 80, health: 90, clean: 80,
  look: { fur: '#f39a4c', pattern: 'tabby', eyes: '#7cc45a', ears: 'normal', coat: 'short', tail: 'normal', nose: '#f59aab' } };
const others = [
  ['сиамская, подросток, большие уши', { ...ginger, breed: 'siamese', stage: 2, look: { ...ginger.look, fur: '#c9b3a3', pattern: 'pointed', eyes: '#5aa9e6', ears: 'big', nose: '#3b2b2b' } }],
  ['кот, мудрый, пушистый, во фраке', { ...ginger, name: 'Барсик', gender: 'm', stage: 4, look: { ...ginger.look, fur: '#2e2a2b', pattern: 'tuxedo', coat: 'fluffy', tail: 'fluffy', ears: 'lynx' } }],
  ['котёнок, вислоухий', { ...ginger, stage: 1, look: { ...ginger.look, fur: '#9a9a9a', ears: 'fold' } }],
];
const POSES = ['sleep', 'eat', 'want', 'play', 'happy'];

let n = 0;
function cell(pet, id, caption, pose = 'idle') {
  const svg = catSVG({ ...pet, equipped: { [slot]: id } }, pose, `p${n++}`, null);
  return `<figure>${svg}<figcaption>${caption}</figcaption></figure>`;
}
const rows = [];
models.forEach((m, i) => {
  const ids = Array.from({ length: COLORS_PER_MODEL }, (_, k) => wardrobeId(section, i + 1, k + 1));
  const price = WARDROBE[ids[0]]?.price;
  rows.push(`<h2>${String(i + 1).padStart(2, '0')} · ${m?.name ?? '???'} · ${price?.coins ? `${price.coins} 🪙` : `★${price?.stars}`}${m?.draft ? ' · черновик' : ''}</h2>
    <div class="row">${ids.map((id) => (WARDROBE[id] ? cell(ginger, id, WARDROBE[id].name) : `<figure class="miss">нет цвета ${id.slice(-1)}</figure>`)).join('')}</div>`);
});
for (const [label, pet] of others) {
  rows.push(`<h2>${label}</h2><div class="row">${models.map((m, i) => cell(pet, wardrobeId(section, i + 1, 1 + (i % COLORS_PER_MODEL)), m?.name ?? '')).join('')}</div>`);
}
if (models.length) {
  rows.push(`<h2>позы</h2><div class="row">${POSES.map((pose, k) => cell(ginger, wardrobeId(section, 1 + (k % models.length), 1 + (k % COLORS_PER_MODEL)), pose, pose)).join('')}</div>`);
}

const cols = Math.max(COLORS_PER_MODEL, models.length, POSES.length);
const width = 16 * 2 + cols * 246;
const height = 60 + rows.length * 300;
const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;padding:16px;background:#fdf3e7;font:14px system-ui,sans-serif;color:#4a3340}
.row{display:flex;gap:10px;margin-bottom:6px} figure{margin:0;width:236px;text-align:center;background:#fff8ef;border-radius:14px;padding:4px}
figure svg{width:236px;height:218px} .miss{display:grid;place-items:center;height:240px;color:#c33}
h1{font-size:18px;margin:0 0 8px} h2{font-size:15px;margin:10px 0 4px}
</style><h1>${name}: ${models.length} из ${MODELS_PER_SECTION} моделей</h1>${rows.join('')}`;

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wardrobe-'));
const page = path.join(dir, `${section}.html`);
fs.writeFileSync(page, html);
fs.mkdirSync(path.dirname(out), { recursive: true });
const chrome = process.env.CHROME || (() => {
  const base = path.join(os.homedir(), '.cache/ms-playwright');
  for (const d of fs.existsSync(base) ? fs.readdirSync(base).filter((x) => x.startsWith('chromium-')).sort().reverse() : []) {
    for (const sub of ['chrome-linux64', 'chrome-linux']) {
      const p = path.join(base, d, sub, 'chrome');
      if (fs.existsSync(p)) return p;
    }
  }
  return 'chromium';
})();
execFileSync(chrome, ['--headless=new', '--no-sandbox', '--hide-scrollbars', `--screenshot=${out}`, `--window-size=${width},${height}`,
  '--virtual-time-budget=3000', `file://${page}`], { stdio: 'ignore' });
console.log(`${out}\n${page}`);
