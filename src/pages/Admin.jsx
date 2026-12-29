import React, { useState } from 'react';
import { Plus, UserPlus, LogOut, Copy, RefreshCw, Trash2, RotateCcw, Users as Group, Pencil, Upload, Download } from 'lucide-react';
import { useApp, Btn, Tabs, Empty, Field, Modal, Confirm, Toggle, Tag, ago, plural, cx } from '../ui.jsx';
import { photoUrl, saveFile } from '#api';
import { PERMISSIONS, PRESETS, ALL_PERMS } from '../../shared/permissions.js';

const isOn = p => p.lastSeen > Date.now() - 5 * 60e3;
const summary = p => { if (p.role === 'admin') return 'Can do everything'; const n = PRESETS.find(q => ALL_PERMS.every(k => !!q.perms[k] === !!p.perms[k])); if (n) return n.name; const c = ALL_PERMS.filter(k => p.perms[k]).length; return `${c} of ${ALL_PERMS.length} permissions`; };
export function People() {
  const { state, act, me } = useApp(), [edit, setEdit] = useState(null), [ask, setAsk] = useState(null), [fresh, setFresh] = useState(null);
  return <div className="page"><header className="page-head"><div><h1>People</h1><p className="dim">Everyone with a login, and what each of them can do.</p></div><Btn kind="main" icon={UserPlus} onClick={() => setEdit({})}>New login</Btn></header>
    <div className="people">{state.people.map(p => <article className={cx('card person', !p.active && 'gone')} key={p.id}><div className="row"><span className={cx('face', p.role)}>{p.shared ? <Group size={20} /> : p.name.slice(0, 1).toUpperCase()}{isOn(p) && p.active && <i title="Here now" />}</span><div><h2>{p.name}{p.id === me.id && <small> (you)</small>}</h2><p className="dim">{p.username}</p></div></div>
      <p><b>{p.role === 'admin' ? 'Admin' : p.shared ? 'Shared team login' : 'Team'}</b><br /><span className="dim">{p.active ? summary(p) : 'Switched off'}</span></p>
      {p.role !== 'admin' && p.active && <ul className="abilities">{PERMISSIONS.map(g => { const n = g.items.filter(i => p.perms[i.key]).length; return <li key={g.group} className={cx(n && 'yes')}>{g.group}<b>{n}/{g.items.length}</b></li>; })}</ul>}
      <small className="dim">{p.lastLogin ? `Last login: ${ago(p.lastLogin)}` : 'Has not logged in yet'}</small><div className="row"><Btn small icon={Pencil} onClick={() => setEdit(p)}>Edit</Btn>{p.id !== me.id && <Btn small kind="ghost" icon={LogOut} onClick={() => act('users/signout', { id: p.id }, `${p.name} logged out everywhere`)}>Log out</Btn>}{p.id !== me.id && <Btn small kind="danger ghost" icon={Trash2} aria-label={`Delete ${p.name}`} onClick={() => setAsk(p)} />}</div></article>)}</div>
    {edit && <PersonForm start={edit} onClose={() => setEdit(null)} onMade={setFresh} />}
    {ask && <Confirm danger title={`Delete ${ask.name}'s login?`} yes="Delete login" onClose={() => setAsk(null)} onYes={() => act('users/delete', { id: ask.id }, 'Login deleted')}>They are logged out at once. What they did stays in the activity record. To pause a login instead, edit it and switch it off.</Confirm>}
    {fresh && <Handover f={fresh} onClose={() => setFresh(null)} />}</div>;
}
function Handover({ f, onClose }) {
  const { toast } = useApp(), text = `Stockroom login\n${location.origin}\nChoose: ${f.role === 'admin' ? 'Admin' : 'Team'}\nUsername: ${f.username}\nPassword: ${f.password}`;
  return <Modal title={`${f.name}'s login is ready`} onClose={onClose} foot={<Btn kind="main" onClick={onClose}>Done</Btn>}><div className="stack"><p>Pass these on now. The password is not shown again.</p><pre>{text}</pre><Btn icon={Copy} onClick={() => navigator.clipboard.writeText(text).then(() => toast('Copied'), () => toast('Copying is blocked here. Select the text instead.', true))}>Copy details</Btn></div></Modal>;
}
const makePw = () => { const w = ['Rocket', 'Slime', 'Magnet', 'Prism', 'Bubble', 'Crystal', 'Comet', 'Fossil', 'Beaker', 'Planet'], r = n => crypto.getRandomValues(new Uint32Array(1))[0] % n; return `${w[r(10)]}-${w[r(10)]}-${1000 + r(9000)}`; };
function PersonForm({ start, onClose, onMade }) {
  const { act, me } = useApp(), old = !!start.id, [f, setF] = useState({ name: '', username: '', role: 'team', active: true, shared: false, mustChange: false, perms: PRESETS[1].perms, ...start, password: '' });
  const set = (k, v) => setF({ ...f, [k]: v }), preset = PRESETS.find(q => ALL_PERMS.every(k => !!q.perms[k] === !!f.perms?.[k])), self = start.id === me.id;
  return <Modal wide title={old ? `${start.name}'s login` : 'New login'} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="main" type="submit" form="person-form">{old ? 'Save' : 'Create login'}</Btn></>}><form id="person-form" className="form" onSubmit={async e => { e.preventDefault(); if (await act('users/save', { ...f, password: f.password || undefined }, old ? 'Login saved' : undefined)) { onClose(); if (f.password) onMade({ ...f, username: f.username.trim().toLowerCase() }); } }}>
    <Field label="Name" hint="Used in the greeting"><input id="p-name" required value={f.name} onChange={e => setF({ ...f, name: e.target.value, ...(!old && (!f.username || f.username === f.name.toLowerCase().replace(/[^a-z0-9]+/g, '')) ? { username: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '') } : {}) })} placeholder="Elliot" autoFocus={!old} /></Field>
    <Field label="Username"><input id="p-user" required value={f.username} onChange={e => set('username', e.target.value)} autoCapitalize="none" autoComplete="off" /></Field>
    <Field label={old ? 'New password' : 'Password'} hint={old ? 'Leave empty to keep the current one' : 'At least 8 characters'}><span className="reveal"><input id="p-pass" required={!old} minLength={8} value={f.password} onChange={e => set('password', e.target.value)} autoComplete="off" /><button type="button" aria-label="Make a password" title="Make a password" onClick={() => set('password', makePw())}><RefreshCw size={17} /></button></span></Field>
    <Field label="Type of login"><select disabled={self} value={f.role} onChange={e => set('role', e.target.value)}><option value="team">Team</option><option value="admin">Admin (can do everything)</option></select></Field>
    <div className="full toggles">{old && !self && <Toggle label="Login is switched on" checked={f.active} onChange={v => set('active', v)} />}{f.role === 'team' && <Toggle label="Shared by several people" hint="Nobody using it can change the password" checked={f.shared} onChange={v => set('shared', v)} />}{!f.shared && f.password && !self && <Toggle label="Must choose their own password first" checked={f.mustChange} onChange={v => set('mustChange', v)} />}</div>
    {f.role === 'team' && <div className="full"><h3>What {f.name.trim() || 'they'} can do</h3><div className="presets" role="group" aria-label="Start from">{PRESETS.map(q => <button type="button" key={q.name} aria-pressed={preset === q} onClick={() => set('perms', q.perms)}><b>{q.name}</b><small>{q.about}</small></button>)}</div>
      <p className="dim small-text">Everyone can search, see pictures and find things on the shelves. Switch the rest on or off:</p><div className="perm-groups">{PERMISSIONS.map(g => <fieldset key={g.group}><legend>{g.group}</legend>{g.items.map(i => <Toggle key={i.key} label={i.label} hint={i.hint} checked={f.perms?.[i.key]} onChange={v => set('perms', { ...f.perms, [i.key]: v })} />)}</fieldset>)}</div></div>}</form></Modal>;
}
export function Activity() {
  const { state, ix, openItem } = useApp(), [kind, setKind] = useState('all'), [who, setWho] = useState('');
  const rows = state.activity.filter(a => (kind === 'all' || (kind === 'stock' ? !a.kind : a.kind === kind)) && (!who || a.who === who)), days = [], day = t => new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  for (const a of rows) { const d = day(a.at); if (days.at(-1)?.d !== d) days.push({ d, rows: [] }); days.at(-1).rows.push(a); }
  const here = state.people.filter(isOn);
  return <div className="page narrow"><header className="page-head"><div><h1>Activity</h1><p className="dim">Who logged in and what they changed. Shows the latest 400.</p></div></header>
    {here.length > 0 && <p className="online">Here now: {here.map(p => <span key={p.id}><i />{p.name}</span>)}</p>}
    <div className="filters"><Tabs label="Kind" value={kind} onChange={setKind} options={[['all', 'All'], ['login', 'Logins'], ['stock', 'Stock'], ['people', 'Settings']]} /><select aria-label="Person" value={who} onChange={e => setWho(e.target.value)}><option value="">Everyone</option>{[...new Set(state.activity.map(a => a.who))].map(n => <option key={n}>{n}</option>)}</select></div>
    {days.map(({ d, rows }) => <section key={d} className="card"><h2>{d === day(Date.now()) ? 'Today' : d}</h2><ul className="feed big">{rows.map(a => <li key={a.id} className={cx(a.failed && 'bad')}><span><b>{a.who}</b> {a.verb} {ix.byId.has(a.itemId) ? <button type="button" className="link" onClick={() => openItem(a.itemId)}>{a.what}</button> : a.what}{a.detail && <small>{a.detail}</small>}{a.device && <small>{a.device}{a.side ? `, ${a.side} side` : ''}</small>}</span><small>{new Date(a.at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}</small></li>)}</ul></section>)}
    {!rows.length && <Empty title="Nothing here yet" />}</div>;
}
export function FeedLink() {
  const { state, act, preview, toast } = useApp(), t = state.settings.feed, f = t && `=IMPORTDATA("${location.origin}/api/feed/${t}.csv")`;
  if (preview) return <small>In the live app, one formula in Google Sheets keeps the full stock list refreshing by itself.</small>;
  return <>{f ? <><small>Paste this into cell A1 of a Google Sheet. The list there refreshes by itself, about once an hour. Anyone with this link can read the stock list, so share it with care.</small><pre>{f}</pre><span className="row"><Btn small icon={Copy} onClick={() => navigator.clipboard.writeText(f).then(() => toast('Copied'))}>Copy</Btn><Btn small kind="ghost" onClick={() => act('settings/feed', { on: true }, 'New link made. The old one no longer works')}>New link</Btn><Btn small kind="danger ghost" onClick={() => act('settings/feed', { on: false }, 'Link switched off')}>Switch off</Btn></span></>
    : <><small>Makes a private link that a Google Sheet can read, so the sheet follows the app.</small><span className="row"><Btn small onClick={() => act('settings/feed', { on: true }, 'Link ready')}>Switch on</Btn></span></>}</>;
}
// A backup is one file with every item and every picture in full quality.
export function LoadBackup() {
  const { state, act, toast } = useApp(), [n, setN] = useState(null), waiting = state.photos.filter(p => p.waiting);
  const load = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    let b; try { b = JSON.parse(await f.text()); if (b.kind !== 'stockroom-backup') throw 0; } catch { return toast('That file is not a stockroom backup.', true); }
    setN(0);
    const { pictures = {}, ...details } = b;
    let left = waiting.map(p => p.id);
    if (!state.items.length && !left.length) { const r = await act('load/begin', details); if (!r) return setN(null); left = r.state.photos.filter(p => p.waiting).map(p => p.id); }
    let done = 0, missed = 0;
    for (const id of left) { if (!pictures[id] || !(await act('load/photo', { id, data: pictures[id] }))) { if (++missed > 3) break; } setN(++done / left.length); }
    setN(null); toast(missed ? 'Some pictures did not load. Choose the same file again to finish.' : 'Everything is loaded', missed > 0);
  };
  if (state.items.length && !waiting.length) return null;
  return <div className="stack"><p className="dim">{waiting.length ? `${plural(waiting.length, 'picture')} still to load. Choose the same backup file to finish.` : 'Choose your backup file. It brings in every item, place and picture.'}</p>
    <label className={cx('btn main', n !== null && 'busy')}><Upload size={18} />{n !== null ? `Loading ${Math.round(n * 100)}%. Keep this open` : 'Choose backup file'}<input type="file" accept=".json,application/json" className="sr" disabled={n !== null} onChange={load} /></label></div>;
}
function SaveBackup() {
  const { state, toast } = useApp(), [n, setN] = useState(null);
  const save = async () => {
    setN(0); const pictures = {}; let i = 0;
    try {
      for (const p of state.photos) { const r = await fetch(photoUrl(p)); if (!r.ok) throw 0; const b = await r.blob(); pictures[p.id] = await new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); }); setN(++i / state.photos.length); }
      const { walls, lockers, categories } = state.settings;
      await saveFile(`Stockroom backup ${new Date().toLocaleDateString('sv')}.json`, JSON.stringify({ kind: 'stockroom-backup', made: Date.now(), settings: { walls, lockers, categories }, items: state.items, photos: state.photos, pictures }), 'application/json');
    } catch { toast('The backup could not be made. Please try again.', true); }
    setN(null);
  };
  return <div className="stack"><p className="dim">Saves every item, place and picture in one file. It can be loaded into an empty stockroom. Logins and packing lists are not included.</p><span><Btn icon={Download} disabled={n !== null} onClick={save}>{n === null ? 'Download backup' : `Saving ${Math.round(n * 100)}%`}</Btn></span></div>;
}
export function Settings() {
  const { state, act } = useApp(), st = state.settings, [cat, setCat] = useState(''), [edit, setEdit] = useState(null), [ask, setAsk] = useState(null);
  const saveWalls = walls => act('settings/save', { walls }, 'Walls saved'), saveCats = (categories, rename) => act('settings/save', { categories, rename }, 'Categories saved');
  return <div className="page"><header className="page-head"><div><h1>Settings</h1></div></header><div className="cols two">
    <section className="card"><div className="card-head"><h2>Walls and lockers</h2><div className="row"><Btn small icon={Plus} onClick={() => setEdit({ kind: 'wall', i: -1, v: { code: String.fromCharCode(65 + st.walls.length), from: 1, to: 5, color: '#6bbf59', loose: false } })}>Wall</Btn><Btn small icon={Plus} onClick={() => setEdit({ kind: 'locker', i: -1, v: { code: `Locker ${st.lockers.length + 2}`, about: '' } })}>Locker</Btn></div></div>
      {st.walls.map((w, i) => <button type="button" className="line" key={w.code} onClick={() => setEdit({ kind: 'wall', i, v: w })}><span className="swatch" style={{ background: w.color }} /><span><b>Wall {w.code}</b><small>Shelves {w.from} to {w.to}, left and right</small></span><Pencil size={16} /></button>)}
      {st.lockers.map((l, i) => <button type="button" className="line" key={l.code} onClick={() => setEdit({ kind: 'locker', i, v: l })}><span className="swatch" /><span><b>{l.code}</b><small>{l.about}</small></span><Pencil size={16} /></button>)}</section>
    <section className="card"><h2>Categories</h2><div className="chips">{st.categories.map((c, i) => <button type="button" key={c} onClick={() => setEdit({ kind: 'cat', i, v: { name: c } })}>{c}</button>)}</div><form className="row" onSubmit={e => { e.preventDefault(); if (cat.trim()) saveCats([...st.categories, cat.trim()]).then(r => r && setCat('')); }}><input aria-label="New category" value={cat} onChange={e => setCat(e.target.value)} placeholder="New category" /><Btn type="submit" icon={Plus}>Add</Btn></form></section>
    <section className="card"><h2>Google Sheets link</h2><FeedLink /></section>
    <section className="card"><h2>Backup</h2>{state.items.length > 0 && <SaveBackup />}<LoadBackup /></section>
    <section className="card"><h2>Bin</h2>{state.bin.map(x => <div className="line" key={x.id}><span><b>{x.item}</b><small>{x.box} · removed by {x.deletedBy}, {ago(x.deletedAt).toLowerCase()}</small></span><Tag code={x.loc} /><Btn small icon={RotateCcw} onClick={() => act('items/restore', { id: x.id }, 'Restored')}>Restore</Btn><Btn small kind="danger ghost" icon={Trash2} aria-label={`Delete ${x.item} for good`} onClick={() => setAsk(x)} /></div>)}{!state.bin.length && <p className="dim">The bin is empty. Removed items wait here until an admin restores them or deletes them for good.</p>}</section></div>
    {ask && <Confirm danger title={`Delete ${ask.item} for good?`} yes="Delete for good" onClose={() => setAsk(null)} onYes={() => act('items/purge', { id: ask.id }, 'Deleted')}>This cannot be undone.</Confirm>}
    {edit && <PlaceForm edit={edit} onClose={() => setEdit(null)} save={async (v, remove) => { const put = list => (remove ? list.filter((_, j) => j !== edit.i) : edit.i < 0 ? [...list, v] : list.map((x, j) => (j === edit.i ? v : x)));
      const r = edit.kind === 'wall' ? await saveWalls(put(st.walls)) : edit.kind === 'locker' ? await act('settings/save', { lockers: put(st.lockers) }, 'Lockers saved') : await saveCats(remove ? st.categories.filter((_, j) => j !== edit.i) : st.categories.map((c, j) => (j === edit.i ? v.name.trim() : c)), remove ? undefined : { from: edit.v.name, to: v.name.trim() }); if (r) setEdit(null); }} />}</div>;
}
function PlaceForm({ edit, save, onClose }) {
  const [v, setV] = useState(edit.v), set = k => e => setV({ ...v, [k]: e.target.value }), what = { wall: 'wall', locker: 'locker', cat: 'category' }[edit.kind];
  return <Modal title={edit.i < 0 ? `New ${what}` : `Edit ${edit.kind === 'cat' ? edit.v.name : edit.kind === 'wall' ? 'Wall ' + edit.v.code : edit.v.code}`} onClose={onClose} foot={<>{edit.i >= 0 && <Btn kind="danger ghost" onClick={() => save(v, true)}>Remove</Btn>}<Btn onClick={onClose}>Cancel</Btn><Btn kind="main" onClick={() => save(v)}>Save</Btn></>}><div className="form">
    {edit.kind === 'wall' && <><Field label="Letter"><input value={v.code} maxLength={1} onChange={set('code')} disabled={edit.i >= 0} /></Field><Field label="Beam colour"><input type="color" value={v.color} onChange={set('color')} /></Field><Field label="Top shelf number"><select value={v.from} onChange={set('from')}><option value={0}>0</option><option value={1}>1</option></select></Field><Field label="Bottom shelf number"><input type="number" min="1" max="12" value={v.to} onChange={set('to')} /></Field><div className="full"><Toggle label="Has boxes whose shelf is not confirmed" hint={`Keeps a "${v.code}XR" place for them`} checked={v.loose} onChange={x => setV({ ...v, loose: x })} /></div></>}
    {edit.kind === 'locker' && <><Field label="Name"><input value={v.code} onChange={set('code')} disabled={edit.i >= 0} /></Field><Field label="Where it is"><input value={v.about} onChange={set('about')} /></Field></>}
    {edit.kind === 'cat' && <Field label="Name" hint="Items in this category follow the new name"><input value={v.name} onChange={set('name')} /></Field>}</div></Modal>;
}
