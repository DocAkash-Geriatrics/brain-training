# Phase 1 checklist (status on 12 December 2026)

Legend: ✅ done and tested · 🟡 done, needs human or clinical review · ⏳ not done in Phase 1

## Tests actually run (results in `docs/test-results/`)
| Suite | Result |
|---|---|
| Unit tests (`node --test tests/unit/*.test.mjs`) | ✅ 19 of 19 passed |
| Every mode of every activity, correct answers (41 modes) | ✅ 41 of 41 completed, no page errors, no "null/undefined/NaN" on summaries |
| Every mode, wrong answers | ✅ 41 of 41 |
| Every mode, mixed answers | ✅ 41 of 41 |
| Scenario tests (registration valid/invalid/inactive/offline, Back/Refresh, returning user, shared device, language, Hindi onboarding, pause/resume, stop and resume point, background, offline sync, sync failure, refresh mid-activity, speech recognition unavailable and denied, helper mode, keyboard only, six widths × two text sizes, clinician view, v9 migration) | ✅ 22 of 22 |

Tests found and fixed during this work: onboarding step 5 redirecting home; Daily Anchors check-in crash; help page schedule text; offline note; migrated v9 users skipping comfort settings; navigation blocked after an activity summary.

## Deliverables
| # | Deliverable | Status |
|---|---|---|
| 1 | Audit and implementation plan | ✅ `docs/PLAN.md` |
| 2 | Development branch `version-10-redesign`, original preserved | 🟡 files ready; v9 kept in `legacy/v9/`. Uploading the branch needs the owner signed in to GitHub (see final report) |
| 3 | Modular architecture, versioned data, v9 migration, dev mode, mock backend | ✅ |
| 4 | Patient UX and accessibility | ✅ automated checks; 🟡 manual screen-reader test and axe audit still to do |
| 5 | 7-step onboarding, #welcome bug fix, shared-device switching | ✅ |
| 6 | Single-action home, one schedule | ✅ |
| 7 | Universal 8-step activity structure | ✅ |
| 8 | Three tiers and adaptive engine | ✅ |
| 9 | Games 1–8 per-game requirements | ✅ (see below) |
| 10 | Feedback wording, fatigue management, time ledger | ✅ |
| 11 | Research-grade event model, data dictionary, export | ✅ |
| 12 | English/Hindi review file | 🟡 `docs/translations.csv`, 941 pairs, all need native review |
| 13 | Automated tests at 320/360/390/430/tablet/desktop | ✅ |
| 14 | Screenshots of every activity | ✅ delivered separately (not committed: large binary files) |
| 15 | Documentation: README, CHANGELOG, ACCESSIBILITY, VALIDATION_ASSUMPTIONS, CLINICIAN_REVIEW, DEPLOYMENT, DATA_DICTIONARY, backend Code.gs | ✅ |

## Per-game items
- **Quick Look:** levels 1–6, supported 2–3 s, rAF timing with interruptions flagged, separate central/peripheral/combined accuracy, missing threshold with reason ✅
- **Remember It:** names & jobs, places, shopping, face–name, story, message, prospective, spaced retrieval 15 s→5 min; learning sequence; non-arithmetic fillers; independent / cued / recognition recorded separately ✅
- **Sequence Keeper:** start at 1–2, demos, replay and undo recorded, heard mode, 1-back before 2-back with hits/misses/false alarms, no adult norms, "span not established", Remember and Follow ✅
- **Switch and Focus:** visible rule, paused rule change with guided example, picture alternatives, colour check + arrow alternative, Kitchen Sorting, switch cost only with enough trials, clinician-only ✅
- **Shape Space:** identical → turned → missing part; rotation animation; partial credit; uniqueness verified on 2,000 generated puzzles ✅
- **Word Finder:** null fixed, helper answer hidden, verified/unverified/unique/repeat, Hindi starting-sound task, graded cues, mic test and confirmation, no audio stored, no emoji ✅
- **Daily Anchors:** individual goals, 6 outcomes, helper confirmation, self vs verified, completed ÷ planned, no penalty, lessons ✅
- **Everyday Tasks:** fictional tablets + exact banner + chart consultations; Hisaab sub-types, calculator, explanations; calendar unaided vs assisted; 8 Stay Safe scenarios with fictional contacts ✅

## Not done in Phase 1
- ⏳ Production deployment (needs approval).
- ⏳ Deploying the v10 Apps Script (new sheet) — written, not deployed.
- ⏳ Clinician CANTAB PDF import (parser preserved in `src/clinic/legacy-plan-engine.js`).
- ⏳ Native Hindi review, clinical review items, real-user and screen-reader testing.
- ⏳ Notifications to registered numbers (deferred pending approvals, as agreed earlier).
