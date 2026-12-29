// Builds the stock workbook from live data, in the same layout as "Stock Catalogue - Walls A-D.xlsx".
import { allLocations, wallLocations } from '../shared/places.js';
import { STATUSES } from '../shared/permissions.js';

const NAVY = 'FF1F3864', RED = 'FFC00000', GREY = 'FF595959';
const F = (o = {}) => ({ name: 'Arial', size: o.size || 10, bold: !!o.bold, italic: !!o.italic, underline: o.underline, color: { argb: o.color || 'FF000000' } });
const fill = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const side = { style: 'thin', color: { argb: 'FFBFBFBF' } }, BOX = { left: side, right: side, top: side, bottom: side };
const CENTER = { horizontal: 'center', vertical: 'middle', wrapText: true };
const WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'];
const colName = i => String.fromCharCode(64 + i);

// picture(photo, maxW, maxH, resize) -> { base64, w, h } or null
export async function buildWorkbook(ExcelJS, { settings, items, photos }, picture, progress = () => {}) {
  const wb = new ExcelJS.Workbook();
  wb.creator = settings.company; wb.created = new Date(); wb.calcProperties.fullCalcOnLoad = true;
  const walls = settings.walls, locs = allLocations(settings), order = new Map(locs.map((l, i) => [l.code, i]));
  const rows = [...items].sort((a, b) => order.get(a.loc) - order.get(b.loc) || a.createdAt - b.createdAt);
  const pics = photos.filter(p => p.kind === 'box').sort((a, b) => a.n - b.n), picRow = new Map(pics.map((p, i) => [p.id, 5 + i]));
  const wallPic = c => photos.find(p => p.kind === 'wall' && p.ref === c), shelfPic = c => photos.find(p => p.kind === 'shelf' && p.ref === c);
  const wallOf = loc => (loc.startsWith('Locker') ? 'Locker' : loc[0]);

  const guide = wb.addWorksheet('Guide', { views: [{ showGridLines: false }] });
  const wallSheets = walls.map(w => wb.addWorksheet(`Wall ${w.code}`, { views: [{ showGridLines: false }] }));
  const master = wb.addWorksheet('Master Inventory', { views: [{ state: 'frozen', ySplit: 4 }] });
  const box = wb.addWorksheet('Box Photos', { views: [{ state: 'frozen', ySplit: 4, showGridLines: false }] });
  const lists = wb.addWorksheet('Lists', { views: [{ state: 'frozen', ySplit: 1 }] });

  const put = (ws, r, c, value, font, extra = {}) => { const x = ws.getCell(r, c); if (value !== undefined && value !== null && value !== '') x.value = value; x.font = F(font); Object.assign(x, extra); return x; };
  const head = (ws, r, names, centred) => names.forEach((h, i) => h && put(ws, r, i + 1, h, { bold: true, color: 'FFFFFFFF' }, { fill: fill(NAVY), border: BOX, ...(centred ? { alignment: CENTER } : {}) }));
  const widths = (ws, ws_) => ws_.forEach((w, i) => { ws.getColumn(i + 1).width = w; });
  const place = (ws, p, col, row, w, h) => ws.addImage(wb.addImage({ base64: p.base64, extension: 'jpeg' }), { tl: { col, row }, ext: { width: w, height: h }, editAs: 'oneCell' });

  // ---- Lists ----
  ['Location code', 'Meaning', 'Category', '', 'Status'].forEach((h, i) => h && put(lists, 1, i + 1, h, { bold: true, color: 'FFFFFFFF' }, { fill: fill(NAVY) }));
  locs.forEach((l, i) => { put(lists, i + 2, 1, l.code); put(lists, i + 2, 2, l.meaning); });
  settings.categories.forEach((c, i) => put(lists, i + 2, 3, c));
  STATUSES.forEach((s, i) => put(lists, i + 2, 5, s));
  put(lists, 1, 7, 'Edit the Category list freely - the dropdowns on Master Inventory read from here.', { italic: true, color: GREY });
  widths(lists, [14, 38, 24, 3, 16, 3, 60]);

  // ---- Master Inventory ----
  const M0 = 5, MN = Math.max(504, M0 + rows.length + 99);
  put(master, 1, 1, 'Master Inventory', { size: 16, bold: true, color: NAVY });
  put(master, 2, 1, 'One row per item per box. Box ID is exactly as written on the box label. Pick the Location (e.g. A4L = wall A, shelf 4, left bay) from the dropdown; the Wall fills itself. Filter or search any column.', { italic: true, color: GREY });
  head(master, 4, ['Wall', 'Location', 'Box ID', 'Item', 'Quantity', 'Category', 'Photo', 'Notes', 'Status'], true);
  master.getRow(4).height = 22; widths(master, [8, 11, 34, 46, 10, 24, 12, 58, 13]);
  for (let r = M0; r <= MN; r++) {
    const x = rows[r - M0];
    const vals = [{ formula: `IF(B${r}="","",IF(LEFT(B${r},6)="Locker","Locker",LEFT(B${r},1)))`, result: x ? wallOf(x.loc) : '' }];
    if (x) vals.push(x.loc, x.box, x.item, x.qty, x.cat, picRow.has(x.photo) ? { text: `Photo #${pics[picRow.get(x.photo) - 5].n}`, hyperlink: `#'Box Photos'!A${picRow.get(x.photo)}` } : '', x.note, x.status);
    for (let c = 1; c <= 9; c++) {
      const link = c === 7 && x && vals[6];
      put(master, r, c, vals[c - 1], link ? { color: 'FF0563C1', underline: true } : c === 1 ? { color: 'FF7F7F7F' } : {},
        { border: BOX, alignment: { vertical: 'top', wrapText: [3, 4, 8].includes(c), ...([1, 2, 5, 9].includes(c) ? { horizontal: 'center' } : {}) } });
    }
    master.getCell(r, 5).numFmt = '#,##0';
  }
  master.autoFilter = `A4:I${MN}`;
  const pickList = f => ({ type: 'list', allowBlank: true, formulae: [f], showErrorMessage: true });
  master.dataValidations.add(`B${M0}:B${MN}`, pickList(`Lists!$A$2:$A$${locs.length + 1}`));
  master.dataValidations.add(`F${M0}:F${MN}`, pickList(`Lists!$C$2:$C$${settings.categories.length + 1}`));
  master.dataValidations.add(`I${M0}:I${MN}`, pickList(`Lists!$E$2:$E$${STATUSES.length + 1}`));
  master.dataValidations.add(`E${M0}:E${MN}`, { type: 'whole', operator: 'greaterThanOrEqual', allowBlank: true, formulae: [0], showErrorMessage: true, errorTitle: 'Quantity', error: 'Enter a whole number (0 or more).' });
  const tint = (word, argb, priority) => ({ type: 'cellIs', operator: 'equal', priority, formulae: [`"${word}"`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb } } } });
  master.addConditionalFormatting({ ref: `I${M0}:I${MN}`, rules: [tint('Check label', 'FFFCE4D6', 1), tint('Verified', 'FFE2EFDA', 2)] });
  Object.assign(master.pageSetup, { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, printTitlesRow: '4:4' });

  // ---- Walls ----
  const INV = "'Master Inventory'!", n = f => rows.filter(f).length;
  const contents = code => { const m = new Map(); rows.filter(x => x.loc === code).forEach(x => m.set(x.box, [...(m.get(x.box) || []), x.item])); return [...m].map(([b, i]) => `${b}: ${i.join(', ')}`); };
  for (const [wi, w] of walls.entries()) {
    const ws = wallSheets[wi], W = w.code;
    widths(ws, [11, 17, 58, 62, 12, 34]);
    put(ws, 1, 1, `Wall ${W}`, { size: 18, bold: true, color: NAVY });
    put(ws, 2, 1, `Two shelving bays (Left / Right), ${WORDS[w.to]} shelves each. Shelf 1 is the top, Shelf ${w.to} the bottom. Location code = Wall + Shelf + Bay, e.g. ${W === 'A' || w.to >= 4 ? 'A4L = Wall A, shelf 4, left bay' : `${W}1L = Wall ${W}, shelf 1, left bay`}.`
      + (w.from === 0 ? ` Wall ${W} also has a shelf 0 above shelf 1.` : '') + (w.loose ? ` ${W}XR = right bay boxes whose shelf has not been confirmed yet.` : ''), { italic: true, color: GREY });
    put(ws, 4, 1, `WALL ${W} PHOTO`, { bold: true, color: NAVY });
    const wp = wallPic(W), full = wp && await picture(wp, 1120, 1200);
    if (full) { const k = Math.min(560 / full.w, 600 / full.h); place(ws, full, 0, 4, Math.floor(full.w * k), Math.floor(full.h * k)); }
    else { ws.mergeCells('A5:D34'); put(ws, 5, 1, `Paste the full photo of Wall ${W} here\n(Insert > Pictures, then resize to fit this grey area)`, { italic: true, color: 'FF7F7F7F', size: 11 }, { alignment: CENTER, fill: fill('FFF2F2F2') }); }
    put(ws, 36, 1, 'SHELF-BY-SHELF', { bold: true, color: NAVY });
    put(ws, 37, 1, W === 'A' ? 'Shelf photos are cropped from the Wall A photo. Contents come from the box labels and messages the team sent - add the rest in Master Inventory.'
      : 'Paste a photo of each shelf in the Photo column, summarise what is on it, then log every box in Master Inventory.', { italic: true, color: GREY });
    head(ws, 39, ['Location', 'Position', 'Shelf photo', 'Contents summary', 'Item rows logged', 'Notes'], true); ws.getRow(39).height = 22;
    let r = 40;
    const line = (vals, fonts, h) => { ws.getRow(r).height = h; vals.forEach((v, i) => put(ws, r, i + 1, v, fonts[i] || {}, { border: BOX, alignment: { vertical: [0, 1, 4].includes(i) ? 'middle' : 'top', wrapText: true, ...([0, 1, 4].includes(i) ? { horizontal: 'center' } : {}) } })); };
    const tally = code => ({ formula: `COUNTIF(${INV}$B$${M0}:$B$${MN},A${r})`, result: n(x => x.loc === code) });
    for (const l of wallLocations(w)) {
      const c = contents(l.code), sp = shelfPic(l.code), img = sp && await picture(sp, 760, 300);
      line([l.code, `${l.bay === 'L' ? 'Left' : 'Right'} bay\n${l.shelf === null ? '(shelf not yet confirmed)' : `Shelf ${l.shelf}${l.shelf <= 1 ? ' (top)' : l.shelf === w.to ? ' (bottom)' : ''}`}`, img ? null : '(paste shelf photo)', c.join('\n'), tally(l.code), settings.shelfNotes?.[l.code]],
        [{ bold: true, size: 12 }, {}, { italic: true, color: 'FFA6A6A6' }], Math.max(104, 15 * Math.max(1, c.length) + 14));
      if (img) { let iw = 380, ih = Math.floor(380 * img.h / img.w); if (ih >= 126) { ih = 126; iw = Math.floor(126 * img.w / img.h); } place(ws, img, 2, r - 1, iw, ih); }
      r++;
    }
    for (let c = 1; c <= 6; c++) put(ws, r, c, c === 1 ? 'Total' : c === 5 ? { formula: `SUM(E40:E${r - 1})`, result: n(x => wallOf(x.loc) === W) } : null, { bold: c === 1 || c === 5 }, { fill: fill('FFD9E2F3'), border: BOX, ...(c === 5 ? { alignment: CENTER } : {}) });
    for (const l of settings.lockers.filter(l => l.about.includes(`beside Wall ${W} `))) {
      put(ws, ++r, 1, `NEXT TO WALL ${W}`, { bold: true, color: NAVY }); r++;
      const c = contents(l.code), soft = { italic: true, color: 'FF7F7F7F' };
      line([l.code, `Beside right bay\n(${W}1-${W}${w.to}R)`, '(not a shelf - on a filing cabinet next to the right bay)', c.join('\n'), tally(l.code), `Not included in the Wall ${W} total above`], [{ bold: true }, {}, soft, {}, {}, soft], Math.max(80, 15 * c.length + 14));
    }
    Object.assign(ws.pageSetup, { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0 });
    progress((wi + 1) / (walls.length + pics.length));
  }

  // ---- Guide ----
  widths(guide, [24, 22, 22, 22, 60]);
  put(guide, 1, 1, 'Stock Catalogue', { size: 20, bold: true, color: NAVY });
  put(guide, 2, 1, 'Every item gets a permanent address: Wall + Shelf + Box + Side, exactly as on the box label.  Example: A4-1-LEFT = Wall A, shelf 4, box 1, left bay.', { italic: true, color: GREY });
  let r = 4; const title = t => put(guide, r++, 1, t, { bold: true, color: NAVY, size: 11 });
  const zero = walls.filter(w => w.from === 0).map(w => w.code);
  title('HOW THE IDs WORK'); head(guide, r, ['Part', 'Example', 'Meaning']); guide.mergeCells(r, 3, r, 5); r++;
  for (const row of [['Wall', 'A', `Walls ${walls.map(w => w.code).join(', ')} (each has 2 shelving bays)`], ['Shelf', '4', '1 = top shelf ... 5 = bottom shelf'], ['Bay', 'L / R', 'Left or right shelving unit when facing the wall'],
    ['Location code', 'A4L', 'Wall A, shelf 4, left bay' + (zero.length ? ` (Wall ${zero.join(' and ')} also has a shelf 0 above shelf 1)` : '')], ['Box ID', 'A4-1-LEFT', 'Exactly as written on the box label: shelf A4, box 1, left bay'], ['Locker', 'LOCKER-2.1', 'Locker boxes keep the label on the box (Location = Locker 2)']]) {
    row.forEach((v, i) => put(guide, r, i + 1, v, {}, { border: BOX })); guide.mergeCells(r, 3, r, 5); r++;
  }
  r++; title('WORKFLOW (one wall at a time)');
  const shot = walls.filter(w => wallPic(w.code)).map(w => w.code);
  for (const t of [`1. Photograph the whole wall and paste it into that wall's tab${shot.length ? ` (Wall ${shot.join(', ')} ${shot.length > 1 ? 'are' : 'is'} done)` : ''}.`, '2. Photograph each box with its label and send it with the contents; box photos live on the Box Photos tab only.',
    '3. Label every box with its Box ID, written the same way each time (e.g. A4-1-LEFT), then open it.', '4. Log every item in Master Inventory: Location, Box ID, Item, Quantity, Category. Set Status to Counted, then Verified once a second person has checked.',
    '5. Later: generate a QR code per Box ID so staff can scan a box and see its contents.']) put(guide, r++, 1, t);
  r++; title('EXAMPLE (not in the inventory)'); head(guide, r++, ['Location', 'Box ID', 'Item', 'Quantity']);
  for (const row of [['A4L', 'A4-1-LEFT', 'Slime containers', 15], ['A4L', 'A4-1-LEFT', 'Measuring cups', 12], ['A4L', 'A4-1-LEFT', 'Plastic pipettes', 25]]) { row.forEach((v, i) => put(guide, r, i + 1, v, { italic: true, color: 'FF7F7F7F' }, { border: BOX })); r++; }
  r++; title('PROGRESS (updates automatically)'); head(guide, r++, ['Wall', 'Item rows logged', 'To count', 'Verified'], true);
  const p0 = r, mid = i => ({ alignment: i ? { horizontal: 'center' } : {} }), A = `${INV}$A$${M0}:$A$${MN}`, I = `${INV}$I$${M0}:$I$${MN}`;
  for (const w of [...walls.map(x => x.code), 'Locker']) {
    const has = s => ({ formula: `COUNTIFS(${A},"${w}",${I},"${s}")`, result: n(x => wallOf(x.loc) === w && x.status === s) });
    [w === 'Locker' ? 'Lockers' : `Wall ${w}`, { formula: `COUNTIF(${A},"${w}")`, result: n(x => wallOf(x.loc) === w) }, has('To count'), has('Verified')].forEach((v, i) => put(guide, r, i + 1, v, {}, { border: BOX, ...mid(i) })); r++;
  }
  ['Total', () => true, x => x.status === 'To count', x => x.status === 'Verified'].forEach((f, i) => put(guide, r, i + 1, i ? { formula: `SUM(${colName(i + 1)}${p0}:${colName(i + 1)}${r - 1})`, result: n(f) } : f, { bold: true }, { fill: fill('FFD9E2F3'), border: BOX, ...mid(i) }));
  r += 2;
  put(guide, r++, 1, 'Note: rows come from the box labels and messages the team sent. Quantities are blank unless the team gave one. Rows marked Check label need a second look.', { italic: true, color: RED });
  put(guide, r, 1, `Master Inventory has room for ${MN - M0 + 1} rows; to add more, copy the last row down.`, { italic: true, color: GREY });
  Object.assign(guide.pageSetup, { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 });

  // ---- Box Photos ----
  put(box, 1, 1, 'Box Photos', { size: 16, bold: true, color: NAVY });
  put(box, 2, 1, 'Pictures of the boxes as sent, matched to Box IDs. Photos live only on this tab; Master Inventory links to them (Photo #).', { italic: true, color: GREY });
  head(box, 4, ['#', 'Photo', 'Box ID(s) shown', 'Caption as sent', 'Notes'], true); widths(box, [6, 52, 36, 56, 46]);
  for (const [i, p] of pics.entries()) {
    const row = 5 + i, img = await picture(p, 760, 640, true);
    if (img) { const w = Math.floor(img.w / 2), h = Math.floor(img.h / 2); place(box, img, 1, row - 1, w, h); box.getRow(row).height = Math.max(60, (h + 14) * 0.75); } else box.getRow(row).height = 60;
    [p.n, null, p.label || p.boxes.join(', '), p.caption, p.note].forEach((v, c) => put(box, row, c + 1, v, { bold: c === 0 }, { border: BOX, alignment: { vertical: 'top', wrapText: true, ...(c ? {} : { horizontal: 'center' }) } }));
    progress((walls.length + i + 1) / (walls.length + pics.length));
  }
  Object.assign(box.pageSetup, { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 });
  return wb.xlsx.writeBuffer();
}

// Browser side: loads a picture, shrinks it when asked, and gives it back as JPEG.
export const browserPicture = url => async (p, maxW, maxH, resize) => {
  try {
    const bmp = await createImageBitmap(await (await fetch(url(p))).blob());
    const k = Math.min(1, maxW / bmp.width, maxH / bmp.height), w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.imageSmoothingQuality = 'high'; g.drawImage(bmp, 0, 0, w, h);
    return { base64: c.toDataURL('image/jpeg', resize ? 0.85 : 0.9), w, h };
  } catch { return null; }
};
