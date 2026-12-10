// Weather access: Open-Meteo (free, no key). Falls back to a clearly labelled synthetic sample.
import { sampleWeather } from './model.js';

const FORECAST = 'https://api.open-meteo.com/v1/forecast';
const GEOCODE = 'https://geocoding-api.open-meteo.com/v1/search';

function withTimeout(ms) {
  const c = new AbortController();
  const id = setTimeout(() => c.abort(), ms);
  return { signal: c.signal, done: () => clearTimeout(id) };
}

export async function fetchWeather(lat, lon, pastDays = 60, forecastDays = 7) {
  const key = `sp.wx.${lat.toFixed(2)},${lon.toFixed(2)}`;
  const url = `${FORECAST}?latitude=${lat}&longitude=${lon}&daily=et0_fao_evapotranspiration,precipitation_sum&past_days=${pastDays}&forecast_days=${forecastDays}&timezone=auto`;
  const t = withTimeout(9000);
  try {
    const r = await fetch(url, { signal: t.signal });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const j = await r.json();
    const times = j.daily.time, et = j.daily.et0_fao_evapotranspiration, rain = j.daily.precipitation_sum;
    let lastEt = 3;
    const days = times.map((date, i) => {
      const e = et[i] == null ? lastEt : et[i]; lastEt = e;
      return { date, et0: Math.max(0.1, e), rain: rain[i] == null ? 0 : Math.max(0, rain[i]) };
    });
    const todayIdx = days.length - forecastDays;
    const out = { days, todayIdx, source: 'live', tz: j.timezone };
    try { localStorage.setItem(key, JSON.stringify({ out, at: Date.now() })); } catch {}
    return out;
  } catch (err) {
    try {
      const c = JSON.parse(localStorage.getItem(key) || 'null');
      if (c && Date.now() - c.at < 36e5 * 36) return { ...c.out, source: 'cached' };
    } catch {}
    return offlineSample(pastDays, forecastDays);
  } finally { t.done(); }
}

export function offlineSample(pastDays = 60, forecastDays = 7) {
  const days = sampleWeather(pastDays, forecastDays);
  return { days, todayIdx: pastDays, source: 'sample', tz: '' };
}

export async function geocode(q) {
  const t = withTimeout(7000);
  try {
    const r = await fetch(`${GEOCODE}?name=${encodeURIComponent(q)}&count=6&language=en&format=json`, { signal: t.signal });
    if (!r.ok) return [];
    const j = await r.json();
    return (j.results || []).map(x => ({ name: x.name, admin1: x.admin1 || '', country: x.country || '', cc: x.country_code || '', lat: x.latitude, lon: x.longitude }));
  } catch { return []; } finally { t.done(); }
}

export function regionFor(lat, lon, cc = '') {
  if (['BD', 'IN', 'PK', 'NP', 'LK', 'BT'].includes(cc)) return 'southAsia';
  if (!cc && lat > 5 && lat < 37 && lon > 60 && lon < 93) return 'southAsia';
  return 'global';
}
