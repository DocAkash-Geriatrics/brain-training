/* Adaptive difficulty engine (Section 6).
   Each game mode defines an ordered list of STEPS. Each step belongs to an experience tier
   ('supported' | 'standard' | 'advanced') and differs from its neighbour in ONE dimension where possible.
   Decisions are made over a BLOCK of trials, never after a single answer. Thresholds are provisional
   engineering parameters (config.DIFFICULTY), not validated cut-offs. */
import { DIFFICULTY } from './config.js';
import * as store from './store.js';

/* accuracy corrected for guessing: (p - chance) / (1 - chance), clipped to 0..1 */
export function adjustedAccuracy(correct, n, chance = 0) {
  if (!n) return null;
  const p = correct / n;
  if (chance <= 0) return p;
  return Math.max(0, Math.min(1, (p - chance) / (1 - chance)));
}
/* decide after a block. Returns {decision:'up'|'hold'|'down'|'insufficient', adjusted, reason} */
export function decide({ correct, n, chance = 0, minTrials = DIFFICULTY.minBlockTrials, cfg = DIFFICULTY }) {
  if (n < minTrials) return { decision: 'insufficient', adjusted: adjustedAccuracy(correct, n, chance), reason: `fewer than ${minTrials} usable trials` };
  const a = adjustedAccuracy(correct, n, chance);
  if (a >= cfg.raiseAt) return { decision: 'up', adjusted: a, reason: `adjusted accuracy ${a.toFixed(2)} ≥ ${cfg.raiseAt}` };
  if (a >= cfg.holdFrom) return { decision: 'hold', adjusted: a, reason: `adjusted accuracy ${a.toFixed(2)} in hold band` };
  return { decision: 'down', adjusted: a, reason: `adjusted accuracy ${a.toFixed(2)} < ${cfg.holdFrom}` };
}
/* streak watcher for "three unsuccessful attempts in a row" */
export class MissStreak {
  constructor(limit = DIFFICULTY.consecutiveMissOffer) { this.limit = limit; this.n = 0; }
  record(correct) { this.n = correct ? 0 : this.n + 1; return this.n >= this.limit; }
  reset() { this.n = 0; }
}
const key = (game, mode) => `${game}:${mode}`;
/* starting step: clinician override > last comfortable > tier default */
export function startingStep(game, mode, steps, { tier = 'supported', clinicianOverride = null } = {}) {
  if (clinicianOverride && clinicianOverride[key(game, mode)] != null) return clamp(clinicianOverride[key(game, mode)], steps);
  const lv = store.levels()[key(game, mode)];
  if (lv && lv.step != null) return clamp(lv.step, steps);
  const i = steps.findIndex(s => s.tier === tier);
  return i >= 0 ? i : 0;
}
export function saveComfortable(game, mode, step, meta = {}) {
  const lv = store.levels();
  lv[key(game, mode)] = Object.assign({ step, savedAt: Date.now(), algorithm: DIFFICULTY.algorithmVersion }, meta);
  store.saveLevels(lv);
}
export function next(stepIndex, decision, steps) {
  if (decision === 'up') return clamp(stepIndex + 1, steps);
  if (decision === 'down') return clamp(stepIndex - 1, steps);
  return stepIndex;
}
function clamp(i, steps) { return Math.max(0, Math.min(steps.length - 1, i | 0)); }
export const tierLabel = t => t;
