# Version 10.1 — independent audit corrections

Branch `version-10-redesign`. Production (`main`, GitHub Pages) and the production spreadsheet were not touched. The MoCA–CANTAB allocation algorithm is unchanged (Phase 2).

## Root causes and corrections

### 1. Participant "Too difficult" overwritten (critical)
**Root cause.** In `gameflow.js` the next level (`nextIdx`) was computed from performance *before* the break dialog. The check-in inside `breakDialog()` then lowered `stepIdx` itself and logged a `level_change`, after which the caller ran `stepIdx = nextIdx`, restoring (or raising) the level. Three separate places could change the level: the check-in, the three-miss offer and the help menu.
**Correction.** New pure module `src/core/transition.js`: `decideTransition()` is the only function that decides a level, with the required priority (stop → easier → help/break/tired → clinician bounds → automatic). `gameflow.js` applies its result through one `applyTransition()`; `breakDialog()` now only returns the participant's answers. One `difficulty_transition` event per decision and one `level_change` per actual change, each storing previous level, algorithm recommendation, participant feedback, final level and reason. "Too difficult" lowers one step; at the easiest allowed level it offers a guided example, helper assistance, another activity, a break or finishing. "A little tired", a break or a help request never raise the level. The level on screen ("Level n of N") is the recorded level; every trial stores `displayedLevel`. The saved starting level for the next session never rises when the participant asked for easier or rest in that session.

### 2. Numerator/denominator mismatch (critical)
**Root cause.** The denominator excluded unusable trials but the numerator counted every `correct` result, so interrupted correct trials could push accuracy above 100 %.
**Correction.** `eligibility()` builds one eligible set for both. Exclusions are kept with reasons (`interrupted_presentation`, `recognition_failed`, `caregiver_assisted`, `no_outcome`) in `block_end.excluded`; raw trials are untouched. Omissions count as not correct (excluding them would inflate accuracy). Fewer eligible trials than the minimum → "insufficient" → no increase. Quick Look's clinician accuracies now also exclude interrupted displays.
**Found while testing.** The display-interruption check compared intended and actual durations in sped-up test time, so in test runs every timed display was flagged as interrupted. The comparison now uses real elapsed time.

### 3. Quick Look chance constant
**Root cause.** `chance: 0.0625` was set once per mode, so centre-only (2 choices) and star-only (8 positions) levels were corrected as if they were the combined task.
**Correction.** Each trial carries its own guessing probability computed from the options shown (`taskChance()`: 0.5, 0.125, 0.0625). Blocks use `(correct − Σc)/(n − Σc)`. The same review fixed Switch "find the rule" (0.25, was 0.5) and Word Finder picture sort (0, was 0.5); per-trial values were added to Shape Space, Switch and Focus, Hisaab and Calendar. See `CHANCE_CORRECTION.md`.

### 4. Demonstrations not matching the task
**Root cause.** Each game had one introduction and one example that described the full task, whatever level the participant started at. Quick Look always showed both picture and star; n-back told everyone to expect "two back" later; switching was introduced on single-rule levels.
**Correction.** Steps carry a `rule`. Introductions and examples follow the current step (Quick Look ×6, Switch single/switching/hidden, colour patch vs words, Shape Space identical/turned/missing piece, n-back 1 vs 2, Hisaab totals/change/mixed). On reaching a level with a rule not yet shown, the participant sees "Something new in this part" with a short example before continuing. Hindi and English text are provided for each.

### 5. Mixed difficulty within a block
**Root cause.** "Make it easier" (three-miss offer or Help) changed the level in the middle of a block, and the block's accuracy then combined trials from two levels.
**Correction.** A mid-block request now ends the block (`endedEarly: 'easier'`); the change goes through the same transition; a fresh block starts at the new level (up to two extra blocks). Every trial records its level at presentation; comprehension-check simplification also goes through the transition, so the simplified level is recorded.

### 6. Comprehension safeguards
**Correction.** A session-level `comprehension_status` is recorded and stamped on every trial: `demonstrated` (passed first time or after watching again), `uncertain` (passed only after simplification), `guided` (practise with on-screen hints), `caregiver_assisted`, `unconfirmed` (just practise), `not_applicable`. Participants can always practise. Without `demonstrated`, automatic increases are withheld and the summary is labelled `practice_only` for clinicians.

### 7. Tests
Summary-reached checks remain as smoke tests. Added: 23 unit tests (`tests/unit/transition.test.mjs`); a behavioural browser suite (`tests/e2e/behaviour.mjs`), including the exact audit reproduction; and numerical invariants applied to every one of the 41 modes in all three answer strategies (`tests/e2e/invariants.mjs`).
**Found by the new checks.** Remember It › prospective memory judged an "I remember!" press against the last picture even while a colour item (no picture) was on screen; the watcher is now updated before each item. This was a genuine scoring defect that the summary-reached tests could not detect.

### 8. Microphone-denial test
**Root cause.** The simulation replaced only `webkitSpeechRecognition`; the app uses `window.SpeechRecognition` when present.
**Correction.** The test now replaces both, and asserts the explanation, continuing, self-check method, a `mic_test` event with `denied`, and that no scored error is recorded.

### 9. Documentation
`CHECKLIST.md` now separates implemented, unit-tested, browser-tested, behaviourally verified and pending clinical, usability and scientific steps. The validation assumptions have been updated.
