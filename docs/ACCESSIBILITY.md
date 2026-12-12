# Accessibility (target: WCAG 2.2 AA)

| Requirement | Implementation | How checked |
|---|---|---|
| Body text 20–22 px, instructions 24–28 px | `--fs-body` 21 px, `--fs-instr` 26 px, scaled by text size setting (100–150 %) | CSS; screenshots at A and A+++ |
| Adjustable text | Onboarding step 5 and Settings (4 sizes) | e2e large-font scenario |
| Targets ≥ 56 px (72 px option) | `--target` on all buttons, tiles and answer cells | e2e measures every visible button at each width |
| Never colour alone | ✓ / ○ symbols plus words on feedback and answer buttons; stripes on orange cards; colour-name labels on Colour Clash buttons; colour check before Colour Clash and a no-colour Arrow Clash alternative | review + screenshots |
| Reduced motion | Follows device setting; "Less movement" option disables animation | CSS `.reduce-motion` + media query |
| 320 px width, no horizontal scroll | Flexible layout; toolbar labels collapse to icons with accessible names below 400 px | e2e at 320/360/390/430/768/1280 checks `scrollWidth ≤ innerWidth` |
| Home / Pause / Help / Repeat on every activity | Toolbar in `gameflow.js` | e2e |
| Keyboard | All controls are native buttons/inputs; dialogs trap focus and close with Escape where safe; visible focus ring | e2e keyboard scenario |
| Screen readers | Labelled buttons and pictures, live region for feedback, page focus moves to main content on each screen, skip link | manual check recommended |
| Spoken instructions in English/Hindi | Speech synthesis with Indian voices preferred; slow option; fallback notice if no voice | onboarding voice test |
| Time limits | No time limit on answers except Quick Look adaptive displays (60 s response allowance) and timed fluency rounds; pause is always available | — |
| Language | `lang` attribute switches with the interface | — |

Not yet done in Phase 1: an automated axe-core audit (the library could not be fetched in the build environment) and testing with real screen-reader users. Both are recommended before release.
