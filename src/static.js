// The game's files (public/). The browser keeps a copy and on every entry asks «still the same?» (cache-control:
// no-cache, so a new version arrives right after a deploy); while the file is the same, the answer is 304 with no body.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json' };

const tags = new Map(); // file → { key, etag }: the bytes are read once per file and version
/** The tag comes from the bytes, not the dates: a build may give every file one fixed date, and a changed file of the same
 *  size would keep its old tag, so players would get the old version. Weak: the host may gzip the bytes. */
export function etagOf(file, stat) {
  const key = `${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
  const hit = tags.get(file);
  if (hit?.key === key) return hit.etag;
  const etag = `W/"${crypto.createHash('sha1').update(fs.readFileSync(file)).digest('hex').slice(0, 20)}"`;
  tags.set(file, { key, etag });
  return etag;
}

/** If-None-Match names this tag (weak comparison, a list or «*»). If-Modified-Since is not used on purpose: a version
 *  rolled back on the host has older dates, and the browser would keep the newer copy. */
export function unchanged(ifNoneMatch, etag) {
  if (!ifNoneMatch) return false;
  const bare = (tag) => tag.trim().replace(/^W\//, '');
  return ifNoneMatch.trim() === '*' || ifNoneMatch.split(',').some((tag) => bare(tag) === bare(etag));
}

/** Sends a text made by the server (not a file), with the same 304 as files. */
export function serveText(req, res, type, text) {
  const etag = `W/"${crypto.createHash('sha1').update(text).digest('hex').slice(0, 20)}"`;
  const headers = { 'cache-control': 'no-cache', etag };
  if (unchanged(req.headers['if-none-match'], etag)) { res.writeHead(304, headers); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[type], ...headers });
  res.end(req.method === 'HEAD' ? undefined : text);
}

/** Sends a file from root: 404 outside root or when there is none, 304 when the browser's copy is current. */
export function serveStatic(req, res, root, pathname) {
  let p = decodeURIComponent(pathname);
  if (p === '/') p = '/index.html';
  const file = path.join(root, path.normalize(p));
  let stat = null;
  try { if (file.startsWith(root + path.sep)) stat = fs.statSync(file); } catch {}
  let etag = null;
  try { if (stat?.isFile()) etag = etagOf(file, stat); } catch {} // a file gone mid-deploy is not there
  if (!etag) { res.writeHead(404); return res.end('Not found'); }
  const headers = { 'cache-control': 'no-cache', etag, 'last-modified': stat.mtime.toUTCString() };
  if (unchanged(req.headers['if-none-match'], etag)) { res.writeHead(304, headers); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', ...headers });
  if (req.method === 'HEAD') return res.end();
  // a file replaced mid-deploy must not take the server down: the browser asks again
  fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
}
