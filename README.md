# Brain Training Studio — version 10.6.0-dev (development branch)

Gentle, bilingual (English / Hindi) practice activities for older adults with memory or thinking concerns, used under the guidance of a clinic. A clinician registers each participant with a clinic code and builds a 24-week practice programme from support needs and, optionally, MoCA section scores or CANTAB results. The app then schedules a varied weekly plan of short activities. This is a practice tool, not a test. It makes no diagnosis and claims no clinical validation or treatment efficacy.

> **Branch status:** `version-10-redesign` is a **development branch**. It runs against a **mock backend with synthetic data only** and is **not deployed**. Production (`main`, served by GitHub Pages) still serves version 9, which is unchanged. Version 9 is also preserved in `legacy/v9/index.html` and in Git history. GitHub Pages builds from `main` only, so pushing this branch publishes nothing.

## Versions on this branch

| Version | Tag | What it added |
|---|---|---|
| 10.1 | – | redesigned app, eight activities in 41 modes, difficulty engine, audit corrections |
| 10.2 | – | clinical assessment infrastructure: MoCA/CANTAB entry, synthetic PDF import, clinic store |
| 10.3 | – | cognitive profiling and personalised allocation |
| 10.4 | – | adaptive daily training and the 24-week programme |
| 10.5 | `v10.5.0-dev-baseline` | weekly scheduler (`sched-2.0`), schedule ledger, exact-second time accounting, daily progress, exposure metrics |
| **10.6** | `v10.6.0-dev` | patient experience and cognitive accessibility: Standard / Simplified / Supported interfaces, restructured home screen, local activity review environment, usability audit |

Full notes are in `CHANGELOG.md`, `CHANGELOG_10.6.md` and `docs/phase2/`.

## Run it locally

ES modules need a web server; opening `index.html` as a file will not work.

```bash
python3 -m http.server 8000      # then open http://localhost:8000/?dev=1
```

`?dev=1` forces the mock backend.

**Synthetic clinic codes:**

| Code | Meaning |
|---|---|
| `DEMOSUP1` | supported start |
| `DEMOSTD1` | standard start |
| `FRIENDS` | general, no assessment |
| `OLDKEY99` | switched off |

**Clinician view:** `#/clinic`, with the mock organiser key `DEMO-ORGANISER`. The production organiser key is never in this repository.

**Test options:** `?seed=7` gives repeatable random choices.

### Activity review environment (10.6)

Open `http://localhost:8000/review.html` to open any of the 41 activity modes directly. Selectors:
- language: English or Hindi
- interface: Standard, Simplified or Supported
- difficulty level
- independent or caregiver-assisted
- normal or enlarged text
- prescribed or free pathway
- screen width and seed

Buttons let you give right or wrong answers, repeat mistakes, use Help, show the tiredness check-in and stop early.

It uses a synthetic profile only and never sends data. URL parameters link straight to a state, for example `review.html?mode=m8:medbox&lang=hi&ui=supported&text=1.5`.

## Tests

Unit tests (no browser):

```bash
node --test tests/unit/*.test.mjs   # 150 unit tests
```

End-to-end tests (Chromium via Playwright). Start a server first, from the repository root: `python3 -m http.server 8765`. If you use another port, set `BTS_URL`.

```bash
cd tests && npm install
node e2e/all-modes.mjs perfect   # every activity mode, correct answers (zero / mixed also available)
node e2e/all-modes.mjs mixed '' 'हिंदी'   # every mode in Hindi
node e2e/scenarios.mjs           # registration, accounts, consent, offline, widths
node e2e/behaviour.mjs           # difficulty, scoring and comprehension regressions
node e2e/clinician.mjs           # clinician wizard, eligibility, plan revision
node e2e/programme.mjs           # 24-week programme
node e2e/programme105.mjs        # weekly scheduler, daily progress, absence, offline
node e2e/interface106.mjs        # interface options, completion, welcome back, review environment
```

The latest results are in `docs/audit/REGRESSION_TEST_REPORT.md`.

## Layout

```
index.html, review.html  app entry point; activity review environment (development)
src/app.js               router, onboarding, home, activities, progress, help, settings
src/core/                config, storage and accounts (with v9 migration), i18n, settings (interface options), speech,
                         clock, difficulty engine (transition.js), scoring, events, sync
src/flow/                activity structure (gameflow.js), programme home and device plan, recall methods
src/games/*.js           the eight activities; registry.js lists all 41 modes
src/clinical/            assessment (MoCA, CANTAB), profile, catalogue, programme, weekly scheduler, ledger,
                         daily progress, adherence, flags
src/clinic/              clinician views, wizard, allocation, longitudinal dashboard
src/dev/                 mock backend, synthetic patients, simulations, review environment
src/ui/                  components and original SVG artwork
docs/                    plan, accessibility, data dictionary, validation assumptions, clinician review, deployment,
                         translations.csv; phase2/ (10.2–10.5 reports); audit/ (10.6 usability audit, activity
                         review matrix, unresolved issues, regression report)
legacy/v9/index.html     the exact production version 9 file
tests/                   unit and end-to-end tests; fixtures are synthetic only
tools/                   string extraction, activity inventory and matrix builders
```

There is no build step and there are no runtime dependencies. Google Fonts (Noto Sans / Noto Sans Devanagari) load if available, with system fallbacks.

## Safety and data notes

- All test and demonstration data is synthetic. The two CANTAB PDFs in `tests/fixtures/` are generated synthetic reports. No real patient reports or identifiable details belong in this repository.
- No actual MoCA questions, word lists, images or other proprietary assessment content are reproduced. Only section scores are entered.
- Assessment results and game performance never set a diagnosis. The interface suggestion uses support needs only, never MoCA, CANTAB or diagnostic labels.
- No real medicine names: the medicine box uses "Practice Tablet A/B/C" with a mandatory bilingual banner.
- Stay Safe uses fictional contacts and non-working `.invalid` links. The app never asks for banking information.
- No audio is recorded. Recognised speech is used only in the moment and never stored. Free text is not stored.
- Only a chosen first name or nickname is collected; no phone, email or address.
- The version 10 backend (`docs/backend/Code.gs`) is not deployed. The development build uses the local mock backend.
