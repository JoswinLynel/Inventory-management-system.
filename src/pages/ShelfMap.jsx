import React, { useEffect, useState } from 'react';
import { Camera, Plus, Trash2 } from 'lucide-react';
import { useApp, Rack, Lockers, Tag, Pic, Empty, PickFile, Btn, Tabs, Status, plural, Modal, Confirm } from '../ui.jsx';
import { photoUrl } from '#api';

export default function ShelfMap({ arg }) {
  const { state, ix, can, act, openItem, editItem } = useApp(), walls = state.settings.walls;
  const [code, setCode] = useState(arg?.code || 'A1L'), l = ix.byCode.get(code) || ix.locs[0], [zoom, setZoom] = useState(false), [ask, setAsk] = useState(null);
  useEffect(() => { if (arg?.code) setCode(arg.code); }, [arg]);
  const wall = walls.find(w => w.code === l.wall), xs = ix.byLoc.get(l.code) || [], groups = [...new Set(xs.map(x => x.box))].map(b => [b, xs.filter(x => x.box === b)]);
  const shot = state.photos.find(p => p.kind === 'shelf' && p.ref === l.code), whole = wall && state.photos.find(p => p.kind === 'wall' && p.ref === wall.code);
  const addPic = (kind, ref, old) => (old ? can('photos.edit') : can('photos.add')) && <PickFile small icon={Camera} onPick={q => act('photos/add', { ...q, kind, ref }, 'Picture saved')}>{old ? 'New picture' : 'Add picture'}</PickFile>;
  const removePic = p => p && can('photos.delete') && <Btn small kind="ghost" icon={Trash2} onClick={() => setAsk(p)}>Remove picture</Btn>;
  return <div className="page"><header className="page-head"><div><h1>Shelves</h1><p className="dim">Stand facing the wall. Shelf 1 is at the top.</p></div>
    <Tabs label="Wall" value={l.wall} onChange={v => setCode(v === 'Locker' ? state.settings.lockers[0].code : ix.locs.find(q => q.wall === v).code)} options={[...walls.map(w => [w.code, `Wall ${w.code}`]), ...(state.settings.lockers.length ? [['Locker', 'Lockers']] : [])]} /></header>
    <div className="map"><section className="card">{wall ? <Rack wall={wall} mark={l.code} onPick={setCode} size="large" /> : <Lockers mark={l.code} onPick={setCode} />}
      {wall && <div className="wall-pic"><div className="card-head"><h3>Wall {wall.code} photo</h3><div className="row">{addPic('wall', wall.code, whole)}{removePic(whole)}</div></div>{whole ? <button type="button" className="shot" aria-label="Enlarge wall photo" onClick={() => setZoom(true)}><img src={photoUrl(whole)} alt={`Wall ${wall.code}`} /></button> : <p className="dim">No photo of this wall yet. It will also go into the exported sheet.</p>}</div>}</section>
      <section className="card"><div className="card-head"><div><h2>{l.say}</h2><p className="dim">{plural(groups.length, 'box', 'boxes')}, {plural(xs.length, 'item')}{state.settings.shelfNotes?.[l.code] ? ` · ${state.settings.shelfNotes[l.code]}` : ''}</p></div><Tag code={l.code} /></div>
        <div className="row">{addPic('shelf', l.code, shot)}{removePic(shot)}{can('items.add') && <Btn small icon={Plus} onClick={() => editItem({ loc: l.code })}>Add item here</Btn>}</div>{shot && <img className="shelf-shot" src={photoUrl(shot)} alt={l.say} />}
        {groups.map(([b, items]) => <article className="crate" key={b}><Pic p={ix.pics(items[0])[0]} /><div><h3>{b}</h3>{items.map(x => <button type="button" key={x.id} onClick={() => openItem(x.id)}><span>{x.item}</span>{x.qty !== null && <b>{x.qty}</b>}{x.status === 'Check label' && <Status s={x.status} />}</button>)}</div></article>)}
        {!groups.length && <Empty title="Nothing logged here yet" />}</section></div>
    {ask && <Confirm danger title={`Remove the photo of ${ask.kind === 'wall' ? `Wall ${ask.ref}` : ask.ref}?`} yes="Remove picture" onClose={() => setAsk(null)} onYes={() => act('photos/delete', { id: ask.id }, 'Picture removed')}>This cannot be undone.</Confirm>}
    {zoom && <Modal wide title={`Wall ${wall.code}`} onClose={() => setZoom(false)}><img className="big" src={photoUrl(whole)} alt={`Wall ${wall.code}`} /></Modal>}</div>;
}
