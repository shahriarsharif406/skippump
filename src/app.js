import { CROPS, SOILS, METHODS, DEFAULTS, PADDY, seasonLength, verdict, impactReceipt, autoRoutine } from './model.js';
import { fetchWeather, geocode, regionFor } from './weather.js';
import { createScene } from './scene.js';

const $ = id => document.getElementById(id);

// ---------- i18n (English / বাংলা) ----------
const I = {
  en: {
    tagline: 'Skip the pump when the sky has it covered.', whatif: 'What if?', scnLive: 'Real weather', scnDry: 'Dry spell', scnRain: 'Rain coming', scnStorm: 'Storm today', scnBadge: 'Scenario preview — the last 12 days and the forecast are simulated, not real weather.', setup: 'Setup', how: 'How it works', place: 'Place', crop: 'Crop', age: 'Crop age', soil: 'Soil',
    method: 'Irrigation method', area: 'Field size (ha)', last: 'Last irrigated', adv: 'Pump & routine (assumptions)', pump: 'Pump', head: 'Lift (m)', grid: 'Grid kg CO₂/kWh',
    routineNote: 'Baseline routine. Auto = fixed calendar sized to average crop water use, blind to rain. Edit to match yours:', every: 'every (days)', depth: 'gross depth (mm)', receipt: 'Impact Receipt', calc: 'How is this calculated?',
    irrigate: 'IRRIGATE TODAY', skip: 'SKIP TODAY', wait: 'WAIT — RAIN IS COMING',
    dayOf: (a, n) => `day ${a} of ${n}`, notSure: 'Not sure', yesterday: 'Yesterday', daysAgo: n => `${n} days ago`,
    pumpDiesel: 'Diesel', pumpElectric: 'Electric', pumpGravity: 'Gravity / canal',
    vSkip: (d) => d == null ? 'The soil holds enough water. Next irrigation is more than a week away.' : `The soil still holds enough water. Next irrigation in about ${d} day${d === 1 ? '' : 's'}.`,
    vIrrPaddy: (m3, ha) => `The field has dried to the AWD limit. Re-flood to 5 cm — about ${m3} m³ on ${ha} ha.`,
    vIrrUp: (mm, m3, ha) => `Root zone has used up its easy water. Apply about ${mm} mm (≈ ${m3} m³ on ${ha} ha).`,
    vWait: (r) => `Irrigation is due, but ${r} mm of rain is forecast in the next 3 days. Hold the pump.`,
    gauge: p => `${p}% easy water left`, today: 'Today', mm: 'mm',
    rSub: (n, r) => `Back-test of the last ${n} days: what SkipPump would have changed versus ${r}`,
    rNoteShort: 'Raise the crop age to at least 8 days to run the 60-day back-test.',
    routineFlood: 'continuous flooding', routineEvery: (e, d) => `your routine (every ${e} d × ${d} mm)`,
    lWaterS: p => `water saved (${p}% less)`, lWaterX: 'extra water vs routine', lFuelD: 'litres of diesel saved', lFuelDx: 'litres of diesel extra', lFuelE: 'kWh of electricity saved', lFuelEx: 'kWh extra', lFuelG: 'no pump fuel (gravity / canal)',
    lCO2: 'kg CO₂e avoided in total', lCO2x: 'kg CO₂e extra', lCH4: 'of that from rice methane (AWD)', lCH4n: 'rice only — field never dried down', lCH4na: 'rice (AWD) only',
    sparkL: 'cumulative water: SkipPump vs routine',
    stressNote: (a, r) => `Crop-stress days in the model: SkipPump ${a} · your routine ${r}.`,
    stressWarn: (a, r) => `Your routine would have left ${r} stress day${r === 1 ? '' : 's'}, so SkipPump uses more water to keep the crop out of stress.`,
    sample: '⚠ Live weather unreachable — showing SYNTHETIC offline sample data. Numbers are illustrative, not real.', sampleShort: 'Offline sample data — not real weather', cached: 'Offline — using cached real weather from your last visit.', live: d => `Live weather · Open-Meteo · ${d}`,
    loading: 'Loading weather…', myloc: 'My location', noResult: 'No place found', geoFail: 'Could not get your location',
  },
  bn: {
    tagline: 'আকাশ পানি দিলে পাম্প বন্ধ রাখুন।', whatif: 'যদি হয়?', scnLive: 'আসল আবহাওয়া', scnDry: 'শুকনো সময়', scnRain: 'বৃষ্টি আসছে', scnStorm: 'আজ ঝড়-বৃষ্টি', scnBadge: 'দৃশ্যকল্প প্রিভিউ — গত ১২ দিন ও পূর্বাভাস কৃত্রিম, আসল আবহাওয়া নয়।', setup: 'সেটআপ', how: 'কীভাবে কাজ করে', place: 'জায়গা', crop: 'ফসল', age: 'ফসলের বয়স', soil: 'মাটি',
    method: 'সেচ পদ্ধতি', area: 'জমি (হেক্টর)', last: 'শেষ সেচ', adv: 'পাম্প ও রুটিন (ধরে নেওয়া মান)', pump: 'পাম্প', head: 'পানি তোলার উচ্চতা (মি.)', grid: 'গ্রিড kg CO₂/kWh',
    routineNote: 'তুলনার রুটিন। অটো = ক্যালেন্ডার মেনে গড় পানি-চাহিদা অনুযায়ী সেচ, বৃষ্টি না দেখে। নিজেরটা লিখুন:', every: 'প্রতি (দিন)', depth: 'মোট পানি (মি.মি.)', receipt: 'প্রভাবের হিসাব', calc: 'হিসাব কীভাবে হয়?',
    irrigate: 'আজ সেচ দিন', skip: 'আজ সেচ লাগবে না', wait: 'অপেক্ষা করুন — বৃষ্টি আসছে',
    dayOf: (a, n) => `${n} দিনের মধ্যে ${a} তম দিন`, notSure: 'মনে নেই', yesterday: 'গতকাল', daysAgo: n => `${n} দিন আগে`,
    pumpDiesel: 'ডিজেল', pumpElectric: 'বিদ্যুৎ', pumpGravity: 'গ্র্যাভিটি / খাল',
    vSkip: (d) => d == null ? 'মাটিতে যথেষ্ট পানি আছে। পরের সেচ এক সপ্তাহের বেশি দূরে।' : `মাটিতে এখনও যথেষ্ট পানি আছে। প্রায় ${d} দিন পর পরের সেচ।`,
    vIrrPaddy: (m3, ha) => `জমি AWD সীমা পর্যন্ত শুকিয়েছে। ৫ সেমি পানি দিন — ${ha} হেক্টরে প্রায় ${m3} ঘনমিটার।`,
    vIrrUp: (mm, m3, ha) => `শিকড় অঞ্চলের সহজলভ্য পানি শেষ। প্রায় ${mm} মি.মি. দিন (${ha} হেক্টরে ≈ ${m3} ঘনমিটার)।`,
    vWait: (r) => `সেচ লাগবে, কিন্তু আগামী ৩ দিনে ${r} মি.মি. বৃষ্টির পূর্বাভাস আছে। পাম্প বন্ধ রাখুন।`,
    gauge: p => `সহজলভ্য পানি ${p}%`, today: 'আজ', mm: 'মি.মি.',
    rSub: (n, r) => `গত ${n} দিনের পরীক্ষা: ${r} এর তুলনায় SkipPump কী বদলাত`,
    rNoteShort: '৬০ দিনের পরীক্ষা চালাতে ফসলের বয়স অন্তত ৮ দিন করুন।',
    routineFlood: 'সারা মৌসুম পানি জমিয়ে রাখা', routineEvery: (e, d) => `আপনার রুটিন (প্রতি ${e} দিনে ${d} মি.মি.)`,
    lWaterS: p => `পানি সাশ্রয় (${p}% কম)`, lWaterX: 'রুটিনের চেয়ে বেশি পানি', lFuelD: 'লিটার ডিজেল সাশ্রয়', lFuelDx: 'লিটার ডিজেল বেশি', lFuelE: 'kWh বিদ্যুৎ সাশ্রয়', lFuelEx: 'kWh বেশি', lFuelG: 'পাম্পের জ্বালানি নেই (গ্র্যাভিটি / খাল)',
    lCO2: 'মোট kg CO₂e কমেছে', lCO2x: 'kg CO₂e বেশি', lCH4: 'এর মধ্যে ধানের মিথেন (AWD)', lCH4n: 'শুধু ধান — জমি শুকায়নি', lCH4na: 'শুধু ধান (AWD)',
    sparkL: 'জমা পানি: SkipPump বনাম রুটিন',
    stressNote: (a, r) => `মডেলে ফসলের চাপের দিন: SkipPump ${a} · আপনার রুটিন ${r}।`,
    stressWarn: (a, r) => `আপনার রুটিনে ${r} দিন ফসল চাপে পড়ত, তাই SkipPump বেশি পানি ব্যবহার করে ফসলকে চাপমুক্ত রাখে।`,
    sample: '⚠ লাইভ আবহাওয়া পাওয়া যায়নি — কৃত্রিম অফলাইন নমুনা ডেটা দেখানো হচ্ছে। সংখ্যাগুলো বাস্তব নয়।', sampleShort: 'অফলাইন নমুনা ডেটা — আসল আবহাওয়া নয়', cached: 'অফলাইন — আগের বার সংরক্ষিত আসল আবহাওয়া ব্যবহার হচ্ছে।', live: d => `লাইভ আবহাওয়া · Open-Meteo · ${d}`,
    loading: 'আবহাওয়া আনা হচ্ছে…', myloc: 'আমার অবস্থান', noResult: 'জায়গা পাওয়া যায়নি', geoFail: 'অবস্থান পাওয়া গেল না',
  },
};

const CROP_BN = { rice: 'ধান (AWD)', tomato: 'টমেটো', maize: 'ভুট্টা', wheat: 'গম', potato: 'আলু' };
const SOIL_BN = { sandy: 'বেলে', loam: 'দোআঁশ', clay: 'এঁটেল' };
const METHOD_BN = { flood: 'প্লাবন / নালা', sprinkler: 'স্প্রিংকলার', drip: 'ড্রিপ' };

const PRESETS = [
  { n: 'Rangpur · Rice', lat: 25.75, lon: 89.25, name: 'Rangpur, Bangladesh', cc: 'BD', crop: 'rice', age: 45, soil: 'loam', method: 'flood', pump: 'diesel' },
  { n: 'Chattogram · Tomato', lat: 22.36, lon: 91.78, name: 'Chattogram, Bangladesh', cc: 'BD', crop: 'tomato', age: 50, soil: 'loam', method: 'flood', pump: 'diesel' },
  { n: 'Mekong · Rice', lat: 10.03, lon: 105.78, name: 'Can Tho, Vietnam', cc: 'VN', crop: 'rice', age: 45, soil: 'clay', method: 'flood', pump: 'diesel' },
  { n: 'Punjab · Wheat', lat: 30.9, lon: 75.85, name: 'Ludhiana, India', cc: 'IN', crop: 'wheat', age: 60, soil: 'loam', method: 'flood', pump: 'electric' },
  { n: 'Nairobi · Maize', lat: -1.29, lon: 36.82, name: 'Nairobi, Kenya', cc: 'KE', crop: 'maize', age: 55, soil: 'loam', method: 'sprinkler', pump: 'diesel' },
  { n: 'Fresno · Tomato', lat: 36.74, lon: -119.79, name: 'Fresno, United States', cc: 'US', crop: 'tomato', age: 60, soil: 'sandy', method: 'drip', pump: 'electric' },
];

const st = { lat: 25.75, lon: 89.25, name: 'Rangpur, Bangladesh', cc: 'BD', crop: 'rice', age: 45, soil: 'loam', method: 'flood', area: 1, last: 4, pump: 'diesel', head: 8, grid: 0.5, every: 5, depth: 40, lang: 'en', scn: 'live' };
let routineEdited = false, wx = null, wxKey = '', sceneApi = null, lastReceipt = null;

const T = (k, ...a) => { const v = (I[st.lang] || I.en)[k] ?? I.en[k]; return typeof v === 'function' ? v(...a) : v; };

// ---------- state <-> URL ----------
function loadHash() {
  try {
    const p = new URLSearchParams(location.hash.slice(1));
    for (const k of Object.keys(st)) if (p.has(k)) {
      const v = p.get(k); st[k] = typeof st[k] === 'number' ? (v === '' ? null : Number(v)) : v;
    }
    if (p.has('last') && p.get('last') === '') st.last = null;
    if (p.has('every') || p.has('depth')) routineEdited = true;
    if (!CROPS[st.crop]) st.crop = 'rice'; if (!SOILS[st.soil]) st.soil = 'loam'; if (!METHODS[st.method]) st.method = 'flood';
  } catch {}
}
function saveHash() {
  try {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(st)) p.set(k, v == null ? '' : v);
    history.replaceState(null, '', '#' + p.toString());
  } catch {}
}

// ---------- helpers ----------
const fmt = (v, d = 0) => Math.abs(v) >= 100 || d === 0 ? Math.round(v).toLocaleString('en-US') : v.toFixed(d);
const fmtA = v => { const a = Math.abs(v); return a >= 100 ? Math.round(v).toLocaleString('en-US') : a >= 10 ? v.toFixed(0) : v.toFixed(1); };
function animateNumber(el, to, signed = false) {
  const from = Number(el.dataset.v ?? 0); el.dataset.v = to;
  const t0 = performance.now(), dur = 650;
  const step = now => {
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3), v = from + (to - from) * e;
    el.textContent = (signed && to < 0 ? '+' : '') + fmtA(signed && to < 0 ? -v : v);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function toast(msg) { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.id); toast.id = setTimeout(() => (t.hidden = true), 4500); }

// ---------- UI building ----------
function chipGroup(el, items, current, onPick, labeler) {
  el.innerHTML = '';
  for (const [key, label, disabled] of items) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = labeler ? labeler(key, label) : label;
    b.setAttribute('aria-pressed', String(key === current)); b.disabled = !!disabled;
    b.addEventListener('click', () => onPick(key)); el.appendChild(b);
  }
}
function buildChips() {
  const paddy = CROPS[st.crop].kind === 'paddy';
  chipGroup($('cropChips'), Object.entries(CROPS).map(([k, c]) => [k, c.label]), st.crop, k => { st.crop = k; st.age = Math.min(st.age, seasonLength(CROPS[k])); if (CROPS[k].kind === 'paddy') st.method = 'flood'; applyMethodDefaults(); refresh(); }, (k, l) => st.lang === 'bn' ? CROP_BN[k] : l);
  chipGroup($('soilChips'), Object.entries(SOILS).map(([k, s]) => [k, s.label]), st.soil, k => { st.soil = k; refresh(); }, (k, l) => st.lang === 'bn' ? SOIL_BN[k] : l);
  chipGroup($('methodChips'), Object.entries(METHODS).map(([k, m]) => [k, m.label, paddy && k !== 'flood']), st.method, k => { st.method = k; applyMethodDefaults(); refresh(); }, (k, l) => st.lang === 'bn' ? METHOD_BN[k] : l);
  chipGroup($('pumpChips'), [['diesel', T('pumpDiesel')], ['electric', T('pumpElectric')], ['gravity', T('pumpGravity')]], st.pump, k => { st.pump = k; refresh(); });
  $('routineBox').style.display = paddy ? 'none' : '';
}
function applyMethodDefaults() {
  if (routineEdited) return;
  const r = METHODS[st.method].routine; st.every = r.every; st.depth = r.depth; $('every').value = st.every; $('depth').value = st.depth;
}
function applyScenario(days, todayIdx, scn) {
  if (scn === 'live') return days;
  const d = days.map(x => ({ ...x }));
  for (let i = Math.max(0, todayIdx - 12); i < todayIdx; i++) { d[i].rain = 0; d[i].et0 = Math.max(d[i].et0 * 1.2, 4.8); }
  const fut = { dry: [0, 0, 0, 0, 0, 0, 0], rain: [0, 22, 28, 12, 0, 0, 0], storm: [34, 14, 6, 0, 0, 0, 0] }[scn];
  fut.forEach((r, k) => { const i = todayIdx + k; if (d[i]) { d[i].rain = r; d[i].et0 = Math.max(d[i].et0, r > 10 ? 2.5 : 5.6); } });
  return d;
}
function buildScn() {
  chipGroup($('scn'), [['live', T('scnLive')], ['dry', T('scnDry')], ['rain', T('scnRain')], ['storm', T('scnStorm')]], st.scn, k => { st.scn = k; buildScn(); render(); });
}
function buildPresets() {
  const el = $('presets'); el.innerHTML = '';
  PRESETS.forEach(p => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip preset'; b.textContent = p.n;
    b.addEventListener('click', () => { Object.assign(st, { lat: p.lat, lon: p.lon, name: p.name, cc: p.cc, crop: p.crop, age: p.age, soil: p.soil, method: p.method, pump: p.pump }); routineEdited = false; applyMethodDefaults(); syncInputs(); refresh(true); });
    el.appendChild(b);
  });
}
function buildLast() {
  const s = $('last'); s.innerHTML = '';
  const opt = (v, l) => { const o = document.createElement('option'); o.value = v; o.textContent = l; s.appendChild(o); };
  opt('', T('notSure')); opt(1, T('yesterday')); for (let n = 2; n <= 21; n++) opt(n, T('daysAgo', n));
  s.value = st.last == null ? '' : String(st.last);
}
function syncInputs() {
  const season = seasonLength(CROPS[st.crop]);
  $('age').max = season; st.age = Math.min(st.age, season); $('age').value = st.age;
  $('area').value = st.area; $('head').value = st.head; $('grid').value = st.grid; $('every').value = st.every; $('depth').value = st.depth;
  $('last').value = st.last == null ? '' : String(st.last);
  $('placeName').textContent = '📍 ' + st.name;
}
function applyLang() {
  document.documentElement.lang = st.lang; $('btnLang').textContent = st.lang === 'en' ? 'বাংলা' : 'English';
  document.querySelectorAll('[data-i18n]').forEach(n => { const v = T(n.dataset.i18n); if (typeof v === 'string') n.textContent = v; });
  buildLast(); buildChips(); buildScn();
}

// ---------- weather ----------
async function ensureWeather(force) {
  const key = `${st.lat.toFixed(2)},${st.lon.toFixed(2)}`;
  if (!force && wx && wxKey === key) return;
  $('wxBadge').className = 'badge'; $('wxBadge').textContent = T('loading');
  wx = await fetchWeather(st.lat, st.lon); wxKey = key;
  const b = $('wxBadge');
  if (wx.source === 'sample') { b.className = 'badge warn'; b.textContent = T('sample'); toast(T('sampleShort')); }
  else if (wx.source === 'cached') { b.className = 'badge'; b.textContent = T('cached'); }
  else { b.className = 'badge'; b.textContent = T('live', wx.days[wx.todayIdx].date); }
}

// ---------- compute + render ----------
function cfg() {
  return { crop: st.crop, soil: st.soil, method: st.method, routine: { every: st.every, depth: st.depth }, areaHa: st.area, pump: st.pump, headM: st.head, gridKg: st.grid, region: regionFor(st.lat, st.lon, st.cc), lastIrrDaysAgo: st.last };
}

function render() {
  if (!wx) return;
  const c = cfg(), crop = CROPS[st.crop];
  const dayList = applyScenario(wx.days, wx.todayIdx, st.scn);
  const past = dayList.slice(0, wx.todayIdx), future = dayList.slice(wx.todayIdx);
  const wb = $('wxBadge'); if (st.scn !== 'live') { wb.className = 'badge warn'; wb.textContent = T('scnBadge'); } else if (wx.source === 'live') { wb.className = 'badge'; wb.textContent = T('live', wx.days[wx.todayIdx].date); } else if (wx.source === 'cached') { wb.className = 'badge'; wb.textContent = T('cached'); } else { wb.className = 'badge warn'; wb.textContent = T('sample'); }
  const nHist = Math.max(0, Math.min(past.length, st.age - 1));
  const pastV = past.slice(past.length - nHist);
  const v = verdict(pastV, future, st.age, c);

  // verdict card
  const vEl = $('verdict'); vEl.className = 'card ' + v.status;
  $('vTitle').textContent = T(v.status === 'irrigate' ? 'irrigate' : v.status === 'wait' ? 'wait' : 'skip');
  const haTxt = st.area % 1 === 0 ? st.area : st.area.toFixed(2);
  const m3 = v.grossDepthMm * st.area * 10;
  let line;
  if (v.status === 'skip') line = T('vSkip', v.nextIrrigationInDays);
  else if (v.status === 'wait') line = T('vWait', Math.round(v.next3Rain));
  else line = crop.kind === 'paddy' ? T('vIrrPaddy', fmt(m3), haTxt) : T('vIrrUp', Math.round(v.grossDepthMm), fmt(m3), haTxt);
  $('vLine').textContent = line;
  const pct = Math.round(v.gauge * 100); $('gFill').style.width = Math.max(4, pct) + '%'; $('gLabel').textContent = T('gauge', pct);
  const fc = $('fc'); fc.innerHTML = '';
  const loc = st.lang === 'bn' ? 'bn-BD' : 'en-US';
  const maxR = Math.max(10, ...future.map(d => d.rain));
  future.forEach((d, i) => {
    const el = document.createElement('div'); el.className = 'day' + (i === 0 ? ' today' : '');
    const wd = i === 0 ? T('today') : new Date(d.date + 'T12:00:00').toLocaleDateString(loc, { weekday: 'short' });
    el.innerHTML = `<div>${wd}</div><div class="bar"><i style="height:${Math.max(2, 26 * d.rain / maxR)}px"></i></div><div>${d.rain.toFixed(d.rain < 10 ? 1 : 0)}<small>${T('mm')}</small></div>`;
    fc.appendChild(el);
  });

  // receipt
  const N = Math.min(60, nHist);
  if (!routineEdited && crop.kind !== 'paddy' && N >= 7) {
    const ar = autoRoutine(past.slice(past.length - N), st.age - N, c); st.every = ar.every; st.depth = ar.depth;
    $('every').value = ar.every; $('depth').value = ar.depth; c.routine = { every: ar.every, depth: ar.depth };
  }
  if (N < 7) {
    lastReceipt = null;
    ['sWater', 'sFuel', 'sCO2', 'sCH4'].forEach(id => { $(id).textContent = '—'; $(id).dataset.v = 0; });
    ['lWater', 'lFuel', 'lCO2', 'lCH4', 'lSpark'].forEach(id => { $(id).textContent = ''; });
    $('rSub').textContent = ''; $('rNote').textContent = T('rNoteShort'); $('rNote').className = 'rNote';
    drawSpark(null);
  } else {
    const win = past.slice(past.length - N);
    const rc = impactReceipt(win, st.age - N, c); lastReceipt = rc;
    const base = crop.kind === 'paddy' ? T('routineFlood') : T('routineEvery', st.every, st.depth);
    $('rSub').textContent = T('rSub', N, base);
    const saved = rc.water.savedM3;
    animateNumber($('sWater'), saved >= 0 ? saved : -saved, saved < 0); $('lWater').textContent = saved >= 0 ? T('lWaterS', Math.round(rc.water.savedPct)) : T('lWaterX');
    if (st.pump === 'diesel') { const x = rc.pump.dieselL; animateNumber($('sFuel'), Math.abs(x), x < 0); $('lFuel').textContent = x >= 0 ? T('lFuelD') : T('lFuelDx'); }
    else if (st.pump === 'electric') { const x = rc.pump.kwh; animateNumber($('sFuel'), Math.abs(x), x < 0); $('lFuel').textContent = x >= 0 ? T('lFuelE') : T('lFuelEx'); }
    else { $('sFuel').textContent = '—'; $('sFuel').dataset.v = 0; $('lFuel').textContent = T('lFuelG'); }
    const co2 = rc.totalCO2e; animateNumber($('sCO2'), Math.abs(co2), co2 < 0); $('lCO2').textContent = co2 >= 0 ? T('lCO2') : T('lCO2x');
    if (crop.kind === 'paddy') {
      if (rc.methane.applied) { animateNumber($('sCH4'), rc.methane.co2e); $('lCH4').textContent = T('lCH4'); }
      else { $('sCH4').textContent = '0'; $('sCH4').dataset.v = 0; $('lCH4').textContent = T('lCH4n'); }
    } else { $('sCH4').textContent = '—'; $('sCH4').dataset.v = 0; $('lCH4').textContent = T('lCH4na'); }
    $('lSpark').textContent = T('sparkL');
    const warn = rc.stress.routine > rc.stress.advisor && saved < 0;
    $('rNote').textContent = warn ? T('stressWarn', rc.stress.advisor, rc.stress.routine) : (crop.kind === 'paddy' ? '' : T('stressNote', rc.stress.advisor, rc.stress.routine));
    $('rNote').className = 'rNote' + (warn ? ' warn' : '');
    drawSpark(rc);
  }

  // 3D scene
  if (sceneApi) {
    const paddy = crop.kind === 'paddy', allow = SOILS[st.soil].awdAllow;
    const g = v.gauge, pondMm = paddy ? g * (PADDY.pondTarget + allow) - allow : 0;
    const rainToday = future[0].rain;
    const moist = paddy
      ? (pondMm > 0 ? [1, 0.96, 0.88, 0.8] : [0.35 + g * 0.5, 0.45 + g * 0.45, 0.55 + g * 0.35, 0.62 + g * 0.25])
      : [Math.min(1, 0.12 + g * 0.8 + rainToday * 0.012), 0.18 + g * 0.66, 0.3 + g * 0.5, 0.45 + g * 0.35];
    sceneApi.update({
      crop: st.crop, progress: st.age / seasonLength(crop), moisture: moist, pondMm, allowMm: allow, gauge: g,
      rain: rainToday, cloud: Math.min(1, (rainToday + v.next3Rain * 0.5) / 18 + 0.15), status: v.status, pump: st.pump,
    });
  }
  saveHash();
  window.__skip = { v, receipt: lastReceipt, st: { ...st }, source: wx.source, today: future[0], next: future.slice(1, 4) };
}

function drawSpark(rc) {
  const cv = $('spark'), g = cv.getContext('2d'), w = cv.width, h = cv.height;
  g.clearRect(0, 0, w, h); if (!rc) return;
  const cum = daily => { let s = 0; return daily.map(d => (s += d.irrigation * st.area * 10)); };
  const a = cum(rc.adv.daily), r = cum(rc.rou.daily); const mx = Math.max(1, ...a, ...r);
  const X = i => 4 + (w - 8) * i / Math.max(1, a.length - 1), Y = v => h - 6 - (h - 14) * v / mx;
  const line = (arr, col, wd, dash) => { g.beginPath(); arr.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)))); g.strokeStyle = col; g.lineWidth = wd; g.setLineDash(dash || []); g.lineJoin = 'round'; g.stroke(); };
  g.beginPath(); a.forEach((v, i) => (i ? g.lineTo(X(i), Y(v)) : g.moveTo(X(i), Y(v)))); g.lineTo(X(a.length - 1), Y(r[r.length - 1])); r.slice().reverse().forEach((v, i) => g.lineTo(X(r.length - 1 - i), Y(v))); g.closePath();
  g.fillStyle = 'rgba(139,227,74,.28)'; g.fill();
  line(r, '#ff9a6a', 2.5, [5, 4]); line(a, '#c9ff9a', 3);
}

// ---------- about dialog ----------
function buildAbout() {
  const e = DEFAULTS, s = SOILS[st.soil];
  $('aboutBody').innerHTML = `
  <h2>SkipPump</h2><p><b>Skip the pump when the sky has it covered.</b> A zero-install irrigation advisor that turns weather into an irrigate-or-skip call, then proves the benefit with a back-test.</p>
  <h3>How it decides</h3>
  <p>Daily weather (reference evapotranspiration <code>ET₀</code> and rain) comes from Open-Meteo for the exact spot. <b>Upland crops:</b> FAO-56 root-zone water balance — crop water use <code>ETc = Kc × ET₀</code>; irrigate when depletion reaches the readily-available water <code>RAW = p × TAW</code>. <b>Rice:</b> a ponded-water store with Alternate Wetting and Drying — re-flood to 5 cm only when the water level has fallen ${s.awdAllow} mm below the soil surface (${s.label.toLowerCase()} soil assumption).</p>
  <h3>The Impact Receipt (back-test)</h3>
  <p>For the last up-to-60 days of the crop's life, two policies are run on the <i>same real weather</i>: SkipPump, and your routine (for upland crops the default is a fixed calendar sized to the season's average crop water use, so it is right on average but blind to rain and heat spells; editable. For rice it is continuous flooding). The difference is reported as water, pump fuel, CO₂e, and — for rice — methane.</p>
  <table>
   <tr><th>Quantity</th><th>How</th></tr>
   <tr><td>Water (m³)</td><td>gross depth (mm) × area (ha) × 10; gross = net ÷ application efficiency (flood/furrow ${METHODS.flood.eff}, sprinkler ${METHODS.sprinkler.eff}, drip ${METHODS.drip.eff})</td></tr>
   <tr><td>Diesel (L)</td><td>hydraulic energy for the lift ÷ ${e.dieselSystemEff} system efficiency ÷ ${e.dieselKWhPerL} kWh/L</td></tr>
   <tr><td>Electricity (kWh)</td><td>hydraulic energy ÷ ${e.electricSystemEff} wire-to-water efficiency</td></tr>
   <tr><td>Pump CO₂e</td><td>diesel × ${e.dieselKgCO2PerL} kg CO₂/L (IPCC default); electricity × grid factor (editable, default ${e.gridKgCO2PerKWh})</td></tr>
   <tr><td>Rice methane</td><td>baseline ${e.ch4PerHaDay.southAsia} (South Asia) or ${e.ch4PerHaDay.global} (elsewhere) kg CH₄/ha/day × days × area × 0.48 (IPCC AWD factor) × GWP ${e.gwpCH4} — counted only if the field actually dried down at least once</td></tr>
  </table>
  <div class="lim"><b>Limits, stated plainly.</b> These are model estimates, not field measurements, and have not yet been validated with farmers. Savings depend on the baseline routine you enter. Soil is assumed from a texture class (no sensors). Forecast rain can be wrong. The 3D soil colours are illustrative. For comparison, published AWD trials report water savings of up to ~30% and methane reductions up to ~48% — SkipPump does not claim those numbers; it reports what its own model gives for your inputs.</div>
  <h3>Sources</h3>
  <ul>
   <li>FAO Irrigation & Drainage Paper 56 (Allen et al., 1998) — <a href="https://www.fao.org/3/x0490e/x0490e0e.htm" target="_blank" rel="noopener">soil water availability</a></li>
   <li>IRRI — <a href="https://ricetoday.irri.org/awd-saves-irrigation-water-increases-boro-rice-yield-in-bangladesh/" target="_blank" rel="noopener">AWD in Bangladesh Boro rice</a>; CCAFS — <a href="https://ccafs.cgiar.org/es/node/37217" target="_blank" rel="noopener">AWD water and methane</a></li>
   <li>IPCC 2019 Refinement rice emission factors via <a href="https://agledx.ccafs.cgiar.org/estimating-emissions/unfccc-guidance/paddy-rice/" target="_blank" rel="noopener">CCAFS AgLedx</a>; GWP from <a href="https://ghgprotocol.org/sites/default/files/2024-08/Global-Warming-Potential-Values%20%28August%202024%29.pdf" target="_blank" rel="noopener">GHG Protocol / IPCC AR6</a></li>
   <li>Bangladesh Boro diesel-pump context — <a href="https://www.mdpi.com/2073-4441/12/5/1510" target="_blank" rel="noopener">Water 2020, 12(5)</a></li>
   <li>Weather: <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo.com</a> (CC BY 4.0). 3D: three.js (MIT).</li>
  </ul>
  <p>Existing irrigation tools such as FAO CropWat and CropFit exist; SkipPump's contribution is a zero-install, farmer-facing verdict with a back-tested, assumption-visible impact receipt.</p>`;
}

// ---------- events ----------
function refresh(forceWx = false) {
  buildChips(); syncInputs(); document.getElementById('ageVal').textContent = T('dayOf', st.age, seasonLength(CROPS[st.crop]));
  ensureWeather(forceWx).then(render);
}

function wire() {
  $('age').addEventListener('input', e => { st.age = Number(e.target.value); $('ageVal').textContent = T('dayOf', st.age, seasonLength(CROPS[st.crop])); render(); });
  $('area').addEventListener('input', e => { st.area = Math.max(0.05, Number(e.target.value) || 1); render(); });
  $('last').addEventListener('change', e => { st.last = e.target.value === '' ? null : Number(e.target.value); render(); });
  $('head').addEventListener('input', e => { st.head = Math.max(1, Number(e.target.value) || 8); render(); });
  $('grid').addEventListener('input', e => { st.grid = Math.max(0, Number(e.target.value) || 0); render(); });
  $('every').addEventListener('input', e => { st.every = Math.max(1, Number(e.target.value) || 5); routineEdited = true; render(); });
  $('depth').addEventListener('input', e => { st.depth = Math.max(2, Number(e.target.value) || 40); routineEdited = true; render(); });

  let tm = 0;
  $('q').addEventListener('input', e => {
    clearTimeout(tm); const q = e.target.value.trim(); const ul = $('results');
    if (q.length < 2) { ul.hidden = true; return; }
    tm = setTimeout(async () => {
      const r = await geocode(q); ul.innerHTML = '';
      if (!r.length) { const li = document.createElement('li'); li.textContent = T('noResult'); ul.appendChild(li); }
      r.forEach(p => { const li = document.createElement('li'); li.tabIndex = 0; li.textContent = [p.name, p.admin1, p.country].filter(Boolean).join(', ');
        const pick = () => { Object.assign(st, { lat: p.lat, lon: p.lon, name: li.textContent, cc: p.cc }); ul.hidden = true; $('q').value = ''; refresh(true); };
        li.addEventListener('click', pick); li.addEventListener('keydown', ev => { if (ev.key === 'Enter') pick(); }); ul.appendChild(li); });
      ul.hidden = false;
    }, 320);
  });
  $('btnGeo').addEventListener('click', () => {
    if (!navigator.geolocation) return toast(T('geoFail'));
    navigator.geolocation.getCurrentPosition(p => { Object.assign(st, { lat: +p.coords.latitude.toFixed(3), lon: +p.coords.longitude.toFixed(3), name: T('myloc'), cc: '' }); refresh(true); }, () => toast(T('geoFail')), { timeout: 8000 });
  });
  $('btnLang').addEventListener('click', () => { st.lang = st.lang === 'en' ? 'bn' : 'en'; applyLang(); refresh(); });
  const open = () => { buildAbout(); $('about').showModal(); };
  $('btnAbout').addEventListener('click', open); $('btnHow').addEventListener('click', open);
  $('btnSetup').addEventListener('click', () => {
    const p = $('panel'); p.classList.toggle('closed'); const o = !p.classList.contains('closed');
    $('btnSetup').setAttribute('aria-expanded', String(o)); document.body.classList.toggle('panel-open', o);
  });
}

// ---------- boot ----------
loadHash();
const small = matchMedia('(max-width:900px)').matches;
if (small) { $('panel').classList.add('closed'); $('btnSetup').setAttribute('aria-expanded', 'false'); } else document.body.classList.add('panel-open');
buildPresets(); applyLang(); wire(); syncInputs();
sceneApi = createScene($('scene'));
if (!sceneApi) $('nowebgl').hidden = false;
refresh(true);
window.__ready = true;
