// `npm run check`: syntax, gender forms in texts, ITEMS/WANTS/HABITS/GAMES consistency, wardrobe art, no secrets in git.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
const WEAR_SLOTS = ['head', 'neck', 'face', 'body', 'chest', 'back', 'leash'];

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = (root, ...args) => execFileSync('git', ['-C', root, 'ls-files', '-z', ...args], { encoding: 'utf8' }).split('\0').filter(Boolean);

// ---------- syntax ----------
export function checkSyntax(files) {
  const errors = [];
  for (const file of files) {
    try { execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' }); }
    catch (e) { errors.push(`${file}: ${String(e.stderr).split('\n').find((l) => /Error/.test(l)) || 'syntax error'}`); }
  }
  return errors;
}

// ---------- gender forms ----------
/** All string literals of a JS source; `${...}` inside templates is cut out (its own strings are listed separately). */
export function stringLiterals(src) {
  const out = [];
  let i = 0, line = 1;
  const next = () => { if (src[i] === '\n') line++; return src[i++]; };

  function quoted(q) {
    const start = line;
    let text = '';
    while (i < src.length) {
      const c = next();
      if (c === '\\') { const e = next(); text += e === 'n' ? '\n' : e; continue; }
      if (c === q) break;
      if (q === '`' && c === '$' && src[i] === '{') { next(); code(true); text += '…'; continue; }
      text += c;
    }
    out.push({ text, line: start });
  }
  function regex() {
    let inClass = false;
    while (i < src.length) {
      const c = next();
      if (c === '\\') next();
      else if (c === '[') inClass = true;
      else if (c === ']') inClass = false;
      else if ((c === '/' && !inClass) || c === '\n') return;
    }
  }
  function code(inTemplate) {
    let depth = 0;
    let prev = ''; // last significant token: decides whether `/` starts a regex
    while (i < src.length) {
      const c = next();
      if (c === '/' && src[i] === '/') { while (i < src.length && src[i] !== '\n') next(); continue; }
      if (c === '/' && src[i] === '*') { next(); while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) next(); next(); next(); continue; }
      if (c === "'" || c === '"' || c === '`') { quoted(c); prev = 'x'; continue; }
      if (c === '/' && (!prev || /^([(,=:[!&|?{};+\-*%<>~^]|return|typeof|case)$/.test(prev))) { regex(); prev = 'x'; continue; }
      if (/\s/.test(c)) continue;
      if (/[\w$]/.test(c)) {
        let word = c;
        while (i < src.length && /[\w$]/.test(src[i])) word += next();
        prev = word;
        continue;
      }
      if (c === '{') depth++;
      if (c === '}') { if (inTemplate && depth === 0) return; depth--; }
      prev = c;
    }
  }
  code(false);
  return out;
}

const resolveForms = (gender, text) => String(text).replace(/\{([^{}|]*)\|([^{}|]*)\}/g, (_, m, f) => (gender === 'm' ? m : f));

// a leftover brace next to Russian text or `|` is a broken form; braces in SQL comments and code are not
const BROKEN = /\{[^{}]*[а-яё|]|[а-яё|][^{}]*\}/i;

/** A brace that survives g() for either gender is a broken «{м|ж}» form: the player would see it. */
export function checkForms(sources) {
  const errors = [];
  for (const [file, src] of Object.entries(sources)) {
    for (const { text, line } of stringLiterals(src)) {
      const broken = ['m', 'f'].some((gender) => BROKEN.test(resolveForms(gender, text).replaceAll('{}', '')));
      if (broken) errors.push(`${file}:${line}: broken gender form: ${text.replace(/\n/g, ' ').slice(0, 90)}`);
    }
  }
  return errors;
}

// ---------- data consistency ----------
/** DONE_TEXT / FAIL_TEXT are not exported from src/life.js, so read the object literal from the source. */
export function objectLiteral(src, name) {
  const m = new RegExp(`const ${name} = (\\{[\\s\\S]*?\\n\\});`).exec(src);
  if (!m) throw new Error(`const ${name} not found`);
  return new Function(`return ${m[1]}`)();
}

const VIRTUAL_BOOSTS = ['feast']; // set by delicacies, not a shop item
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
const nonEmpty = (v) => Array.isArray(v) && v.length > 0;

/** data: {ITEMS, RARITY, SHOP_TABS, WANTS, HABITS, GAMES, BREEDS, BREED_TIERS, LOOK}; sources: {path: text}. */
export function checkData(data, sources) {
  const { ITEMS, RARITY, SHOP_TABS, WANTS, HABITS, GAMES, BREEDS, BREED_TIERS, LOOK } = data;
  const errors = [];
  const need = (ok, msg) => { if (!ok) errors.push(msg); };
  const code = Object.entries(sources).filter(([f]) => f.startsWith('src/')).map(([, s]) => s).join('\n');
  const refs = (re) => [...code.matchAll(re)].map((m) => m[1]);

  const kinds = [...SHOP_TABS.map((t) => t.kind), 'boost'];
  for (const [id, it] of Object.entries(ITEMS)) {
    const at = `ITEMS.${id}`;
    need(it.name && it.emoji, `${at}: name and emoji are required`);
    need(kinds.includes(it.kind), `${at}: unknown kind «${it.kind}»`);
    need(RARITY[it.rarity], `${at}: unknown rarity «${it.rarity}»`);
    if (it.price) need(it.price.coins > 0 || it.price.stars > 0, `${at}: price needs coins or stars`);
    if (it.kind === 'food') need(isNum(it.hunger), `${at}: food needs hunger`);
    if (it.kind === 'toy') need(isNum(it.mood) && (!it.price || isNum(it.uses)), `${at}: toy needs mood and uses (0 = forever)`);
    if (it.kind === 'tray') need(isNum(it.dirt), `${at}: tray needs dirt`);
    if (it.kind === 'boost') need(it.days > 0, `${at}: boost needs days`);
    if (it.kind === 'wear') {
      need(WEAR_SLOTS.includes(it.slot), `${at}: wear slot must be ${WEAR_SLOTS.join('/')}`);
      need(sources['public/cat-live.js']?.includes(`case '${id}':`), `${at}: not drawn — no case '${id}' in public/cat-live.js`);
    }
  }
  for (const id of refs(/(?:this\.has\(pet, |this\.grant\(pet, |ITEMS\[)'(\w+)'/g).concat(refs(/ITEMS\.(\w+)/g))) need(ITEMS[id], `src/ refers to a missing item «${id}»`);
  for (const id of refs(/boostActive\(pet, '(\w+)'/g)) need(ITEMS[id] || VIRTUAL_BOOSTS.includes(id), `src/ refers to a missing boost «${id}»`);

  const life = sources['src/life.js'] || '';
  const done = objectLiteral(life, 'DONE_TEXT');
  const failed = objectLiteral(life, 'FAIL_TEXT');
  const weights = /const weights = \{([\s\S]*?)\n\s*\};/.exec(life)?.[1] || '';
  const chosen = [...weights.matchAll(/^\s*(\w+):/gm)].map((m) => m[1]);
  for (const [k, w] of Object.entries(WANTS)) {
    need(w.emoji && w.button && w.need >= 1 && w.ttl > 0 && nonEmpty(w.texts), `WANTS.${k}: emoji, button, need, ttl, texts are required`);
    need(nonEmpty(done[k]), `WANTS.${k}: no DONE_TEXT in src/life.js`);
    need(nonEmpty(failed[k]), `WANTS.${k}: no FAIL_TEXT in src/life.js (the minute tick would crash)`);
    need(chosen.includes(k), `WANTS.${k}: no weight in chooseWant, the cat never asks for it`);
  }
  for (const k of [...Object.keys(done), ...Object.keys(failed), ...chosen, ...refs(/spawnWant\([^\n]*?, '(\w+)', now/g)]) need(WANTS[k], `src/life.js refers to a missing want «${k}»`);

  const habitIds = HABITS.map((h) => h.id);
  need(new Set(habitIds).size === habitIds.length, 'HABITS: duplicate id');
  HABITS.forEach((h, i) => {
    need(h.id && h.name && h.emoji && isNum(h.day), `HABITS.${h.id}: id, name, emoji, day are required`);
    need(!i || h.day >= HABITS[i - 1].day, `HABITS.${h.id}: keep the list sorted by day (the app shows the next two)`);
  });
  for (const id of refs(/hasHabit\(pet, '(\w+)'/g)) need(habitIds.includes(id), `src/ refers to a missing habit «${id}»`);

  const games = sources['public/games.js'] || '';
  const map = /const draw0 = \{([^}]*)\}/.exec(games)?.[1] || '';
  const drawn = Object.fromEntries([...map.matchAll(/(\w+): (\w+)/g)].map((m) => [m[1], m[2]]));
  // a game of its own module (GAME_MODULES: public/play/<id>.js, loaded as it opens) is drawn by that module's play
  const mods = /const GAME_MODULES = \{([^}]*)\}/.exec(games)?.[1] || '';
  const moduled = Object.fromEntries([...mods.matchAll(/(\w+): '\.\/([\w/.-]+\.js)'/g)].map((m) => [m[1], m[2]]));
  for (const [k, gm] of Object.entries(GAMES)) {
    need(gm.name && gm.emoji && gm.desc && ['strength', 'agility'].includes(gm.stat), `GAMES.${k}: name, emoji, desc, stat are required`);
    need(isNum(gm.day) && gm.par > 0 && gm.max > 0 && (gm.minSec > 0 || gm.perSec > 0), `GAMES.${k}: day, par, max and minSec or perSec are required`);
    need(moduled[k] ? fs.existsSync(path.join(ROOT, 'public', moduled[k])) && /export function play\(/.test(fs.readFileSync(path.join(ROOT, 'public', moduled[k]), 'utf8'))
      : drawn[k] && games.includes(`function ${drawn[k]}(`), `GAMES.${k}: not in runGame's map in public/games.js nor in GAME_MODULES with a module exporting play (it would silently run «Рыбный дождь»)`);
    need(nonEmpty(gm.rules) && gm.rules.every((r) => Array.isArray(r) && r.length === 2 && r.every((x) => typeof x === 'string' && x)) && gm.how,
      `GAMES.${k}: rules [[icon or word, points], …] and how are required (the card on the countdown)`);
  }
  for (const k of [...Object.keys(drawn), ...Object.keys(moduled)]) need(GAMES[k], `public/games.js draws a missing game «${k}»`);

  for (const [id, b] of Object.entries(BREEDS)) {
    need(BREED_TIERS[b.tier] && b.tier !== 'none' && b.tier !== 'mix', `BREEDS.${id}: tier must be rare, veryrare or legendary`);
    need(b.name && b.gen, `BREEDS.${id}: name and gen («Метис …а») are required`);
    for (const [k, opts] of Object.entries(b.look || {})) {
      need(LOOK[k] && nonEmpty(opts), `BREEDS.${id}: unknown or empty look «${k}»`);
      if (LOOK[k] && nonEmpty(opts)) need(opts.every((v) => (k === 'fur' ? /^#[0-9a-f]{6}$/i.test(v) : LOOK[k].includes(v))), `BREEDS.${id}: bad value in look.${k}`);
    }
  }
  return errors;
}

// ---------- wardrobe (V3: src/wardrobe-v3-items.json, art in public/wardrobe-v2/) ----------
const V3_PRICES = { coins: [30, 60, 100, 180], stars: [5, 15, 29, 59, 99] };

/** items: the V3 table; art: public/wardrobe-v2/render.js; toySvg(id) → the toy's SVG text or null. Returns { errors, notes }. */
export function checkWardrobe(items, art, toySvg) {
  const errors = [];
  const need = (ok, msg) => { if (!ok) errors.push(msg); };
  const all = Object.entries(items);
  need(all.filter(([, x]) => x.kind === 'wear').length === 960, 'wardrobe: 960 wearables expected');
  need(all.filter(([, x]) => x.kind === 'toy').length === 50, 'wardrobe: 50 toys expected');
  for (const [id, x] of all) {
    const at = `wardrobe ${id}`;
    need(['any', 'm', 'f'].includes(x.gender), `${at}: gender must be any/m/f`);
    need(x.name && x.emoji, `${at}: name and emoji are required`);
    if (x.kind === 'toy') {
      need(/^toy_\d\d$/.test(id) && x.action && isNum(x.mood), `${at}: toy needs action and mood`);
      const svg = toySvg(id);
      need(svg && /^<svg/.test(svg.trim()) && !/<script|href\s*=\s*"(?!#)|NaN|undefined/i.test(svg), `${at}: toy SVG missing or unsafe`);
      continue;
    }
    need(x.kind === 'wear' && WEAR_SLOTS.includes(x.slot), `${at}: wear slot must be ${WEAR_SLOTS.join('/')}`);
    need(art.v2Key(id, x.slot), `${at}: id does not match its slot`);
    const [cur, n] = x.price?.coins ? ['coins', x.price.coins] : ['stars', x.price?.stars];
    need(V3_PRICES[cur].includes(n), `${at}: price ${n} ${cur} is not in the price table`);
    let svg = '';
    try { svg = art.thumbnail(id); } catch (e) { errors.push(`${at}: thumbnail throws: ${e.message}`); continue; }
    need(svg && !/NaN|undefined|\[object/.test(svg), `${at}: thumbnail empty or broken`);
  }
  return { errors, notes: [] };
}

// ---------- secrets ----------
const SECRETS = [
  /(?<!\d)\d{8,10}:[A-Za-z0-9_-]{35}/, // Telegram bot token
  /\b(?:ghp|gho|ghs)_[A-Za-z0-9]{36}|github_pat_\w{60,}/,
  /\b[A-Z_]*(?:TOKEN|SECRET)[ \t]*=[ \t]*["']?[A-Za-z0-9_:-]{16,}/,
];

export function checkSecrets(root, files = git(root)) {
  const errors = [];
  for (const file of files) {
    const base = path.basename(file);
    if (/^\.env(\..*)?$/.test(base) && base !== '.env.example') { errors.push(`${file}: .env must not be in git`); continue; }
    let buf;
    try { buf = fs.readFileSync(path.join(root, file)); } catch { continue; }
    if (buf.includes(0)) continue;
    buf.toString('utf8').split('\n').forEach((l, n) => { if (SECRETS.some((re) => re.test(l))) errors.push(`${file}:${n + 1}: looks like a token or secret`); });
  }
  return errors;
}

/** src/news.json, the lines for the players' news channel (src/news.js): ids unique, real days, words, ≤2 photos that exist. */
export function checkNews(entries, fileExists) {
  const errors = [];
  if (!Array.isArray(entries)) return ['news.json: must be a list'];
  const seen = new Set();
  entries.forEach((n, i) => {
    const at = `news.json[${i}]${n?.id ? ` ${n.id}` : ''}`;
    const need = (ok, msg) => { if (!ok) errors.push(`${at}: ${msg}`); };
    need(typeof n?.id === 'string' && /^[\w-]+$/.test(n.id), 'id must be letters, digits, - or _');
    need(!seen.has(n?.id), 'id repeats');
    seen.add(n?.id);
    const d = /^\d{4}-\d{2}-\d{2}$/.test(n?.day ?? '') && new Date(`${n.day}T00:00:00Z`);
    need(d && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === n.day, 'day must be a real YYYY-MM-DD');
    need(typeof n?.text === 'string' && n.text.trim().length > 0, 'text is empty');
    const photos = n?.photos ?? [];
    need(Array.isArray(photos) && photos.length <= 2, 'photos: a list of at most 2');
    for (const p of Array.isArray(photos) ? photos : []) {
      need(typeof p === 'string' && /^public\/news\/[\w.-]+\.jpe?g$/.test(p), `photo ${p}: must be public/news/*.jpg`);
      if (typeof p === 'string') need(fileExists(p), `photo ${p}: no such file`);
    }
  });
  return errors;
}

async function main() {
  const files = git(ROOT, '--cached', '--others', '--exclude-standard').filter((f) => fs.existsSync(path.join(ROOT, f)));
  const js = files.filter((f) => /\.m?js$/.test(f));
  const read = (list) => Object.fromEntries(list.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]));
  const game = js.filter((f) => /^(src|public)\/|^server\.js$/.test(f));
  const results = { syntax: checkSyntax(js.map((f) => path.join(ROOT, f))), secrets: checkSecrets(ROOT), forms: [], data: [], wardrobe: [], news: [] };
  let notes = [];
  if (!results.syntax.length) {
    results.forms = checkForms(read(game));
    results.data = checkData(await import(pathToFileURL(path.join(ROOT, 'public/shared.js'))), read(game));
    const items = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/wardrobe-v3-items.json'), 'utf8'));
    const toySvg = (id) => { try { return fs.readFileSync(path.join(ROOT, 'public/wardrobe-v2/svg/toys', `${id}.svg`), 'utf8'); } catch { return null; } };
    try { results.news = checkNews(JSON.parse(fs.readFileSync(path.join(ROOT, 'src/news.json'), 'utf8')), (p) => fs.existsSync(path.join(ROOT, p))); }
    catch (e) { results.news = [`src/news.json: ${e.message}`]; }
    ({ errors: results.wardrobe, notes } = checkWardrobe(items, await import(pathToFileURL(path.join(ROOT, 'public/wardrobe-v2/render.js'))), toySvg));
  }
  let failed = 0;
  for (const [name, errors] of Object.entries(results)) {
    console.log(`${errors.length ? 'FAIL' : 'ok  '} ${name}`);
    for (const e of errors) console.log(`     ${e}`);
    failed += errors.length;
  }
  if (notes.length) console.log(`note wardrobe art in progress (drafts are not sold):\n     ${notes.join('\n     ')}`);
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
