import assert from 'node:assert/strict';
import { autoRoutine, simulate, impactReceipt, verdict, kcAt, CROPS, METHODS, pumpEnergy, sampleWeather, DEFAULTS } from '../src/model.js';

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; console.log('ok  ', name); } catch (e) { console.error('FAIL', name, '\n', e.message); process.exitCode = 1; } };

const dry = (n, et0 = 5) => Array.from({ length: n }, (_, i) => ({ date: `d${i}`, et0, rain: 0 }));
const wet = (n, rain = 30) => Array.from({ length: n }, (_, i) => ({ date: `d${i}`, et0: 3, rain }));

t('kc curve hits FAO values', () => {
  const c = CROPS.tomato;
  assert.equal(kcAt(c, 1), 0.6);
  assert.equal(kcAt(c, 30 + 40 + 10), 1.15);
  assert.ok(kcAt(c, 30 + 40 + 40 + 25) <= 0.8 + 1e-9);
  assert.ok(kcAt(c, 30 + 20) > 0.6 && kcAt(c, 30 + 20) < 1.15);
});

t('upland: no rain -> advisor irrigates, water ~ ETc/eff in the long run', () => {
  const days = dry(60, 5);
  const cfg = { crop: 'maize', soil: 'loam', method: 'drip', routine: METHODS.drip.routine };
  const a = simulate(days, 40, 'advisor', cfg);
  const etSum = a.daily.reduce((s, d) => s + d.etc, 0);
  const net = a.totals.grossMm * METHODS.drip.eff + a.end.Dr; // water pumped + what the soil still owes
  assert.ok(Math.abs(net - etSum) / etSum < 0.02, `net ${net} vs ET ${etSum}`);
  assert.equal(a.totals.stressDays, 0);
});

t('upland: heavy rain -> advisor irrigates nothing, routine still pumps', () => {
  const days = wet(30, 25);
  const cfg = { crop: 'tomato', soil: 'loam', method: 'flood', routine: METHODS.flood.routine };
  const a = simulate(days, 50, 'advisor', cfg), r = simulate(days, 50, 'routine', cfg);
  assert.equal(a.totals.grossMm, 0);
  assert.ok(r.totals.grossMm > 100);
});

t('upland: Dr never negative, bounded', () => {
  const days = sampleWeather(60, 0);
  const cfg = { crop: 'potato', soil: 'sandy', method: 'sprinkler', routine: METHODS.sprinkler.routine };
  for (const pol of ['advisor', 'routine']) {
    const s = simulate(days, 20, pol, cfg);
    s.daily.forEach(d => { assert.ok(d.Dr >= 0); assert.ok(d.Dr < 1e4); });
  }
});

t('paddy: continuous flooding keeps pond >= 0; AWD uses less water in dry weather', () => {
  const days = dry(60, 4.5);
  const cfg = { crop: 'rice', soil: 'loam', method: 'flood', routine: METHODS.flood.routine };
  const a = simulate(days, 20, 'advisor', cfg), r = simulate(days, 20, 'routine', cfg);
  assert.ok(a.totals.grossMm < r.totals.grossMm, `awd ${a.totals.grossMm} cf ${r.totals.grossMm}`);
  assert.ok(a.totals.drydownEvents >= 1);
  assert.ok(r.daily.every(d => d.S >= -1));
  const pct = 100 * (1 - a.totals.grossMm / r.totals.grossMm);
  console.log('      paddy dry-weather model saving:', pct.toFixed(1) + '% (literature: up to ~30%)');
});

t('paddy: mass balance closes', () => {
  const days = sampleWeather(60, 0);
  const cfg = { crop: 'rice', soil: 'clay', method: 'flood', routine: METHODS.flood.routine };
  const s = simulate(days, 10, 'advisor', cfg);
  // S_end = S_start + rain - ETc - perc + netIrr - overflow ; check via recomputation
  let S = 50, netIrr = 0;
  s.daily.forEach(d => { netIrr += d.irrigation * METHODS.flood.eff; });
  const rain = s.daily.reduce((a, d) => a + d.rain, 0), et = s.daily.reduce((a, d) => a + d.etc, 0), ov = s.daily.reduce((a, d) => a + d.overflow, 0);
  const perc = (S + rain + netIrr - et - ov - s.end.S);
  assert.ok(perc > 0, 'implied percolation must be positive');
  assert.ok(perc / 60 <= 2.0 + 1e-6 && perc / 60 >= 0.6 - 1e-6, `implied perc ${perc / 60} mm/day outside clay [0.6, 2]`);
});

t('impact receipt: equal when policies equal; savings = routine - advisor', () => {
  const days = sampleWeather(60, 0);
  const cfg = { crop: 'tomato', soil: 'loam', method: 'flood', routine: METHODS.flood.routine, areaHa: 2, pump: 'diesel', headM: 8, region: 'global', gridKg: 0.5 };
  const r = impactReceipt(days, 60, cfg);
  assert.ok(Math.abs(r.water.savedM3 - (r.water.routineM3 - r.water.advisorM3)) < 1e-9);
  assert.ok(Math.abs(r.pump.co2 - r.pump.dieselL * DEFAULTS.dieselKgCO2PerL) < 1e-6);
  assert.equal(r.methane.applied, false);
});

t('state-matched receipt: ending drier is not rewarded (no-rain constant demand -> ~zero saving)', () => {
  const days = dry(60, 4);
  const cfg = { crop: 'tomato', soil: 'clay', method: 'drip', routine: METHODS.drip.routine, areaHa: 1, pump: 'diesel', headM: 8, region: 'global', gridKg: 0.5 };
  const r = impactReceipt(days, 30, { ...cfg, routine: autoRoutine(days, 30, cfg) });
  assert.ok(Math.abs(r.water.savedPct) < 12, String(r.water.savedPct));
  assert.ok(r.closing.advisorMm >= 0 && r.closing.routineMm >= 0);
});

t('pump energy: diesel L per 1000 m3 at 8 m head is plausible (10-25 L)', () => {
  const e = pumpEnergy('diesel', 8);
  const per1000 = e.litresPerM3 * 1000;
  assert.ok(per1000 > 10 && per1000 < 25, String(per1000));
  assert.equal(pumpEnergy('gravity', 8).kgCO2PerM3, 0);
});

t('rice methane only counts when the field actually dried down', () => {
  const cfg = { crop: 'rice', soil: 'loam', method: 'flood', routine: METHODS.flood.routine, areaHa: 1, pump: 'diesel', headM: 8, region: 'southAsia', gridKg: 0.5 };
  const rainy = impactReceipt(wet(40, 20), 20, cfg);
  assert.equal(rainy.methane.applied, false);
  const dryR = impactReceipt(dry(40, 4.5), 20, cfg);
  assert.equal(dryR.methane.applied, true);
  const expectedKg = 0.85 * 40 * 1 * 0.48;
  assert.ok(Math.abs(dryR.methane.kgCH4 - expectedKg) < 1e-9);
  assert.ok(Math.abs(dryR.methane.co2e - expectedKg * 27) < 1e-9);
});

t('verdict: dry spell -> irrigate (overdue); recently irrigated -> skip; rain coming -> wait', () => {
  const cfg = { crop: 'maize', soil: 'sandy', method: 'flood', routine: METHODS.flood.routine };
  const dryPast = dry(30, 6), dryFuture = dry(7, 6);
  assert.equal(verdict(dryPast, dryFuture, 50, { ...cfg, lastIrrDaysAgo: 12 }).status, 'irrigate');
  assert.equal(verdict(dryPast, dryFuture, 50, { ...cfg, lastIrrDaysAgo: 1 }).status, 'skip');
  const rainSoon = dry(7, 6).map((d, i) => i >= 1 && i <= 2 ? { ...d, rain: 35 } : d);
  assert.equal(verdict(dryPast, rainSoon, 50, { ...cfg, lastIrrDaysAgo: 12 }).status, 'wait');
  // wet past: even if last irrigation was long ago, rain refilled the soil
  assert.equal(verdict(wet(30, 20), dryFuture, 50, { ...cfg, lastIrrDaysAgo: 12 }).status, 'skip');
  // unknown history falls back to the hypothetical advisor path without throwing
  const u = verdict(dryPast, dryFuture, 50, cfg);
  assert.ok(['skip', 'irrigate', 'wait'].includes(u.status));
});

t('verdict: paddy AWD - flooded -> skip, dried down -> irrigate', () => {
  const cfg = { crop: 'rice', soil: 'loam', method: 'flood', routine: METHODS.flood.routine };
  assert.equal(verdict(dry(30, 4.5), dry(7, 4.5), 40, { ...cfg, lastIrrDaysAgo: 1 }).status, 'skip');
  assert.equal(verdict(dry(30, 4.5), dry(7, 4.5), 40, { ...cfg, lastIrrDaysAgo: 25 }).status, 'irrigate');
});

t('sample weather is deterministic and flagged shape', () => {
  const a = sampleWeather(60, 7, new Date('2026-12-10')), b = sampleWeather(60, 7, new Date('2026-12-10'));
  assert.deepEqual(a, b);
  assert.equal(a.length, 67);
  assert.ok(a.every(d => d.et0 > 0 && d.rain >= 0));
});

t('auto routine: sized to mean ETc, so in a no-rain steady spell it matches the advisor closely', () => {
  const days = dry(60, 4);
  const cfg = { crop: 'maize', soil: 'loam', method: 'flood' };
  const ar = autoRoutine(days, 40, cfg);
  const ref = simulate(days, 40, 'routine', { ...cfg, routine: ar }), adv = simulate(days, 40, 'advisor', { ...cfg, routine: ar });
  const r = impactReceipt(days, 40, { ...cfg, routine: ar, areaHa: 1, pump: 'diesel', headM: 8, region: 'global', gridKg: 0.5 });
  const diff = Math.abs(r.water.savedM3) / r.water.routineM3;
  assert.ok(diff < 0.12, 'state-matched diff ' + diff);
  assert.equal(ar.every, 5);
  // with rain the routine wastes water the advisor saves
  const rainy = days.map((d, i) => (i % 6 === 2 ? { ...d, rain: 30 } : d));
  const r2 = simulate(rainy, 40, 'routine', { ...cfg, routine: autoRoutine(rainy, 40, cfg) }).totals.grossMm, a2 = simulate(rainy, 40, 'advisor', cfg).totals.grossMm;
  assert.ok(a2 < r2);
});

console.log(`\n${passed} passed`);
