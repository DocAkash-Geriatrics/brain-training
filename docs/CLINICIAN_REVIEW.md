# Items for clinical review before real participants

Please mark each item **Approve / Change / Reject** with a note.

## Safety and ethics
1. Consent and privacy wording (onboarding step 4) — plain-language summary of what is stored, where, who sees it and how to ask for deletion. Needs review against the clinic's consent process and the DPDP Act/Rules.
2. Medicine Box banner and fictional tablets — confirm wording in both languages.
3. Stay Safe scenarios (8) — confirm the advice, especially the reference to the national cyber-crime helpline (number deliberately not shown in-game; consider adding the official number after verification).
4. Help page: "In an emergency call 112" — confirm.
5. Whether a "family member helps me" setting should be encouraged for supported-tier participants.

## Allocation and difficulty
6. v9 allocation mapping (VALIDATION_ASSUMPTIONS.md) — MoCA section → domain contributions and CANTAB percentile bands.
7. Starting tier per code (supported / standard / advanced) and use of clinician level overrides.
8. Difficulty rules 80 / 60 %, three-miss help offer, block sizes (8–12 trials) and two blocks per activity.
9. Default schedule 5 days × 15 minutes; synthetic codes use 10 or 15 minutes.

## Content
10. Hindi translations — all 941 pairs in `docs/translations.csv` need native review (status "NEEDS NATIVE REVIEW"). Two strings are deliberately English-only (English-letter variant notices).
11. Category lexicons for verified words (fruits, vegetables, animals, birds, sweets, spices, kitchen, clothing, cities) — regional completeness.
12. Names, faces and jobs in Remember It — cultural fit and respectfulness.
13. Spaced-retrieval facts and Daily Anchors goal bank (includes "use the weekly pill organiser as advised by your doctor").
14. Memory tips (4 lessons) in Daily Anchors.

## Data
15. Which derived metrics the clinic wants to see first; whether reaction-time measures should be hidden by default.
16. Retention period and deletion process for server-side records.
