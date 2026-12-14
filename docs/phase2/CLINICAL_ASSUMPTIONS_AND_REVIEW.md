# Clinical assumptions, known limitations and items for clinician review (Phase 2)

Brain Training Studio is a cognitive-exercise tool. It does **not** diagnose, classify, predict or treat. Phase 2 adds personalisation rules that are **provisional research parameters**. They are not validated prescriptions, and they need clinical, usability and scientific evaluation before any clinical use.

## A. Assumptions built into the software (each needs clinician review)
1. **A MoCA section score below its maximum** is treated as a *review candidate* for the linked domain, not as an impairment. A single lost point is weak evidence. The clinician must confirm each priority.
2. **MoCA–domain linkages** (e.g. delayed recall → episodic memory; trails/cube/clock → executive/visuospatial; digits/letters/serial 7s → attention/working memory) are face-valid simplifications. MoCA sections are not process-pure.
3. **CANTAB classes** use boundaries 5 / 25 / 45 / 55 / 80 percentile. These are the boundaries of the centre's report format as entered, and the convention for values exactly on a boundary is unknown, so such values are flagged.
4. **Concern classes** (Very Poor, Poor, Below Average) are treated as domain concerns for *exercise selection only*.
5. **Combined evidence:** no worse-of rule and no averaging. Disagreement is shown as "discordant" for the clinician to interpret.
6. **Budget 40 / 25 / 15 / 20** (primary / secondary / maintenance / functional) is an engineering default, not evidence-based.
7. **Starting-duration templates** (§20) are suggestions based on category and support needs and are confirmed per participant. They are never assigned from a MoCA total, CANTAB percentile or diagnosis alone.
8. **Duration thresholds:** at least 4 observed days; ≥ 80 % completion to consider an increase; < 60 % for barrier review; 3 days of fatigue or frustration; +2–5 minutes, not in consecutive weeks; clinician approval above +5 or above initial + 10. All are provisional.
9. A **completed training day** is ≥ 90 % of planned minutes (reporting only).
10. **Delayed-retrieval interval categories** (≤ 30 min, ≤ 4 h, same day, next day or later) are recorded, not interpreted. Incomparable intervals are kept apart.
11. **Review-flag thresholds** (e.g. adherence < 40 % for two weeks) are workflow prompts, not clinical signals.
12. **Phase content emphasis** (familiar activities first, functional emphasis in weeks 19–24) is a design choice.

## B. Known limitations
- No validation study has been done. Practice gains on games are not evidence of cognitive or functional improvement, and the dashboard says so.
- The MoCA and CANTAB entry formats depend on correct manual entry and verification. PDF extraction has been tested only on synthetic PDFs built to resemble one centre's layout. Other layouts will need manual entry.
- Fatigue and frustration rely on self-report. Fatigue is not inferred from slow responses.
- Adherence uses device-recorded active minutes. If the device is off or offline for a long time, prescriptions are back-filled for at most 60 days.
- Synthetic engagement patterns (patients A–T) are illustrative and are not derived from real data.
- The device decides duration changes locally with the participant's agreement and reports them. Larger changes wait for the clinician. If the device is lost, its local duration history is lost too, though events already sent remain.
- Split sessions follow the block order. The home screen offers the next unfinished block; it does not show separate session buttons.
- The production backend (Apps Script) has not been extended for Phase 2. Everything runs on the development mock (see BACKEND_CONTRACT.md).
- Accessibility has been checked with automated browser runs at 390 px and 1280 px in English and Hindi only, not with older users.
- No regulatory or data-protection compliance is claimed; independent review is required.

## C. Items for clinician review before any pilot
1. Approve or edit the MoCA and CANTAB → domain linkage tables (`src/clinical/catalogue.js`).
2. Confirm the CANTAB report format and boundary convention used by the centre.
3. Review the starting-duration templates and the duration rules A–H.
4. Review the activity catalogue's domain tags (41 activity units).
5. Review the Hindi wording of the readiness check, home screen and duration question with native speakers and older adults.
6. Decide the review-flag thresholds and who acts on them.
7. Decide the checkpoint schedule and which assessments are repeated at weeks 12 and 24.
8. Ethics: consent wording for longitudinal research use; withdrawal and deletion.
9. Decide whether the participant-facing duration question ("Would you like to try about N minutes a day?") is acceptable, or whether every change should go through the clinician.

## D. 10.5 — remaining technical limitations
- **Block granularity.** Blocks are about 4 minutes and indivisible, so short programmes (e.g. 5 min × 3 days = 12 blocks in 4 weeks) cannot match 40/25/15/20 exactly. The best possible deviation (half a block's share, up to about 4 points) is disclosed in the allocation monitor and carried forward rather than hidden.
- **Small activity sets** repeat by necessity: a single eligible activity, functional-only programmes, supported-only participants (synthetic L). Such repeats and identical days are labelled `limited_eligible_activities`.
- **Weekly plans are reconstructed, not stored.** They are deterministic from the versioned timeline, and the device's ledger events record what was actually prescribed. Changing the algorithm version would change reconstructions of unrecorded days, so algorithm versions must never be edited in place.
- **Pauses recorded retrospectively** apply to the dates they cover, including unrecorded past days (recorded as paused).
- **Device-local same-day choices** (readiness, shorter session) are lost with local storage. They remain in events already sent; adherence keeps the planned denominator.
- **Simultaneous use of two devices** on the same day is merged by event id but not reconciled; the counter on each device shows only that device's activity.
- **Development mock only.** Device history on lookup, event de-duplication and the reference date run in the development mock. See BACKEND_CONTRACT.md, "10.5 — capabilities that require a future production backend".
- **Offline testing** covers the browser's offline mode with the in-page mock server. Real network failures (timeouts, partial delivery) need testing against the production server.
- **Screen widths** 320–1280 px were tested for horizontal overflow and basic layout. Accessibility with assistive technology and with older users has not been evaluated.

## E. Outstanding clinical validation requirements
No part of the system is clinically validated. Before any clinical or research use with patients, the following are needed:
1. **Expert review** of the domain linkages (MoCA sections and CANTAB measures to domains), the strength hypotheses and the activity catalogue's domain tags.
2. **Justification or replacement** of the provisional parameters: allocation 40/25/15/20; starting-duration templates; duration rules A–H thresholds; the 90 % completed-day rule; the 40 % and 30-point engagement thresholds; the 4-observed-day minimum; the learning/retrieval split rule and interval categories.
3. **Usability testing** with older adults (SCI/SCD, MCI and mild dementia, with and without caregivers) in English and Hindi, including the readiness check, progress counter, split sessions and the duration question.
4. **Feasibility study** of adherence, tolerance and fatigue under the 24-week schedule, with predefined criteria for changing frequency or duration.
5. **Psychometric work** before any game-performance measure is used as an outcome: reliability, practice effects, alternate forms, and floor and ceiling effects.
6. **Ethics approval and consent** covering longitudinal data use, the participant-facing duration question, withdrawal and deletion.
7. **Independent security, privacy and regulatory review** of the production backend before real patient data is used.
