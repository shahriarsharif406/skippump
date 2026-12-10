# Green Shift Hacks — project decision (2026-12-10)

Time-box: under 2 days left, so stages 1, 3, 6 deep; 2, 4, 5 short (per skill).

## Stage 1 — Rules (see evidence.csv E1-E3)
Mandatory: working prototype, complete Devpost page (story, team, demo video/walkthrough, source or build instructions), explain problem/users/approach/expected benefit/tools/limitations. Student-only. Scoring: Environmental Impact only. Deadline Dec 11 04:00 GMT+6.
Open question for the user: none blocking (student status stated by user).

## Stage 3 — Problems shortlisted (with evidence)
| # | Problem | Evidence | Crowded? |
|---|---|---|---|
| P1 | Over-irrigation: pumps run on routine, not on crop need | E8-E12 | Tools exist (CropWat etc.) but farmer adoption is low |
| P2 | Household food waste | E6 | Very crowded |
| P3 | Dirty-grid appliance timing | E5 | Crowded, 4+ existing |
| P4 | E-waste / repair | E7 | Generic finders |
| P5 | Rice paddy methane | E9, E13, E14 | Few simple farmer tools |

## Stage 6 — Stress test of top options
- **Carbon-aware scheduling (P3):** judges have seen it; savings per household tiny. Reject.
- **Food rescue (P2, prior Uddhrito idea):** impact real but marketplace needs supply side; cannot be proven in a prototype. Reject for this entry.
- **SkipPump (P1+P5):** *Why it could fail:* "another irrigation calculator" (E17). *Mitigation:* the product is the **Impact Receipt** — a back-test of the last 60 days vs the farmer's routine, in m3 water, L diesel, kg CO2e, with every assumption editable. *Weak point:* savings depend on the baseline routine → user enters their own; default is labelled an assumption. *Demo risk:* live API → bundled sample clearly labelled. *Feasibility:* static site, GitHub Pages, no backend, ~3 hours.

## Selection (score /100)
| Criterion | SkipPump | Carbon scheduler | Food rescue |
|---|---|---|---|
| Criteria alignment (25) | 23 | 18 | 14 |
| Problem & impact (20) | 17 | 10 | 14 |
| Innovation (20) | 12 | 8 | 7 |
| Technical depth (15) | 12 | 9 | 8 |
| Demo (10) | 9 | 6 | 7 |
| Feasibility (10) | 8 | 8 | 5 |
| **Total** | **81** | **59** | **55** |

Scores are my judgement from the evidence above, not measured values.

## Decision
Build **SkipPump** — "Skip the pump when the sky has it covered." A zero-install web app: pick a place and crop, get today's IRRIGATE / SKIP verdict from the FAO-56 soil-water balance with Open-Meteo ET0 + rain forecast, and an Impact Receipt (water, pump fuel, CO2e, rice methane) from a 60-day back-test against the farmer's routine. Global (any location); Bangladesh Boro rice as the featured case study.

## Honest limits to state on Devpost
Model estimates, not field measurements; not yet validated with farmers; savings depend on the baseline routine entered; sensor-free so soil is assumed; rice methane uses IPCC default factors.
