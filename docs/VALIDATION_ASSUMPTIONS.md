# Validation status and assumptions

**Nothing in this application has been clinically validated.** It is a practice tool. It produces no diagnosis, no classification and no treatment recommendation. Derived numbers are practice metrics for the clinical team, without normative comparison.

## Personalisation (allocation) — unchanged in 10.1 (Phase 2 item)
- Algorithm `alloc-v9-legacy`, carried over unchanged from version 9 (`src/clinic/allocation.js`).
- MoCA section scores are converted to a 0–1 "priority" as `1 − score / section maximum`; CANTAB percentiles map to priority 1 (≤5th), 0.75 (≤16th), 0.5 (≤25th), 0.2 (≤50th), 0 otherwise. Each game's weight is `1 + 4 × max(domain priority × contribution)`, rounded to 0.5. A domain is a "focus" at priority ≥ 0.35.
- These cut-offs were chosen in v9 **only to decide how often to suggest activities**. They are not diagnostic thresholds, have not been tested, and need clinical review (see CLINICIAN_REVIEW.md). No new thresholds were introduced in v10.
- No MoCA or CANTAB items, stimuli or wording are reproduced; only section names, maxima and percentile inputs are used.

## Difficulty engine (`adapt-1.1`, provisional)
Rules set by the Phase 1 specification, not derived from data: chance-adjusted accuracy over **eligible** trials ≥ 80 % → harder, 60–79 % → same, < 60 % → easier; three consecutive misses → offer help; at least 6 eligible trials (or the mode's minimum) before any change; one difficulty dimension per step. Per-trial guessing probabilities: see CHANCE_CORRECTION.md.

All changes go through one function (`src/core/transition.js`) with this priority: participant stop → participant asks for easier → participant asks for help, a break, or is tired (never harder) → clinician lowest/highest level → automatic progression. Automatic increases are withheld when comprehension was not demonstrated, when the block had too few eligible trials, and for the next session's starting level when the participant asked for easier or rest. Caregiver-assisted trials are recorded but not used for automatic decisions. These are engineering safeguards, not validated clinical rules.

## Metric quality rules (engineering choices, need review)
| Metric | Rule | Otherwise |
|---|---|---|
| Quick Look threshold | ≥ 12 usable adaptive trials, ≥ 4 reversals, accuracy 50–95 %, ≤ 25 % interrupted displays; mean of last 6 reversals; not at floor or ceiling | `missing` with reason |
| Switch cost | ≥ 5 correct switch **and** ≥ 5 correct repeat trials; median RT difference; negative values kept and flagged; shown to clinicians only | `missing` |
| Span | longest length with ≥ 50 % correct over ≥ 2 attempts; no adult norms | "span not established" |
| n-back | log-linear d′ per n-level | `missing` if no targets or lures |
| Interference (colour / arrows) | ≥ 5 correct conflict and ≥ 5 correct non-conflict trials | `missing` |
| Word fluency | verified (lexicon) and helper-confirmed unique words; unverified and repeats reported separately | — |
| Daily Anchors | completed ÷ planned (excluding "not needed today") | `not_applicable` if nothing planned |

## Timing
Display durations use `requestAnimationFrame`; actual vs intended duration and interruptions (page hidden, dropped frames) are recorded. Reaction times from touch screens on varied phones are imprecise; they are for within-person practice tracking only.

## Comparability
Results from different modes, languages, input methods (self-check, helper, speech, typing) or difficulty steps are not comparable and are labelled with `variant`, `lang`, `answerSource` and `level`. v9 records are kept as `legacy_session_v9` and are not comparable with v10.

## Speech
Speech recognition is optional, browser-dependent and unreliable for older voices and Hindi. Heard words are always confirmed by the participant; recognition failures are recorded separately and never scored as wrong answers.
