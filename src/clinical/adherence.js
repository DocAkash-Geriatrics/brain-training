/* Adherence (spec §27–§28). Version 'adh-1.0'. Pure functions over device events.
   daily prescribed credit = min(completed eligible prescribed active minutes, scheduled prescribed minutes)
   weekly time adherence   = Σ daily credit / Σ scheduled prescribed minutes × 100   ("not applicable" when nothing was scheduled)
   - optional practice never counts toward prescribed adherence (it is reported separately)
   - unscheduled rest days are not missed days; clinician-approved pauses are reported separately
   - the planned minutes recorded when the day's prescription was first made are the denominator; later revisions
     (shorter session, tired) are kept separately and never rewrite the historical denominator
   - events are grouped by the participant-local date stored on each event; duplicate event ids are ignored */
export const ADHERENCE_VERSION = 'adh-1.0';
/* a scheduled day counts as a completed training day when at least this fraction of its planned minutes was done
   (provisional, configurable; it does not affect the adherence formula, which uses minutes) */
export const COMPLETED_DAY_FRACTION = 0.9;
const activeMin = e => ((e.time && (e.time.activeMs || 0) + (e.time.guidedMs || 0)) || 0) / 60000;

export function dedupe(events) { const seen = new Set(), out = []; for (const e of events) { if (!e || seen.has(e.eid)) continue; seen.add(e.eid); out.push(e); } return out; }
export function dayRecords(eventsIn) {
  const events = dedupe(eventsIn), days = {};
  const D = iso => days[iso] || (days[iso] = { date: iso, scheduled: false, paused: false, plannedMinutes: 0, revisedMinutes: null, dayType: null, prescribedActiveMin: 0, optionalActiveMin: 0, freeActiveMin: 0, sessions: 0, completedSessions: 0, earlyStops: 0, fatigueReports: 0, frustrationReports: 0, assistedSessions: 0, independentSessions: 0, restByChoice: false, shorterRequests: 0, technical: 0, readiness: null, hasPrescription: false });
  for (const e of events) {
    const iso = e.localDate; if (!iso) continue;
    if (e.type === 'prescription') { const d = D(iso); if (!d.hasPrescription) { d.hasPrescription = true; d.scheduled = !!e.scheduled; d.paused = !!e.paused; d.plannedMinutes = e.scheduled ? e.plannedMinutes : 0; d.dayType = e.dayType; d.programmeVersion = e.programmeVersion; d.week = e.week; d.phase = e.phase; } }
    if (e.type === 'prescription_revised') { const d = D(iso); d.revisedMinutes = e.revisedMinutes; }
    if (e.type === 'readiness') { const d = D(iso); d.readiness = e.response; if (e.response === 'tired') d.fatigueReports++; if (e.response === 'rest') d.restByChoice = true; if (e.response === 'easier') d.frustrationReports++; }
    if (e.type === 'check_in') { const d = D(iso); if (e.response === 'tired') d.fatigueReports++; if (e.response === 'too_difficult') d.frustrationReports++; }
    if (e.type === 'shorter_session_request') D(iso).shorterRequests++;
    if (e.type === 'session_end') {
      const d = D(iso), m = activeMin(e);
      if (e.pathway === 'prescribed') d.prescribedActiveMin += m; else if (e.pathway === 'optional') d.optionalActiveMin += m; else d.freeActiveMin += m;
      d.sessions++; if (e.completed) d.completedSessions++; else if (['participant_finished', 'left_to_home', 'chose_other_activity'].includes(e.discontinuationReason)) d.earlyStops++;
      if (e.discontinuationReason && /^error/.test(e.discontinuationReason)) d.technical++;
      if (e.caregiverAssisted) d.assistedSessions++; else d.independentSessions++;
    }
  }
  for (const d of Object.values(days)) { d.credit = d.scheduled ? Math.min(d.prescribedActiveMin, d.plannedMinutes) : 0; d.skipped = d.scheduled && d.prescribedActiveMin === 0 && !d.restByChoice; }
  return days;
}
const r1 = x => Math.round(x * 10) / 10;
/* summary over a list of ISO dates (e.g. one programme week) */
export function summarise(days, dates) {
  const ds = dates.map(iso => days[iso]).filter(Boolean);
  const sch = ds.filter(d => d.scheduled), planned = sch.reduce((a, d) => a + d.plannedMinutes, 0), credit = sch.reduce((a, d) => a + d.credit, 0);
  const revisedDen = sch.reduce((a, d) => a + (d.revisedMinutes != null ? d.revisedMinutes : d.plannedMinutes), 0);
  const sessions = ds.reduce((a, d) => a + d.sessions, 0), done = ds.reduce((a, d) => a + d.completedSessions, 0);
  return {
    version: ADHERENCE_VERSION, scheduledDays: sch.length, completedDays: sch.filter(d => d.plannedMinutes > 0 && d.credit >= COMPLETED_DAY_FRACTION * d.plannedMinutes - 1e-9).length,
    prescribedMinutes: r1(planned), completedPrescribedMinutes: r1(credit), optionalMinutes: r1(ds.reduce((a, d) => a + d.optionalActiveMin + d.freeActiveMin, 0)),
    totalActiveMinutes: r1(ds.reduce((a, d) => a + d.prescribedActiveMin + d.optionalActiveMin + d.freeActiveMin, 0)),
    sessionCompletionPct: sessions ? Math.round(100 * done / sessions) : null,
    weeklyAdherence: planned > 0 ? Math.round(1000 * credit / planned) / 10 : 'not_applicable',
    adherenceVsRevised: revisedDen > 0 ? Math.round(1000 * Math.min(credit, revisedDen) / revisedDen) / 10 : 'not_applicable',
    earlyStops: ds.reduce((a, d) => a + d.earlyStops, 0), fatigueDays: ds.filter(d => d.fatigueReports > 0).length, frustrationDays: ds.filter(d => d.frustrationReports > 0).length,
    caregiverAssistedSessions: ds.reduce((a, d) => a + d.assistedSessions, 0), independentSessions: ds.reduce((a, d) => a + d.independentSessions, 0),
    skippedDays: sch.filter(d => d.skipped).length, restByChoiceDays: sch.filter(d => d.restByChoice).length, pausedDays: ds.filter(d => d.paused).length,
    shorterRequests: ds.reduce((a, d) => a + d.shorterRequests, 0), technicalInterruptions: ds.reduce((a, d) => a + d.technical, 0)
  };
}
