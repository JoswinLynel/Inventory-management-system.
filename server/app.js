// Turns web requests into calls on the shared rules.
import { randomBytes, randomUUID, scrypt, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createCore, seed, Refused } from '../shared/core.js';
import { allLocations } from '../shared/places.js';
import { openStore } from './db.js';

const derive = promisify(scrypt);
const COST = { N: 32768, r: 8, p: 1, maxmem: 128 * 1024 * 1024 };
async function hash(pw) { const salt = randomBytes(16); return `${salt.toString('hex')}:${(await derive(pw.normalize('NFKC'), salt, 32, COST)).toString('hex')}`; }
const DUMMY = `${'0'.repeat(32)}:${'0'.repeat(64)}`;   // unknown usernames take as long as known ones
async function verify(pw, stored) {
  const [salt, key] = (stored || DUMMY).split(':');
  return timingSafeEqual(await derive(pw.normalize('NFKC'), Buffer.from(salt, 'hex'), 32, COST), Buffer.from(key, 'hex')) && !!stored;
}
function image(data) {
  const bytes = Buffer.from(String(data || '').replace(/^data:[^,]*,/, ''), 'base64');
  const mime = bytes[0] === 0xff && bytes[1] === 0xd8 ? 'image/jpeg' : bytes.subarray(0, 4).toString('hex') === '89504e47' ? 'image/png'
    : bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP' ? 'image/webp' : null;
  if (!mime) throw new Refused(400, 'Pictures must be JPEG, PNG or WebP.');
  if (bytes.length > 3e6) throw new Refused(413, 'That picture is too large.');
  return { mime, bytes };
}

// Hosts may add a prefix to the name, such as STORAGE_DATABASE_URL.
const databaseUrl = env => env.DATABASE_URL || env.POSTGRES_URL || Object.entries(env).find(([k, v]) => /_(DATABASE|POSTGRES)_URL$/.test(k) && /^postgres(ql)?:/.test(v))?.[1];
const root = process.env.APP_ROOT || process.cwd();
const COOKIE = 'stockroom';
let ready;
export function boot(options = {}) {
  return (ready ??= (async () => {
    const url = options.url ?? databaseUrl(process.env);
    const hosted = !!process.env.VERCEL;
    if (!url && hosted) throw new Refused(503, 'No database is connected yet. Add one in Vercel under Storage, then redeploy.');
    const store = await openStore({ url, dir: options.dir ?? path.join(root, 'data') });
    const setupCode = process.env.SETUP_CODE?.trim() || '';
    const kit = { hash, verify, image, token: () => randomBytes(32).toString('base64url'), id: () => randomUUID().slice(0, 13).replace('-', ''),
      digest: async s => createHash('sha256').update(s).digest('hex'), now: () => Date.now(), setupCode, setupMissing: hosted && !setupCode };
    // The starting catalogue is private, so a copy of the code may come without it. It loads once it is there.
    const data = await readFile(path.join(root, 'seed/data.json'), 'utf8').then(JSON.parse, e => { if (e.code === 'ENOENT') return null; throw e; });
    if (data) await seed(store, data, id => readFile(path.join(root, `seed/photos/${id}.jpg`)), kit);
    return { core: createCore({ store, kit }), store };
  })().catch(e => { ready = null; throw e; }));
}

const device = ua => {
  const os = /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Unknown device';
  const br = /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Chrome|CriOS/.test(ua) ? 'Chrome' : /Safari/.test(ua) ? 'Safari' : '';
  return br ? `${br} on ${os}` : os;
};
async function readBody(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
  let size = 0; const parts = [];
  for await (const c of req) { size += c.length; if (size > 4.4e6) throw new Refused(413, 'That is too large to send.'); parts.push(c); }
  return parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : {};
}
// A leading = + - @ would run as a formula in a spreadsheet, so it is written as text.
const csv = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+$/.test(s)) s = "'" + s; return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export async function handle(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = (url.searchParams.get('__path') ?? url.pathname.replace(/^\/api\/?/, '')).replace(/^\/+|\/+$/g, '');
  const secure = !!process.env.VERCEL || req.headers['x-forwarded-proto'] === 'https';
  const token = /(?:^|;\s*)stockroom=([\w-]+)/.exec(req.headers.cookie || '')?.[1];
  const cookie = (v, age) => res.setHeader('Set-Cookie', `${COOKIE}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${secure ? '; Secure' : ''}`);
  const send = (status, body) => { res.statusCode = status; res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.setHeader('Cache-Control', 'no-store'); res.end(JSON.stringify(body)); };
  res.setHeader('X-Content-Type-Options', 'nosniff');
  try {
    const { core } = await boot();
    const pic = /^photos\/([\w-]+)\/file$/.exec(p);
    if (req.method === 'GET' && pic) {
      const b = await core.photo(pic[1], token);
      if (!b) return send(404, { error: 'Not found.' });
      res.setHeader('Content-Type', b.mime); res.setHeader('Cache-Control', 'private, max-age=31536000, immutable'); return res.end(b.bytes);
    }
    const feed = /^feed\/([\w-]+)\.csv$/.exec(p);
    if (req.method === 'GET' && feed) {
      const f = await core.feed(feed[1]);
      if (!f) return send(404, { error: 'This link has been switched off.' });
      const order = new Map(allLocations(f.settings).map((l, i) => [l.code, [i, l.wall]])), n = new Map(f.photos.map(x => [x.id, x.n]));
      const rows = f.items.sort((a, b) => (order.get(a.loc)?.[0] ?? 999) - (order.get(b.loc)?.[0] ?? 999) || a.box.localeCompare(b.box, 'en', { numeric: true }))
        .map(x => [order.get(x.loc)?.[1], x.loc, x.box, x.item, x.qty, x.cat, x.photo ? `Photo #${n.get(x.photo)}` : '', x.note, x.status]);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8'); res.setHeader('Cache-Control', 'no-store');
      return res.end([['Wall', 'Location', 'Box ID', 'Item', 'Quantity', 'Category', 'Photo', 'Notes', 'Status'], ...rows].map(r => r.map(csv).join(',')).join('\r\n'));
    }
    const reading = p === 'state' || p === 'status';
    if (req.method !== (reading ? 'GET' : 'POST')) return send(405, { error: 'Not allowed.' });
    // Other sites cannot send this header, so they cannot act with someone's login.
    if (!reading && req.headers['x-stockroom'] !== '1') return send(403, { error: 'Not allowed.' });
    const ip = String(req.headers['x-real-ip'] || req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();
    const r = await core.call(p, reading ? {} : await readBody(req), { token, ip, device: device(req.headers['user-agent'] || '') });
    if (r.token) cookie(r.token, 7 * 86400);
    if (r.clear) cookie('', 0);
    send(r.status, r.body);
  } catch (e) {
    if (e instanceof Refused) return send(e.status, { error: e.message });
    if (e instanceof SyntaxError) return send(400, { error: 'That request was not readable.' });
    console.error(e); send(500, { error: 'Something went wrong on the server. Please try again.' });
  }
}
