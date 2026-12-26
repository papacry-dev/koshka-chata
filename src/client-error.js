// Errors reported by the Mini App (public/report.js). Unauthenticated, so size and rate are capped.
import { log, scrub } from './log.js';

export const CLIENT_ERROR_LIMIT = 4096;
const PER_KEY = 10;
const PER_MINUTE = 60; // behind the tunnel every request may share one address

export function createClientErrors(telemetry, now = Date.now) {
  let minute = 0;
  let total = 0;
  const perKey = new Map();
  // JS engine messages are English: any other letters are likely people's data
  const clean = (v, max) => scrub(String(v ?? '').slice(0, max)).replace(/(?![A-Za-z])\p{L}+/gu, '…');

  return function report(raw, key) {
    const current = Math.floor(now() / 60e3);
    if (current !== minute) { minute = current; total = 0; perKey.clear(); }
    const n = (perKey.get(key) || 0) + 1;
    if (n > PER_KEY || total >= PER_MINUTE) return 429;
    perKey.set(key, n);
    total++;
    if (raw == null || Buffer.byteLength(raw) > CLIENT_ERROR_LIMIT) return 413;
    let body;
    try { body = JSON.parse(raw); } catch { return 400; }
    if (!body || typeof body !== 'object') return 400;
    const message = clean(body.message, 300);
    const source = clean(String(body.source ?? '').split(/[?#]/)[0].split('/').pop(), 60);
    const line = Number(body.line) || 0;
    log.error('client_error', { message, source, line, col: Number(body.col) || 0, stack: clean(body.stack, 1500) });
    const type = /\b[A-Z]\w*Error\b/.exec(message)?.[0] || 'Error';
    telemetry.error(`client:${type}:${source.replace(/[^\w.-]/g, '') || '-'}:${line}`);
    return 204;
  };
}
