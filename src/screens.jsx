import React, { useState } from 'react';
import { ChevronRight, Lock } from 'lucide-react';
import { CloudFace } from './migraine.jsx';
import { supabase } from './supabaseClient.js';
import './screens.css';

const Field = ({ label, type = 'text', ...props }) =>
  <input type={type} placeholder={label} aria-label={label} required {...props}/>;

export function Welcome({ onStart }) {
  return <main className="screen welcome-screen">
    <h1>Cloudache</h1>
    <p>Clarity before the storm</p>
    <CloudFace/>
    <p className="pitch">Track your migraines.<br/>Understand your triggers.<br/>Predict what’s coming next.</p>
    <button className="pill" onClick={onStart}>Get Started</button>
  </main>;
}

export function Auth({ mode, onMode, onLogin }) {
  const signup = mode === 'signup';
  const [f, setF] = useState({ name: '', email: '', password: '', confirm: '' });
  const [error, setError] = useState('');
  const bind = key => ({ value: f[key], onChange: e => { setF({ ...f, [key]: e.target.value }); setError(''); } });

  const submit = async e => {
    e.preventDefault();
    const email = f.email.trim().toLowerCase();
    if (signup && f.password !== f.confirm) return setError('Passwords don’t match.');
    const { data, error: failed } = signup
      ? await supabase.auth.signUp({ email, password: f.password, options: { data: { name: f.name.trim() } } })
      : await supabase.auth.signInWithPassword({ email, password: f.password });
    if (failed) return setError(failed.message);
    if (!data.session) return setError('Check your email to confirm your account, then log in.');
    onLogin();
  };

  return <main className="screen">
    <form className="auth-form" onSubmit={submit} key={mode}>
      <h2>{signup ? 'Create an Account' : 'Welcome Back!'}</h2>
      {signup && <Field label="Name" autoComplete="name" {...bind('name')}/>}
      <Field label="Email" type="email" autoComplete="email" {...bind('email')}/>
      <Field label="Password" type="password" minLength={6} autoComplete={signup ? 'new-password' : 'current-password'} {...bind('password')}/>
      {signup && <Field label="Confirm Password" type="password" autoComplete="new-password" {...bind('confirm')}/>}
      <p role="alert">{error}</p>
      <p>{signup ? 'Already have an account?' : 'Don’t have an account?'} <button type="button" className="link" onClick={() => { setError(''); onMode(signup ? 'login' : 'signup'); }}>{signup ? 'Log in' : 'Sign Up'}</button></p>
      <button className="pill">{signup ? 'Sign Up' : 'Log in'}</button>
    </form>
  </main>;
}

export function Profile({ account, onLogout }) {
  const [view, setView] = useState('menu'); // menu | info | password
  const [info, setInfo] = useState({ name: account.name, email: account.email });
  const [pw, setPw] = useState({ old: '', next: '', confirm: '' });
  const [message, setMessage] = useState('');
  const open = v => { setView(view === v ? 'menu' : v); setMessage(''); };
  const saveInfo = async e => {
    e.preventDefault();
    const email = info.email.trim().toLowerCase();
    const changed = email !== account.email;
    const { error } = await supabase.auth.updateUser({ data: { name: info.name.trim() || account.name }, ...(changed && { email }) });
    setMessage(error ? error.message : changed ? 'Check your email to confirm the new address.' : 'Saved');
  };
  const savePassword = async e => {
    e.preventDefault();
    if (pw.next !== pw.confirm) return setMessage('New passwords don’t match.');
    const wrong = (await supabase.auth.signInWithPassword({ email: account.email, password: pw.old })).error;
    if (wrong) return setMessage('Old password is incorrect.');
    const { error } = await supabase.auth.updateUser({ password: pw.next });
    if (error) return setMessage(error.message);
    setPw({ old: '', next: '', confirm: '' });
    setMessage('Password changed');
  };
  const boxed = (label, state, set, key, type, extra) => <label>{label}
    <input type={type} required value={state[key]} onChange={e => set({ ...state, [key]: e.target.value })} {...extra}/></label>;

  return <div className="profile">
    <h1>Profile</h1>
    <button className="box row" aria-expanded={view === 'info'} onClick={() => open('info')}>
      <span className="dot"/><span className="who"><strong>{account.name}</strong><small>{account.email}</small></span><ChevronRight size={18}/>
    </button>
    {view === 'info' && <form className="box" onSubmit={saveInfo}>
      {boxed('Name', info, setInfo, 'name', 'text')}
      {boxed('Email', info, setInfo, 'email', 'email')}
      <button className="pill">Save</button>
    </form>}
    {view !== 'info' && <button className="box row" aria-expanded={view === 'password'} onClick={() => open('password')}>
      <Lock size={15}/><span className="who">Change Password</span><ChevronRight size={18}/>
    </button>}
    {view === 'password' && <form className="box" onSubmit={savePassword}>
      {boxed('Old Password', pw, setPw, 'old', 'password')}
      {boxed('New Password', pw, setPw, 'next', 'password', { minLength: 6 })}
      {boxed('Confirm New Password', pw, setPw, 'confirm', 'password')}
      <button className="pill">Save</button>
    </form>}
    <p role="status">{message}</p>
    <button className="link" onClick={onLogout}>Log out</button>
  </div>;
}