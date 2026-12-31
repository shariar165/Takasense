// Small local server, no packages needed:  node serve.mjs  → http://localhost:5180
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { join, normalize, extname, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('.', import.meta.url)), port = Number(process.env.PORT) || 5180;
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
createServer(async (q, r) => {
  try {
    let p = decodeURIComponent(new URL(q.url, 'http://x').pathname), file = normalize(join(root, p));
    if (!(file + sep).startsWith(root)) throw 0;
    if ((await stat(file)).isDirectory()) { if (!p.endsWith('/')) { r.writeHead(301, { location: p + '/' }); return r.end(); } file = join(file, 'index.html'); }
    if (!types[extname(file)]) throw 0;
    r.writeHead(200, { 'content-type': types[extname(file)], 'cache-control': 'no-cache' }); r.end(await readFile(file));
  } catch { r.writeHead(404, { 'content-type': 'text/plain' }); r.end('Not found'); }
}).listen(port, '127.0.0.1', () => console.log(`TakaSense: http://localhost:${port}`));
