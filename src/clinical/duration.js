/* Adaptive DURATION engine (spec §25). Version 'dur-1.0'. Independent of the difficulty engine: accuracy is used
   only to stop an increase when fatigue is present (rule F); it never shortens sessions on its own.
   Rolling 7-day review. All thresholds are provisional, configurable engineering parameters.
   Output is a RECOMMENDATION. Increases need the participant's agreement and stay within clinician limits; larger
   changes need clinician review. Frequency is never changed here (only the clinician changes days per week). */
export const DURATION_VERSION = 'dur-1.0';
export const DURATION_RULES = { minObservedDays: 4, increaseAt: 0.80, maintainFrom: 0.60, fatigueDays: 3, frustrationDays: 3, earlyStopsMax: 1, highAccuracy: 0.85, shorterRequestsForReduce: 3 };

/* days: day records (from adherence.dayRecords) for the last 7 local dates; config: programme config;
   current: current prescribed minutes; history: earlier duration decisions [{week, action, applied}]; week: programme week */
export function reviewDuration({ days, config, current, history = [], week, accuracy = null, rules = DURATION_RULES }) {
  const sched = days.filter(d => d && d.scheduled && !d.paused);
  const observed = sched.filter(d => d.technical === 0);          // technical interruptions are not treated as tolerance evidence
  const planned = observed.reduce((a, d) => a + d.plannedMinutes, 0), credit = observed.reduce((a, d) => a + d.credit, 0);
  const completion = planned > 0 ? credit / planned : null;
  const fatigue = days.filter(d => d && d.fatigueReports > 0).length, frustration = days.filter(d => d && d.frustrationReports > 0).length;
  const earlyStops = days.reduce((a, d) => a + (d ? d.earlyStops : 0), 0), shorter = days.reduce((a, d) => a + (d ? d.shorterRequests : 0), 0), assisted = days.reduce((a, d) => a + (d ? d.assistedSessions : 0), 0);
  const obs = { scheduledDays: sched.length, observedDays: observed.length, completion: completion == null ? null : Math.round(completion * 100) / 100, fatigueDays: fatigue, frustrationDays: frustration, earlyStops, shorterRequests: shorter, assistedSessions: assisted, accuracy };
  const A = config.adaptation, out = (rule, action, proposed, reasons, extra = {}) => Object.assign({ version: DURATION_VERSION, week, rule, action, current, proposedMinutes: proposed, reasons, observations: obs, requiresAgreement: false, requiresClinician: false }, extra);
  /* H: insufficient information */
  if (observed.length < rules.minObservedDays) return out('H', 'maintain', current, [`Only ${observed.length} observed training day(s); at least ${rules.minObservedDays} are needed. The current approved target is kept.`]);
  /* G: repeated explicit requests for shorter sessions → offer a shorter prescription (each single request was already honoured on its day) */
  if (shorter >= rules.shorterRequestsForReduce) { const p = Math.max(config.floor, current - A.stepMax); return out('G', p < current ? 'decrease' : 'maintain', p, [`The participant asked for a shorter session on ${shorter} day(s); a shorter daily target is offered.`], { requiresAgreement: true }); }
  /* D / F: repeated fatigue */
  if (fatigue >= rules.fatigueDays) {
    const hi = accuracy != null && accuracy >= rules.highAccuracy;
    return out(hi ? 'F' : 'D', 'lighter_schedule', current, [hi ? 'Good accuracy but repeated fatigue: do not increase; offer shorter sessions or more breaks.' : `Fatigue reported on ${fatigue} day(s): offer a lighter schedule or split training into shorter blocks.`], { suggestSplit: Math.min(4, (config.sessionsPerDay || 1) + 1) });
  }
  /* E: repeated frustration with adequate physical tolerance → difficulty first, not duration */
  if (frustration >= rules.frustrationDays && completion >= rules.increaseAt) return out('E', 'reduce_difficulty', current, [`Frustration on ${frustration} day(s) with good completion: reduce task difficulty before changing duration.`]);
  /* C: low completion — barriers, not deterioration */
  if (completion < rules.maintainFrom) return out('C', 'maintain', current, [`${Math.round(completion * 100)} % of planned training completed. Identify barriers (schedule, device, support). This is not evidence of cognitive deterioration.`], { requiresClinician: true, consider: ['scheduling changes', 'shorter sessions', 'clinician review'] });
  /* B: moderate completion */
  if (completion < rules.increaseAt) return out('B', 'maintain', current, [`${Math.round(completion * 100)} % completed: keep the current duration and review barriers.`]);
  /* A: consider an increase */
  const lastInc = [...history].reverse().find(h => h.action === 'increase' && h.applied);
  const tooSoon = lastInc && week - lastInc.week < A.minWeeksBetweenIncreases;
  const fatigueAny = fatigue > 0 && accuracy != null && accuracy >= rules.highAccuracy;
  if (earlyStops > rules.earlyStopsMax || fatigue > 1) return out('B', 'maintain', current, ['Completion is good but early stops or fatigue were reported: keep the current duration.']);
  if (fatigueAny) return out('F', 'maintain', current, ['High accuracy does not imply tolerance of longer sessions; fatigue was reported: no increase.']);
  if (tooSoon) return out('A', 'maintain', current, [`An increase was applied in week ${lastInc.week}; wait at least ${A.minWeeksBetweenIncreases} weeks before another.`]);
  if (current >= config.ceiling) return out('A', 'maintain', current, ['Already at the approved ceiling.']);
  const step = Math.min(A.stepMax, Math.max(A.stepMin, Math.min(A.stepMax, config.ceiling - current)));
  const proposed = Math.min(config.ceiling, current + step);
  const initial = config.initialMinutes ?? config.minutes;
  const needClin = proposed - current > A.clinicianReviewAbove || proposed - initial > A.maxAboveInitialWithoutReview;
  return out('A', 'increase', proposed, [`${Math.round(completion * 100)} % completed over ${observed.length} days with good tolerance: consider ${step} more minutes per day (within the approved range).`], { requiresAgreement: A.requireAgreement, requiresClinician: needClin });
}
/* apply a recommendation with the participant's answer; returns the new minutes and a decision record */
export function applyDecision(rec, { agreed = false, clinicianApproved = false }) {
  let minutes = rec.current, applied = false, why;
  if (rec.action === 'increase') {
    if (rec.requiresClinician && !clinicianApproved) why = 'awaiting clinician review';
    else if (rec.requiresAgreement && !agreed) why = 'participant did not agree';
    else { minutes = rec.proposedMinutes; applied = true; why = 'participant agreed'; }
  } else if (rec.action === 'decrease') {
    if (agreed) { minutes = rec.proposedMinutes; applied = true; why = 'participant agreed to a shorter target'; } else why = 'participant kept the current target';
  } else why = 'no duration change';
  return { version: rec.version, week: rec.week, rule: rec.rule, action: rec.action, from: rec.current, recommended: rec.proposedMinutes, to: minutes, applied, decisionReason: why, reasons: rec.reasons, observations: rec.observations, agreed, clinicianApproved };
}
