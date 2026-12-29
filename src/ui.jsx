import React, { createContext, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { X, Search, Minus, Plus, Package } from 'lucide-react';
import { allLocations, wallLocations, LOCKER_COLOR } from '../shared/places.js';
import { photoUrl } from '#api';

export const Ctx = createContext(null);
export const useApp = () => useContext(Ctx);
export const cx = (...a) => a.filter(Boolean).join(' ');
export const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;

export function greeting(d = new Date()) { const h = d.getHours(); return h >= 5 && h < 12 ? 'Good morning' : h >= 12 && h < 17 ? 'Good afternoon' : h >= 17 && h < 22 ? 'Good evening' : 'Hello'; }
export function ago(t) {
  if (!t) return 'Never'; const s = (Date.now() - t) / 1000;
  if (s < 60) return 'Just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  const d = new Date(t), today = new Date(), time = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `Today, ${time}`;
  today.setDate(today.getDate() - 1); if (d.toDateString() === today.toDateString()) return `Yesterday, ${time}`;
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + `, ${time}`;
}
export function dayName(iso) {
  if (!iso) return 'No date'; const [y, m, d] = iso.split('-').map(Number), x = new Date(y, m - 1, d), t = new Date(); t.setHours(0, 0, 0, 0);
  const n = Math.round((x - t) / 864e5); if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday';
  return x.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', ...(x.getFullYear() !== t.getFullYear() ? { year: 'numeric' } : {}) });
}
// Shrinks a phone picture before it is sent.
export async function readPicture(file) {
  const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bmp) throw new Error("That picture can't be opened here. Try a JPEG or PNG.");
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return { data: c.toDataURL('image/jpeg', 0.82), w: c.width, h: c.height };
}

// Movement. Most of it is in styles.css; these are the parts CSS cannot do alone.
const still = matchMedia('(prefers-reduced-motion: reduce)'), EASE = 'cubic-bezier(.22, 1, .36, 1)';
// Slides the highlight from the button that had it to the one that has it now.
export function useGlide(on) {
  const box = useRef(), was = useRef();
  useLayoutEffect(() => {
    const b = box.current?.querySelector('[aria-pressed=true], [aria-current]'), a = was.current, z = was.current = b && { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth };
    if (a && z && !still.matches && (a.x !== z.x || a.y !== z.y)) b.animate([{ transform: `translate(${a.x - z.x}px, ${a.y - z.y}px) scaleX(${a.w / z.w})` }, { transform: 'none' }], { duration: 280, easing: EASE, pseudoElement: '::before' });
  }, [on]);
  return box;
}
// A number that counts up when it appears or someone comes back to it, and on from there when it changes.
export function Num({ n }) {
  const { back } = useApp(), [v, set] = useState(still.matches ? n : 0), at = useRef(v), was = useRef(back);
  useEffect(() => {
    if (still.matches) return set(n);
    if (was.current !== back) { was.current = back; at.current = 0; }
    const from = at.current, t0 = performance.now(); let id;
    const step = t => { const k = Math.min(1, Math.max(0, (t - t0) / 800)); set(at.current = Math.round(from + (n - from) * (1 - (1 - k) ** 3))); if (k < 1) id = requestAnimationFrame(step); };
    id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
  }, [n, back]);
  return v;
}
// React takes a closed window away at once, so a lifeless copy of it slides out instead.
function slideAway(d) {
  if (still.matches || !d?.open || !d.showPopover) return;
  const g = document.createElement('div'), r = d.getBoundingClientRect(), live = d.querySelectorAll('input, select, textarea');
  g.className = d.className + ' leaving'; g.inert = true; g.ariaHidden = 'true'; g.popover = 'manual'; g.append(d.firstChild.cloneNode(true));
  g.querySelectorAll('input, select, textarea').forEach((e, i) => { if (e.type !== 'file') e.value = live[i].value; }); g.querySelectorAll('dialog').forEach(e => e.remove());
  Object.assign(g.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  document.body.append(g); g.showPopover(); g.querySelector('.modal-body').scrollTop = d.querySelector('.modal-body').scrollTop;
  const to = d.matches('.side') ? 'translateX(100%)' : innerWidth <= 820 ? 'translateY(100%)' : 'translateY(10px)', o = { duration: 200, easing: 'ease-in', fill: 'forwards' };
  g.animate({ opacity: 0 }, { ...o, pseudoElement: '::backdrop' }); g.animate({ transform: to, ...(to.includes('100%') ? {} : { opacity: 0 }) }, o).finished.finally(() => g.remove());
}

// True when two words differ by one slip of the finger (two in long words).
function close(a, b) {
  const max = Math.min(a.length, b.length) > 7 ? 2 : 1; if (Math.abs(a.length - b.length) > max) return false;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] !== b[j - 1])); row = next; }
  return row[b.length] <= max;
}
// Everything the screens look up often.
export function useIndex(state) {
  return useMemo(() => {
    const locs = allLocations(state.settings), byCode = new Map(locs.map((l, i) => [l.code, { ...l, i }]));
    const photos = new Map(state.photos.map(p => [p.id, p])), byBox = new Map();
    for (const p of state.photos) if (p.kind === 'box') for (const b of p.boxes) byBox.set(b, [...(byBox.get(b) || []), p]);
    const items = [...state.items].sort((a, b) => (byCode.get(a.loc)?.i ?? 999) - (byCode.get(b.loc)?.i ?? 999) || a.box.localeCompare(b.box, 'en', { numeric: true }) || a.createdAt - b.createdAt);
    const byLoc = new Map(); for (const x of items) byLoc.set(x.loc, [...(byLoc.get(x.loc) || []), x]);
    const low = x => x.min !== null && x.min !== undefined && x.qty !== null && x.qty <= x.min;
    const pics = x => { const main = photos.get(x.photo), rest = (byBox.get(x.box) || []).filter(p => p.id !== x.photo); return main ? [main, ...rest] : rest; };
    const words = new Map(items.map(x => [x.id, [x.item, x.box, x.box.replace(/-/g, ' '), x.loc, byCode.get(x.loc)?.say, x.cat, x.note].join(' ').toLowerCase()]));
    const find = q => {
      const parts = q.toLowerCase().replace(/[-_/]/g, ' ').split(/\s+/).filter(Boolean); if (!parts.length) return items;
      const stem = p => (p.length > 3 ? p.replace(/(es|s)$/, '') : p);
      const whole = parts.join(' ');
      const score = x => { const w = words.get(x.id).replace(/[-_/]/g, ' '), name = x.item.toLowerCase(); let n = name.replace(/[-_/]/g, ' ').split(/\s+/).join(' ').trim() === whole ? 1000 : parts.length > 1 && name.includes(whole) ? 5 : 0;
        for (const p of parts) { const t = stem(p); if (w.includes(t)) { n += name.startsWith(t) ? 4 : name.includes(t) ? 3 : 1; continue; }
          const near = q => q.split(/[^a-z0-9]+/).some(k => k.length > 3 && close(stem(k), t));
          if (t.length < 4 || !near(w)) return 0; n += near(name) ? 2 : .5; } return n; };
      return items.map(x => [score(x), x]).filter(a => a[0]).sort((a, b) => b[0] - a[0]).map(a => a[1]);
    };
    return { locs, byCode, photos, byBox, items, byId: new Map(items.map(x => [x.id, x])), byLoc, low, pics, find };
  }, [state]);
}

export const Btn = ({ kind, icon: I, small, children, className, ...p }) => <button type="button" className={cx('btn', kind, small && 'small', !children && 'only', className)} {...p}>{I && <I size={small ? 16 : 18} aria-hidden />}{children}</button>;
export const Tag = ({ code }) => { const { ix } = useApp(); const l = ix.byCode.get(code); return <span className="tag" style={{ '--c': l?.color || '#888' }} title={l?.say}>{code}</span>; };
export const Status = ({ s }) => <span className={cx('status', s.toLowerCase().replace(' ', '-'))}>{s}</span>;
export const Pic = ({ p, className, alt = '' }) => (p ? <img className={className} src={photoUrl(p)} alt={alt} loading="lazy" decoding="async" /> : <span className={cx('nopic', className)}><Package size={20} aria-hidden /></span>);
export const Empty = ({ title, children }) => <div className="empty"><b>{title}</b>{children && <p>{children}</p>}</div>;
export const Field = ({ label, hint, children }) => <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
export const Toggle = ({ label, hint, checked, onChange, disabled }) => <label className={cx('toggle', disabled && 'off')}><span>{label}{hint && <small>{hint}</small>}</span><input type="checkbox" role="switch" checked={!!checked} disabled={disabled} onChange={e => onChange(e.target.checked)} /></label>;
export const Tabs = ({ value, onChange, options, label }) => <div ref={useGlide(value)} className="tabs" role="group" aria-label={label}>{options.map(([v, t, n]) => <button type="button" key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{t}{n !== undefined && <i>{n}</i>}</button>)}</div>;
export const SearchBox = ({ value, onChange, placeholder, ...p }) => <div className="search"><Search size={18} aria-hidden /><input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} autoComplete="off" {...p} /></div>;
export const Bar = ({ value, color, label }) => <div className="bar" role="img" aria-label={label}><i style={{ width: `${Math.round(value * 100)}%`, background: color }} /></div>;
export function Stepper({ value, onChange, label, step }) {
  return <div className="stepper" role="group" aria-label={label}><button type="button" aria-label="One less" disabled={!value} onClick={() => step(-1)}><Minus size={16} /></button>
    <CountInput value={value} onSave={onChange} label={label} /><button type="button" aria-label="One more" onClick={() => step(1)}><Plus size={16} /></button></div>;
}
export function CountInput({ value, onSave, label, ...p }) {
  const { toast } = useApp(), [v, set] = useState(value ?? ''), typing = useRef(false), saved = useRef(); saved.current = value ?? '';
  useEffect(() => { if (!typing.current) set(value ?? ''); }, [value]);
  const save = async e => {
    typing.current = false;
    // The browser reports letters as an empty box, which must not wipe the count.
    if (!e.currentTarget.validity.valid) { e.currentTarget.value = saved.current; set(saved.current); return toast('Type a whole number, 0 or more.', true); }
    const n = v === '' ? null : Number(v); if (n !== (value ?? null) && (await onSave(n)) === null) set(saved.current);
  };
  return <input className="num" type="number" inputMode="numeric" min="0" step="1" value={v} placeholder="?" aria-label={label} onChange={e => { typing.current = true; set(e.target.value); }} onBlur={save} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }} {...p} />;
}
export function Modal({ title, onClose, children, side, wide, foot }) {
  const ref = useRef(); useEffect(() => { const d = ref.current; d.showModal(); return () => d.close(); }, []);
  useLayoutEffect(() => () => slideAway(ref.current), []);
  return <dialog ref={ref} className={cx('modal', side && 'side', wide && 'wide')} aria-label={title} onCancel={e => { if (e.target !== ref.current) return; e.preventDefault(); onClose(); }} onMouseDown={e => { if (e.target === ref.current) onClose(); }}>
    <div className="modal-in"><header><h2>{title}</h2><Btn icon={X} kind="ghost" aria-label="Close" onClick={onClose} /></header><div className="modal-body">{children}</div>{foot && <footer>{foot}</footer>}</div></dialog>;
}
export const Confirm = ({ title, children, yes, danger, onYes, onClose }) => <Modal title={title} onClose={onClose} foot={<><Btn onClick={onClose}>Cancel</Btn><Btn kind={danger ? 'danger' : 'main'} onClick={async () => { await onYes(); onClose(); }}>{yes}</Btn></>}><p>{children}</p></Modal>;
export function PickFile({ children, onPick, kind, icon: I, small }) {
  const { toast } = useApp(), [busy, setBusy] = useState(false);
  return <label className={cx('btn', kind, small && 'small', busy && 'busy')}>{I && <I size={small ? 16 : 18} aria-hidden />}{busy ? 'Adding...' : children}<input type="file" accept="image/*" className="sr" disabled={busy} onChange={async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return; setBusy(true); try { await onPick(await readPicture(f)); } catch (x) { toast(x.message, true); } setBusy(false); }} /></label>;
}
export const LocSelect = ({ value, onChange, ...p }) => { const { ix, state } = useApp(); return <select value={value} onChange={e => onChange(e.target.value)} {...p}>{!value && <option value="">Choose a place</option>}
  {state.settings.walls.map(w => <optgroup key={w.code} label={`Wall ${w.code}`}>{wallLocations(w).map(l => <option key={l.code} value={l.code}>{l.code} - {l.bay === 'L' ? 'left' : 'right'}, {l.shelf === null ? 'shelf not confirmed' : `shelf ${l.shelf}`}</option>)}</optgroup>)}
  <optgroup label="Lockers">{ix.locs.filter(l => l.wall === 'Locker').map(l => <option key={l.code}>{l.code}</option>)}</optgroup></select>; };

// The shelving, drawn like the real thing: steel uprights and beams in each wall's own colour, clear crates with lids.
export function Rack({ wall, mark, onPick, size }) {
  const { ix } = useApp(); const shelves = []; for (let s = wall.from; s <= wall.to; s++) shelves.push(s);
  const cell = code => {
    const xs = ix.byLoc.get(code) || [], boxes = [...new Set(xs.map(x => x.box))], look = new Set(xs.filter(x => x.status === 'Check label').map(x => x.box)), C = onPick ? 'button' : 'div';
    return <C key={code} {...(onPick ? { type: 'button', onClick: () => onPick(code), 'aria-label': `${ix.byCode.get(code)?.say}: ${plural(boxes.length, 'box', 'boxes')}` } : {})} className={cx('shelf', mark === code && 'mark')}>
      <span className="crates">{boxes.map((b, i) => <i key={b} className={cx(look.has(b) && 'look')} style={{ '--i': i, '--h': 62 + ((i * 37 + code.charCodeAt(1) * 13) % 38) + '%' }} />)}</span><b>{code}</b></C>;
  };
  return <figure className={cx('rack', size)} style={{ '--c': wall.color }}><figcaption>Wall {wall.code}</figcaption><div className="bays">{['L', 'R'].map(b => <div className="bay" key={b}>{shelves.map(s => cell(`${wall.code}${s}${b}`))}</div>)}</div>{wall.loose && cell(`${wall.code}XR`)}</figure>;
}
export function Lockers({ mark, onPick }) {
  const { state, ix } = useApp();
  return <figure className="rack lockers" style={{ '--c': LOCKER_COLOR }}><figcaption>Lockers</figcaption>{state.settings.lockers.map(l => { const xs = ix.byLoc.get(l.code) || [], n = [...new Set(xs.map(x => x.box))], look = new Set(xs.filter(x => x.status === 'Check label').map(x => x.box)); const C = onPick ? 'button' : 'div';
    return <C key={l.code} {...(onPick ? { type: 'button', onClick: () => onPick(l.code), 'aria-label': `${l.code}: ${plural(n.length, 'box', 'boxes')}` } : {})} className={cx('shelf', mark === l.code && 'mark')}><span className="crates">{n.map((b, i) => <i key={b} className={cx(look.has(b) && 'look')} style={{ '--i': i, '--h': 60 + (i * 31) % 40 + '%' }} />)}</span><b>{l.code}</b></C>; })}</figure>;
}
export function Where({ code }) { const { state, ix } = useApp(); const l = ix.byCode.get(code), w = state.settings.walls.find(w => w.code === l?.wall); return <div className="where">{w ? <Rack wall={w} mark={code} size="mini" /> : <Lockers mark={code} />}<p><Tag code={code} /><b>{l?.say || code}</b>{l?.edge && <small>{l.edge.replace(/[()]/g, '')} shelf</small>}</p></div>; }
