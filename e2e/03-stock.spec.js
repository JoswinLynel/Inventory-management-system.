import { test, expect } from '@playwright/test';
import { WHO, direct, drawn, enter, everywhere, exported, finish, go, near, openItem, refresh, sheetRows, shown, startApp, state, toast, top, uniq } from './lib.js';
const { cecilia, elliot } = WHO;
let app, c; test.beforeAll(async () => { app = await startApp(); c = await direct(app.url).login(cecilia); }); test.afterAll(async () => { await finish(app); });
const make = async (x = {}) => { const r = await c('items/save', { item: 'E2E ' + Math.random().toString(36).slice(2, 8), box: 'E2E-' + Math.random().toString(36).slice(2, 6), loc: 'D4L', cat: '', note: '', qty: null, min: null, ...x }); expect(r.status, r.error).toBe(200); return r.state.items.find(i => i.id === r.id); };
const now = async id => (await c('state')).state.items.find(i => i.id === id);
const close = d => d.getByRole('button', { name: 'Close' }).click();
async function edit(p, x, fields) {
  const d = await openItem(p, x); await d.getByRole('button', { name: 'Edit', exact: true }).click(); const f = top(p);
  for (const [k, v] of Object.entries(fields)) { const e = f.getByLabel(k, { exact: k === 'Item' }); (await e.evaluate(q => q.tagName)) === 'SELECT' ? await e.selectOption(v) : await e.fill(v); }
  await f.getByRole('button', { name: 'Save' }).click(); await expect(p.locator('dialog')).toHaveCount(1); await p.reload(); return now(x.id);
}

test('adding to an existing box takes its place and picture; everything shows it', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), s = await state(p), old = s.items.find(x => x.photo && s.items.filter(y => y.box === x.box).length === 1), name = 'E2E spinning top';
  await p.getByRole('button', { name: 'Add item' }).click(); await top(p).getByLabel('Item', { exact: true }).fill(name); await top(p).getByLabel('Box ID').fill(old.box); await expect(top(p).getByLabel('Place')).toHaveValue(old.loc);
  await top(p).getByLabel('Quantity').fill('7'); await top(p).getByLabel('Category').selectOption({ index: 1 }); await top(p).getByRole('button', { name: 'Add item' }).click();
  await expect(p.locator('dialog.side h2').first()).toHaveText(name); const x = (await state(p)).items.find(i => i.item === name); expect(x).toMatchObject({ loc: old.loc, qty: 7, status: 'Counted', photo: s.photos.find(q => q.boxes.includes(old.box)).id });
  await everywhere(p, x, { verb: 'added' });
});
test('adding to a new box with a new picture', async ({ browser }) => {
  const p = await enter(browser, app, elliot); await p.getByRole('button', { name: 'Add item' }).click(); const f = top(p);
  await f.getByLabel('Item', { exact: true }).fill('E2E kite'); await f.getByLabel('Box ID').fill('E2E-KITES'); await f.getByLabel('Place').selectOption('D3L'); await f.locator('input[type=file]').setInputFiles(await drawn(p, { color: '#0a0' })); await expect(f.getByAltText('New picture')).toBeVisible();
  await f.getByRole('button', { name: 'Add item' }).click(); const img = p.locator('dialog.side .shot img'); await expect(img).toBeVisible(); expect(near((await shown(p, img)).rgb, [0, 170, 0])).toBe(true);
  const a = await enter(browser, app, cecilia); await everywhere(a, (await state(a)).items.find(x => x.item === 'E2E kite'), { verb: 'added' });
});
test('every field can be edited and stays after a refresh', async ({ browser }) => {
  const p = await enter(browser, app, cecilia); let x = await make({ qty: 5 }); const cat = (await state(p)).settings.categories[2];
  x = await edit(p, x, { Item: 'E2E renamed thing' }); expect(x.item).toBe('E2E renamed thing');
  x = await edit(p, x, { 'Box ID': 'E2E-NEWBOX' }); expect(x.box).toBe('E2E-NEWBOX');
  x = await edit(p, x, { Place: 'Locker 3' }); expect(x.loc).toBe('Locker 3');
  x = await edit(p, x, { Category: cat }); expect(x.cat).toBe(cat);
  x = await edit(p, x, { Quantity: '12' }); expect(x).toMatchObject({ qty: 12, status: 'Counted' });
  x = await edit(p, x, { 'Low-stock level': '4' }); expect(x.min).toBe(4);
  x = await edit(p, x, { Notes: 'Two lines\nof notes' }); expect(x.note).toBe('Two lines\nof notes');
  x = await edit(p, x, { Status: 'Verified' }); expect(x.status).toBe('Verified');
  await everywhere(p, x, { verb: 'edited' });
  x = await edit(p, x, { Quantity: '', 'Low-stock level': '', Category: '', Notes: '' }); expect(x).toMatchObject({ qty: null, min: null, cat: '', note: '', status: 'To count' });
  const d = await openItem(p, x); await expect(d.locator('.stepper input')).toHaveValue(''); await expect(d.locator('dt', { hasText: /^(Low-stock level|Notes)$/ })).toHaveCount(0);
  await everywhere(p, x);
});
test('quantity: plus, minus, typing, and nonsense is refused', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), x = await make({ qty: 2 }), d = await openItem(p, x), n = d.locator('.stepper input'), is = async v => { await expect.poll(async () => (await now(x.id)).qty).toBe(v); };
  await d.getByRole('button', { name: 'One more' }).click(); await is(3); for (let i = 3; i > 0; i--) { await d.getByRole('button', { name: 'One less' }).click(); await is(i - 1); }
  await expect(d.getByRole('button', { name: 'One less' })).toBeDisabled(); await n.fill('25'); await n.press('Enter'); await is(25);
  for (const bad of ['-4', '2.5', 'abc', 'e', '--', '1e', '1e9']) {
    await n.click(); await n.press('Control+a'); if (bad !== 'abc') await n.press('Backspace'); /* typed over the selected number; emptying it first would be a real clear */ await p.keyboard.type(bad); await n.press('Enter'); await p.waitForTimeout(400);
    expect.soft((await now(x.id)).qty, `typed "${bad}"`).toBe(25); await expect.soft(n, `box after "${bad}"`).toHaveValue('25');
    if ((await now(x.id)).qty !== 25) await c('items/count', { id: x.id, qty: 25 }); await p.reload(); await openItem(p, x);
  }
  await d.getByRole('button', { name: 'Edit', exact: true }).click(); const q = top(p).getByLabel('Quantity'); await q.click(); await q.press('Control+a'); await p.keyboard.type('abc'); await expect(q).toHaveValue('25'); await q.press('Control+a'); await p.keyboard.type('31'); await expect(q).toHaveValue('31'); await p.keyboard.press('Escape');
  await n.click(); await n.press('Control+a'); await p.keyboard.insertText('abc'); await n.press('Enter'); await p.waitForTimeout(400); expect.soft((await now(x.id)).qty, 'text put in without key presses').toBe(25); await expect.soft(n).toHaveValue('25');
  await p.evaluate(() => { const i = Object.assign(document.createElement('textarea'), { id: 'copy', value: 'abc' }); document.querySelector('dialog[open]').append(i); i.select(); document.execCommand('copy'); i.remove(); });
  await n.click(); await n.press('Control+a'); await n.press('Control+v'); await n.press('Enter'); await p.waitForTimeout(400); expect.soft((await now(x.id)).qty, 'letters pasted').toBe(25); await expect.soft(n).toHaveValue('25');
  await n.fill(''); await n.press('Enter'); await is(null); expect((await now(x.id)).status).toBe('To count');
  await d.getByRole('button', { name: 'Edit', exact: true }).click(); for (const bad of ['-4', '2.5']) { await top(p).getByLabel('Quantity').fill(bad); await top(p).getByRole('button', { name: 'Save' }).click(); await expect(p.locator('dialog')).toHaveCount(2); } expect((await now(x.id)).qty).toBe(null);
  for (const qty of [-1, 1.5, 'abc', '1,5', 2e6, true, [3], '  ']) expect.soft((await c('items/count', { id: x.id, qty })).status, JSON.stringify(qty)).toBe(400);
});
test('running low shows everywhere and stops when restocked', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), x = await make({ qty: 3, min: 2 }), a = (await c('state')).state.items.filter(i => i.min !== null && i.qty !== null && i.qty <= i.min).length, low = n => expect(p.locator('.stat').nth(3).locator('b')).toHaveText(String(n)); await low(a);
  let d = await openItem(p, x); await expect(d.getByText('Running low')).toHaveCount(0); await d.getByRole('button', { name: 'One less' }).click(); await expect(d.getByText('Running low')).toBeVisible(); await close(d); await go(p, 'home'); await low(a + 1);
  await p.locator('.stat').nth(3).click(); await expect(p.locator('table.stock').getByText(x.item)).toBeVisible(); d = await openItem(p, x); await d.locator('.stepper input').fill('9'); await d.locator('.stepper input').press('Enter'); await expect(d.getByText('Running low')).toHaveCount(0); await close(d); await go(p, 'home'); await low(a);
});
test('move and rename take the whole box and its pictures', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), a = await make({ loc: 'D1L' }), b = await make({ box: a.box, loc: 'D1L' }), other = await make(); await c('photos/add', { boxes: [a.box], data: (await drawn(p)).buffer.toString('base64') });
  let d = await openItem(p, a); await d.getByRole('button', { name: 'Move box' }).click(); await expect(top(p)).toContainText('2 items'); await top(p).getByLabel('New place').selectOption('D5L'); await top(p).getByRole('button', { name: 'Move' }).click(); await toast(p, 'Moved to D5L');
  expect([(await now(a.id)).loc, (await now(b.id)).loc]).toEqual(['D5L', 'D5L']); await expect(d.locator('.where')).toContainText('D5L');
  await d.getByRole('button', { name: 'Rename box' }).click(); await top(p).getByLabel('New box ID').fill(other.box); await top(p).getByRole('button', { name: 'Rename' }).click(); await toast(p, 'already a box called'); expect((await now(a.id)).box).toBe(a.box);
  await top(p).getByLabel('New box ID').fill('E2E-RENAMED'); await top(p).getByRole('button', { name: 'Rename' }).click(); await toast(p, 'Box renamed'); const s = (await c('state')).state;
  expect(s.items.filter(x => x.box === 'E2E-RENAMED').length).toBe(2); expect(s.items.some(x => x.box === a.box)).toBe(false); expect(s.photos.filter(q => q.boxes.includes('E2E-RENAMED')).length).toBe(1); expect(s.photos.some(q => q.boxes.includes(a.box))).toBe(false); await expect(d.locator('.shot img')).toBeVisible();
  await everywhere(p, await now(a.id), { verb: 'added' }); await everywhere(p, await now(b.id)); await go(p, 'activity'); await expect(p.locator('.feed li').filter({ hasText: 'renamed box' }).filter({ hasText: 'E2E-RENAMED' })).toBeVisible(); await expect(p.locator('.feed li').filter({ hasText: 'moved box' }).filter({ hasText: 'D1L to D5L' })).toBeVisible();
});
test('bin: remove, restore complete, delete for good; admin only', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), e = await enter(browser, app, elliot), x = await make({ qty: 6, min: 1, note: 'keep me', cat: (await state(p)).settings.categories[0] });
  await openItem(p, x).then(d => d.getByRole('button', { name: 'Remove', exact: true }).click()); await top(p).getByRole('button', { name: 'Cancel' }).click(); expect(await now(x.id)).toBeTruthy();
  await p.getByRole('button', { name: 'Remove', exact: true }).click(); await top(p).getByRole('button', { name: 'Remove', exact: true }).click(); await expect(p.locator('dialog')).toHaveCount(0); await everywhere(p, x, { gone: true, verb: 'removed' });
  await expect(e.getByRole('button', { name: 'Settings' })).toHaveCount(0); await go(e, 'setup'); await expect(e.getByRole('heading', { name: 'Bin' })).toHaveCount(0); expect((await state(e)).bin).toEqual([]);
  await go(p, 'setup'); const row = p.locator('.line').filter({ hasText: x.item }); await row.getByRole('button', { name: 'Restore' }).click(); await toast(p, 'Restored'); const back = await now(x.id); for (const k of ['item', 'box', 'loc', 'cat', 'note', 'qty', 'min', 'status', 'photo']) expect(back[k], k).toEqual(x[k]); await everywhere(p, back, { verb: 'restored' });
  await c('items/delete', { id: x.id }); await refresh(p); await go(p, 'setup'); await row.getByRole('button', { name: /for good/ }).click(); await top(p).getByRole('button', { name: 'Delete for good' }).click(); await expect(row).toHaveCount(0); expect((await c('items/restore', { id: x.id })).status).toBe(404); await everywhere(p, x, { gone: true, verb: 'deleted for good' });
});
test('a label flag stays through a count and goes with the button', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), x = await make({ status: 'Check label' }), d = await openItem(p, x); await d.locator('.stepper input').fill('8'); await d.locator('.stepper input').press('Enter'); await expect.poll(async () => (await now(x.id)).qty).toBe(8); expect((await now(x.id)).status).toBe('Check label'); await expect(d.locator('.status')).toHaveText('Check label');
  await everywhere(p, await now(x.id), { verb: 'counted' }); await openItem(p, x); await d.getByRole('button', { name: 'Label is fixed' }).click(); await toast(p, 'Label sorted'); expect((await now(x.id)).status).toBe('Counted');
  const y = await make({ status: 'Check label' }); await refresh(p); await close(d); await openItem(p, y); await d.getByRole('button', { name: 'Label is fixed' }).click(); await expect(d.locator('.status')).toHaveText('To count');
});
test('a second person verifies', async ({ browser }) => {
  const e = await enter(browser, app, elliot), p = await enter(browser, app, cecilia), x = await make(); await refresh(e); const d = await openItem(e, x); await d.locator('.stepper input').fill('4'); await d.locator('.stepper input').press('Enter'); await expect(d.locator('.status')).toHaveText('Counted'); await expect(d.getByRole('button', { name: 'Verify' })).toHaveCount(0);
  await d.getByRole('button', { name: 'Edit', exact: true }).click(); await top(e).getByLabel('Status').selectOption('Verified'); await top(e).getByRole('button', { name: 'Save' }).click(); await toast(e, 'A second person needs to verify'); expect((await now(x.id)).status).toBe('Counted');
  await refresh(p); const q = await openItem(p, x); await q.getByRole('button', { name: 'Verify' }).click(); await expect(q.locator('.status')).toHaveText('Verified'); await everywhere(p, await now(x.id), { verb: 'verified' });
  // Un-counting and counting again must not open a way round.
  const y = await make(), el = await direct(app.url).login(elliot); await el('items/count', { id: y.id, qty: 3 }); await el('items/count', { id: y.id, status: 'To count' }); expect((await el('items/count', { id: y.id, status: 'Verified' })).status).toBe(400);
  await el('items/count', { id: y.id, qty: 5, status: 'Verified' }); expect.soft((await now(y.id)).status, 'counts and verifies in one go').not.toBe('Verified');
});
test('filters work alone and together, in both views', async ({ browser }) => {
  await make({ qty: 1, min: 3 }); const p = await enter(browser, app, cecilia), s = await state(p); await go(p, 'stock'); const has = (await state(p)).photos.flatMap(q => q.boxes), wallOf = x => (x.loc.startsWith('Locker') ? 'Locker' : x.loc[0]);
  const sel = { Wall: 'wall', Category: 'cat', Status: 'status', More: 'only' }, fits = (x, f) => (!f.Wall || wallOf(x) === f.Wall) && (!f.Category || (f.Category === '-' ? !x.cat : x.cat === f.Category)) && (!f.Status || x.status === f.Status) && (!f.More || (f.More === 'low' ? x.min != null && x.qty !== null && x.qty <= x.min : !x.photo && !has.includes(x.box)));
  const check = async f => { for (const k of Object.keys(sel)) await p.getByLabel(k, { exact: true }).selectOption(f[k] || ''); const want = s.items.filter(x => fits(x, f)).map(x => x.item).sort(); await p.getByRole('button', { name: 'List', exact: true }).click(); await expect.soft(p.locator('table.stock tbody tr'), JSON.stringify(f)).toHaveCount(want.length); expect.soft((await p.locator('table.stock .link').allTextContents()).sort()).toEqual(want); await p.getByRole('button', { name: 'Pictures', exact: true }).click(); expect.soft((await p.locator('.tile > b').allTextContents()).sort()).toEqual(want); };
  for (const Wall of ['A', 'B', 'C', 'D', 'Locker']) await check({ Wall }); for (const Category of uniq([...s.settings.categories, '-'])) await check({ Category }); for (const Status of ['To count', 'Counted', 'Verified', 'Check label']) await check({ Status }); for (const More of ['low', 'nopic']) await check({ More });
  const k = s.items.find(x => x.cat && x.status === 'Check label'); await check({ Wall: wallOf(k), Category: k.cat, Status: k.status }); await check({ Wall: 'D', More: 'nopic' });
  await p.getByRole('button', { name: 'Clear' }).click(); await expect(p.locator('.tile')).toHaveCount(s.items.length); await expect(p.getByRole('button', { name: 'Clear' })).toHaveCount(0);
});
test('difficult text stays plain text everywhere', async ({ browser }) => {
  const p = await enter(browser, app, cecilia); p.on('dialog', () => { throw new Error('script ran'); });
  const words = ['=1+1', '<b>x</b>', 'O\'Brien & "Co"', '🎈🦖 Balloons 👩‍🔬', '<img src=x onerror=alert(1)>', '50% off #1 / two\\three', '@SUM(A1)', 'L' + 'o'.repeat(150) + 'ng'];
  for (const [i, w] of words.entries()) {
    const box = i === 7 ? 'B' + 'x'.repeat(75) : `${w} box`.slice(0, 80), r = await make({ item: w, box, note: w, qty: i }); await refresh(p); await everywhere(p, r, { verb: 'added' });
    const d = await openItem(p, r); await expect(d.locator('h2').first()).toHaveText(w); await expect(d.locator('dd').filter({ hasText: w }).first()).toBeVisible(); expect.soft(await d.evaluate(e => [e, ...e.querySelectorAll('*')].filter(q => q.scrollWidth > q.clientWidth + 1 && q.clientWidth && getComputedStyle(q).display !== 'inline' && !q.closest('.crates,.sr')).map(q => q.tagName + '.' + q.className + ' ' + q.scrollWidth + '>' + q.clientWidth)), 'fits: ' + w.slice(0, 12)).toEqual([]); await close(d);
  }
  const wb = await exported(p), ws = wb.getWorksheet('Master Inventory'); for (const row of sheetRows(wb).filter(q => words.includes(q.item))) for (const col of [3, 4, 8]) { const v = ws.getCell(row.r, col); expect(v.formula, row.item).toBeUndefined(); expect(typeof v.value).toBe('string'); }
});
