/* Device side of the longitudinal programme (spec §19–§29). The device holds only the approved programme (activities,
   schedule configuration, current minutes, pauses) — never assessment results. It computes each local day's prescription
   with the same pure functions the clinic uses, records one frozen 'prescription' event per local date (including
   days on which the app was not opened, so missed days stay in the denominator), the participant's same-day choices,
   and the weekly duration review with the participant's agreement. */
import * as store from '../core/store.js';
import { record, base, localDateOf } from '../core/events.js';
import { prescription, nextBlock } from '../clinical/daily.js';
import { addDays, programmeWeek, PROGRAMME_VERSION } from '../clinical/programme.js';
import { dayRecords, summarise } from '../clinical/adherence.js';
import { reviewDuration, applyDecision } from '../clinical/duration.js';

export const hasProgramme = me => !!(me && me.plan && me.plan.programme && me.plan.programme.config);
const SK = me => store.k(me.id, 'programme');
function state(me) {
  const P = me.plan.programme, st = store.get(SK(me), null);
  const sv = P.scheduleVersion || P.version;
  if (st && st.scheduleVersion === sv) return st;
  /* a new clinician schedule version: its minutes replace the device's adapted minutes; earlier records are kept */
  const fresh = { scheduleVersion: sv, minutes: P.minutes ?? P.config.minutes, readiness: {}, shorter: {}, logged: (st && st.logged) || {}, history: (st && st.history) || [], reviewedWeek: (st && st.reviewedWeek) || 0, pendingQuestion: null };
  store.set(SK(me), fresh); return fresh;
}
const save = (me, st) => store.set(SK(me), st);
const progObj = P => ({ version: P.version, activities: P.activities, prefs: P.prefs });
function px(me, st, iso, choices = true) {
  const P = me.plan.programme;
  return prescription({ programme: progObj(P), config: P.config, iso, pid: me.plan.clinicalPid, minutes: st.minutes, pauses: P.pauses || [], discontinuedOn: P.discontinuedOn || null,
    readiness: choices ? st.readiness[iso] || null : null, shorterTo: choices ? st.shorter[iso] ?? null : null });
}
/* make sure every local date from the programme start (or the last logged date) to today has its frozen prescription */
function logPrescriptions(me, st, today) {
  const P = me.plan.programme, start = P.config.startDate;
  if (today < start) return;
  const dates = Object.keys(st.logged).sort(); let d = dates.length ? addDays(dates[dates.length - 1], 1) : start;
  if (d < addDays(today, -60)) d = addDays(today, -60);
  let n = 0;
  for (; d <= today && n < 70; d = addDays(d, 1), n++) {
    const p = px(me, st, d, false);
    record(base('prescription', { localDate: d, date: d, backfilled: d !== today, scheduled: p.scheduled, paused: p.paused, plannedMinutes: p.plannedMinutes, dayType: p.dayType, week: p.week, phase: p.phase, maintenance: p.maintenance, programmeVersion: P.version, scheduleVersion: st.scheduleVersion, programmeAlgorithm: PROGRAMME_VERSION, dailyAlgorithm: p.version, blocks: (p.blocks || []).map(b => ({ ref: b.ref, activity: b.activity, category: b.category, part: b.part || null, role: b.role, minutes: b.minutes })) }));
    st.logged[d] = true;
  }
  save(me, st);
}
const doneRefs = (iso, evs) => evs.filter(e => e.type === 'session_end' && e.pathway === 'prescribed' && e.localDate === iso && e.blockRef && (e.completed || e.endReason === 'time_budget_reached')).map(e => e.blockRef);
const activeMin = (iso, evs, pathway) => evs.filter(e => e.type === 'session_end' && e.localDate === iso && (pathway ? e.pathway === pathway : true)).reduce((a, e) => a + (((e.time && (e.time.activeMs || 0) + (e.time.guidedMs || 0)) || 0) / 60000), 0);

/* everything the home screen needs for today */
export function today(me, ms = Date.now()) {
  const iso = localDateOf(ms), st = state(me), P = me.plan.programme;
  logPrescriptions(me, st, iso);
  const p = px(me, st, iso), evs = store.events(me.id), done = doneRefs(iso, evs);
  const next = nextBlock(p, done);
  const week = P.config.startDate <= iso ? programmeWeek(P.config.startDate, iso) : 0;
  const weekStart = week ? addDays(P.config.startDate, (week - 1) * 7) : iso;
  const days = Array.from({ length: 7 }, (_, i) => { const d = addDays(weekStart, i), q = px(me, st, d, false), pm = activeMin(d, evs, 'prescribed'); return { date: d, scheduled: q.scheduled, paused: q.paused, practised: pm >= 1, today: d === iso, future: d > iso }; });
  return { iso, week, prescription: p, readiness: st.readiness[iso] || null, next, done, allDone: p.scheduled && p.revisedMinutes > 0 && !next && (p.blocks || []).length > 0,
    prescribedMinutesToday: Math.round(activeMin(iso, evs, 'prescribed')), optionalMinutesToday: Math.round(activeMin(iso, evs, 'optional')), days, notStarted: iso < P.config.startDate, startDate: P.config.startDate, question: weeklyQuestion(me, st, iso) };
}
export function setReadiness(me, response, ms = Date.now()) {
  const st = state(me), iso = localDateOf(ms); st.readiness[iso] = response; save(me, st);
  record(base('readiness', { localDate: iso, response }));
  const p = px(me, st, iso); if (response !== 'ready') record(base('prescription_revised', { localDate: iso, revisedMinutes: p.revisedMinutes, reason: p.choiceReason }));
}
export function setShorter(me, minutes, ms = Date.now()) {
  const st = state(me), iso = localDateOf(ms); st.shorter[iso] = minutes; save(me, st);
  record(base('shorter_session_request', { localDate: iso, minutes }));
  const p = px(me, st, iso); record(base('prescription_revised', { localDate: iso, revisedMinutes: p.revisedMinutes, reason: p.choiceReason }));
}
/* the block the participant is about to start is remembered so that play() runs it as prescribed training */
export function startBlock(me, block, iso) { store.set(store.k(me.id, 'activeBlock'), { ref: block.ref, iso, minutes: block.minutes, game: block.game, mode: block.mode, part: block.part || null }); }
export function takeActiveBlock(me, gid, mid, part, ms = Date.now()) {
  const k = store.k(me.id, 'activeBlock'), b = store.get(k, null); store.del(k);
  if (b && b.game === gid && b.mode === mid && (b.part || null) === (part || null) && b.iso === localDateOf(ms)) return b;
  return null;
}

/* ---------- weekly duration review (rules A–H), once per completed programme week ---------- */
function weeklyQuestion(me, st, iso) {
  const P = me.plan.programme; if (iso < P.config.startDate) return null;
  const week = programmeWeek(P.config.startDate, iso);
  if (st.pendingQuestion && st.pendingQuestion.forWeek === week - 1) return st.pendingQuestion;
  if (week < 2 || st.reviewedWeek >= week - 1) return null;
  const evs = store.events(me.id), days = dayRecords(evs), from = addDays(P.config.startDate, (week - 2) * 7);
  const dates = Array.from({ length: 7 }, (_, i) => addDays(from, i));
  const trials = evs.filter(e => e.type === 'trial' && e.scored && e.pathway === 'prescribed' && dates.includes(e.localDate) && e.correct != null);
  const accuracy = trials.length >= 10 ? trials.filter(t => t.correct).length / trials.length : null;
  const rec = reviewDuration({ days: dates.map(d => days[d]), config: Object.assign({}, P.config, { initialMinutes: P.config.minutes }), current: st.minutes, history: st.history, week: week - 1, accuracy });
  const summary = summarise(days, dates);
  st.reviewedWeek = week - 1;
  if ((rec.action === 'increase' && !rec.requiresClinician) || rec.action === 'decrease') { st.pendingQuestion = Object.assign({ forWeek: week - 1, summary }, rec); save(me, st); return st.pendingQuestion; }
  const dec = applyDecision(rec, {});
  record(base('duration_review', Object.assign({ localDate: iso, weekly: summary }, dec, { clinicianReviewRequested: !!rec.requiresClinician || ['lighter_schedule', 'reduce_difficulty'].includes(rec.action) || rec.rule === 'C' })));
  st.history.push({ week: week - 1, action: rec.action, applied: false }); save(me, st); return null;
}
export function answerQuestion(me, agreed, ms = Date.now()) {
  const st = state(me), q = st.pendingQuestion; if (!q) return;
  const dec = applyDecision(q, { agreed });
  record(base('duration_review', Object.assign({ localDate: localDateOf(ms), weekly: q.summary }, dec, { clinicianReviewRequested: false })));
  if (dec.applied) st.minutes = dec.to;
  st.history.push({ week: q.forWeek, action: q.action, applied: dec.applied }); st.pendingQuestion = null; save(me, st);
}
export const currentMinutes = me => state(me).minutes;
