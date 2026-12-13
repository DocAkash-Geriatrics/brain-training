# Brain Training Studio — version 10.1 (Phase 1, development branch)

Gentle, bilingual (English / Hindi) practice activities for older adults with memory or thinking concerns, used under the guidance of a clinic. Clinicians give each participant a clinic code; optional MoCA section scores or CANTAB percentiles entered on the clinic side change **which practice activities are suggested more often**. This is a practice tool, not a test, and it makes no diagnosis.

> **Branch status:** `version-10-redesign` is a development branch. It runs against a **mock backend with synthetic data** and is **not deployed**. Production (`main`, GitHub Pages) still serves version 9, which is preserved unchanged in `legacy/v9/index.html` and in Git history.

## Run it locally

ES modules need a web server (opening `index.html` as a file will not work):

```bash
python3 -m http.server 8000      # then open http://localhost:8000/?dev=1
```

`?dev=1` forces the mock backend. Synthetic clinic codes: `DEMOSUP1` (supported start), `DEMOSTD1` (standard start), `FRIENDS` (general, no assessment), `OLDKEY99` (switched off). Clinician view: `#/clinic`, mock organiser key `DEMO-ORGANISER`. The production organiser key is never in this repository.

Useful URL options for testing: `?seed=7` (repeatable random choices).

## Tests

```bash
node --test tests/unit/*.test.mjs                       # 42 unit tests (no browser)
cd tests && npm install && node e2e/all-modes.mjs perfect   # plays every activity mode in Chromium
node e2e/all-modes.mjs zero                             # every mode, wrong answers
node e2e/scenarios.mjs                                  # registration, accounts, pause, offline, widths…
node e2e/behaviour.mjs                                  # v10.1 difficulty, scoring and comprehension regressions
node e2e/all-modes.mjs mixed                            # every mode, mixed answers (all runs check numerical invariants)
```

The end-to-end scripts expect a server on `http://localhost:8765/` (`python3 -m http.server 8765` from the repository root) and a Chromium path in `CHROME` if not the default.

## Layout

```
index.html               entry point (loads src/app.js as a module)
src/app.js               router, onboarding, home, activities, progress, help, settings
src/core/                config, storage + accounts + v9 migration, i18n, settings, speech, clock (time ledger),
                         difficulty engine, scoring (missing ≠ zero), events, sync
src/flow/gameflow.js     the universal 8-step activity structure
src/flow/recall.js       answer methods (self-check, helper, microphone, typing) and the graded cue ladder
src/games/*.js           the eight activities; registry.js lists them
src/clinic/              allocation (v9 algorithm, unchanged, labelled unvalidated), clinician dashboard
src/dev/mock-backend.js  simulated clinic server with synthetic participants
src/ui/                  components and original SVG artwork
docs/                    plan, checklist, data dictionary, accessibility, validation assumptions, clinician review,
                         deployment, translations.csv, backend/Code.gs (v10 endpoint, not deployed)
legacy/v9/index.html     the exact production version 9 file
tests/                   unit and end-to-end tests
tools/extract-strings.mjs  exports every English/Hindi pair to docs/translations.csv
```

No build step and no runtime dependencies; Google Fonts (Noto Sans / Noto Sans Devanagari) load if available, with system fallbacks.

## Safety notes

- No real medicine names: the medicine box uses "Practice Tablet A/B/C" with a mandatory bilingual banner.
- Stay Safe uses fictional contacts and non-working `.invalid` links; the app never asks for banking information.
- No audio is recorded; recognised speech is used only in the moment and never stored; free text is not stored.
- Only a chosen first name or nickname is collected; no phone, email or address.
