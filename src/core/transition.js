/* Version 10.1 — the ONE authoritative place where the difficulty level can change (audit finding 1).
   Everything here is pure (no DOM, no storage) so every rule is unit-tested in tests/unit/transition.test.mjs.

   Priority order for a transition (highest first):
     1. participant asks to stop
     2. participant asks for something easier ("Too difficult", "Make it easier", a comprehension simplification)
     3. participant asks for help or a break, or says "A little tired"  → never harder in this transition
     4. clinician-defined boundaries (min/max step)
     5. automatic, performance-based progression
   Automatic increases are also blocked when comprehension was not demonstrated (finding 6) or when the
   block had too few eligible trials (finding 2). */
import { DIFFICULTY } from './config.js';

/* ---------- eligibility (finding 2): numerator and denominator always come from the SAME set ---------- */
export const EXCLUSION = {
  no_outcome: 'no right/wrong outcome recorded for this trial',
  interrupted_presentation: 'the display was interrupted (screen hidden or frames dropped)',
  recognition_failed: 'speech recognition failed; not a memory or language error',
  unverified_self_report: 'self-counted answers cannot be verified; recorded but not used for difficulty',
  caregiver_assisted: 'a helper assisted; kept but not used for automatic difficulty changes',
  unconfirmed_comprehension: 'comprehension was not confirmed; practice only'
};
/* results: [{correct:true|false|null, unusable?, excludeReason?, caregiver?, chance?, omission?, replays?}]
   Omissions (no answer within the allowance) are eligible and count as not correct: excluding them would inflate accuracy.
   Replayed trials stay eligible (replay is a supported feature); the replay count is recorded on the trial. */
export function eligibility(results, { fallbackChance = 0, excludeAssisted = true } = {}) {
  const usable = [], excluded = [];
  results.forEach((r, i) => {
    const reason = r == null ? 'no_outcome'
      : r.unusable ? (r.excludeReason || 'interrupted_presentation')
      : r.correct == null ? 'no_outcome'
      : excludeAssisted && r.caregiver ? 'caregiver_assisted' : null;
    if (reason) excluded.push({ index: i, trialNo: r && r.trialNo != null ? r.trialNo : null, reason });
    else usable.push(r);
  });
  const n = usable.length, right = usable.filter(r => r.correct === true).length;
  const chanceSum = usable.reduce((s, r) => s + (typeof r.chance === 'number' ? r.chance : fallbackChance), 0);
  return { n, right, accuracy: n ? right / n : null, meanChance: n ? chanceSum / n : null, chanceSum, excluded };
}
/* chance-corrected accuracy for trials that may differ in guessing probability:
   (correct − Σ chance_i) / (n − Σ chance_i), clipped to 0..1. Equals (p − c)/(1 − c) when all c_i are equal. */
export function chanceAdjusted({ n, right, chanceSum }) {
  if (!n) return null;
  const denom = n - chanceSum;
  if (denom <= 0) return null;
  return Math.max(0, Math.min(1, (right - chanceSum) / denom));
}
/* automatic recommendation from one block */
export function recommend(elig, { minTrials = DIFFICULTY.minBlockTrials, cfg = DIFFICULTY } = {}) {
  const adjusted = chanceAdjusted(elig);
  if (elig.n < minTrials || adjusted == null) return { decision: 'insufficient', adjusted, reason: `only ${elig.n} eligible trials (need ${minTrials}); level kept` };
  if (adjusted >= cfg.raiseAt) return { decision: 'up', adjusted, reason: `chance-adjusted accuracy ${adjusted.toFixed(2)} ≥ ${cfg.raiseAt}` };
  if (adjusted >= cfg.holdFrom) return { decision: 'hold', adjusted, reason: `chance-adjusted accuracy ${adjusted.toFixed(2)} in the hold band` };
  return { decision: 'down', adjusted, reason: `chance-adjusted accuracy ${adjusted.toFixed(2)} < ${cfg.holdFrom}` };
}
const clamp = (i, lo, hi) => Math.max(lo, Math.min(hi, i));

/* decideTransition — returns the single final level and why.
   input: { current, nSteps, recommendation:{decision,reason}|null, feedback: null|'comfortable'|'tired'|'too_difficult'|'stop'|'skip',
            choice: null|'go'|'break'|'help'|'stop', request: null|'easier'|'simplest',
            bounds:{min,max}|null, fixed:boolean, comprehension:'demonstrated'|... }
   output: { stop, from, recommended, final, changed, reason, offerAlternatives, feedback } */
export function decideTransition({ current, nSteps, recommendation = null, feedback = null, choice = null, request = null, bounds = null, fixed = false, comprehension = 'demonstrated' }) {
  const lo = clamp(bounds && bounds.min != null ? bounds.min : 0, 0, nSteps - 1);
  const hi = clamp(bounds && bounds.max != null ? bounds.max : nSteps - 1, lo, nSteps - 1);
  const auto = !recommendation || fixed ? current
    : recommendation.decision === 'up' ? current + 1 : recommendation.decision === 'down' ? current - 1 : current;
  const recommended = clamp(auto, lo, hi);
  const out = (final, reason, extra = {}) => ({ stop: false, from: current, recommended, final, changed: final !== current, reason, offerAlternatives: false, feedback, choice, request, ...extra });

  // 1. stop
  if (choice === 'stop' || feedback === 'stop') return out(current, 'participant asked to stop', { stop: true });
  // 2. easier
  if (feedback === 'too_difficult' || request === 'easier' || request === 'simplest') {
    const target = request === 'simplest' ? lo : current - 1;
    if (current <= lo) return out(current, 'participant asked for easier but this is already the easiest allowed level', { offerAlternatives: request !== 'simplest' });
    return out(clamp(target, lo, hi), request === 'simplest' ? 'comprehension check: simplified to the easiest allowed level' : 'participant asked for an easier level');
  }
  // 3. help, break or tiredness: never harder in this transition
  if (feedback === 'tired' || choice === 'break' || choice === 'help') {
    const final = Math.min(recommended, clamp(current, lo, hi));
    return out(final, final < current ? `participant asked for ${feedback === 'tired' ? 'a rest (tired)' : choice}; performance suggested easier` : `participant asked for ${feedback === 'tired' ? 'a rest (tired)' : choice}; no increase this time`);
  }
  // 4–5. clinician bounds, then automatic
  if (fixed) return out(clamp(current, lo, hi), 'fixed-level activity');
  if (recommended > current && comprehension !== 'demonstrated') return out(current, `increase withheld: comprehension ${comprehension}`);
  if (current < lo || current > hi) return out(clamp(current, lo, hi), 'moved inside clinician-defined boundaries');
  return out(recommended, recommendation ? recommendation.reason : 'no change');
}

/* comprehension status for the session (finding 6) */
export function comprehensionStatus({ passedOnAttempt = null, outcome = null, helperOn = false, noCheck = false }) {
  if (noCheck) return 'not_applicable';
  if (passedOnAttempt && helperOn) return 'caregiver_assisted';
  if (passedOnAttempt && passedOnAttempt <= 2) return 'demonstrated';      // first try, or after watching the example again
  if (passedOnAttempt) return 'uncertain';                                  // only after simplification on the last attempt
  if (outcome === 'helper') return 'caregiver_assisted';
  if (outcome === 'guided') return 'guided';
  return 'unconfirmed';
}
export const INTERPRETABLE = s => s === 'demonstrated';
