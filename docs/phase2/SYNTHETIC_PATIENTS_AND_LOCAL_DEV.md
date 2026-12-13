# Synthetic patients A–T and local development

All records here are invented. They contain no real patient data. The two synthetic CANTAB PDFs (`tests/fixtures/`) carry obviously fake identifiers so the tests can confirm that identifiers are discarded.

## Synthetic patients (`src/dev/synthetic-patients.js`)
| ID | Scenario | Notable expected behaviour |
|---|---|---|
| A | MoCA total only | No domain readings; general plan |
| B | Complete MoCA, weak delayed recall | Episodic memory MoCA concern → secondary (clinician may raise) |
| C | MoCA attention/executive concerns | Attention / executive review candidates |
| D | Hindi MoCA, 4 years of education | Education adjustment applied once; literacy-aware activities |
| E | CANTAB only: low PAL and MTS speed | CANTAB concerns; sensory/motor prompt |
| F | CANTAB only: low PAL, superior SWM strategy | Strength hypothesis (organised learning) |
| G | Both, concordant memory concern | Concordant concern → primary |
| H | MoCA recall 5/5, PAL percentile 2 | Discordant → clinician review |
| I | MoCA recall 0/5, PAL percentile 90 | Discordant → clinician review |
| J | Normal-range CANTAB, subjective concerns | SCD template; report class used despite range crossing |
| K | Mild dementia with caregiver | Mild-dementia template (5 min start); caregiver-assisted sessions |
| L | Needs supported activities | Greater-support template; supported-only activities |
| M | Visual/motor difficulties | Time pressure prohibited; timed activities excluded |
| N | Incomplete assessment | Missing stays missing; unreliable measure flagged |
| O | All games excluded | `NO_ELIGIBLE_ACTIVITY`; cannot be activated |
| P | One eligible activity | Programme runs with a single activity |
| Q | Good accuracy, frequent fatigue | Rule F every week; never increased |
| R | Poor accuracy, good tolerance | Duration can increase; difficulty stays low |
| S | High optional, low prescribed practice | Adherence ≈ 21 % despite > 6000 optional minutes; engagement flag |
| T | No cognitive assessment | Clinician-approved general practice |

52-week simulation summary (unit tests; start 5 Jan 2026; seeded engagement):

| Patients | Average weekly adherence | Duration |
|---|---|---|
| A–J, M, P, R, T | 78–86 % | rose 10 → 20 min with agreement, then stopped at initial + 10 pending clinician approval |
| K (mild dementia) | 73 % | 5 → 15 |
| L (greater support) | 61 % | 5 → 15 |
| N (incomplete, low attendance) | 53 % | 10 → 15; engagement-low flags |
| Q (fatigue) | 81 % | stayed at 10; rule F every week |
| S (optional practice) | 21 % | stayed at 10; rule C (barrier review) every week |

O has no eligible activity, so nothing is scheduled.

## Running locally
```bash
# from the repository root (any static server)
python3 -m http.server 8765
# open http://localhost:8765/?dev=1  → development preview with the mock backend
# clinician view: #/clinic, organiser key DEMO-ORGANISER (mock only)
# Programme settings → "Load synthetic patients" loads A–T (schedules started 15 weeks ago);
# their device data is simulated deterministically when viewed and is never stored.
```

Tests:
```bash
cd tests && npm install            # playwright
node --test unit/*.test.mjs        # 122 unit tests, incl. 52-week simulations for A–T
TZ=Pacific/Kiritimati node --test unit/*.test.mjs   # day-boundary checks in another timezone
BTS_URL=http://localhost:8765/ node e2e/programme.mjs   # 10.4 browser tests (EN/HI, dashboard)
BTS_URL=http://localhost:8765/ node e2e/clinician.mjs   # 10.2–10.3 clinician workflow
BTS_URL=http://localhost:8765/ node e2e/scenarios.mjs   # participant scenarios
BTS_URL=http://localhost:8765/ node e2e/behaviour.mjs   # 10.1 difficulty behaviour
BTS_URL=http://localhost:8765/ node e2e/all-modes.mjs perfect|zero|mixed   # all 41 modes
```
The simulator (`src/dev/simulate.js`) takes a start date, engagement overrides, pauses, a mid-programme change and an `untilDate`. Every day is simulated explicitly, so no real clock is involved.
