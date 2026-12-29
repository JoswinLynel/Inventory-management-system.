import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { LayoutDashboard, Boxes, Map as MapIcon, PackageCheck, ClipboardList, TriangleAlert, Users, History, Settings as Cog, LogOut, KeyRound, Sun, Moon, Menu, QrCode, Lock } from 'lucide-react';
import '@fontsource-variable/onest';
import './styles.css';
import { call, preview } from '#api';
import { can as allowed } from '../shared/permissions.js';
import { Ctx, useIndex, useApp, Btn, Field, Modal, SearchBox, Tag, Pic, cx, useGlide } from './ui.jsx';
import Login from './pages/Login.jsx';
import Home from './pages/Home.jsx';
import Stock, { ItemDrawer, ItemForm } from './pages/Stock.jsx';
import ShelfMap from './pages/ShelfMap.jsx';
import Packing from './pages/Packing.jsx';
import { Count, Problems, Labels, ReportProblem } from './pages/Work.jsx';
import { People, Activity, Settings } from './pages/Admin.jsx';

const PAGES = [
  ['home', 'Dashboard', LayoutDashboard, Home], ['stock', 'Stock', Boxes, Stock], ['shelves', 'Shelves', MapIcon, ShelfMap], ['packing', 'Packing', PackageCheck, Packing],
  ['count', 'Count', ClipboardList, Count, 'items.count'], ['labels', 'Labels', QrCode, Labels], ['problems', 'Problems', TriangleAlert, Problems],
  ['people', 'People', Users, People, 'admin'], ['activity', 'Activity', History, Activity, 'admin'], ['setup', 'Settings', Cog, Settings, 'admin'],
];
const fromHash = () => { const [page, ...rest] = decodeURIComponent(location.hash.slice(1)).split('/'); const arg = rest.join('/'); return page === 'box' ? { page: 'stock', arg: { box: arg } } : page === 'list' ? { page: 'packing', arg: { open: arg } } : { page: PAGES.some(p => p[0] === page) ? page : 'home', arg: null }; };

function App() {
  const [state, setState] = useState(null), [phase, setPhase] = useState('loading'), [status, setStatus] = useState({}), [toasts, setToasts] = useState([]);
  const tray = useRef();
  const toast = useCallback((text, bad) => { const id = Math.random(); setToasts(t => [...t.slice(-2), { id, text, bad }]); setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), bad ? 6000 : 3000); }, []);
  // Showing the tray again puts it above a window that opened since. Only for a new message, or the old ones would move too.
  useEffect(() => { const t = tray.current; if (!t?.showPopover) return; try { t.hidePopover(); } catch {} if (toasts.length) try { t.showPopover(); } catch {} }, [toasts.at(-1)?.id]);
  const accept = useCallback(r => { if (r.state) { setState(r.state); setPhase('in'); } }, []);
  const load = useCallback(async quiet => {
    const r = await call('state'); if (r.state) return accept(r);
    if (r.status === 401) { const s = await call('status'); setStatus(s.status === 200 ? s : {}); setState(null); setPhase(s.status !== 200 ? 'down' : s.ready ? 'out' : 'setup'); if (s.status !== 200) setStatus(s); }
    else if (!quiet) { setStatus(r); setPhase('down'); }
  }, [accept]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (phase !== 'in' || preview) return; const t = setInterval(() => !document.hidden && load(true), 30e3), f = () => load(true); addEventListener('focus', f); return () => { clearInterval(t); removeEventListener('focus', f); }; }, [phase, load]);
  const act = useCallback(async (path, body, done, failed) => {
    const r = await call(path, body); accept(r);
    if (r.status === 200) { if (done) toast(done); if (path === 'logout') { setState(null); setPhase('out'); } return r; }
    if (r.status === 401) { setState(null); setPhase('out'); toast('You were logged out. Please log in again.', true); return null; }
    toast(r.error || 'That did not work. Please try again.', true); failed?.(r); if (r.status === 409) load(true); return null;
  }, [accept, toast, load]);
  const [look, setLook] = useState(() => { try { return localStorage.getItem('stockroom-look') || 'dark'; } catch { return 'dark'; } });
  useEffect(() => { document.documentElement.dataset.look = look; document.querySelector('meta[name=theme-color]').content = look === 'dark' ? '#0b0c0d' : '#f4f5f4'; try { localStorage.setItem('stockroom-look', look); } catch {} }, [look]);

  return <>
    {phase === 'loading' && <div className="centre"><p className="dim">Opening the stockroom...</p></div>}
    {phase === 'down' && <div className="centre"><div className="empty"><b>The stockroom can't open right now</b><p>{status.error}</p><Btn kind="main" onClick={() => { setPhase('loading'); load(); }}>Try again</Btn></div></div>}
    {(phase === 'out' || phase === 'setup') && <Login setup={phase === 'setup'} needsCode={status.needsCode} onIn={accept} preview={preview} />}
    {phase === 'in' && state && <Shell {...{ state, act, toast, look, setLook }} />}
    <div ref={tray} popover="manual" className="toasts" role="status">{toasts.map(t => <p key={t.id} className={cx(t.bad && 'bad')}>{t.text}</p>)}</div>
  </>;
}

function Shell({ state, act, toast, look, setLook }) {
  const ix = useIndex(state), me = state.me, admin = me.role === 'admin';
  const [route, setRoute] = useState(fromHash), [itemId, openItem] = useState(null), [form, setForm] = useState(null), [report, setReport] = useState(null), [menu, setMenu] = useState(false), [pw, setPw] = useState(false);
  const can = useCallback(k => (k === 'admin' ? admin : allowed(me, k)), [me, admin]);
  const go = useCallback((page, arg = null) => { setRoute({ page, arg }); setMenu(false); openItem(null); try { if (location.hash.slice(1) !== page) history.pushState(null, '', '#' + page); } catch {} document.querySelector('main')?.scrollTo(0, 0); }, []);
  useEffect(() => { const f = () => setRoute(fromHash()); addEventListener('popstate', f); addEventListener('hashchange', f); return () => { removeEventListener('popstate', f); removeEventListener('hashchange', f); }; }, []);
  // Coming back to the tab or the app plays the opening again. Not over an open window, where someone is working.
  const [back, setBack] = useState(0), main = useRef();
  useEffect(() => { const f = () => !document.hidden && !document.querySelector('dialog[open]') && setBack(b => b + 1); document.addEventListener('visibilitychange', f); return () => document.removeEventListener('visibilitychange', f); }, []);
  useLayoutEffect(() => { const m = main.current; if (!back || !m) return; m.classList.add('again'); m.getBoundingClientRect(); m.classList.remove('again'); }, [back]);
  const pages = PAGES.filter(p => !p[4] || can(p[4]));
  const openProblems = state.problems.filter(p => !p.done).length, jobs = state.lists.filter(l => !l.template && l.status === 'open').length;
  const side = useGlide(route.page), badge = { problems: openProblems, packing: jobs };
  const app = useMemo(() => ({ state, ix, act, toast, can, admin, me, go, openItem, editItem: setForm, report: setReport, preview, back }), [state, ix, act, toast, can, admin, me, go, back]);
  if (me.mustChange) return <Ctx.Provider value={app}><div className="centre"><PasswordForm first /></div></Ctx.Provider>;
  const Page = (pages.find(p => p[0] === route.page) || pages[0])[3], item = itemId && ix.byId.get(itemId);
  const nav = ([id, label, I]) => <button type="button" key={id} aria-current={route.page === id ? 'page' : undefined} onClick={() => go(id)}><I size={19} aria-hidden /><span>{label}</span>{badge[id] > 0 && <i>{badge[id]}</i>}</button>;
  return <Ctx.Provider value={app}><div className="frame">
    <aside className={cx(menu && 'open')}><div className="brand"><Mark /><span>Stockroom<small>{state.settings.company}</small></span></div>
      <nav aria-label="Main" ref={side}>{pages.map(nav)}</nav>
      <div className="me"><button type="button" onClick={() => setLook(look === 'dark' ? 'light' : 'dark')}>{look === 'dark' ? <Sun size={18} /> : <Moon size={18} />}<span>{look === 'dark' ? 'Light screen' : 'Dark screen'}</span></button>
        {!me.shared && <button type="button" onClick={() => setPw(true)}><KeyRound size={18} /><span>Change password</span></button>}
        <button type="button" onClick={() => act('logout')}><LogOut size={18} /><span>Log out</span></button>
        <p><b>{me.name}</b><small>{admin ? 'Admin' : me.shared ? 'Shared team login' : 'Team'}</small></p></div></aside>
    {menu && <button type="button" className="scrim" aria-label="Close menu" onClick={() => setMenu(false)} />}
    <div className="work"><TopSearch /><main ref={main} tabIndex={-1}><Page key={route.page} arg={route.arg} /></main></div>
    <nav className="dock" aria-label="Quick">{pages.slice(0, 4).map(nav)}<button type="button" onClick={() => setMenu(true)}><Menu size={19} /><span>More</span></button></nav>
    {item && <ItemDrawer key={item.id} item={item} onClose={() => openItem(null)} />}
    {form && <ItemForm start={form} onClose={() => setForm(null)} />}
    {report && <ReportProblem item={report.id ? report : null} onClose={() => setReport(null)} />}
    {pw && <Modal title="Change your password" onClose={() => setPw(false)}><PasswordForm onDone={() => setPw(false)} /></Modal>}
  </div></Ctx.Provider>;
}
const Mark = () => <svg viewBox="0 0 64 64" className="mark-logo" aria-hidden><path d="M14 10v44M50 10v44" stroke="#e5484d" strokeWidth="6" strokeLinecap="round" /><path d="M11 31h42M11 50h42" stroke="#4f7cff" strokeWidth="6" strokeLinecap="round" /><rect x="21" y="15" width="13" height="13" rx="2" fill="#27d3b0" /><rect x="29" y="36" width="15" height="11" rx="2" fill="#27d3b0" /></svg>;

function TopSearch() {
  const { ix, openItem, go } = useApp(), [q, setQ] = useState(''), [at, setAt] = useState(0), hits = q.trim() ? ix.find(q).slice(0, 7) : [];
  const pick = x => { openItem(x.id); setQ(''); };
  useEffect(() => { const f = e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName) && !document.querySelector('dialog[open]')) { e.preventDefault(); document.getElementById('find')?.focus(); } }; addEventListener('keydown', f); return () => removeEventListener('keydown', f); }, []);
  return <div className="top"><SearchBox id="find" value={q} onChange={v => { setQ(v); setAt(0); }} placeholder="Find anything: goggles, magnets, A4L..." role="combobox" aria-expanded={!!q.trim()} aria-controls="hits"
    onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(at + 1, hits.length - 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(0, at - 1)); } if (e.key === 'Enter') { e.preventDefault(); if (hits[at]) pick(hits[at]); } if (e.key === 'Escape') setQ(''); }} />
    {q.trim() && <div className="hits" id="hits">{hits.map((x, i) => <button type="button" key={x.id} className={cx(i === at && 'at')} onClick={() => pick(x)}><Pic p={ix.pics(x)[0]} /><span><b>{x.item}</b><small>{ix.byCode.get(x.loc)?.say} · {x.box}</small></span><Tag code={x.loc} /></button>)}
      {hits.length ? <button type="button" className="all" onClick={() => { go('stock', { q }); setQ(''); }}>See all results</button> : <p>Nothing called "{q}". Try a shorter word.</p>}</div>}</div>;
}
function PasswordForm({ first, onDone }) {
  const { act, me } = useApp(), [o, setO] = useState(''), [n, setN] = useState('');
  return <form className="stack card" onSubmit={async e => { e.preventDefault(); if (await act('me/password', { old: o, next: n }, 'Password changed')) onDone?.(); }}>
    {first && <><Lock size={26} /><h1>Welcome, {me.name}</h1><p className="dim">Choose your own password to get started.</p></>}
    <Field label={first ? 'The password you were given' : 'Current password'}><input type="password" autoComplete="current-password" required value={o} onChange={e => setO(e.target.value)} /></Field>
    <Field label="New password" hint="At least 8 characters"><input type="password" autoComplete="new-password" required minLength={8} value={n} onChange={e => setN(e.target.value)} /></Field>
    <Btn kind="main" type="submit">Save password</Btn></form>;
}
// Chrome deletes a selected number before it drops the letters typed or pasted over it, which would wipe a count.
addEventListener('beforeinput', e => { if (e.target.type === 'number' && e.data && !/^[\d.e+-]+$/i.test(e.data.trim())) e.preventDefault(); });
createRoot(document.getElementById('root')).render(<App />);
