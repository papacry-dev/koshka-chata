// The game's files (public/). The browser keeps a copy and on every entry asks «still the same?» (cache-control:
// no-cache, so a new version arrives right after a deploy); while the file is the same, the answer is 304 with no body.
import fs from 'node:fs';
import path from 'node:path';

export const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.json': 'application/json' };

/** Size and change time: a deploy writes the files anew, so a new version gets a new tag. Weak: the host may gzip the bytes. */
export const etagOf = (stat) => `W/"${stat.size.toString(16)}-${Math.trunc(stat.mtimeMs).toString(16)}"`;

/** If-None-Match names this tag (weak comparison, a list or «*»). If-Modified-Since is not used on purpose: a version
 *  rolled back on the host has older dates, and the browser would keep the newer copy. */
export function unchanged(ifNoneMatch, etag) {
  if (!ifNoneMatch) return false;
  const bare = (tag) => tag.trim().replace(/^W\//, '');
  return ifNoneMatch.trim() === '*' || ifNoneMatch.split(',').some((tag) => bare(tag) === bare(etag));
}

/** Sends a file from root: 404 outside root or when there is none, 304 when the browser's copy is current. */
export function serveStatic(req, res, root, pathname) {
  let p = decodeURIComponent(pathname);
  if (p === '/') p = '/index.html';
  const file = path.join(root, path.normalize(p));
  let stat = null;
  try { if (file.startsWith(root + path.sep)) stat = fs.statSync(file); } catch {}
  if (!stat?.isFile()) { res.writeHead(404); return res.end('Not found'); }
  const etag = etagOf(stat);
  const headers = { 'cache-control': 'no-cache', etag, 'last-modified': stat.mtime.toUTCString() };
  if (unchanged(req.headers['if-none-match'], etag)) { res.writeHead(304, headers); return res.end(); }
  res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', ...headers });
  if (req.method === 'HEAD') return res.end();
  // a file replaced mid-deploy must not take the server down: the browser asks again
  fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
}
