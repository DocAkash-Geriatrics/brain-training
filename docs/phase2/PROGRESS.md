# Phase 2 progress log (persistent across work sessions)

Baseline: `version-10-redesign` @ 06e581779c29234111cfaa531f1b9484bc0fecdb (10.1.0-dev).
Branch: `phase-2-personalization` (created on GitHub from the baseline, 13 Dec 2026).
Local working copy: /home/claude/p2 (git, branch phase-2-personalization). Tests: `node --test tests/unit/*.test.mjs`; browser suites in tests/e2e (server on :8765 from repo root).
Publishing: Claude cannot push; each milestone is delivered as a zip of changed files for the owner to upload (one commit per milestone).

## Architecture decisions
- Clinical data lives in a separate clinic-side store (`src/clinical/*`, mock key `bts10:clinicdb`), never in participant device storage. Devices receive only the approved programme (activities, schedule, durations, difficulty limits).
- All clinical logic is pure ES modules (unit-testable in Node): validation, MoCA, CANTAB, profile, allocation, scheduler, programme, duration, adherence, flags.
- Every record: id, pid, ts, appVersion, algorithmVersion, provenance. Append-only; changes create new versions.
- Legacy `alloc-v9-legacy` kept for reproducibility, not used for new programmes.

## Milestones
- [x] 10.2.0-dev clinical assessment infrastructure (local commit 3031d59)
- [x] 10.3.0-dev profiling and allocation (local commit 01cacd5)
- [x] 10.4.0-dev adaptive daily training and 24-week programme
- [x] 10.5.0-dev weekly scheduler and ledger (local commit b4ae1d0)
- [x] 10.6.0-dev patient experience and accessibility audit

## Log
- 13 Dec: branch created; audit of 10.1 complete (working copy identical to 06e5817).
- 13 Dec: 10.2 code complete (clinical store, MoCA/CANTAB entry+validation, local PDF import, 8-step wizard, exports). Snapshot /home/claude/snap102 served on :8767 for regression; logs in /tmp/r102. Local commit made. Next: 10.3 profile.js, allocation (suggest.js), scheduler.js, synthetic patients.
- 13 Dec: 10.2 regression (snap102, :8767): unit 62/62, scenarios 22/22, behaviour 9/9, clinician 5/5, perfect 41/41, zero 41/41, mixed running.
- 13 Dec: 10.3 code complete (catalogue, profile, suggest, scheduler, synthetic A–T, seed, wizard steps 5–6, plan/programme tabs, device programme, legacy zero-weight fix, rest-day home). Local commit. Snapshot /home/claude/snap103 on :8768; logs /tmp/r103. Next: 10.4 programme.js, duration.js, adherence.js, daily prescription, readiness, split sessions, optional practice, patient home, longitudinal dashboard, follow-up, flags, exports, 52-week simulation.
- 13 Dec: 10.3 regression complete except zero/mixed (running on :8768): unit 86/86, clinician 8/8, scenarios 22/22, behaviour 9/9, perfect 41/41. 10.2 mixed finished 41/41.
- 13 Dec: 10.4 code complete: programme.js, daily.js, duration.js, adherence.js, flags.js, programme-device.js, programme-home.js, longitudinal.js (full), simulator in src/dev. Fixed during testing: wrong toCsv import (clinic page failed to load); completed-days always 0 (now ≥ 90 % of planned); simulated duration decisions not visible; overlapping domain chart labels; two test-selector errors. Unit 122/122 in 4 timezones; programme e2e 5/5, clinician 8/8, scenarios 22/22 on the live copy. Docs: ALGORITHMS, DATA_DICTIONARY, BACKEND_CONTRACT, CLINICAL_ASSUMPTIONS_AND_REVIEW, SYNTHETIC_PATIENTS_AND_LOCAL_DEV, CHECKLIST, CHANGELOG. Snapshot /home/claude/snap104 on :8769; full regression logs /tmp/r104. Next: collect results, report, three upload zips.
- 13 Dec: full regression on snap104 complete: unit 122/122, programme 5/5, clinician 8/8 (after identifier-regex test fix), scenarios 22/22, behaviour 9/9, all modes perfect/zero/mixed/Hindi 41/41 each. 10.3 zero/mixed 41/41. REPORT.md written. Ready for upload.
- 14 Dec: 10.5 complete. Weekly scheduler sched-2.0, ledger, adh-2.0, flags-1.1, daily progress. Snapshot regression: unit 148/148 (+4 TZ), programme105 8/8, programme 5/5, clinician 8/8, scenarios 22/22, behaviour 9/9, all modes perfect/zero/mixed/Hindi 41/41. CSVs at 1,000 IDs.
- 15 Dec: 10.6 patient-experience audit. Interfaces (standard/simplified/supported), home restructure, review environment (review.html), 41-mode capture (41/41, 0 errors), patient journey audit before/after (0 page errors; main action visible 80/90 vs 36/54), 10.5 repetition figure corrected. Unit 150/150 ×5 TZ. Snapshot /home/claude/snap106 on :8774; regression logs /tmp/reg106-*.log. Docs in docs/audit/.
