import { readFile, writeFile, mkdir } from 'node:fs/promises';

// Source uses full-line comments only; preserve whitespace between statements.
const source = await readFile(new URL('../src/scroll-sync.js', import.meta.url), 'utf8');
const compact = source.split(/\r?\n/)
  .map(line => line.trim())
  .filter(line => line && !line.startsWith('//'))
  .join(' ');
const bookmarklet = 'javascript:' + encodeURIComponent(compact);
await mkdir(new URL('../dist/', import.meta.url), { recursive: true });
await writeFile(new URL('../dist/bookmarklet.txt', import.meta.url), bookmarklet + '\n');
