import { test, expect } from '@playwright/test';
import { WHO, api, boxKey, finish, direct, enter, go, openItem, startApp, state, toast, top, uniq } from './lib.js';
const { cecilia, elliot, priya } = WHO;
let app; test.beforeAll(async () => { app = await startApp(); }); test.afterAll(async () => { await finish(app); });

const low = x => x.min != null && x.qty !== null && x.qty <= x.min;
const sums = s => ({ items: s.items.length, boxes: uniq(s.items.map(boxKey)).length, todo: s.items.filter(x => x.qty === null).length, look: s.items.filter(x => x.status === 'Check label').length, low: s.items.filter(low).length, open: s.problems.filter(p => !p.done).length });
const stats = async p => { const t = await p.locator('.stat').allInnerTexts(), n = i => t[i].match(/\d+/g).map(Number); return { items: n(0)[0], boxes: n(0)[1], pct: n(1)[0], todo: n(1)[1], look: n(2)[0], low: n(3)[0], open: n(4)[0] }; };
const same = async p => { const s = await state(p), e = sums(s); await expect.poll(() => stats(p)).toEqual({ ...e, pct: Math.round(100 * (e.items - e.todo) / (e.items || 1)) }); return e; };
// What a filtered Stock page says it shows, and what it really lists.
const listed = async p => { const rows = await p.locator('table.stock tbody tr').count(), said = Number((await p.locator('.page-head p').innerText()).match(/\d+/)[0]); expect(said).toBe(rows); return rows; };

test('every number is right and opens a page with the same count', async ({ browser }) => {
  const seed = await direct(app.url).login(cecilia), s0 = (await seed('state')).state;
  for (const [i, x] of s0.items.filter(x => x.status === 'To count').slice(0, 6).entries()) await seed('items/save', { id: x.id, qty: i, min: 3 });
  await seed('problems/add', { type: 'missing', itemId: s0.items[0].id });
  const p = await enter(browser, app, cecilia), e = await same(p); expect(e.low).toBe(4); expect(e.open).toBe(1);
  const stat = i => p.locator('.stat').nth(i);
  await stat(0).click(); expect(await listed(p)).toBe(e.items); await go(p, 'home');
  await stat(1).click(); await expect(p.locator('h1')).toHaveText('Count'); const left = await p.locator('.tabs i').allInnerTexts(); expect(left.reduce((a, b) => a + Number(b), 0)).toBe(e.todo); await go(p, 'home');
  await stat(2).click(); expect(await listed(p)).toBe(e.look); await go(p, 'home');
  await stat(3).click(); expect(await listed(p)).toBe(e.low); await go(p, 'home');
  await stat(4).click(); await expect(p.locator('.problem')).toHaveCount(e.open); await go(p, 'home');
  for (let i = 0, n = await p.locator('.cats button').count(); i < n; i++) { const b = p.locator('.cats button').nth(i), want = Number(await b.locator('b').innerText()), name = await b.locator('span').innerText(); await b.click(); expect.soft(await listed(p), name).toBe(want); await go(p, 'home'); }
  await p.getByRole('button', { name: 'All lists' }).click(); await expect(p.locator('h1')).toHaveText('Packing'); await go(p, 'home');
  await p.getByRole('button', { name: 'All activity' }).click(); await expect(p.locator('h1')).toHaveText('Activity');
});
test('a look-only login: the numbers open pages with the same count too', async ({ browser }) => {
  const p = await enter(browser, app, priya), e = await same(p); await expect(p.getByText("Who's been in")).toHaveCount(0);
  for (const [i, k] of [[0, 'items'], [1, 'todo'], [2, 'look'], [3, 'low']]) { await p.locator('.stat').nth(i).click(); expect.soft(await listed(p), k).toBe(e[k]); await go(p, 'home'); }
  await p.getByRole('button', { name: /^All \d+/ }).click(); expect(await listed(p)).toBe(e.look);
});
test('each shelf shows one crate per box, amber where a label needs a check, and opens the right shelf', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), s = await state(p), places = uniq([...await p.locator('.room .shelf b').allInnerTexts()]);
  for (const x of s.items) expect(places).toContain(x.loc);
  for (const code of places) {
    const here = s.items.filter(x => x.loc === code), boxes = uniq(here.map(x => x.box)), amber = uniq(here.filter(x => x.status === 'Check label').map(x => x.box)), shelf = p.locator('.room .shelf').filter({ has: p.locator('b', { hasText: new RegExp(`^${code}$`) }) });
    expect.soft(await shelf.locator('.crates i').count(), code + ' crates').toBe(boxes.length); expect.soft(await shelf.locator('.crates i.look').count(), code + ' amber').toBe(amber.length);
    await shelf.click(); await expect(p.locator('.map .card').last().locator('.tag').first()).toHaveText(code);
    expect.soft(await p.locator('.crate h3').allInnerTexts(), code).toEqual(expect.arrayContaining(boxes)); expect.soft(await p.locator('article.crate').count(), code + ' boxes').toBe(boxes.length); expect.soft(await p.locator('.crate div > button').count(), code + ' items').toBe(here.length);
    await go(p, 'home');
  }
});
test('next to pack is in date order with progress; people and activity show', async ({ browser }) => {
  const c = await direct(app.url).login(cecilia), s = (await c('state')).state, line = i => ({ itemId: s.items[i].id, need: 1 });
  await c('lists/save', { title: 'Later', date: '2027-03-01', lines: [line(0)] }); await c('lists/save', { title: 'No date', lines: [line(1)] }); const r = await c('lists/save', { title: 'Sooner', date: '2027-02-01', lines: [line(2), line(3), line(4)] });
  await c('lists/tick', { id: r.id, line: r.state.lists.find(l => l.id === r.id).lines[0].id, packed: true });
  const e = await enter(browser, app, elliot), p = await enter(browser, app, cecilia), card = p.locator('.card', { hasText: 'Next to pack' });
  expect(await card.locator('.line b').allInnerTexts()).toEqual(['Sooner', 'Later', 'No date']); await expect(card.locator('.line').first()).toContainText('1 of 3');
  const who = p.locator('.card', { hasText: "Who's been in" }); await expect(who.locator('.online')).toContainText('Elliot'); await expect(who.locator('.feed li').filter({ hasText: 'Elliot logged in' })).toBeVisible(); await expect(e.getByText("Who's been in")).toHaveCount(0);
  await card.locator('.line').first().click(); await expect(p.locator('h1')).toHaveText('Sooner');
});
test('numbers follow every change without a refresh', async ({ browser }) => {
  const p = await enter(browser, app, cecilia), a = await same(p), one = (await state(p)).items.find(x => x.qty === null && x.status === 'To count');
  await p.getByRole('button', { name: 'Add item' }).click(); await top(p).getByLabel('Item', { exact: true }).fill('E2E whistle'); await top(p).getByLabel('Box ID').fill('E2E-BOX'); await top(p).getByLabel('Place').selectOption('D5R'); await top(p).getByLabel('Quantity').fill('2'); await top(p).getByLabel('Low-stock level').fill('2');
  await top(p).getByRole('button', { name: 'Add item' }).click(); await expect(p.locator('dialog.side h2').first()).toHaveText('E2E whistle'); let b = await same(p); expect(b).toMatchObject({ items: a.items + 1, boxes: a.boxes + 1, low: a.low + 1, todo: a.todo });
  await p.getByRole('button', { name: 'Report a problem' }).click(); await top(p).getByRole('radio', { name: 'Damaged' }).click(); await top(p).getByRole('button', { name: 'Send' }).click(); await toast(p, 'Reported'); await expect(p.locator('dialog')).toHaveCount(1); b = await same(p); expect(b.open).toBe(a.open + 1);
  await p.getByRole('button', { name: 'Remove', exact: true }).click(); await top(p).getByRole('button', { name: 'Remove', exact: true }).click(); await expect(p.locator('dialog')).toHaveCount(0); b = await same(p); expect(b.items).toBe(a.items);
  const d = await openItem(p, one); await d.getByRole('button', { name: 'One more' }).click(); await expect(d.locator('.stepper input')).toHaveValue('1'); await d.getByRole('button', { name: 'Close' }).click(); await go(p, 'home'); b = await same(p); expect(b.todo).toBe(a.todo - 1);
  await p.getByRole('button', { name: 'All lists' }).click(); await p.getByRole('button', { name: 'New list' }).click(); await top(p).getByLabel('Name').fill('E2E party'); await top(p).getByLabel('Date').fill('2026-12-30'); await top(p).getByRole('button', { name: 'Save' }).click(); await toast(p, 'List saved'); await go(p, 'home'); await expect(p.locator('.card', { hasText: 'Next to pack' }).locator('.line').first()).toContainText('E2E party');
});
test('search: names first, typos forgiven, every kind of clue works', async ({ browser }) => {
  const p = await enter(browser, app, priya), s = await state(p), box = p.locator('#find'), hits = p.locator('#hits > button:not(.all)');
  const names = uniq(s.items.map(x => x.item));
  for (const n of names) { await box.fill(n); expect.soft((await hits.first().locator('b').innerText()).trim().toLowerCase(), 'exact name first').toBe(n.replace(/\s+/g, ' ').trim().toLowerCase()); }
  await box.fill('gogles'); await expect(hits.first().locator('b')).toContainText(/goggles/i);
  await box.fill('goggl'); await expect(hits.first().locator('b')).toContainText(/goggles/i);
  for (const x of [s.items[0], s.items[Math.floor(s.items.length / 2)], s.items.at(-1)]) { await box.fill(x.box); await p.getByRole('button', { name: 'See all results' }).click(); await expect(p.locator('table.stock small').filter({ hasText: x.box }).first()).toBeVisible(); }
  const code = s.items[0].loc; await box.fill(code); await expect(hits.first().locator('.tag')).toHaveText(code);
  const cat = s.items.find(x => x.cat).cat; await box.fill(cat); await p.getByRole('button', { name: 'See all results' }).click(); await expect.poll(() => listed(p)).toBeGreaterThanOrEqual(s.items.filter(x => x.cat === cat).length);
  const noted = s.items.find(x => x.note && /[a-z]{6}/i.test(x.note)); await box.fill(noted.note.match(/[a-z]{6,}/i)[0]); await p.getByRole('button', { name: 'See all results' }).click(); await expect(p.locator('table.stock .link').filter({ hasText: noted.item }).first()).toBeVisible();
  await box.fill('zzqqxx'); await expect(p.locator('#hits')).toContainText('Nothing called "zzqqxx"'); await expect(hits).toHaveCount(0);
});
test('search works from the keyboard', async ({ browser }) => {
  const p = await enter(browser, app, priya), box = p.locator('#find'), hits = p.locator('#hits > button:not(.all)');
  await p.locator('main').focus(); await p.keyboard.press('/'); await expect(box).toBeFocused(); await expect(box).toHaveValue('');
  await box.fill('ma'); const second = await hits.nth(1).locator('b').innerText(); await p.keyboard.press('ArrowDown'); await expect(hits.nth(1)).toHaveClass(/at/); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowUp'); await p.keyboard.press('Enter');
  await expect(p.locator('dialog.side h2').first()).toHaveText(second); await p.keyboard.press('Escape'); await expect(p.locator('dialog')).toHaveCount(0);
  await box.fill('ma'); await p.keyboard.press('Escape'); await expect(p.locator('#hits')).toHaveCount(0);
  await box.fill('box'); await p.getByRole('button', { name: 'See all results' }).click(); await expect(p.getByLabel('Name, box, shelf or note')).toHaveValue('box'); await expect(p.locator('h1')).toHaveText('Stock');
});
