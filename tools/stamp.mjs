// Gives the offline copy a new version whenever any file changed.
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const root = new URL('../', import.meta.url), sw = readFileSync(new URL('sw.js', root), 'utf8'), h = createHash('sha256');
for (const f of JSON.parse(sw.match(/const FILES = (\[.*?\]);/s)[1].replace(/'/g, '"'))) if (!f.endsWith('/')) h.update(readFileSync(new URL(f, root)));
const v = h.digest('hex').slice(0, 10);
writeFileSync(new URL('sw.js', root), sw.replace(/const VERSION = '.*?'/, `const VERSION = '${v}'`)); console.log('Offline copy version', v);
