// A small Chrome DevTools Protocol client on Node's built-in WebSocket: one connection to the browser,
// a session per page (Target.attachToTarget with flatten). No dependencies.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Chrome or Chromium: $CHROME, then Playwright's download, then the usual names on PATH. */
export function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const pw = path.join(os.homedir(), '.cache/ms-playwright');
  try {
    const dirs = fs.readdirSync(pw).filter((d) => /^chromium-\d+$/.test(d)).sort((a, b) => Number(b.split('-')[1]) - Number(a.split('-')[1]));
    for (const d of dirs) {
      for (const sub of ['chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium']) {
        const p = path.join(pw, d, sub);
        if (fs.existsSync(p)) return p;
      }
    }
  } catch {}
  for (const name of ['google-chrome', 'chromium', 'chromium-browser', 'chrome']) {
    for (const dir of (process.env.PATH || '').split(path.delimiter)) {
      const p = path.join(dir, name);
      if (fs.existsSync(p)) return p;
    }
  }
  throw new Error('Chrome не найден: укажи путь в переменной CHROME');
}

/** Headless Chrome on its own profile; resolves when its DevTools port answers. */
export async function launchChrome({ port, profile, log }) {
  const bin = findChrome();
  fs.mkdirSync(profile, { recursive: true });
  const args = [
    '--headless=new', `--remote-debugging-port=${port}`, '--remote-debugging-address=127.0.0.1', `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-background-networking', '--disable-component-update',
    '--disable-sync', '--disable-extensions', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
    '--disable-features=Translate,MediaRouter,OptimizationHints', '--hide-scrollbars', '--window-size=420,900', 'about:blank',
  ];
  const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] });
  const out = log ? fs.createWriteStream(log, { flags: 'a' }) : null;
  child.stderr.on('data', (d) => out?.write(d));
  const until = Date.now() + 20e3;
  while (Date.now() < until) {
    if (child.exitCode !== null) throw new Error(`Chrome вышел с кодом ${child.exitCode} (${bin})`);
    try {
      const v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
      return { child, ws: v.webSocketDebuggerUrl, bin, stop: () => stopChild(child) };
    } catch { await sleep(150); }
  }
  child.kill('SIGKILL');
  throw new Error('Chrome не открыл порт DevTools за 20 с');
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function stopChild(child, ms = 5000) {
  if (!child || child.exitCode !== null || child.signalCode) return;
  const gone = new Promise((r) => child.once('exit', r));
  child.kill('SIGTERM');
  const t = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} }, ms);
  await gone;
  clearTimeout(t);
}

/** The browser connection: send(method, params, sessionId), on(listener) for every event (with its sessionId). */
export async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = () => j(new Error('CDP: нет соединения')); });
  let id = 0;
  const pending = new Map();
  const listeners = new Set();
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) {
      const p = pending.get(d.id);
      if (!p) return;
      pending.delete(d.id);
      clearTimeout(p.timer);
      if (d.error) p.j(new Error(`${p.method}: ${d.error.message}${d.error.data ? ` (${d.error.data})` : ''}`)); else p.r(d.result);
      return;
    }
    for (const l of listeners) { try { l(d); } catch (e) { console.error('cdp listener', e); } }
  };
  ws.onclose = () => { for (const p of pending.values()) { clearTimeout(p.timer); p.j(new Error(`CDP закрыт (${p.method})`)); } pending.clear(); };
  const send = (method, params = {}, sessionId, timeout = 30e3) => new Promise((r, j) => {
    const i = ++id;
    const timer = setTimeout(() => { pending.delete(i); j(new Error(`CDP: ${method} не ответил за ${timeout / 1000} с`)); }, timeout);
    pending.set(i, { r, j, method, timer });
    ws.send(JSON.stringify({ id: i, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  return { send, on: (f) => { listeners.add(f); return () => listeners.delete(f); }, close: () => ws.close() };
}
