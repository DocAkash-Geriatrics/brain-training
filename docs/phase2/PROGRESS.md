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
- [ ] 10.2.0-dev clinical assessment infrastructure
- [ ] 10.3.0-dev profiling and allocation
- [ ] 10.4.0-dev adaptive daily training and 24-week programme

## Log
- 13 Dec: branch created; audit of 10.1 complete (working copy identical to 06e5817).
- 13 Dec: 10.2 code complete (clinical store, MoCA/CANTAB entry+validation, local PDF import, 8-step wizard, exports). Snapshot /home/claude/snap102 served on :8767 for regression; logs in /tmp/r102. Local commit made. Next: 10.3 profile.js, allocation (suggest.js), scheduler.js, synthetic patients.
