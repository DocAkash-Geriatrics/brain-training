# Data dictionary (schema 10)

All records are pseudonymous: a random participant id (`p…`), the clinic code and a chosen nickname that stays **on the device** (it is not sent to the clinic server; see `publicProfile` in `src/core/sync.js`). No phone, email, address, audio, speech transcripts or typed free text are stored.

## Local storage keys

| Key | Contents |
|---|---|
| `bts10:accounts` | `{schema, current, list:[{id, nickname, createdAt}]}` — people using this device |
| `bts10:<pid>:profile` | `{schema, id, nickname, lang, code, plan, consent:{version, at, lang}, a11y, createdAt, onboarding, migratedFrom?}` |
| `bts10:<pid>:events` | append-only event list (below) |
| `bts10:<pid>:outbox` | event ids not yet sent |
| `bts10:<pid>:levels` | `{"<game>:<mode>": {step, stepId, savedAt, algorithm}}` last comfortable level |
| `bts10:<pid>:resume` | `{game, mode, at}` if an activity was stopped part-way |
| `bts10:<pid>:answerMethod` | `self` · `helper` · `speak` · `type` |
| `bts10:<pid>:anchorLog`, `lessonsSeen` | Daily Anchors bookkeeping |
| `bts10:migratedV9` | true after the one-time v9 import (v9 keys `bts2-*` are left untouched) |
| `bts10:mockdb` | development only: the simulated clinic server |

## Common event fields

| Field | Type | Meaning |
|---|---|---|
| `schema` | int | 10 |
| `eid` | string | unique event id |
| `type` | string | see event types |
| `ts` | ms epoch | device time |
| `pid` | string | participant id |
| `appVersion` | string | e.g. `10.0.0-dev` |
| `lang` | `en`/`hi` | interface language at the time |
| `sid` | string | activity session id (activity events) |
| `game`, `mode` | string | e.g. `m2`, `facename` |
| `level`, `tier` | string | difficulty step id and tier (`supported`/`standard`/`advanced`) |
| `algorithmVersion` | string | game algorithm / difficulty engine, e.g. `remember-2.0/adapt-1.0` |

## Event types

| Type | Extra fields |
|---|---|
| `registration` | `code`, `consentVersion` |
| `consent` | `consentVersion`, `migrated` |
| `onboarding_complete`, `account_switch` | — |
| `session_start` | `accessibility` (text scale, voice, slow speech, large targets, helper, picture size) |
| `trial` | `phase` (`guided`·`comprehension`·`scored`·`filler`·`warmup`), `trial` (number, scored only), `scored`, `stimulusId`, `presentation`, `correctResponse`, `responseCategory`, `correct` (true/false/null), `rtMs`, `omission`, `repetition`, `hints`, `replays`, `caregiverAssist`, plus game-specific fields (below) |
| `demo`, `comprehension_check` (`attempt`, `correct`, `of`, `passed`), `comprehension_outcome`, `simplified` | instruction phases — never scored |
| `block_start`, `block_end` | `block`, `step`, `scoredTrials`, `correct`, `adjustedAccuracy`, `decision` (`up`/`hold`/`down`/`insufficient`), `decisionReason`, `nextStep` |
| `level_change` | `from`, `to`, `reason` |
| `struggle_offer` | `choice` after 3 consecutive misses |
| `check_in` | `response`: `comfortable`·`tired`·`too_difficult`·`stop`·`skip` |
| `block_choice`, `break_start`, `break_end`, `pause`, `resume`, `help_opened`, `instructions_replayed`, `caregiver_toggle` | — |
| `answer_method`, `mic_test` | `method`; `ok`, `error` |
| `rule_change`, `colour_check`, `chart_consulted`, `calculator_opened`, `calendar_opened`, `goals_set` | game events |
| `session_end` | `completed`, `discontinuationReason`, `time` = ledger `{instructionsMs, demoMs, guidedMs, activeMs, breakMs, summaryMs, pausedMs, backgroundMs, idleMs, caregiverAssistedMs}` |
| `session_summary` | `derived` (per-game metrics, each `{value, status, reason?, note?}`), `scoredTrials` |
| `legacy_session_v9` | `legacy: {headline, metric, practice, lang}` — summary-level only; **not comparable** with v10 trial data |

## Derived value status

`ok` (value present) · `missing` (could not be estimated; `reason` says why) · `not_applicable` (not presented at this level) · `skipped`. Missing is never written as 0.

## Game-specific trial fields (selection)

- **Quick Look:** `task` (`centre`/`star`/`both`), `centralCorrect`, `peripheralCorrect`, `intendedMs`, `timing:{intendedMs, actualMs, frames, interrupted, hidden}`, `adaptive`, `responded`.
- **Remember It:** `retrievalLevel` (`independent`·`semantic_cue`·`first_sound`·`recognition`·`not_retrieved`), `independentStatus`, `answerSource` (`self_report`·`caregiver`·`speech`·`typed`), `retrieval` (`immediate`/`delayed`/spaced label), prospective summary `prospective:{hits, misses, falseAlarms, targetsShown}`.
- **Sequence Keeper:** `length`, `positionsCorrect`, `undos`, `replays`; n-back `nLevel`, `isTarget`, `saidSame`, `omission`; first items of each n-back run are logged as `warmup` (no comparison possible).
- **Switch and Focus:** `rule`, `trialType` (`first`/`repeat`/`switch`), `perseverative`, `variant`; interference `conflict`.
- **Shape Space:** `task`, `options`; pattern `credit:{size, correctCells, missedCells, extraCells, exact}`.
- **Word Finder:** `fluency:{method, promptId, verifiedUnique, helperConfirmedUnique, unverified, repeats, totalResponses, recognitionFailures}` (counts only; no words); naming `retrievalLevel`.
- **Daily Anchors:** `outcome` (6 levels), `source` (`self_report`/`caregiver`).
- **Everyday Tasks:** medbox `credit`, `chartLooks`; hisaab `subtype`, `calculator`; calendar `calendarUsed`; Stay Safe `stimulusId` = scenario type.

## Added in 10.1

| Event / field | Meaning |
|---|---|
| `difficulty_transition` | one per decision point: `context` (`between_blocks`, `mid_block_request`, `comprehension_simplified`), `from`, `recommended` (algorithm), `participantFeedback`, `participantChoice`, `request`, `final`, `changed`, `reason`, `comprehension`, and `fromIndex/recommendedIndex/finalIndex` |
| `level_change` | written only when the level actually changes; `from`, `recommended`, `participantFeedback`, `to`, `reason` |
| `next_start_level` | after the last block: the level the next session starts at (never higher if the participant asked for easier, rest or a break) |
| `comprehension_status` | `demonstrated` · `uncertain` · `guided` · `caregiver_assisted` · `unconfirmed` · `not_applicable` |
| trial `comprehension`, `guidedScoring` | the session's comprehension status and whether on-screen hints were on, on every trial |
| trial `displayedLevel` | the level shown on screen when the trial was recorded (must equal `level`) |
| trial `chance`, `excluded`, `exclusionReason` | guessing probability for that trial; exclusion from automatic difficulty decisions and why |
| `block_end` | now `eligibleTrials`, `correct`, `accuracy`, `meanChance`, `adjustedAccuracy`, `excluded:[{trial, reason}]`, `endedEarly`, `totalTrials` |
| `session_summary.derived.comprehensionStatus`, `.interpretation` | `independent_scored_practice` or `practice_only` |

Exclusion reasons: `interrupted_presentation`, `recognition_failed`, `caregiver_assisted`, `no_outcome`. Omissions (no answer within the allowance) are **not** excluded; they count as not correct.
