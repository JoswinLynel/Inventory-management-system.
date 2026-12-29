import React, { useState } from 'react';
import { Eye, EyeOff, ShieldCheck, Users } from 'lucide-react';
import { call } from '#api';
import { Btn, Field, greeting } from '../ui.jsx';

const Wall = () => <div className="login-art" aria-hidden>{['#e5484d', '#4f7cff', '#d9a566', '#9aa4b2'].map((c, w) => <div key={c} style={{ '--c': c }}>{[0, 1, 2, 3, 4].map(s => <span key={s}>{Array.from({ length: 2 + (w * 3 + s * 2) % 4 }, (_, i) => <i key={i} style={{ height: `${48 + (i * 29 + s * 17 + w * 11) % 46}%`, flexGrow: 1 + (i + s) % 2 }} />)}</span>)}</div>)}</div>;

export default function Login({ setup, needsCode, onIn, preview }) {
  const [side, setSide] = useState('team'), [f, setF] = useState({ name: '', username: '', password: '', code: '' }), [error, setError] = useState(''), [show, setShow] = useState(false), [busy, setBusy] = useState(false);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const go = async e => { e?.preventDefault?.(); setBusy(true); setError(''); const r = await call(setup ? 'setup' : 'login', { ...f, side }); setBusy(false); if (r.state) onIn(r); else setError(r.error || 'That did not work. Please try again.'); };
  return <div className="login"><Wall /><form onSubmit={go}>
    <h1>{setup ? 'Set up your stockroom' : greeting()}</h1>
    <p className="dim">{setup ? 'Make the first admin login. The catalogue is already loaded.' : 'Log in to find, pack and look after the stock.'}</p>
    {!setup && <div className="sides" role="group" aria-label="Who is logging in"><button type="button" aria-pressed={side === 'team'} onClick={() => { setSide('team'); setError(''); }}><Users size={20} /><b>Team</b><small>Find and pack</small></button>
      <button type="button" aria-pressed={side === 'admin'} onClick={() => { setSide('admin'); setError(''); }}><ShieldCheck size={20} /><b>Admin</b><small>Manage everything</small></button></div>}
    {setup && needsCode && <Field label="Setup code" hint="The SETUP_CODE you chose when putting the app online"><input value={f.code} onChange={set('code')} required autoComplete="off" /></Field>}
    {setup && <Field label="Your name"><input id="name" value={f.name} onChange={set('name')} required autoComplete="name" placeholder="Cecilia" /></Field>}
    <Field label="Username"><input id="username" value={f.username} onChange={set('username')} required autoComplete="username" autoCapitalize="none" spellCheck="false" /></Field>
    <Field label="Password" hint={setup ? 'At least 8 characters' : undefined}><span className="reveal"><input id="password" type={show ? 'text' : 'password'} value={f.password} onChange={set('password')} required autoComplete={setup ? 'new-password' : 'current-password'} /><button type="button" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button></span></Field>
    {error && <p className="error" role="alert">{error}</p>}
    <Btn kind="main" type="submit" disabled={busy}>{busy ? 'One moment...' : setup ? 'Open the stockroom' : side === 'admin' ? 'Log in as admin' : 'Log in'}</Btn>
    {preview && <div className="try"><small>Preview logins. Tap one to fill it in. Changes stay in this browser.</small>{[['admin', 'Cecilia', 'cecilia', 'preview-admin', 'admin'], ['team', 'Elliot', 'elliot', 'preview-team', 'can add, not remove'], ['team', 'Packers', 'packers', 'preview-pack', 'shared, can only pack']].map(([s, n, u, p, about]) =>
      <button type="button" key={u} onClick={() => { setSide(s); setF({ ...f, username: u, password: p }); setError(''); }}><b>{n}</b> {about}</button>)}</div>}
  </form></div>;
}
