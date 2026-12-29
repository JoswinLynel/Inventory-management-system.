import React, { useEffect, useMemo, useState } from 'react';
import { Plus, List, LayoutGrid, Pencil, MoveRight, Trash2, TriangleAlert, Camera, ChevronLeft, ChevronRight, Star, BadgeCheck, PackagePlus, Replace, Tag as Tag2 } from 'lucide-react';
import { useApp, SearchBox, Btn, Tag, Status, Pic, Empty, Field, Modal, Confirm, Stepper, PickFile, LocSelect, Where, ago, plural, cx, CountInput, useGlide } from '../ui.jsx';
import { STATUSES } from '../../shared/permissions.js';
import { photoUrl } from '#api';

export default function Stock({ arg }) {
  const { state, ix, can, openItem, editItem, act } = useApp();
  const blank = { q: '', wall: '', cat: '', status: '', only: '', box: '' }, [f, setF] = useState({ ...blank, ...arg }), [view, setView] = useState('list');
  useEffect(() => setF({ ...blank, ...arg }), [arg]);
  const set = k => v => setF({ ...f, [k]: v?.target ? v.target.value : v });
  const rows = useMemo(() => ix.find(f.q).filter(x => (!f.wall || ix.byCode.get(x.loc)?.wall === f.wall) && (!f.cat || (f.cat === '-' ? !x.cat : x.cat === f.cat)) && (!f.status || x.status === f.status) && (!f.box || x.box === f.box) &&
    (f.only !== 'low' || ix.low(x)) && (f.only !== 'todo' || x.qty === null) && (f.only !== 'nopic' || !ix.pics(x).length)), [ix, f]);
  const layout = useGlide(view), filtered = Object.values(f).some(Boolean);
  return <div className="page"><header className="page-head"><div><h1>Stock</h1><p className="dim">{filtered ? `${rows.length} of ${plural(ix.items.length, 'item')}` : plural(ix.items.length, 'item')}</p></div>
    <div className="row"><div ref={layout} className="tabs icons" role="group" aria-label="Layout"><button type="button" aria-pressed={view === 'list'} aria-label="List" onClick={() => setView('list')}><List size={18} /></button><button type="button" aria-pressed={view === 'grid'} aria-label="Pictures" onClick={() => setView('grid')}><LayoutGrid size={18} /></button></div>
      {can('items.add') && <Btn kind="main" icon={Plus} onClick={() => editItem(f.box ? { box: f.box, loc: rows[0]?.loc } : {})}>Add item</Btn>}</div></header>
    <div className="filters"><SearchBox value={f.q} onChange={set('q')} placeholder="Name, box, shelf or note" />
      <div className="selects"><select aria-label="Wall" value={f.wall} onChange={set('wall')}><option value="">All walls</option>{state.settings.walls.map(w => <option key={w.code} value={w.code}>Wall {w.code}</option>)}<option value="Locker">Lockers</option></select>
      <select aria-label="Category" value={f.cat} onChange={set('cat')}><option value="">All categories</option>{state.settings.categories.map(c => <option key={c}>{c}</option>)}<option value="-">No category</option></select>
      <select aria-label="Status" value={f.status} onChange={set('status')}><option value="">Any status</option>{STATUSES.map(c => <option key={c}>{c}</option>)}</select>
      <select aria-label="More" value={f.only} onChange={set('only')}><option value="">Everything</option><option value="todo">Not counted</option><option value="low">Running low</option><option value="nopic">No picture</option></select></div>
      {f.box && <span className="pill">Box {f.box}</span>}{filtered && <Btn small kind="ghost" onClick={() => setF(blank)}>Clear</Btn>}</div>
    {!rows.length && <Empty title="Nothing matches">Try a shorter word, or clear the filters.</Empty>}
    {rows.length > 0 && view === 'grid' && <div className="grid">{rows.map(x => <button type="button" className="tile" key={x.id} onClick={() => openItem(x.id)}><Pic p={ix.pics(x)[0]} /><span className="tile-tag"><Tag code={x.loc} /></span><b>{x.item}</b><small>{x.box}</small></button>)}</div>}
    {rows.length > 0 && view === 'list' && <table className="stock"><thead><tr><th>Item</th><th>Where</th><th className="n">Quantity</th><th>Category</th><th>Status</th></tr></thead><tbody>{rows.map(x => <tr key={x.id} onClick={() => openItem(x.id)}>
      <td className="who"><Pic p={ix.pics(x)[0]} /><span><button type="button" className="link" onClick={e => { e.stopPropagation(); openItem(x.id); }}>{x.item}</button><small>{x.box}</small></span></td><td className="loc"><Tag code={x.loc} /></td>
      <td className="n" onClick={e => e.stopPropagation()}>{can('items.count') ? <CountInput value={x.qty} label={`Quantity of ${x.item}`} onSave={qty => act('items/count', { id: x.id, qty }, 'Count saved')} /> : <span className={cx(ix.low(x) && 'amber')}>{x.qty ?? <span className="dim">Not counted</span>}</span>}</td>
      <td className="cat">{x.cat}</td><td className="st"><Status s={x.status} /></td></tr>)}</tbody></table>}
  </div>;
}

export function ItemDrawer({ item: x, onClose }) {
  const { ix, state, can, act, admin, editItem, report, go, openItem, me } = useApp(), pics = ix.pics(x), [i, setI] = useState(0), [ask, setAsk] = useState(null), [zoom, setZoom] = useState(false);
  const p = pics[Math.min(i, pics.length - 1)], inBox = ix.items.filter(y => y.box === x.box && y.id !== x.id), history = state.activity.filter(a => a.itemId === x.id).slice(0, 8);
  const send = pic => (pic.replace ? act('photos/replace', { id: p.id, ...pic }, 'Picture replaced') : act('photos/add', { ...pic, boxes: [x.box], itemId: x.id }, 'Picture added').then(r => r && setI(0)));
  return <Modal side title={x.item} onClose={onClose} foot={<>{can('problems.report') && <Btn icon={TriangleAlert} onClick={() => report(x)}>Report a problem</Btn>}{can('items.delete') && <Btn kind="danger ghost" icon={Trash2} onClick={() => setAsk('delete')}>Remove</Btn>}</>}>
    <div className="gallery">{p ? <button type="button" className="shot" aria-label="Enlarge picture" onClick={() => setZoom(true)}><img key={photoUrl(p)} src={photoUrl(p)} alt={`Box ${x.box}`} /></button> : <div className="shot none">No picture yet</div>}
      {pics.length > 1 && <div className="flip"><Btn icon={ChevronLeft} aria-label="Previous picture" onClick={() => setI((i - 1 + pics.length) % pics.length)} /><span>{i + 1} of {pics.length}</span><Btn icon={ChevronRight} aria-label="Next picture" onClick={() => setI((i + 1) % pics.length)} /></div>}</div>
    <div className="row pic-tools">{can('photos.add') && <PickFile small icon={Camera} onPick={send}>Add picture</PickFile>}{p && can('photos.edit') && <PickFile small icon={Replace} onPick={q => send({ ...q, replace: true })}>Replace</PickFile>}
      {p && can('photos.edit') && p.id !== x.photo && <Btn small icon={Star} onClick={() => act('photos/update', { id: p.id, itemId: x.id }, 'Main picture set').then(() => setI(0))}>Make main</Btn>}{p && can('photos.edit') && <Btn small icon={Pencil} onClick={() => setAsk('caption')}>Edit details</Btn>}{p && can('photos.delete') && <Btn small kind="ghost" icon={Trash2} onClick={() => setAsk('photo')}>Remove picture</Btn>}</div>
    <Where code={x.loc} />
    <dl className="facts"><div><dt>Box</dt><dd>{x.box}</dd></div><div><dt>Quantity</dt><dd>{can('items.count') ? <Stepper label="Quantity" value={x.qty} onChange={qty => act('items/count', { id: x.id, qty })} step={d => act('items/count', { id: x.id, delta: d })} /> : x.qty ?? 'Not counted yet'}{ix.low(x) && <span className="amber"> Running low</span>}</dd></div>
      <div><dt>Status</dt><dd><Status s={x.status} />{can('items.count') && x.status === 'Counted' && (admin || x.countedBy !== me.name) && <Btn small icon={BadgeCheck} onClick={() => act('items/count', { id: x.id, status: 'Verified' }, 'Verified')}>Verify</Btn>}{can('items.count') && x.status === 'Check label' && <Btn small icon={BadgeCheck} onClick={() => act('items/count', { id: x.id, status: x.qty === null ? 'To count' : 'Counted' }, 'Label sorted')}>Label is fixed</Btn>}</dd></div>
      <div><dt>Category</dt><dd>{x.cat || 'None'}</dd></div>{x.min !== null && x.min !== undefined && <div><dt>Low-stock level</dt><dd>{x.min}</dd></div>}{x.note && <div className="full"><dt>Notes</dt><dd>{x.note}</dd></div>}</dl>
    <div className="row">{(can('items.edit') || can('items.move') || can('items.count')) && <Btn icon={Pencil} onClick={() => editItem(x)}>Edit</Btn>}{can('items.move') && <Btn icon={MoveRight} onClick={() => setAsk('move')}>Move box</Btn>}{can('items.edit') && <Btn icon={Tag2} onClick={() => setAsk('rename')}>Rename box</Btn>}{can('packing.manage') && <Btn icon={PackagePlus} onClick={() => setAsk('pack')}>Add to a list</Btn>}</div>
    {inBox.length > 0 && <section><h3>Also in this box</h3>{inBox.map(y => <button type="button" className="line" key={y.id} onClick={() => openItem(y.id)}><span><b>{y.item}</b></span>{y.loc !== x.loc && <Tag code={y.loc} />}</button>)}</section>}
    {history.length > 0 && <section><h3>History</h3><ul className="feed">{history.map(a => <li key={a.id}><span><b>{a.who}</b> {a.verb}{a.detail ? `: ${a.detail}` : ''}</span><small>{ago(a.at)}</small></li>)}</ul></section>}
    <p className="dim small-text">Last changed by {x.updatedBy}, {ago(x.updatedAt).toLowerCase()}</p>
    {zoom && p && <Modal wide title={p.label || p.boxes?.join(', ')} onClose={() => setZoom(false)}><img className="big" src={photoUrl(p)} alt={`Box ${x.box}`} />{p.caption && <p>{p.caption}</p>}{p.note && <p className="dim">{p.note}</p>}</Modal>}
    {ask === 'delete' && <Confirm danger title={`Remove ${x.item}?`} yes="Remove" onClose={() => setAsk(null)} onYes={() => act('items/delete', { id: x.id }, 'Moved to the bin')}>It goes to the bin, where an admin can restore it.</Confirm>}
    {ask === 'photo' && <Confirm danger title="Remove this picture?" yes="Remove picture" onClose={() => setAsk(null)} onYes={() => act('photos/delete', { id: p.id }, 'Picture removed').then(() => setI(0))}>{p.boxes.length > 1 ? `It is also the picture for ${p.boxes.filter(b => b !== x.box).join(', ')}. ` : ''}This cannot be undone.</Confirm>}
    {ask === 'caption' && <EditPicture p={p} onClose={() => setAsk(null)} />}
    {ask === 'move' && <MoveBox x={x} onClose={() => setAsk(null)} />}{ask === 'rename' && <RenameBox x={x} onClose={() => setAsk(null)} />}{ask === 'pack' && <AddToList x={x} onClose={() => setAsk(null)} />}
  </Modal>;
}
function EditPicture({ p, onClose }) {
  const { act, ix, toast } = useApp(), [caption, setCaption] = useState(p.caption || ''), [boxes, setBoxes] = useState(p.boxes), [add, setAdd] = useState(''), known = [...new Set(ix.items.map(x => x.box))];
  const put = e => { e.preventDefault(); const b = add.trim(); if (!known.includes(b)) return toast(`There is no box called "${b}".`, true); setBoxes([...new Set([...boxes, b])]); setAdd(''); };
  const same = boxes.join('\n') === p.boxes.join('\n'), save = async () => { if (await act('photos/update', { id: p.id, caption, ...(same ? {} : { boxes }) }, 'Picture details saved')) onClose(); };
  return <Modal title="Edit picture details" onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="main" disabled={!boxes.length || !!add.trim()} onClick={save}>Save</Btn></>}>
    <div className="stack"><Field label="Caption" hint="Shown under the large picture and in the exported sheet"><input value={caption} maxLength={300} onChange={e => setCaption(e.target.value)} /></Field>
      <div><h3>Boxes in this picture</h3>{boxes.map(b => <div className="line" key={b}><span><b>{b}</b></span><Btn small kind="ghost" icon={Trash2} aria-label={`${b} is not in this picture`} onClick={() => setBoxes(boxes.filter(q => q !== b))} /></div>)}{!boxes.length && <p className="dim">Add at least one box.</p>}</div>
      <form className="row" onSubmit={put}><input aria-label="Add a box" value={add} onChange={e => setAdd(e.target.value)} list="picture-boxes" placeholder="Box ID" /><datalist id="picture-boxes">{known.filter(b => !boxes.includes(b)).map(b => <option key={b} value={b} />)}</datalist><Btn type="submit" icon={Plus} disabled={!add.trim()}>Add box</Btn></form></div></Modal>;
}
function MoveBox({ x, onClose }) {
  const { act, ix } = useApp(), [to, setTo] = useState(''), n = ix.items.filter(y => y.box === x.box && y.loc === x.loc).length;
  return <Modal title={`Move ${x.box}`} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="main" disabled={!to || to === x.loc} onClick={async () => { if (await act('boxes/move', { box: x.box, from: x.loc, to }, `Moved to ${to}`)) onClose(); }}>Move</Btn></>}>
    <div className="stack"><p>Everything in this box moves with it ({plural(n, 'item')}).</p><Field label="New place"><LocSelect value={to} onChange={setTo} /></Field></div></Modal>;
}
function RenameBox({ x, onClose }) {
  const { act, ix } = useApp(), [to, setTo] = useState(x.box), n = ix.items.filter(y => y.box === x.box && y.loc === x.loc).length;
  return <Modal title={`Rename ${x.box}`} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="main" disabled={!to.trim() || to.trim() === x.box} onClick={async () => { if (await act('boxes/rename', { box: x.box, loc: x.loc, to }, 'Box renamed')) onClose(); }}>Rename</Btn></>}>
    <div className="stack"><p>Changes the name for everything in this box ({plural(n, 'item')}) and its pictures. Write the same name on the box.</p><Field label="New box ID"><input value={to} onChange={e => setTo(e.target.value)} autoFocus /></Field></div></Modal>;
}
function AddToList({ x, onClose }) {
  const { state, act, go } = useApp(), open = state.lists.filter(l => l.status === 'open').sort((a, b) => a.template - b.template || (a.date || '9').localeCompare(b.date || '9')), [id, setId] = useState(open[0]?.id || ''), [need, setNeed] = useState(1), l = open.find(q => q.id === id);
  return <Modal title={`Add ${x.item} to a list`} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="main" disabled={!l} onClick={async () => { if (await act('lists/save', { ...l, lines: [...l.lines, { itemId: x.id, need }] }, `Added to ${l.title}`)) onClose(); }}>Add</Btn></>}>
    {open.length ? <div className="stack"><Field label="Packing list"><select value={id} onChange={e => setId(e.target.value)}>{open.map(q => <option key={q.id} value={q.id}>{q.title}{q.template ? ' (experiment)' : ''}</option>)}</select></Field><Field label="How many"><input type="number" min="1" value={need} onChange={e => setNeed(e.target.value)} /></Field></div>
      : <Empty title="No open lists yet"><Btn onClick={() => go('packing')}>Make one</Btn></Empty>}</Modal>;
}
export function ItemForm({ start, onClose }) {
  const { act, can, state, ix, openItem } = useApp(), old = !!start.id;
  const [f, setF] = useState({ item: '', box: '', loc: '', cat: '', note: '', qty: '', min: '', status: 'To count', ...Object.fromEntries(Object.entries(start).map(([k, v]) => [k, v ?? ''])) }), [pic, setPic] = useState(null), [base, setBase] = useState(start), [clash, setClash] = useState(false), live = ix.byId.get(start.id);
  // Someone else saved first: take in their changes, keep what was typed here, and let the next Save through.
  useEffect(() => { if (!clash || !live || live.v === base.v) return; setF(q => Object.fromEntries(Object.entries(q).map(([k, v]) => [k, String(v) === String(base[k] ?? '') ? live[k] ?? '' : v]))); setBase(live); setClash(false); }, [clash, live, base]);
  const set = k => e => setF({ ...f, [k]: e?.target ? e.target.value : e }), locked = k => old && !can(k), boxes = useMemo(() => [...new Set(ix.items.map(x => x.box))], [ix]);
  const setBox = e => { const box = e.target.value, known = !old && ix.items.find(x => x.box === box); setF({ ...f, box, ...(known ? { loc: known.loc } : {}) }); };
  const save = async e => {
    e.preventDefault();
    const { item, box, loc, cat, note, qty, min, status } = f, r = await act('items/save', { ...(old ? { id: start.id, v: base.v } : {}), item, box, loc, cat, note, qty: qty === '' ? null : Number(qty), min: min === '' ? null : Number(min), status }, old ? 'Saved' : 'Item added', e => setClash(old && e.status === 409));
    if (!r) return; if (pic) await act('photos/add', { ...pic, boxes: [box.trim()], itemId: r.id }); onClose(); if (!old) openItem(r.id);
  };
  return <Modal title={old ? `Edit ${start.item}` : 'Add an item'} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn kind="main" type="submit" form="item-form">{old ? 'Save' : 'Add item'}</Btn></>}><form id="item-form" className="form" onSubmit={save}>
    <Field label="Item"><input value={f.item} onChange={set('item')} required disabled={locked('items.edit')} autoFocus={!old} placeholder="Glue guns" /></Field>
    <Field label="Box ID" hint="As written on the box label"><input value={f.box} onChange={setBox} required disabled={locked('items.edit')} list="boxes" placeholder="A4-1-LEFT" /><datalist id="boxes">{boxes.map(b => <option key={b} value={b} />)}</datalist></Field>
    <Field label="Place"><LocSelect value={f.loc} onChange={set('loc')} required disabled={locked('items.move')} /></Field>
    <Field label="Category"><select value={f.cat} onChange={set('cat')} disabled={locked('items.edit')}><option value="">None</option>{state.settings.categories.map(c => <option key={c}>{c}</option>)}</select></Field>
    <Field label="Quantity" hint="Leave empty if not counted"><input type="number" min="0" step="1" value={f.qty} onChange={set('qty')} disabled={locked('items.count')} /></Field>
    <Field label="Low-stock level" hint="Shows as running low at this number"><input type="number" min="0" step="1" value={f.min} onChange={set('min')} disabled={locked('items.edit')} /></Field>
    {old && <Field label="Status"><select value={f.status} onChange={set('status')} disabled={locked('items.count')}>{STATUSES.map(s => <option key={s}>{s}</option>)}</select></Field>}
    <Field label="Notes"><textarea rows="2" value={f.note} onChange={set('note')} disabled={locked('items.edit')} /></Field>
    {!old && can('photos.add') && <div className="row full"><PickFile icon={Camera} onPick={setPic}>{pic ? 'Change picture' : 'Add a picture'}</PickFile>{pic && <img className="thumb" src={pic.data} alt="New picture" />}</div>}</form></Modal>;
}
