import React, { useMemo, useState } from 'react';
import qrcode from 'qrcode-generator';
import { Check, Printer, RotateCcw, TriangleAlert } from 'lucide-react';
import { useApp, Btn, Tabs, Bar, Empty, Field, Modal, Tag, Pic, CountInput, Status, ago, plural, cx } from '../ui.jsx';
import { PROBLEMS } from '../../shared/permissions.js';

export function Count() {
  const { ix, act, state, openItem } = useApp(), walls = state.settings.walls, [wall, setWall] = useState(walls[0].code), [all, setAll] = useState(false);
  const here = ix.items.filter(x => ix.byCode.get(x.loc)?.wall === wall), [stay, setStay] = useState(() => new Set());
  const show = here.filter(x => all || x.qty === null || stay.has(x.id)), done = here.filter(x => x.qty !== null).length, left = w => ix.items.filter(x => ix.byCode.get(x.loc)?.wall === w && x.qty === null).length;
  const places = [...new Set(show.map(x => x.loc))];
  return <div className="page narrow"><header className="page-head"><div><h1>Count</h1><p className="dim">Work down one wall at a time. Type a number and press Enter to jump to the next.</p></div></header>
    <Tabs label="Wall" value={wall} onChange={w => { setWall(w); setStay(new Set()); }} options={[...walls.map(w => [w.code, `Wall ${w.code}`, left(w.code)]), ['Locker', 'Lockers', left('Locker')]]} />
    <div className="job-bar"><Bar value={done / (here.length || 1)} label={`${done} of ${here.length} counted`} /><b>{done} of {here.length}</b></div>
    <label className="tick"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> Show counted items too</label>
    {places.map(code => <section className="stop" key={code}><h2><Tag code={code} />{ix.byCode.get(code)?.say}</h2>{show.filter(x => x.loc === code).map(x => <div className={cx('pack count', x.qty !== null && 'done')} key={x.id}>
      <button type="button" className="peek" aria-label={`Show ${x.item}`} onClick={() => openItem(x.id)}><Pic p={ix.pics(x)[0]} /></button><span><b>{x.item}</b><small>{x.box}</small></span>
      <CountInput value={x.qty} label={`How many ${x.item}`} onSave={qty => { setStay(new Set(stay).add(x.id)); return act('items/count', { id: x.id, qty }); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); const f = [...document.querySelectorAll('.count .num')]; (f[f.indexOf(e.currentTarget) + 1] || e.currentTarget).focus(); if (document.activeElement === e.currentTarget) e.currentTarget.blur(); } }} />{x.qty !== null && <Check size={20} className="ok" />}</div>)}</section>)}
    {!show.length && <Empty title="This wall is fully counted">Pick another wall above.</Empty>}</div>;
}

export function Problems() {
  const { state, ix, admin, act, openItem, report, can } = useApp(), [tab, setTab] = useState('open'), list = [...state.problems].reverse(), show = list.filter(p => (tab === 'open' ? !p.done : p.done));
  return <div className="page narrow"><header className="page-head"><div><h1>Problems</h1><p className="dim">Things people couldn't find, or that need fixing.</p></div>{can('problems.report') && <Btn kind="main" icon={TriangleAlert} onClick={() => report({})}>Report a problem</Btn>}</header>
    <Tabs label="Problems" value={tab} onChange={setTab} options={[['open', 'Open', list.filter(p => !p.done).length], ['done', 'Sorted', list.filter(p => p.done).length]]} />
    {show.map(p => { const x = ix.byId.get(p.itemId); return <article className="card problem" key={p.id}><div><b>{PROBLEMS[p.type]}</b><p>{x ? <button type="button" className="link" onClick={() => openItem(x.id)}>{p.what}</button> : p.what}</p>{p.note && <p className="note">{p.note}</p>}<small className="dim">{p.by}, {ago(p.at).toLowerCase()}{p.done ? ` · sorted by ${p.doneBy}` : ''}</small></div>
      {x && <Tag code={x.loc} />}{admin && <Btn icon={p.done ? RotateCcw : Check} onClick={() => act('problems/done', { id: p.id, done: !p.done }, p.done ? 'Reopened' : 'Sorted')}>{p.done ? 'Reopen' : 'Sorted'}</Btn>}</article>; })}
    {!show.length && <Empty title={tab === 'open' ? 'No open problems' : 'Nothing sorted yet'} />}</div>;
}
export function ReportProblem({ item, onClose }) {
  const { act } = useApp(), [type, setType] = useState(item ? 'missing' : 'other'), [note, setNote] = useState('');
  return <Modal title={item ? `Report ${item.item}` : 'Report a problem'} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="main" onClick={async () => { if (await act('problems/add', { type, note, itemId: item?.id }, 'Reported. Thank you')) onClose(); }}>Send</Btn></>}>
    <div className="stack"><div className="picks" role="radiogroup" aria-label="What is wrong">{Object.entries(PROBLEMS).map(([k, t]) => <button type="button" role="radio" aria-checked={k === type} key={k} onClick={() => setType(k)}>{t}</button>)}</div><Field label="Anything to add?"><textarea rows="3" value={note} onChange={e => setNote(e.target.value)} /></Field></div></Modal>;
}

const QR = ({ text }) => { const d = useMemo(() => { const q = qrcode(0, 'M'); q.addData(text); q.make(); const n = q.getModuleCount(); let p = ''; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) p += `M${c} ${r}h1v1h-1z`; return { n, p }; }, [text]); return <svg viewBox={`-2 -2 ${d.n + 4} ${d.n + 4}`} role="img" aria-label="QR code" shapeRendering="crispEdges"><rect x="-2" y="-2" width={d.n + 4} height={d.n + 4} fill="#fff" /><path d={d.p} fill="#000" /></svg>; };
export function Labels() {
  const { ix, state, preview } = useApp(), [wall, setWall] = useState(state.settings.walls[0].code), [off, setOff] = useState(() => new Set());
  const boxes = [...new Set(ix.items.filter(x => ix.byCode.get(x.loc)?.wall === wall).map(x => x.box))].map(b => ({ b, items: ix.items.filter(x => x.box === b) })), on = boxes.filter(q => !off.has(q.b));
  const flip = b => { const s = new Set(off); s.has(b) ? s.delete(b) : s.add(b); setOff(s); };
  return <div className="page labels-page"><header className="page-head"><div><h1>Labels</h1><p className="dim">One label per box. Scanning the code with a phone opens that box here.</p></div>{!preview && <Btn kind="main" icon={Printer} disabled={!on.length} onClick={() => print()}>Print {plural(on.length, 'label')}</Btn>}</header>
    <Tabs label="Wall" value={wall} onChange={w => { setWall(w); setOff(new Set()); }} options={[...state.settings.walls.map(w => [w.code, `Wall ${w.code}`]), ['Locker', 'Lockers']]} />
    <p className="dim">{preview ? 'Printing works in the live app.' : 'Tap a label to leave it out.'} <Btn small kind="ghost" onClick={() => setOff(off.size ? new Set() : new Set(boxes.map(q => q.b)))}>{off.size ? 'Choose all' : 'Choose none'}</Btn></p>
    <div className="labels">{boxes.map(({ b, items }) => <button type="button" key={b} aria-pressed={!off.has(b)} className={cx('label', off.has(b) && 'off')} onClick={() => flip(b)}><QR text={`${location.origin}/#box/${encodeURIComponent(b)}`} /><span><b>{b}</b><em>{items[0].loc}</em><small>{items.slice(0, 5).map(x => x.item).join(', ')}{items.length > 5 ? '...' : ''}</small></span></button>)}</div></div>;
}
