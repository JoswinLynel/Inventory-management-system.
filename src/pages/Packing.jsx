import React, { useEffect, useState } from 'react';
import { Plus, Check, Pencil, Trash2, ArrowLeft, PackageCheck, Undo2, Copy } from 'lucide-react';
import { useApp, Btn, Tabs, Bar, Empty, Field, Modal, Confirm, Tag, Pic, SearchBox, dayName, ago, plural, cx } from '../ui.jsx';

const experiments = lists => lists.filter(l => l.template).sort((a, b) => !!b.always - !!a.always || a.title.localeCompare(b.title));
const groupsOf = children => Math.ceil(children / 3) || 1;   // three children share a tray

export default function Packing({ arg }) {
  const { state, can, me } = useApp(), [tab, setTab] = useState('open'), [openId, setOpen] = useState(arg?.open || null), [edit, setEdit] = useState(null);
  useEffect(() => { setOpen(arg?.open || null); }, [arg]);
  const all = state.lists, groups = { open: all.filter(l => !l.template && l.status === 'open').sort((a, b) => (a.date || '9').localeCompare(b.date || '9')), packed: all.filter(l => l.status === 'packed'), returned: all.filter(l => l.status === 'returned').reverse(), experiments: experiments(all) };
  const list = all.find(l => l.id === openId);
  if (list && !list.template) return <><JobView list={list} back={() => setOpen(null)} onEdit={() => setEdit(list)} />{edit && <ListForm start={edit} onClose={() => setEdit(null)} />}</>;
  const name = id => state.people.find(p => p.id === id)?.name;
  return <div className="page"><header className="page-head"><div><h1>Packing</h1><p className="dim">Lists for birthday parties, clubs and camps, in walking order.</p></div>{can('packing.manage') && <Btn kind="main" icon={Plus} onClick={() => setEdit({ template: tab === 'experiments' })}>{tab === 'experiments' ? 'New experiment' : 'New list'}</Btn>}</header>
    <Tabs label="Lists" value={tab} onChange={setTab} options={[['open', 'To pack', groups.open.length], ['packed', 'Out', groups.packed.length], ['returned', 'Back', groups.returned.length], ...(can('packing.manage') ? [['experiments', 'Experiments', groups.experiments.length]] : [])]} />
    <div className="jobs">{groups[tab].map(l => { const d = l.lines.filter(x => x.packed).length, use = () => (l.template ? setEdit(l) : setOpen(l.id));
      return <article className="card job" key={l.id}><button type="button" onClick={use}><h2>{l.title}</h2><p className="dim">{l.template ? `${plural(l.lines.length, 'thing')} to pack${l.always ? ' · on every new list' : ''}` : `${dayName(l.date)}${l.assignee ? ` · ${l.assignee === me.id ? 'for you' : name(l.assignee) || ''}` : ''}`}</p>{!l.template && <><Bar value={d / (l.lines.length || 1)} label={`${d} of ${l.lines.length}`} /><small>{d} of {l.lines.length} packed</small></>}</button>
        {l.template && <Btn icon={Copy} small onClick={() => setEdit({ use: l })}>Start a list from this</Btn>}</article>; })}</div>
    {!groups[tab].length && <Empty title={{ open: 'Nothing to pack', packed: 'Nothing is out', returned: 'Nothing has come back yet', experiments: 'No experiments yet' }[tab]}>{tab === 'open' && can('packing.manage') ? 'Make a list and choose its experiments.' : tab === 'experiments' ? 'Save what each experiment needs once, then add it to any list.' : ''}</Empty>}
    {edit && <ListForm start={edit} onClose={() => setEdit(null)} onSaved={r => r && !edit.id && !edit.template && setOpen(r)} />}</div>;
}

function JobView({ list, back, onEdit }) {
  const { ix, act, can, openItem, state } = useApp(), [ask, setAsk] = useState(null), open = list.status === 'open', use = can('packing.use');
  const lines = [...list.lines].sort((a, b) => (ix.byCode.get(ix.byId.get(a.itemId)?.loc)?.i ?? 999) - (ix.byCode.get(ix.byId.get(b.itemId)?.loc)?.i ?? 999));
  // With experiments on the list, each one is packed on its own. Without them, the list goes shelf by shelf.
  const parts = lines.some(l => l.part), sect = l => (parts ? l.part : ix.byId.get(l.itemId)?.loc) || '', stops = [...new Set((parts ? list.lines : lines).map(sect))].sort((a, b) => (parts ? !a - !b : 0)), done = lines.filter(l => l.packed).length;
  return <div className="page narrow"><Btn kind="ghost" icon={ArrowLeft} onClick={back}>All lists</Btn>
    <header className="page-head"><div><h1>{list.title}</h1><p className="dim">{dayName(list.date)}{list.assignee ? ` · ${state.people.find(p => p.id === list.assignee)?.name || ''}` : ''}{list.children ? ` · ${plural(list.children, 'child', 'children')}, ${plural(groupsOf(list.children), 'group')}` : ''}{list.status !== 'open' ? ` · packed by ${list.packedBy}, ${ago(list.packedAt).toLowerCase()}` : ''}</p></div>
      {can('packing.manage') && <div className="row">{open && <Btn icon={Pencil} onClick={onEdit}>Edit</Btn>}<Btn kind="danger ghost" icon={Trash2} aria-label="Delete list" onClick={() => setAsk('delete')} /></div>}</header>
    {list.note && <p className="note">{list.note}</p>}
    <div className="job-bar"><Bar value={done / (lines.length || 1)} label={`${done} of ${lines.length} packed`} /><b>{done} of {lines.length}</b></div>
    {stops.map(code => <section className="stop" key={code}><h2>{parts ? <>{code || 'Also pack'}<small className="dim">{lines.filter(l => sect(l) === code && l.packed).length} of {lines.filter(l => sect(l) === code).length}</small></> : code ? <><Tag code={code} />{ix.byCode.get(code)?.say}</> : 'Not on the shelves'}</h2>
      {lines.filter(l => sect(l) === code).map(l => { const x = ix.byId.get(l.itemId), short = x && open && !l.packed && l.need && x.qty !== null && x.qty < lines.reduce((n, q) => n + (q.itemId === l.itemId ? q.need : 0), 0);
        return <div className={cx('pack', l.packed && 'done')} key={l.id}><button type="button" role="checkbox" aria-checked={l.packed} aria-label={`${l.name} packed${l.part ? ` for ${l.part}` : ''}`} disabled={!open || !use} onClick={() => act('lists/tick', { id: list.id, line: l.id, packed: !l.packed })}><Check size={22} /></button>
          {x && <button type="button" className="peek" aria-label={`Show ${l.name}`} onClick={() => openItem(x.id)}><Pic p={ix.pics(x)[0]} /></button>}
          <span><b>{l.need ? `${l.need} × ` : ''}{l.name}</b><small>{x ? x.box : l.itemId ? 'No longer in stock list' : 'Not in the stock list'}{l.each && l.need !== l.each ? ` · ${l.each} per group` : ''}{l.packed && l.by ? ` · ${l.by}` : ''}{list.status === 'returned' && l.taken ? ` · ${l.back} of ${l.taken} came back` : ''}</small>{short && <small className="amber">Only {x.qty} in stock</small>}</span>{parts && x && <Tag code={x.loc} />}</div>; })}</section>)}
    {!lines.length && <Empty title="This list is empty">{can('packing.manage') ? 'Edit it to add items.' : ''}</Empty>}
    {use && open && lines.length > 0 && <div className="finish"><Btn kind="main" icon={PackageCheck} disabled={!done} onClick={() => setAsk('finish')}>Finish packing</Btn></div>}
    {use && list.status === 'packed' && <div className="finish"><Btn kind="main" icon={Undo2} onClick={() => setAsk('return')}>Bring back to the shelves</Btn></div>}
    {ask === 'delete' && <Confirm danger title={`Delete ${list.title}?`} yes="Delete list" onClose={() => setAsk(null)} onYes={() => act('lists/delete', { id: list.id }, 'List deleted').then(r => r && back())}>Stock numbers stay as they are. This cannot be undone.</Confirm>}
    {ask === 'finish' && <Confirm title="Finish packing?" yes="Finish" onClose={() => setAsk(null)} onYes={() => act('lists/finish', { id: list.id }, 'Packed. Stock updated')}>{done < lines.length ? `${plural(lines.length - done, 'line')} not ticked. ` : ''}Counted items will be taken off the stock numbers.</Confirm>}
    {ask === 'return' && <Return list={list} onClose={() => setAsk(null)} />}</div>;
}
function Return({ list, onClose }) {
  const { act } = useApp(), out = list.lines.filter(l => l.taken), [back, setBack] = useState(Object.fromEntries(out.map(l => [l.id, l.taken])));
  return <Modal title="What came back?" onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="main" onClick={async () => { if (await act('lists/return', { id: list.id, back }, 'Back on the shelves')) onClose(); }}>Put back</Btn></>}>
    {out.length ? <div className="stack"><p>Lower the number for anything that was used up.</p>{out.map(l => <label className="inline" key={l.id}><span>{l.name}<small>{l.part ? `${l.part} · ` : ''}{l.taken} went out</small></span><input className="num" type="number" min="0" max={l.taken} value={back[l.id]} onChange={e => setBack({ ...back, [l.id]: e.target.value })} /></label>)}</div>
      : <p>None of these items had a counted quantity, so no numbers will change. This marks the list as back.</p>}</Modal>;
}
function ListForm({ start: { use, ...start }, onClose, onSaved }) {
  const { act, state, ix } = useApp(), all = experiments(state.lists);
  // A copy, so changing an experiment later leaves the lists already made alone.
  const linesOf = t => t.lines.map(({ itemId, name, need, each }) => ({ itemId: ix.byId.has(itemId) ? itemId : null, name, need, each, part: t.title }));
  const [f, setF] = useState(() => ({ title: '', date: '', note: '', assignee: '', children: '', lines: start.id || start.template ? [] : all.filter(t => t.always || t.id === use?.id).flatMap(linesOf), ...start })), [q, setQ] = useState('');
  const [base, setBase] = useState(start), [clash, setClash] = useState(false), [ask, setAsk] = useState(false), live = state.lists.find(l => l.id === start.id);
  // Someone else saved first: take in their changes, keep what was changed here, and let the next Save through.
  useEffect(() => {
    if (!clash || !live || live.v === base.v) return;
    const was = new Map(base.lines.map(l => [l.id, l])), is = new Map(live.lines.map(l => [l.id, l]));
    setF(f => ({ ...f, ...Object.fromEntries(['title', 'date', 'note', 'assignee', 'children', 'always'].map(k => [k, (f[k] || '') === (base[k] || '') ? live[k] : f[k]])), v: live.v,
      lines: [...f.lines.filter(l => !l.id || is.has(l.id)).map(l => (l.id && l.need === was.get(l.id)?.need && l.each === was.get(l.id)?.each ? is.get(l.id) : l)), ...live.lines.filter(l => !was.has(l.id) && !f.lines.some(m => (m.part || '') === (l.part || '') && (l.itemId ? m.itemId === l.itemId : l.part && m.name === l.name)))] }));
    setBase(live); setClash(false);
  }, [clash, live, base]);
  const hits = q.trim() ? ix.find(q).filter(x => !f.lines.some(l => l.itemId === x.id && !l.part)).slice(0, 6) : [];
  const add = l => { setF({ ...f, lines: [...f.lines, { need: 1, ...l }] }); setQ(''); }, setLine = (i, l) => setF({ ...f, lines: f.lines.map((x, j) => (j === i ? { ...x, ...l } : x)) });
  const kind = f.template ? 'experiment' : 'packing list', groups = groupsOf(f.children), total = l => (f.template || l.each == null ? l.need : l.each * groups);
  const has = t => f.lines.some(l => l.part === t.title), flip = t => setF({ ...f, lines: has(t) ? f.lines.filter(l => l.part !== t.title) : [...f.lines, ...linesOf(t)] });
  // In an experiment the amount is for one group or for the whole party. On a list, typing an amount by hand keeps it as typed.
  const row = (l, i) => { const x = ix.byId.get(l.itemId), name = l.name || x?.item; return <div className="edit-line" key={l.id || (l.part || '') + (l.itemId || l.name + i)}><input className="num" type="number" min="1" aria-label={`How many ${name}`} value={total(l) ?? ''} onChange={e => setLine(i, { need: e.target.value, each: f.template && l.each != null ? e.target.value : null })} />
    <span><b>{x?.item || l.name}</b><small>{x ? x.box : 'Not in the stock list'}{!f.template && l.each ? ` · ${l.each} per group` : ''}</small>{f.template && <label className="tick"><input type="checkbox" aria-label={`${name} per group`} checked={l.each != null} onChange={e => setLine(i, { each: e.target.checked ? l.need || 1 : null, need: l.need || (e.target.checked ? 1 : null) })} /> Per group</label>}</span>
    {x && <Tag code={x.loc} />}<Btn small kind="ghost" icon={Trash2} aria-label={`Take ${name} off the list`} onClick={() => setF({ ...f, lines: f.lines.filter((_, j) => j !== i) })} /></div>; };
  const rows = part => f.lines.map((l, i) => ((l.part || '') === part ? row(l, i) : null));
  return <Modal wide title={start.id ? `Edit ${kind}` : `New ${kind}`} onClose={onClose} foot={<>{start.id && f.template && <Btn kind="danger ghost" onClick={() => setAsk(true)}>Delete experiment</Btn>}<Btn onClick={onClose}>Cancel</Btn><Btn kind="main" disabled={!f.title.trim()} onClick={async () => { const r = await act('lists/save', { ...f, assignee: f.assignee || null, lines: f.lines.map(l => ({ ...l, need: Number(total(l)) || null, each: Number(l.each) || null })) }, f.template ? 'Experiment saved' : 'List saved', e => setClash(!!start.id && e.status === 409)); if (r) { onClose(); onSaved?.(r.id); } }}>Save</Btn></>}>
    <div className="form"><Field label="Name"><input value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder={f.template ? 'Slime' : "Maya's birthday party"} /></Field>
      {!f.template && <><Field label="Date"><input type="date" value={f.date} onChange={e => setF({ ...f, date: e.target.value })} /></Field><Field label="Children" hint={f.children ? `${plural(groups, 'group')} of up to 3` : 'Works out the amounts, 3 to a group'}><input type="number" min="1" value={f.children ?? ''} onChange={e => setF({ ...f, children: e.target.value })} /></Field><Field label="Who packs it"><select value={f.assignee || ''} onChange={e => setF({ ...f, assignee: e.target.value })}><option value="">Anyone</option>{state.people.filter(p => p.active !== false).map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field></>}
      <div className={f.template ? '' : 'full'}><Field label="Notes"><input value={f.note} onChange={e => setF({ ...f, note: e.target.value })} /></Field></div>
      {f.template ? <label className="tick full"><input type="checkbox" checked={!!f.always} onChange={e => setF({ ...f, always: e.target.checked })} /> Put on every new list</label>
        : all.length > 0 && <div className="full"><h3>Experiments</h3><div className="chips" role="group" aria-label="Experiments">{all.map(t => <button type="button" key={t.id} aria-pressed={has(t)} onClick={() => flip(t)}>{t.title}</button>)}</div></div>}
      <div className="full"><h3>What to pack</h3>{[...new Set(f.lines.map(l => l.part).filter(Boolean))].map(part => <details key={part}><summary><b>{part}</b><small className="dim">{plural(f.lines.filter(l => l.part === part).length, 'thing')}</small></summary>{rows(part)}</details>)}{rows('')}
        <SearchBox value={q} onChange={setQ} placeholder="Search stock to add" /><div className="adds">{hits.map(x => <button type="button" key={x.id} onClick={() => add({ itemId: x.id, name: x.item })}><Plus size={16} /><span>{x.item}<small>{x.box}</small></span><Tag code={x.loc} /></button>)}{q.trim() && <button type="button" onClick={() => add({ name: q.trim() })}><Plus size={16} /><span>Add "{q.trim()}" as a note<small>For things that are not on the shelves</small></span></button>}</div></div></div>
    {ask && <Confirm danger title={`Delete ${start.title}?`} yes="Delete experiment" onClose={() => setAsk(false)} onYes={() => act('lists/delete', { id: start.id }, 'Experiment deleted').then(r => r && onClose())}>Lists already made keep their things to pack. This cannot be undone.</Confirm>}</Modal>;
}
