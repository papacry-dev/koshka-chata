// The DEV server of a QA run: the game's own server.js with no bot, a fresh base in the run's folder, and the preload that
// blocks outbound requests and can move the clock. stop() / start() keep the same base: «the server restarts mid-session».
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sleep, stopChild } from './cdp.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
// the game under test: this checkout, or another one (QA_ROOT=../other-branch) checked with these scenarios
export const ROOT = process.env.QA_ROOT ? path.resolve(process.env.QA_ROOT) : path.resolve(HERE, '../../..');

/** A port nobody listens on (asked from the system). */
export function freePort() {
  return new Promise((r, j) => {
    const s = net.createServer();
    s.unref();
    s.on('error', j);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => r(port)); });
  });
}

export async function portFree(port) {
  return new Promise((r) => {
    const s = net.createServer();
    s.once('error', () => r(false));
    s.listen(port, '127.0.0.1', () => s.close(() => r(true)));
  });
}

/**
 * The game's settings for a QA server. Every variable config.js reads is set here, so a real .env next to server.js
 * (config.js fills only unset variables) cannot bring the bot's token, the live address or the real base in.
 */
function qaEnv({ port, dbPath, admins, shiftMs, extra }) {
  return {
    ...process.env,
    DEV: '1', BOT_TOKEN: '', PUBLIC_URL: '', STABLE_URL: '', APP_SHORT_NAME: '', DEV_CHANNEL: '', SUPPORT_CONTACT: '',
    FEEDBACK_ASK: '0', TELEMETRY: '1', WARDROBE_V3: '1', TZ_OFFSET: process.env.TZ_OFFSET || '5',
    HATCH_WARMERS: '2', ADMIN_IDS: admins.join(','), DB_PATH: dbPath, PORT: String(port),
    QA_CLOCK_SHIFT_MS: String(shiftMs || 0),
    ...extra,
  };
}

export function createServer({ dir, port, admins = [], env = {}, name = 'server' }) {
  const dbPath = path.join(dir, `${name}.db`);
  const logPath = path.join(dir, `${name}.log`);
  let child = null;
  let shiftMs = 0;
  const srv = {
    port, dbPath, logPath, base: `http://127.0.0.1:${port}`,
    get running() { return !!child && child.exitCode === null; },
    get shiftMs() { return shiftMs; },
    async start({ shift = shiftMs } = {}) {
      if (srv.running) return;
      shiftMs = shift;
      const out = fs.openSync(logPath, 'a');
      fs.writeSync(out, `\n----- start ${new Date().toISOString()} shift=${shiftMs}\n`);
      child = spawn(process.execPath, ['--no-warnings', '--import', path.join(HERE, 'preload.mjs'), 'server.js'], {
        cwd: ROOT, env: qaEnv({ port, dbPath, admins, shiftMs, extra: env }), stdio: ['ignore', out, out],
      });
      fs.closeSync(out);
      const until = Date.now() + 15e3;
      while (Date.now() < until) {
        if (child.exitCode !== null) throw new Error(`DEV-сервер вышел с кодом ${child.exitCode}, см. ${logPath}`);
        try { if ((await fetch(`${srv.base}/healthz`)).ok) return; } catch {}
        await sleep(100);
      }
      throw new Error(`DEV-сервер не ответил на /healthz за 15 с, см. ${logPath}`);
    },
    async stop() { const c = child; child = null; await stopChild(c); },
    async restart(opts) { await srv.stop(); await srv.start(opts); },
    /** Lines of the server's log that look like trouble: errors, blocked outbound requests, 500s. */
    troubles(from = 0) {
      let text = '';
      try { text = fs.readFileSync(logPath, 'utf8').slice(from); } catch { return []; }
      // «pictures off»: the optional @resvg/resvg-js is not installed here (npm ci brings it), the game goes on without pictures
      return text.split('\n').filter((l) => /\[qa\] blocked|"level":"error"|http_500|Error:|uncaught|TypeError|ReferenceError/.test(l) && !/Бот не запустился|"event":"pictures"/.test(l));
    },
    logSize() { try { return fs.statSync(logPath).size; } catch { return 0; } },
    /** The game's API as a DEV player: api(uid, name)('/api/state?chat=…') or (path, body) for a POST. */
    api(uid, name = `Игрок ${uid}`) {
      return async (p, body) => {
        const r = await fetch(srv.base + p, {
          method: body ? 'POST' : 'GET',
          headers: { 'content-type': 'application/json', 'x-dev-user': `${uid}:${encodeURIComponent(name)}` },
          body: body ? JSON.stringify(body) : undefined,
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) { const e = new Error(`${p}: ${r.status} ${data.error || ''}`); e.status = r.status; e.data = data; throw e; }
        return data;
      };
    },
  };
  return srv;
}
