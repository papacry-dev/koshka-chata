#!/usr/bin/env node
// QA of the game in a real browser: a DEV server of its own (no bot, a fresh base), headless Chrome over CDP, and
// the scenarios in scripts/qa/scenarios/. Not part of `npm test`: CI has no Chrome.
//
//   node scripts/qa/run.mjs                 every scenario
//   node scripts/qa/run.mjs pairs shop      scenarios whose file name has one of these words
//   node scripts/qa/run.mjs --list          the list
//   node scripts/qa/run.mjs --shots care    a picture of every screen the scenario checks, to look at
//
// The report and the pictures of failures go to shots/qa/<time>/ (shots/ is not in git).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { connect, launchChrome, sleep } from './lib/cdp.mjs';
import { createServer, freePort, portFree, ROOT } from './lib/server.mjs';
import { genderWords, wrongGender } from './lib/gender.mjs';
import { Player } from './lib/page.mjs';

if (!process.execArgv.includes('--no-warnings')) { // node:sqlite's experimental warning would clutter the report
  const { spawnSync } = await import('node:child_process');
  process.exit(spawnSync(process.execPath, ['--no-warnings', ...process.execArgv, ...process.argv.slice(1)], { stdio: 'inherit' }).status ?? 1);
}
const args = process.argv.slice(2);
const flags = new Set(args.filter((a) => a.startsWith('--')));
const words = args.filter((a) => !a.startsWith('--'));
const SCEN = path.join(path.dirname(fileURLToPath(import.meta.url)), 'scenarios');
const files = fs.readdirSync(SCEN).filter((f) => /\.mjs$/.test(f)).sort();
const chosen = files.filter((f) => !words.length || words.some((w) => f.includes(w)));
if (flags.has('--list')) { for (const f of files) console.log(f.replace(/\.mjs$/, ''), '—', (await import(pathToFileURL(path.join(SCEN, f)))).default.title); process.exit(0); }
if (!chosen.length) { console.error(`Нет сценариев под «${words.join(' ')}». Список: --list`); process.exit(2); }

export const ADMIN = 9001; // ADMIN_IDS of the QA server: the author's page and the statistics
const stamp = new Date().toISOString().replace(/[:T]/g, '-').slice(0, 19);
let dir = path.join(ROOT, 'shots', 'qa', stamp);
for (let n = 2; fs.existsSync(dir); n++) dir = path.join(ROOT, 'shots', 'qa', `${stamp}-${n}`); // two runs in one second
fs.mkdirSync(dir, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'koshka-qa-'));

const cdpPort = Number(process.env.QA_CDP_PORT) || ((await portFree(9376)) ? 9376 : await freePort());
const server = createServer({ dir: tmp, port: Number(process.env.QA_PORT) || await freePort(), admins: [ADMIN] });
const run = {
  dir, server, shots: 0, dict: genderWords(ROOT), current: null, results: [], allShots: flags.has('--shots'),
  fail(msg, player) { const c = run.current; if (!c) return console.error('FAIL', msg); if (c.failures.some((f) => f.msg === msg)) return; const f = { msg }; c.failures.push(f); console.log(`    ✗ ${msg}`); if (player) c.pendingShots.push(player.shot('fail').then((file) => { f.shot = path.basename(file); })); },
  warn(msg) { const c = run.current; if (c && !c.warnings.includes(msg)) c.warnings.push(msg); },
  weak(msg) { const c = run.current; if (c && !c.weak.includes(msg)) c.weak.push(msg); },
  idle: () => Promise.allSettled(run.current?.pendingShots || []),
  /** Buttons under 30 px: once per kind of button in a scenario (the top bar is on every screen). */
  small(key, text) { const c = run.current; if (c && !c.small.has(key)) c.small.set(key, text); },
};

let chrome;
const t0 = Date.now();
try {
  await server.start();
  chrome = await launchChrome({ port: cdpPort, profile: path.join(tmp, 'chrome'), log: path.join(tmp, 'chrome.log') });
  run.browser = await connect(chrome.ws);
  console.log(`QA: сервер ${server.base}, Chrome :${cdpPort}, отчёт ${path.relative(ROOT, dir)}/`);
  let chatSeq = 0;
  for (const [i, f] of chosen.entries()) {
    const sc = (await import(pathToFileURL(path.join(SCEN, f)))).default;
    const name = f.replace(/\.mjs$/, '');
    const c = run.current = { name, title: sc.title, failures: [], warnings: [], weak: [], notes: [], known: [], steps: [], pendingShots: [], players: [], api4xx: [], small: new Map(), ms: 0 };
    console.log(`\n▶ ${name}: ${sc.title}`);
    const logFrom = server.logSize();
    const started = Date.now();
    let allowed = [];
    const t = {
      server, run, dir, ADMIN,
      api: (uid, nm) => server.api(uid, nm),
      /** A group id of its own for each call: scenarios never meet in one chat. */
      chat: () => -(1000000000 + (i + 1) * 1000 + ++chatSeq),
      async player(opts) { const p = await new Player(run, opts).start(); c.players.push(p); return p; },
      async step(title, fn) {
        const s0 = Date.now();
        console.log(`  · ${title}`);
        c.steps.push(title);
        try { return await fn(); } finally { t.flush(title); if (Date.now() - s0 > 20e3) c.notes.push(`шаг «${title}» шёл ${Math.round((Date.now() - s0) / 1000)} с`); }
      },
      check(ok, msg, player) { if (!ok) run.fail(msg, player); return !!ok; },
      /** Words of the other gender in a text that is not on a screen (the bot's messages from the DEV log). */
      genderText(label, text, gender) {
        for (const w of wrongGender(text, gender, run.dict)) {
          const msg = `${label}: ${gender === 'm' ? 'у кота женское' : 'у кошки мужское'} слово «${w.word}»: …${w.around}…`;
          if (w.strong) run.fail(msg); else run.weak(msg);
        }
        if (/\{[^{}\n]{0,40}\|[^{}\n]{0,40}\}/.test(text)) run.fail(`${label}: нераскрытая форма рода: «${text.slice(0, 120)}»`);
      },
      note: (msg) => { c.notes.push(msg); console.log(`    ℹ ${msg}`); },
      warn: (msg) => run.warn(msg),
      /** A failure that is known and fixed elsewhere (a pull request): reported, does not fail the run. */
      known: (msg) => { c.known.push(msg); console.log(`    ⚠ известное: ${msg}`); },
      /** Page problems matching re are expected from now on (a server that is down on purpose); t.allow() clears. */
      allow: (...re) => { allowed = re; c.allowed = re; },
      /** Page problems so far: failures, except expected ones; API 4xx are kept for the report. */
      flush(where = '') {
        for (const p of c.players) {
          for (const e of p.takeEvents()) {
            const line = `${p.label}: ${e.kind}: ${e.text}`;
            if (allowed.some((re) => re.test(e.text) || re.test(e.kind))) continue;
            if (e.kind === 'api4xx') { c.api4xx.push(`${where}: ${line}`); continue; }
            if (e.kind === 'warn' || e.kind === 'external' || e.kind === 'dialog') { run.warn(`${where}: ${line}`); continue; }
            if (e.kind === 'qa') { c.notes.push(`${where}: ${line}`); continue; }
            run.fail(`${where ? `${where}: ` : ''}${line}`, p);
          }
        }
      },
      sleep,
    };
    try {
      await sc.run(t);
    } catch (e) {
      run.fail(`сценарий оборвался: ${e.message}`);
      for (const p of c.players) if (p.visited) c.pendingShots.push(p.shot(`abort-${p.uid}`).then((file) => c.failures.at(-1) && (c.failures.at(-1).shot = [c.failures.at(-1).shot, path.basename(file)].filter(Boolean).join(', '))));
      if (process.env.QA_DEBUG) console.error(e);
    }
    t.flush('конец');
    for (const line of server.troubles(logFrom)) run.fail(`лог сервера: ${line.slice(0, 300)}`);
    if (!server.running) { c.notes.push('сервер остался выключен — включаю для следующего сценария'); await server.start(); }
    await Promise.allSettled(c.pendingShots);
    for (const p of c.players) await p.close();
    c.ms = Date.now() - started;
    run.results.push(c);
    console.log(`  ${c.failures.length ? `✗ ${c.failures.length} ошибок` : '✓ чисто'} · ${(c.ms / 1000).toFixed(1)} с`);
  }
} catch (e) {
  console.error('QA не запустился:', e.message);
  process.exitCode = 2;
} finally {
  run.browser?.close();
  await chrome?.stop();
  await server.stop();
}

// ------------------------------------------------------------------ report
const lines = [`# QA ${stamp}`, '', `Сценариев: ${run.results.length}, время ${Math.round((Date.now() - t0) / 1000)} с, сервер DEV на свежей базе.`, ''];
const bad = run.results.filter((r) => r.failures.length);
lines.push(bad.length ? `**Ошибки в ${bad.length} из ${run.results.length}.**` : '**Все сценарии чистые.**', '');
for (const r of run.results) {
  lines.push(`## ${r.failures.length ? '✗' : '✓'} ${r.name} — ${r.title} (${(r.ms / 1000).toFixed(1)} с)`);
  for (const f of r.failures) lines.push(`- ✗ ${f.msg}${f.shot ? ` → ${f.shot}` : ''}`);
  for (const k of r.known) lines.push(`- ⚠ известное: ${k}`);
  for (const w of r.warnings) lines.push(`- · ${w}`);
  for (const w of r.weak) lines.push(`- ? проверить глазами: ${w}`);
  for (const n of r.notes) lines.push(`- ℹ ${n}`);
  if (r.small.size) lines.push(`- · мелкие кнопки (<30 px): ${[...r.small.values()].join(', ')}`);
  if (r.api4xx.length) lines.push(`- отказы API (это может быть нормой): ${r.api4xx.length}`, ...r.api4xx.slice(0, 12).map((a) => `  - ${a}`));
  lines.push('');
}
fs.writeFileSync(path.join(dir, 'report.md'), lines.join('\n'));
fs.writeFileSync(path.join(dir, 'report.json'), JSON.stringify(run.results.map(({ players, pendingShots, small, ...r }) => ({ ...r, small: [...small.values()] })), null, 2));
try { fs.copyFileSync(server.logPath, path.join(dir, 'server.log')); } catch {}
try { fs.copyFileSync(path.join(tmp, 'chrome.log'), path.join(dir, 'chrome.log')); } catch {}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`\n${bad.length ? `✗ Ошибки в ${bad.length} из ${run.results.length} сценариев` : `✓ Все ${run.results.length} сценариев чистые`}. Отчёт: ${path.relative(process.cwd(), path.join(dir, 'report.md'))}`);
if (bad.length && !process.exitCode) process.exitCode = 1;
