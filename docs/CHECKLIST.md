# Implementation checklist — version 10.1 (13 December 2026)

Columns: **Impl** implemented in code · **Unit** covered by unit tests · **Browser** exercised in automated Chromium tests · **Behav** recorded numbers/levels asserted (not just "summary reached") · **Clinician** clinical review · **Users** human usability testing · **Science** scientific validation.
✅ done · ⏳ pending · — not applicable. Nothing in this table is clinically or scientifically validated.

| Area | Impl | Unit | Browser | Behav | Clinician | Users | Science |
|---|---|---|---|---|---|---|---|
| Single difficulty-transition function, priority order | ✅ | ✅ | ✅ | ✅ | ⏳ | ⏳ | ⏳ |
| "Too difficult" lowers one step; never overwritten (audit reproduction) | ✅ | ✅ | ✅ | ✅ | ⏳ | ⏳ | — |
| Alternatives at the easiest level | ✅ | ✅ | ⏳ not yet exercised in the browser | ⏳ | ⏳ | ⏳ | — |
| Tired / break / help never raise the level | ✅ | ✅ | ✅ | ✅ | ⏳ | ⏳ | — |
| Clinician lowest/highest levels | ✅ | ✅ | ⏳ editor not browser-tested | ⏳ | ⏳ | — | — |
| One level_change per change; displayed = recorded = next level | ✅ | ✅ | ✅ | ✅ (all 41 modes) | — | — | — |
| Next-session level respects participant requests | ✅ | — | ✅ | ✅ | ⏳ | — | — |
| Eligible-trial numerator/denominator, exclusion reasons | ✅ | ✅ | ✅ | ✅ (all 41 modes) | ⏳ | — | ⏳ |
| Insufficient data never increases | ✅ | ✅ | ✅ | ✅ | — | — | — |
| Per-trial chance correction (CHANCE_CORRECTION.md) | ✅ | ✅ | ✅ | ✅ Quick Look | ⏳ | — | ⏳ |
| Task-specific instructions and demos; new-rule demos | ✅ | ✅ rules present | ✅ | ✅ Quick Look | ⏳ | ⏳ | — |
| Mid-block easier request ends the block | ✅ | ✅ | ✅ | ✅ | — | ⏳ | — |
| Comprehension status; practice-only interpretation | ✅ | ✅ | ✅ | ✅ | ⏳ | ⏳ | ⏳ |
| Caregiver-assisted responses distinguishable | ✅ | ✅ | ✅ | ✅ | ⏳ | ⏳ | — |
| Microphone denied/unavailable → self-check | ✅ | — | ✅ | ✅ | — | ⏳ | — |
| Prospective-memory item ordering (found in 10.1) | ✅ | — | ✅ | ✅ | — | — | — |
| Self-counted fluency excluded from difficulty (found in 10.1) | ✅ | ✅ | ✅ | ✅ | ⏳ | — | — |
| v10.0 features (onboarding, accounts, home, 8 activities, clinician view, sync, migration, accessibility checks) | ✅ | partly | ✅ | partly | ⏳ | ⏳ | — |
| Hindi text (941+ pairs) | ✅ | — | ✅ renders | — | ⏳ native review | ⏳ | — |
| MoCA–CANTAB allocation | unchanged v9 | ✅ | ✅ | — | ⏳ | — | ⏳ Phase 2 |
| Production deployment, v10 Apps Script on a new sheet | ⏳ | — | — | — | — | — | — |

Test results for this version: see `docs/test-results/v10.1/`.
