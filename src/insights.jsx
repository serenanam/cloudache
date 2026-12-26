import React, { useState, useEffect } from 'react';
import { supabase } from './supabaseClient.js';

const NEEDED = 20;
const key = d => d.toLocaleDateString('en-CA'); // YYYY-MM-DD
const mean = a => a.length ? a.reduce((s, v) => s + v, 0) / a.length : null;

function monthStats(rows, offset) {
  const now = new Date();
  const month = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const found = rows.filter(r => {
    const d = new Date(r.start);
    return d.getMonth() === month.getMonth() && d.getFullYear() === month.getFullYear();
  });
  const level = mean(found.map(r => r.level));
  const hours = mean(found.filter(r => r.end).map(r => (new Date(r.end) - new Date(r.start)) / 3600000));
  return [found.length, level == null ? '–' : level.toFixed(1), hours == null ? '–' : `${hours.toFixed(1)}h`];
}

function PressureChart({ rows }) {
  const [weather, setWeather] = useState(null);
  const [error, setError] = useState('');
  const days = Array.from({ length: 30 }, (_, i) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - 29 + i); return d; });

  useEffect(() => {
    supabase.from('daily_weather').select('day, pressure_hpa').gte('day', key(days[0])).order('day')
      .then(({ data, error }) => error ? setError(error.message) : setWeather(data));
  }, []);

  if (error) return <p role="alert">Pressure history didn’t load: {error}</p>;
  if (!weather) return <p role="status">Loading pressure history…</p>;

  const points = days.map((d, i) => ({ i, v: weather.find(w => w.day === key(d))?.pressure_hpa }))
    .filter(p => p.v != null).map(p => ({ i: p.i, v: p.v * 0.02953 }));
  if (points.length < 2) return <p>The chart appears once there are two days of weather.</p>;

  const low = Math.min(...points.map(p => p.v)), high = Math.max(...points.map(p => p.v));
  const x = i => 6 + i * (288 / 29);
  const y = v => 110 - (v - low) / (high - low || 1) * 90;
  const hadMigraine = d => rows.some(r => key(d) >= key(new Date(r.start)) && key(d) <= key(r.end ? new Date(r.end) : new Date()));
  const short = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  return <>
    <svg className="chart" viewBox="0 0 300 130" role="img" aria-label="Daily pressure over 30 days, with migraine days shaded">
      {days.map((d, i) => hadMigraine(d) && <rect key={i} x={x(i) - 4} y="12" width="8" height="104" rx="3" fill="#2f327099"/>)}
      <polyline fill="none" stroke="#fff" strokeWidth="2" points={points.map(p => `${x(p.i)},${y(p.v)}`).join(' ')}/>
      {points.map(p => <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r="2.2" fill="#fff"/>)}
      <text x="0" y="9">{high.toFixed(2)} inHg</text>
      <text x="300" y="9" textAnchor="end">low {low.toFixed(2)}</text>
      <text x="0" y="128">{short(days[0])}</text>
      <text x="300" y="128" textAnchor="end">Today</text>
    </svg>
    <p className="note">Shaded bars are migraine days.</p>
  </>;
}

export function Insights({ rows }) {
  const current = monthStats(rows, 0), previous = monthStats(rows, -1);
  return <div className="insights">
    <h1>Insights</h1>
    <section className="glass">
      <table>
        <thead><tr><th/><th>This month</th><th>Last month</th></tr></thead>
        <tbody>{['Migraines', 'Average pain', 'Average length'].map((label, i) =>
          <tr key={label}><th scope="row">{label}</th><td>{current[i]}</td><td>{previous[i]}</td></tr>)}</tbody>
      </table>
    </section>
    <section className="glass"><h2>Pressure, last 30 days</h2><PressureChart rows={rows}/></section>
    <section className="glass">
      <p>{rows.length < NEEDED ? `${rows.length} of about ${NEEDED} migraines logged before patterns are worth looking for.` : 'You have enough logs to start looking for patterns.'}</p>
      <progress value={Math.min(rows.length, NEEDED)} max={NEEDED}/>
    </section>
  </div>;
}