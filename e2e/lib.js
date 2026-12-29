// Helpers. Everything runs against a server on this computer with its own throwaway database folder.
import { spawn } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { expect } from '@playwright/test';

export const ROOT = path.resolve(import.meta.dirname, '..'), OUT = path.join(import.meta.dirname, 'out');
export const TEMPLATE = path.join(OUT, 'template');
const real = path.join(ROOT, 'Stockroom starting backup.json');
export const BACKUP = existsSync(real) ? real : path.join(ROOT, 'docs/sample-stockroom.json');
export const backup = JSON.parse(readFileSync(BACKUP, 'utf8'));
export const PHONE = { width: 390, height: 844 };
const presets = (await import('../shared/permissions.js')).PRESETS, preset = n => presets.find(p => p.name === n).perms;
export const WHO = {
  cecilia: { name: 'Cecilia', username: 'cecilia', password: 'e2e-Cecilia-1', side: 'admin' },
  elliot: { name: 'Elliot', username: 'elliot', password: 'e2e-Elliot-1', side: 'team', perms: preset('Stock helper') },
  packers: { name: 'Packers', username: 'packers', password: 'e2e-Packers-1', side: 'team', shared: true, perms: preset('Packer') },
  priya: { name: 'Priya', username: 'priya', password: 'e2e-Priya-1', side: 'team', perms: preset('Look only') },
};

let nextPort = 3100;
export async function startApp({ empty, port = nextPort++, env = {}, dir = path.join(OUT, `app-${port}`), keep } = {}) {
  if (!keep) { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); mkdirSync(dir, { recursive: true }); if (!empty) cpSync(TEMPLATE, dir, { recursive: true }); }
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/DATABASE|POSTGRES|^VERCEL|^SETUP_CODE/i.test(k)));   // never a real database
  const child = spawn(process.execPath, ['server/local.js'], { cwd: ROOT, env: { ...clean, PORT: String(port), APP_ROOT: dir, ...env } });
  let out = '', err = ''; child.stdout.on('data', d => { out += d; }); child.stderr.on('data', d => { err += d; });
  for (let i = 0; !out.includes('running'); i++) { if (child.exitCode !== null || i > 300) throw new Error('Server did not start: ' + err); await new Promise(r => setTimeout(r, 100)); }
  return { url: `http://localhost:${port}`, dir, port, errors: () => err, stop: () => new Promise(r => { child.once('exit', r); child.kill(); }) };
}
// Calls the server directly, the way someone could without the screens.
export function direct(url) {
  let cookie = '';
  const go = async (p, body, headers = {}) => {
    const get = p === 'state' || p === 'status';
    const r = await fetch(`${url}/api/${p}`, { method: get ? 'GET' : 'POST', headers: { cookie, 'x-stockroom': '1', 'content-type': 'application/json', ...headers }, body: get ? undefined : JSON.stringify(body || {}) });
    const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0];
    return { status: r.status, ...(await r.json().catch(() => ({}))) };
  };
  go.file = p => fetch(url + p, { headers: { cookie } });
  go.login = async w => { const r = await go('login', w); expect(r.status, r.error).toBe(200); return go; };
  return go;
}

export const problems = [];   // console errors and crashes seen in any page
const pages = [];
export function watch(page, who = '') {
  pages.push(page);
  page.on('pageerror', e => problems.push(`${who} crash: ${e.message}`));
  // A 4xx is the server refusing something on purpose; the test that caused it checks the message.
  page.on('console', m => { if (m.type() === 'error' && !/status of 4\d\d|ERR_INTERNET_DISCONNECTED|ERR_FAILED/.test(m.text())) problems.push(`${who} console: ${m.text()}`); });
  return page;
}
export async function finish(app) { const seen = problems.splice(0), err = app.errors(); for (const p of pages.splice(0)) await p.context().close().catch(() => {}); await app.stop(); problems.length = 0; expect(seen, 'browser console').toEqual([]); expect(err, 'server output').toBe(''); }

export async function logIn(page, who) {
  await page.getByRole('button', { name: who.side === 'admin' ? 'Admin Manage everything' : 'Team Find and pack' }).click();
  await page.getByLabel('Username').fill(who.username); await page.locator('#password').fill(who.password);
  await page.locator('form button[type=submit]').click();
}
export async function enter(browser, app, who, options = {}) {
  const ctx = await browser.newContext(options), page = watch(await ctx.newPage(), who.name);
  await page.goto(app.url); await logIn(page, who); await expect(page.locator('.frame')).toBeVisible();
  return page;
}
export const state = page => page.evaluate(() => fetch('/api/state').then(r => r.json()).then(r => r.state));
export const api = (page, p, body) => page.evaluate(([p, body]) => fetch('/api/' + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-stockroom': '1' }, body: JSON.stringify(body) }).then(async r => ({ status: r.status, ...(await r.json()) })), [p, body]);
export const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); };
export const refresh = page => page.evaluate(() => dispatchEvent(new Event('focus')));
export const top = page => page.locator('dialog[open]').last();
export async function openItem(page, x) {
  while (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape');
  await refresh(page); await go(page, 'home'); await go(page, 'box/' + encodeURIComponent(x.box)); await expect(page.locator('.pill')).toHaveText('Box ' + x.box);
  await page.locator('table.stock .link').filter({ hasText: new RegExp('^' + x.item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }).first().click();
  const d = page.locator('dialog.side'); await expect(d.locator('h2').first()).toHaveText(x.item.replace(/\s+/g, ' ').trim()); return d;
}
export const toast = (page, text) => expect(page.locator('.toasts p').filter({ hasText: text }).last()).toBeVisible();
export const boxKey = x => x.loc + '|' + x.box;
export const uniq = a => [...new Set(a)];
// A picture drawn on the spot, so no real photo is needed.
export async function drawn(page, { w = 640, h = 480, color = '#c03', type = 'image/png' } = {}) {
  const url = await page.evaluate(([w, h, color, type]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, w, h); return c.toDataURL(type, 0.8); }, [w, h, color, type]);
  return { name: 'picture.' + type.split('/')[1], mimeType: type, buffer: Buffer.from(url.split(',')[1], 'base64') };
}
// The middle colour of what an <img> really shows.
export const shown = (page, loc) => loc.evaluate(async i => { await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 1, 1); return { rgb: [...g.getImageData(0, 0, 1, 1).data].slice(0, 3), w: i.naturalWidth, h: i.naturalHeight }; });
export const near = (a, b) => a.every((v, i) => Math.abs(v - b[i]) < 14);
const { default: ExcelJS } = await import('exceljs');
// Presses the real button and reads the file it downloads.
export async function exported(page) {
  await go(page, 'home'); await page.getByRole('button', { name: /Export sheet/ }).click();
  const [d] = await Promise.all([page.waitForEvent('download', { timeout: 90_000 }), page.getByRole('button', { name: /Download as a spreadsheet/ }).click()]);
  const file = path.join(OUT, 'export.xlsx'); await d.saveAs(file); await toast(page, 'Your sheet is ready');
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(file); return Object.assign(wb, { file });
}
export const cell = c => { const v = c.value; return v == null ? '' : typeof v === 'object' ? (v.richText ? v.richText.map(r => r.text).join('') : v.text ?? v.result ?? '') : v; };
export function sheetRows(wb) {
  const ws = wb.getWorksheet('Master Inventory'), rows = [];
  for (let r = 5; r <= ws.rowCount; r++) if (cell(ws.getCell(r, 4)) !== '') rows.push({ r, wall: cell(ws.getCell(r, 1)), loc: cell(ws.getCell(r, 2)), box: cell(ws.getCell(r, 3)), item: cell(ws.getCell(r, 4)), qty: cell(ws.getCell(r, 5)), cat: cell(ws.getCell(r, 6)), photo: cell(ws.getCell(r, 7)), note: cell(ws.getCell(r, 8)), status: cell(ws.getCell(r, 9)) });
  return rows;
}
// Looks for one item on every screen and in the sheet. gone: it must be on none of them.
export async function everywhere(page, x, { gone, verb } = {}) {
  const name = page.locator('table.stock tbody tr').filter({ has: page.getByRole('button', { name: x.item, exact: true }) }), n = gone ? 0 : 1, wall = x.loc.startsWith('Locker') ? 'Lockers' : 'Wall ' + x.loc[0];
  await page.reload(); await expect(page.locator('.frame')).toBeVisible(); await go(page, 'home'); await go(page, 'stock'); await page.getByLabel('Name, box, shelf or note').fill(x.item); await expect(name, 'Stock').toHaveCount(n);
  if (!gone) { await expect(name.locator('small')).toHaveText(x.box); await expect(name.locator('.tag')).toHaveText(x.loc); await expect(name.locator('.status')).toHaveText(x.status); expect(await name.locator('.num').inputValue()).toBe(String(x.qty ?? '')); await expect(name.locator('.cat')).toHaveText(x.cat || ''); }
  await go(page, 'home'); await page.locator('.room .shelf').filter({ has: page.locator('b', { hasText: new RegExp(`^${x.loc}$`) }) }).click();
  const crate = page.locator('article.crate').filter({ has: page.locator('h3', { hasText: new RegExp('^' + x.box.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$') }) }).filter({ has: page.locator('button span', { hasText: x.item }) }); await expect(crate, 'Shelves').toHaveCount(n);
  await page.locator('#find').fill(x.item); await expect(page.locator('#hits > button:not(.all)').filter({ has: page.locator('b', { hasText: x.item }) }).filter({ hasText: x.box }), 'Search').toHaveCount(n); await page.locator('#find').fill('');
  await go(page, 'labels'); await page.getByRole('button', { name: wall, exact: true }).click(); const label = page.locator('.label').filter({ hasText: x.item }).filter({ hasText: x.box }); await expect(label, 'Labels').toHaveCount(n);
  if (verb) { await go(page, 'activity'); await expect(page.locator('.feed li').filter({ hasText: verb }).filter({ hasText: x.item }).first(), 'Activity').toBeVisible(); }
  const rows = sheetRows(await exported(page)).filter(r => r.item === x.item && r.box === x.box); expect(rows.length, 'sheet').toBe(n);
  if (!gone) expect(rows[0], 'sheet').toMatchObject({ loc: x.loc, box: x.box, item: x.item, qty: x.qty ?? '', cat: x.cat || '', note: x.note || '', status: x.status });
}
