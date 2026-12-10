// SkipPump water-balance model. Pure functions, no DOM, no network.
// Method: FAO-56 (Allen et al. 1998) root-zone depletion for upland crops,
// and a simple ponded-water store with Alternate Wetting and Drying (AWD) for paddy rice.
// All numbers are model estimates, not field measurements.

export const SOILS = {
  sandy: { label: 'Sandy', fc: 0.12, wp: 0.045, perc: 6, awdAllow: 15 },
  loam:  { label: 'Loam',  fc: 0.25, wp: 0.12,  perc: 4, awdAllow: 25 },
  clay:  { label: 'Clay',  fc: 0.36, wp: 0.22,  perc: 2, awdAllow: 35 },
};

// Application efficiency (fraction of pumped water that reaches the root zone) - FAO typical values.
export const METHODS = {
  flood:     { label: 'Flood / furrow', eff: 0.60, routine: { every: 5, depth: 40 } },
  sprinkler: { label: 'Sprinkler',      eff: 0.75, routine: { every: 3, depth: 20 } },
  drip:      { label: 'Drip',           eff: 0.90, routine: { every: 1, depth: 5 } },
};

// kc = [ini, mid, end]; stages = [ini, dev, mid, late] days (FAO-56 tables 11-12, rooting & p from table 22).
export const CROPS = {
  rice:   { label: 'Rice (AWD)', kind: 'paddy', kc: [1.05, 1.20, 0.90], stages: [30, 30, 60, 30], zr: [0.25, 0.25], p: 0 },
  tomato: { label: 'Tomato',     kind: 'upland', kc: [0.60, 1.15, 0.80], stages: [30, 40, 40, 25], zr: [0.25, 0.80], p: 0.40 },
  maize:  { label: 'Maize',      kind: 'upland', kc: [0.30, 1.20, 0.60], stages: [20, 35, 40, 30], zr: [0.25, 1.00], p: 0.55 },
  wheat:  { label: 'Wheat',      kind: 'upland', kc: [0.30, 1.15, 0.25], stages: [15, 25, 50, 30], zr: [0.25, 1.00], p: 0.55 },
  potato: { label: 'Potato',     kind: 'upland', kc: [0.50, 1.15, 0.75], stages: [25, 30, 45, 30], zr: [0.25, 0.60], p: 0.35 },
};

export const PADDY = {
  pondTarget: 50,   // mm of standing water after irrigation
  pondMax: 100,     // mm: bund height, rain above this runs off
  pondMinFlood: 20, // mm: farmer under continuous flooding refills below this
  dryPercFactor: 0.3, // percolation falls when the water level is below the soil surface
};

export const DEFAULTS = {
  dieselKgCO2PerL: 2.68,       // IPCC 2006 74.1 tCO2/TJ x 43 TJ/Gg x ~0.84 kg/L
  dieselKWhPerL: 9.97,         // ~35.9 MJ/L
  dieselSystemEff: 0.15,       // engine x pump x pipework, overall
  electricSystemEff: 0.45,     // wire-to-water
  gridKgCO2PerKWh: 0.50,       // editable assumption
  pumpHeadM: 8,
  ch4PerHaDay: { southAsia: 0.85, global: 1.19 }, // IPCC 2019 Table 5.11 baseline (continuously flooded)
  awdCH4Factor: 0.52,          // IPCC 2006 AWD scaling factor (48% reduction)
  gwpCH4: 27.0,                // IPCC AR6 GWP100, non-fossil methane
};

export function kcAt(crop, age) {
  const [ini, mid, end] = crop.kc;
  const [l1, l2, l3, l4] = crop.stages;
  if (age <= l1) return ini;
  if (age <= l1 + l2) return ini + (mid - ini) * (age - l1) / l2;
  if (age <= l1 + l2 + l3) return mid;
  if (age <= l1 + l2 + l3 + l4) return mid + (end - mid) * (age - l1 - l2 - l3) / l4;
  return end;
}

export function seasonLength(crop) { return crop.stages.reduce((a, b) => a + b, 0); }

function rootDepth(crop, age) {
  const [z0, z1] = crop.zr;
  const grow = crop.stages[0] + crop.stages[1];
  if (age >= grow) return z1;
  return z0 + (z1 - z0) * Math.max(0, age) / grow;
}

function upland(cropKey, soilKey) {
  const crop = CROPS[cropKey], soil = SOILS[soilKey];
  return {
    crop, soil,
    taw(age) { return 1000 * (soil.fc - soil.wp) * rootDepth(crop, age); },
    raw(age) { return crop.p * 1000 * (soil.fc - soil.wp) * rootDepth(crop, age); },
  };
}

/**
 * Simulate a policy over a list of days.
 * days: [{date, et0, rain}] oldest first. ageAtStart: crop age (days after planting) on days[0].
 * policy: 'advisor' | 'routine'.
 * opts: { crop, soil, method, routine:{every,depth}, startState }
 * Returns { daily:[...], totals:{grossMm, events, stressDays, dryDays, drydownEvents}, end:{state} }
 */
export function simulate(days, ageAtStart, policy, opts) {
  const crop = CROPS[opts.crop], soil = SOILS[opts.soil];
  const eff = METHODS[opts.method].eff;
  const daily = [];
  let grossTotal = 0, events = 0, stressDays = 0, dryDays = 0, drydownEvents = 0, wasDry = false;
  let sinceIrr = opts.startState?.sinceIrr ?? 0; // the routine starts a fresh cycle on day 1 (no free wasted first irrigation)

  if (crop.kind === 'paddy') {
    let S = opts.startState?.S ?? PADDY.pondTarget;
    days.forEach((d, i) => {
      const age = ageAtStart + i;
      const etc = kcAt(crop, age) * d.et0;
      const perc = soil.perc * (S > 0 ? 1 : PADDY.dryPercFactor);
      S = S + d.rain - etc - perc;
      let overflow = 0;
      if (S > PADDY.pondMax) { overflow = S - PADDY.pondMax; S = PADDY.pondMax; }
      let irr = 0, netIrr = 0;
      const trigger = policy === 'none' ? false : policy === 'advisor' ? (S <= -soil.awdAllow) : (S < PADDY.pondMinFlood);
      if (trigger) { netIrr = PADDY.pondTarget - S; irr = netIrr / eff; S = PADDY.pondTarget; }
      grossTotal += irr; if (irr > 0) events++;
      const dry = S <= 0 && !trigger;
      if (dry) dryDays++;
      if (dry && !wasDry) drydownEvents++;
      wasDry = dry;
      daily.push({ date: d.date, etc, rain: d.rain, irrigation: irr, S, overflow, trigger });
    });
    return { daily, totals: { grossMm: grossTotal, events, stressDays: 0, dryDays, drydownEvents }, end: { S, sinceIrr } };
  }

  const u = upland(opts.crop, opts.soil);
  let Dr = opts.startState?.Dr ?? 0;
  const routine = opts.routine;
  days.forEach((d, i) => {
    const age = Math.max(1, ageAtStart + i);
    const etc = kcAt(crop, age) * d.et0;
    const raw = u.raw(age), taw = u.taw(age);
    Dr = Math.max(0, Dr + etc - d.rain);
    Dr = Math.min(Dr, taw * 1.5); // permanent-wilting guard so the state stays bounded
    let irr = 0, trigger = false;
    sinceIrr++;
    if (policy === 'none') {
      // no irrigation applied: used to roll the field forward since the last known irrigation
    } else if (policy === 'advisor') {
      if (Dr >= raw) { trigger = true; irr = Dr / eff; Dr = 0; }
    } else {
      if (sinceIrr >= routine.every) {
        trigger = true; irr = routine.depth; sinceIrr = 0;
        Dr = Math.max(0, Dr - irr * eff);
      }
    }
    if (policy === 'advisor' && trigger) sinceIrr = 0;
    const stressed = Dr > raw;
    if (stressed) stressDays++;
    grossTotal += irr; if (irr > 0) events++;
    daily.push({ date: d.date, etc, rain: d.rain, irrigation: irr, Dr, raw, taw, trigger, stressed });
  });
  return { daily, totals: { grossMm: grossTotal, events, stressDays, dryDays: 0, drydownEvents: 0 }, end: { Dr, sinceIrr } };
}

/**
 * Fair default baseline for upland crops: a fixed-interval calendar schedule whose depth is sized to the
 * AVERAGE crop water use over the window (so it is right on average but blind to rain and heat spells).
 */
export function autoRoutine(days, ageAtStart, cfg) {
  const crop = CROPS[cfg.crop], m = METHODS[cfg.method];
  const mean = days.reduce((s, d, i) => s + kcAt(crop, Math.max(1, ageAtStart + i)) * d.et0, 0) / Math.max(1, days.length);
  const every = m.routine.every;
  return { every, depth: Math.max(2, Math.round(mean * every / m.eff)) };
}

/** Pump fuel / electricity per cubic metre. */
export function pumpEnergy(pump, headM, grid = DEFAULTS.gridKgCO2PerKWh) {
  const hydraulicKWh = 9.81 * 1000 * headM / 3.6e6; // per m3
  if (pump === 'diesel') {
    const litres = hydraulicKWh / DEFAULTS.dieselSystemEff / DEFAULTS.dieselKWhPerL;
    return { litresPerM3: litres, kwhPerM3: 0, kgCO2PerM3: litres * DEFAULTS.dieselKgCO2PerL };
  }
  if (pump === 'electric') {
    const kwh = hydraulicKWh / DEFAULTS.electricSystemEff;
    return { litresPerM3: 0, kwhPerM3: kwh, kgCO2PerM3: kwh * grid };
  }
  return { litresPerM3: 0, kwhPerM3: 0, kgCO2PerM3: 0 }; // gravity / canal
}

const mmToM3 = (mm, ha) => mm * ha * 10;

/**
 * Back-test the advisor against the farmer's routine over `days` and convert to impact.
 */
export function impactReceipt(days, ageAtStart, cfg) {
  const base = { crop: cfg.crop, soil: cfg.soil, method: cfg.method, routine: cfg.routine };
  const adv = simulate(days, ageAtStart, 'advisor', base);
  const rou = simulate(days, ageAtStart, 'routine', base);
  const ha = cfg.areaHa;
  // State-matched comparison: both policies are charged the water needed to refill the field at the end of
  // the window, so a policy is never rewarded merely for finishing the back-test with a drier soil.
  const eff = METHODS[cfg.method].eff;
  const closing = sim => (CROPS[cfg.crop].kind === 'paddy' ? Math.max(0, PADDY.pondTarget - sim.end.S) : Math.max(0, sim.end.Dr)) / eff;
  const advClose = closing(adv), rouClose = closing(rou);
  const waterAdv = mmToM3(adv.totals.grossMm + advClose, ha);
  const waterRou = mmToM3(rou.totals.grossMm + rouClose, ha);
  const saved = waterRou - waterAdv;
  const e = pumpEnergy(cfg.pump, cfg.headM, cfg.gridKg);
  const dieselL = saved * e.litresPerM3;
  const kwh = saved * e.kwhPerM3;
  const pumpCO2 = saved * e.kgCO2PerM3;
  let methaneCO2 = 0, methaneApplied = false, methaneKg = 0;
  if (CROPS[cfg.crop].kind === 'paddy' && adv.totals.drydownEvents >= 1) {
    const ef = cfg.region === 'southAsia' ? DEFAULTS.ch4PerHaDay.southAsia : DEFAULTS.ch4PerHaDay.global;
    const baselineCH4 = ef * days.length * ha;                 // continuously flooded
    methaneKg = baselineCH4 * (1 - DEFAULTS.awdCH4Factor);
    methaneCO2 = methaneKg * DEFAULTS.gwpCH4;
    methaneApplied = true;
  }
  return {
    n: days.length,
    adv, rou, closing: { advisorMm: advClose, routineMm: rouClose },
    water: { advisorM3: waterAdv, routineM3: waterRou, savedM3: saved, savedPct: waterRou > 0 ? 100 * saved / waterRou : 0 },
    pump: { dieselL, kwh, co2: pumpCO2 },
    methane: { applied: methaneApplied, kgCH4: methaneKg, co2e: methaneCO2 },
    totalCO2e: pumpCO2 + methaneCO2,
    stress: { advisor: adv.totals.stressDays, routine: rou.totals.stressDays },
    events: { advisor: adv.totals.events, routine: rou.totals.events },
  };
}

/**
 * Today's verdict. `past` = completed days up to yesterday, `future` = today + forecast days.
 * Uses the advisor policy state at the end of `past`, then looks ahead with the forecast.
 */
export function verdict(past, future, ageToday, cfg) {
  const base = { crop: cfg.crop, soil: cfg.soil, method: cfg.method, routine: cfg.routine };
  const crop = CROPS[cfg.crop];
  const k = cfg.lastIrrDaysAgo; // days since last irrigation (yesterday = 1), or null/undefined if unknown
  let hist;
  if (Number.isFinite(k) && k >= 1) {
    // Field was refilled at the end of that day; roll forward with the weather since, no irrigation.
    const slice = k - 1 > 0 ? past.slice(Math.max(0, past.length - (k - 1))) : [];
    const full = crop.kind === 'paddy' ? { S: PADDY.pondTarget } : { Dr: 0 };
    hist = simulate(slice, ageToday - slice.length, 'none', { ...base, startState: full });
  } else {
    hist = simulate(past, ageToday - past.length, 'advisor', base);
  }
  const fwd = simulate(future, ageToday, 'advisor', { ...base, startState: hist.end });
  const todayRec = fwd.daily[0];
  const needToday = todayRec.trigger;
  const next3Rain = future.slice(1, 4).reduce((a, d) => a + d.rain, 0);
  const nextIdx = fwd.daily.findIndex(r => r.trigger);
  let status, reason;
  if (needToday) {
    const need = todayRec.irrigation * METHODS[cfg.method].eff; // net depth the crop needs today
    if (next3Rain >= 0.6 * Math.max(need, 10)) { status = 'wait'; reason = 'rain'; }
    else { status = 'irrigate'; reason = 'dry'; }
  } else { status = 'skip'; reason = 'ok'; }
  let gauge;
  if (crop.kind === 'paddy') {
    const allow = SOILS[cfg.soil].awdAllow;
    const s = todayRec.trigger ? -allow : todayRec.S;
    gauge = Math.max(0, Math.min(1, (s + allow) / (PADDY.pondTarget + allow)));
  } else {
    const raw = todayRec.raw;
    const dr = todayRec.trigger ? raw : (todayRec.Dr ?? 0);
    gauge = Math.max(0, Math.min(1, 1 - dr / Math.max(1, raw)));
  }
  return {
    status, reason, gauge,
    todayEtc: todayRec.etc,
    todayRain: future[0].rain,
    next3Rain,
    nextIrrigationInDays: nextIdx === -1 ? null : nextIdx,
    netDepthMm: needToday ? todayRec.irrigation * METHODS[cfg.method].eff : 0,
    grossDepthMm: needToday ? todayRec.irrigation : 0,
  };
}

/** Deterministic synthetic weather, used ONLY when the live API is unreachable. Not real data. */
export function sampleWeather(pastDays = 60, futureDays = 7, startDate = new Date()) {
  let seed = 20261210;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const out = [];
  const total = pastDays + futureDays;
  const start = new Date(startDate); start.setDate(start.getDate() - pastDays);
  let wet = 0;
  for (let i = 0; i < total; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i);
    const wave = Math.sin(i / 9) * 0.5;
    wet = rnd() < 0.09 ? 1 : (wet > 0 && rnd() < 0.3 ? 1 : 0);
    const rain = wet ? Math.round((2 + rnd() * rnd() * 28) * 10) / 10 : 0;
    const et0 = Math.max(1.2, Math.round((3.6 + wave + (rnd() - 0.5) * 1.2 - (rain > 10 ? 1.2 : 0)) * 10) / 10);
    out.push({ date: d.toISOString().slice(0, 10), et0, rain });
  }
  return out;
}
