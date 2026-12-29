// The preview has no server: the same rules run in the page, on sample logins, and changes stay in this browser.
import { createCore, seed, Refused } from '../shared/core.js';
import data from '../seed/data.json';
export const preview = true;
const KEY = 'stockroom-preview-1';
let docs = {}, blobs = {};
try { ({ docs = {}, blobs = {} } = JSON.parse(localStorage.getItem(KEY) || '{}')); } catch {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify({ docs, blobs })); } catch {} };
const bag = c => (docs[c] ??= {});
const copy = x => (x === undefined ? null : structuredClone(x));
const s = {
  list: async c => Object.values(bag(c)).map(copy).sort((a, b) => (a.createdAt ?? a.at ?? 0) - (b.createdAt ?? b.at ?? 0)),
  recent: async (c, n) => Object.values(bag(c)).map(copy).sort((a, b) => b.at - a.at).slice(0, n),
  get: async (c, id) => copy(bag(c)[id]), put: async (c, x) => { bag(c)[x.id] = copy(x); }, del: async (c, id) => { delete bag(c)[id]; },
  putBlob: async (id, mime, bytes) => { blobs[id] = bytes; }, getBlob: async id => blobs[id], delBlob: async id => { delete blobs[id]; },
};
let turn = Promise.resolve();
const store = { tx: fn => (turn = turn.catch(() => {}).then(async () => { const was = structuredClone(docs); try { const r = await fn(s); keep(); return r; } catch (e) { docs = was; throw e; } })) };
const scramble = t => { let a = 0xdeadbeef, b = 0x41c6ce57; for (const c of t) { const k = c.codePointAt(0); a = Math.imul(a ^ k, 2654435761); b = Math.imul(b ^ k, 1597334677); } return ((a >>> 0).toString(36) + (b >>> 0).toString(36)); };
const rnd = () => Math.random().toString(36).slice(2, 12);
let clock = 0; const now = () => (clock = Math.max(clock + 1, Date.now()));
const kit = { hash: async p => scramble('p' + p), verify: async (p, h) => !!h && scramble('p' + p) === h, digest: async t => scramble(t), token: () => rnd() + rnd(), id: rnd, now, setupCode: '',
  image: d => { const m = /^data:(image\/(?:jpeg|png|webp));/.exec(d || ''); if (!m) throw new Refused(400, 'Pictures must be JPEG, PNG or WebP.'); return { mime: m[1], bytes: d }; } };
const core = createCore({ store, kit });
let token = null; try { token = sessionStorage.getItem(KEY); } catch {}
const device = /iPhone|Android/.test(navigator.userAgent) ? 'Phone' : 'Computer';
const boot = (async () => {
  await seed(store, data, null, kit);
  await store.tx(async t => {
    if ((await t.list('users')).length) return;
    const at = now(), add = (id, name, username, pw, o) => kit.hash(pw).then(pass => t.put('users', { id, name, username, pass, role: 'team', perms: {}, active: true, shared: false, mustChange: false, createdAt: at + ++n, ...o }));
    let n = 0;
    await add('u1', 'Cecilia', 'cecilia', 'preview-admin', { role: 'admin' });
    await add('u2', 'Elliot', 'elliot', 'preview-team', { perms: { 'items.add': true, 'items.count': true, 'photos.add': true, 'photos.edit': true, 'packing.use': true, 'problems.report': true } });
    await add('u3', 'Packers', 'packers', 'preview-pack', { shared: true, perms: { 'packing.use': true, 'problems.report': true } });
    const d = new Date(Date.now() + 4 * 864e5), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const items = await t.list('items'), line = (name, need) => { const x = items.find(i => i.item.startsWith(name)); return { id: rnd(), itemId: x.id, name: x.item, need, packed: false, by: null, at: null }; };
    await t.put('lists', { id: 'sample', title: 'Science birthday party (sample)', date: day, note: 'A made-up list, so you can try packing.', template: false, status: 'open', assignee: 'u2', createdAt: at, createdBy: 'Cecilia',
      lines: [line('Table cloths (birthday', 2), line('Goggles', 12), line('Pipettes', 12), line('Food colouring', 1), line('Baking soda', 1), line('Citric acid', 1), line('Bouncy ball', 12), { id: rnd(), itemId: null, name: 'Party bags (from the office)', need: 12, packed: false }] });
  });
})();
export async function call(path, body) {
  await boot;
  const r = await core.call(path, body, { token, ip: '', device });
  if (r.token) token = r.token; if (r.clear) token = null;
  try { token ? sessionStorage.setItem(KEY, token) : sessionStorage.removeItem(KEY); } catch {}
  return { status: r.status, ...r.body };
}
export const photoUrl = p => blobs[p.id] || `photos/${p.id}.jpg`;
export async function saveFile(filename, buffer, type) {
  const d = await window.claude?.use?.('downloads');
  if (d) { await d.save({ filename, data: new Blob([buffer], { type }) }); return true; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buffer], { type })); a.download = filename; a.click(); return true;
}
