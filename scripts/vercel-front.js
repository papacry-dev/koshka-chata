// Builds the Vercel front: the game's files, with /api passed on to the server.
//   node scripts/vercel-front.js https://api.example.com [folder]
import fs from 'node:fs';
import path from 'node:path';
import { packsScript } from '../src/packs.js';

export function buildFront(server, out) {
  const url = new URL(server);
  if (url.protocol !== 'https:' || url.pathname !== '/') throw new Error('server must look like https://api.example.com');
  fs.mkdirSync(out, { recursive: true });
  const site = path.join(out, 'public');
  fs.rmSync(site, { recursive: true, force: true });
  fs.cpSync(path.join(import.meta.dirname, '../public'), site, { recursive: true });
  fs.mkdirSync(path.join(site, 'packs'), { recursive: true });
  fs.writeFileSync(path.join(site, 'packs/all.js'), packsScript()); // server.js makes it on the fly
  const config = {
    framework: null, buildCommand: null, outputDirectory: 'public',
    rewrites: [{ source: '/api/:path*', destination: `${url.origin}/api/:path*` }],
    headers: [
      { source: '/(.*)', headers: [{ key: 'Cache-Control', value: 'no-cache' }] },
      // answers are personal: they must never be kept by a shared cache
      { source: '/api/(.*)', headers: [{ key: 'Cache-Control', value: 'no-store' }, { key: 'x-vercel-enable-rewrite-caching', value: '0' }] },
    ],
  };
  fs.writeFileSync(path.join(out, 'vercel.json'), JSON.stringify(config, null, 2));
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) {
  const [server, out = 'data/vercel/koshka-chata'] = process.argv.slice(2);
  if (!server) { console.error('usage: node scripts/vercel-front.js https://api.example.com [folder]'); process.exit(1); }
  buildFront(server, out);
  console.log(out);
}
