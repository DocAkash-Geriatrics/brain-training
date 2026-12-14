/* Scheduling-quality simulation (10.5, spec §9). Independent expected values: category targets are recomputed here from
   the budget arithmetic (weekly seconds × percentage ÷ sum of available percentages) and the calendar — the scheduler's
   own allocation functions are NOT used to compute expectations.
   Usage:  node sim/quality.mjs [outDir] [pids]      (CSV output) — the unit test imports the functions with fewer IDs. */
import '../unit/setup.mjs';
import fs from 'node:fs';
import { weeklyPlan, trimBlocks } from '../../src/clinical/weekly.js';
import { plannedDay } from '../../src/clinical/ledger.js';
import { ACTIVITY, ACTIVITIES } from '../../src/clinical/catalogue.js';
import { defaultConfig, addDays } from '../../src/clinical/programme.js';

export const CATS = ['primary', 'secondary', 'maintenance', 'functional'];
export const PCT = { primary: 40, secondary: 25, maintenance: 15, functional: 20 };
const act = (id, category, o = {}) => Object.assign({ id, game: id.split(':')[0], mode: id.split(':')[1], category, domains: [ACTIVITY[id] ? ACTIVITY[id].primary : 'x'] }, o);
const ids = ACTIVITIES.map(a => a.id);
/* controlled profiles */
export const PROFILES = {
  all_four_24: () => ids.slice(0, 24).map((id, i) => act(id, CATS[i % 4])),
  one_missing: () => ids.filter(id => !id.startsWith('m5')).slice(0, 18).map((id, i) => act(id, ['primary', 'secondary', 'functional'][i % 3])),
  single_activity: () => [act('m5:match', 'primary')],
  all_excluded: () => [],
  memory_dominant: () => [...['m2:names', 'm2:shopping', 'm2:places', 'm2:facename', 'm2:story', 'm2:message'].map(id => act(id, 'primary')), act('m3:tiles', 'secondary'), act('m3:numbers', 'secondary'), act('m5:match', 'maintenance'), act('m6:sort', 'maintenance'), act('m8:medbox', 'functional'), act('m8:calendar', 'functional'), act('m7:checkin', 'functional')],
  attention_dominant: () => [...['m1:gentle', 'm1:tricky', 'm3:tiles', 'm3:heard', 'm4:arrows'].map(id => act(id, 'primary')), act('m2:places', 'secondary'), act('m4:pictures', 'secondary'), act('m5:match', 'maintenance'), act('m8:medbox', 'functional'), act('m7:lessons', 'functional')],
  executive_dominant: () => [...['m4:cards', 'm4:cardshard', 'm4:household', 'm4:kitchen', 'm3:back'].map(id => act(id, 'primary')), act('m5:odd', 'secondary'), act('m6:category', 'secondary'), act('m2:shopping', 'maintenance'), act('m8:hisaab', 'functional'), act('m8:staysafe', 'functional')],
  multiple_priorities: () => [...['m2:names', 'm2:shopping', 'm4:cards', 'm4:household', 'm3:tiles'].map(id => act(id, 'primary')), ...['m5:rotate', 'm6:naming', 'm1:gentle'].map(id => act(id, 'secondary')), act('m5:match', 'maintenance'), act('m6:sort', 'maintenance'), act('m8:medbox', 'functional'), act('m8:calendar', 'functional')],
  functional_only: () => ['m8:medbox', 'm8:calendar', 'm8:hisaab', 'm7:checkin', 'm7:lessons'].map(id => act(id, 'functional'))
};
export const PREFERRED = { 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6] };
/* independent expectation for one week */
export function expectedTargets(weekSeconds, acts) {
  const avail = CATS.filter(c => acts.some(a => a.category === c)), sum = avail.reduce((s, c) => s + PCT[c], 0);
  return Object.fromEntries(avail.map(c => [c, weekSeconds * PCT[c] / sum]));
}
/* run one profile for many pseudonymous IDs over `weeks` weeks (carry and history chained as in the ledger) */
export function runProfile(name, { pids = 1000, minutes, daysPerWeek, weeks = 4, start = '2026-01-05' }) {
  const acts = PROFILES[name](), allowed = new Set(acts.map(a => a.id));
  const m = { profile: name, minutes, daysPerWeek, pids, weeks, weekCount: 0, identicalWeeks: 0, consecPairs: 0, consecRepeats: 0, consecUnjustified: 0, secondsMismatchDays: 0, maxSecondsDiff: 0,
    sched: Object.fromEntries(CATS.map(c => [c, 0])), expect: Object.fromEntries(CATS.map(c => [c, 0])), weeklyDevSum: Object.fromEntries(CATS.map(c => [c, 0])), fourWeekDev: Object.fromEntries(CATS.map(c => [c, 0])),
    zeroExposureWindows: 0, eligibleCatWindows: 0, blocks: 0, exclusionViolations: 0, categoryViolations: 0, domain: {}, noEligibleWeeks: 0, splitDays: 0, splitMismatch: 0 };
  for (let p = 0; p < pids; p++) {
    let carry = {}, hist = []; const win = Object.fromEntries(CATS.map(c => [c, 0])), winE = Object.fromEntries(CATS.map(c => [c, 0]));
    let prevDayModes = null;
    for (let w = 1; w <= weeks; w++) {
      const days = Array.from({ length: 7 }, (_, d) => ({ date: addDays(start, (w - 1) * 7 + d), seconds: PREFERRED[daysPerWeek].includes(d) ? minutes * 60 : 0, scheduled: PREFERRED[daysPerWeek].includes(d) }));
      const plan = weeklyPlan({ pid: `Q${p}`, week: w, days, activities: acts, carryIn: carry, history: hist, catalogue: ACTIVITY });
      m.weekCount++;
      if (plan.status !== 'OK') { m.noEligibleWeeks++; continue; }
      carry = plan.carryOut; hist = plan.history;
      const ws = days.reduce((s, d) => s + d.seconds, 0), exp = expectedTargets(ws, acts), got = Object.fromEntries(CATS.map(c => [c, 0]));
      const seqs = [];
      for (const d of plan.days) {
        if (!d.scheduled) { continue; }
        const sum = d.blocks.reduce((s, b) => s + b.seconds, 0), diff = Math.abs(sum - minutes * 60);
        if (diff) m.secondsMismatchDays++; m.maxSecondsDiff = Math.max(m.maxSecondsDiff, diff);
        const learn = d.blocks.find(b => b.part === 'learn'), ret = d.blocks.find(b => b.part === 'retrieve');
        if (learn || ret) { m.splitDays++; if (!learn || !ret || learn.activity !== ret.activity || learn.seconds + ret.seconds !== learn.originalSeconds) m.splitMismatch++; }
        m.blocks += d.blocks.filter(b => b.part !== 'retrieve').length;
        for (const b of d.blocks) {
          got[b.category] += b.seconds;
          if (!allowed.has(b.activity)) m.exclusionViolations++;
          if (acts.find(a => a.id === b.activity).category !== b.category) m.categoryViolations++;
          const dom = ACTIVITY[b.activity] ? ACTIVITY[b.activity].primary : 'x'; m.domain[dom] = (m.domain[dom] || 0) + b.seconds;
        }
        const modes = [...new Set(d.blocks.map(b => b.activity))];
        seqs.push(d.blocks.map(b => b.activity + (b.part || '')).join('>'));
        if (prevDayModes) { m.consecPairs++; const rep = modes.filter(x => prevDayModes.includes(x)); if (rep.length) { m.consecRepeats++; if (rep.some(x => { const b = d.blocks.find(y => y.activity === x); return !b.repeatReason || b.repeatReason === 'variety_tradeoff'; })) m.consecUnjustified++; } }
        prevDayModes = modes;
      }
      if (new Set(seqs).size < seqs.length) m.identicalWeeks++;
      for (const c of CATS) { m.sched[c] += got[c]; m.expect[c] += exp[c] || 0; win[c] += got[c]; winE[c] += exp[c] || 0; if (exp[c] != null) m.weeklyDevSum[c] += Math.abs(got[c] - exp[c]) / ws * 100; }
    }
    const wsum = CATS.reduce((s, c) => s + win[c], 0);
    for (const c of CATS) if (winE[c] > 0) { m.eligibleCatWindows++; if (win[c] === 0) m.zeroExposureWindows++; m.fourWeekDev[c] = Math.max(m.fourWeekDev[c], wsum ? Math.abs(win[c] - winE[c]) / wsum * 100 : 0); }
  }
  const tot = CATS.reduce((s, c) => s + m.sched[c], 0), etot = CATS.reduce((s, c) => s + m.expect[c], 0);
  m.schedPct = Object.fromEntries(CATS.map(c => [c, tot ? 100 * m.sched[c] / tot : 0]));
  m.expectPct = Object.fromEntries(CATS.map(c => [c, etot ? 100 * m.expect[c] / etot : 0]));
  /* granularity bound: half of one block's share of the 4-week total (blocks are indivisible) */
  m.granularityPts = m.blocks ? 50 / (m.blocks / pids) : 0;
  m.meanWeeklyDev = Object.fromEntries(CATS.map(c => [c, m.weekCount ? m.weeklyDevSum[c] / (m.weekCount - m.noEligibleWeeks || 1) : 0]));
  return m;
}
/* duration conservation including participant revisions */
export function conservation({ pids = 300, minutesList = [5, 10, 15, 20, 25, 30], daysList = [3, 4, 5, 6, 7], weeks = 2 }) {
  const rows = [];
  for (const minutes of minutesList) for (const dpw of daysList) for (const rev of ['none', 'tired', 'shorter_5', 'shorter_10', 'shorter_3']) {
    let days = 0, bad = 0, maxDiff = 0, splits = 0, splitBad = 0;
    for (let p = 0; p < pids; p++) {
      const config = Object.assign(defaultConfig({ startDate: '2026-01-05', template: 'scd', minutes: Math.min(minutes, 30), daysPerWeek: dpw }), { preferredDays: PREFERRED[dpw], ceiling: 30 });
      const tl = { pid: 'C' + p, startDate: '2026-01-05', segments: [{ from: '2026-01-05', programmeVersion: 1, scheduleVersion: 1, config, activities: PROFILES.memory_dominant(), allocation: PCT, minutes }], durations: [], pauses: [] };
      for (let d = 0; d < weeks * 7; d++) {
        const pd = plannedDay(tl, addDays('2026-01-05', d)); if (!pd.scheduled) continue;
        const target = rev === 'none' ? pd.plannedSeconds : rev === 'tired' ? Math.min(pd.plannedSeconds, 600) : Math.min(pd.plannedSeconds, +rev.split('_')[1] * 60);
        const blocks = rev === 'none' ? pd.blocks : trimBlocks(pd.blocks, target);
        const sum = blocks.reduce((s, b) => s + b.seconds, 0); days++; const diff = Math.abs(sum - target); if (diff) bad++; maxDiff = Math.max(maxDiff, diff);
        const l = blocks.find(b => b.part === 'learn'), r = blocks.find(b => b.part === 'retrieve');
        if (l || r) { splits++; if (!l || !r || l.seconds + r.seconds !== l.originalSeconds || blocks.indexOf(r) !== blocks.length - 1) splitBad++; }
      }
    }
    rows.push({ minutes, daysPerWeek: dpw, revision: rev, daysChecked: days, daysWithDiscrepancy: bad, maxAbsDiffSeconds: maxDiff, learnRetrieveDays: splits, learnRetrieveErrors: splitBad });
  }
  return rows;
}
const csv = (cols, rows) => [cols.join(','), ...rows.map(r => cols.map(c => { const v = r[c]; return typeof v === 'string' && /[",]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','))].join('\n') + '\n';
export function allocationRows(results) {
  return results.map(m => Object.assign({ profile: m.profile, minutes: m.minutes, daysPerWeek: m.daysPerWeek, pids: m.pids, weeks: m.weeks },
    ...CATS.map(c => ({ [c + '_expectedPct']: +m.expectPct[c].toFixed(2), [c + '_scheduledPct']: +m.schedPct[c].toFixed(2), [c + '_meanWeeklyAbsDevPts']: +m.meanWeeklyDev[c].toFixed(2), [c + '_max4WeekDevPts']: +m.fourWeekDev[c].toFixed(2) })), { granularityBoundPts: +m.granularityPts.toFixed(2) },
    { identicalDayWeeksPct: +(100 * m.identicalWeeks / Math.max(1, m.weekCount - m.noEligibleWeeks)).toFixed(2), consecutiveRepeatPct: +(100 * m.consecRepeats / Math.max(1, m.consecPairs)).toFixed(2), consecutiveUnjustifiedPct: +(100 * m.consecUnjustified / Math.max(1, m.consecPairs)).toFixed(2),
      eligibleCategoryZeroExposure4wPct: +(100 * m.zeroExposureWindows / Math.max(1, m.eligibleCatWindows)).toFixed(2), daysWithSecondsMismatch: m.secondsMismatchDays, maxSecondsDiff: m.maxSecondsDiff, exclusionViolations: m.exclusionViolations, categoryViolations: m.categoryViolations, noEligibleWeeks: m.noEligibleWeeks, learnRetrieveDays: m.splitDays, learnRetrieveErrors: m.splitMismatch,
      domainSeconds: Object.entries(m.domain).map(([d, s]) => `${d}:${s}`).join(' ') }));
}
if (process.argv[1] && process.argv[1].endsWith('quality.mjs')) {
  const out = process.argv[2] || '/tmp/quality', pids = +(process.argv[3] || 1000); fs.mkdirSync(out, { recursive: true });
  const t0 = Date.now(), results = [];
  for (const minutes of [5, 10, 15, 20, 25, 30]) for (const dpw of [3, 4, 5, 6, 7]) results.push(runProfile('all_four_24', { pids, minutes, daysPerWeek: dpw }));
  for (const name of Object.keys(PROFILES).filter(n => n !== 'all_four_24')) for (const minutes of [5, 15, 30]) for (const dpw of [3, 6]) results.push(runProfile(name, { pids: Math.min(pids, 200), minutes, daysPerWeek: dpw }));
  const rows = allocationRows(results); fs.writeFileSync(out + '/weekly-allocation-simulation.csv', csv(Object.keys(rows[0]), rows));
  const cons = conservation({ pids: Math.min(pids, 200) }); fs.writeFileSync(out + '/duration-conservation-simulation.csv', csv(Object.keys(cons[0]), cons));
  console.log(`wrote ${rows.length} allocation rows and ${cons.length} conservation rows in ${Math.round((Date.now() - t0) / 1000)} s`);
}

/* ---------- the 20 synthetic clinical profiles over 52+ weeks (real pipeline + simulator) ---------- */
import { SYNTHETIC_PATIENTS } from '../../src/dev/synthetic-patients.js';
import { simulate } from '../../src/dev/simulate.js';
import { dayRecords as dr, summarise as sm } from '../../src/clinical/adherence.js';
export function syntheticMetrics({ weeks = 52 } = {}) {
  const rows = [];
  for (const sp of SYNTHETIC_PATIENTS) {
    const s = simulate(sp, { weeks });
    const approved = new Set((s.timeline ? s.timeline.segments.flatMap(x => x.activities.map(a => a.id)) : []));
    const timedAllowed = !(sp.prefs && sp.prefs.timePressure === 'prohibited') && !(sp.clinical && sp.clinical.timePressure === 'prohibited');
    let schedDays = 0, secDiffDays = 0, identWeeks = 0, weeksN = 0, pairs = 0, reps = 0, unj = 0, excl = 0, restrict = 0; const domain = {};
    let prev = null;
    for (let w = 1; w <= weeks; w++) {
      const ps = s.prescriptions.filter(p => p.week === w && p.scheduled); if (!ps.length) continue; weeksN++;
      const sigs = ps.map(p => p.blocks.filter(b => b.part !== 'retrieve').map(b => b.activity).join('>'));
      if (new Set(sigs).size < sigs.length) identWeeks++;
      for (const p of ps) {
        schedDays++; if (p.blocks.reduce((a, b) => a + b.seconds, 0) !== p.plannedSeconds) secDiffDays++;
        for (const b of p.blocks) { if (!approved.has(b.activity)) excl++; if (!timedAllowed && ACTIVITY[b.activity] && ACTIVITY[b.activity].timed) restrict++; const dm = ACTIVITY[b.activity] ? ACTIVITY[b.activity].primary : 'x'; domain[dm] = (domain[dm] || 0) + b.seconds; }
        const modes = [...new Set(p.blocks.map(b => b.activity))];
        if (prev) { pairs++; const rr = modes.filter(x => prev.includes(x)); if (rr.length) { reps++; if (rr.some(x => { const b = p.blocks.find(y => y.activity === x && y.part !== 'retrieve') || {}; return !b.repeatReason || b.repeatReason === 'variety_tradeoff'; })) unj++; } }
        prev = modes;
      }
    }
    /* adherence recomputed independently from raw events: Σ_d min(prescribed active s_d, planned s_d) / Σ planned */
    const evs = s.events, byDate = {};
    for (const e of evs) { const d = byDate[e.localDate] || (byDate[e.localDate] = { planned: null, sched: false, active: 0 }); if (e.type === 'prescription' && d.planned === null) { d.planned = e.scheduled ? e.plannedSeconds : 0; d.sched = !!e.scheduled; } if (e.type === 'session_end' && e.pathway === 'prescribed') d.active += ((e.time.activeMs || 0) + (e.time.guidedMs || 0)) / 1000; }
    let adhErr = 0; const days = dr(evs);
    for (const wk of s.weekly) {
      const dates = Object.keys(byDate).filter(d => s.prescriptions.find(p => p.date === d && p.week === wk.week));
      let num = 0, den = 0; for (const d of dates) { const x = byDate[d]; if (x.sched) { num += Math.min(x.active, x.planned); den += x.planned; } }
      const indep = den > 0 ? Math.round(1000 * num / den) / 10 : 'not_applicable', impl = sm(days, dates).weeklyAdherence;
      if (indep !== impl) adhErr++;
    }
    const expectedDays = weeks * 7, missingLedger = expectedDays - new Set(s.prescriptions.map(p => p.date)).size;
    rows.push({ patient: sp.id, status: s.status, template: s.template, weeks: weeksN, scheduledDays: schedDays, identicalDayWeeksPct: weeksN ? +(100 * identWeeks / weeksN).toFixed(2) : 0, consecutiveRepeatPct: pairs ? +(100 * reps / pairs).toFixed(2) : 0, consecutiveUnjustifiedPct: pairs ? +(100 * unj / pairs).toFixed(2) : 0,
      daysScheduledNotEqualPrescribed: secDiffDays, adherenceCalculationErrors: adhErr, missingHistoricalPrescriptionDays: missingLedger, exclusionViolations: excl, restrictionViolations: restrict, finalMinutes: s.finalMinutes,
      domainExposureMinutes: Object.entries(domain).map(([d, x]) => `${d}:${Math.round(x / 60)}`).join(' ') });
  }
  return rows;
}
/* sample 24-week schedules (one CSV row per day) */
export function sampleSchedules() {
  const out = {};
  for (const sp of SYNTHETIC_PATIENTS) {
    const s = simulate(sp, { weeks: 24 });
    out[sp.id] = s.prescriptions.map(p => ({ date: p.date, week: p.week ?? '', phase: p.phase || '', scheduled: !!p.scheduled, dayType: p.dayType || '', plannedSeconds: p.plannedSeconds ?? 0, programmeVersion: p.programmeVersion ?? '', blocks: (p.blocks || []).map(b => `${b.activity}${b.part ? '/' + b.part : ''}[${b.category}:${b.seconds}s${b.repeatReason ? ':' + b.repeatReason : ''}]`).join(' ') }));
  }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith('quality.mjs')) {
  const out = process.argv[2] || '/tmp/quality';
  const syn = syntheticMetrics({ weeks: 52 }); fs.writeFileSync(out + '/synthetic-patients-52-week-metrics.csv', csv(Object.keys(syn[0]), syn));
  fs.mkdirSync(out + '/schedules', { recursive: true });
  for (const [id, rows] of Object.entries(sampleSchedules())) fs.writeFileSync(`${out}/schedules/patient-${id}-24-weeks.csv`, csv(Object.keys(rows[0]), rows));
  console.log('wrote synthetic metrics and 20 sample schedules');
}
