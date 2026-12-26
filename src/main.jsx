import React, { useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { LayoutDashboard, CalendarDays, Zap, Pause, ChartNoAxesColumn, Settings } from 'lucide-react';
import { Dashboard, DateTimeStep, Step, CloudFace } from './migraine.jsx';
import { MigraineCalendar } from './calendar.jsx';
import { Insights } from './insights.jsx';
import { Welcome, Auth, Profile } from './screens.jsx';
import { supabase } from './supabaseClient.js';
import * as db from './db.js';
import './styles.css';
import './dashboard.css';

const FORECAST_RISK = 67; // placeholder until you have a real prediction

function App(){
  const [session,setSession]=useState(undefined); // undefined = still checking
  const [page,setPage]=useState('welcome');
  const [authMode,setAuthMode]=useState('signup');
  const [rows,setRows]=useState([]);
  const [start,setStart]=useState(null);
  const [level,setLevel]=useState(5);
  const [problem,setProblem]=useState('');
  const userId=session?.user.id;

  useEffect(()=>{
    supabase.auth.getSession().then(({data})=>setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event,s)=>setSession(s));
    return ()=>data.subscription.unsubscribe();
  },[]);

  const refresh=async()=>setRows(await db.listMigraines());
  const report=error=>setProblem(`Something didn’t save or load: ${error.message}`);

  useEffect(()=>{
    setRows([]);
    if(!userId) return;
    refresh().catch(report);
    db.syncDailyWeather(session.user).catch(e=>console.warn('Daily weather:',e.message));
  },[userId]);

  const active=rows.find(r=>!r.end);
  const logs=rows.filter(r=>r.end);
  const goHome=()=>setPage('dashboard');

  const savePain=async()=>{
    goHome(); setProblem('');
    try {
      const log=await db.startMigraine(start,level);
      await refresh();
      db.addWeather(log).then(refresh).catch(e=>console.warn('Weather not saved:',e.message));
    } catch(e) { report(e); }
  };
  const finish=async end=>{
    goHome(); setProblem('');
    try {
      await db.endMigraine(active.id,end);
      if(!active.weather) await db.addWeather(active).catch(()=>{});
      await refresh();
    } catch(e) { report(e); }
  };

  if(session===undefined) return <main className="screen"><p>Loading…</p></main>;
  if(!session) return page==='auth'
    ? <Auth mode={authMode} onMode={setAuthMode} onLogin={goHome}/>
    : <Welcome onStart={()=>{setAuthMode('signup');setPage('auth')}}/>;

  const view=page==='welcome'||page==='auth'?'dashboard':page;
  const logButton=()=>{ if(active) return setPage('end'); setLevel(5); setPage('start'); };

  if(view==='start') return <DateTimeStep key="start" title="Choose your migraine start date" action="Next" onCancel={goHome} onNext={d=>{setStart(d);setPage('pain')}}/>;
  if(view==='pain') return <Step title="Choose your pain level" onBack={()=>setPage('start')} onCancel={goHome}>
    <CloudFace/>
    <output className="level">{level}</output>
    <div className="slider"><span>1</span><input type="range" min="1" max="10" value={level} aria-label="Pain level" onChange={e=>setLevel(+e.target.value)}/><span>10</span></div>
    <button className="pill" onClick={savePain}>Save</button>
  </Step>;
  if(view==='end' && active) return <DateTimeStep key="end" title="Choose your migraine end date" action="Save" after={active.start} onBack={goHome} onCancel={goHome} onNext={finish}/>;

  const user=session.user;
  const account={ name:user.user_metadata.name||user.email.split('@')[0], email:user.email };
  const tab=(id,Icon,label)=><button className={view===id?'active':''} aria-label={label} onClick={()=>setPage(id)}><Icon/></button>;

  return <div className="app-shell is-dash">
    <main className="main-content">
      {problem && <p role="alert">{problem}</p>}
      {view==='dashboard' && <Dashboard user={account.name} risk={FORECAST_RISK} activeStart={active?.start}/>}
      {view==='history' && <MigraineCalendar logs={logs} active={active}/>}
      {view==='insights' && <Insights rows={rows}/>}
      {view==='profile' && <Profile account={account} onLogout={async()=>{await supabase.auth.signOut();setPage('welcome')}}/>}
    </main>
    <nav className="bottom-nav">
      {tab('dashboard',LayoutDashboard,'Home')}
      {tab('history',CalendarDays,'Calendar')}
      <button className="record-nav" aria-label={active?'End migraine':'Log migraine'} onClick={logButton}>{active?<Pause fill="currentColor"/>:<Zap fill="currentColor"/>}</button>
      {tab('insights',ChartNoAxesColumn,'Insights')}
      {tab('profile',Settings,'Profile')}
    </nav>
  </div>
}
createRoot(document.getElementById('root')).render(<App/>);