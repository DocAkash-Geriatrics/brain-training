# Phase 2 algorithm specification (updated for 10.5.0-dev)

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
| `scheduler.js` | `sched-1.0` | Legacy weekly block schedule (10.3–10.4); kept for reproducing those versions and the 10.3 plan preview |
| `weekly.js` | `sched-2.0` | **10.5** True weekly scheduler in integer seconds: whole-week allocation, carry-over, variety policy, learning/retrieval split, trimming, allocation monitor |
| `ledger.js` | `ledger-1.0` | **10.5** Deterministic reconstruction of the prescription for any date from the versioned timeline |
| `programme.js` | `prog-1.0` | Templates, phases, day types, calendar, pauses, checkpoints |
| `daily.js` | `daily-2.0` | Daily prescription = the day's slice of the weekly plan, plus same-day choices and session splits |
| `duration.js` | `dur-1.0` | Adaptive duration rules A–H (separate from difficulty) |
| `adherence.js` | `adh-2.0` | Day records in seconds; original and revised-plan adherence; raw exposure metrics; unverified days |
| `flags.js` | `flags-1.1` | Clinician review notifications; engagement over two completed 7-day windows |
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

## 4. Allocation (`pers-1.0`) and weekly scheduling (`sched-2.0`, 10.5)
- **Priorities** (7 levels: primary, secondary, maintenance, functional, optional, temporarily excluded, permanently excluded) are suggested from domain status and approved by the clinician (unchanged from 10.3).
- **Eligibility** respects exclusions, prohibited time pressure, supported-only, colour, literacy and caregiver settings. The start tier is never set from a diagnosis.
- **NO_ELIGIBLE_ACTIVITY** is returned when nothing is eligible. There is no hidden fallback.

### 4.1 Why 10.5 replaced the 10.4 method
10.4 asked the weekly scheduler for a week in which only today had minutes, using the same weekly seed every day. Every scheduled day therefore received the same first blocks of the same sequence. Allocation rounding was also applied within each day, which dropped small categories (e.g. 0 % maintenance at 10 and 15 min/day). See `ROOT_CAUSE_10.5.md`.

### 4.2 Weekly algorithm (`weekly.js`)
**Inputs**
- pseudonymous id; programme and schedule versions; programme week; phase
- the 7 actual daily budgets in seconds (0 on rest and paused days)
- approved eligible activities with their categories and clinician repetition flags
- phase-adjusted allocation percentages
- carry-in residual from the previous week
- the previous days' activities (variety history)

**Steps**
1. **Block grid.** Each scheduled day is split into blocks of about 240 s: n = max(1, round(day seconds / 240)). `splitSeconds` makes the parts integers that sum exactly to the day (the earliest blocks take the remainder).
2. **Weekly targets.** target_c = weekly seconds × pct_c / Σ pct over available categories. A category with no eligible activity is redistributed proportionally, and this is recorded. Goal_c = target_c + carry-in_c.
3. **Weekly assignment.** Each block (largest first) goes to the category whose absolute deviation from its goal decreases most. This is greedy error-minimisation over the whole week, so no per-day rounding can systematically omit a category.
4. **Spread over the days.** Categories are dealt to days in proportion to what remains, penalising repeats within a day.
5. **Activity choice (variety policy, configurable `VARIETY`).** Within the block's category, prefer the activity least recently used (7-day look-back) and not used today. Penalise use on the previous *training* day (rest days are skipped) unless the activity is clinician-flagged for repetition. Prefer alternating games within a day. Category and domain targeting are unchanged, so a memory-priority participant practises memory every day with different memory activities. Difficulty is never changed to create variety.
6. **Session structure.**
   - A familiar block goes first.
   - On days ≥ 12 min with ≥ 3 blocks, one learnable memory block (names, places, shopping, faces) is split into *learning* (early) and *delayed retrieval* (last). Retrieval = ⌊block/2⌋ and learning = block − retrieval, so **learning + retrieval = the original block seconds** exactly.
   - A block shorter than 2 × 90 s runs unsplit (immediate recall only).
7. **Identical days.** If a day's final sequence equals any of the previous 7 days, one block is swapped for the least-recently-used unused activity of the same category; otherwise the order is rotated. Only when neither is possible (too few activities) is the day kept, and it is labelled `limited_eligible_activities`.
8. **Repeat justification.** Each block repeated from the previous training day is labelled with one reason:

   | Label | When |
   |---|---|
   | `clinician_directed_repetition` | the clinician flagged the activity for repetition |
   | `limited_eligible_activities` | every activity of the category was already used yesterday or today |
   | `spaced_retrieval` | the delayed-retrieval half of a learning block |
   | `variety_tradeoff` | any other repeat (reported) |

9. **Residual and carry.** residual_c = goal_c − assigned_c is disclosed and carried into the next week, capped at one block. Over 4 weeks the error is bounded by block granularity rather than accumulating.

**Determinism.** Every random choice uses mulberry32 seeded by `pid|programmeVersion|scheduleVersion|week|sched-2.0`.

**Monitor.** `allocationMonitor` gives a rolling 4-week table: for each category the intended %, target, scheduled and completed seconds, scheduled and completed %, the difference, and the reasons for any deviation.

The default percentages 40/25/15/20 are **provisional research parameters** (`DEFAULT_ALLOCATION`), configurable per programme.

### 4.3 Same-day revision (`trimBlocks`)
A shorter or lighter session keeps the planned order and trims to exactly the revised seconds:
- Remainders shorter than 60 s are added to another block, never to a learning/retrieval pair.
- If learning + retrieval no longer fits, the activity runs unsplit for the time available.
- The revised blocks always sum exactly to the revised seconds.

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

## 6. Daily prescription (`daily-2.0`) and schedule ledger (`ledger-1.0`, 10.5)
**Timeline.** The device and the clinic share a versioned timeline:
- the programme start date
- **segments** (programme version × schedule version, each with the date from which it applies)
- dated **duration changes**: clinician-approved, or agreed by the participant
- clinician-authorised **pauses**
- the discontinuation date

A revision of a running programme applies from tomorrow or later. Earlier dates keep the segment that was in force then.

**Ledger.**
- `plannedDay(timeline, date)` returns that date's prescription: the day's slice of the week planned under the segment in force on that date, with all seven real daily budgets. Weeks are memoised by a digest of the segment's content.
- Carry and variety history come from the previous week as it was planned.
- The device writes one `prescription` event per date with the deterministic id `rx|<clinic pid>|<date>`. This includes days on which the app was not opened, and there is **no time limit** (the 10.4 60-day cap is removed).
- Re-recording after storage loss, or on a new device, yields the same ids, which the device store and the server de-duplicate.

**Same-day choices.** Readiness and shorter-session choices produce a separate `prescription_revised` record (`revisedSeconds`). The planned snapshot is never changed.

| Choice | Effect |
|---|---|
| tired | at most 600 s |
| shorter | the chosen minutes |
| easier | supported activities preferred |
| rest | 0 s |

**Split sessions.** The day's blocks are grouped into the configured number of parts (1–4) without reordering. The participant can stop and resume at any time; completed blocks are never offered again for credit.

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

## 8. Adherence and exposure (`adh-2.0`)
All durations are seconds internally.

**Adherence**
1. **Original prescribed adherence** (unchanged formula) = Σ_d min(prescribed active s_d, planned s_d) ÷ Σ_d planned s_d × 100. It is *not applicable* when nothing was scheduled.
2. **Revised-plan adherence** = Σ_d min(prescribed active s_d, revised s_d) ÷ Σ_d revised s_d × 100. The cap is applied per day.

**Raw exposure measures (uncapped)**
- independent prescribed training
- caregiver-assisted prescribed training
- guided training
- optional practice
- total engagement
- break time
- idle time
- technical interruptions

**Rules**
- Excess activity on one day never compensates for another day.
- Optional practice never counts toward prescribed adherence.
- Pauses are reported separately.
- Duplicate event ids are ignored.
- Days are grouped by the participant-local date stored on each event.
- The first prescription of a date is its denominator.

**Data status per scheduled day**

| Status | Meaning |
|---|---|
| `device_data` | the device recorded something that day |
| `no_device_data` | only the reconstructed ledger exists: *unverified* |
| confirmed non-participation | the device was used that day but no prescribed training happened |

Adherence keeps the full historical denominator. Adherence over days with device data is reported separately (`verifiedDayAdherence`), so missing device information is never turned into a claim.

A completed training day is one with ≥ 90 % of planned seconds. This is provisional and used for reporting only.

## 9. Review flags (`flags-1.1`)
Workflow notifications only, never shown to participants or interpreted clinically:
- comprehension not confirmed (≥ 3 times in 14 days)
- help requests (≥ 5 in 14 days)
- fatigue (≥ 3 of the last 7 days)
- early stops (≥ 3 in 7 days)
- unresolved discordance
- unreliable CANTAB measure
- missing or expired approval
- review due
- no eligible activity
- schedule unconfirmed
- duration review requested

**Engagement notifications (10.5)** use two **completed** seven-day observation periods ending the day before the reference date. The current, incomplete day is excluded.
- A window is evaluated only when it lies entirely within the programme (no onboarding history) and contains ≥ 4 prescribed training days. Paused and no-prescription weeks therefore aren't evaluated.
- **Low engagement:** adherence < 40 % in both windows. The threshold is strict: 39.9 % flags; 40.0 % and 40.1 % do not.
- **Drop:** a fall of ≥ 30 points between the windows.
- Each notification stores the start and end dates and adherence of both windows.
- The reference date is injectable (a clinic setting in development), so synthetic results never depend on the computer date.
