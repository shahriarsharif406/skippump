# SkipPump

**Skip the pump when the sky has it covered.**
A zero-install web app that tells a farmer, for their exact field, whether to **irrigate, skip or wait today**, then proves the benefit with a back-test: water, pump fuel, CO2e and (for rice) methane saved over the last 60 days versus their usual routine.

Built for **Green Shift Hacks** (criterion: environmental impact).

## Why
Many small farms irrigate on a fixed calendar or by feel. Pumps run (often on diesel) the day before a storm, or the soil is watered when it did not need it. Weather services already publish evapotranspiration and rain forecasts; farmers just do not get them as one clear decision.

## What it does
1. Pick a place (search, GPS or a preset), crop, crop age, soil texture and irrigation method.
2. Get a verdict from the FAO-56 water balance fed by Open-Meteo ET0 + rain: **IRRIGATE / SKIP / WAIT** (waits if meaningful rain is forecast within 3 days).
3. See the **Impact Receipt**: back-test of the last up to 60 days, SkipPump vs your routine (editable), same real weather, state-matched at the end.
4. Try **What if?** (dry spell, rain coming, storm today) on a 3D cutaway of the field.
5. English / বাংলা, shareable URL state, works on phones.

## Model (see the in-app "How is this calculated?")
- Upland crops: root-zone depletion, ETc = Kc x ET0, irrigate at readily-available water, gross = net / efficiency (flood 0.60, sprinkler 0.75, drip 0.90).
- Rice: ponded store with Alternate Wetting and Drying (re-flood only when the water level is X mm below the soil surface).
- Pump energy from hydraulic work / efficiency; diesel 2.68 kg CO2/L; grid factor editable.
- Rice methane: IPCC 2019 baseline emission factor x AWD scaling factor 0.48 x GWP 27.0 (AR6), only counted if the field actually dried down.

## Honest limits
- Model estimates, **not field-validated**; no sensor data.
- Savings depend on the baseline routine you enter. The default baseline for upland crops is a fixed calendar sized to average crop water use, which is right on average but blind to weather.
- Soil is assumed from texture class. Forecast rain can be wrong.
- If the live weather API is unreachable the app shows clearly-labelled **synthetic sample data**; those numbers are illustrative only.
- Similar tools exist (CropWat, CropFit, pyfao56 and others). SkipPump's angle is a one-tap decision plus an auditable impact receipt, not a new agronomic model.

## Run locally
```bash
npm install        # only needed for tests / screenshots
npm test           # unit tests for the model
npm run serve      # then open http://localhost:8080
```
No build step: static files, Three.js is vendored in `vendor/`.

## Data, sources and credits
- Weather data: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).
- FAO Irrigation and Drainage Paper 56 (Allen et al., 1998).
- IPCC 2019 Refinement, Vol. 4 ch. 5 (rice methane); IPCC AR6 GWP.
- IRRI / CCAFS work on Alternate Wetting and Drying (context only, not used as SkipPump's own numbers).
- Three.js (MIT). Full evidence log: `research/evidence.csv`.

License: MIT
