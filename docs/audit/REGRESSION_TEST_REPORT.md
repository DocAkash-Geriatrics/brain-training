# Regression test report — 10.6.0-dev

**Build tested.** A frozen snapshot of the 10.6 working tree (`/home/claude/snap106`, served on :8774). Its code is identical to the committed tree; only the documentation files written afterwards differ.

**Browser and runtimes.** Chromium via Playwright 1.49, Node 22, Python 3.13.

**Data.** Synthetic only: DEMO clinic codes, synthetic patients A–T, and the review-demo profile. No real patient data, no credentials, no network services (the clinic backend is the local mock).

Every result below was **executed** in this phase. Nothing is reported as passed without running.

## Results

| Suite | What it covers | Result |
|---|---|---|
| Unit tests, `node --test tests/unit/*.test.mjs` | assessment, content, core, exposure, ledger, longitudinal, personalisation, quality, transition, **interface (new)** | **150 / 150** in each of 5 time zones: UTC, Asia/Kolkata, Pacific/Kiritimati (+14), America/Los_Angeles, Pacific/Pago_Pago (−11) |
| `e2e/smoke.mjs` | app loads and registers; no page errors | pass (errors []) |
| `e2e/screens.mjs` | every activity's intro, example, scored and summary screens, plus 5 pages | pass (169 screenshots, no exceptions) |
| `e2e/programme105.mjs` | 10.5 daily progress (EN/HI), variety, weekly display, 120-day absence, week 24→25, offline, both pathways, widths 320–1280 | **8 / 8** (see the note below) |
| `e2e/programme.mjs` | 10.4 programme, split sessions, delayed retrieval, longitudinal dashboard | **5 / 5** |
| `e2e/clinician.mjs` | wizard, eligibility, synthetic patients, plan revision | **8 / 8** |
| `e2e/scenarios.mjs` | onboarding, consent, clinic keys, legacy import, offline | **22 / 22** |
| `e2e/behaviour.mjs` | answer recording, help, caregiver exclusion, discontinuation | **9 / 9** |
| `e2e/interface106.mjs` (new) | clinician sets Supported; device change to Simplified; completion message, welcome back and offline note; review environment over all 41 modes, deterministic and sending nothing; combined check-in | **5 / 5** |
| `e2e/all-modes.mjs perfect` | all 41 modes, correct answers, with numerical invariants | **41 / 41** |
| `e2e/all-modes.mjs zero` | all 41 modes, wrong answers | **41 / 41** |
| `e2e/all-modes.mjs mixed` | all 41 modes, mixed answers | **41 / 41** |
| `e2e/all-modes.mjs mixed '' हिंदी` | all 41 modes in Hindi | **41 / 41** |
| `e2e/review-capture.mjs` (new) | review environment, 6 stages per mode, widths, Hindi/Supported | 41 / 41 modes completed, 0 errors, 0 page errors |
| `e2e/patient-audit.mjs` (new) | 10.5 vs 10.6 patient journey, 148 measurements | 0 page errors in either build |

The `invariants.mjs` module is the numerical-invariant checker that the all-modes runs call for every session.

## Changes to existing tests
- **`programme105.mjs`, two assertions.** They looked for the sentence "Would you like to continue or come back later?" (and its Hindi). That sentence was removed in 10.6 as redundant (Part 1). The two buttons "CONTINUE MY ACTIVITIES" and "Come back later" offer the same choice. The assertions now check those buttons, and the "come back later" flow is still exercised in full.
  - On the first run against the snapshot, before this change, the result was 6 / 8 (these two failed).
  - After the change: 8 / 8.
- **`programme.mjs`, Hindi.** The expected button text is now "आज थोड़ा कम समय चाहिए" (formerly "मुझे छोटा सत्र चाहिए"), following the Hindi wording review.
- No assertion about scheduling, allocation, adherence, flags or difficulty was changed.

## Engine unchanged
- `weekly.js` (`sched-2.0`), `ledger.js` (`ledger-1.0`), `daily.js` (`daily-2.0`), `adherence.js` (`adh-2.0`), `flags.js` (`flags-1.1`) and `transition.js` have no changes in this phase (`git diff b4ae1d0 -- src/clinical src/core/transition.js` is empty).
- The 10.5 simulation CSVs were not regenerated, because the code that produces them did not change. The 10.5 documents now carry the corrected repetition figures.

## Not covered
- Real devices (low-cost Android, iOS Safari), screen readers, and real users. See `UNRESOLVED_ISSUES.md` F.
