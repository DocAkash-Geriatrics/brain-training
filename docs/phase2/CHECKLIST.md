# Phase 2 implementation checklist

Status per specification section. ✅ implemented and tested · 🟡 implemented, partially tested · ⏳ not yet · ⚠ deviation (see note). Clinical, usability and scientific validation are pending for everything.

| § | Requirement | Release | Status | Evidence / notes |
|---|---|---|---|---|
| 1 | Background: 4 personalization dimensions; 24 weeks + maintenance; provisional rules; no diagnostic claims | 10.2–10.4 | ⏳ | |
| 2 | Branch phase-2-personalization; 3 releases; separate commits; checklist; no main/Pages/production sheet; synthetic only | all | ⏳ | |
| 3 | Clinician-entered categories; diagnosis/aetiology/severity/function/supervision separate; never inferred; supported-only restriction | 10.2 | ⏳ | |
| 4 | Four pathways A MoCA-only (default), B CANTAB-only, C both, D general/function; missing stays missing; add results later; provenance | 10.2/10.3 | ⏳ | |
| 5 | Clinician dashboard sections; separate from participant UI; 8-step new-participant workflow; optional assessments | 10.2 | ⏳ | |
| 6 | Clinical profile fields; optional CDR/Lawton/Katz/GDS/CFS/caregiver burden; no cutoffs; 8 programme statuses | 10.2 | ⏳ | |
| 7 | MoCA 8.1 EN/HI/other; levels A/B/C; education adjustment once; partial assessment message; MIS rules | 10.2 | ⏳ | |
| 8 | CANTAB 5 measures; all stored fields; percentile direction & ranges preserved; configurable report boundaries; review prompts | 10.2 | ⏳ | |
| 9 | CANTAB PDF local import; no identifiers kept; no third-party services; verification table; reset per report; manual fallback; synthetic fixtures | 10.2 | ⏳ | |
| 10 | Central validation (UI + data); 7 value statuses; longitudinal dated entries; baseline never overwritten | 10.2 | ⏳ | |
| 11 | New versioned transparent rule engine; legacy kept but not default; no global score; no 1−score/max; no worse-of | 10.3 | ⏳ | |
| 12 | 10 domains with evidence fields and 10 descriptive statuses | 10.3 | ⏳ | |
| 13 | MoCA-only linkages; MIS cue responsiveness → strategy; subsection < max = review candidate only; total-only general plan | 10.3 | ⏳ | |
| 14 | CANTAB-only linkages; unmeasured ≠ normal; no double-counting MTS/SWM; sensory/motor prompt when speed+attention low | 10.3 | ⏳ | |
| 15 | Combined evidence matrix cases 1–6; no averaging/worse-of; date-gap flag; clinician resolution | 10.3 | ⏳ | |
| 16 | Strength-based hypotheses with reasons | 10.3 | ⏳ | |
| 17 | Clinician priorities (7 levels); preferences, exclusions, time pressure, difficulty min/max/start, caregiver, response methods; approval; history | 10.3 | ⏳ | |
| 18 | Weekly scheduling engine 40/25/15/20 configurable; redistribution; one budget category per block; zero-weight defect fixed; NO_ELIGIBLE_ACTIVITY | 10.3 | ⏳ | |
| 19 | Daily availability; 24 weeks, 6 days/week default; configurable frequency/days/minutes/splits/rest/start/maintenance; pause/withdraw; no reset at week 24 | 10.4 | ⏳ | |
| 20 | Editable duration templates per category; clinician approval; never auto-assigned from scores | 10.4 | ⏳ | |
| 21 | Seven programme phases; calendar never forces harder/longer | 10.4 | ⏳ | |
| 22 | Light / standard / extended day types; ceiling respected; shorter choice without negative feedback | 10.4 | ⏳ | |
| 23 | Short blocks with rests; session coordinator for learning→delayed retrieval; safe stopping points | 10.4 | ⏳ | |
| 24 | Daily readiness check (EN/HI); in-session check-ins; 10.1 overrides preserved; no fatigue inference from speed | 10.4 | ⏳ | |
| 25 | Separate duration engine rules A–H; participant agreement; clinician limits; logged | 10.4 | ⏳ | |
| 26 | Split sessions; cumulative daily counter; resumption; actual retrieval intervals | 10.4 | ⏳ | |
| 27 | Prescribed vs optional free practice; adherence never > 100 % | 10.4 | ⏳ | |
| 28 | Weekly scheduling and adherence formulas; N/A when nothing prescribed; historical denominators frozen; local dates | 10.4 | ⏳ | |
| 29 | Simple patient home (week N, today's activity, shorter session, completion message, no guilt) | 10.4 | ⏳ | |
| 30 | Clinician longitudinal dashboard with 8 charts; no composite score; game vs assessed cognition distinguished | 10.4 | ⏳ | |
| 31 | Follow-up checkpoints baseline/2/6/12/18/24/maintenance; any pathway; version comparability warnings | 10.4 | ⏳ | |
| 32 | Clinical review flags (workflow only) | 10.4 | ⏳ | |
| 33 | Versioned longitudinal data structures; provenance; CSV/JSON exports; data dictionary; clinical vs device separation | 10.2–10.4 | ⏳ | |
| 34 | Synthetic patients A–T | 10.3/10.4 | ⏳ | |
| 35 | Tests: assessment, allocation, duration, longitudinal 52-week with injectable clock, offline/duplicates, day boundary/timezone, EN/HI browser, sizes | 10.2–10.4 | ⏳ | |
| 36 | Deliverables per release + final comprehensive report | all | ⏳ | |
| 37 | Execution: audit, branch, checklist, sequential releases, progress documentation | all | ⏳ | |
