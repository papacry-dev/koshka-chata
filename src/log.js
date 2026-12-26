// Structured JSON logs to stdout. Everything goes through scrub(): no bot tokens, initData or URL queries.
import { format } from 'node:util';

export function scrub(text) {
  return String(text)
    .replace(/\d{6,}:[\w-]{30,}/g, '[token]')
    .replace(/(?:tma\s+)?\S*(?:tgWebAppData|query_id=|auth_date=|hash=|user=%7B)\S*/gi, '[initData]')
    .replace(/(https?:\/\/[^\s?#)]+|\.(?:js|css|html))[?#][^\s):]*/g, '$1')
    .replace(/@\w{4,}/g, '@[user]');
}

function write(level, event, { err, ...fields } = {}) {
  const line = { at: new Date().toISOString(), level, event, ...fields };
  if (err) {
    line.error = scrub(err.message ?? err).slice(0, 500);
    if (err.stack) line.stack = scrub(err.stack).slice(0, 4000);
  }
  const out = JSON.stringify(line);
  if (log.sink) log.sink(out);
  else process.stdout.write(`${out}\n`);
}

export const log = {
  sink: null, // tests capture lines here
  info: (event, fields) => write('info', event, fields),
  warn: (event, fields) => write('warn', event, fields),
  error: (event, fields) => write('error', event, fields),
};

/**
 * Turns the existing console.log / console.error calls into JSON lines without editing them.
 * onError(tag) is told about every error. Returns a function that restores the console.
 */
export function captureConsole(onError = () => {}) {
  const original = { log: console.log, error: console.error };
  console.log = (...args) => {
    // without a token the bot echoes what it would post: the text holds people's names, keep only the kind
    const dry = /^\[(send|edit) /.exec(String(args[0]));
    if (dry) return log.info('bot_dry_run', { kind: dry[1] });
    log.info('console', { msg: scrub(format(...args)).slice(0, 1000) });
  };
  console.error = (...args) => {
    const err = args.find((a) => a instanceof Error);
    const tag = /^[a-z]{2,12}\b/i.exec(String(args[0]))?.[0] || 'error';
    const msg = scrub(format(...args.filter((a) => a !== err))).slice(0, 1000);
    log.error(tag, { err, msg: msg || undefined });
    onError(tag);
  };
  return () => Object.assign(console, original);
}
