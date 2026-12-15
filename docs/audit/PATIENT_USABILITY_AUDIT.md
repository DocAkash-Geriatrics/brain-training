# Patient usability and cognitive accessibility audit — Brain Training Studio 10.6.0-dev

**Scope.** All patient-facing screens and all 41 activity modes, reviewed for older Indian adults with subjective or mild cognitive impairment, in English and Hindi.

**Baseline.** 10.5 (`b4ae1d0`, tag `v10.5.0-dev-baseline`) is frozen. The prescription engine, allocation, adherence formulas and adaptive difficulty rules were not changed.

**Status.** This is a development audit. It is not clinical validation, and no claim of efficacy or regulatory compliance is made.

## How to read the evidence labels

| Label | Meaning |
|---|---|
| **[Automated]** | Measured by a script in Chromium (Playwright 1.49) with synthetic data. Every figure here comes from a run in this phase. |
| **[Developer judgement]** | A reasoned design decision by the developer. Not tested with patients or caregivers. |
| **[Requires real-user testing]** | Cannot be settled without observing older adults and caregivers using the app. |

Measurement method, from `tests/e2e/metrics.mjs`:
- **Primary action visible:** the main button (Start, Continue, the first answer, or the dialog's first choice) lies fully inside the first screen without scrolling.
- **Page height ratio:** page height divided by screen height.
- **Words:** words of visible text.
- **Choices:** visible buttons and links.
- **Smallest target:** the smallest button or link, in CSS pixels.

Measurements were taken for every screen in both builds (10.5 on port 8772, 10.6 on port 8766), using the same synthetic journey (`tests/e2e/patient-audit.mjs`):
- widths 320, 360, 390, 430, 768 and 1280 px, at normal (1×) and enlarged (1.5×) text
- Simplified and Supported at 320 and 390 px

The raw results are in `patient-screen-metrics.csv`. Per-activity figures are in `activity-layout-metrics.csv`.

---

## 1. Summary of results

| Measure | 10.5 | 10.6 | Evidence |
|---|---|---|---|
| Main action visible without scrolling, all measured screens | 36 of 54 (67 %) | 80 of 90 (89 %) | [Automated] |
| Home: Continue visible after the day has started, 390 px, normal text | No | Yes | [Automated] |
| Home: Start/Continue visible at 1.5× text, 360–430 px (plan and in-progress states) | 0 of 6 | 6 of 6 (pinned to the foot of the screen) | [Automated] |
| Activity instructions: Start visible, all 41 modes × 6 widths × 2 text sizes | not measured | 186 of 186 | [Automated] |
| Horizontal overflow, any screen or activity | 0 | 0 | [Automated] |
| Smallest touch target on patient screens | 21 px (language screen link) | 47 px; 56 px on all main controls; 64–72 px in Supported | [Automated] |
| Text elements below 16 px | 6 (progress chart labels) | 0 | [Automated] |
| Page errors during the whole journey | 0 | 0 | [Automated] |
| Words on the home screen, 390 px, plan not started | 104 | Standard 120, Simplified 45, Supported 65 | [Automated] |
| Words on the home screen, 390 px, day in progress | 112 | Standard 115, Simplified 43, Supported 69 | [Automated] |
| Completion message that said "minutes remaining" after all activities were finished | present | fixed | [Automated], by test `interface106` |

**Where the main action is still below the first screen** [Automated]:
- **Consent screen (all widths):** "I agree" comes after the consent text, which must be read first. This is deliberate [Developer judgement]; see the unresolved issues.
- **320 px with 1.5× text** (readiness, plan not started, in progress, in every interface): the greeting and header fill most of a 320 × 568 screen. Start is about one short scroll down. This is the smallest supported screen and the largest text setting.

The Standard home screen has a few more words than in 10.5 because each activity's length and the day's total are now labelled separately (Part 1). Simplified and Supported reduce the word count by 40–60 %.

---

## 2. Screen-by-screen findings and changes

### 2.1 Welcome and registration (language → code → name)
- **[Automated]** Every step fits one screen at 390 px. The code error message appears without scrolling.
- **[Automated]** The "Clinicians: clinician view" link measured 21 px tall. It is now at least 44 px (47 px measured).
- **[Developer judgement]** That clinician link is visible to patients. It is kept for this development build and listed for clinician review.
- **[Requires real-user testing]** Whether participants can type the clinic code without help.

### 2.2 Consent
- **[Automated]** The page is about 2 screens long at 390 px, in both builds.
- **[Developer judgement]** "I agree" is kept after the text on purpose.
- **[Requires real-user testing]** Whether a short summary with "Read the full consent" would be better understood. This is a clinical/ethics decision, so it is listed for review.

### 2.3 Language selection and accessibility preferences
- **[Automated]** Settings now has "How the screens look" (Standard, Simplified, Supported). Each change is recorded as an `interface_changed` event (test `interface106` #2).
- **[Developer judgement]** The text-size, contrast, voice and large-button settings are unchanged from 10.5. Supported automatically uses 72 px targets.

### 2.4 Home screen
**[Automated]** The main action is now first: greeting → **next activity card**, which holds:
- the activity name
- "This activity: about N minutes"
- the Start/Continue button
- Come back later (once the day has started)

After that card come:
- **today's plan** ("Today's whole plan — About N minutes today", or progress such as "5 of 15 minutes completed today. 10 minutes remaining.")
- the activity list (Standard; folded away in Simplified; absent in Supported)
- the week view (Standard only)
- the offline note, when offline
- navigation

**[Automated]** Changes made after the measurements showed they were needed:
- **Progress card moved below the next-activity card.** With the day under way, Continue was below the fold at 390 px in 10.5 and in the first 10.6 build.
- **Redundant question removed.** "Would you like to continue or come back later?" repeated what the two buttons already say.
- **Start/Continue is sticky** within its card at enlarged text.

**[Developer judgement]**
- Units are always explicit ("minutes", "of 15 minutes").
- An activity's length is never shown next to the day's remaining total without a label.
- The date moved into the header (Standard only, hidden below 400 px).

**Interface differences:**

| | Standard | Simplified | Supported |
|---|---|---|---|
| Navigation | 4 buttons | Help + "More options" | Help + "More options (for the helper)" |
| Today's activity list | shown | folded ("See today's activities") | not shown |
| Week view | shown | — | — |
| "I would like a shorter session" | shown | shown | via the helper / clinician |
| Helper guidance | — | — | after the Start button |

### 2.5 Daily readiness
- **[Automated]** The first answer is visible at every width except 320 px with 1.5× text.
- **[Developer judgement]** "Make it easier today" is offered only in Standard, to reduce simultaneous choices. Easier levels stay available through Help and the automatic struggle offer.

### 2.6 Instructions, demonstration and guided practice
- **[Automated]** Start/"Watch an example" is visible for all 41 modes at all six widths and both text sizes (186 of 186). Illustrations shrink to at most 88 px on phones, the header is compact, and the Next button is pinned to the foot of the screen.
- **[Automated]** Supported adds:
  - a helper note ("…Let them choose the answers.")
  - one extra guided practice trial

  Comprehension is still checked up to 3 times before scored items, as in 10.5.
- **[Automated]** The activity header shows "This activity: about N minutes" when the activity is part of today's prescribed plan.

### 2.7 Active gameplay
**[Automated]** No horizontal overflow and no target under 44 px in any of the 41 modes at 320–1280 px.

**[Automated]** In 17 of 186 scored-screen measurements, the last answer choice (or "Undo"/"Done") is below the first screen. Every case is listed in `activity-layout-metrics.csv`. Affected modes:
- Remember and Follow, at 1.5× text (360–430 px), plus 320 px at both sizes
- Stay Safe (long scenario text)
- Tile sequence, Pattern copy and Rotation, at 320 px
- Arrows and Quick Look — Tricky, at 320 px with 1.5× text

These need scrolling to reach the remaining answers. They are listed for redesign review rather than changed, because changing the grids would change task difficulty.

**[Developer judgement]** Home is removed from the header in Simplified and Supported, and Repeat is removed in Supported, to avoid accidental exits. "Level n of N" is hidden visually in Simplified and Supported; it stays available to screen readers and in the data.

### 2.8 Breaks and fatigue
- **[Automated]** In Standard the two between-block questions are unchanged.
- **[Automated]** In Simplified and Supported they are combined into one check-in, "How is it going?" (test `interface106` #5). Its options are:
  - Continue
  - I am a little tired — short rest
  - This is too hard (Simplified only)
  - Finish for today
  - I do not feel well

  The recorded values are the same as in Standard (`tired` → break, `too_difficult`), so the adherence and difficulty rules receive identical inputs.

### 2.9 Session completion
- **[Automated]** **A real fault in 10.5 was fixed.** When the blocks finished faster than planned, the completion screen said "completed" and "10 minutes remaining" at once. It now says "All of today's activities are done. You practised for about N minutes."
- **[Automated]** After a prescribed activity there is one button, "Back to today's plan". Free practice keeps "Go to Home" and "Choose another activity".

### 2.10 Daily and weekly progress
- **[Automated]** The progress chart's day labels are now 16 px (they were 10 px).
- **[Developer judgement]** Progress is always expressed in minutes, with explicit units, never as an unexplained percentage.

### 2.11 Caregiver assistance
- **[Automated]** In Supported, helper guidance appears on readiness, home and instructions: "For the helper: please sit with {name}. Read the instructions aloud and let {name} choose the answers…".
- **[Requires real-user testing]** Whether caregivers follow it.

### 2.12 Returning after an absence
- **[Automated]** After 7 days or more, a "Welcome back" card appears. It never mentions missed days. The scheduling engine already handles the return; it was not changed.

### 2.13 Offline and error states
- **[Automated]** When offline, readiness, home and completion show "Your progress is saved on this device and will be sent when you are online."
- **[Automated]** No technical error text reached the patient screens during the journey (0 page errors in both builds).

---

## 3. Interface options (Part 2)

| | Standard | Simplified | Supported |
|---|---|---|---|
| Intended for | independent users | users who benefit from less information and fewer choices | users who practise with a helper |
| Who sets it | clinician (wizard), adjustable in Settings | same | same |
| Main changes | — | folded lists, "More options", combined check-in, no level label | one main action at a time, helper guidance, extra guided trial, 72 px targets, minimal navigation |

**Effective option.** The device's own choice wins; otherwise the clinic plan's choice; otherwise Standard.

**Suggestion in the clinician wizard.** It uses support needs only:
- Supported ← supported-only, substantial help/dependent, or direct supervision
- Simplified ← some help, supervision present, low familiarity, or caregiver assistance

**[Automated]** A unit test confirms that MoCA scores, CANTAB results and diagnoses cannot change the suggestion. The wizard says so beside the selector.

**[Developer judgement]** These thresholds are a proposal for clinician review.

---

## 4. Activity review (Part 3)

The full matrix is `ACTIVITY_REVIEW_MATRIX.csv`: 41 rows, 30 columns, each column marked **[auto]** (extracted from code) or **[judgement]**. A capture was made of every mode at every listed stage in the review environment (41 of 41 completed, 0 errors).

### Suitability by interface [Developer judgement]

| Interface | Suitable | Suitable with a helper | Not recommended yet |
|---|---|---|---|
| Standard | 41 | – | – |
| Simplified | 27 | 10 | 4 |
| Supported | 14 | 13 | 14 |

### Modes needing work [Developer judgement]

| What is needed | Modes |
|---|---|
| Untimed beginner level | Quick Look Gentle and Standard (m1:gentle, m1:standard), Same as before? (m3:nback), Category words (m6:category), Letter words (m6:letter) |
| Lower beginner level | Shopping list, 2 items (m2:shopping); Hisaab with picture money (m8:hisaab) |
| Redesign | Numbers and letters, Devanagari version (m4:numlet) |
| Simplification | Names: skip the answer-method choice (m2:names); Stay Safe: read aloud, more scenarios (m8:staysafe) |
| Stimulus variations or review | Places, Matching, Sorting, Calendar, Face–name (more distinct faces), Fruit or vegetable (ambiguous items), Household |
| Review for the Supported pool | Tile sequence (m3:tiles; lowest level is 1 tile with replay), Pattern copy (m5:pattern) |
| Advanced; keep for Standard | Quick Look Tricky, Card sort (hard), Odd one out |
| No change needed | 16 modes |

### The supported-only pool [Automated + Developer judgement]

15 modes are flagged in the catalogue:
- memory 5
- everyday function 5
- executive 1 (Kitchen sorting)
- working memory 1 (Remember and Follow)
- visuospatial 1 (Matching pictures)
- language 2

There is no processing-speed or attention activity.

Synthetic patient L (supported-only) had the highest unexplained-repetition rate in the 10.5 simulations (2.47 %), which reflects the small pool. Candidates to widen it are in `UNRESOLVED_ISSUES.md` A.2. Changing eligibility changes allocation, so it is deliberately left for clinician decision.

Stay Safe is in the pool but requires reading.

---

## 5. Language and cultural suitability (Part 4)

English and Hindi were reviewed separately [Developer judgement]. The changes made aim for natural conversational Hindi, not literal translation:

| Before | After | Why |
|---|---|---|
| शाबाश | बहुत बढ़िया / आपने कोशिश की, यह अच्छी बात है। | शाबाश can sound like praising a child |
| वैकल्पिक | अपनी पसंद से / मन हो तो | वैकल्पिक is a formal, bureaucratic word |
| मुझे छोटा सत्र चाहिए | आज थोड़ा कम समय चाहिए | "सत्र" is a clinical/official term |
| प्रतिभागी | उन्हें | "participant" is research language; the caregiver text now speaks of the person |

`docs/translations.csv` was regenerated: every English and Hindi string side by side, for native-speaker review.

**Open points [Developer judgement]:**
- "गतिविधि" (46 uses) versus "अभ्यास".
- English letters in Numbers and letters.
- Ambiguous fruit/vegetable items (lemon, tomato, cucumber).
- Calendar planning has no festival examples.
- Device-voice Hindi pronunciation varies by phone [Requires real-user testing].

**Familiar everyday activities already present:** medicine box, hisaab (counting money), kitchen sorting, shopping list, phone messages, household objects, calendar planning.

**[Developer judgement]** Further culturally specific stimuli belong in the stimulus-review items, not in this phase.

---

## 6. Review environment (Part 5)

Open `review.html` from a local static server, e.g. `python3 -m http.server 8080`, then go to `http://localhost:8080/review.html`.

**Selectors:**
- any of the 41 modes
- English or Hindi
- Standard, Simplified or Supported
- difficulty level
- independent or caregiver-assisted
- normal or enlarged text
- prescribed (4-minute) or free pathway
- screen width
- seed
- voice on or off

**Buttons:** answer correctly; answer incorrectly; repeated mistakes; Help/hint; show the fatigue check-in; stop early; skip ahead.

The same seed always gives the same items [Automated]. URL parameters let a reviewer link straight to a state, for example `review.html?mode=m8:medbox&lang=hi&ui=supported&text=1.5`.

**Data handling:**
- It uses only a synthetic profile (`review-demo`).
- It restores the previous profile when closed.
- It never sends data. Test `interface106` #4 checks that no review events reach the mock clinic.
- It needs no credentials and no patient data.

---

## 7. Screenshots (Part 6)

`SCREENSHOTS.zip` contains the following.

**Per activity (41 modes):**
- `activities/` — six stages per mode where the mode has them, 240 images: instructions, demonstration, easiest level, intermediate level, incorrect response, completion.
- `hindi-supported/` — one mode per activity family in Hindi + Supported + 1.5× text.
- `simplified/` — Simplified instructions.
- `widths/` — 320, 360, 390, 430, 768 and 1280 px.

**Patient journey, before (10.5) and after (10.6):** onboarding, readiness, home in each state, returning, offline, progress, help, settings, activity states and Hindi, all in `audit/before/` and `audit/after/`.

---

## 8. Correction to the 10.5 report (Part 7)

The 10.5 root-cause report quoted a maximum unexplained consecutive repetition of 2.1 %, with 0 % for one plan. Those figures came from an earlier 100-ID run. The weekly allocation CSV of record (200 IDs) shows:
- **2.30 %** for `executive_dominant_15x6`
- 0.01 % for `all_four_24`
- 2.47 % for synthetic patient L

All are within the 5 % acceptance threshold. `ROOT_CAUSE_10.5.md` and `CHECKLIST_10.5.md` now carry the corrected figures in a dated correction block. **The scheduling rules were not changed.**

---

## 9. What this audit does not show
- That older adults understand the screens, can follow instructions or finish activities without help. Every such item is **[Requires real-user testing]**; see `UNRESOLVED_ISSUES.md` F.
- Performance on low-cost Android phones. All measurements are from desktop Chromium emulating phone widths.
- Any clinical benefit.
