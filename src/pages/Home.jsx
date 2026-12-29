import React, { useEffect, useRef, useState } from 'react';
import { Download, Link2, Plus, ArrowRight } from 'lucide-react';
import { useApp, greeting, plural, ago, dayName, Btn, Rack, Lockers, Bar, Empty, Pic, Tag, Modal, Num, cx } from '../ui.jsx';
import { buildWorkbook, browserPicture } from '../export.js';
import { photoUrl, saveFile } from '#api';
import { FeedLink, LoadBackup } from './Admin.jsx';

export function ExportButton() {
  const { state, act, can, admin, toast } = useApp(), [busy, setBusy] = useState(null), [open, setOpen] = useState(false);
  if (!can('export')) return null;
  const run = async () => {
    setOpen(false); setBusy(0);
    try {
      const { default: ExcelJS } = await import('exceljs');
      const buf = await buildWorkbook(ExcelJS, state, browserPicture(photoUrl), setBusy);
      await saveFile('Stock Catalogue - Walls A-D.xlsx', buf, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      act('export/log', {}, 'Your sheet is ready');
    } catch (e) { console.error(e); toast('The sheet could not be made. Please try again.', true); }
    setBusy(null);
  };
  return <><Btn kind="main" icon={Download} disabled={busy !== null} onClick={() => setOpen(true)}>{busy === null ? 'Export sheet' : `Making sheet ${Math.round(busy * 100)}%`}</Btn>
    {open && <Modal title="Export the sheet" onClose={() => setOpen(false)}><div className="stack">
      <button type="button" className="choice" onClick={run}><Download size={22} /><span><b>Download as a spreadsheet</b><small>Every tab, picture and dropdown, up to date as of now. Opens in Excel, or upload it to Google Drive to open in Google Sheets.</small></span></button>
      {admin && <div className="choice still"><Link2 size={22} /><span><b>Keep a Google Sheet up to date</b><FeedLink /></span></div>}</div></Modal>}</>;
}

export default function Home() {
  const { state, ix, me, admin, can, go, openItem, editItem, back } = useApp(), items = ix.items;
  const counted = items.filter(x => x.qty !== null).length, look = items.filter(x => x.status === 'Check label'), low = items.filter(ix.low), boxes = new Set(items.map(x => x.loc + x.box)).size;
  const jobs = state.lists.filter(l => !l.template && l.status === 'open').sort((a, b) => (a.date || '9').localeCompare(b.date || '9'));
  const mine = admin ? jobs : [...jobs.filter(l => l.assignee === me.id), ...jobs.filter(l => l.assignee !== me.id)];
  const problems = state.problems.filter(p => !p.done), online = state.people.filter(p => p.lastSeen > Date.now() - 5 * 60e3);
  const cats = Object.entries(items.reduce((m, x) => ({ ...m, [x.cat || 'No category']: (m[x.cat || 'No category'] || 0) + 1 }), {})).sort((a, b) => b[1] - a[1]), top = cats.slice(0, 7);
  // Each wall waits to be built until it is on screen: on a phone the shelves are further down.
  const racks = useRef(), places = [...state.settings.walls, ...state.settings.lockers].map(p => p.code).join();
  useEffect(() => { const o = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('seen'); o.unobserve(e.target); } }), { threshold: .3 }); for (const r of racks.current.children) { r.classList.remove('seen'); o.observe(r); } return () => o.disconnect(); }, [places, back]);
  const pick = code => go('shelves', { code });
  const stat = (n, label, onClick, tone) => <button type="button" className={cx('stat', tone)} onClick={onClick}><b><Num n={n} /></b><span>{label}</span></button>;
  return <div className="page home">
    <header className="page-head"><div><h1>{greeting()}, {me.name}</h1><p className="dim">{new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</p></div>
      <div className="row">{can('items.add') && <Btn icon={Plus} onClick={() => editItem({})}>Add item</Btn>}<ExportButton /></div></header>
    {admin && (!items.length || state.photos.some(p => p.waiting)) && <section className="card"><h2>{items.length ? 'Finish loading your pictures' : 'Load your stock list'}</h2><LoadBackup /></section>}
    <section className="card room"><div className="card-head"><h2>The stockroom</h2><p className="dim">Tap a shelf to see what's on it. <span className="amber">Amber crates</span> need a label check.</p></div>
      <div className="racks" ref={racks}>{state.settings.walls.map(w => <Rack key={w.code} wall={w} onPick={pick} />)}<Lockers onPick={pick} /></div></section>
    <section className="stats">{stat(items.length, `items in ${boxes} boxes`, () => go('stock'))}
      <button type="button" className="stat wide" onClick={() => (can('items.count') ? go('count') : go('stock', { only: 'todo' }))}><b><Num n={Math.round(100 * counted / (items.length || 1))} />%</b><span>counted, {plural(items.length - counted, 'item')} to go</span><Bar value={counted / (items.length || 1)} label={`${counted} of ${items.length} counted`} /></button>
      {stat(look.length, 'need a label check', () => go('stock', { status: 'Check label' }), look.length && 'warn')}{stat(low.length, 'running low', () => go('stock', { only: 'low' }), low.length && 'warn')}{stat(problems.length, 'open problems', () => go('problems'), problems.length && 'warn')}</section>
    <div className="cols">
      <section className="card"><div className="card-head"><h2>Next to pack</h2><Btn small kind="ghost" onClick={() => go('packing')}>All lists <ArrowRight size={15} /></Btn></div>
        {mine.length ? mine.slice(0, 4).map(l => { const d = l.lines.filter(x => x.packed).length; return <button type="button" className="line" key={l.id} onClick={() => go('packing', { open: l.id })}><span><b>{l.title}</b><small>{dayName(l.date)}{l.assignee === me.id ? ' · for you' : l.assignee ? ` · ${state.people.find(p => p.id === l.assignee)?.name || ''}` : ''}</small></span><span className="prog"><small>{d} of {l.lines.length}</small><Bar value={d / (l.lines.length || 1)} label={`${d} of ${l.lines.length} packed`} /></span></button>; })
          : <Empty title="Nothing to pack">{can('packing.manage') ? 'Make a packing list for the next party or club.' : 'New packing lists will show up here.'}</Empty>}</section>
      {admin ? <section className="card"><div className="card-head"><h2>Who's been in</h2><Btn small kind="ghost" onClick={() => go('activity')}>All activity <ArrowRight size={15} /></Btn></div>
        <p className="online">{online.map(p => <span key={p.id}><i />{p.name}</span>)}</p>
        <ul className="feed">{state.activity.slice(0, 6).map(a => <li key={a.id} className={cx(a.failed && 'bad')}><span><b>{a.who}</b> {a.verb} {a.what}</span><small>{ago(a.at)}</small></li>)}</ul></section>
        : <section className="card"><div className="card-head"><h2>Needs a label check</h2><Btn small kind="ghost" onClick={() => go('stock', { status: 'Check label' })}>All {look.length} <ArrowRight size={15} /></Btn></div>
          {look.slice(0, 4).map(x => <button type="button" className="line pic" key={x.id} onClick={() => openItem(x.id)}><Pic p={ix.pics(x)[0]} /><span><b>{x.item}</b><small>{x.box}</small></span><Tag code={x.loc} /></button>)}</section>}
      <section className="card"><div className="card-head"><h2>What we keep</h2></div><div className="cats">{top.map(([c, n]) => <button type="button" key={c} onClick={() => go('stock', { cat: c === 'No category' ? '-' : c })}><span>{c}</span><Bar value={n / top[0][1]} label={`${n} items`} /><b>{n}</b></button>)}</div>
        {cats.length > 7 && <p className="dim small-text">{plural(cats.slice(7).reduce((a, c) => a + c[1], 0), 'more item')} in {plural(cats.length - 7, 'smaller category', 'smaller categories')}</p>}</section>
    </div></div>;
}
