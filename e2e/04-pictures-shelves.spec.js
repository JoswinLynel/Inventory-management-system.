import { test, expect } from '@playwright/test';
import { WHO, api, direct, drawn, enter, exported, finish, go, near, openItem, refresh, shown, startApp, state, toast, top, uniq } from './lib.js';
const { cecilia, elliot, priya } = WHO;
let app, c; test.beforeAll(async () => { app = await startApp(); c = await direct(app.url).login(cecilia); }); test.afterAll(async () => { await finish(app); });
const make = async (x = {}) => { const r = await c('items/save', { item: 'E2E ' + Math.random().toString(36).slice(2, 8), box: 'E2E-' + Math.random().toString(36).slice(2, 6), loc: 'D4L', ...x }); return r.state.items.find(i => i.id === r.id); };
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const RED = [204, 0, 0], GREEN = [0, 170, 0], BLUE = [0, 0, 204];
const colour = async (p, img, want, what) => { await expect.poll(async () => near((await shown(p, img)).rgb, want), { message: what }).toBe(true); };
const pick = (scope, name, file) => scope.locator('label.btn', { hasText: name }).locator('input[type=file]').setInputFiles(file);

test('second picture, flipping, enlarging and Make main', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), x = await make(), d = await openItem(p, x), img = d.locator('.shot img').first(); await expect(d.getByText('No picture yet')).toBeVisible();
  await pick(d, 'Add picture', await drawn(p, { color: '#c00' })); await toast(p, 'Picture added'); await colour(p, img, RED); await expect(d.locator('.flip')).toHaveCount(0);
  await pick(d, 'Add picture', await drawn(p, { color: '#0a0' })); await expect(d.locator('.flip')).toContainText('of 2'); await colour(p, img, GREEN, 'the new picture leads');
  await d.getByRole('button', { name: 'Next picture' }).click(); await colour(p, img, RED); await d.getByRole('button', { name: 'Previous picture' }).click(); await colour(p, img, GREEN); await d.getByRole('button', { name: 'Next picture' }).click();
  await img.click(); await expect(p.locator('dialog.wide img.big')).toBeVisible(); await colour(p, p.locator('img.big'), RED); await p.keyboard.press('Escape'); await expect(p.locator('dialog')).toHaveCount(1);
  await d.getByRole('button', { name: 'Make main' }).click(); await toast(p, 'Main picture set'); await expect(d.locator('.flip')).toContainText('1 of 2'); await colour(p, img, RED); await p.reload(); await openItem(p, x); await colour(p, p.locator('dialog .shot img'), RED);
});
test('a replaced picture shows at once here and on every other item in it', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), a = await make(), b = await make({ box: a.box }), other = await make(); await c('photos/add', { boxes: [a.box, other.box], data: (await drawn(p, { color: '#c00' })).buffer.toString('base64') });
  await p.reload(); for (const x of [b, other]) await colour(p, (await openItem(p, x)).locator('.shot img'), RED); const e = await enter(browser, app, priya); await colour(e, (await openItem(e, other)).locator('.shot img'), RED);
  const d = await openItem(p, a); await colour(p, d.locator('.shot img'), RED); await pick(d, 'Replace', await drawn(p, { color: '#00c' })); await toast(p, 'Picture replaced'); await colour(p, d.locator('.shot img'), BLUE);
  for (const x of [b, other]) await colour(p, (await openItem(p, x)).locator('.shot img'), BLUE, 'other items'); await refresh(e); await colour(e, e.locator('dialog .shot img'), BLUE, 'another person');
});
test('a removed picture falls back to another, then to none', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), x = await make(); for (const color of ['#c00', '#00c']) await c('photos/add', { boxes: [x.box], itemId: x.id, data: (await drawn(p, { color })).buffer.toString('base64') });
  await p.reload(); const d = await openItem(p, x), remove = async () => { await d.getByRole('button', { name: 'Remove picture' }).click(); await top(p).getByRole('button', { name: 'Remove picture' }).click(); await toast(p, 'Picture removed'); await expect(p.locator('dialog')).toHaveCount(1); };
  await colour(p, d.locator('.shot img'), BLUE); await remove(); await colour(p, d.locator('.shot img'), RED); await remove(); await expect(d.getByText('No picture yet')).toBeVisible();
});
test('wall and shelf photos can be added and replaced, and go into the sheet', async ({ browser }) => {
  const p = await enter(browser, app, cecilia); await go(p, 'shelves'); await p.getByRole('button', { name: 'Wall D', exact: true }).click(); const wall = p.locator('.wall-pic'), shelf = p.locator('.map > .card').last();
  const before = (await exported(p)).getWorksheet('Wall D').getImages().length; await go(p, 'shelves'); await p.getByRole('button', { name: 'Wall D', exact: true }).click();
  if (await wall.locator('img').count() === 0) { await pick(wall, 'Add picture', await drawn(p, { color: '#c00' })); await colour(p, wall.locator('img'), RED); } await pick(wall, 'New picture', await drawn(p, { color: '#00c' })); await colour(p, wall.locator('img'), BLUE);
  await wall.getByRole('button', { name: 'Enlarge wall photo' }).click(); await expect(p.locator('img.big')).toBeVisible(); await p.keyboard.press('Escape');
  await pick(shelf, 'Add picture', await drawn(p, { color: '#c00' })); await colour(p, shelf.locator('.shelf-shot'), RED); await pick(shelf, 'New picture', await drawn(p, { color: '#0a0' })); await colour(p, shelf.locator('.shelf-shot'), GREEN);
  const s = await state(p); expect(s.photos.filter(q => q.kind === 'wall' && q.ref === 'D').length).toBe(1); expect(s.photos.filter(q => q.kind === 'shelf' && q.ref === 'D1L').length).toBe(1);
  const wb = await exported(p); expect(wb.getWorksheet('Wall D').getImages().length).toBe(before + 2);
  await go(p, 'shelves'); await p.getByRole('button', { name: 'Wall D', exact: true }).click(); for (const [part, kind] of [[wall, 'wall'], [shelf, 'shelf']]) { await part.getByRole('button', { name: 'Remove picture' }).click(); await top(p).getByRole('button', { name: 'Remove picture' }).click(); await expect(p.locator('dialog')).toHaveCount(0); await expect(part.getByRole('button', { name: 'Remove picture' })).toHaveCount(0); expect((await state(p)).photos.some(q => q.kind === kind && ['D', 'D1L'].includes(q.ref))).toBe(false); }
});
test('large, rotated, PNG, WebP and not-a-picture files', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), x = await make(), d = await openItem(p, x), img = d.locator('.shot img');
  await pick(d, 'Add picture', await drawn(p, { w: 9000, h: 6000, color: '#0a0', type: 'image/jpeg' })); await toast(p, 'Picture added'); await colour(p, img, GREEN); expect(await shown(p, img)).toMatchObject({ w: 1600, h: 1067 });
  // A phone photo held sideways: 400x300 with an EXIF note saying "turn me".
  const j = (await drawn(p, { w: 400, h: 300, color: '#00c', type: 'image/jpeg' })).buffer, exif = Buffer.from('ffe1002245786966000049492a000800000001001201030001000000060000000000000000', 'hex'); exif.writeUInt16BE(exif.length - 2, 2);
  await pick(d, 'Replace', { name: 'phone.jpg', mimeType: 'image/jpeg', buffer: Buffer.concat([j.subarray(0, 2), exif, j.subarray(2)]) }); await colour(p, img, BLUE); expect(await shown(p, img)).toMatchObject({ w: 300, h: 400 });
  await pick(d, 'Replace', await drawn(p, { color: '#c00', type: 'image/png' })); await colour(p, img, RED); await pick(d, 'Replace', await drawn(p, { color: '#0a0', type: 'image/webp' })); await colour(p, img, GREEN);
  await pick(d, 'Replace', { name: 'notes.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') }); await toast(p, "can't be opened here"); await colour(p, img, GREEN);
  expect((await api(p, 'photos/add', { boxes: [x.box], data: Buffer.from('<svg onload=alert(1)>').toString('base64') })).status).toBe(400);
});
test('picture details: caption and boxes can be edited and show everywhere', async ({ browser }) => {
  const [a, b] = [await make(), await make()], pic = await c('photos/add', { boxes: [a.box], data: PNG }), photo = async () => (await c('state')).state.photos.find(q => q.id === pic.id), of = async x => (await c('state')).state.items.find(i => i.id === x.id).photo;
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const p = await enter(browser, app, cecilia); await p.setViewportSize(viewport); const d = await openItem(p, a); await d.getByRole('button', { name: 'Edit details' }).click(); const f = top(p), box = f.getByLabel('Add a box');
    await f.getByLabel('Caption').fill('Lid off ' + viewport.width); await box.fill('no such box'); await box.press('Enter'); await toast(p, 'There is no box called'); await expect(f.getByRole('button', { name: 'Save' })).toBeDisabled(); await box.fill(b.box); await box.press('Enter');
    expect(await f.evaluate(e => e.scrollWidth <= e.clientWidth + 1), 'fits').toBe(true); await f.screenshot({ path: `out/shots/picture-details-${viewport.width}.png` });
    await f.getByRole('button', { name: 'Save' }).click(); await toast(p, 'Picture details saved'); expect(await photo()).toMatchObject({ caption: 'Lid off ' + viewport.width, boxes: [a.box, b.box] }); expect(await of(b)).toBe(pic.id);
    await d.locator('.shot').click(); await expect(top(p).getByText('Lid off ' + viewport.width)).toBeVisible(); await top(p).getByRole('button', { name: 'Close' }).click();
    await d.getByRole('button', { name: 'Edit details' }).click(); await top(p).getByRole('button', { name: b.box + ' is not in this picture' }).click(); await top(p).getByRole('button', { name: 'Save' }).click(); await expect(p.locator('dialog')).toHaveCount(1); expect((await photo()).boxes).toEqual([a.box]); expect(await of(b)).toBe(null); expect(await of(a)).toBe(pic.id);
  }
});
test('every place lists exactly what is stored there, and starts a new item there', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), s = await state(p); await go(p, 'shelves'); let seen = 0;
  for (const w of ['Wall A', 'Wall B', 'Wall C', 'Wall D', 'Lockers']) {
    await p.getByRole('button', { name: w, exact: true }).click(); const codes = await p.locator('.map .rack .shelf b').allInnerTexts();
    for (const code of codes) {
      await p.locator('.map .rack .shelf').filter({ has: p.locator('b', { hasText: new RegExp(`^${code}$`) }) }).click(); await expect(p.locator('.map .rack .shelf.mark b')).toHaveText(code); const here = s.items.filter(x => x.loc === code), show = {};
      for (const a of await p.locator('article.crate').all()) show[await a.locator('h3').innerText()] = (await a.locator('button > span:first-child').allTextContents()).sort();
      expect.soft(show, code).toEqual(Object.fromEntries(uniq(here.map(x => x.box)).map(b => [b, here.filter(x => x.box === b).map(x => x.item).sort()]))); seen += Object.values(show).flat().length;
      await p.getByRole('button', { name: 'Add item here' }).click(); await expect(top(p).getByLabel('Place')).toHaveValue(code); await p.keyboard.press('Escape'); await expect(p.locator('dialog')).toHaveCount(0);
      if (here.length) { await p.locator('article.crate button').first().click(); await expect(p.locator('dialog .where .shelf.mark b')).toHaveText(code); await p.keyboard.press('Escape'); await expect(p.locator('dialog')).toHaveCount(0); }
    }
  }
  expect(seen).toBe(s.items.length);
});
