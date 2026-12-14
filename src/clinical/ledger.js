/* Schedule ledger (10.5, 'ledger-1.0'): deterministic reconstruction of what was prescribed on ANY date of the programme,
   from the versioned history alone. Used by the device (for today and for back-filling days the app was not opened, with
   no time limit), by the clinician dashboard and by the simulations.

   timeline = {
     pid,                       // pseudonymous clinic id (scheduling seed)
     startDate,                 // programme start (local ISO date)
     segments: [ { from, programmeVersion, scheduleVersion, config, activities, allocation, minutes, source } ]   // sorted by from
     durations: [ { from, minutes, scheduleVersion, source } ]   // participant-agreed or clinician-approved duration changes
     pauses:    [ { from, to, reason, recordedAt } ]                // clinician-authorised
     discontinuedOn
   }
   A new segment (programme or schedule revision) takes effect from its `from` date; earlier dates keep the segment that was
   in force then, so a later revision never rewrites earlier weeks. Within a segment, duration changes take effect from
   their own `from` date. */
import { weeklyPlan, trimBlocks, DEFAULT_ALLOCATION, WEEKLY_VERSION, hash } from './weekly.js';
import { addDays, programmeWeek, phaseOf, phaseBudget, isPaused, DAY_TYPES } from './programme.js';
import { ACTIVITY } from './catalogue.js';

export const LEDGER_VERSION = 'ledger-1.0';
const dayIdx = iso => { const [y, m, d] = iso.split('-').map(Number); return (new Date(y, m - 1, d).getDay() + 6) % 7; };
export const segmentOn = (tl, iso) => { let s = tl.segments[0]; for (const x of tl.segments) if (x.from <= iso) s = x; return s; };
export function minutesOn(tl, seg, iso) {
  let m = seg.minutes ?? seg.config.minutes;
  for (const d of tl.durations || []) if (d.from >= seg.from && d.from <= iso && (d.scheduleVersion == null || d.scheduleVersion === seg.scheduleVersion)) m = d.minutes;
  return Math.min(m, seg.config.ceiling ?? m);
}
/* scheduled seconds for one date under a given segment */
export function dayUnder(tl, seg, iso) {
  const c = seg.config, start = tl.startDate;
  if (iso < start) return { date: iso, before: true, scheduled: false, seconds: 0, dayType: 'before_start' };
  const week = programmeWeek(start, iso), maint = week > (c.plannedWeeks || 24);
  if (tl.discontinuedOn && iso >= tl.discontinuedOn) return { date: iso, week, scheduled: false, seconds: 0, dayType: 'discontinued', discontinued: true };
  const days = maint && c.maintenance ? (c.preferredDays || []).slice(0, c.maintenance.daysPerWeek) : c.preferredDays;
  const onDay = days.includes(dayIdx(iso)), paused = onDay && isPaused(iso, tl.pauses || []);
  const minutes = maint && c.maintenance && c.maintenance.minutes ? Math.min(c.maintenance.minutes, c.ceiling) : minutesOn(tl, seg, iso);
  const dayType = !onDay ? (c.seventhDay === 'optional_light' && !maint ? 'optional_light' : 'rest') : paused ? 'paused' : c.dayType || 'standard';
  return { date: iso, week, phase: phaseOf(week).key, maintenance: maint, scheduled: onDay && !paused, paused, dayType, seconds: onDay && !paused ? minutes * 60 : 0, minutes: onDay && !paused ? minutes : 0 };
}
/* a segment is identified by its versions AND a digest of its content, so two timelines whose versions coincide but
   whose contents differ can never share a cached week plan */
const segDigest = new WeakMap();
const segKey = s => {
  if (!segDigest.has(s)) segDigest.set(s, hash(JSON.stringify([s.config, s.minutes, s.allocation, (s.activities || []).map(a => [a.id, a.category, !!a.repeat])])));
  return `${s.programmeVersion}|${s.scheduleVersion}|${s.from}|${segDigest.get(s)}`;
};
/* memoised week plans; a timeline digest makes the cache safe across timelines */
const memo = new Map();
export function timelineKey(tl) {
  return [tl.pid, tl.startDate, tl.discontinuedOn || '', tl.segments.map(segKey).join(';'), (tl.durations || []).map(d => `${d.from}:${d.minutes}:${d.scheduleVersion}`).join(';'), (tl.pauses || []).map(p => `${p.from}:${p.to}`).join(';')].join('#');
}
/* the full week `week` as planned under segment `seg` (all seven real day budgets) */
export function weekUnder(tl, seg, week) {
  const tk = timelineKey(tl), key = tk + '@' + segKey(seg) + '@' + week;
  if (memo.has(key)) return memo.get(key);
  /* carry and variety history come from the previous week as it was planned under the segment in force at its start */
  let carryIn = {}, history = [];
  if (week > 1) {
    const prevStart = addDays(tl.startDate, (week - 2) * 7), ps = segmentOn(tl, prevStart);
    const prev = weekUnder(tl, ps, week - 1);
    if (prev.status === 'OK' && ps.programmeVersion === seg.programmeVersion) { carryIn = prev.carryOut; history = prev.history; }
    else if (prev.status === 'OK') history = prev.history;
  }
  const dates = Array.from({ length: 7 }, (_, i) => addDays(tl.startDate, (week - 1) * 7 + i));
  const days = dates.map(d => dayUnder(tl, seg, d));
  const ph = phaseOf(week);
  const acts = phaseFilter(ph.key, seg.activities);
  const plan = weeklyPlan({ pid: tl.pid, programmeVersion: seg.programmeVersion, scheduleVersion: seg.scheduleVersion, week, phase: ph.key,
    days: days.map(d => ({ date: d.date, seconds: d.seconds, scheduled: d.scheduled })), activities: acts,
    allocation: phaseBudget(ph.key, seg.allocation || DEFAULT_ALLOCATION), carryIn, history, catalogue: ACTIVITY });
  plan.dayInfo = days;
  if (memo.size > 5000) memo.clear();
  memo.set(key, plan);
  return plan;
}
/* familiarisation favours familiar or supported activities, when there are any in each category */
function phaseFilter(phaseKey, activities) {
  if (phaseKey !== 'familiarisation') return activities;
  const out = [];
  const cats = [...new Set(activities.map(a => a.category))];
  for (const c of cats) { const all = activities.filter(a => a.category === c), fam = all.filter(a => ACTIVITY[a.id] && (ACTIVITY[a.id].familiar || ACTIVITY[a.id].supported)); out.push(...(fam.length ? fam : all)); }
  return out;
}
/* the planned (original) prescription for one date */
export function plannedDay(tl, iso) {
  const seg = segmentOn(tl, iso);
  const info = dayUnder(tl, seg, iso);
  const base = { ledgerVersion: LEDGER_VERSION, weeklyVersion: WEEKLY_VERSION, date: iso, week: info.week || 0, phase: info.phase || null, maintenance: !!info.maintenance, dayType: info.dayType,
    scheduled: info.scheduled, paused: !!info.paused, plannedSeconds: info.seconds, plannedMinutes: info.seconds / 60, programmeVersion: seg.programmeVersion, scheduleVersion: seg.scheduleVersion, segmentFrom: seg.from };
  if (!info.scheduled) return Object.assign(base, { blocks: [] });
  const w = weekUnder(tl, seg, info.week);
  if (w.status !== 'OK') return Object.assign(base, { status: w.status, blocks: [] });
  const day = w.days[(Math.round((Date.parse(iso + 'T12:00:00Z') - Date.parse(tl.startDate + 'T12:00:00Z')) / 864e5)) % 7];
  return Object.assign(base, { status: 'OK', blocks: day.blocks.map(b => Object.assign({}, b)) });
}
/* today's prescription with the participant's same-day choices applied (the planned snapshot is unchanged) */
export function revisedDay(planned, { readiness = null, shorterTo = null } = {}) {
  let revised = planned.plannedSeconds, reason = [], easier = false;
  if (!planned.scheduled) return Object.assign({}, planned, { revisedSeconds: 0, revisedMinutes: 0 });
  if (readiness === 'rest') { revised = 0; reason.push('participant chose rest'); }
  if (readiness === 'tired') { revised = Math.min(revised, DAY_TYPES.light.range[1] * 60); reason.push('participant tired: lighter session'); }
  if (readiness === 'easier') { easier = true; reason.push('participant asked for something easier'); }
  if (shorterTo != null) { revised = Math.min(revised, Math.round(shorterTo * 60)); reason.push('participant asked for a shorter session'); }
  let blocks = trimBlocks(planned.blocks || [], revised);
  if (easier) blocks = blocks.map(b => { const a = ACTIVITY[b.activity]; if (a && a.supported) return b; return Object.assign({}, b, { easierRequested: true }); });
  return Object.assign({}, planned, { revisedSeconds: revised, revisedMinutes: revised / 60, readiness, choiceReason: reason.join('; ') || null, lowerDifficulty: easier, blocks });
}
/* build a single-segment timeline from the legacy (10.4) programme fields */
export function timelineFromProgramme({ pid, programme, config, minutes, pauses = [], durations = [], discontinuedOn = null, history = null }) {
  if (history && history.length) return { pid, startDate: config.startDate, segments: history.slice().sort((a, b) => a.from.localeCompare(b.from)), durations, pauses, discontinuedOn };
  return { pid, startDate: config.startDate, segments: [{ from: config.startDate, programmeVersion: programme.version || 1, scheduleVersion: programme.scheduleVersion || 1, config, activities: programme.activities, allocation: (programme.prefs && programme.prefs.budget) || DEFAULT_ALLOCATION, minutes: minutes ?? config.minutes, source: 'single' }], durations, pauses, discontinuedOn };
}
/* the ledger for a range of dates (inclusive): one compact record per date */
export function ledgerRange(tl, fromIso, toIso) {
  const out = [];
  for (let d = fromIso; d <= toIso; d = addDays(d, 1)) out.push(plannedDay(tl, d));
  return out;
}
