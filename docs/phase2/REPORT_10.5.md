# Version 10.5.0-dev — report

**Branch:** `phase-2-personalization`, built on 10.1 (`06e5817`) plus 10.2–10.4.

**Not modified:** production `main` (`774e509`), GitHub Pages and the production spreadsheet. All data is synthetic, and no clinical validation is claimed.

## Deliverables
| # | Deliverable | Where |
|---|---|---|
| 1 | Complete 10.5 source code | repository (`src/`) |
| 2 | Complete self-contained repository ZIP | `BTS-10.5.0-dev-complete.zip`: every file, including unchanged ones; no node_modules, credentials, real reports or patient data |
| 3 | Commit hash | local commit (see the delivery message); not pushed, because this environment cannot push. The ZIP is the authoritative deliverable |
| 4 | Changelog | `CHANGELOG.md` (10.5.0-dev) |
| 5 | Root-cause analysis | `docs/phase2/ROOT_CAUSE_10.5.md` |
| 6 | Updated algorithm specification | `docs/phase2/ALGORITHMS.md` §4, §6, §8, §9 |
| 7 | Updated data dictionary | `docs/phase2/DATA_DICTIONARY.md` §7 |
| 8 | Unit-test results | `docs/test-results/v10.5/unit.txt`, `unit-tz.txt` |
| 9 | Browser-test results | `docs/test-results/v10.5/*.log` |
| 10 | Weekly allocation simulation CSV | `docs/test-results/v10.5/weekly-allocation-simulation.csv` |
| 11 | Duration conservation simulation CSV | `docs/test-results/v10.5/duration-conservation-simulation.csv` |
| 12 | Sample 24-week schedules | `docs/test-results/v10.5/schedules/patient-A…T-24-weeks.csv` |
| 13 | Screenshots of the daily progress screen | `docs/test-results/v10.5/screenshots/` |
| 14 | Remaining technical limitations | `docs/phase2/CLINICAL_ASSUMPTIONS_AND_REVIEW.md` §D |
| 15 | Outstanding clinical validation requirements | `docs/phase2/CLINICAL_ASSUMPTIONS_AND_REVIEW.md` §E |

Also: `docs/phase2/CHECKLIST_10.5.md`, the 52-week synthetic metrics CSV, and the updated `BACKEND_CONTRACT.md`.

## Key results
| Reviewer finding (10.4) | 10.5 result |
|---|---|
| 988/988 weeks with identical daily sequences | 0 % identical weeks in every profile with enough activities (1,000 IDs × 30 duration/frequency combinations; 18 of 19 active synthetic patients over 52 weeks). The exceptions are unavoidable and labelled: P (one activity, 100 %) and L (supported-only, 3.9 %) |
| 10 min/day: 33/33/0/33 %; 15 min/day: 50/25/0/25 % | 10 min: 40.3 / 25.0 / 15.3 / 19.4 %; 15 min: 40.1 / 25.0 / 15.1 / 19.8 % (1,000 IDs, 4 weeks, 6 days a week). All 30 combinations lie within the block-granularity bound (largest deviation 3.3 points at 5 min × 3 days, where the bound is 4.2). No eligible category goes without exposure in any 4-week window |
| 2,044 of 5,396 days with time discrepancies | 0 of 300,000 day checks, including tired, 3-, 5- and 10-minute revisions. 0 learning/retrieval errors in 136,642 split days |
| Missing engagement flag for S | Two completed windows; S flagged on all 14 tested reference dates; 39.9 / 40 / 40.1 % boundary verified |
| 60-day back-fill limit | Absences of 7–365 days are reconstructed exactly once per day under the version then in force, including after pauses, revisions, storage loss and device migration |
| Adherence | Original formula unchanged; independent recomputation shows 0 errors (20 patients × 52 weeks) |

## Test results (all executed on a frozen copy)
| Suite | Result |
|---|---|
| Unit (Node) | 148/148, and 148/148 in each of America/Los_Angeles, Asia/Kolkata, Pacific/Kiritimati and Europe/London |
| 10.5 browser (`programme105.mjs`) | 8/8 |
| 10.4 programme browser (`programme.mjs`) | 5/5 |
| Clinician workflow (`clinician.mjs`) | 8/8 |
| Participant scenarios | 22/22 |
| 10.1 behaviour | 9/9 |
| All 41 modes: perfect / zero / mixed | 41/41 / 41/41 / 41/41 |
| All 41 modes in Hindi | 41/41 |

## Defects found and fixed during 10.5 testing
1. The week-plan cache key identified a segment only by its version numbers, so timelines with equal versions but different content could share a cached plan. The key now includes a content digest.
2. A sub-minute remainder after a shortened session could be added to the learning part of a learning/retrieval pair. It now goes to another block, or the activity runs unsplit.
3. The carry-over cap (240 s) was smaller than a 300 s block, so residuals for 5-minute days could never be repaid. The cap is now the largest block.
4. Variety treated the calendar day before as "yesterday", so Mon/Wed/Fri schedules repeated Monday's activities on Wednesday. It now uses the previous training day.
5. Identical-day detection ran before the day's structure was applied. It now checks the final order.
6. An edit script corrupted `ALGORITHMS.md`. It was restored from git and redone.
