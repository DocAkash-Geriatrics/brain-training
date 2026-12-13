# Guessing (chance) correction by activity — version 10.1

The difficulty engine corrects block accuracy for guessing as
`(correct − Σ chanceᵢ) / (n − Σ chanceᵢ)` over the **eligible** trials of the block, where `chanceᵢ` is the probability of
answering trial *i* correctly by guessing. When every trial has the same chance *c* this equals `(p − c)/(1 − c)`.
Because each trial carries its own value, blocks that mix task types (for example Hisaab's mixed level) are not given one
inappropriate constant. The value used is stored on each trial event (`chance`).

| Activity / mode | Response format | Chance used | Reason |
|---|---|---|---|
| Quick Look L1 (centre only) | 1 of 2 pictures | 0.5 | computed from the options shown |
| Quick Look L2 (star only) | 1 of 8 positions | 0.125 | computed |
| Quick Look L3–L6 (both) | picture **and** position | 0.0625 | product of independent guesses |
| Remember It — all list modes, story, message, spaced | free recall (independent level) | 0 | open recall; cue and recognition levels never count as correct |
| Remember It — prospective | press when a target appears | 0 | event-based; scored as hits ≥ 80 % with ≤ 1 false alarm |
| Sequence Keeper — tiles, numbers, heard, backwards, follow | full ordered sequence | 0 | probability of a correct ordered guess is negligible |
| Sequence Keeper — same as before (n-back) | Same / Different | 0.5 | two choices; d′ also reported for clinicians |
| Switch and Focus — card, picture, household, kitchen, numbers & letters | 1 of 2 | 0.5 | computed per trial |
| Switch and Focus — find the rule (scored) | 1 of 4 labels | 0.25 | computed per trial (v10.0 wrongly used 0.5) |
| Switch and Focus — colour clash | 1 of 4 colours | 0.25 | computed |
| Switch and Focus — arrow clash | left / right | 0.5 | computed |
| Shape Space — match, turn it round, odd one out | 1 of 2–4 | 1 / options | computed per trial (option count changes with level) |
| Shape Space — pattern copy | exact grid pattern | 0 | multi-select; partial credit reported separately |
| Word Finder — category, starting sound, naming, finish the sentence | open verbal answer | 0 | free recall / production; no correction without justification. Self-counted fluency rounds are excluded from difficulty decisions (`unverified_self_report`) |
| Word Finder — picture sort | select every match, exact | 0 | multi-select (v10.0 wrongly used 0.5) |
| Daily Anchors | self-report outcomes | not applicable | no automatic difficulty |
| Everyday Tasks — medicine box | exact pill-box grid | 0 | multi-select |
| Everyday Tasks — Hisaab totals and change | typed number | 0 | open numeric answer |
| Everyday Tasks — Hisaab better buy / budget | 1 of 2 | 0.5 | computed per trial |
| Everyday Tasks — calendar | 1 of 7 days | 1/7 | computed |
| Everyday Tasks — Stay Safe | 1 of 3 actions | 1/3 | computed; fixed level |

Tests: `tests/unit/transition.test.mjs` (F3 cases) and the per-trial `chance` assertion in `tests/e2e/behaviour.mjs`.
