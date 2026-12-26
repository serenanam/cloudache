import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './calendar.css';

export async function loadHourly() {
  const { coords } = await new Promise((ok, no) => {
    if (!navigator.geolocation) return no(new Error('No geolocation'));
    navigator.geolocation.getCurrentPosition(ok, no, { timeout: 10000, maximumAge: 600000 });
  });
  const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${coords.latitude}&longitude=${coords.longitude}`
    + '&hourly=temperature_2m,relative_humidity_2m,pressure_msl&past_days=92&forecast_days=1'
    + '&temperature_unit=fahrenheit&timeformat=unixtime');
  if (!res.ok) throw new Error('Weather request failed');
  return { hourly: (await res.json()).hourly, coords };
}

// Readings for the hour nearest to a given time, or null if out of range
export function snapshot(hourly, time) {
  const target = new Date(time) / 1000;
  const i = hourly.time.reduce((best, t, n) => Math.abs(t - target) < Math.abs(hourly.time[best] - target) ? n : best, 0);
  if (Math.abs(hourly.time[i] - target) > 3600 || hourly.pressure_msl[i] == null) return null;
  const before = hourly.pressure_msl[i - 24];
  return {
    temp: hourly.temperature_2m[i],
    humidity: hourly.relative_humidity_2m[i],
    pressure: hourly.pressure_msl[i], // hPa
    pressureChange24h: before == null ? null : hourly.pressure_msl[i] - before
  };
}

// Weather at the migraine's start time (not at the time you tap Save)
export async function fetchWeatherAt(iso) {
  const w = snapshot((await loadHourly()).hourly, iso);
  if (!w) throw new Error('No data for that time');
  return w;
}

const color = level => `hsl(248 ${22 + level * 2}% ${76 - level * 5}%)`; // muted to deep purple
const inHg = hPa => hPa * 0.02953;
const when = iso => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const midnight = d => new Date(new Date(d).setHours(0, 0, 0, 0));

export function MigraineCalendar({ logs, active }) {
  const today = midnight(new Date());
  const [month, setMonth] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));
  const [selected, setSelected] = useState(null);
  const y = month.getFullYear(), m = month.getMonth();
  const all = active ? [{ ...active, ongoing: true }, ...logs] : logs;

  // A migraine colours every day it lasted
  const logsOn = day => all.filter(log => {
    const start = midnight(log.start || log.date);
    const end = log.ongoing ? today : midnight(log.end || start);
    return day >= start && day <= end;
  });
  const move = step => { setMonth(new Date(y, m + step, 1)); setSelected(null); };
  const shown = selected ? logsOn(selected) : [];

  return <div className="cal-page">
    <h1>Migraine Calendar</h1>
    <div className="cal">
      <div className="cal-head">
        <button aria-label="Previous month" onClick={() => move(-1)}><ChevronLeft size={20}/></button>
        <strong>{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong>
        <button aria-label="Next month" onClick={() => move(1)}><ChevronRight size={20}/></button>
      </div>
      <div className="cal-grid">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(d => <span key={d}>{d}</span>)}
        {Array.from({ length: month.getDay() }, (_, i) => <i key={'blank' + i}/>)}
        {Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => {
          const day = new Date(y, m, i + 1);
          const found = logsOn(day);
          const level = found.length ? Math.max(...found.map(l => l.level)) : 0;
          const isToday = +day === +today;
          return <button key={i} disabled={!level}
            className={`${isToday ? 'today' : ''} ${selected && +day === +selected ? 'selected' : ''}`}
            style={level ? { background: color(level), color: level >= 5 ? '#fff' : '#292c50' } : undefined}
            aria-label={`${day.toDateString()}${level ? `, pain level ${level}` : ''}`}
            aria-current={isToday ? 'date' : undefined}
            onClick={() => setSelected(day)}>{i + 1}</button>;
        })}
      </div>
    </div>
    {shown.map((log, i) => <section className="glass detail" key={i}>
      <h2>Pain level {log.level}/10</h2>
      <dl>
        <dt>Start</dt><dd>{log.start ? when(log.start) : log.date}</dd>
        <dt>End</dt><dd>{log.ongoing ? 'Still in progress' : log.end ? when(log.end) : 'Not recorded'}</dd>
        <dt>Temperature</dt><dd>{log.weather ? `${Math.round(log.weather.temp)}°F` : 'Not recorded'}</dd>
        <dt>Humidity</dt><dd>{log.weather ? `${log.weather.humidity}%` : 'Not recorded'}</dd>
        <dt>Pressure</dt><dd>{log.weather ? `${inHg(log.weather.pressure).toFixed(2)} inHg` : 'Not recorded'}</dd>
      </dl>
    </section>)}
  </div>;
}