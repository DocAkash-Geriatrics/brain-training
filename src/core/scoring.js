/* Shared scoring helpers. Derived scores are computed from raw trial events and stored separately from them.
   Every derived metric is an object { value, status, reason } so that a real zero, a value that could not be
   estimated (missing), a skipped activity and a metric that does not apply are always distinguishable. */

export const ok = (value, extra) => Object.assign({ value, status: 'ok' }, extra || {});
export const missing = reason => ({ value: null, status: 'missing', reason });
export const notApplicable = reason => ({ value: null, status: 'not_applicable', reason });
export const skipped = reason => ({ value: null, status: 'skipped', reason });

export const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
export function median(a) { if (!a.length) return NaN; const b = a.slice().sort((x, y) => x - y), m = b.length >> 1; return b.length % 2 ? b[m] : (b[m - 1] + b[m]) / 2; }

/* ---- Quick Look presentation threshold (fixes the v9 defect: a 1/24 performance produced a "threshold") ----
   Quality criteria (provisional, docs/VALIDATION_ASSUMPTIONS.md):
   - at least 12 usable adaptive trials (not timing-interrupted, response given)
   - at least 4 staircase reversals
   - accuracy over usable trials between 50% and 95% (otherwise the staircase never converged)
   - the estimate must not sit on the minimum or maximum allowed duration
   - no more than 25% of adaptive trials flagged as timing-interrupted */
export const THRESHOLD_RULES = { minUsable: 12, minReversals: 4, minAcc: 0.5, maxAcc: 0.95, maxInterruptedShare: 0.25, reversalsUsed: 6 };
export function staircaseThreshold(trials, { minMs, maxMs, rules = THRESHOLD_RULES } = {}) {
  const adaptive = trials.filter(t => t.adaptive);
  if (!adaptive.length) return notApplicable('no adaptive-speed trials at this level');
  const interrupted = adaptive.filter(t => t.timing && t.timing.interrupted).length;
  const usable = adaptive.filter(t => !(t.timing && t.timing.interrupted) && t.responded);
  const reasons = [];
  if (interrupted / adaptive.length > rules.maxInterruptedShare) reasons.push(`${interrupted} of ${adaptive.length} displays were interrupted (screen hidden or slow device)`);
  if (usable.length < rules.minUsable) reasons.push(`only ${usable.length} usable trials (need ${rules.minUsable})`);
  const acc = usable.length ? usable.filter(t => t.correct).length / usable.length : 0;
  if (usable.length && (acc < rules.minAcc || acc > rules.maxAcc)) reasons.push(`accuracy ${Math.round(acc * 100)}% is outside ${rules.minAcc * 100}–${rules.maxAcc * 100}%, so the staircase did not settle`);
  const revs = []; let lastDir = 0;
  for (let i = 1; i < usable.length; i++) {
    const d = Math.sign(usable[i].intendedMs - usable[i - 1].intendedMs);
    if (d && lastDir && d !== lastDir) revs.push(usable[i - 1].intendedMs);
    if (d) lastDir = d;
  }
  if (revs.length < rules.minReversals) reasons.push(`only ${revs.length} reversals (need ${rules.minReversals})`);
  if (reasons.length) return missing(reasons.join('; '));
  const est = Math.round(mean(revs.slice(-rules.reversalsUsed)));
  if (minMs != null && est <= minMs + 1) return missing('estimate sits on the fastest allowed display, so the true value is unknown');
  if (maxMs != null && est >= maxMs - 1) return missing('estimate sits on the slowest allowed display, so the true value is unknown');
  return ok(est, { unit: 'ms', reversals: revs.length, usableTrials: usable.length, accuracy: +acc.toFixed(3) });
}

/* ---- task switching ---- */
export const SWITCH_RULES = { minCorrectEach: 5 };
export function switchCost(trials, rules = SWITCH_RULES) {
  const sw = trials.filter(t => t.trialType === 'switch' && t.correct && t.rtMs != null).map(t => t.rtMs);
  const rp = trials.filter(t => t.trialType === 'repeat' && t.correct && t.rtMs != null).map(t => t.rtMs);
  if (!sw.length && !rp.length) return notApplicable('no switch or repeat trials');
  if (sw.length < rules.minCorrectEach || rp.length < rules.minCorrectEach)
    return missing(`needs at least ${rules.minCorrectEach} correct switch and repeat trials (have ${sw.length} and ${rp.length})`);
  const cost = Math.round(median(sw) - median(rp));
  /* a negative cost is kept as measured (clinician view only), with a note; it is never shown to the participant */
  return ok(cost, { unit: 'ms', switchMedianMs: Math.round(median(sw)), repeatMedianMs: Math.round(median(rp)), nSwitch: sw.length, nRepeat: rp.length,
    note: cost < 0 ? 'negative: switch trials were not slower than repeat trials in this session' : null });
}

/* ---- span: longest length with at least half of ≥2 attempts correct ---- */
export function span(trials) {
  if (!trials.length) return notApplicable('no scored sequence trials');
  const byLen = {};
  trials.forEach(t => { (byLen[t.length] = byLen[t.length] || []).push(!!t.correct); });
  let best = null;
  Object.keys(byLen).map(Number).sort((a, b) => a - b).forEach(len => {
    const a = byLen[len]; if (a.length >= 2 && a.filter(Boolean).length / a.length >= 0.5) best = len;
  });
  if (best == null) {
    const anyOk = trials.filter(t => t.correct).map(t => t.length);
    return missing(anyOk.length ? 'no length was completed on at least half of two or more attempts' : 'no sequence was completed correctly, so a span was not established');
  }
  return ok(best, { unit: 'items' });
}

/* ---- n-back signal detection (log-linear correction) ---- */
function qnorm(p) { // Acklam
  const a = [-3.969683028665376e1, 2.209460984245205e2, -2.759285104469687e2, 1.38357751867269e2, -3.066479806614716e1, 2.506628277459239];
  const b = [-5.447609879822406e1, 1.615858368580409e2, -1.556989798598866e2, 6.680131188771972e1, -1.328068155288572e1];
  const c = [-7.784894002430293e-3, -3.223964580411365e-1, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [7.784695709041462e-3, 3.224671290700398e-1, 2.445134137142996, 3.754408661907416];
  const pl = 0.02425; let q, r;
  if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  if (p > 1 - pl) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1); }
  q = p - 0.5; r = q * q; return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
}
export function signalDetection(trials) {
  const targets = trials.filter(t => t.isTarget), lures = trials.filter(t => !t.isTarget);
  const hits = targets.filter(t => t.responded).length, misses = targets.length - hits;
  const fa = lures.filter(t => t.responded).length, cr = lures.length - fa;
  if (!targets.length || !lures.length) return { hits, misses, falseAlarms: fa, correctRejections: cr, dPrime: missing('needs both target and non-target trials') };
  const hr = (hits + 0.5) / (targets.length + 1), far = (fa + 0.5) / (lures.length + 1);
  return { hits, misses, falseAlarms: fa, correctRejections: cr, dPrime: ok(+(qnorm(hr) - qnorm(far)).toFixed(2)) };
}

/* ---- pattern copy partial credit ---- */
export function patternCredit(target, chosen) {
  const T = new Set(target), C = new Set(chosen);
  const hit = [...C].filter(x => T.has(x)).length;
  return { size: T.size, correctCells: hit, missedCells: T.size - hit, extraCells: [...C].filter(x => !T.has(x)).length, exact: hit === T.size && C.size === T.size };
}
