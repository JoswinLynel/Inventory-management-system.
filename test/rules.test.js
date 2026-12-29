import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync } from 'node:fs';
import os from 'node:os'; import path from 'node:path';
process.env.SETUP_CODE = 'open-sesame';
const { handle, boot } = await import('../server/app.js');
const { store } = await boot({ url: process.env.TEST_DATABASE_URL || '', dir: mkdtempSync(path.join(os.tmpdir(), 'stock-')) });
const srv = createServer(handle).listen(0); srv.keepAliveTimeout = 60e3; // a slow test must not drop the connection of the next one
const base = `http://127.0.0.1:${srv.address().port}/api/`;
test.after(async () => { srv.close(); await store.close(); });
const client = () => { let cookie = ''; return async (p, body, headers = {}) => {
  const get = p === 'state' || p === 'status';
  const r = await fetch(base + p, { method: get ? 'GET' : 'POST', headers: { cookie, 'x-stockroom': '1', 'content-type': 'application/json', ...headers }, body: get ? undefined : JSON.stringify(body || {}) });
  const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0];
  return { status: r.status, ...(await r.json()), cookie };
}; };
const admin = client(), elliot = client(), look = client(), anon = client();
let S, E;
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('nothing is readable without a login', async () => {
  assert.equal((await anon('state')).status, 401);
  assert.equal((await fetch(base + 'photos/p001/file')).status, 404);
  assert.equal((await anon('items/save', { item: 'x' })).status, 401);
});
test('first admin needs the setup code, and only once', async () => {
  const me = { name: 'Cecilia', username: 'Cecilia', password: 'correct horse' };
  assert.equal((await admin('setup', me)).status, 403);
  const r = await admin('setup', { ...me, code: 'open-sesame' }); assert.equal(r.status, 200); S = r.state;
  assert.equal(S.items.length, 135); assert.equal(S.photos.length, 86); assert.equal(S.me.role, 'admin');
  assert.ok(!JSON.stringify(S).includes('"pass"'));
  assert.equal((await anon('setup', { ...me, code: 'open-sesame' })).status, 409);
});
test('admin makes logins; each side only takes its own', async () => {
  const r = await admin('users/save', { name: 'Elliot', username: 'Elliot', password: 'preview-team', perms: { 'items.add': true, 'photos.edit': true, 'items.count': true, 'packing.use': true, bogus: true } });
  assert.equal(r.status, 200); E = r.id;
  assert.ok(!('bogus' in r.state.people.find(p => p.id === E).perms));
  assert.equal((await admin('users/save', { name: 'E2', username: 'elliot', password: 'abcdefgh' })).status, 409);
  assert.equal((await admin('users/save', { name: 'E2', username: 'e2', password: 'short' })).status, 400);
  await admin('users/save', { name: 'Packers', username: 'packers', password: 'preview-pack', shared: true, perms: {} });
  assert.equal((await elliot('login', { username: 'elliot', password: 'preview-team', side: 'admin' })).status, 403);
  assert.equal((await elliot('login', { username: 'elliot', password: 'PREVIEW-team', side: 'team' })).status, 401);
  assert.equal((await elliot('login', { username: 'ELLIOT', password: 'preview-team', side: 'team' })).status, 200);
  assert.equal((await look('login', { username: 'packers', password: 'preview-pack', side: 'team' })).status, 200);
});
test('Elliot can add but not remove', async () => {
  const a = await elliot('items/save', { item: 'Test glue', box: 'A4-1-LEFT', loc: 'A4L', cat: 'Other', qty: 5 });
  assert.equal(a.status, 200); const x = a.state.items.find(i => i.id === a.id);
  assert.equal(x.status, 'Counted'); assert.ok(x.photo, 'picks up the box picture');
  assert.equal((await elliot('items/delete', { id: a.id })).status, 403);
  assert.equal((await elliot('items/save', { id: a.id, item: 'Renamed' })).status, 403);
  assert.equal((await elliot('items/save', { id: a.id, loc: 'B1L' })).status, 403);
  assert.equal((await elliot('items/count', { id: a.id, status: 'Verified' })).status, 400, 'own count');
  assert.equal((await admin('items/count', { id: a.id, status: 'Verified' })).status, 200);
  assert.equal((await elliot('photos/add', { data: PNG, boxes: ['A4-1-LEFT'] })).status, 403);
  assert.equal((await elliot('photos/replace', { id: 'p001', data: PNG })).status, 200);
  assert.equal((await elliot('photos/replace', { id: 'p001', data: 'PHNjcmlwdD4=' })).status, 400);
  assert.equal((await elliot('photos/delete', { id: 'p001' })).status, 403);
});
test('look-only login changes nothing and sees no admin data', async () => {
  const s = (await look('state')).state;
  assert.equal(s.activity.length, 0); assert.equal(s.bin.length, 0); assert.ok(!s.people[0].username);
  for (const [p, b] of [['items/save', { item: 'x', box: 'b', loc: 'A1L' }], ['items/count', { id: 'i001', qty: 1 }], ['items/delete', { id: 'i001' }], ['photos/add', { data: PNG, boxes: ['x'] }],
    ['lists/save', { title: 'x' }], ['lists/finish', { id: 'birthday' }], ['users/save', { name: 'x', username: 'xx', password: 'abcdefgh', role: 'admin' }], ['settings/save', {}], ['settings/feed', { on: true }],
    ['items/restore', { id: 'i001' }], ['export/log', {}], ['problems/add', { type: 'low' }], ['me/password', { old: 'preview-pack', next: 'abcdefgh' }], ['boxes/move', { box: 'A4-1-LEFT', from: 'A4L', to: 'B1L' }]])
    assert.equal((await look(p, b)).status, 403, p);
});
test('bad input is refused', async () => {
  for (const b of [{ item: '', box: 'b', loc: 'A1L' }, { item: 'x', box: 'b', loc: 'Z9L' }, { item: 'x', box: 'b', loc: 'A1L', qty: -1 }, { item: 'x', box: 'b', loc: 'A1L', qty: 1.5 }, { item: 'x', box: 'b', loc: 'A1L', cat: 'Nope' }])
    assert.equal((await admin('items/save', b)).status, 400);
  assert.equal((await admin('constructor', {})).status, 404); assert.equal((await admin('toString', {})).status, 404);
  assert.equal((await admin('items/count', { id: 'i001', qty: 1 }, { 'x-stockroom': '' })).status, 403);
});
test('two people editing the same item: the second is told', async () => {
  const x = (await admin('state')).state.items[0];
  assert.equal((await admin('items/save', { id: x.id, v: x.v, note: 'one' })).status, 200);
  assert.equal((await admin('items/save', { id: x.id, v: x.v, note: 'two' })).status, 409);
});
test('counts made at the same moment all land', async () => {
  await admin('items/count', { id: 'i010', qty: 100 });
  await Promise.all(Array.from({ length: 10 }, () => elliot('items/count', { id: 'i010', delta: -1 })));
  assert.equal((await admin('state')).state.items.find(i => i.id === 'i010').qty, 90);
});
test('packing takes stock out and brings the rest back', async () => {
  const l = await admin('lists/save', { title: 'Party', date: '2027-01-10', lines: [{ itemId: 'i010', need: 30 }, { itemId: 'i011', need: 5 }, { name: 'Balloons from shop', need: 2 }] });
  const L = l.state.lists.find(q => q.id === l.id);
  assert.equal((await elliot('lists/finish', { id: L.id })).status, 400);
  await elliot('lists/tick', { id: L.id, line: L.lines[0].id, packed: true }); await elliot('lists/tick', { id: L.id, line: L.lines[1].id, packed: true });
  let r = await elliot('lists/finish', { id: L.id }); assert.equal(r.status, 200);
  assert.equal(r.state.items.find(i => i.id === 'i010').qty, 60); assert.equal(r.state.items.find(i => i.id === 'i011').qty, null, 'uncounted stays uncounted');
  assert.equal((await elliot('lists/finish', { id: L.id })).status, 409, 'not twice');
  r = await elliot('lists/return', { id: L.id, back: { [L.lines[0].id]: 999 } });
  assert.equal(r.state.items.find(i => i.id === 'i010').qty, 90, 'never more than was taken');
  assert.equal((await elliot('lists/return', { id: L.id, back: {} })).status, 409);
});
test('experiments: amounts per group and the experiment stay with each line, on lists and when edited', async () => {
  const save = b => admin('lists/save', b), e = await save({ title: 'Slime', template: true, always: true, lines: [{ itemId: 'i011', need: 1, each: 1 }, { name: 'Glue', need: null }] }), get = (r, id = r.id) => r.state.lists.find(l => l.id === id);
  assert.deepEqual([get(e).always, get(e).lines.map(l => [l.each, l.need])], [true, [[1, 1], [null, null]]]);
  assert.equal((await save({ title: ' slime ', template: true })).status, 400, 'two experiments with one name');
  const l = await save({ title: 'Slime', children: 14, always: true, lines: [{ itemId: 'i011', need: 5, each: 1, part: 'Slime' }, { itemId: 'i011', need: 5, each: 1, part: 'Snow' }] }), L = get(l);
  assert.deepEqual([L.children, L.always, L.lines.map(q => [q.part, q.each, q.need])], [14, false, [['Slime', 1, 5], ['Snow', 1, 5]]]);
  assert.deepEqual(get(await save({ ...L, note: 'x' }), L.id).lines, L.lines, 'an edit keeps them');
  assert.equal((await save({ title: 'Bad', children: -1 })).status, 400);
  await admin('items/count', { id: 'i011', qty: 8 }); for (const q of L.lines) await elliot('lists/tick', { id: L.id, line: q.id, packed: true });
  const r = await elliot('lists/finish', { id: L.id }); assert.equal(r.state.items.find(i => i.id === 'i011').qty, 0); assert.deepEqual(get(r, L.id).lines.map(q => q.taken), [5, 3], 'the same item for two experiments never goes below zero');
  await admin('items/count', { id: 'i011', qty: null });
});
test('bin, restore, and settings that would strand items', async () => {
  await admin('items/delete', { id: 'i020' }); let s = (await admin('state')).state;
  assert.ok(s.bin.some(i => i.id === 'i020')); await admin('items/restore', { id: 'i020' });
  s = (await admin('state')).state; assert.ok(s.items.some(i => i.id === 'i020'));
  assert.equal((await admin('settings/save', { walls: s.settings.walls.slice(1) })).status, 400);
  assert.equal((await admin('settings/save', { categories: ['Other'] })).status, 400);
  assert.equal((await admin('settings/save', { walls: [...s.settings.walls, { code: 'E', from: 1, to: 4, color: '#112233' }] })).status, 200);
});
test('a failed step leaves nothing half done', async () => {
  const before = (await admin('state')).state;
  const cats = before.settings.categories.filter(c => c !== 'Science' && c !== 'Candles');
  assert.equal((await admin('settings/save', { categories: cats, rename: { from: 'Science', to: 'Other' } })).status, 400);
  const after = (await admin('state')).state;
  assert.equal(after.items.filter(i => i.cat === 'Science').length, before.items.filter(i => i.cat === 'Science').length);
});
test('Google Sheets link works only while it is on', async () => {
  const f = (await admin('settings/feed', { on: true })).state.settings.feed;
  const t = await (await fetch(`${base}feed/${f}.csv`)).text(); assert.match(t, /^Wall,Location,Box ID,Item/); assert.ok(t.split('\r\n').length > 130);
  await admin('settings/feed', { on: false }); assert.equal((await fetch(`${base}feed/${f}.csv`)).status, 404);
  assert.equal((await fetch(`${base}feed/null.csv`)).status, 404);
});
test('switching a login off ends it at once; admins cannot lock themselves out', async () => {
  const me = (await admin('state')).state.me;
  assert.equal((await admin('users/save', { ...me, role: 'team' })).status, 400); assert.equal((await admin('users/delete', { id: me.id })).status, 400);
  await admin('users/save', { id: E, name: 'Elliot', username: 'elliot', active: false, perms: {} });
  assert.equal((await elliot('state')).status, 401); assert.equal((await elliot('login', { username: 'elliot', password: 'preview-team', side: 'team' })).status, 403);
});
test('guessing passwords gets locked out, and is on record', async () => {
  let last; for (let i = 0; i < 6; i++) last = await anon('login', { username: 'cecilia', password: 'guess' + i, side: 'admin' });
  assert.equal(last.status, 429);
  const a = (await admin('state')).state.activity; assert.ok(a.filter(x => x.failed).length >= 5); assert.ok(a.some(x => x.verb === 'logged in' && x.who === 'Elliot'));
});
test('must-change logins can do nothing else first', async () => {
  await admin('users/save', { name: 'Sam', username: 'sam', password: 'temp12345', mustChange: true, perms: { 'items.add': true } });
  const sam = client(); await sam('login', { username: 'sam', password: 'temp12345', side: 'team' });
  assert.equal((await sam('items/save', { item: 'x', box: 'b', loc: 'A1L' })).status, 403);
  assert.equal((await sam('me/password', { old: 'temp12345', next: 'my own pass' })).status, 200);
  assert.equal((await sam('items/save', { item: 'x', box: 'b', loc: 'A1L' })).status, 200);
  assert.equal((await sam('logout')).status, 200); assert.equal((await sam('state')).status, 401);
});

test('a backup loads only into an empty stockroom, admin only, and can be finished later', async () => {
  const { createCore } = await import('../shared/core.js'); const { openStore } = await import('../server/db.js');
  assert.equal((await admin('load/begin', { items: [], photos: [] })).status, 409);
  const store = await openStore({ dir: mkdtempSync(path.join(os.tmpdir(), 'empty-')) }); let n = 0;
  const kit = { hash: async p => p, verify: async (a, b) => a === b, digest: async t => t, token: () => 't' + ++n, id: () => 'x' + ++n, now: () => 1e12 + ++n, setupCode: '', image: d => { if (!d) throw new Error('no'); return { mime: 'image/png', bytes: Buffer.from(d) }; } };
  const core = createCore({ store, kit }), { token } = await core.call('setup', { name: 'C', username: 'cc', password: 'abcdefgh' });
  const go = (p, b) => core.call(p, b, { token });
  const items = [{ item: 'Glue', box: 'E1-LEFT', loc: 'E1L', cat: 'Other', qty: 3, status: 'Counted', photo: 'p1' }], photos = [{ id: 'p1', kind: 'box', n: 1, boxes: ['E1-LEFT'] }];
  assert.equal((await go('load/begin', { items, photos })).status, 400, 'unknown place'); assert.equal((await go('state')).body.state.photos.length, 0, 'nothing half loaded');
  const settings = { walls: [{ code: 'E', from: 1, to: 3, color: '#112233' }], lockers: [], categories: ['Other'] };
  const r = await go('load/begin', { items, photos, settings }); assert.equal(r.status, 200); assert.equal(r.body.state.items[0].photo, 'p1'); assert.ok(r.body.state.photos[0].waiting);
  assert.equal((await go('load/begin', { items, photos, settings })).status, 409);
  const done = await go('load/photo', { id: 'p1', data: 'x' }); assert.ok(!done.body.state.photos[0].waiting); assert.equal((await go('load/photo', { id: 'p1', data: 'x' })).status, 409);
  await store.close();
});

test('counting keeps a label flag; renaming a box takes its items and pictures along', async () => {
  let s = (await admin('state')).state; const x = s.items.find(i => i.status === 'Check label' && s.photos.some(p => p.id === i.photo && p.boxes.includes(i.box)));
  s = (await admin('items/count', { id: x.id, qty: 4 })).state; let y = s.items.find(i => i.id === x.id); assert.equal(y.status, 'Check label'); assert.equal(y.qty, 4);
  y = (await admin('items/count', { id: x.id, status: 'Counted' })).state.items.find(i => i.id === x.id); assert.equal(y.status, 'Counted');
  const mates = s.items.filter(i => i.box === x.box && i.loc === x.loc).length, other = s.items.find(i => i.box !== x.box).box;
  assert.equal((await look('boxes/rename', { box: x.box, loc: x.loc, to: 'Q' })).status, 403); assert.equal((await admin('boxes/rename', { box: x.box, loc: x.loc, to: other })).status, 409);
  s = (await admin('boxes/rename', { box: x.box, loc: x.loc, to: 'NEW-1' })).state; assert.equal(s.items.filter(i => i.box === 'NEW-1').length, mates);
  assert.ok(s.photos.find(p => p.id === x.photo).boxes.includes('NEW-1')); assert.ok(!s.photos.some(p => p.boxes.includes(x.box)));
});

test('an open list can still be edited after one of its items is deleted for good', async () => {
  let s = (await admin('items/save', { item: 'Short lived', box: 'GONE-1', loc: 'D1L' })).state; const x = s.items.find(i => i.item === 'Short lived');
  const r = await admin('lists/save', { title: 'Keeps going', lines: [{ itemId: x.id, name: x.item, need: 2 }] }), l = r.state.lists.find(q => q.id === r.id);
  await admin('items/delete', { id: x.id }); await admin('items/purge', { id: x.id });
  s = (await admin('lists/save', { ...l, title: 'Still going' })).state; const after = s.lists.find(q => q.id === r.id); assert.equal(after.title, 'Still going'); assert.equal(after.lines[0].name, 'Short lived');
  assert.equal((await admin('lists/save', { title: 'New', lines: [{ itemId: x.id, name: x.item }] })).status, 400);
});
test('only real whole numbers count as a quantity', async () => {
  const x = (await admin('state')).state.items[0];
  for (const qty of [true, [3], '  ', 'abc', -1, 1.5]) assert.equal((await admin('items/count', { id: x.id, qty })).status, 400, JSON.stringify(qty));
});
test('an empty quantity means it still needs counting; a label flag stays', async () => {
  const id = (await admin('items/save', { item: 'Clearing', box: 'CLR-1', loc: 'D1L', qty: 5 })).id, now = async () => (await admin('state')).state.items.find(x => x.id === id);
  for (const status of ['Counted', 'Verified']) for (const how of ['items/save', 'items/count']) {
    assert.equal((await admin('items/count', { id, qty: 5, status })).status, 200); assert.equal((await admin(how, { id, qty: null })).status, 200, status);
    const x = await now(); assert.equal(x.qty, null); assert.equal(x.status, 'To count');
  }
  await admin('items/count', { id, qty: 5, status: 'Check label' }); await admin('items/count', { id, qty: null }); assert.equal((await now()).status, 'Check label');
  assert.equal((await admin('items/count', { id, status: 'Verified' })).status, 400, 'nothing to verify');
});
const mate = client();
test('a team login for the checks below', async () => {
  assert.equal((await admin('users/save', { name: 'Mate', username: 'mate', password: 'preview-mate', perms: { 'items.add': true, 'photos.edit': true, 'items.count': true } })).status, 200);
  assert.equal((await mate('login', { username: 'mate', password: 'preview-mate', side: 'team' })).status, 200);
});
test('the team cannot verify a number nobody else has seen', async () => {
  const id = (await admin('items/save', { item: 'Fresh number', box: 'FR-1', loc: 'D1L', qty: 4 })).id;
  assert.equal((await mate('items/count', { id, qty: 9, status: 'Verified' })).status, 400);
  assert.equal((await mate('items/save', { id, qty: 9, status: 'Verified' })).status, 400);
  assert.equal((await mate('items/save', { item: 'New', box: 'FR-2', loc: 'D1L', qty: 9, status: 'Verified' })).status, 400);
  const x = (await admin('state')).state.items.find(q => q.id === id); assert.equal(x.qty, 4); assert.equal(x.countedBy, 'Cecilia');
  assert.equal((await mate('items/count', { id, status: 'Verified' })).status, 200, "someone else's count");
  assert.equal((await admin('items/count', { id, qty: 9, status: 'Verified' })).status, 200, 'an admin may');
});
test('the second save of a packing list is told about the first', async () => {
  const r = await admin('lists/save', { title: 'Two editors', lines: [] }), l = r.state.lists.find(q => q.id === r.id);
  assert.equal((await admin('lists/save', { ...l, lines: [{ name: 'Ice', need: 1 }] })).status, 200);
  const late = await admin('lists/save', { ...l, title: 'Too late' }); assert.equal(late.status, 409); assert.match(late.error, /Cecilia changed this list/);
  const kept = (await admin('state')).state.lists.find(q => q.id === r.id); assert.equal(kept.title, 'Two editors'); assert.equal(kept.lines.length, 1);
  assert.equal((await admin('lists/save', { ...kept, title: 'Fine now' })).status, 200);
});
test('replacing a wall or shelf photo needs only "Replace pictures"; the first one needs "Add pictures"', async () => {
  const S = (await admin('state')).state; assert.ok(S.photos.some(p => p.kind === 'wall' && p.ref === 'A'));
  assert.equal((await mate('photos/add', { kind: 'wall', ref: 'A', data: PNG })).status, 200);
  assert.equal((await mate('photos/add', { boxes: ['A1-1-LEFT'], data: PNG })).status, 403);
  assert.ok(!S.photos.some(p => p.kind === 'shelf' && p.ref === 'D5R')); assert.equal((await mate('photos/add', { kind: 'shelf', ref: 'D5R', data: PNG })).status, 403);
});
test('the last wall cannot be removed', async () => { const r = await admin('settings/save', { walls: [] }); assert.equal(r.status, 400); assert.match(r.error, /at least one wall/); });
