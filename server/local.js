// Runs the whole app on this computer: npm start
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { handle, boot } from './app.js';
const port = Number(process.env.PORT || 3000), dist = path.resolve('dist');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
const headers = JSON.parse(await readFile('vercel.json', 'utf8')).headers[0].headers;   // the same protections as online
await boot();
createServer(async (req, res) => {
  for (const h of headers) res.setHeader(h.key, h.value);
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.startsWith('/api/')) return handle(req, res);
  let file = path.join(dist, p); if (!file.startsWith(dist) || p === '/') file = path.join(dist, 'index.html');
  try { const b = await readFile(file); res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(b); }
  catch { res.statusCode = 404; res.end('Not found'); }
}).listen(port, () => console.log(`Stockroom is running at http://localhost:${port}`));
