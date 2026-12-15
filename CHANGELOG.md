# Changelog

## 10.6.0-dev — patient experience and cognitive accessibility (branch `phase-2-personalization`, not deployed)
Full notes: `CHANGELOG_10.6.md`. Audit: `docs/audit/PATIENT_USABILITY_AUDIT.md`.
- Three interface options (Standard, Simplified, Supported), chosen by the clinician from support needs only and adjustable on the device.
- Home screen restructured around one main action; this activity's length is labelled separately from the day's total; Start/Continue kept on screen at large text.
- Welcome-back and offline notes; combined check-in in Simplified/Supported; helper guidance in Supported.
- Completion "minutes remaining" contradiction fixed; review sessions can never be sent.
- Local activity review environment (`review.html`) with deterministic synthetic data.
- Hindi wording made more natural; 10.5 repetition figure corrected (2.30 %, rules unchanged).
- Engine unchanged: sched-2.0, ledger-1.0, daily-2.0, adh-2.0, flags-1.1, difficulty rules.

## 10.5.0-dev — personalisation and longitudinal scheduling corrections (branch `phase-2-personalization`, not deployed)
Corrects the findings of the independent review of 10.4. Root causes: `docs/phase2/ROOT_CAUSE_10.5.md`. Algorithms: `docs/phase2/ALGORITHMS.md` §4, §6, §8, §9.

- **True weekly scheduler** (`src/clinical/weekly.js`, `sched-2.0`):
  - The whole week is planned once from all seven real daily budgets, in integer seconds, replacing per-day regeneration.
  - Category targets are computed on the weekly budget (40/25/15/20, provisional and configurable). Blocks are assigned by greedy error-minimisation across the week; unavailable categories are redistributed transparently; the residual is disclosed and carried into the next week.
  - Rolling 4-week allocation monitor (intended, target, scheduled and completed seconds and %, difference, reasons) in the clinician dashboard.
- **Exact time conservation:**
  - Integer-second blocks with deterministic remainders.
  - Learning + retrieval = original block seconds.
  - Same-day trimming (`trimBlocks`) to exactly the revised seconds, keeping learning linked to retrieval or running the activity unsplit.
- **Variety policy** (configurable):
  - Considers previous training day, previous 7 days, today and game alternation.
  - Identical full days are avoided where any alternative exists; every repeat carries its justification.
  - Domain targeting is unchanged, and difficulty is never changed for variety.
- **Schedule ledger** (`src/clinical/ledger.js`):
  - Versioned programme timeline (programme × schedule segments with effective dates, dated duration changes, pauses) sent to the device.
  - Any date's prescription is reconstructed under the version in force on that date.
  - Back-filling has no 60-day limit; days are written in one bulk store operation with deterministic event ids (`rx|pid|date`).
  - Local store de-duplicates by id; the simulated server returns earlier duration decisions on lookup (device migration and storage loss).
  - Schedule revisions of a running programme apply from a stated future date.
- **Exposure metrics** (`adh-2.0`):
  - The original prescribed-adherence formula is unchanged.
  - New: revised-plan adherence with per-day caps; raw independent, caregiver-assisted, guided, optional, total, break and idle time.
  - Unverified days (no device data) are distinguished from confirmed non-participation.
- **Engagement notifications** (`flags-1.1`):
  - Two completed 7-day windows ending yesterday, with at least 4 prescribed days each, never before the programme start.
  - Window dates stored. Strict < 40 % threshold unchanged.
  - Injectable reference date (development setting) so synthetic results no longer depend on the computer date.
- **Participant daily progress** (English and Hindi):
  - "5 of 15 minutes completed today", "10 minutes remaining", "Would you like to continue or come back later?".
  - CONTINUE MY ACTIVITIES and Come back later.
  - Completed and remaining activity lists, "Part n of N for today", optional practice on a separate line.
  - Completed blocks are never restarted for credit.
  - The routine page shows this week day by day.
- **Simulator:** uses the ledger timeline (dated duration changes, pauses, midweek clinician revisions).
- **Tests:**
  - Unit: 148 tests (+26), including `quality.test.mjs` (1,000 IDs × 5–30 min × 3–7 days, nine profiles, 20 synthetic patients × 52 weeks with independent expectations), `ledger.test.mjs` (absences 7–365 days, pause, revision, storage loss/migration, refresh) and `exposure.test.mjs` (39.9/40/40.1 boundary, windows, per-day caps, exposure measures).
  - Browser: `tests/e2e/programme105.mjs` (8 tests): progress in English and Hindi, variety across days with a fake clock, weekly schedule display, 120-day absence, week 24 → 25, Phase 2 offline with reconnection and duplicate check, combined and general pathways, 7 screen widths.
- **Simulation outputs:** `docs/test-results/v10.5/` (weekly allocation CSV, duration conservation CSV, 52-week synthetic metrics CSV, 24-week sample schedules A–T).

## 10.4.0-dev — adaptive daily training and the 24-week programme (branch `phase-2-personalization`, not deployed)
- **Programme schedule** (`src/clinical/programme.js`, `prog-1.0`):
  - Editable starting-duration templates (SCD, MCI, mild dementia, greater support, wellness), suggested from function and support needs and confirmed by the clinician.
  - 3–7 days a week, preferred days, sessions per day, day type, seventh-day option, start date, maintenance settings.
  - Seven phases that change content emphasis only.
  - Clinician pauses; checkpoints at baseline and weeks 2/6/12/18/24, then maintenance. The plan is never reset.
- **Daily prescription** (`daily.js`):
  - The planned minutes for each local date are frozen in a `prescription` event, back-filled for days the app was not opened.
  - Participant choices (tired / easier / rest / shorter) are stored separately.
  - Familiar first block; memory learning early with delayed retrieval of the same items later (session coordinator); split sessions.
- **Delayed retrieval:** `remember.js` learn and retrieve parts record the actual interval and its category.
- **Duration engine** (`duration.js`, rules A–H): separate from difficulty; needs participant agreement; no consecutive increases; ceiling respected; larger changes need clinician approval; never changes frequency.
- **Adherence** (`adherence.js`):
  - Formulas as specified; never above 100 %; N/A when nothing is scheduled.
  - Optional practice reported separately; pauses separate; duplicates ignored; grouped by participant-local date; historical denominators frozen.
- **Participant home** (EN/HI):
  - Daily readiness check; "Week N of your programme"; START MY ACTIVITY; "I would like a shorter session".
  - Completion message with Finish / Optional practice / Review my routine.
  - Guilt-free week view; paused and rest-day screens; duration agreement question.
  - Optional practice page clearly separated; activities started there are recorded as `optional`.
- **In-session check-in:** adds "Make it easier" and "I do not feel well" (immediate stop, no interpretation). Time-budget completion recorded as `time_budget_reached`.
- **Clinician dashboard:**
  - Schedule editor and pauses (versioned; changes are re-sent to the device).
  - Duration reviews waiting for approval.
  - Adherence and tolerance tab with programme summary, weekly table, 8 separate charts, duration decisions and current difficulty.
  - Follow-up tab with checkpoints, reviews, assessment comparisons showing raw changes and comparability warnings, and functional goals.
  - Progress report with review flags.
  - New research exports.
- **Review flags** (`flags.js`): workflow notifications only.
- **Synthetic data:** synthetic patients get schedules starting 15 weeks earlier, and their device data is simulated deterministically on view (`src/dev/simulate.js`), never stored.
- **Tests:**
  - 36 new unit tests: calendar and DST, local-date boundaries, rules A–H, adherence formulas, prescriptions, coordinator, 52-week simulations for A–T, pauses, mid-programme change, determinism, checkpoints. The full unit suite also runs under four timezones.
  - 5 new browser tests (`tests/e2e/programme.mjs`): English and Hindi home, rest by choice, session coordinator, longitudinal dashboard including phone width.

## 10.3.0-dev — cognitive profiling and personalised allocation (branch `phase-2-personalization`, not deployed)
- **Activity catalogue:** 41 activity units tagged to 10 domains; MoCA and CANTAB linkages.
- **Cognitive profile** (`profile-1.0`): descriptive evidence statuses; evidence-matrix cases 1–6; no worse-of, no averaging, no global score; discordance for clinician resolution; MTS/SWM correlation notes; date-gap flag; strength hypotheses.
- **Allocation** (`pers-1.0`): suggested domain priorities (7 levels) that the clinician approves; eligibility (exclusions, time pressure, supported-only, colour, literacy); start tier never derived from diagnosis.
- **Weekly scheduler** (`sched-1.0`): budget 40/25/15/20 with transparent redistribution; one category per block; deterministic.
- **NO_ELIGIBLE_ACTIVITY:** returned and blocks activation. The legacy zero-weight defect is fixed and the hidden fallback activity removed.
- **Clinician dashboard:** profile review with priority selects; plan editor (time pressure, caregiver, response methods, exclusions, budget, per-activity priorities, difficulty start/min/max, Week 1 preview); approval with version history; device programme without assessment data.
- **Device:** follows the programme's blocks; rest-day screen; excluded activities cannot be opened.
- **Synthetic patients:** A–T with a loader. 24 new unit tests and 3 browser tests.

## 10.2.0-dev — clinical assessment infrastructure (branch `phase-2-personalization`, not deployed)
- **Clinic store:** separate, append-only, versioned clinic-side store (`bts10:clinicdb`) with provenance; clinical profile and optional scales (range checks only).
- **Pathways:** four assessment pathways (MoCA-only by default; CANTAB is never required).
- **MoCA entry:** levels A/B/C; education adjustment applied once; partial-assessment message; MIS validation.
- **CANTAB entry:** five measures with percentile and range preserved; configurable report boundaries; verification required.
- **CANTAB PDF import:** read locally with vendored pdf.js; identifiers discarded; original not stored; fields cleared for each report.
- **Clinician dashboard:** 11 sections and the 8-step new-participant workflow; exports.
- **Tests:** 19 new unit tests and 5 browser tests with synthetic PDFs.

## 10.1.0-dev — independent audit corrections (branch `version-10-redesign`, not deployed)
- **Difficulty:** one authoritative transition function (`src/core/transition.js`); participant "Too difficult" can no longer be overwritten; tired/break/help never raise the level; alternatives offered at the easiest level; clinician lowest/highest levels; one `level_change` per actual change; displayed level = recorded level; next-session level respects participant requests.
- **Scoring:** numerator and denominator from the same eligible trials; exclusion reasons kept; insufficient data never increases difficulty.
- **Chance:** per-trial guessing probabilities from the options shown (Quick Look 0.5 / 0.125 / 0.0625; Switch "find the rule" 0.25; picture sort 0).
- **Instructions:** task-specific introductions and examples per level; a short example whenever a new rule appears.
- **Blocks:** a mid-block "easier" request ends the block; a fresh block starts at the new level.
- **Comprehension:** session status (demonstrated / uncertain / guided / caregiver-assisted / unconfirmed); practice-only interpretation without demonstrated comprehension.
- **Fixed during testing:** prospective-memory presses judged against the wrong item; display-interruption check distorted by test speed-up.
- **Tests:** 23 new unit tests, behavioural browser suite, numerical invariants on all 41 modes; microphone-denial simulation covers both APIs.
- MoCA–CANTAB allocation unchanged.

## 10.0.0-dev — Phase 1 redesign (branch `version-10-redesign`, not deployed)

### Architecture
- Replaced the single 411 KB `index.html` (v9) with ES modules: core, flow, games, clinic, ui, dev. No build step.
- Versioned data (schema 10), several people per device, one-time import of v9 data as a "legacy" record.
- Mock backend with synthetic participants for development; production Apps Script adapter kept behind `config.js`.
- Event model with raw trial events separate from derived summaries; every derived value carries `status` and a reason when missing.

### Fixed v9 defects
- **Registration loop (#welcome):** finished onboarding replaces history with `#/home`; the router never shows registration to a signed-in person.
- **Quick Look threshold:** reported only when the staircase settled (≥12 usable trials, ≥4 reversals, accuracy 50–95 %, ≤25 % interrupted displays, not at floor/ceiling); otherwise "missing" with the reason.
- **"null" on Word Finder results:** results are built from typed values; end-to-end tests fail on "null", "undefined" or "NaN" in any summary.
- **Helper naming mode:** the answer is hidden until the helper presses "show me the answer".
- **Medicine Box:** all real drug names, strengths and combinations removed.
- **Emoji-dependent pictures:** replaced by about 60 original SVG drawings.
- **Schedule:** one source (`schedule()`), used on home, help, progress and the clinician view.
- **Practice minutes:** counted from the time ledger (active + guided only).
- **Hindi Numbers & Letters:** kept as an English-letters variant with a notice; Hindi users are offered picture-based switching.

### New
- 7-step onboarding (language, code, nickname, consent, comfort settings, practice tap, home).
- Single-action home ("Today's suggested activity"), resume, weekly view without penalties.
- Universal 8-step activity structure with demo, guided trials, comprehension check, blocks, check-ins, breaks and summary.
- Adaptive engine (chance-adjusted ≥80 % up / 60–79 % hold / <60 % down; 3 misses → help offer; per-mode saved level; clinician override).
- Game additions: face–name, story, message, spaced retrieval, prospective memory; replay/undo, heard digits, 1-back before 2-back, Remember and Follow; picture/household/kitchen switching, arrow-clash alternative; mirrored-vs-rotated progression with uniqueness checks, partial-credit pattern copy; verified vs unverified words, Hindi starting-sound task, graded naming cues; Daily Anchors goals with six outcomes and helper confirmation; Hisaab sub-types with calculator and explanations; calendar unaided vs assisted; 8 Stay Safe scenarios.
- Clinician view: participants and adherence, metrics with missing reasons, codes with assessment entry and allocation preview, schedule, start tier, level overrides, CSV/JSON export.

### Removed or replaced (with reasons)
See `docs/PLAN.md`, section "Functionality map v9 → v10".
