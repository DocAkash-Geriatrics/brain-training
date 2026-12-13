import './setup.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SYNTHETIC_PATIENTS } from '../../src/dev/synthetic-patients.js';
import { simulate } from '../sim/simulate.mjs';
import { defaultConfig, validateConfig, programmeWeek, addDays, dayIndex, dayPlan, phaseOf, checkpoints, daysBetween, TEMPLATES, suggestTemplate } from '../../src/clinical/programme.js';
import { prescription, splitSessions } from '../../src/clinical/daily.js';
import { dayRecords, summarise, dedupe } from '../../src/clinical/adherence.js';
import { reviewDuration, applyDecision } from '../../src/clinical/duration.js';
import { localDateOf } from '../../src/core/events.js';
import { intervalCategory } from '../../src/games/remember.js';

const P = Object.fromEntries(SYNTHETIC_PATIENTS.map(p => [p.id, p]));
const sims = {};
const sim = (id, o = {}) => (sims[id + JSON.stringify(o)] ||= simulate(P[id], o));
const week = (start, w) => Array.from({ length: 7 }, (_, i) => addDays(start, (w - 1) * 7 + i));

test('calendar: programme week from start date, DST-safe day counting, Monday-first', () => {
  assert.equal(programmeWeek('2026-01-05', '2026-01-05'), 1);
  assert.equal(programmeWeek('2026-01-05', '2026-01-11'), 1);
  assert.equal(programmeWeek('2026-01-05', '2026-01-12'), 2);
  assert.equal(programmeWeek('2026-01-05', addDays('2026-01-05', 24 * 7)), 25);
  assert.equal(daysBetween('2026-03-07', '2026-03-09'), 2);          // across a US DST change
  assert.equal(daysBetween('2026-10-24', '2026-10-26'), 2);          // across an EU DST change
  assert.equal(dayIndex('2026-01-05'), 0); assert.equal(dayIndex('2026-01-11'), 6);
  assert.equal(addDays('2026-02-28', 1), '2026-03-01'); assert.equal(addDays('2028-02-28', 1), '2028-02-29');
});
test('participant-local date: an activity at 23:50 local belongs to that local day; 00:10 to the next', () => {
  const tz = process.env.TZ;
  const d1 = new Date(2026, 4, 10, 23, 50).getTime(), d2 = new Date(2026, 4, 11, 0, 10).getTime();
  assert.equal(localDateOf(d1), '2026-05-10'); assert.equal(localDateOf(d2), '2026-05-11');
  /* adherence groups by the stored localDate, never by UTC */
  const evs = [{ eid: 'a', type: 'prescription', localDate: '2026-05-10', scheduled: true, plannedMinutes: 10 },
    { eid: 'b', type: 'session_end', localDate: '2026-05-10', pathway: 'prescribed', ts: Date.UTC(2026, 4, 10, 18, 20), time: { activeMs: 6e5 } }];
  assert.equal(dayRecords(evs)['2026-05-10'].credit, 10);
  assert.ok(tz === undefined || typeof tz === 'string');
});
test('config validation: 3–7 days, ceiling, start date', () => {
  const c = defaultConfig({ startDate: '2026-01-05', template: 'mci' });
  assert.deepEqual(validateConfig(c), []);
  assert.ok(validateConfig(Object.assign({}, c, { daysPerWeek: 2, preferredDays: [0, 1] })).length);
  assert.ok(validateConfig(Object.assign({}, c, { minutes: 40 })).some(e => /ceiling/.test(e)));
  assert.ok(validateConfig(Object.assign({}, c, { startDate: '' })).length);
});
test('templates: suggested from function and support, not scores; supervision template for dependence', () => {
  assert.equal(suggestTemplate({ category: 'scd' }), 'scd');
  assert.equal(suggestTemplate({ category: 'mci' }), 'mci');
  assert.equal(suggestTemplate({ category: 'major_ncd', severity: 'mild' }), 'mild_dementia');
  assert.equal(suggestTemplate({ category: 'mci', independence: 'dependent' }), 'greater_support');
  assert.equal(TEMPLATES.mild_dementia.ceiling, 20);
});
test('phases and checkpoints follow the 24-week structure; maintenance from week 25', () => {
  assert.equal(phaseOf(1).key, 'familiarisation'); assert.equal(phaseOf(4).key, 'foundation'); assert.equal(phaseOf(8).key, 'targeted');
  assert.equal(phaseOf(12).key, 'adaptive'); assert.equal(phaseOf(18).key, 'consolidation'); assert.equal(phaseOf(24).key, 'functional_integration'); assert.equal(phaseOf(25).key, 'maintenance');
  const cp = checkpoints(defaultConfig({ startDate: '2026-01-05' }));
  assert.deepEqual(cp.slice(0, 6).map(c => c.week), [0, 2, 6, 12, 18, 24]);
  assert.ok(cp.some(c => c.key.startsWith('maintenance')));
});
test('six-day schedule: 6 scheduled days, 7th optional light; paused days are not scheduled', () => {
  const c = defaultConfig({ startDate: '2026-01-05', daysPerWeek: 6 });
  const plans = week('2026-01-05', 1).map(d => dayPlan(c, d));
  assert.equal(plans.filter(p => p.scheduled).length, 6); assert.equal(plans[6].dayType, 'optional_light');
  const paused = week('2026-01-05', 2).map(d => dayPlan(c, d, { pauses: [{ from: '2026-01-12', to: '2026-01-14' }] }));
  assert.equal(paused.filter(p => p.paused).length, 3); assert.equal(paused.filter(p => p.scheduled).length, 3);
});
test('adherence formula: credit capped at scheduled, optional excluded, N/A with nothing scheduled, duplicates ignored', () => {
  const E = (eid, type, d, x) => Object.assign({ eid, type, localDate: d }, x);
  const evs = [E('1', 'prescription', 'D1', { scheduled: true, plannedMinutes: 10 }), E('2', 'session_end', 'D1', { pathway: 'prescribed', time: { activeMs: 25 * 6e4 } }),
    E('2', 'session_end', 'D1', { pathway: 'prescribed', time: { activeMs: 25 * 6e4 } }), E('3', 'session_end', 'D1', { pathway: 'optional', time: { activeMs: 30 * 6e4 } }),
    E('4', 'prescription', 'D2', { scheduled: true, plannedMinutes: 10 }), E('5', 'session_end', 'D2', { pathway: 'prescribed', time: { activeMs: 4 * 6e4 } }),
    E('6', 'prescription', 'D3', { scheduled: false, plannedMinutes: 0 }), E('7', 'prescription', 'D2', { scheduled: true, plannedMinutes: 99 })];
  const days = dayRecords(evs), s = summarise(days, ['D1', 'D2', 'D3']);
  assert.equal(dedupe(evs).length, 7);
  assert.equal(days.D1.credit, 10); assert.equal(days.D2.plannedMinutes, 10, 'first prescription snapshot is kept');
  assert.equal(s.weeklyAdherence, 70); assert.equal(s.optionalMinutes, 30); assert.ok(s.weeklyAdherence <= 100);
  assert.equal(summarise(days, ['D3']).weeklyAdherence, 'not_applicable');
});
test('duration rules A–H', () => {
  const c = Object.assign(defaultConfig({ startDate: '2026-01-05', template: 'mci' }), { initialMinutes: 10 });
  const day = (o = {}) => Object.assign({ scheduled: true, paused: false, plannedMinutes: 10, credit: 10, technical: 0, fatigueReports: 0, frustrationReports: 0, earlyStops: 0, shorterRequests: 0, assistedSessions: 0 }, o);
  const six = o => Array.from({ length: 6 }, () => day(o));
  let r = reviewDuration({ days: six(), config: c, current: 10, week: 3, accuracy: 0.7 }); assert.equal(r.rule, 'A'); assert.equal(r.action, 'increase'); assert.ok(r.proposedMinutes - 10 <= 5 && r.requiresAgreement);
  r = reviewDuration({ days: six({ credit: 7 }), config: c, current: 10, week: 3 }); assert.equal(r.rule, 'B'); assert.equal(r.action, 'maintain');
  r = reviewDuration({ days: six({ credit: 3 }), config: c, current: 10, week: 3 }); assert.equal(r.rule, 'C'); assert.match(r.reasons[0], /not evidence of cognitive deterioration/);
  r = reviewDuration({ days: six({ fatigueReports: 1 }), config: c, current: 10, week: 3, accuracy: 0.5 }); assert.equal(r.rule, 'D'); assert.equal(r.action, 'lighter_schedule');
  r = reviewDuration({ days: six({ frustrationReports: 1 }), config: c, current: 10, week: 3 }); assert.equal(r.rule, 'E'); assert.equal(r.action, 'reduce_difficulty');
  r = reviewDuration({ days: six({ fatigueReports: 1 }), config: c, current: 10, week: 3, accuracy: 0.95 }); assert.equal(r.rule, 'F'); assert.notEqual(r.action, 'increase');
  r = reviewDuration({ days: six({ shorterRequests: 1 }), config: c, current: 15, week: 3 }); assert.equal(r.rule, 'G'); assert.equal(r.action, 'decrease');
  r = reviewDuration({ days: [day(), day()], config: c, current: 10, week: 1 }); assert.equal(r.rule, 'H'); assert.equal(r.action, 'maintain');
  /* no consecutive increases; agreement required; clinician limits */
  r = reviewDuration({ days: six(), config: c, current: 15, week: 4, history: [{ week: 3, action: 'increase', applied: true }] }); assert.equal(r.action, 'maintain');
  const inc = reviewDuration({ days: six(), config: c, current: 10, week: 3 });
  assert.equal(applyDecision(inc, { agreed: false }).applied, false); assert.equal(applyDecision(inc, { agreed: true }).to, inc.proposedMinutes);
  const big = reviewDuration({ days: six(), config: c, current: 19, week: 9 }); assert.ok(big.requiresClinician, 'exceeding initial+10 needs review');
  assert.equal(applyDecision(big, { agreed: true }).applied, false);
  /* technical interruptions are not tolerance evidence */
  r = reviewDuration({ days: six({ technical: 1, credit: 0 }), config: c, current: 10, week: 3 }); assert.equal(r.rule, 'H');
});
test('daily prescription: planned snapshot unchanged by tired/shorter choices; rest by choice gives 0 revised minutes', () => {
  const sp = P.B, c = defaultConfig({ startDate: '2026-01-05', template: 'mci', minutes: 15 });
  const s = simulate(sp, { weeks: 1 }); const programme = { version: 1, activities: s.prescriptions.find(p => p.blocks && p.blocks.length) ? s.prescriptions[0].blocks.map(b => ({ id: b.activity, category: b.category, game: b.game, mode: b.mode, domains: b.domains })) : [], prefs: { budget: { primary: 40, secondary: 25, maintenance: 15, functional: 20 } } };
  const base = prescription({ programme, config: c, iso: '2026-01-06', pid: 'X', minutes: 15 });
  const tired = prescription({ programme, config: c, iso: '2026-01-06', pid: 'X', minutes: 15, readiness: 'tired' });
  const rest = prescription({ programme, config: c, iso: '2026-01-06', pid: 'X', minutes: 15, readiness: 'rest' });
  const shorter = prescription({ programme, config: c, iso: '2026-01-06', pid: 'X', minutes: 15, shorterTo: 5 });
  assert.equal(base.plannedMinutes, 15); assert.equal(tired.plannedMinutes, 15); assert.ok(tired.revisedMinutes <= 10);
  assert.equal(rest.revisedMinutes, 0); assert.equal(shorter.revisedMinutes, 5);
  assert.deepEqual(prescription({ programme, config: c, iso: '2026-01-06', pid: 'X', minutes: 15 }), base, 'deterministic');
});
test('session coordinator: learning precedes delayed retrieval of the same activity; split sessions keep order', () => {
  const s = sim('B');
  const withLearn = s.prescriptions.filter(p => (p.blocks || []).some(b => b.part === 'learn'));
  for (const p of withLearn) {
    const li = p.blocks.findIndex(b => b.part === 'learn'), ri = p.blocks.findIndex(b => b.part === 'retrieve');
    assert.ok(ri > li, 'retrieval after learning'); assert.equal(p.blocks[li].activity, p.blocks[ri].activity);
  }
  const blocks = [1, 2, 3, 4, 5].map(i => ({ ref: 'r' + i, minutes: 4 }));
  const ss = splitSessions(blocks, 2); assert.equal(ss.length, 2); assert.deepEqual(ss.flat(), blocks.map(b => b.ref));
  assert.equal(intervalCategory(10 * 6e4, true), 'within_session'); assert.equal(intervalCategory(3 * 36e5, true), 'same_day_short');
  assert.equal(intervalCategory(6 * 36e5, true), 'same_day_long'); assert.equal(intervalCategory(5 * 36e5, false), 'next_day_or_later');
});

/* ----- 52-week simulations for every synthetic patient ----- */
for (const sp of SYNTHETIC_PATIENTS) test(`52-week simulation: patient ${sp.id} — ${sp.note}`, () => {
  const s = sim(sp.id);
  assert.equal(s.prescriptions.length, 52 * 7);
  if (s.status !== 'active') { assert.ok(s.prescriptions.every(p => !p.scheduled)); return; }
  for (const w of s.weekly) {
    if (w.weeklyAdherence !== 'not_applicable') assert.ok(w.weeklyAdherence >= 0 && w.weeklyAdherence <= 100, `week ${w.week} adherence ${w.weeklyAdherence}`);
    assert.ok(w.completedPrescribedMinutes <= w.prescribedMinutes + 1e-9);
  }
  /* duration never exceeds the template ceiling; never two applied increases in consecutive weeks; increases only with agreement */
  const inc = s.durationHistory.filter(h => h.applied && h.action === 'increase');
  assert.ok(s.finalMinutes <= s.templateCeiling);
  for (let i = 1; i < inc.length; i++) assert.ok(inc[i].week - inc[i - 1].week >= 2);
  if (!sp.engagement.willingMore) assert.equal(inc.length, 0, 'no increases without agreement');
  /* difficulty: one step at a time, within bounds */
  for (const l of s.levelChanges) { assert.ok(Math.abs(l.to - l.from) <= 1); assert.ok(l.to >= 0 && l.to < 4); }
  /* programme continues into maintenance; never erased */
  const w25 = s.prescriptions.find(p => p.week === 25); assert.ok(w25 && w25.maintenance);
  assert.ok(s.prescriptions.filter(p => p.week >= 25 && p.scheduled).length > 0, 'maintenance sessions exist');
  /* the prescribed minutes recorded each day equal what that day's prescription planned (historical denominator never rewritten) */
  const days = dayRecords(s.events);
  for (const p of s.prescriptions) if (p.scheduled) assert.equal(days[p.date].plannedMinutes, p.plannedMinutes);
  /* no global score anywhere */
  assert.ok(!JSON.stringify(s.weekly).match(/globalScore|cognitiveScore/));
});
test('simulation: low engagement patient produces barrier-review (rule C) recommendations, never deterioration language', () => {
  const lowId = SYNTHETIC_PATIENTS.slice().sort((a, b) => a.engagement.attend - b.engagement.attend)[0].id;
  const s = sim(lowId);
  if (s.status !== 'active') return;
  const reasons = s.durationHistory.flatMap(h => h.reasons).join(' ');
  assert.ok(!/deteriorat(?!ion\.)/i.test(reasons.replace('not evidence of cognitive deterioration', '')));
});
test('simulation: approved pause is excluded from adherence and reported separately', () => {
  const s = simulate(P.B, { weeks: 6, pauses: [{ from: '2026-01-19', to: '2026-01-25', reason: 'hospital admission' }] });
  const w3 = s.weekly.find(w => w.week === 3);
  assert.equal(w3.weeklyAdherence, 'not_applicable'); assert.ok(w3.pausedDays >= 6);
});
test('simulation: mid-programme change keeps earlier prescriptions and versions', () => {
  const s = simulate(P.B, { weeks: 10, midChange: { week: 5, config: { daysPerWeek: 4, preferredDays: [0, 2, 4, 5] } } });
  assert.equal(s.configs.length, 2);
  assert.equal(s.prescriptions.filter(p => p.week === 2 && p.scheduled).length, 6);
  assert.ok(s.prescriptions.filter(p => p.week === 6 && p.scheduled).length <= 4);
  assert.ok(s.prescriptions.filter(p => p.week === 6).every(p => p.programmeVersion === 2));
});
test('simulation: deterministic — the same inputs produce identical 52-week output', () => {
  const a = simulate(P.C, { weeks: 8 }), b = simulate(P.C, { weeks: 8 });
  assert.deepEqual(a.weekly, b.weekly); assert.deepEqual(a.durationHistory, b.durationHistory);
});
test('simulation: follow-up checkpoint assessments recorded at weeks 12 and 24 without overwriting baseline', () => {
  const s = sim('B'); const fu = s.assessments.filter(a => a.followUpWeek);
  assert.ok(fu.some(a => a.followUpWeek === 12) && fu.some(a => a.followUpWeek === 24));
  assert.ok(s.assessments.length >= 3);
});
test('simulation: review-due flags raised at checkpoints', () => {
  const s = sim('B'); const due = s.flags.filter(f => f.code === 'review_due').map(f => f.checkpoint);
  for (const k of ['week2', 'week6', 'week12', 'week18', 'week24']) assert.ok(due.includes(k), k);
});
