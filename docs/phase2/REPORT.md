# Phase 2 — final report (versions 10.2, 10.3, 10.4)

**Branch:** `phase-2-personalization`, from `version-10-redesign` @ `06e5817` (10.1).

**Not modified:** production `main` @ `774e509` and GitHub Pages. Nothing was written to the production spreadsheet. All data is synthetic.

## 1. What was built

| Release | Scope | Key modules |
|---|---|---|
| 10.2.0-dev | Clinical assessment infrastructure: clinic-side store, 4 pathways, MoCA and CANTAB entry with validation, local CANTAB PDF import, 11-section clinician dashboard, 8-step workflow, exports | `src/clinical/{values,records,clinic-store,moca,cantab,pdf-import}.js`, `src/clinic/{clinician,forms}.js` |
| 10.3.0-dev | Cognitive profiling and personalised allocation: 10 domains, evidence statuses, strength hypotheses, clinician priorities, weekly scheduler with budget, NO_ELIGIBLE_ACTIVITY, device programme, synthetic patients A–T | `src/clinical/{catalogue,profile,suggest,scheduler,pipeline}.js`, `src/clinic/extensions.js` |
| 10.4.0-dev | Adaptive daily training: 24-week programme and maintenance, templates, phases, day types, daily prescription, readiness, session coordinator, split sessions, duration engine A–H, prescribed vs optional practice, adherence, participant home, longitudinal dashboard with 8 charts, follow-up, review flags | `src/clinical/{programme,daily,duration,adherence,flags}.js`, `src/flow/{programme-device,programme-home}.js`, `src/clinic/longitudinal.js`, `src/dev/simulate.js` |

Section-by-section status: `CHECKLIST.md` (35 ✅, 2 🟡: §26 split-session UI and §35 offline/tablet coverage). Rules: `ALGORITHMS.md`. Data: `DATA_DICTIONARY.md`. Server requirements: `BACKEND_CONTRACT.md`. Assumptions, limitations and review items: `CLINICAL_ASSUMPTIONS_AND_REVIEW.md`.

## 2. Safeguards that hold across the system
- **No diagnosis or score.** There is no global cognitive score, no 1 − score/max deficit, no worse-of rule, and no diagnosis inferred from MoCA, CANTAB or games. Unit tests assert these.
- **Devices hold no assessment data.** The device receives only the approved programme. Browser tests check the device plan for any assessment value or label.
- **Missing stays missing.** An empty entry is never 0. Partial MoCA totals are not computed.
- **The clinician approves every personalisation.** The algorithm's suggestions are kept unchanged beside the clinician's version, so the history of both is preserved.
- **Duration and frequency are never set from scores.** Templates are suggested from function and support needs and confirmed by the clinician. The duration engine needs the participant's agreement and stays within clinician limits.
- **Adherence cannot exceed 100 %.** Optional practice is separate. Denominators are frozen per local date.
- **Patient-facing screens** show no scores, percentiles, diagnostic labels, red crosses or streaks.

## 3. Test results (executed, not assumed)

| Suite | 10.2 snapshot | 10.3 snapshot | 10.4 snapshot |
|---|---|---|---|
| Unit (Node) | 62/62 | 86/86 | 122/122 (also in 4 timezones: Los Angeles, Kolkata, Kiritimati UTC+14, London) |
| Clinician workflow (browser) | 5/5 | 8/8 | 8/8 after a test fix (see §4) |
| 10.4 programme (browser, EN/HI) | — | — | 5/5 |
| Participant scenarios | 22/22 | 22/22 | 22/22 |
| 10.1 difficulty behaviour | 9/9 | 9/9 | 9/9 |
| All 41 modes, perfect | 41/41 | 41/41 | 41/41 |
| All 41 modes, zero accuracy | 41/41 | 41/41 | 41/41 |
| All 41 modes, mixed | 41/41 | 41/41 | 41/41 |
| All 41 modes, Hindi (perfect) | — | — | 41/41 |

Each release was tested on a frozen copy served separately, so ongoing work could not change code under a running test. Raw logs are in `docs/test-results/v10.2/`, `v10.3/` and `v10.4/` (with screenshots in `v10.4/screenshots/`).

### 52-week simulations (every synthetic patient A–T)
Checked for every week of every patient:
- Weekly adherence stays within 0–100 %, and completed minutes never exceed prescribed minutes.
- Duration never exceeds the ceiling; there are no increases in consecutive weeks, and none without agreement.
- Difficulty moves one step at a time and stays within its bounds.
- Maintenance continues after week 24, and the plan is never erased.
- Recorded planned minutes equal each day's prescription, so historical denominators are never rewritten.

Further checks:
- Determinism: the same inputs give identical output.
- Pauses give N/A and are reported separately.
- A mid-programme change keeps earlier prescriptions.
- Follow-up assessments at weeks 12 and 24 do not overwrite the baseline.
- Review-due flags appear at every checkpoint.

Notable behaviour:
- **Q** (good accuracy, frequent fatigue): rule F every week; duration never increased.
- **S** (high optional, low prescribed practice): about 21 % prescribed adherence despite more than 6000 optional minutes; engagement flags raised.
- **O** (all games excluded): NO_ELIGIBLE_ACTIVITY; cannot be activated.

## 4. Defects found and fixed during Phase 2
| Release | Defect | Fix |
|---|---|---|
| 10.2 | CANTAB evaluation crashed (measure key not passed) | Key and default unit passed |
| 10.3 | Patient J profile "insufficient": ranges crossing class boundaries were treated as uncertain even when the report gave a class | Report class used; range crossing becomes a review flag |
| 10.3 | Device showed "plan not ready" on a planned rest day | Rest-day screen |
| 10.3 | Legacy allocation: zero weights fell back to a hidden activity | Returns NO_ELIGIBLE_ACTIVITY; fallback removed |
| 10.4 | Clinic page failed to load (wrong import) | Import corrected |
| 10.4 | "Completed days" always 0 in the dashboard | A completed day is ≥ 90 % of planned minutes (reporting only, provisional) |
| 10.4 | Simulated duration decisions not visible; overlapping domain chart labels | Events emitted; horizontal bars |
| 10.4 | Unwell/finish stop reasons could be overwritten | Preserved |
| Tests | One check looked for a bare "1950" anywhere in browser storage. It failed once on the 10.4 snapshot, most likely by matching digits inside a timestamp or random id, since the same test passed on the live copy before and after. | The check now matches the full fake date of birth and prints any match; it passed 3/3 |
| Repo | A `tests/node_modules` symlink had been committed locally | Untracked, added to `.gitignore`, excluded from uploads |

## 5. What is not done, and why
- **Production backend:** not extended for Phase 2, by design. It needs the secure server described in `BACKEND_CONTRACT.md` and independent security and privacy review before any real patient data is used.
- **Split sessions (§26):** work by resuming blocks during the day. There are no separate "session 1 / session 2" buttons, and the cumulative counter is not shown to the participant.
- **Offline and tablet checks:** offline sending is covered by the earlier 10.0 scenario suite only, and no tablet-width run was done.
- **Validation:** no clinical, usability or scientific validation has been done. All thresholds are provisional, and the items for clinician review are listed in `CLINICAL_ASSUMPTIONS_AND_REVIEW.md`.

## 6. Next steps (owner)
1. Upload the three release packages to `phase-2-personalization` in order, one commit each.
2. Review `CLINICAL_ASSUMPTIONS_AND_REVIEW.md` §C with the team, especially the linkage tables, templates and duration rules.
3. Have native speakers and older adults review the Hindi screens.
4. Decide on the secure backend before any pilot with real patients.
