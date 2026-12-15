# Version 10.5 — root-cause analysis of the independent review findings

Each finding below was reproduced, traced to its cause in the 10.4 code, corrected, and covered by a test that fails on the 10.4 behaviour.

## 1. Identical activity sequence on every scheduled day (988/988 simulated weeks)
**Cause.** `daily.js` (`daily-1.0`) built a seven-element minutes array containing **only today's minutes** and called `weekSchedule()` (`sched-1.0`). That function seeded its random generator with `pid|version|week|sched-1.0`, with no day component.
- Each day therefore received a *new one-day week* drawn from the same seed, interleaved in the same category order, with the same rotation pointers.
- The day's blocks were always the first k items of one sequence, so they were identical every day of the week.

The 10.4 52-week tests checked continuation and adherence bounds but never compared one day's sequence with another's, so the defect passed.

**Correction.** `sched-2.0` (`src/clinical/weekly.js`) builds the **whole week once** from all seven real daily budgets. The day's prescription is that day's slice of the stored or deterministically reconstructed weekly plan (`src/clinical/ledger.js`). Variety comes from the weekly algorithm, not from adding the weekday to the seed.

**Tests.** `quality.test.mjs`:
- No identical training days in any week, for 1,000 IDs × 5–30 min × 3–7 days.
- 20 synthetic patients × 52 weeks: 0 % identical weeks, except P (a single activity) and L (supported-only, very few activities), where repetition is unavoidable and labelled.

## 2. Wrong weekly allocation percentages (e.g. 33/33/0/33 at 10 min/day)
**Cause.** Block counts were apportioned among categories by largest remainder **within each one-day call**. With 2–4 blocks per day, the largest-remainder order (primary, secondary, functional before maintenance) gave the same categories every day. Maintenance (15 %) never won a remainder at 10 or 15 min/day.

**Correction.**
- Targets are computed in **integer seconds on the weekly budget** (e.g. 15 min × 6 days = 5,400 s → 2,160 / 1,350 / 810 / 1,080 s).
- Blocks are assigned across the whole week by greedy error-minimisation.
- The residual is disclosed and carried into the next week, capped at one block.
- A rolling 4-week monitor reports intended, target, scheduled and completed values per category, with reasons for any deviation.

**Tests.** Allocation within max(2.5 points, half a block's share) of 40/25/15/20 over 4 weeks for every duration and frequency combination. 1,000 IDs at 10 and 15 min/day now give maintenance 15.0–15.3 % (was 0 %). No eligible category has zero exposure in any 4-week window.

## 3. Time-budget discrepancies (2,044 of 5,396 days; e.g. 9.9, 15.2, 15.4 minutes)
**Cause.**
- Block minutes were stored as `Math.round(dayMinutes / blocks × 10) / 10`, a rounded decimal, so the blocks did not sum to the day (e.g. 3 × 3.3 = 9.9).
- The learning/retrieval split computed `Math.round(minutes / 2)` for retrieval and `minutes − retrieval` for learning, with a floor of 2 minutes each. This could **add** time (e.g. 2 + 2 for a 3.3-minute block).

**Correction.**
- All planned durations are integer seconds. `splitSeconds` assigns the remainder deterministically to the earliest blocks.
- Learning = block − ⌊block/2⌋ and retrieval = ⌊block/2⌋, so the sum equals the original block exactly.
- Same-day revisions (`trimBlocks`) trim to exactly the revised seconds and never alter a learning/retrieval pair.
- Actual time is recorded separately (session time ledger), and the time budget is checked only between rounds, so an ongoing response always completes.

**Tests.** 300,000 day checks (200 IDs × 5–30 minutes × 3–7 days × five revision types × 2 weeks; 136,642 days with a learning/retrieval split): 0 discrepancies and 0 learning/retrieval errors (`duration-conservation-simulation.csv`). Synthetic patients × 52 weeks: 0 days where scheduled ≠ prescribed.

**Found during 10.5 testing:**
- The week-plan cache key identified a segment only by its version numbers. Two timelines with equal versions but different content could share a cached plan. The key now includes a content digest.
- A sub-minute remainder could be added to the learning part. It now goes to another block, or the activity runs unsplit.

## 4. No distinct daily activity selection
**Cause.** The rotation pointers reset every call (see 1), and there was no memory of previous days.

**Correction.** The variety policy scores candidates by:
- recency within the last 7 days
- use on the previous **training** day (rest days skipped)
- use earlier today
- game alternation

Repeats on consecutive training days are labelled with their justification (limited eligible activities, spaced retrieval, clinician-directed repetition), and identical full days are rejected where an alternative exists. Category and domain targeting is unchanged: a memory-priority participant practises memory every day with different memory activities. Difficulty is not changed to create variety.

**Tests.** Unjustified consecutive repeats are ≤ 5 % in every profile (the unit-test threshold).

> **Correction (10.6).** This paragraph originally said "maximum observed 2.1 %; 0 % for the 24-activity profile". Those figures came from a development run with 100 IDs, not from the delivered 1,000-ID CSV. The delivered `weekly-allocation-simulation.csv` shows:
> - controlled profiles: maximum **2.30 %** (executive-dominant, 15 min × 6 days, 200 IDs)
> - the 24-activity profile: maximum **0.01 %** (not 0 %)
>
> `synthetic-patients-52-week-metrics.csv` shows a maximum of **2.47 %** (patient L, supported activities only). All values stay within the ≤ 5 % threshold. The scheduling rules were not changed for this correction.

## 5. Planned versus actual exposure
**Cause.**
- 10.4 kept one revised figure and computed revised adherence on weekly sums (`min(Σ credit, Σ revised)`). Excess on one day could therefore offset a shortfall on another.
- Guided, independent, assisted, idle and break time were not reported separately.

**Correction.** `adh-2.0` keeps the original formula unchanged and adds revised-plan adherence with **per-day** caps. Raw independent, assisted, guided, optional, total, break and idle exposure are reported uncapped, and clinician and participant revisions are kept apart.

**Tests.** `exposure.test.mjs`. The original formula is recomputed independently for all 20 synthetic patients × 52 weeks with 0 errors.

## 6. Missing low-engagement notification for patient S
**Cause.** The 7-day window ended **today**, which is incomplete, while the synthetic history ended yesterday. Whether "two weeks below 40 %" held therefore depended on the weekday alignment of the computer's date (12 % / 40 % in one alignment, 20 % / 30 % in another).

**Correction.**
- Two completed 7-day windows ending yesterday.
- At least 4 prescribed training days per window.
- No window before the programme start.
- Window dates are stored in the notification.
- The reference date is injectable (development setting) and used by the synthetic dashboard and its browser test.

The threshold (strict < 40 %) is unchanged.

**Tests.** 39.9 % flags; 40 % and 40.1 % do not. The reviewer's scenario is reproduced. S is flagged on 14 consecutive reference dates covering every weekday alignment.

## 7. Prolonged absence discarded older prescriptions
**Cause.** `logPrescriptions` limited back-filling to 60 days, and the device recomputed every past date with the *current* programme fields. After a revision, unrecorded earlier days would have been computed under the new plan.

**Correction.**
- A versioned timeline (segments with effective dates, dated duration changes, pauses) and the schedule ledger reconstruct each date under the version in force on that date.
- There is no time limit; days are written in one bulk store operation.
- Each day has a deterministic event id, so storage loss and device migration re-create identical, de-duplicated records.
- The mock server returns earlier duration decisions on code lookup.
- Days with no device data are labelled unverified rather than counted as confirmed non-participation.

**Tests.** `ledger.test.mjs` covers:
- absences of 7, 30, 60, 61, 90, 120, 168 and 365 days
- return after a pause
- return after a revision
- storage loss and device migration with the simulated backend
- refresh without duplicates

The browser test covers a 120-day absence.

## 8. Participant daily progress
**Cause.** 10.4 computed today's prescribed minutes but did not display them. Split sessions had no visible structure.

**Correction.** The home screen now shows:
- "5 of 15 minutes completed today", "10 minutes remaining" and "Would you like to continue or come back later?"
- completed and remaining activity lists
- "Part n of N for today"
- optional practice as a separate line

Natural Hindi equivalents are provided. A block already completed today is never restarted for credit; it runs as optional practice instead.

**Tests.** Browser tests in English and Hindi, including refresh and resume.

## 9. Testing gaps
The 10.4 simulations reused the implementation to check itself, and asserted only bounds.

10.5 adds `tests/sim/quality.mjs`, which computes:
- expected category seconds from the budget arithmetic
- expected ledger seconds from the calendar
- adherence from raw events

It reports identical weeks, consecutive repeats, allocation deviation (weekly and 4-week), zero-exposure categories, seconds conservation, adherence errors, missing ledger days and exclusion or restriction violations for 1,000 IDs and all 20 synthetic profiles.
