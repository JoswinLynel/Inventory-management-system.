// All the rules of the app, independent of where it runs.
// The server gives it a Postgres store; the preview gives it an in-memory one.
import { ALL_PERMS, can, STATUSES, PROBLEMS } from './permissions.js';
import { DEFAULT_SETTINGS, allLocations } from './places.js';

export class Refused extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const no = (status, message) => { throw new Refused(status, message); };
const SESSION_DAYS = 7, MAX_TRIES = 5, LOCK_MIN = 5;

const text = (v, max, name, required) => {
  const s = String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();
  if (required && !s) no(400, `${name} is missing.`);
  if (s.length > max) no(400, `${name} is too long (${max} characters at most).`);
  return s;
};
const count = (v, name = 'Quantity') => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' || (typeof v === 'string' && v.trim()) ? Number(v) : NaN;
  if (!Number.isInteger(n) || n < 0 || n > 1e6) no(400, `${name} must be a whole number, 0 or more.`);
  return n;
};
const username = v => {
  const s = text(v, 40, 'Username', true).toLowerCase();
  if (!/^[a-z0-9._-]{2,40}$/.test(s)) no(400, 'Usernames use letters, numbers, dots, dashes and underscores, with no spaces.');
  return s;
};
const password = v => {
  const s = String(v ?? '');
  if (s.length < 8) no(400, 'Passwords need at least 8 characters.');
  if (s.length > 200) no(400, 'That password is too long.');
  return s;
};

// store.tx(fn): runs fn(s) as one all-or-nothing step, one at a time.
// kit: { hash(pw), verify(pw, stored), token(), digest(s), id(), now(), setupCode }
export function createCore({ store, kit }) {
  const log = (s, user, verb, what, extra = {}) => s.put('activity', {
    id: kit.id(), at: kit.now(), userId: user?.id ?? null, who: user?.name ?? 'Someone', verb, what, ...extra });

  const settingsOf = async s => (await s.get('settings', 'main')) || structuredClone(DEFAULT_SETTINGS);
  const codesOf = settings => new Set(allLocations(settings).map(l => l.code));
  const publicUser = ({ pass, ...u }) => u;

  async function sessionUser(s, token, touch) {
    if (!token) return null;
    const id = await kit.digest(token);
    const ses = await s.get('sessions', id);
    if (!ses || ses.expires < kit.now()) return null;
    const user = await s.get('users', ses.userId);
    if (!user || !user.active) return null;
    const now = kit.now();
    if (touch && now - (user.lastSeen || 0) > 60e3) {
      user.lastSeen = now; await s.put('users', user);
      ses.seen = now; ses.expires = now + SESSION_DAYS * 864e5; await s.put('sessions', ses);
    }
    return { user, sessionId: id };
  }
  async function openSession(s, user, device) {
    const token = kit.token(), now = kit.now();
    await s.put('sessions', { id: await kit.digest(token), userId: user.id, at: now, seen: now, expires: now + SESSION_DAYS * 864e5, device });
    user.lastLogin = now; user.lastSeen = now; await s.put('users', user);
    return token;
  }
  const endSessions = async (s, userId, except) => {
    for (const x of await s.list('sessions')) if (x.userId === userId && x.id !== except) await s.del('sessions', x.id);
  };

  // ---------- open to anyone ----------
  const open = {
    async status(s) {
      const users = await s.list('users');
      return { ready: users.length > 0, needsCode: !users.length && !!kit.setupCode };
    },
    async setup(s, b, ctx) {
      if ((await s.list('users')).length) no(409, 'This stockroom is already set up. Please log in.');
      if (kit.setupMissing) no(503, 'Set a SETUP_CODE on the server first.');
      if (kit.setupCode && String(b.code ?? '').trim() !== kit.setupCode) no(403, 'That setup code is not right.');
      const user = { id: kit.id(), name: text(b.name, 60, 'Name', true), username: username(b.username), role: 'admin', perms: {},
        active: true, shared: false, mustChange: false, createdAt: kit.now(), pass: await kit.hash(password(b.password)) };
      const token = await openSession(s, user, ctx.device);
      await log(s, user, 'set up', 'the stockroom', { kind: 'login' });
      return { token };
    },
    async login(s, b, ctx) {
      const side = b.side === 'admin' ? 'admin' : 'team';
      const name = String(b.username ?? '').trim().toLowerCase().slice(0, 60);
      const key = await kit.digest(`${name}|${ctx.ip || ''}`);
      const now = kit.now();
      const th = (await s.get('throttle', key)) || { id: key, n: 0, until: 0 };
      if (th.until > now) return { fail: [429, `Too many tries. Please wait ${Math.ceil((th.until - now) / 60e3)} min and try again.`] };
      const user = (await s.list('users')).find(u => u.username === name);
      const ok = await kit.verify(String(b.password ?? '').slice(0, 200), user?.pass);
      const failed = async (why, status, message) => {
        await log(s, user || { id: null, name: name || 'Unknown' }, 'could not log in', why, { kind: 'login', failed: true, side, device: ctx.device });
        return { fail: [status, message] };
      };
      if (!user || !ok) {
        th.n = now - (th.last || 0) > 15 * 60e3 ? 1 : th.n + 1; th.last = now;
        if (th.n >= MAX_TRIES) { th.until = now + LOCK_MIN * 60e3; th.n = 0; }
        await s.put('throttle', th);
        return failed('wrong username or password', 401, 'That username or password is not right.');
      }
      if (!user.active) return failed('login is switched off', 403, 'This login has been switched off. Please ask an admin.');
      if (side === 'admin' && user.role !== 'admin') return failed('tried the admin side', 403, 'This is a team login. Choose Team and try again.');
      if (side === 'team' && user.role === 'admin') return failed('tried the team side', 403, 'This is an admin login. Choose Admin and try again.');
      if (th.n) await s.del('throttle', key);
      const token = await openSession(s, user, ctx.device);
      await log(s, user, 'logged in', '', { kind: 'login', side, device: ctx.device });
      return { token };
    },
  };

  // ---------- needs a login ----------
  const need = (u, perm) => { if (!can(u, perm)) no(403, "Your login isn't allowed to do that. An admin can change this."); };
  const admin = u => { if (u.role !== 'admin') no(403, 'Only an admin can do that.'); };
  const live = async (s, id) => { const x = await s.get('items', id); if (!x || x.deletedAt) no(404, 'That item is no longer here.'); return x; };
  const stamp = (x, u) => { x.v = (x.v || 0) + 1; x.updatedAt = kit.now(); x.updatedBy = u.name; return x; };
  const label = x => `${x.item} (${x.box})`;

  const acts = {
    async logout(s, b, u, ctx) { await s.del('sessions', ctx.sessionId); await log(s, u, 'logged out', '', { kind: 'login' }); return { clear: true }; },

    async 'me/password'(s, b, u, ctx) {
      if (u.shared) no(403, 'This is a shared login. Only an admin can change its password.');
      if (!(await kit.verify(String(b.old ?? ''), u.pass))) no(403, 'Your current password is not right.');
      u.pass = await kit.hash(password(b.next)); u.mustChange = false; await s.put('users', u);
      await endSessions(s, u.id, ctx.sessionId);
      await log(s, u, 'changed', 'their password', { kind: 'people' });
    },

    // ----- items -----
    async 'items/save'(s, b, u) {
      const settings = await settingsOf(s), codes = codesOf(settings);
      const old = b.id ? await live(s, b.id) : null;
      if (old && b.v !== undefined && b.v !== old.v) no(409, `${old.updatedBy || 'Someone'} changed this item while you had it open. Check the new details and try again.`);
      const pick = (k, f) => (k in b ? f(b[k]) : old ? old[k] : f(undefined));
      const next = {
        item: pick('item', v => text(v, 160, 'Item name', true)),
        box: pick('box', v => text(v, 80, 'Box ID', true)),
        loc: pick('loc', v => { const c = text(v, 40, 'Location', true); if (!codes.has(c)) no(400, 'Choose a location from the list.'); return c; }),
        cat: pick('cat', v => { const c = text(v, 60, 'Category'); if (c && !settings.categories.includes(c)) no(400, 'Choose a category from the list.'); return c; }),
        note: pick('note', v => text(v, 1000, 'Notes')),
        qty: pick('qty', v => count(v)), min: pick('min', v => count(v, 'Low-stock level')),
        status: pick('status', v => { const c = v || 'To count'; if (!STATUSES.includes(c)) no(400, 'Unknown status.'); return c; }),
      };
      if (!old) {
        need(u, 'items.add');
        const x = { id: kit.id(), photo: null, createdAt: kit.now(), createdBy: u.name, ...next };
        recount({ qty: null, status: 'To count' }, x, ['qty', ...(x.status === 'To count' ? [] : ['status'])], u);
        const same = (await s.list('photos')).filter(p => p.kind === 'box' && p.boxes.includes(x.box)).sort((a, c) => a.n - c.n)[0];
        if (same) x.photo = same.id;
        await s.put('items', stamp(x, u)); await log(s, u, 'added', label(x), { itemId: x.id });
        return { id: x.id };
      }
      const changed = Object.keys(next).filter(k => next[k] !== (old[k] ?? (k === 'min' || k === 'qty' ? null : '')));
      if (!changed.length) return { id: old.id };
      if (changed.some(k => ['item', 'box', 'cat', 'note', 'min'].includes(k))) need(u, 'items.edit');
      if (changed.includes('loc')) need(u, 'items.move');
      if (changed.includes('qty') || changed.includes('status')) { need(u, 'items.count'); recount(old, next, changed, u); }
      const words = { item: 'name', box: 'box ID', loc: `location (${old.loc} to ${next.loc})`, cat: 'category', note: 'notes', min: 'low-stock level',
        qty: `quantity (${old.qty ?? 'blank'} to ${next.qty ?? 'blank'})`, status: `status (${next.status})` };
      const before = label(old), oldBox = old.box;
      await s.put('items', stamp(Object.assign(old, next), u));
      if (changed.includes('box')) await picturesFollow(s, oldBox, old.box);
      await log(s, u, 'edited', before, { itemId: old.id, detail: changed.map(k => words[k]).join(', ') });
      return { id: old.id };
    },
    async 'items/count'(s, b, u) {
      need(u, 'items.count');
      const x = await live(s, b.id);
      const next = { ...x }, was = x.qty;
      if ('qty' in b) next.qty = count(b.qty);
      if ('delta' in b) next.qty = Math.max(0, (x.qty ?? 0) + (Number.isInteger(b.delta) ? b.delta : no(400, 'Bad amount.')));
      if ('status' in b) { if (!STATUSES.includes(b.status)) no(400, 'Unknown status.'); next.status = b.status; }
      recount(x, next, [...('qty' in b || 'delta' in b ? ['qty'] : []), ...('status' in b ? ['status'] : [])], u);
      if (next.qty === was && next.status === x.status) return;
      await s.put('items', stamp(next, u));
      await log(s, u, next.status === 'Verified' && x.status !== 'Verified' ? 'verified' : 'counted', label(x),
        { itemId: x.id, detail: next.qty !== was ? `${was ?? 'blank'} to ${next.qty ?? 'blank'}` : next.status });
    },
    async 'items/delete'(s, b, u) {
      need(u, 'items.delete');
      const x = await live(s, b.id);
      x.deletedAt = kit.now(); x.deletedBy = u.name; await s.put('items', stamp(x, u));
      await log(s, u, 'removed', label(x), { itemId: x.id });
    },
    async 'items/restore'(s, b, u) {
      admin(u);
      const x = await s.get('items', b.id); if (!x) no(404, 'That item is gone for good.');
      if (!codesOf(await settingsOf(s)).has(x.loc)) no(400, `${x.loc} no longer exists. Add that location back first.`);
      x.deletedAt = null; x.deletedBy = null; await s.put('items', stamp(x, u)); await log(s, u, 'restored', label(x), { itemId: x.id });
    },
    async 'items/purge'(s, b, u) {
      admin(u);
      const x = await s.get('items', b.id); if (!x?.deletedAt) no(400, 'Only items in the bin can be deleted for good.');
      await s.del('items', x.id); await log(s, u, 'deleted for good', label(x));
    },
    async 'boxes/move'(s, b, u) {
      need(u, 'items.move');
      if (!codesOf(await settingsOf(s)).has(b.to)) no(400, 'Choose a location from the list.');
      const xs = (await s.list('items')).filter(x => !x.deletedAt && x.box === b.box && x.loc === b.from);
      if (!xs.length) no(404, 'That box is no longer there.');
      for (const x of xs) { x.loc = b.to; await s.put('items', stamp(x, u)); }
      await log(s, u, 'moved box', b.box, { detail: `${b.from} to ${b.to}` });
    },

    async 'boxes/rename'(s, b, u) {
      need(u, 'items.edit');
      const to = text(b.to, 80, 'New box ID', true), all = (await s.list('items')).filter(x => !x.deletedAt);
      const xs = all.filter(x => x.box === b.box && x.loc === b.loc);
      if (!xs.length) no(404, 'That box is no longer there.');
      if (to === b.box) return;
      if (all.some(x => x.box === to)) no(409, `There is already a box called ${to}. Box IDs should be different.`);
      for (const x of xs) { x.box = to; await s.put('items', stamp(x, u)); }
      await picturesFollow(s, b.box, to);
      await log(s, u, 'renamed box', b.box, { detail: `now ${to}` });
    },

    // ----- pictures -----
    async 'photos/add'(s, b, u) {
      const kind = ['box', 'wall', 'shelf'].includes(b.kind) ? b.kind : 'box';
      const all = await s.list('photos'), old = kind !== 'box' && all.find(x => x.kind === kind && x.ref === b.ref);
      need(u, old ? 'photos.edit' : 'photos.add');
      const { mime, bytes } = kit.image(b.data);
      const p = { id: kit.id(), kind, mime, w: count(b.w, 'Width') || 0, h: count(b.h, 'Height') || 0, v: 1, at: kit.now(), by: u.name,
        n: 0, boxes: [], caption: text(b.caption, 300, 'Caption'), note: text(b.note, 300, 'Notes') };
      if (kind === 'box') {
        p.boxes = [...new Set((b.boxes || []).map(x => text(x, 80, 'Box ID', true)))].slice(0, 30);
        if (!p.boxes.length) no(400, 'Say which box the picture shows.');
        p.n = Math.max(0, ...all.map(x => x.n || 0)) + 1;
      } else {
        const settings = await settingsOf(s);
        const good = kind === 'wall' ? settings.walls.some(w => w.code === b.ref) : codesOf(settings).has(b.ref);
        if (!good) no(400, 'Unknown wall or shelf.');
        p.ref = b.ref;
        if (old) { await s.del('photos', old.id); await s.delBlob(old.id); }
      }
      await s.putBlob(p.id, mime, bytes); await s.put('photos', p);
      if (kind === 'box') for (const x of await s.list('items'))
        if (!x.deletedAt && p.boxes.includes(x.box) && (!x.photo || x.id === b.itemId)) { x.photo = p.id; await s.put('items', stamp(x, u)); }
      await log(s, u, 'added a picture of', p.ref ? (kind === 'wall' ? `Wall ${p.ref}` : p.ref) : p.boxes.join(', '), { photoId: p.id });
      return { id: p.id };
    },
    async 'photos/replace'(s, b, u) {
      need(u, 'photos.edit');
      const p = await s.get('photos', b.id); if (!p) no(404, 'That picture is no longer here.');
      const { mime, bytes } = kit.image(b.data);
      Object.assign(p, { mime, w: count(b.w) || 0, h: count(b.h) || 0, v: (p.v || 1) + 1, at: kit.now(), by: u.name });
      await s.putBlob(p.id, mime, bytes); await s.put('photos', p);
      await log(s, u, 'replaced the picture of', p.ref || p.boxes.join(', '), { photoId: p.id });
    },
    async 'photos/update'(s, b, u) {
      need(u, 'photos.edit');
      const p = await s.get('photos', b.id); if (!p) no(404, 'That picture is no longer here.');
      if ('caption' in b) p.caption = text(b.caption, 300, 'Caption');
      if ('note' in b) p.note = text(b.note, 300, 'Notes');
      const was = p.boxes;
      if (b.boxes && p.kind === 'box') { p.boxes = [...new Set(b.boxes.map(x => text(x, 80, 'Box ID', true)))].slice(0, 30); p.label = null;
        if (!p.boxes.length) no(400, 'Say which box the picture shows.');
        const rest = (await s.list('photos')).filter(q => q.kind === 'box' && q.id !== p.id).sort((a, c) => a.n - c.n);
        for (const x of await s.list('items')) {
          const left = x.photo === p.id && was.includes(x.box) && !p.boxes.includes(x.box), joined = !x.photo && p.boxes.includes(x.box);
          if (left || joined) { x.photo = joined ? p.id : rest.find(q => q.boxes.includes(x.box))?.id ?? null; await s.put('items', stamp(x, u)); }
        } }
      if (b.itemId) { const x = await live(s, b.itemId); x.photo = p.id; await s.put('items', stamp(x, u)); }
      await s.put('photos', p); await log(s, u, 'edited the picture of', p.ref || p.boxes.join(', '), { photoId: p.id });
    },
    async 'photos/delete'(s, b, u) {
      need(u, 'photos.delete');
      const p = await s.get('photos', b.id); if (!p) no(404, 'That picture is no longer here.');
      await s.del('photos', p.id); await s.delBlob(p.id);
      const rest = (await s.list('photos')).filter(q => q.kind === 'box').sort((a, c) => a.n - c.n);
      for (const x of await s.list('items')) if (x.photo === p.id) { x.photo = rest.find(q => q.boxes.includes(x.box))?.id ?? null; await s.put('items', stamp(x, u)); }
      await log(s, u, 'removed the picture of', p.ref || p.boxes.join(', '));
    },

    // ----- packing -----
    async 'lists/save'(s, b, u) {
      need(u, 'packing.manage');
      const old = b.id ? await s.get('lists', b.id) : null;
      if (b.id && !old) no(404, 'That list is no longer here.');
      if (old && old.status !== 'open') no(409, 'This list is already packed, so it can no longer be edited.');
      if (old && (b.v || 0) !== (old.v || 0)) no(409, `${old.editedBy || 'Someone'} changed this list while you had it open. Their changes are now in the form: check it and save again.`);
      const items = new Map((await s.list('items')).map(x => [x.id, x]));
      const was = new Map((old?.lines || []).map(l => [l.id, l]));
      const lines = (b.lines || []).slice(0, 300).map(l => {
        const x = l.itemId ? items.get(l.itemId) : null;
        const o = was.get(l.id), gone = !x && !!l.itemId && o?.itemId === l.itemId;   // deleted for good since it was put on this list
        if (l.itemId && !x && !gone) no(400, `${text(l.name, 160, 'Line') || 'One of the items'} is no longer in the stock list. Take it off the list first.`);
        // part: the experiment it is for. each: how many one group needs; need is then the total for the party.
        return { id: o ? l.id : kit.id(), itemId: x?.id ?? (gone ? o.itemId : null), name: x ? x.item : gone ? o.name : text(l.name, 160, 'Line', true), need: count(l.need, 'Amount needed'), each: count(l.each, 'Amount per group'), part: text(l.part, 120, 'Experiment') || null,
          packed: o?.packed || false, by: o?.by ?? null, at: o?.at ?? null };
      });
      const date = String(b.date || ''); if (date && !/^\d{4}-\d\d-\d\d$/.test(date)) no(400, 'That date is not valid.');
      const who = b.assignee ? await s.get('users', b.assignee) : null;
      const x = { ...(old || { id: kit.id(), status: 'open', createdAt: kit.now(), createdBy: u.name }), title: text(b.title, 120, 'Name', true), date,
        note: text(b.note, 600, 'Notes'), template: old ? old.template : !!b.template, children: count(b.children, 'Children'), assignee: who?.id ?? null, lines, v: (old?.v || 0) + 1, editedBy: u.name };
      x.always = x.template && !!b.always;   // an experiment that goes on every new list, such as "All parties"
      if (x.template && (await s.list('lists')).some(l => l.template && l.id !== x.id && l.title.toLowerCase() === x.title.toLowerCase())) no(400, `There is already an experiment called "${x.title}".`);
      await s.put('lists', x);
      await log(s, u, old ? 'edited' : 'created', `${x.template ? 'experiment' : 'packing list'} "${x.title}"`, { listId: x.id });
      return { id: x.id };
    },
    async 'lists/delete'(s, b, u) {
      need(u, 'packing.manage');
      const x = await s.get('lists', b.id); if (!x) no(404, 'That list is no longer here.');
      await s.del('lists', x.id); await log(s, u, 'deleted', `${x.template ? 'experiment' : 'packing list'} "${x.title}"`);
    },
    async 'lists/tick'(s, b, u) {
      need(u, 'packing.use');
      const x = await s.get('lists', b.id); if (!x || x.template) no(404, 'That list is no longer here.');
      if (x.status !== 'open') no(409, 'This list is already finished.');
      const l = x.lines.find(q => q.id === b.line); if (!l) no(404, 'That line was removed from the list.');
      l.packed = !!b.packed; l.by = l.packed ? u.name : null; l.at = l.packed ? kit.now() : null; await s.put('lists', x);
    },
    async 'lists/finish'(s, b, u) {
      need(u, 'packing.use');
      const x = await s.get('lists', b.id); if (!x || x.template) no(404, 'That list is no longer here.');
      if (x.status !== 'open') no(409, 'This list is already finished.');
      if (!x.lines.some(l => l.packed)) no(400, 'Tick at least one line first.');
      for (const l of x.lines) if (l.packed && l.itemId && l.need) {
        const it = await s.get('items', l.itemId);
        if (it && !it.deletedAt && it.qty !== null) { l.taken = Math.min(it.qty, l.need); it.qty -= l.taken; await s.put('items', stamp(it, u)); }
      }
      Object.assign(x, { status: 'packed', packedAt: kit.now(), packedBy: u.name }); await s.put('lists', x);
      const left = x.lines.filter(l => !l.packed).length;
      await log(s, u, 'finished packing', `"${x.title}"`, { listId: x.id, detail: left ? `${left} not packed` : 'everything packed' });
    },
    async 'lists/return'(s, b, u) {
      need(u, 'packing.use');
      const x = await s.get('lists', b.id); if (!x || x.status !== 'packed') no(409, 'Only a packed list can be brought back.');
      for (const l of x.lines) if (l.taken) {
        const back = Math.min(l.taken, count(b.back?.[l.id], 'Amount brought back') ?? 0);
        const it = await s.get('items', l.itemId);
        l.back = back;
        if (it && back) { it.qty = (it.qty ?? 0) + back; await s.put('items', stamp(it, u)); }
      }
      Object.assign(x, { status: 'returned', returnedAt: kit.now(), returnedBy: u.name }); await s.put('lists', x);
      await log(s, u, 'brought back', `"${x.title}"`, { listId: x.id });
    },

    // ----- problems -----
    async 'problems/add'(s, b, u) {
      need(u, 'problems.report');
      if (!PROBLEMS[b.type]) no(400, 'Choose what is wrong.');
      const x = b.itemId ? await live(s, b.itemId) : null;
      const note = text(b.note, 500, 'Note', b.type === 'other');
      const p = { id: kit.id(), at: kit.now(), by: u.name, userId: u.id, type: b.type, note, itemId: x?.id ?? null, what: x ? label(x) : 'General', done: false };
      await s.put('problems', p); await log(s, u, 'reported a problem with', p.what, { itemId: p.itemId, detail: PROBLEMS[b.type] });
    },
    async 'problems/done'(s, b, u) {
      admin(u);
      const p = await s.get('problems', b.id); if (!p) no(404, 'That report is no longer here.');
      Object.assign(p, { done: !!b.done, doneAt: kit.now(), doneBy: u.name }); await s.put('problems', p);
      await log(s, u, b.done ? 'sorted' : 'reopened', `the problem with ${p.what}`, { itemId: p.itemId });
    },

    // ----- people -----
    async 'users/save'(s, b, u, ctx) {
      admin(u);
      const users = await s.list('users'), old = b.id ? users.find(x => x.id === b.id) : null;
      if (b.id && !old) no(404, 'That login is no longer here.');
      const name = text(b.name, 60, 'Name', true), un = username(b.username);
      if (users.some(x => x.username === un && x.id !== old?.id)) no(409, `The username "${un}" is taken.`);
      const role = b.role === 'admin' ? 'admin' : 'team', active = b.active !== false;
      if (old && old.id === u.id && (role !== 'admin' || !active)) no(400, 'You cannot take away your own admin access.');
      const x = { ...(old || { id: kit.id(), createdAt: kit.now(), createdBy: u.name }), name, username: un, role, active,
        shared: role === 'team' && !!b.shared, perms: role === 'admin' ? {} : Object.fromEntries(ALL_PERMS.map(k => [k, b.perms?.[k] === true])) };
      if (!old || b.password) { x.pass = await kit.hash(password(b.password)); x.mustChange = !!b.mustChange && !x.shared && x.id !== u.id; }
      if (x.shared) x.mustChange = false;
      await s.put('users', x);
      if (old && (b.password || !active || role !== old.role)) await endSessions(s, x.id, ctx.sessionId);
      const bits = [];
      if (old) {
        if (old.active !== active) bits.push(active ? 'switched on' : 'switched off');
        if (b.password) bits.push('new password');
        if (old.role !== role || ALL_PERMS.some(k => !!old.perms?.[k] !== !!x.perms[k])) bits.push('permissions');
      }
      await log(s, u, old ? 'changed the login for' : 'created a login for', name, { kind: 'people', detail: bits.join(', ') });
      return { id: x.id };
    },
    async 'users/delete'(s, b, u) {
      admin(u); if (b.id === u.id) no(400, 'You cannot delete your own login.');
      const x = await s.get('users', b.id); if (!x) no(404, 'That login is no longer here.');
      await endSessions(s, x.id); await s.del('users', x.id); await log(s, u, 'deleted the login for', x.name, { kind: 'people' });
    },
    async 'users/signout'(s, b, u, ctx) {
      admin(u); const x = await s.get('users', b.id); if (!x) no(404, 'That login is no longer here.');
      await endSessions(s, x.id, ctx.sessionId); await log(s, u, 'logged out', `${x.name} everywhere`, { kind: 'people' });
    },

    // ----- settings -----
    async 'settings/save'(s, b, u) {
      admin(u);
      const st = await settingsOf(s), items = (await s.list('items')).filter(x => !x.deletedAt);
      if (b.categories) {
        const cats = [...new Set(b.categories.map(c => text(c, 60, 'Category', true)))];
        if (b.rename) { const { from, to } = b.rename; if (cats.includes(to)) for (const x of items) if (x.cat === from) { x.cat = to; await s.put('items', stamp(x, u)); } }
        const lost = items.find(x => x.cat && !cats.includes(x.cat));
        if (lost) no(400, `"${lost.cat}" is still used by ${items.filter(x => x.cat === lost.cat).length} items. Move them to another category first.`);
        st.categories = cats;
      }
      if (b.walls && !b.walls.length) no(400, 'Keep at least one wall.');
      if (b.walls) st.walls = b.walls.map(w => {
        const code = text(w.code, 1, 'Wall letter', true).toUpperCase(); if (!/^[A-Z]$/.test(code)) no(400, 'Name walls with one letter.');
        const from = count(w.from), to = count(w.to); if (from === null || to === null || from > 1 || to < from || to > 12) no(400, 'Shelves run from 0 or 1 up to 12 at most.');
        if (!/^#[0-9a-f]{6}$/i.test(w.color)) no(400, 'Pick a colour.');
        return { code, from, to, color: w.color, loose: !!w.loose };
      });
      if (b.lockers) st.lockers = b.lockers.map(l => ({ code: text(l.code, 40, 'Locker name', true), about: text(l.about, 80, 'Description') }));
      const list = allLocations(st).map(l => l.code), codes = new Set(list);
      if (codes.size !== list.length) no(400, 'Two places have the same name.');
      if (st.lockers.some(l => !/^Locker /.test(l.code))) no(400, 'Locker names start with "Locker", such as Locker 4.');
      const homeless = items.find(x => !codes.has(x.loc));
      if (homeless) no(400, `${homeless.loc} still has items on it. Move them first.`);
      await s.put('settings', st); await log(s, u, 'changed', 'the settings', { kind: 'people' });
    },
    async 'settings/feed'(s, b, u) {
      admin(u); const st = await settingsOf(s);
      st.feed = b.on ? kit.token() : null; await s.put('settings', st);
      await log(s, u, b.on ? 'switched on' : 'switched off', 'the Google Sheets link', { kind: 'people' });
    },
    // ----- loading a backup into an empty stockroom: details first, then the pictures one at a time -----
    async 'load/begin'(s, b, u, ctx) {
      admin(u);
      if ((await s.list('items')).length || (await s.list('photos')).length) no(409, 'The stockroom already has stock in it. A backup only loads into an empty one.');
      if (!Array.isArray(b.items) || !Array.isArray(b.photos) || b.items.length > 5000 || b.photos.length > 2000) no(400, 'That file is not a stockroom backup.');
      if (b.settings) await acts['settings/save'](s, { walls: b.settings.walls, lockers: b.settings.lockers, categories: b.settings.categories }, u, ctx);
      const st = await settingsOf(s), codes = codesOf(st), now = kit.now(), ids = new Set();
      for (const p of b.photos) {
        const id = String(p.id); if (!/^[\w-]{1,40}$/.test(id) || ids.has(id)) no(400, 'That file is not a stockroom backup.');
        ids.add(id);
        const kind = ['wall', 'shelf'].includes(p.kind) ? p.kind : 'box';
        await s.put('photos', { id, kind, n: count(p.n, 'Picture number') ?? 0, ...(kind === 'box' ? {} : { ref: text(p.ref, 40, 'Place', true) }), boxes: (p.boxes || []).slice(0, 30).map(x => text(x, 80, 'Box ID', true)),
          label: text(p.label, 400, 'Label') || null, caption: text(p.caption, 300, 'Caption'), note: text(p.note, 300, 'Notes'), w: count(p.w) || 0, h: count(p.h) || 0, mime: 'image/jpeg', v: 1, at: now, by: u.name, waiting: true });
      }
      let i = 0;
      for (const x of b.items) {
        if (!codes.has(x.loc)) no(400, `The backup uses a place that does not exist: ${text(x.loc, 40, 'Location')}.`);
        await s.put('items', { id: kit.id(), item: text(x.item, 160, 'Item name', true), box: text(x.box, 80, 'Box ID', true), loc: x.loc, cat: st.categories.includes(x.cat) ? x.cat : '', note: text(x.note, 1000, 'Notes'),
          qty: count(x.qty), min: count(x.min), status: STATUSES.includes(x.status) ? x.status : 'To count', photo: ids.has(x.photo) ? x.photo : null, v: 1, createdAt: now + ++i, createdBy: u.name, updatedAt: now, updatedBy: u.name });
      }
      if (!(await s.list('lists')).length) await starterTemplate(s, kit, u.name);
      await log(s, u, 'loaded', `a backup with ${b.items.length} items`);
    },
    async 'load/photo'(s, b, u) {
      admin(u);
      const p = await s.get('photos', b.id); if (!p?.waiting) no(409, 'That picture is already loaded.');
      const { mime, bytes } = kit.image(b.data);
      delete p.waiting; p.mime = mime; await s.putBlob(p.id, mime, bytes); await s.put('photos', p);
    },
    async 'export/log'(s, b, u) { need(u, 'export'); await log(s, u, 'exported', 'the stock sheet'); },
  };
  // A renamed box keeps its pictures. The old name stays on them only while another item still uses it.
  async function picturesFollow(s, from, to) {
    const items = (await s.list('items')).filter(x => !x.deletedAt), still = items.some(x => x.box === from), used = new Set(items.filter(x => x.box === to).map(x => x.photo));
    for (const p of await s.list('photos')) {
      if (p.kind !== 'box' || !p.boxes.includes(from) || p.boxes.includes(to) && still) continue;
      if (still && !used.has(p.id)) continue;
      p.boxes = [...new Set(still ? [...p.boxes, to] : p.boxes.map(q => (q === from ? to : q)))]; p.label = null; await s.put('photos', p);
    }
  }
  function recount(old, next, changed, u) {
    const recounted = next.qty !== null && next.qty !== old.qty;
    // Counting never clears a label flag: the label still needs looking at.
    if (recounted && !changed.includes('status') && old.status !== 'Check label') next.status = 'Counted';
    if (next.qty === null && (next.status === 'Counted' || (next.status === 'Verified' && old.status === 'Verified'))) next.status = 'To count';
    if (next.status === 'Verified') {
      if (next.qty === null) no(400, 'Count it first, then verify.');
      if ((recounted || old.countedBy === u.name) && u.role !== 'admin') no(400, 'A second person needs to verify your count.');
      next.verifiedBy = old.verifiedBy = u.name;
    }
    if (recounted || (next.status === 'Counted' && old.status !== 'Counted')) next.countedBy = old.countedBy = u.name;
  }

  // Everything this login may see, in one go.
  async function state(s, u) {
    const st = await settingsOf(s), isAdmin = u.role === 'admin';
    const items = await s.list('items'), users = await s.list('users');
    return {
      me: publicUser(u), now: kit.now(),
      settings: isAdmin ? st : { ...st, feed: null },
      items: items.filter(x => !x.deletedAt), bin: isAdmin ? items.filter(x => x.deletedAt) : [],
      photos: await s.list('photos'), lists: await s.list('lists'),
      problems: (await s.list('problems')).filter(p => isAdmin || p.userId === u.id || !p.done),
      people: isAdmin ? users.map(publicUser) : users.filter(x => x.active).map(x => ({ id: x.id, name: x.name })),
      activity: isAdmin ? await s.recent('activity', 400) : [],
    };
  }

  return {
    // path: 'login', 'items/save', 'state' ... Returns { status, body, token?, clear? }
    async call(path, body = {}, ctx = {}) {
      try {
        return await store.tx(async s => {
          if (Object.hasOwn(open, path)) {
            const r = await open[path](s, body, ctx);
            if (r.fail) return { status: r.fail[0], body: { error: r.fail[1] } };
            if (!r.token) return { status: 200, body: r };
            const me = await sessionUser(s, r.token);
            return { status: 200, token: r.token, body: { state: await state(s, me.user) } };
          }
          const ses = await sessionUser(s, ctx.token, true);
          if (!ses) no(401, 'Please log in.');
          if (path === 'state') return { status: 200, body: { state: await state(s, ses.user) } };
          if (!Object.hasOwn(acts, path)) no(404, 'Not found.');
          if (ses.user.mustChange && !['logout', 'me/password'].includes(path)) no(403, 'Choose your own password first.');
          const r = await acts[path](s, body, ses.user, { ...ctx, sessionId: ses.sessionId });
          if (r?.clear) return { status: 200, clear: true, body: {} };
          const me = await s.get('users', ses.user.id);
          return { status: 200, body: { ...r, state: await state(s, me) } };
        }, path === 'state' || path === 'status');
      } catch (e) {
        if (e instanceof Refused) return { status: e.status, body: { error: e.message } };
        throw e;
      }
    },
    async photo(id, token) {
      return store.tx(async s => ((await sessionUser(s, token)) ? s.getBlob(id) : null), true);
    },
    async feed(token) {
      return store.tx(async s => {
        const st = await settingsOf(s);
        if (!st.feed || token !== st.feed) return null;
        return { settings: st, items: (await s.list('items')).filter(x => !x.deletedAt), photos: await s.list('photos') };
      }, true);
    },
  };
}

// First start: put the current catalogue in.
export async function seed(store, data, blobs, kit) {
  await store.tx(async s => {
    if (await s.get('settings', 'main')) return;
    await s.put('settings', structuredClone(DEFAULT_SETTINGS));
    const now = kit.now();
    let i = 0;
    for (const x of data.items) await s.put('items', { id: `i${String(++i).padStart(3, '0')}`, min: null, v: 1, createdAt: now + i, createdBy: 'Workbook', updatedAt: now, updatedBy: 'Workbook', ...x });
    for (const p of data.photos) { await s.put('photos', { v: 1, at: now, by: 'Workbook', ...p }); if (blobs) await s.putBlob(p.id, p.mime, await blobs(p.id)); }
    await starterTemplate(s, kit, 'Workbook');
  });
}
async function starterTemplate(s, kit, by) {
  const lines = (await s.list('items')).filter(x => x.cat === 'Birthday party').map(x => ({ id: kit.id(), itemId: x.id, name: x.item, need: 1, packed: false }));
  await s.put('lists', { id: 'birthday', title: 'Birthday party', template: true, status: 'open', date: '', note: 'Starter template. Add everything a party box needs.', assignee: null, createdAt: kit.now(), createdBy: by, lines });
}
