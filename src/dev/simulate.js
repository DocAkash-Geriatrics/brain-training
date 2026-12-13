/* Longitudinal simulator (spec §35), development and tests only. Used by the unit tests (52 weeks) and by the clinician
   dashboard to show synthetic patients' device data without storing it. Injectable clock (an ISO start date; every day is simulated explicitly),
   seeded engagement, and the REAL programme/daily/adherence/duration/difficulty/flags modules. Synthetic only. */
import { run } from '../clinical/pipeline.js';
import { defaultConfig, suggestTemplate, addDays, dayPlan, checkpoints, programmeWeek, TEMPLATES } from '../clinical/programme.js';
import { prescription } from '../clinical/daily.js';
import { dayRecords, summarise } from '../clinical/adherence.js';
import { reviewDuration, applyDecision } from '../clinical/duration.js';
import { eligibility, recommend, decideTransition } from '../core/transition.js';
import { reviewFlags } from '../clinical/flags.js';
import { evaluateMoca } from '../clinical/moca.js';
import { eligibleActivities, weekSchedule } from '../clinical/scheduler.js';

function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const STEPS = 4;   // simulated difficulty steps per activity

export function simulate(sp, { weeks = 52, start = '2026-01-05', engagement = null, pauses = [], midChange = null, followUps = [12, 24], tz = 330, seed = 1, config: cfgIn = null, untilDate = null } = {}) {
  const eng = Object.assign({}, sp.engagement, engagement || {});
  const r = run({ pid: 'SIM-' + sp.id, clinical: sp.clinical, moca: sp.moca, cantab: sp.cantab, prefs: sp.prefs || {} });
  const rnd = mulberry(seed * 7919 + sp.id.charCodeAt(0));
  const template = suggestTemplate(sp.clinical);
  let config = cfgIn ? Object.assign({}, cfgIn, { startDate: start }) : defaultConfig({ startDate: start, template, clinical: sp.clinical }); config.initialMinutes = config.minutes;
  let programme = { version: 1, activities: eligibleActivities(r.plan), prefs: { budget: r.plan.prefs.budget } };
  const out = { id: sp.id, template, events: [], prescriptions: [], durationHistory: [], levelChanges: [], assessments: [r.moca, r.cantab].filter(Boolean), configs: [{ fromWeek: 1, config: JSON.parse(JSON.stringify(config)) }], status: eligibleActivities(r.plan).length ? 'active' : 'NO_ELIGIBLE_ACTIVITY', weekly: [], flags: [] };
  if (out.status !== 'active') { for (let d = 0; d < weeks * 7; d++) out.prescriptions.push({ date: addDays(start, d), scheduled: false, blocks: [] }); return out; }
  let minutes = config.minutes, eid = 0;
  const level = {}; for (const a of programme.activities) level[a.id] = 0;
  const ev = (iso, type, extra) => { const e = Object.assign({ eid: sp.id + '-' + (++eid), type, localDate: iso, tzOffsetMin: tz, ts: Date.parse(iso + 'T09:00:00Z') + eid }, extra); out.events.push(e); return e; };
  for (let d = 0; d < weeks * 7; d++) {
    const iso = addDays(start, d), week = programmeWeek(start, iso);
    if (untilDate && iso > untilDate) break;
    if (midChange && week === midChange.week && !out.changed) { config = Object.assign({}, config, midChange.config || {}); programme = Object.assign({}, programme, { version: 2 }); out.changed = iso; out.configs.push({ fromWeek: week, config: JSON.parse(JSON.stringify(config)) }); }
    if (followUps.includes(week) && dayPlan(config, iso).week === week && (d % 7 === 0) && sp.moca && sp.moca.level !== 'A') {
      const fu = Object.assign({}, sp.moca, { date: iso }); out.assessments.push({ data: { type: 'moca', date: iso, result: evaluateMoca(fu) }, followUpWeek: week });
    }
    const readiness = rnd() < eng.fatigue ? 'tired' : (rnd() < 0.02 ? 'rest' : 'ready');
    const px = prescription({ programme, config, iso, pid: 'SIM-' + sp.id, minutes, pauses });
    out.prescriptions.push(px);
    ev(iso, 'prescription', { date: iso, scheduled: px.scheduled, paused: px.paused, plannedMinutes: px.plannedMinutes, dayType: px.dayType, programmeVersion: px.programmeVersion, week: px.week, phase: px.phase });
    if (px.scheduled && rnd() < eng.attend) {
      ev(iso, 'readiness', { response: readiness });
      const px2 = readiness === 'ready' ? px : prescription({ programme, config, iso, pid: 'SIM-' + sp.id, minutes, pauses, readiness });
      if (readiness !== 'ready') ev(iso, 'prescription_revised', { revisedMinutes: px2.revisedMinutes });
      let todo = px2.revisedMinutes * eng.complete;
      for (const b of px2.blocks || []) {
        if (todo <= 0) break;
        const early = rnd() < eng.earlyStop, mins = Math.min(b.minutes, todo) * (early ? 0.5 : 1); todo -= mins;
        /* difficulty: 10 simulated trials per block at the engagement accuracy; the 10.1 transition rules decide */
        const res = Array.from({ length: 10 }, () => ({ correct: rnd() < eng.accuracy, chance: 0 }));
        const fb = rnd() < eng.frustration ? 'too_difficult' : null;
        if (fb) ev(iso, 'check_in', { response: 'too_difficult' });
        if (rnd() < eng.fatigue / 3) ev(iso, 'check_in', { response: 'tired' });
        const t = decideTransition({ current: level[b.activity] ?? 0, nSteps: STEPS, recommendation: recommend(eligibility(res), { minTrials: 6 }), feedback: fb, comprehension: 'demonstrated' });
        if (t.changed) out.levelChanges.push({ date: iso, week, activity: b.activity, from: t.from, to: t.final, reason: t.reason, recommended: t.recommended });
        level[b.activity] = t.final;
        const sid = sp.id + 's' + eid;
        ev(iso, 'session_start', { sid, pathway: 'prescribed', game: b.game, mode: b.mode, blockRef: b.ref, levelIndex: level[b.activity] ?? 0 });
        ev(iso, 'session_summary', { sid, game: b.game, mode: b.mode, pathway: 'prescribed', derived: { simulated: true, scoredTrials: res.length, correct: res.filter(x => x.correct).length } });
        ev(iso, 'session_end', { sid, pathway: 'prescribed', game: b.game, mode: b.mode, blockRef: b.ref, completed: !early, discontinuationReason: early ? 'participant_finished' : null, time: { activeMs: mins * 60000, guidedMs: 0, breakMs: 30000, idleMs: 0 }, caregiverAssisted: rnd() < eng.assisted });
      }
    }
    if (eng.optional && rnd() < 0.7) ev(iso, 'session_end', { pathway: 'optional', game: 'm5', mode: 'match', completed: true, time: { activeMs: eng.optional * 60000, guidedMs: 0 } });
    /* weekly duration review at the end of each programme week */
    if ((d + 1) % 7 === 0) {
      const days = dayRecords(out.events), dates = Array.from({ length: 7 }, (_, i) => addDays(iso, -i));
      const wkAcc = eng.accuracy;
      const rec = reviewDuration({ days: dates.map(x => days[x]), config, current: minutes, history: out.durationHistory, week, accuracy: wkAcc });
      const dec = applyDecision(rec, { agreed: eng.willingMore, clinicianApproved: false });
      out.durationHistory.push(Object.assign({ week, date: iso }, dec));
      ev(iso, 'duration_review', Object.assign({}, dec, { clinicianReviewRequested: !!rec.requiresClinician && rec.action === 'increase' || rec.rule === 'C' && week % 4 === 0 }));
      if (dec.applied) minutes = dec.to;
      out.weekly.push(Object.assign({ week }, summarise(days, dates)));
      const cps = checkpoints(config).map(c => Object.assign({}, c, { done: c.date < addDays(iso, -6) }));
      out.flags.push(...reviewFlags({ today: iso, events: out.events, days, approvals: [{ ts: Date.parse(start) }], checkpoints: cps.filter(c => c.date > addDays(iso, -7) && c.date <= iso) }).map(f => Object.assign({ week }, f)));
    }
  }
  out.finalMinutes = minutes; out.config = config; out.levels = level; out.templateCeiling = TEMPLATES[template].ceiling;
  return out;
}
