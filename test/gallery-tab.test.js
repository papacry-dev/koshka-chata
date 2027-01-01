import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// The owner, 1.01: «Галерею кошечки перенесём в середину между играми, выставкой… чтобы тоже основная категория была».
// The gallery is the middle one of five tabs; its hall opens with the tab above the tab bar, which stays on top.
const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), 'utf8');
const app = read('app.js'), gallery = read('gallery.js'), css = read('style.css');
const petTab = app.slice(app.indexOf('function petTab('), app.indexOf('\nfunction ', app.indexOf('function petTab(') + 10));

test('five tabs: the gallery between the games and the fair; «Кошка» has no gallery button any more', () => {
  assert.match(app, /const tabs = \[\['pet', '🐈', '\{Кот\|Кошка\}'\], \['games', '🎮', 'Игры'\], \['gallery', '🖼️', 'Галерея'\], \['fair', '🏆', 'Выставка'\], \['shop', '🛍️', 'Магазин'\]\];/);
  assert.match(app, /\{ pet: petTab, games: gamesTab, gallery: galleryTab, fair: fairTab, shop: shopTab \}\[S\.tab\]\(\)/);
  assert.ok(petTab.length > 100 && !petTab.includes('data-a="gallery"'));
});

test('the hall follows the tab: opened on it, closed by another tab or home, its «back» returns to the tab before', () => {
  assert.match(app, /maybeGift\(\);\n  syncMuseum\(\);/, 'every render keeps the hall and the tab in step');
  assert.match(app, /if \(museum && \(!want \|\| museum\.chat !== S\.chat\)\) \{ const m = museum; museum = null; m\.close\(\); \}/);
  assert.match(app, /tab: true, handle: m,/);
  assert.match(app, /onClose: \(\) => \{ if \(museum !== m\) return; museum = null; if \(S\.tab === 'gallery'\) \{ S\.tab = beforeGallery; render\(\); \} \}/);
  assert.match(app, /tab: \(v\) => \{ if \(v === 'gallery' && S\.tab !== 'gallery'\) beforeGallery = S\.tab;/);
  assert.match(app, /gallery: \(\) => handlers\.tab\('gallery'\)/, 'the button under a hall that failed opens it again');
  assert.match(gallery, /shell\.className = ctx\.tab \? 'museum museum--tab' : 'museum';/);
  assert.match(gallery, /if \(ctx\.handle\) ctx\.handle\.close = close;/);
  assert.match(gallery, /if \(gone\) return;[\s\S]*ctx\.onClose\?\.\(\);\n  \};/, 'closing twice is harmless, and the app hears it');
});

test('the hall ends above the tab bar and the bar stays on top of it', () => {
  assert.match(css, /body\.museum-tab \.tabbar \{ z-index: 90; \}/);
  assert.match(css, /\.museum\.museum--tab \{ bottom: calc\(var\(--tabbar\) \+ env\(safe-area-inset-bottom\)\); \}/);
  assert.match(css, /\.museum--tab \.museum-fit \{ --h: min\(calc\(100vh - var\(--tabbar\)/);
  const z = Number(/\.museum \{[^}]*z-index: (\d+)/.exec(css)[1]);
  assert.ok(z < 90, `the hall (z ${z}) under the bar`);
});
