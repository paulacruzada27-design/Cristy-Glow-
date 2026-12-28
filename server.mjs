// Runs CristyGlow without Netlify: serves the website and its online store backend.
import {createServer} from 'node:http';
import {readFile, writeFile, rename, mkdir} from 'node:fs/promises';
import {readFileSync, writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {join, extname, sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHandler} from './netlify/functions/store.mjs';

const PUBLIC = fileURLToPath(new URL('./public', import.meta.url));
const DATA = process.env.DATA_DIR || '/data';
await mkdir(DATA, {recursive: true});

// Make a private session key once and keep it with the saved data.
if (!process.env.CRISTYGLOW_SESSION_SECRET) {
  const file = join(DATA, 'secret.txt');
  try { writeFileSync(file, randomBytes(32).toString('hex'), {flag: 'wx', mode: 0o600}); } catch {}
  process.env.CRISTYGLOW_SESSION_SECRET = readFileSync(file, 'utf8');
}

// A file on the server takes the place of Netlify Blobs.
const DB = join(DATA, 'state.json');
let saved = null, version = 0, queue = Promise.resolve();
try { saved = await readFile(DB, 'utf8'); } catch (e) { if (e.code !== 'ENOENT') throw e; }
const store = {
  async getWithMetadata() {
    return saved ? {data: JSON.parse(saved), etag: String(version)} : null;
  },
  setJSON(_key, value, opts) {
    const job = queue.then(async () => {
      if ((opts.onlyIfNew && saved) || (opts.onlyIfMatch && opts.onlyIfMatch !== String(version))) return {modified: false};
      const text = JSON.stringify(value);
      await writeFile(DB + '.tmp', text);
      await rename(DB + '.tmp', DB);
      saved = text; version++;
      return {modified: true};
    });
    queue = job.catch(() => {});
    return job;
  }
};
const handler = createHandler(() => store);

const TYPES = {'.html':'text/html; charset=utf-8', '.css':'text/css', '.mjs':'text/javascript',
  '.js':'text/javascript', '.webp':'image/webp', '.png':'image/png', '.jpg':'image/jpeg', '.svg':'image/svg+xml'};

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(req.url.split('?')[0]);
    if (path === '/.netlify/functions/store') {
      const chunks = []; let size = 0;
      for await (const c of req) { size += c.length; if (size > 120000) return res.writeHead(413).end(); chunks.push(c); }
      const out = await handler(new Request('http://localhost' + path, {method: req.method,
        headers: {authorization: req.headers.authorization || ''},
        body: req.method === 'POST' ? Buffer.concat(chunks) : undefined}));
      res.writeHead(out.status, Object.fromEntries(out.headers));
      return res.end(await out.text());
    }
    const file = join(PUBLIC, path === '/' ? 'index.html' : path);
    if (!file.startsWith(PUBLIC + sep)) return res.writeHead(403).end();
    const body = await readFile(file);
    res.writeHead(200, {'Content-Type': TYPES[extname(file)] || 'application/octet-stream'});
    res.end(body);
  } catch {
    if (!res.headersSent) res.writeHead(404);
    res.end('Not found');
  }
}).listen(process.env.PORT || 80, () => console.log('CristyGlow is running'));
