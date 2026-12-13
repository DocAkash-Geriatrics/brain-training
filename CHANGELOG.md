# Changelog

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
