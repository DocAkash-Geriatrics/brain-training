# 10.6 — unresolved issues requiring clinician review

Each issue is labelled by the kind of evidence behind it:

| Label | Meaning |
|---|---|
| **[A]** | Automated verification (measured or tested by script) |
| **[J]** | Developer judgement (not tested with patients) |
| **[U]** | Can only be settled by testing with real older adults and caregivers |

None of these items changes the prescription engine, allocation, adherence or difficulty rules. Each needs a clinical decision before any change is made.

## A. Supported-only activity pool (highest priority)
1. **[A] Pool size and balance.** 15 of the 41 modes are flagged for supported-only participants. Five are memory activities (Remember It) and five are everyday-function activities. The pool has:
   - **no** processing-speed or attention activity
   - **one** working-memory activity (Remember and Follow)
   - **one** visuospatial activity (Matching pictures)
   - **one** executive activity (Kitchen sorting)

   Synthetic patient L (supported-only) had the highest share of identical-day weeks (3.85 %) and of unexplained repeats (2.47 %) in the 10.5 simulation.
2. **[J] Candidates to review for the supported pool:**
   - Sequence Keeper — Tile sequence (lowest level: one tile, with replay)
   - Shape Space — Pattern copy (lowest level: 2 cells on a 3 × 3 grid)
   - Switch and Focus — Fruit or vegetable (single rule at the lowest level)
   - an untimed beginner level of Quick Look — Gentle (does not exist yet)

   Changing a catalogue `supported` flag changes eligibility and therefore allocation, so it needs clinician approval and a scheduling re-test.
3. **[J] Stay Safe needs reading** although it is in the supported pool. Decide whether to require automatic reading aloud in the Supported interface, or to remove it from the pool for participants with limited literacy.

## B. Activities needing redesign, simplification, beginner levels or more stimuli ([J], from the activity review matrix)
4. **Untimed beginner levels:** Quick Look (Gentle, Standard), Sequence Keeper — Same as before?, Word Finder — Category and Letter words.
5. **Redesign:** Switch and Focus — Numbers and letters uses English letters. Add a Devanagari version for Hindi-medium users.
6. **Lower beginner levels:**
   - Remember It — Shopping list starts at 3 items; consider 2.
   - Everyday Tasks — Hisaab: consider picture money (notes and coins) at the lowest level.
7. **Stimulus review, cultural:**
   - Fruit or vegetable includes items whose category is disputed in everyday Indian use (lemon, tomato, cucumber).
   - Face and name uses illustrated faces that look alike.
   - Calendar planning uses no festival or Hindu-calendar examples.
   - Matching pictures has few Indian household object sets.
8. **Answer-method question.** "How would you like to answer?" adds a decision before the first answer in the Remember It modes. Consider skipping it in the Simplified and Supported interfaces, using the clinic's default response method.
9. **Advanced modes to keep out of Simplified/Supported plans:** Card sort — find the rule, Odd one out (mirror), Quick Look — Tricky, Backwards numbers.

## C. Interface options
10. **[J] Suggestion rule for the interface option.** It uses only support needs: independence, supervision, device familiarity, caregiver assistance, supported-only. The thresholds (e.g. "some help" → Simplified) are a developer proposal.
11. **[U] Is "one primary action at a time" enough for participants with moderate impairment?** Simplified and Supported reduce on-screen words and choices on the home screen by about half (see the audit metrics). Whether that changes successful use can only be shown with real users.
12. **[J] Combined check-in.** In Simplified and Supported the two between-block dialogs are combined into one. Its "This is too hard" option exists only in Simplified; in Supported, making it easier is through Help ("Try an easier level") or the automatic struggle offer.
13. **[J] Level indicator.** "Level n of N" is hidden in Simplified and Supported (kept for assistive technology and data). Decide whether some participants find it motivating.

## D. Language and culture
14. **[J] Hindi changes in 10.6 need native-speaker review:**
    - "शाबाश" → "बहुत बढ़िया" (शाबाश can sound patronising to elders)
    - "वैकल्पिक" → "अपनी पसंद से / मन हो तो"
    - "छोटा सत्र" → "आज थोड़ा कम समय"
    - "प्रतिभागी" → "उन्हें"
15. **[J] "गतिविधि" (activity)** appears 46 times. It is formal but widely understood. Decide whether "अभ्यास" or "खेल" suits older adults better. ("खेल" may feel childish.)
16. **[U] Hindi number pronunciation** by the device voice (Sequence Keeper — listen) varies by device and voice engine.
17. **[J] Mixed Hindi/English terms** that are kept because they are common in Indian usage: PIN, KYC, Enter, ऐप, डिवाइस, सेटिंग.

## E. Screens and layout
18. **[A] Consent screen.** "I agree" is below the fold at 390 px (page about 2 screens long). This is intentional, so that the text is scrolled before agreeing. Decide whether a short summary with "Read the full consent" is preferable.
19. **[A] Readiness question at 320 px with enlarged text.** The first answer may still be just below the fold on very small screens. See the audit metrics for the final measurements.
20. **[A] Standard home screen** shows about 115–120 words in the in-progress state. Simplified shows about 50 and Supported about 65–80 (including the helper guidance).
21. **[J] The clinician plan editor's "Week 1 preview"** still uses the legacy weekly scheduler (`sched-1.0`). The schedule the participant actually receives comes from `sched-2.0`, so the preview can differ from the real week. This is clinician-facing; it is not changed here because the scheduling engine is frozen in this phase.
22. **[J] The welcome screen shows a "clinician view" link** to every user. Decide whether it should appear only in clinic builds.

## F. Needs real-user testing ([U])
23. Whether participants understand the difference between "This activity: about 4 minutes" and "Today's whole plan".
24. Whether caregivers follow the helper guidance text and let the participant answer.
25. Comprehension of the instructions for each activity in Hindi and English, especially the abstract tasks (Same as before?, Card sort, Backwards numbers).
26. Fatigue and frustration patterns during real sessions, including how often the combined check-in is used.
27. Readability on low-cost Android phones (screen brightness, font rendering, touch accuracy). The automated checks ran in desktop Chromium.
