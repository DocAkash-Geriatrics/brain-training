# Phase 2 data dictionary (additions to `docs/DATA_DICTIONARY.md`; updated for 10.5.0-dev)

Phase 2 data lives in two separate places:
- **Clinic-side records** hold clinical profile, assessments, profiles, plans, approvals, schedules and reviews. They never reach the participant's device.
- **Device events** hold practice data. Devices receive only the approved programme.

## 1. Clinic-side store (`bts10:clinicdb`, development mock of the clinic server)
`{schema:'clinicdb-1', participants:{<pid>:{pid, pseudonym, createdAt, synthetic, <lists>}}, settings:{}}`.

**Every record** in a list has the following fields (`src/clinical/records.js`):

| Field | Meaning |
|---|---|
| `id` | record id |
| `pid` | clinic participant id (`P…`) — not the device id |
| `kind` | record type |
| `ts` | creation time (ms) |
| `appVersion` | e.g. `10.4.0-dev` |
| `schema` | `clin-1.0` |
| `algorithmVersion` | the algorithm that produced the record, if any |
| `version` | 1, 2, … within its chain |
| `supersedes` | id of the record it replaces (nothing is edited or deleted) |
| `provenance` | `{source: manual / pdf_import / synthetic, …}` |
| `data` | the content (frozen) |

| List | `data` contents |
|---|---|
| `profiles` | category, severity, aetiology, independence, supervision, literacy, device familiarity, access flags, language, education years, age, pathway, optional scales (range-checked only) |
| `status` | `{status, reason}`; one of 8 programme statuses |
| `assessments` | `{type:'moca'|'cantab', date, input, result}`. `result` is the output of `evaluateMoca` / `evaluateCantab`, with a status for every value |
| `cognitiveProfiles` | output of `buildProfile` (domains, evidence, statuses, hypotheses, flags, `basedOn`) |
| `resolutions` | clinician interpretation and approved priority per domain |
| `suggestions` | the algorithm's allocation suggestion, kept unchanged |
| `programmes` | `{state: draft|approved, plan, dayMinutes, clinicianModifications[], approvedBy, approvedAt}` |
| `approvals` | `{status, approvedBy, programmeId, programmeVersion}` |
| `codes` | `{code}`, the participant access code |
| **`schedules`** (10.4) | `{state: proposed|confirmed, confirmedBy, reason, config}`. See below |
| **`pauses`** (10.4) | `{from, to|null, reason}`; dates are inclusive and participant-local |
| `durationTransitions` | clinician decisions on duration reviews: `{eventId, week, rule, action, from, to, applied, clinicianApproved}` |
| `goals` | `{goalId, text, status: not_started|partly|achieved}`. Versions chain via `supersedes` |
| `reviews` | checkpoint reviews: `{checkpoint, by, notes, satisfaction}` |
| `flags`, `discontinuations` | reserved |

**Schedule `config`** (`prog-1.0`):

| Field | Meaning |
|---|---|
| `startDate` | ISO local date |
| `template` | `scd`, `mci`, `mild_dementia`, `greater_support` or `wellness` |
| `daysPerWeek` | 3–7 |
| `preferredDays` | day indices, Monday = 0 |
| `seventhDay` | `optional_light` or `rest` |
| `minutes`, `floor`, `ceiling`, `target` | daily minutes and limits |
| `sessionsPerDay` | 1–4 |
| `dayType` | light, standard or extended |
| `adaptation` | `{stepMin, stepMax, clinicianReviewAbove, maxAboveInitialWithoutReview, minWeeksBetweenIncreases, requireAgreement}` |
| `supervision` | supervision setting |
| `plannedWeeks` | default 24 |
| `maintenance` | `{daysPerWeek, minutes}` |
| `reviewWeeks` | checkpoint weeks |
| `maintenanceReviewEveryWeeks` | maintenance review interval |

## 2. Device plan additions (`profile.plan.programme`, 10.3–10.4)

| Field | Meaning |
|---|---|
| `version` | approved programme version |
| `programmeId` | approved programme record id |
| `approvedAt` | approval time |
| `activities[]` | `{id, game, mode, category, domains, timed}` |
| `prefs` | budget, time pressure, response methods, caregiver |
| `dayMinutes` | legacy weekly preview |
| `config` (10.4) | the schedule config above |
| `minutes` (10.4) | clinician-approved current daily minutes |
| `scheduleVersion`, `scheduleId` (10.4) | the schedule record the device follows |
| `pauses[]` (10.4) | approved pauses |
| `discontinuedOn` (10.4) | date, if discontinued |

The device plan contains **no assessment values, scores, percentiles or diagnostic labels** (checked by the browser tests).

## 3. Device state
`bts10:<id>:programme` holds:

| Field | Meaning |
|---|---|
| `scheduleVersion` | schedule version the state belongs to |
| `minutes` | current daily minutes, as adapted with the participant's agreement |
| `readiness{date}` | readiness answer per local date |
| `shorter{date}` | shorter-session choice per local date |
| `logged{date}` | dates whose prescription has been recorded |
| `history[]` | duration decisions |
| `reviewedWeek` | last programme week reviewed |
| `pendingQuestion` | duration question awaiting the participant's answer |

A new clinician schedule version resets `minutes` to the clinician's value; the history is kept.

Other device keys:
- `bts10:<id>:activeBlock` — the prescribed block being started.
- `bts10:<id>:pendingRecall` — `{mode, seed, n, learnedAt, localDate, method, sid}`, waiting for delayed retrieval.

## 4. New and changed device event fields

| Field | Events | Meaning |
|---|---|---|
| `localDate` | all | participant-local calendar date when the event happened (YYYY-MM-DD). Used for all day grouping |
| `tzOffsetMin` | all | minutes east of UTC at that time |
| `pathway` | session events | `prescribed`, `optional` or `free` (no programme) |
| `part` | session events | `learn` / `retrieve` for coordinated memory blocks, otherwise null |
| `blockRef` | session events | `<date>#<n>` reference to the day's prescription block |
| `endReason` | `session_end` | completed, time_budget_reached, participant_finished, participant_unwell, left_to_home, chose_other_activity, skipped_after_instructions, error:… |
| `caregiverAssisted` | `session_end` | helper mode on |
| `levelIndex` | `session_start` (simulated data) | difficulty step index |

| New event type | Fields |
|---|---|
| `prescription` | date, backfilled, scheduled, paused, plannedMinutes, dayType, week, phase, maintenance, programmeVersion, scheduleVersion, programmeAlgorithm, dailyAlgorithm, blocks[{ref, activity, category, part, role, minutes}] |
| `prescription_revised` | revisedMinutes, reason |
| `readiness` | response: ready, tired, easier or rest |
| `shorter_session_request` | minutes |
| `time_budget_reached` | activeMs, budgetMs |
| `delayed_retrieval_interval` | mode, intervalMs, intervalCategory (within_session ≤ 30 min, same_day_short ≤ 4 h, same_day_long, next_day_or_later), learnedSid |
| `duration_review` | version, week, rule (A–H), action, from, recommended, to, applied, decisionReason, reasons[], observations{}, agreed, clinicianApproved, clinicianReviewRequested, weekly{…summary} |
| `block_choice` | choice now includes `easier` and `unwell` |

## 5. Derived weekly summary (`adh-1.0`, exported per participant)
- Day and session counts: `scheduledDays`, `completedDays` (≥ 90 % of planned minutes), `sessionCompletionPct`, `skippedDays`, `restByChoiceDays`, `pausedDays`.
- Minutes: `prescribedMinutes`, `completedPrescribedMinutes`, `optionalMinutes`, `totalActiveMinutes`.
- Adherence: `weeklyAdherence` (number or `not_applicable`), `adherenceVsRevised`.
- Tolerance and support: `earlyStops`, `fatigueDays`, `frustrationDays`, `caregiverAssistedSessions`, `independentSessions`, `shorterRequests`, `technicalInterruptions`.

## 6. Research exports (clinician dashboard → Research exports)
CSV:
- assessments
- cognitive profiles (one row per domain)
- programme versions (one row per activity)
- schedules
- pauses
- clinician duration decisions
- functional goals
- checkpoint reviews

JSON:
- the whole clinic store
- per-participant progress report
- per-participant weekly table (CSV)

Pseudonymous IDs only.

## 7. 10.5 additions and changes

### 7.1 Programme timeline (device plan `programme.timeline`, clinic `timelineFor`)
`{pid, startDate, segments[], durations[], pauses[], discontinuedOn}`

| Part | Fields |
|---|---|
| segment | `from` (local date it applies from), `programmeVersion`, `scheduleVersion`, `config` (schedule), `activities[{id, game, mode, category, domains, timed, repeat}]`, `allocation{primary, secondary, maintenance, functional}`, `minutes`, `source` |
| duration | `from`, `minutes`, `scheduleVersion`, `source` (clinician / participant) |
| pause | `from`, `to`, `reason` |

### 7.2 Clinic records
- `schedules.data.effectiveFrom` (new): the date from which a schedule version applies. A revision of a running programme must apply from tomorrow or later.
- `durationTransitions.data` gains `effectiveFrom` and `scheduleVersion`.
- Clinic setting `dev:referenceDate` (development only): the fixed "today".

### 7.3 Device
`bts10:<id>:programme` (schema `prog-state-2`):

| Field | Meaning |
|---|---|
| `ledgerThrough` | last date written to the ledger |
| `readiness{date}` | readiness answer per date |
| `shorter{date}` | shorter-session choice per date |
| `durations[]` | participant-agreed changes: `from`, `minutes`, `scheduleVersion` |
| `history[]` | duration decisions |
| `reviewedWeek` | last programme week reviewed |
| `pendingQuestion` | duration question awaiting an answer |

- `bts10:<id>:activeBlock` gains `seconds`.
- Plan field `deviceState{durations, history, reviewedWeek}` is returned by the server on code lookup, from earlier device events, so a new device or one whose storage was cleared reconstructs the same history.

### 7.4 Events

| Event | 10.5 fields |
|---|---|
| `prescription` | `eid` = `rx|<clinic pid>|<date>` (deterministic); `plannedSeconds` (integer); `plannedMinutes` = plannedSeconds / 60; `scheduleVersion`, `segmentFrom`, `ledgerVersion`, `weeklyVersion`; `blocks[{ref, activity, category, part, role, seconds, repeatReason}]`; `backfilled` (true for days the app was not opened) |
| `prescription_revised` | `revisedSeconds`, `revisedMinutes`, `reason`, `source` (participant / clinician) |
| `shorter_session_request` | `seconds` |
| `duration_review` | `effectiveFrom` (date an agreed change applies), `scheduleVersion` |

**`repeatReason` values:** `limited_eligible_activities`, `limited_eligible_activities_today`, `spaced_retrieval`, `clinician_directed_repetition`, `variety_tradeoff`.

**`role` values:** `introductory`, `learning`, `delayed_retrieval`, `learning_immediate_recall`, or the block's category.

### 7.5 Weekly plan (`sched-2.0`, reproducible; not stored)
- `weekSeconds`
- `days[{date, scheduled, seconds, blocks[{ref, activity, game, mode, category, domains, seconds, part, role, originalSeconds, repeatReason}]}]`
- `allocation{requested, effective, targetSeconds, goalSeconds, assignedSeconds, residualSeconds, redistributedFrom, carryIn}`
- `carryOut`, `history`

### 7.6 Adherence summary (`adh-2.0`; all earlier fields kept)
| Group | Fields |
|---|---|
| Seconds | `prescribedSeconds`, `completedPrescribedSeconds`, `revisedSeconds` |
| Adherence | `originalAdherence` (= `weeklyAdherence`), `revisedAdherence` (= `adherenceVsRevised`, per-day caps), `verifiedDayAdherence` |
| Raw exposure (minutes) | `rawPrescribedMinutes`, `independentMinutes`, `assistedMinutes`, `guidedMinutes`, `totalEngagementMinutes`, `breakMinutes`, `idleMinutes` |
| Day status | `unverifiedDays`, `confirmedNonParticipationDays` |

### 7.7 Allocation monitor rows
`category`, `intendedPct`, `targetSeconds`, `scheduledSeconds`, `completedSeconds`, `scheduledPct`, `completedPct`, `differenceSeconds`, `differencePctPoints`, `reasons[]`

### 7.8 Engagement notification
`windows[{from, to, adherence, scheduledDays, pausedDays, evaluable, reason}]`
