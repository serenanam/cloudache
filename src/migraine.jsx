import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ArrowLeft, MapPin, Thermometer, CircleGauge } from 'lucide-react';

const ROW = 36;

export function CloudFace() {
  return <svg className="cloud-face" viewBox="0 0 120 90" role="img" aria-label="Cloudache mascot">
    <path fill="#b9c6de" d="M28 78a22 22 0 0 1-6-43 20 20 0 0 1 27-17 24 24 0 0 1 42 9 26 26 0 0 1 2 51z"/>
    <g fill="#292c50"><circle cx="46" cy="52" r="5"/><circle cx="76" cy="52" r="5"/></g>
    <path d="M55 66q6-5 12 0" fill="none" stroke="#292c50" strokeWidth="3" strokeLinecap="round"/>
  </svg>;
}

function Wheel({ label, options, value, onChange }) {
  const ref = useRef(null);
  const index = Math.max(0, options.findIndex(o => o.value === value));
  useEffect(() => { ref.current.scrollTop = index * ROW; }, []);
  const onScroll = e => {
    const o = options[Math.round(e.currentTarget.scrollTop / ROW)];
    if (o && o.value !== value) onChange(o.value);
  };
  return <div className="wheel" ref={ref} onScroll={onScroll} tabIndex={0} role="listbox" aria-label={label}>
    {options.map((o, i) => <div key={o.value} role="option" aria-selected={o.value === value}
      className={o.value === value ? 'on' : ''}
      onClick={() => ref.current.scrollTo({ top: i * ROW, behavior: 'smooth' })}>{o.label}</div>)}
  </div>;
}

const range = (n, label = String) => Array.from({ length: n }, (_, i) => ({ value: i, label: label(i) }));

export function DateTimeStep({ title, action, after, onNext, onBack, onCancel }) {
  const [now] = useState(() => new Date());
  const [days] = useState(() => Array.from({ length: 91 }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 90 + i);
    return { value: d.toDateString(), label: i === 90 ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }) };
  }));
  const [t, setT] = useState({ day: now.toDateString(), h: now.getHours() % 12, m: now.getMinutes(), pm: now.getHours() < 12 ? 0 : 1 });
  const [error, setError] = useState('');
  const set = key => v => { setT(p => ({ ...p, [key]: v })); setError(''); };

  const submit = () => {
    const d = new Date(t.day);
    d.setHours(t.h + t.pm * 12, t.m, 0, 0);
    if (d > new Date()) return setError('Choose a time that isn’t in the future.');
    if (after && d < new Date(after).setSeconds(0, 0)) return setError('End time must be after the start time.');
    onNext(d.toISOString());
  };

  return <Step title={title} onBack={onBack} onCancel={onCancel}>
    <div className="wheels">
      <Wheel label="Date" options={days} value={t.day} onChange={set('day')}/>
      <Wheel label="Hour" options={range(12, i => i || 12)} value={t.h} onChange={set('h')}/>
      <Wheel label="Minute" options={range(60, i => String(i).padStart(2, '0'))} value={t.m} onChange={set('m')}/>
      <Wheel label="AM or PM" options={range(2, i => i ? 'PM' : 'AM')} value={t.pm} onChange={set('pm')}/>
    </div>
    <p className="step-error" role="alert">{error}</p>
    <button className="pill" onClick={submit}>{action}</button>
  </Step>;
}

export function Step({ title, onBack, onCancel, children }) {
  return <main className="flow">
    <div className="flow-top">
      {onBack ? <button onClick={onBack}><ArrowLeft size={18}/> Back</button> : <span/>}
      <button onClick={onCancel}>Cancel</button>
    </div>
    <h1>{title}</h1>
    {children}
  </main>;
}

function useWeather() {
  const [state, setState] = useState({ status: 'loading' });
  const load = useCallback(() => {
    setState({ status: 'loading' });
    const fail = message => setState({ status: 'error', message });
    if (!navigator.geolocation) return fail('This browser can’t share your location.');
    navigator.geolocation.getCurrentPosition(async ({ coords }) => {
      try {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude}&longitude=${coords.longitude}`
          + '&current=temperature_2m,pressure_msl&hourly=pressure_msl&daily=temperature_2m_max,temperature_2m_min'
          + '&temperature_unit=fahrenheit&timezone=auto&forecast_days=1';
        const res = await fetch(url);
        if (!res.ok) throw new Error();
        const data = await res.json();
        const pressures = data.hourly.pressure_msl.filter(v => v != null).map(v => v * 0.02953);
        // Place name is optional: weather still shows if this lookup fails
        const place = await fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${coords.latitude}&longitude=${coords.longitude}&localityLanguage=en`)
          .then(r => r.ok ? r.json() : null)
          .then(p => p && [p.city || p.locality, p.principalSubdivision].filter((v, i, a) => v && a.indexOf(v) === i).join(', '))
          .catch(() => null);
        setState({
          status: 'ready',
          place,
          pressureLow: Math.min(...pressures),
          pressureHigh: Math.max(...pressures),
          temp: data.current.temperature_2m,
          pressure: data.current.pressure_msl * 0.02953, // hPa to inHg
          low: data.daily.temperature_2m_min[0],
          high: data.daily.temperature_2m_max[0]
        });
      } catch { fail('Weather didn’t load. Check your connection.'); }
    }, () => fail('Allow location access to see your weather.'), { timeout: 10000, maximumAge: 600000 });
  }, []);
  useEffect(load, [load]);
  return [state, load];
}

// Apple-style open ring: 270° track with a dot at the current value
function Gauge({ value, min, max, text, unit, left, right }) {
  const f = Math.min(1, Math.max(0, (value - min) / (max - min || 1)));
  const a = (135 + 270 * f) * Math.PI / 180;
  return <svg className="gauge" viewBox="0 0 100 100" role="img" aria-label={text}>
    <path d="M21.7 78.3A40 40 0 1 1 78.3 78.3" fill="none" stroke="#ffffffb0" strokeWidth="8" strokeLinecap="round"/>
    <circle cx={50 + 40 * Math.cos(a)} cy={50 + 40 * Math.sin(a)} r="5.5" fill="#fff" stroke="#454987" strokeWidth="3"/>
    <text x="50" y="53" className="gauge-value">{text}</text>
    <text x="50" y="68">{unit}</text>
    <text x="17" y="94">{left}</text><text x="83" y="94">{right}</text>
  </svg>;
}

export function Dashboard({ user, risk, activeStart }) {
  const [w, retry] = useWeather();
  return <div className="dash">
    <h1>Hi, {user}</h1>
    {activeStart && <p className="active-note">Migraine in progress since {new Date(activeStart).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}</p>}
    <section className="glass risk">
      <h2>Migraine Forecast</h2>
      <CloudFace/>
      <strong>{risk}%</strong>
    </section>
    <h2>Today’s Forecast</h2>
    <p className="place"><MapPin size={12}/> {w.status !== 'ready' ? 'Finding your location…' : w.place || 'Location name unavailable'}</p>
    {w.status === 'loading' && <p role="status">Getting your weather…</p>}
    {w.status === 'error' && <div role="alert"><p>{w.message}</p><button className="pill" onClick={retry}>Try again</button></div>}
    {w.status === 'ready' && <div className="gauges">
      <section className="glass"><h3><Thermometer size={13}/> Temperature</h3>
        <Gauge value={w.temp} min={w.low} max={w.high} text={`${Math.round(w.temp)}°`} unit="°F" left={Math.round(w.low)} right={Math.round(w.high)}/></section>
      <section className="glass"><h3><CircleGauge size={13}/> Pressure</h3>
        <Gauge value={w.pressure} min={w.pressureLow} max={w.pressureHigh} text={w.pressure.toFixed(2)} unit="inHg" left={w.pressureLow.toFixed(2)} right={w.pressureHigh.toFixed(2)}/></section>
    </div>}
    <a className="credit" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Weather data by Open-Meteo</a>
  </div>;
}