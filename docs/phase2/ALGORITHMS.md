# Phase 2 algorithm specification

Every algorithm is a pure, versioned ES module in `src/clinical/`. The same inputs always give the same output. Each stored record carries the algorithm version that produced it, so old results can be reproduced after rules change. **All thresholds are provisional engineering parameters for clinician review. None is a validated clinical cut-off.**

| Module | Version | Purpose |
|---|---|---|
| `values.js` | — | Value statuses (entered, missing, not_assessed, incomplete, unreliable, not_applicable, pending_verification); empty input stays missing, never 0 |
| `moca.js` | `moca-entry-1.0` | MoCA entry levels A/B/C, totals, education adjustment, MIS |
| `cantab.js` | `cantab-entry-1.0` | Five CANTAB measures, report classification, verification |
| `pdf-import.js` | — | Local CANTAB PDF reading (vendored pdf.js), identifiers discarded |
| `catalogue.js` | `catalogue-1.0` | 41 activity units × 10 domains; MoCA and CANTAB linkages |
| `profile.js` | `profile-1.0` | Domain evidence, statuses, strength hypotheses |
| `suggest.js` | `pers-1.0` | Domain priorities → activity categories; eligibility; start tier |
| `scheduler.js` | `sched-1.0` | Weekly block schedule with category budget |
| `programme.js` | `prog-1.0` | Templates, phases, day types, calendar, pauses, checkpoints |
| `daily.js` | `daily-1.0` | Daily prescription, readiness choices, session structure, splits |
| `duration.js` | `dur-1.0` | Adaptive duration rules A–H (separate from difficulty) |
| `adherence.js` | `adh-1.0` | Day records and weekly/programme adherence |
| `flags.js` | `flags-1.0` | Clinician review notifications |
| `core/transition.js` | `adapt-1.1` | Difficulty transitions (unchanged from 10.1) |
| `clinic/allocation.js` | `alloc-v9-legacy` | Legacy allocation, kept only for reproducibility; zero-weight defect fixed |

## 1. MoCA entry (`moca-entry-1.0`)
- **Level A:** reported total only. **Level B:** section scores. **Level C:** section scores plus MIS components.
- Sections and maxima: visuospatial/executive 5, naming 3, attention 6, language 3, abstraction 2, delayed recall 5, orientation 6.
- If any section is missing, the total is not computed. The interface shows "Partial assessment — total cannot be calculated."
- **Education adjustment** is defined per version: `moca-8.1-en` and `moca-8.1-hi-in` add 1 point for ≤ 12 years. It is applied once.
  - A reported total that already includes the adjustment is not adjusted again.
  - Applying it twice raises an error.
  - The calculated total is capped at 30.
- A reported total that differs from the calculated total raises a discrepancy flag. Neither value is overwritten.
- **MIS = 3 × free recall + 2 × category-cued + 1 × multiple-choice, maximum 15.**
  - Components must be non-negative integers summing to ≤ 5.
  - Free recall must equal the delayed-recall section score.
  - Incomplete components give status `incomplete`.
  - Cue responsiveness is descriptive text only.
- No MoCA questions, word lists, images or stimuli are reproduced.

## 2. CANTAB entry (`cantab-entry-1.0`)

| Key | Measure | Unit |
|---|---|---|
| pal | PAL errors (relevant stages) | errors |
| swm_err | SWM between errors | errors |
| swm_strat | SWM strategy | strategy score |
| mts_speed | MTS mean correct latency | ms |
| mts_att | MTS complex − simple latency | ms (negative allowed) |

- The percentile, its range and the report's own classification are stored exactly as reported.
- Boundaries 5 / 25 / 45 / 55 / 80 give the classes Very Poor / Poor / Below Average / Average / Above Average / Superior. They are configurable per report format (`centre-report-v1`).
  - Values exactly on a boundary are flagged as ambiguous, because the report convention is unknown.
- Errors: a reversed range, a percentile outside its range, or a wrong unit.
- Review flags: a range that crosses a class boundary, or a report class that differs from the boundary-derived class. The report class is kept.
- Unverified measures have status `pending_verification` and are not used for personalisation.
- Incomplete or concerning administration gives status `unreliable`.

## 3. Cognitive profile (`profile-1.0`)
Ten domains: episodic memory, working memory, attention, processing speed, executive function, visuospatial, language, orientation, prospective memory, functional cognition.

**MoCA readings**
- A section below its maximum is a **concern**. The section maximum is **preserved**.
- A total-only MoCA gives no domain readings, only a note.

**CANTAB readings** (taken from the report's class)
- Very Poor, Poor or Below Average → **concern**.
- Average → **preserved**.
- Above Average or Superior → **strength**.
- A range crossing a concern boundary counts as *uncertain* only when the report gives no class.

**Domain statuses**

| Evidence | Status |
|---|---|
| Both sources show concern | `concordant_concern` |
| MoCA only | `moca_concern` |
| CANTAB only | `cantab_concern` |
| Clinician-reported | `clinician_concern` |
| Function-based | `functional_concern` |
| Sources disagree | `discordant` |
| Strength | `relative_strength` |
| Neither shows concern | `no_current_concern` |
| Too little data | `insufficient` |
| No assessment | `not_assessed` |

- Each status carries the spec's evidence-matrix case (1–6) and the evidence lines.
- There is **no averaging, no worse-of rule and no global score**, and the deficit is never computed as 1 − score/max.
- MTS speed and attention measures, and the two SWM measures, are related. They add a correlation note rather than counting twice.
- Assessments more than 90 days apart get a date-gap flag.
- Strength hypotheses (organised learning, picture-supported, untimed recognition, picture-spoken, supported everyday, cue-supported, errorless) are *suggestions with reasons*.

## 4. Allocation (`pers-1.0`) and weekly schedule (`sched-1.0`)
- **Priorities** (7 levels: primary, secondary, maintenance, functional, optional, temporarily excluded, permanently excluded) are suggested from domain status:
  - concordant or clinician concern → primary
  - single-source or discordant concern → secondary
  - functional concern → functional
  - all others → maintenance
- The clinician approves or changes every priority, and the full history is kept.
- Each activity takes exactly one category from its primary domain. Secondary tags can raise it to at most `secondary`.
- **Eligibility** respects exclusions, prohibited time pressure, supported-only, colour, literacy and caregiver settings.
- **Start tier:** `standard` only when the participant is independent, highly familiar with devices and unsupervised; otherwise `supported`. It is never set from a diagnosis.
- **Budget** 40 / 25 / 15 / 20 (primary / secondary / maintenance / functional) is configurable.
  - Blocks are apportioned by largest remainder. A category with no eligible activity has its share redistributed proportionally, and the redistribution is reported.
  - Categories are interleaved; activities rotate by week; back-to-back repeats are avoided.
  - The schedule is deterministic (mulberry32 seeded by `pid|version|week|sched-1.0`).
- **No eligible activity** → `NO_ELIGIBLE_ACTIVITY`. There is no hidden fallback activity. The legacy zero-weight defect is fixed.

## 5. Programme (`prog-1.0`)
**Starting templates** (minutes; editable, clinician-confirmed):

| Template | Initial | Target | Ceiling |
|---|---|---|---|
| SCI/SCD | 10–15 | 20 | 30 |
| MCI | 10 | 15–20 | 25 |
| Mild dementia | 5–10 | 10–15 | 20 |
| Greater support | 5 | 5–10 | 15 (supervision) |
| Wellness | 15 | 20 | 30 |

- The template is *suggested* from category, independence and supervision, and the clinician confirms it. A schedule is "proposed" until confirmed, and a review flag is shown meanwhile.
- **Phases:**

  | Weeks | Phase |
  |---|---|
  | 1–2 | Familiarisation |
  | 3–4 | Foundation |
  | 5–8 | Targeted |
  | 9–12 | Adaptive |
  | 13–18 | Consolidation |
  | 19–24 | Functional integration |
  | 25+ | Maintenance |

- Phases change only the **content emphasis**:
  - Familiarisation uses familiar or supported activities.
  - Foundation moves half the primary share to maintenance.
  - Functional integration moves 10 points from maintenance to functional.
  - The calendar never makes activities harder or sessions longer.
- **Day types:** light 5–10, standard 15–20, extended 20–25 minutes. The ceiling is always respected.
- **Calendar:**
  - Programme week 1 starts on the start date.
  - Day counts use local calendar dates, so DST changes are safe.
  - 3–7 scheduled days per week, chosen by the clinician.
  - A 6-day week makes the seventh day an optional light day.
  - Clinician pauses remove scheduled days.
  - After the planned weeks, maintenance continues; the programme is never reset or erased.
- **Checkpoints:** baseline, weeks 2, 6, 12, 18 and 24, then every 12 weeks of maintenance.

## 6. Daily prescription (`daily-1.0`)
- **Planned minutes** come from the programme and are frozen into a `prescription` event the first time a local date is seen. Days the app was not opened are back-filled, so they remain in the denominator.
- **Participant choices** (readiness and shorter session) produce a separate revised value.

  | Choice | Effect |
  |---|---|
  | tired | at most the light-day maximum |
  | easier | supported activities and lower difficulty |
  | rest | 0 minutes, no penalty |
  | shorter session | the chosen value |

- Blocks are about 4 minutes, scheduled by `sched-1.0` with phase emphasis.
- For days of 12 minutes or more:
  - A familiar block comes first.
  - A memory-learning block is placed early, and a **delayed-retrieval block of the same items comes last** (the session coordinator).
- `splitSessions` groups blocks into 1–4 sessions per day without reordering them.

## 7. Duration engine (`dur-1.0`) — separate from difficulty
Rolling 7-day review at the end of each programme week. Technical interruptions are not used as tolerance evidence.

| Rule | Condition (provisional) | Recommendation |
|---|---|---|
| H | fewer than 4 observed training days | keep current target |
| G | ≥ 3 requests for a shorter session | offer a shorter target (needs agreement) |
| D | fatigue on ≥ 3 days | lighter schedule or splitting |
| F | fatigue with accuracy ≥ 85 % | no increase; shorter sessions or more breaks |
| E | frustration on ≥ 3 days with completion ≥ 80 % | reduce difficulty first, not duration |
| C | completion < 60 % | review barriers; explicitly *not evidence of cognitive deterioration*; clinician notified |
| B | completion 60–79 %, or early stops or fatigue | maintain |
| A | completion ≥ 80 % and good tolerance | consider +2–5 minutes |

Conditions on increases (rule A):
- The participant must agree.
- No increase in consecutive weeks (at least 2 weeks apart).
- The approved ceiling is never exceeded.
- An increase of more than 5 minutes, or one that would take the duration more than 10 minutes above the starting duration, waits for clinician approval.
- Frequency is never changed by the engine.

## 8. Adherence (`adh-1.0`)
- **Daily credit** = min(completed eligible prescribed active minutes, scheduled prescribed minutes).
- **Weekly prescribed adherence** = Σ daily credit ÷ Σ scheduled prescribed minutes × 100. It is **not applicable** when nothing was scheduled.
- Rules:
  - Optional practice never counts toward prescribed adherence; it is reported separately.
  - Unscheduled rest days are not missed days.
  - Approved pauses are reported separately.
  - Duplicate event ids are ignored.
  - Grouping uses the participant-local date stored on each event.
  - The first prescription for a date is its denominator; later revisions never rewrite it.
- A day counts as a completed training day at ≥ 90 % of its planned minutes. This is a provisional parameter and is reporting only.
- Adherence against the participant's same-day revised plan is reported separately (`adherenceVsRevised`).

## 9. Review flags (`flags-1.0`)
Workflow notifications only:
- comprehension not confirmed (≥ 3 times in 14 days)
- help requests (≥ 5 in 14 days)
- fatigue (≥ 3 of 7 days)
- early stops (≥ 3 in 7 days)
- adherence below 40 % for two consecutive weeks, or a drop of ≥ 30 points over two weeks
- unresolved discordance
- unreliable CANTAB measure
- missing or expired approval (> 26 weeks)
- review due
- no eligible activity
- schedule unconfirmed
- duration review requested

None of these is ever shown to participants or interpreted clinically.
