# Brain Training Studio 10.6.0-dev: patient experience and cognitive accessibility

Development build only. Not deployed and not published to GitHub Pages; `main` is unchanged.

10.5 is preserved as the frozen baseline (tag `v10.5.0-dev-baseline`, commit `b4ae1d0`). These are **unchanged**:
- the prescription engine
- allocation (`sched-2.0`) and the ledger (`ledger-1.0`)
- daily progress (`daily-2.0`) and adherence (`adh-2.0`)
- flags (`flags-1.1`)
- the adaptive difficulty rules (`transition.js`)

## Added
- **Three interface options: Standard, Simplified and Supported.**
  - The clinician chooses the option in the plan wizard ("Patient interface").
  - The option on the device can be changed in Settings ("How the screens look"), and each change is recorded as an `interface_changed` event.
  - The option is applied in this order: the device's choice, then the clinic plan, then Standard.
  - The wizard's suggestion (`suggestInterface`) uses support needs only (independence, supervision, device familiarity, caregiver, supported-only). It never uses MoCA, CANTAB or diagnoses; a unit test checks this.
  - **Simplified:**
    - the full activity list is folded away
    - secondary actions sit under "More options"
    - the two between-block questions are combined into one check-in
    - the "Level n of N" label is hidden
  - **Supported:**
    - one large green button at a time (72 px targets)
    - guidance for the helper on readiness, home and instructions
    - one extra guided practice trial
    - no Home or Repeat buttons during an activity
    - a single "Back to today's plan" button after an activity
- **"This activity: about N minutes"** on the home screen and in the activity header, kept separate from **"Today's whole plan — about N minutes today"**.
- **Welcome back** card after 7 or more days away. It never mentions missed days.
- **Offline note** on the readiness, home and completion screens: "Your progress is saved on this device and will be sent when you are online."
- **Interactive activity review environment** (`review.html`) with deterministic synthetic data:
  - selectors for mode, language, interface, level, helper, text size, pathway, width, seed and voice
  - buttons for right answer, wrong answer, repeated mistakes, hint/help, the fatigue check-in, early stop and skipping ahead
  - it never sends data
- Audit tooling:
  - `tools/activity-inventory.mjs` and `tools/build-activity-matrix.py`
  - `tests/e2e/review-capture.mjs`, `tests/e2e/patient-audit.mjs` and `tests/e2e/metrics.mjs`
  - `tests/e2e/interface106.mjs`, `tests/unit/interface.test.mjs`, `tests/e2e/programme-helpers.mjs`

## Changed
- **Home screen restructured:**
  - Order: the next activity with its Start/Continue button → today's plan or progress → activity list → week view (Standard only).
  - The redundant "Would you like to continue or come back later?" line was removed; Start/Continue stays pinned on screen at enlarged text.
  - The weekday/date moved into the header (Standard, hidden below 400 px).
- **Completion message.** When every activity is finished, it now says "All of today's activities are done. You practised for about N minutes." It no longer says "N minutes remaining" if blocks finished faster than planned (a bug in 10.5).
- **Start/Next stays visible inside activities:**
  - the primary button is sticky at the foot of the screen
  - the activity header is compact
  - illustrations are smaller on phones
- **Readiness.** "Make it easier" is offered only in Standard. Easier levels remain available through Help and the automatic struggle offer.
- **Larger text and targets:**
  - progress chart day labels 10 → 16 px
  - tags 16 px
  - welcome-screen links at least 44 px tall
- **Hindi wording made more natural and less formal:**
  - शाबाश → बहुत बढ़िया
  - वैकल्पिक → अपनी पसंद से
  - छोटा सत्र → आज थोड़ा कम समय
  - प्रतिभागी → उन्हें
  - `docs/translations.csv` regenerated
- `APP_VERSION` is now `10.6.0-dev`.

## Fixed
- Review-environment sessions could be sent to the (mock) clinic. `sync.flush()` now never sends from a review profile.
- The completion screen's "remaining" contradiction (see above).

## Documentation
- `ROOT_CAUSE_10.5.md` and `CHECKLIST_10.5.md` now correct the maximum unexplained consecutive repetition.
  - The 10.5 report quoted 2.1 % (from a 100-ID run).
  - The CSV of record (200 IDs) shows **2.30 %** for `executive_dominant_15x6`, 0.01 % for `all_four_24` and 2.47 % for synthetic patient L.
  - All are within the 5 % threshold. The scheduling rules were not changed.
- New in `docs/audit/`:
  - `PATIENT_USABILITY_AUDIT.md`
  - `ACTIVITY_REVIEW_MATRIX.csv`
  - `UNRESOLVED_ISSUES.md`
  - `REGRESSION_TEST_REPORT.md`
  - measurement CSVs

## Not claimed
No clinical validation, treatment efficacy or regulatory compliance is claimed. Usability findings marked "requires real-user testing" have not been tested with patients.
