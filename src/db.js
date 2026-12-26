import { supabase } from './supabaseClient.js';
import { fetchWeatherAt, loadHourly, snapshot } from './calendar.jsx';

const check = ({ data, error }) => { if (error) throw error; return data; };

const toColumns = w => ({ temp_f: w.temp, humidity: w.humidity, pressure_hpa: w.pressure, pressure_change_24h: w.pressureChange24h });

const toLog = r => {
  const mins = r.end_at ? Math.round((new Date(r.end_at) - new Date(r.start_at)) / 60000) : 0;
  return {
    id: r.id, start: r.start_at, end: r.end_at, level: r.level,
    duration: mins >= 60 ? `${Math.floor(mins / 60)}h ${mins % 60}m` : `${mins}m`,
    weather: r.pressure_hpa == null ? null : { temp: r.temp_f, humidity: r.humidity, pressure: r.pressure_hpa }
  };
};

export const listMigraines = async () =>
  check(await supabase.from('migraines').select('*').order('start_at', { ascending: false })).map(toLog);

export const startMigraine = async (start, level) =>
  toLog(check(await supabase.from('migraines').insert({ start_at: start, level }).select().single()));

export const endMigraine = async (id, end) =>
  check(await supabase.from('migraines').update({ end_at: end }).eq('id', id));

export const addWeather = async log =>
  check(await supabase.from('migraines').update(toColumns(await fetchWeatherAt(log.start))).eq('id', log.id));

// Fills every day since the last visit (never earlier than sign-up)
export async function syncDailyWeather(user) {
  const last = check(await supabase.from('daily_weather').select('day').order('day', { ascending: false }).limit(1));
  const day = new Date(last[0] ? `${last[0].day}T12:00:00` : user.created_at);
  day.setHours(12, 0, 0, 0);
  const { hourly } = await loadHourly();
  const now = new Date(), today = now.toDateString(), rows = [];
  for (; day <= now || day.toDateString() === today; day.setDate(day.getDate() + 1)) {
    const w = snapshot(hourly, day.toDateString() === today ? now : day);
    if (w) rows.push({ user_id: user.id, day: day.toLocaleDateString('en-CA'), ...toColumns(w) });
  }
  if (rows.length) check(await supabase.from('daily_weather').upsert(rows, { onConflict: 'user_id,day' }));
}