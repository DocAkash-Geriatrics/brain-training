/* Adherence and exposure (10.5, 'adh-2.0'; the original prescribed-adherence formula is unchanged from adh-1.0).
   All internal durations are seconds; minute values are derived for display.
   1. Original prescribed adherence = Σ_d min(prescribed active s_d, planned s_d) / Σ_d planned s_d × 100
   2. Revised-plan adherence      = Σ_d min(prescribed active s_d, revised s_d) / Σ_d revised s_d × 100  (daily caps applied per day)
   3–6. Independent, guided, total engagement and optional practice exposure: raw, uncapped.
   - Excess activity on one day never compensates for another day (caps are per day).
   - Optional practice never counts toward prescribed adherence; unscheduled rest days are not missed days;
     clinician-approved pauses are separate; duplicate event ids are ignored; grouping uses the participant-local date.
   - The first prescription for a date is its denominator; later revisions never rewrite it.
   - Days whose only record is the reconstructed ledger (no device data at all) are "unverified", not confirmed
     non-participation; both are reported. */
export const ADHERENCE_VERSION = 'adh-2.0';
/* a scheduled day counts as a completed training day at >= this fraction of its planned time (provisional; reporting only) */
export const COMPLETED_DAY_FRACTION = 0.9;
const ms = (e, k) => (e.time && e.time[k]) || 0;
const activeS = e => (ms(e, 'activeMs') + ms(e, 'guidedMs')) / 1000;
const DEVICE_ACTIVITY = new Set(['session_start', 'session_end', 'readiness', 'shorter_session_request', 'check_in', 'trial', 'prescription_revised', 'help_opened', 'app_open']);

export function dedupe(events) { const seen = new Set(), out = []; for (const e of events) { if (!e || seen.has(e.eid)) continue; seen.add(e.eid); out.push(e); } return out; }
export function dayRecords(eventsIn) {
  const events = dedupe(eventsIn), days = {};
  const D = iso => days[iso] || (days[iso] = { date: iso, scheduled: false, paused: false, plannedSeconds: 0, revisedSeconds: null, clinicianRevisedSeconds: null, dayType: null,
    prescribedActiveSec: 0, prescribedGuidedSec: 0, independentSec: 0, assistedSec: 0, optionalActiveSec: 0, freeActiveSec: 0, breakSec: 0, idleSec: 0,
    sessions: 0, completedSessions: 0, earlyStops: 0, fatigueReports: 0, frustrationReports: 0, assistedSessions: 0, independentSessions: 0, restByChoice: false, shorterRequests: 0, technical: 0, readiness: null,
    hasPrescription: false, deviceEvents: 0 });
  for (const e of events) {
    const iso = e.localDate; if (!iso) continue;
    if (DEVICE_ACTIVITY.has(e.type)) D(iso).deviceEvents++;
    if (e.type === 'prescription') { const d = D(iso); if (!d.hasPrescription) { d.hasPrescription = true; d.scheduled = !!e.scheduled; d.paused = !!e.paused; d.plannedSeconds = e.scheduled ? (e.plannedSeconds ?? Math.round((e.plannedMinutes || 0) * 60)) : 0; d.dayType = e.dayType; d.programmeVersion = e.programmeVersion; d.scheduleVersion = e.scheduleVersion; d.week = e.week; d.phase = e.phase; d.backfilled = !!e.backfilled; } }
    if (e.type === 'prescription_revised') { const d = D(iso), s = e.revisedSeconds ?? Math.round((e.revisedMinutes || 0) * 60); if (e.source === 'clinician') d.clinicianRevisedSeconds = s; else d.revisedSeconds = s; }
    if (e.type === 'readiness') { const d = D(iso); d.readiness = e.response; if (e.response === 'tired') d.fatigueReports++; if (e.response === 'rest') d.restByChoice = true; if (e.response === 'easier') d.frustrationReports++; }
    if (e.type === 'check_in') { const d = D(iso); if (e.response === 'tired') d.fatigueReports++; if (e.response === 'too_difficult') d.frustrationReports++; }
    if (e.type === 'shorter_session_request') D(iso).shorterRequests++;
    if (e.type === 'session_end') {
      const d = D(iso), a = activeS(e);
      if (e.pathway === 'prescribed') { d.prescribedActiveSec += a; d.prescribedGuidedSec += ms(e, 'guidedMs') / 1000; if (e.caregiverAssisted) d.assistedSec += a; else d.independentSec += a; }
      else if (e.pathway === 'optional') d.optionalActiveSec += a; else d.freeActiveSec += a;
      d.breakSec += ms(e, 'breakMs') / 1000; d.idleSec += ms(e, 'idleMs') / 1000;
      d.sessions++; if (e.completed) d.completedSessions++; else if (['participant_finished', 'left_to_home', 'chose_other_activity', 'participant_unwell'].includes(e.discontinuationReason)) d.earlyStops++;
      if (e.discontinuationReason && /^error/.test(e.discontinuationReason)) d.technical++;
      if (e.caregiverAssisted) d.assistedSessions++; else d.independentSessions++;
    }
  }
  for (const d of Object.values(days)) {
    d.creditSec = d.scheduled ? Math.min(d.prescribedActiveSec, d.plannedSeconds) : 0;
    const rev = d.revisedSeconds ?? d.clinicianRevisedSeconds ?? d.plannedSeconds;
    d.effectiveRevisedSec = d.scheduled ? rev : 0;
    d.revisedCreditSec = d.scheduled ? Math.min(d.prescribedActiveSec, rev) : 0;
    d.dataStatus = d.deviceEvents > 0 ? 'device_data' : d.hasPrescription ? 'no_device_data' : 'none';
    d.skipped = d.scheduled && d.prescribedActiveSec === 0 && !d.restByChoice;
    /* compatibility fields (minutes) */
    d.plannedMinutes = d.plannedSeconds / 60; d.credit = d.creditSec / 60; d.prescribedActiveMin = d.prescribedActiveSec / 60; d.optionalActiveMin = d.optionalActiveSec / 60; d.freeActiveMin = d.freeActiveSec / 60;
  }
  return days;
}
const r1 = x => Math.round(x * 10) / 10, m1 = s => r1(s / 60), pct = (a, b) => (b > 0 ? Math.round(1000 * a / b) / 10 : 'not_applicable');
/* summary over a list of ISO dates (e.g. one programme week) */
export function summarise(days, dates) {
  const ds = dates.map(iso => days[iso]).filter(Boolean);
  const sch = ds.filter(d => d.scheduled), planned = sch.reduce((a, d) => a + d.plannedSeconds, 0), credit = sch.reduce((a, d) => a + d.creditSec, 0);
  const revDen = sch.reduce((a, d) => a + d.effectiveRevisedSec, 0), revCredit = sch.reduce((a, d) => a + d.revisedCreditSec, 0);
  const verified = sch.filter(d => d.dataStatus === 'device_data');
  const sum = k => ds.reduce((a, d) => a + d[k], 0);
  const sessions = sum('sessions'), done = sum('completedSessions');
  return {
    version: ADHERENCE_VERSION, scheduledDays: sch.length, completedDays: sch.filter(d => d.plannedSeconds > 0 && d.creditSec >= COMPLETED_DAY_FRACTION * d.plannedSeconds - 1e-9).length,
    prescribedSeconds: planned, completedPrescribedSeconds: Math.round(credit), revisedSeconds: revDen,
    prescribedMinutes: m1(planned), completedPrescribedMinutes: m1(credit),
    weeklyAdherence: pct(credit, planned), originalAdherence: pct(credit, planned), revisedAdherence: pct(revCredit, revDen), adherenceVsRevised: pct(revCredit, revDen),
    rawPrescribedMinutes: m1(sum('prescribedActiveSec')), independentMinutes: m1(sum('independentSec')), assistedMinutes: m1(sum('assistedSec')), guidedMinutes: m1(sum('prescribedGuidedSec')),
    optionalMinutes: m1(sum('optionalActiveSec') + sum('freeActiveSec')), totalActiveMinutes: m1(sum('prescribedActiveSec') + sum('optionalActiveSec') + sum('freeActiveSec')), totalEngagementMinutes: m1(sum('prescribedActiveSec') + sum('optionalActiveSec') + sum('freeActiveSec')),
    breakMinutes: m1(sum('breakSec')), idleMinutes: m1(sum('idleSec')),
    sessionCompletionPct: sessions ? Math.round(100 * done / sessions) : null,
    earlyStops: sum('earlyStops'), fatigueDays: ds.filter(d => d.fatigueReports > 0).length, frustrationDays: ds.filter(d => d.frustrationReports > 0).length,
    caregiverAssistedSessions: sum('assistedSessions'), independentSessions: sum('independentSessions'),
    skippedDays: sch.filter(d => d.skipped).length, restByChoiceDays: sch.filter(d => d.restByChoice).length, pausedDays: ds.filter(d => d.paused).length,
    shorterRequests: sum('shorterRequests'), technicalInterruptions: sum('technical'),
    unverifiedDays: sch.filter(d => d.dataStatus === 'no_device_data').length, confirmedNonParticipationDays: sch.filter(d => d.dataStatus === 'device_data' && d.prescribedActiveSec === 0).length,
    verifiedDayAdherence: pct(verified.reduce((a, d) => a + d.creditSec, 0), verified.reduce((a, d) => a + d.plannedSeconds, 0))
  };
}
