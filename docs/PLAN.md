# Version 10 Phase 1 — audit and implementation plan

## 1. Audit of version 9 (commit 774e509, `index.html` 411,622 bytes)

Version 9 is one HTML file with inline CSS and about 250 KB of JavaScript in a single function scope, plus a plan engine (`window.Engine`, which includes a CANTAB PDF parser) and a Hindi dictionary. Results go to a Google Sheet through an Apps Script web app. Everything was read before changes were made; the sections were split out for review (language and speech, theme, Hindi matching, eight games, content banks, landing page, storage, Apps Script results, shell, profile, "prescription" plan codes, hub, Daily Anchors, progress charts, organiser view, personalise-from-results, routing, clinic plans, task of the day, active minutes).

### Defects and risks found

| # | Finding | Effect | v10 resolution |
|---|---------|--------|----------------|
| 1 | After registration the URL stayed on `#welcome`; Back or Refresh could reopen registration and create a second profile | Duplicate profiles, confusion | `history.replaceState('#/home')`; router never shows registration to a signed-in person; e2e test |
| 2 | Quick Look reported a speed threshold even with 1 of 24 correct | Misleading number | Quality criteria; "missing" with reason; unit test |
| 3 | Word Finder results could show the literal text "null" | Confusing | Typed summary builder; e2e check for null/undefined/NaN on every summary |
| 4 | Helper ("caregiver") naming mode showed the answer to the patient at the same time | Invalid practice | Answer hidden until the helper reveals it |
| 5 | Medicine Box used real medicine names and strengths | Safety risk | Fictional Practice Tablets A/B/C with mandatory banner; unit test scans source |
| 6 | Pictures were emoji, which render differently or not at all across phones | Inconsistent stimuli | ~60 original SVG drawings |
| 7 | Schedule shown as "3 times a week" in one place and "15 minutes daily" in another | Mixed messages | One `schedule()` source |
| 8 | Active minutes counted while screens were open | Over-counting | Time ledger: active + guided only; idle after 45 s, background and pauses excluded |
| 9 | Hindi "Numbers and letters" required English letters | Language barrier | Kept as an explicitly English-letter variant with notice; picture-based switching offered |
| 10 | Single-file code, no tests, no versioned data | Hard to change safely | Modules, schema 10, unit and e2e tests |
| 11 | Organiser key written as a constant in the Apps Script source | Key travels with any copy of the script | v10 `Code.gs` reads it from Script Properties; never in the repository (mock uses DEMO-ORGANISER) |

## 2. Architecture

Static site on GitHub Pages, ES modules, no build and no runtime dependencies. See README "Layout". Key decisions:

- **Backend adapter** (`src/core/sync.js`): `mock` (browser-local simulated server with synthetic data) or `appsscript`. The branch ships in mock mode so no test data can reach the existing Google Sheet. A v10 endpoint is provided in `docs/backend/Code.gs` but not deployed.
- **Events** (`src/core/events.js`): append-only, versioned (schema 10), raw trial events separate from derived summaries; outbox with retry; offline-safe.
- **Activity structure** (`src/flow/gameflow.js`): every activity follows the same 8 steps; games only implement `intro`, `demo`, `trial` (or `runBlock`) and `summarize`.
- **Difficulty** (`src/core/difficulty.js`): chance-adjusted block decisions, one dimension per step, saved per mode, clinician override.
- **Allocation** (`src/clinic/allocation.js`): the v9 MoCA/CANTAB weighting, unchanged and labelled `alloc-v9-legacy`, not validated.

## 3. Functionality map v9 → v10

| v9 feature | v10 | Notes |
|---|---|---|
| Animated landing page | Replaced by a calm welcome with an animated tile-brain logo and language choice | Landing content was marketing-style; Phase 1 focuses on participants. A public landing page can return with the planned own domain (see DEPLOYMENT). |
| Light theme default, optional dark | Kept (Settings → Screen colours) | |
| English/Hindi, spoken instructions | Kept and extended (voice test, slow speech, Hindi-voice fallback notice) | |
| Hindi sound-alike matching | Kept (`src/data/hindi-match.js`) | Ported unchanged and tested |
| Profile with name and age | Replaced: nickname only; no age asked | Data minimisation |
| Clinic keys, MoCA/CANTAB by clinician, task of the day, weights | Kept in clinician view; task of the day is "Today's suggested activity" | Same algorithm |
| "Prescription" plan strings (`m1 f3 w12 …`) | Replaced by clinic codes with a schedule | One plan mechanism instead of two |
| Patient self-entry of test results ("Personalise", PDF read on device) | Removed from the patient side; clinician enters results | At the clinician's request (patients should not upload results). The CANTAB PDF parser is preserved in `src/clinic/legacy-plan-engine.js` for a Phase 2 clinician import. |
| Organiser view of progress | Expanded clinician view | Adherence, metrics, codes, overrides, export |
| Results to Google Sheet | Mock in development; v10 Apps Script ready, not deployed | v9 keeps working on main |
| Games 1–8 and all v9 modes | All kept (Quick Look 3, Remember It 3→8, Sequence 4→6, Switch 4→8, Shape Space 3→4, Word Finder 4→5, Daily Anchors 3, Everyday Tasks 4) | v9 `std/busy/easy` → `standard/tricky/gentle`; `digits` → `numbers`; `stroop` → `colour`; `copy` → `pattern`; `flu` → `category`; `name` → `naming`; `pills` → `medbox`; `money` → `hisaab`; `safety` → `staysafe` |
| Progress charts | Participant view shows practice minutes and activities, not scores | Scores are for clinicians |

## 4. Work plan (as executed)

1. Audit; copy v9 to `legacy/v9`; extract content banks (excluding real medicines).
2. Core modules, mock backend, art and components.
3. Activity flow and recall ladder; games 1–8; registry.
4. App shell (router, onboarding, home, settings, accounts), clinician view, allocation wrapper.
5. Unit tests, Playwright end-to-end tests at six widths, screenshots.
6. Documentation and translation export.
7. Branch `version-10-redesign` on GitHub (no change to `main`).
