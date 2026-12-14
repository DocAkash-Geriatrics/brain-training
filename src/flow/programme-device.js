/* Device side of the longitudinal programme (10.5). The device holds only the approved programme timeline (versioned
   segments of activities and schedule, clinician duration approvals, pauses) — never assessment results.
   - Every local date's prescription comes from the schedule ledger (src/clinical/ledger.js), i.e. from the complete
     weekly plan of the segment in force on that date. Later revisions never rewrite earlier dates.
   - The ledger is written once per date as a 'prescription' event with a deterministic id (rx|<clinic pid>|<date>),
     including days on which the app was not opened, with no time limit. Re-recording after storage loss or on a new
     device produces the same ids, which the local store and the server de-duplicate.
   - Same-day participant choices (readiness, shorter session) are stored separately as revisions.
   - Duration changes agreed by the participant are dated timeline entries, effective from the day they are agreed. */
import * as store from '../core/store.js';
import { record, base, localDateOf } from '../core/events.js';
import { plannedDay, revisedDay, timelineFromProgramme, segmentOn, minutesOn, LEDGER_VERSION } from '../clinical/ledger.js';
import { splitSessions, nextBlock } from '../clinical/daily.js';
import { addDays, programmeWeek } from '../clinical/programme.js';
import { dayRecords, summarise } from '../clinical/adherence.js';
import { reviewDuration, applyDecision } from '../clinical/duration.js';

export const hasProgramme = me => !!(me && me.plan && me.plan.programme && me.plan.programme.config);
const SK = me => store.k(me.id, 'programme');
const cpid = me => me.plan.clinicalPid || me.plan.label || me.id;
function state(me) {
  let st = store.get(SK(me), null);
  if (st && st.schema === 'prog-state-2') return st;
  const ds = (me.plan && me.plan.deviceState) || {};
  /* first use on this device (or after storage loss): rebuild from the server's record of earlier decisions */
  st = { schema: 'prog-state-2', ledgerThrough: null, readiness: {}, shorter: {}, durations: (ds.durations || []).slice(), history: (ds.history || []).slice(), reviewedWeek: ds.reviewedWeek || 0, pendingQuestion: null };
  store.set(SK(me), st); return st;
}
const save = (me, st) => store.set(SK(me), st);
export function timeline(me) {
  const P = me.plan.programme, st = state(me);
  const tl = P.timeline ? Object.assign({}, P.timeline, { pid: cpid(me) }) : timelineFromProgramme({ pid: cpid(me), programme: P, config: P.config, minutes: P.minutes, pauses: P.pauses || [], discontinuedOn: P.discontinuedOn || null });
  const merged = [...(tl.durations || []), ...st.durations.filter(d => !(tl.durations || []).some(x => x.from === d.from && x.minutes === d.minutes))].sort((a, b) => a.from.localeCompare(b.from));
  return Object.assign({}, tl, { durations: merged });
}
const rxEvent = (me, p, today) => base('prescription', { eid: `rx|${cpid(me)}|${p.date}`, localDate: p.date, date: p.date, backfilled: p.date !== today, ledgerVersion: LEDGER_VERSION, weeklyVersion: p.weeklyVersion,
  scheduled: p.scheduled, paused: p.paused, plannedSeconds: p.plannedSeconds, plannedMinutes: p.plannedSeconds / 60, dayType: p.dayType, week: p.week, phase: p.phase, maintenance: p.maintenance,
  programmeVersion: p.programmeVersion, scheduleVersion: p.scheduleVersion, segmentFrom: p.segmentFrom,
  blocks: (p.blocks || []).map(b => ({ ref: b.ref, activity: b.activity, category: b.category, part: b.part || null, role: b.role, seconds: b.seconds, repeatReason: b.repeatReason || null })) });
/* write the ledger for every date not yet written, up to `through` (inclusive), in one store write */
function writeLedger(me, st, through, today) {
  const tl = timeline(me), start = tl.startDate;
  if (through < start) return 0;
  let d = st.ledgerThrough ? addDays(st.ledgerThrough, 1) : start;
  const list = [];
  for (; d <= through; d = addDays(d, 1)) list.push(rxEvent(me, plannedDay(tl, d), today));
  if (list.length) { record(list); st.ledgerThrough = through; save(me, st); }
  return list.length;
}
export function ensureLedger(me, ms = Date.now()) { const st = state(me), iso = localDateOf(ms); return writeLedger(me, st, iso, iso); }

const sessionEnds = (evs, iso, pathway) => evs.filter(e => e.type === 'session_end' && e.localDate === iso && (!pathway || e.pathway === pathway));
const activeSec = e => ((e.time && (e.time.activeMs || 0) + (e.time.guidedMs || 0)) || 0) / 1000;
const doneRefs = (iso, evs) => [...new Set(sessionEnds(evs, iso, 'prescribed').filter(e => e.blockRef && (e.completed || e.endReason === 'time_budget_reached')).map(e => e.blockRef))];

/* everything the home screen needs for today */
export function today(me, ms = Date.now()) {
  const iso = localDateOf(ms), st = state(me), tl = timeline(me);
  writeLedger(me, st, addDays(iso, -1), iso);
  const question = weeklyQuestion(me, st, iso, tl);
  if (!question) writeLedger(me, st, iso, iso);
  const planned = plannedDay(tl, iso), p = revisedDay(planned, { readiness: st.readiness[iso] || null, shorterTo: st.shorter[iso] ?? null });
  const seg = segmentOn(tl, iso);
  if (p.blocks && p.blocks.length) p.sessions = splitSessions(p.blocks, seg.config.sessionsPerDay || 1);
  const evs = store.events(me.id), done = doneRefs(iso, evs);
  const next = nextBlock(p, done);
  const prescribedSec = Math.round(sessionEnds(evs, iso, 'prescribed').reduce((a, e) => a + activeSec(e), 0));
  const optionalSec = Math.round(sessionEnds(evs, iso, 'optional').reduce((a, e) => a + activeSec(e), 0));
  const targetSec = p.scheduled ? p.revisedSeconds : 0;
  const creditedSec = Math.min(prescribedSec, targetSec);
  const remainingBlocks = (p.blocks || []).filter(b => !done.includes(b.ref));
  const week = tl.startDate <= iso ? programmeWeek(tl.startDate, iso) : 0;
  const weekStart = week ? addDays(tl.startDate, (week - 1) * 7) : iso;
  const days = Array.from({ length: 7 }, (_, i) => { const d = addDays(weekStart, i), q = plannedDay(tl, d), pm = sessionEnds(evs, d, 'prescribed').reduce((a, e) => a + activeSec(e), 0); return { date: d, scheduled: q.scheduled, paused: q.paused, practised: pm >= 60, today: d === iso, future: d > iso, blocks: q.blocks.length }; });
  return { iso, week, prescription: p, planned, readiness: st.readiness[iso] || null, next, done, remainingBlocks,
    allDone: p.scheduled && p.revisedSeconds > 0 && !next && (p.blocks || []).length > 0,
    progress: { targetSeconds: targetSec, creditedSeconds: creditedSec, rawPrescribedSeconds: prescribedSec, remainingSeconds: Math.max(0, remainingBlocks.reduce((a, b) => a + b.seconds, 0)), optionalSeconds: optionalSec, completedBlocks: done.length, totalBlocks: (p.blocks || []).length },
    prescribedMinutesToday: Math.round(prescribedSec / 60), optionalMinutesToday: Math.round(optionalSec / 60), days, notStarted: iso < tl.startDate, startDate: tl.startDate, question, sessionsPerDay: seg.config.sessionsPerDay || 1 };
}
export function setReadiness(me, response, ms = Date.now()) {
  const st = state(me), iso = localDateOf(ms); st.readiness[iso] = response; save(me, st);
  record(base('readiness', { localDate: iso, response }));
  const p = revisedDay(plannedDay(timeline(me), iso), { readiness: response, shorterTo: st.shorter[iso] ?? null });
  if (response !== 'ready' || st.shorter[iso] != null) record(base('prescription_revised', { localDate: iso, revisedSeconds: p.revisedSeconds, revisedMinutes: p.revisedSeconds / 60, reason: p.choiceReason, source: 'participant' }));
}
export function setShorter(me, minutes, ms = Date.now()) {
  const st = state(me), iso = localDateOf(ms); st.shorter[iso] = minutes; save(me, st);
  record(base('shorter_session_request', { localDate: iso, minutes, seconds: minutes * 60 }));
  const p = revisedDay(plannedDay(timeline(me), iso), { readiness: st.readiness[iso] || null, shorterTo: minutes });
  record(base('prescription_revised', { localDate: iso, revisedSeconds: p.revisedSeconds, revisedMinutes: p.revisedSeconds / 60, reason: p.choiceReason, source: 'participant' }));
}
/* the block the participant starts is remembered so that play() runs it as prescribed training; a block already
   completed today is never restarted for credit (it runs as optional practice instead) */
export function startBlock(me, block, iso) { store.set(store.k(me.id, 'activeBlock'), { ref: block.ref, iso, seconds: block.seconds, minutes: block.seconds / 60, game: block.game, mode: block.mode, part: block.part || null }); }
export function takeActiveBlock(me, gid, mid, part, ms = Date.now()) {
  const k = store.k(me.id, 'activeBlock'), b = store.get(k, null); store.del(k);
  if (!b || b.game !== gid || b.mode !== mid || (b.part || null) !== (part || null) || b.iso !== localDateOf(ms)) return null;
  if (doneRefs(b.iso, store.events(me.id)).includes(b.ref)) return null;
  return b;
}

/* ---------- weekly duration review (rules A–H), once per completed programme week ---------- */
function weeklyQuestion(me, st, iso, tl) {
  if (iso < tl.startDate) return null;
  const week = programmeWeek(tl.startDate, iso);
  if (st.pendingQuestion && st.pendingQuestion.forWeek === week - 1) return st.pendingQuestion;
  if (week < 2 || st.reviewedWeek >= week - 1) return null;
  const evs = store.events(me.id), days = dayRecords(evs), from = addDays(tl.startDate, (week - 2) * 7);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const trials = evs.filter(e => e.type === 'trial' && e.scored && e.pathway === 'prescribed' && dates.includes(e.localDate) && e.correct != null);
  const accuracy = trials.length >= 10 ? trials.filter(t => t.correct).length / trials.length : null;
  const seg = segmentOn(tl, iso), current = minutesOn(tl, seg, iso);
  const rec = reviewDuration({ days: dates.map(d => days[d]), config: Object.assign({}, seg.config, { initialMinutes: seg.minutes ?? seg.config.minutes }), current, history: st.history, week: week - 1, accuracy });
  const summary = summarise(days, dates);
  st.reviewedWeek = week - 1;
  if ((rec.action === 'increase' && !rec.requiresClinician) || rec.action === 'decrease') { st.pendingQuestion = Object.assign({ forWeek: week - 1, summary, scheduleVersion: seg.scheduleVersion }, rec); save(me, st); return st.pendingQuestion; }
  const dec = applyDecision(rec, {});
  record(base('duration_review', Object.assign({ localDate: iso, weekly: summary, scheduleVersion: seg.scheduleVersion }, dec, { clinicianReviewRequested: !!rec.requiresClinician || ['lighter_schedule', 'reduce_difficulty'].includes(rec.action) || rec.rule === 'C' })));
  st.history.push({ week: week - 1, action: rec.action, applied: false }); save(me, st); return null;
}
export function answerQuestion(me, agreed, ms = Date.now()) {
  const st = state(me), q = st.pendingQuestion; if (!q) return;
  const iso = localDateOf(ms), dec = applyDecision(q, { agreed });
  record(base('duration_review', Object.assign({ localDate: iso, weekly: q.summary, scheduleVersion: q.scheduleVersion, effectiveFrom: dec.applied ? iso : null }, dec, { clinicianReviewRequested: false })));
  if (dec.applied) st.durations.push({ from: iso, minutes: dec.to, scheduleVersion: q.scheduleVersion, source: 'participant' });
  st.history.push({ week: q.forWeek, action: q.action, applied: dec.applied }); st.pendingQuestion = null; save(me, st);
}
export function currentMinutes(me, ms = Date.now()) { const tl = timeline(me), iso = localDateOf(ms); return minutesOn(tl, segmentOn(tl, iso), iso); }
