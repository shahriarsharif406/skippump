# Devpost draft: SkipPump

**Tagline:** Skip the pump when the sky has it covered.

## Inspiration
Many small farms irrigate on a calendar or by feel. Pumps (often diesel) run the day before a storm. The weather data to avoid that is free, but it never arrives as one clear decision.

## What it does
Pick your field, crop and soil. SkipPump says IRRIGATE, SKIP or WAIT today, then shows an Impact Receipt: water, pump fuel, CO2e (and rice methane) saved over the last 60 days versus your usual routine, on the same real weather.

## How we built it
Plain JavaScript + Three.js, no backend. FAO-56 water balance (rice: Alternate Wetting and Drying) driven by Open-Meteo ET0 and rain. Emissions from IPCC factors. 14 unit tests on the model. English and Bangla.

## Environmental impact
Less pumping means less groundwater, diesel and electricity used; AWD rice also cuts methane. The receipt makes the saving visible per field, using the farmer's own baseline.

## Challenges
Making the comparison fair: both policies are charged to refill the field at the end, so finishing drier is never rewarded. Keeping claims honest: published AWD figures are cited as context, not as our results.

## Accomplishments
Auditable numbers, a "How is this calculated?" panel, and a live 3D field that reacts to "What if?" scenarios.

## What we learned
A clear decision plus a transparent receipt matters more than a fancier model.

## Limitations
Model estimates, not field-validated. Savings depend on the baseline. Soil from texture class. Offline fallback data is synthetic and labelled.

## What's next
Sensor/soil-test input, SMS/WhatsApp daily verdict, field trials with farmers.

## Built with
JavaScript, Three.js, Open-Meteo API, FAO-56, IPCC emission factors, GitHub Pages

## Data credit
Weather: Open-Meteo (CC BY 4.0).
