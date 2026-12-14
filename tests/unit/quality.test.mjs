/* 10.5 scheduling-quality assertions (spec §1–§4, §9). Expected values come from independent budget arithmetic in
   tests/sim/quality.mjs; the scheduler's own allocation code is not used to compute them. */
import './setup.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runProfile, conservation, syntheticMetrics, CATS } from '../sim/quality.mjs';
import { weeklyPlan, splitSeconds, trimBlocks, structureDay } from '../../src/clinical/weekly.js';
import { SYNTHETIC_PATIENTS } from '../../src/dev/synthetic-patients.js';
import { simulate } from '../../src/dev/simulate.js';
import { ACTIVITY } from '../../src/clinical/catalogue.js';

const PIDS = +(process.env.QUALITY_PIDS || 1000);
test(`allocation over 4 weeks for ${PIDS} participant IDs × 5–30 min × 3–7 days: within max(2.5 points, block granularity) of 40/25/15/20, no category omitted`, () => {
  for (const minutes of [5, 10, 15, 20, 25, 30]) for (const dpw of [3, 4, 5, 6, 7]) {
    const m = runProfile('all_four_24', { pids: PIDS, minutes, daysPerWeek: dpw });
    const tol = Math.max(2.5, m.granularityPts);   // indivisible blocks: half of one block's share is the best possible
    for (const c of CATS) assert.ok(Math.abs(m.schedPct[c] - m.expectPct[c]) <= tol, `${minutes} min × ${dpw} d ${c}: ${m.schedPct[c].toFixed(1)} vs ${m.expectPct[c]} (tolerance ${tol.toFixed(1)})`);
    assert.equal(m.zeroExposureWindows, 0, `eligible category with no exposure (${minutes}×${dpw})`);
    assert.equal(m.secondsMismatchDays, 0); assert.equal(m.exclusionViolations, 0); assert.equal(m.categoryViolations, 0); assert.equal(m.splitMismatch, 0);
    assert.equal(m.identicalWeeks, 0, `identical day schedules (${minutes}×${dpw})`);
    assert.ok(m.consecUnjustified / Math.max(1, m.consecPairs) <= 0.05, `unjustified consecutive repeats ${minutes}×${dpw}`);
  }
});
test('the reviewer\'s failing cases are corrected: 10 and 15 min/day no longer omit maintenance', () => {
  for (const minutes of [10, 15]) { const m = runProfile('all_four_24', { pids: 1000, minutes, daysPerWeek: 6 }); assert.ok(m.schedPct.maintenance > 13.5, `${minutes}: maintenance ${m.schedPct.maintenance}`); assert.ok(Math.abs(m.schedPct.primary - 40) < 1.5); }
});
test('profiles: one category missing (redistributed), single activity, all excluded, domain-dominant, functional-only', () => {
  const om = runProfile('one_missing', { pids: 200, minutes: 15, daysPerWeek: 6 });
  assert.equal(om.sched.maintenance, 0); for (const c of ['primary', 'secondary', 'functional']) assert.ok(Math.abs(om.schedPct[c] - om.expectPct[c]) <= 2.5, c);
  const one = runProfile('single_activity', { pids: 50, minutes: 15, daysPerWeek: 6 }); assert.equal(one.schedPct.primary, 100); assert.equal(one.consecUnjustified, 0, 'single-activity repetition is justified');
  const none = runProfile('all_excluded', { pids: 20, minutes: 15, daysPerWeek: 6 }); assert.equal(none.noEligibleWeeks, none.weekCount);
  for (const p of ['memory_dominant', 'attention_dominant', 'executive_dominant', 'multiple_priorities']) { const m = runProfile(p, { pids: 200, minutes: 15, daysPerWeek: 6 }); assert.ok(Math.abs(m.schedPct.primary - 40) <= 2.5, p); assert.equal(m.identicalWeeks, 0, p); }
  const mem = runProfile('memory_dominant', { pids: 200, minutes: 15, daysPerWeek: 6 });
  assert.ok(mem.domain.episodic_memory / Object.values(mem.domain).reduce((a, b) => a + b, 0) > 0.4, 'memory practised consistently across days with varied activities');
  const fo = runProfile('functional_only', { pids: 100, minutes: 15, daysPerWeek: 6 }); assert.equal(fo.schedPct.functional, 100);
});
test('integer-second conservation: every day and every revision sums exactly; learning + retrieval = original block', () => {
  for (const r of conservation({ pids: 100 })) { assert.equal(r.daysWithDiscrepancy, 0, JSON.stringify(r)); assert.equal(r.learnRetrieveErrors, 0, JSON.stringify(r)); }
  for (const [t, n] of [[300, 1], [600, 3], [900, 4], [1200, 5], [1500, 6], [601, 3], [899, 4]]) { const p = splitSeconds(t, n); assert.equal(p.reduce((a, b) => a + b, 0), t); assert.ok(Math.max(...p) - Math.min(...p) <= 1); }
  const short = structureDay([{ activity: 'm5:match', seconds: 100 }, { activity: 'm2:names', seconds: 150 }, { activity: 'm6:sort', seconds: 100 }], 720, ACTIVITY);
  assert.ok(!short.some(b => b.part), 'a block too short for both parts runs unsplit');
  const blocks = [{ activity: 'a', seconds: 225, part: null }, { activity: 'm2:names', seconds: 113, part: 'learn', originalSeconds: 225 }, { activity: 'b', seconds: 225 }, { activity: 'c', seconds: 225 }, { activity: 'm2:names', seconds: 112, part: 'retrieve', originalSeconds: 225 }];
  for (const s of [60, 200, 300, 333, 450, 600, 899]) { const t = trimBlocks(blocks, s); assert.equal(t.reduce((a, b) => a + b.seconds, 0), s, 'trim ' + s); const l = t.find(b => b.part === 'learn'), r = t.find(b => b.part === 'retrieve'); if (l || r) { assert.ok(l && r && l.seconds + r.seconds === 225 && t[t.length - 1] === r, 'pair kept ' + s); } }
});
test('daily sequences vary across the week (reviewer: 988/988 weeks identical before)', () => {
  const acts = ['m2:names', 'm2:shopping', 'm2:places', 'm3:tiles', 'm4:pictures', 'm5:match', 'm8:medbox', 'm8:calendar'].map((id, i) => ({ id, game: id.split(':')[0], mode: id.split(':')[1], category: ['primary', 'primary', 'primary', 'secondary', 'secondary', 'maintenance', 'functional', 'functional'][i], domains: [] }));
  const days = Array.from({ length: 7 }, (_, d) => ({ date: '2026-01-0' + (5 + d > 9 ? '' : '') + (5 + d), seconds: d < 6 ? 900 : 0, scheduled: d < 6 }));
  days.forEach((d, i) => { d.date = ['2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09', '2026-01-10', '2026-01-11'][i]; });
  const plan = weeklyPlan({ pid: 'V', week: 1, days, activities: acts, catalogue: ACTIVITY });
  const sigs = plan.days.filter(d => d.scheduled).map(d => d.blocks.map(b => b.activity + (b.part || '')).join('>'));
  assert.equal(new Set(sigs).size, sigs.length, 'no two training days identical');
  assert.equal(plan.days[6].blocks.length, 0, 'rest day free of mandatory activities');
  assert.deepEqual(weeklyPlan({ pid: 'V', week: 1, days, activities: acts, catalogue: ACTIVITY }), plan, 'deterministic');
});
test('20 synthetic clinical profiles × 52 weeks: conservation, adherence recomputed independently, ledger complete, restrictions respected', () => {
  for (const r of syntheticMetrics({ weeks: 52 })) {
    assert.equal(r.daysScheduledNotEqualPrescribed, 0, r.patient); assert.equal(r.adherenceCalculationErrors, 0, r.patient);
    assert.equal(r.missingHistoricalPrescriptionDays, 0, r.patient); assert.equal(r.exclusionViolations, 0, r.patient); assert.equal(r.restrictionViolations, 0, r.patient);
    if (!['P', 'L', 'O'].includes(r.patient)) assert.equal(r.identicalDayWeeksPct, 0, 'identical days ' + r.patient);
    assert.ok(r.consecutiveUnjustifiedPct <= 5, r.patient);
  }
});
test('midweek clinician change: days before the change keep the original plan; days after follow the revision', () => {
  const B = SYNTHETIC_PATIENTS.find(p => p.id === 'B');
  const base = simulate(B, { weeks: 8 }), ch = simulate(B, { weeks: 8, midChange: { week: 5, day: 3, config: { minutes: 10, preferredDays: [0, 1, 2, 3, 4, 5] } } });
  const cut = ch.changed;
  for (const p of ch.prescriptions) { const q = base.prescriptions.find(x => x.date === p.date); if (p.date < cut) assert.deepEqual(p.blocks, q.blocks, 'unchanged ' + p.date); else if (p.scheduled && p.week === 5) assert.equal(p.plannedSeconds, 600, 'revised ' + p.date); }
});
