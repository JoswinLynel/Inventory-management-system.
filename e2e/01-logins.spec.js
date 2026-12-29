import { test, expect } from '@playwright/test';
import { BACKUP, WHO, api, backup, boxKey, finish, direct, enter, logIn, startApp, state, toast, uniq, watch } from './lib.js';
const { cecilia, elliot, packers, priya } = WHO;

test.describe.serial('an empty stockroom', () => {
  let app; test.beforeAll(async () => { app = await startApp({ empty: true, port: 3000 }); }); test.afterAll(async () => { await finish(app); });
  test('first setup works once', async ({ browser }) => {
    const late = watch(await (await browser.newContext()).newPage()); await late.goto(app.url); await expect(late.getByRole('heading', { name: 'Set up your stockroom' })).toBeVisible();
    const p = watch(await (await browser.newContext()).newPage()); await p.goto(app.url);
    await expect(p.getByRole('heading', { name: 'Set up your stockroom' })).toBeVisible(); await expect(p.getByLabel('Setup code')).toHaveCount(0);
    await p.getByLabel('Your name').fill('Cecilia'); await p.getByLabel('Username').fill('Cecilia'); await p.locator('#password').fill(cecilia.password);
    await p.getByRole('button', { name: 'Open the stockroom' }).click(); await expect(p.locator('h1')).toContainText('Cecilia'); await expect(p.getByRole('heading', { name: 'Load your stock list' })).toBeVisible();
    await late.getByLabel('Your name').fill('Mallory'); await late.getByLabel('Username').fill('mallory'); await late.locator('#password').fill('whatever-123'); await late.getByRole('button', { name: 'Open the stockroom' }).click();
    await expect(late.getByRole('alert')).toContainText('already set up');
    await late.reload(); await expect(late.getByRole('button', { name: /^Team/ })).toBeVisible(); await expect(late.getByText('Set up your stockroom')).toHaveCount(0);
  });
  test('a backup loads, survives an interruption, and matches the file', async ({ browser }) => {
    const p = await enter(browser, app, cecilia), file = p.locator('input[type=file][accept*=json]');
    await file.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"kind":"nope"}') }); await toast(p, 'not a stockroom backup');
    let n = 0; const half = Math.floor(backup.photos.length / 2);
    await p.route('**/api/load/photo', r => (++n > half ? new Promise(() => {}) : r.continue()));   // hangs halfway
    await file.setInputFiles(BACKUP); await expect(p.getByText(/Loading [1-9]\d*%/)).toBeVisible(); await expect.poll(() => n, { timeout: 60e3 }).toBeGreaterThan(half);
    await p.unroute('**/api/load/photo'); await p.reload();
    await expect(p.getByRole('heading', { name: 'Finish loading your pictures' })).toBeVisible(); const left = (await state(p)).photos.filter(q => q.waiting).length; expect(left).toBeGreaterThan(10); expect(left).toBeLessThan(backup.photos.length); await expect(p.getByText(`${left} pictures still to load`)).toBeVisible();
    await file.setInputFiles(BACKUP); await expect(p.locator('.toasts p').filter({ hasText: 'Everything is loaded' })).toBeVisible({ timeout: 60e3 });
    await expect(p.locator('.stat').first()).toHaveText(`${backup.items.length}items in ${uniq(backup.items.map(boxKey)).length} boxes`);
    const s = await state(p), strip = x => [x.item, x.box, x.loc, x.cat || '', x.note || '', x.qty ?? null, x.min ?? null, x.status, x.photo ?? null];
    expect(s.items.map(strip)).toEqual(backup.items.map(strip)); expect(s.photos.length).toBe(backup.photos.length); expect(s.photos.some(q => q.waiting)).toBe(false);
    const c = await direct(app.url).login(cecilia);
    for (const q of backup.photos) expect(Buffer.from(await (await c.file(`/api/photos/${q.id}/file`)).arrayBuffer()).equals(Buffer.from(backup.pictures[q.id].split(',')[1], 'base64')), q.id).toBe(true);
    expect((await c('load/begin', { items: backup.items, photos: backup.photos })).status).toBe(409);
  });
});

test('a setup code is asked for and checked', async ({ browser }) => {
  const app = await startApp({ empty: true, env: { SETUP_CODE: 'open-sesame' } }), p = watch(await browser.newPage()); await p.goto(app.url);
  await p.getByLabel('Setup code').fill('wrong'); await p.getByLabel('Your name').fill('Cecilia'); await p.getByLabel('Username').fill('cecilia'); await p.locator('#password').fill(cecilia.password);
  await p.getByRole('button', { name: 'Open the stockroom' }).click(); await expect(p.getByRole('alert')).toHaveText('That setup code is not right.');
  await p.getByLabel('Setup code').fill('open-sesame'); await p.getByRole('button', { name: 'Open the stockroom' }).click(); await expect(p.locator('.frame')).toBeVisible();
  await finish(app);
});

test.describe('logging in', () => {
  let app; test.beforeAll(async () => { app = await startApp(); }); test.afterAll(async () => { await finish(app); });
  test('greeting follows the clock and uses the name', async ({ browser }) => {
    const p = await enter(browser, app, elliot);
    for (const [t, words] of [['04:59', 'Hello'], ['05:00', 'Good morning'], ['11:59', 'Good morning'], ['12:00', 'Good afternoon'], ['16:59', 'Good afternoon'], ['17:00', 'Good evening'], ['21:59', 'Good evening'], ['22:00', 'Hello'], ['00:30', 'Hello']]) {
      await p.clock.setFixedTime(new Date(`2026-12-29T${t}:00Z`)); await p.reload(); await expect.soft(p.locator('h1'), t).toHaveText(`${words}, Elliot`);
    }
  });
  test('each side takes only its own logins; mistakes are explained', async ({ browser }) => {
    const p = watch(await browser.newPage()); await p.goto(app.url); const says = t => expect(p.getByRole('alert')).toContainText(t);
    await logIn(p, { ...elliot, side: 'admin' }); await says('This is a team login. Choose Team');
    await logIn(p, { ...cecilia, side: 'team' }); await says('This is an admin login. Choose Admin');
    await logIn(p, { ...elliot, password: 'nope-nope' }); await says('username or password is not right');
    await logIn(p, { ...elliot, username: 'nobody' }); await says('username or password is not right');
    await logIn(p, { ...elliot, password: elliot.password.toUpperCase() }); await says('username or password is not right');
    let sent = 0; p.on('request', r => { if (r.url().includes('/api/login')) sent++; });
    await logIn(p, { ...elliot, username: '' }); expect(await p.getByLabel('Username').evaluate(e => e.validationMessage)).not.toBe('');
    await logIn(p, { ...elliot, password: '' }); expect(await p.locator('#password').evaluate(e => e.validationMessage)).not.toBe(''); expect(sent).toBe(0);
    await p.locator('#password').fill('abc'); await p.getByRole('button', { name: 'Show password' }).click(); await expect(p.locator('#password')).toHaveAttribute('type', 'text');
    await logIn(p, { ...elliot, username: 'ELLIOT' }); await expect(p.locator('.frame')).toBeVisible();
  });
  test('refresh keeps you in; after logging out, Back shows nothing', async ({ browser }) => {
    const p = await enter(browser, app, elliot), s = await state(p); await p.getByRole('button', { name: 'Stock', exact: true }).first().click(); await p.reload(); await expect(p.locator('table.stock')).toBeVisible();
    await p.getByRole('button', { name: 'Log out' }).click(); await expect(p.locator('#password')).toBeVisible();
    for (let i = 0; i < 3; i++) { await p.goBack().catch(() => {}); if (!p.url().startsWith(app.url)) break; await expect(p.getByText(s.items[0].item, { exact: true })).toHaveCount(0); await expect(p.locator('.frame')).toHaveCount(0); }
    await p.goto(app.url); await expect(p.locator('#password')).toBeVisible();
  });
  test('a new password logs out the other devices; a shared login cannot change it', async ({ browser }) => {
    const a = await enter(browser, app, priya), b = await enter(browser, app, priya);
    await a.getByRole('button', { name: 'Change password' }).click(); await a.getByLabel('Current password').fill('wrong-one'); await a.getByLabel('New password').fill('e2e-Priya-2'); await a.getByRole('button', { name: 'Save password' }).click(); await toast(a, 'current password is not right');
    await a.getByLabel('Current password').fill(priya.password); await a.getByRole('button', { name: 'Save password' }).click(); await toast(a, 'Password changed');
    await b.evaluate(() => dispatchEvent(new Event('focus'))); await expect(b.locator('#password')).toBeVisible(); await expect(a.locator('.frame')).toBeVisible();
    await logIn(b, priya); await expect(b.getByRole('alert')).toContainText('not right'); await logIn(b, { ...priya, password: 'e2e-Priya-2' }); await expect(b.locator('.frame')).toBeVisible();
    const s = await enter(browser, app, packers); await expect(s.getByRole('button', { name: 'Change password' })).toHaveCount(0); await expect(s.getByText('Shared team login')).toBeVisible();
    expect((await api(s, 'me/password', { old: packers.password, next: 'e2e-Packers-2' })).status).toBe(403);
  });
  test('five wrong tries lock that username for five minutes', async ({ browser }) => {
    const p = watch(await browser.newPage()); await p.goto(app.url);
    for (let i = 0; i < 5; i++) { await logIn(p, { ...elliot, password: 'wrong-' + i }); await expect(p.getByRole('alert')).toContainText('not right'); await expect(p.locator('form button[type=submit]')).toBeEnabled(); }
    await logIn(p, elliot); await expect(p.getByRole('alert')).toContainText('Too many tries. Please wait 5 min');
    await logIn(p, cecilia); await expect(p.locator('.frame')).toBeVisible();   // others are not held up
  });
});
