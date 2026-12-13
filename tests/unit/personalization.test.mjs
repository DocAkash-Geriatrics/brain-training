/* Phase 2 — 10.3 profiling, allocation and scheduling (spec §11–§18, §34, §35 allocation tests). Synthetic patients only. */
import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const { SYNTHETIC_PATIENTS } = await import('../../src/dev/synthetic-patients.js');
const { run } = await import('../../src/clinical/pipeline.js');
const SCH = await import('../../src/clinical/scheduler.js');
const SUG = await import('../../src/clinical/suggest.js');
const LEG = await import('../../src/clinic/allocation.js');
const P = Object.fromEntries(SYNTHETIC_PATIENTS.map(p => [p.id, p]));
const go = id => run({ pid: 'SYN-' + id, clinical: P[id].clinical, moca: P[id].moca, cantab: P[id].cantab, prefs: P[id].prefs || {} });
const six = [15, 15, 15, 15, 15, 15, 0];
const st = (r, d) => r.profile.domains[d].status;

test('Every synthetic patient A–T produces a profile and a plan; all but O can be scheduled', () => {
  for (const p of SYNTHETIC_PATIENTS) {
    const r = go(p.id); assert.ok(r.profile && r.plan, p.id);
    const w = SCH.weekSchedule(r.plan, { pid: p.id, weekIndex: 0, dayMinutes: six });
    if (p.id === 'O') assert.equal(w.status, SCH.NO_ELIGIBLE, 'O has no eligible activity'); else assert.equal(w.status, 'OK', p.id);
  }
});
test('A: MoCA total only → no domain readings invented; general multidomain plan', () => {
  const r = go('A');
  assert.ok(Object.values(r.profile.domains).every(d => d.evidence.length === 0), 'no evidence from a total score');
  assert.ok(Object.values(r.profile.domains).every(d => !/concern|discordant|strength/.test(d.status) || d.status === 'functional_concern'), 'no invented concerns or strengths');
  assert.ok(!r.plan.activities.some(a => a.category === 'primary'), 'no primary targets without evidence');
  assert.ok(r.profile.notes.some(n => /total score only/.test(n)));
});
test('B: weak delayed recall → episodic memory MoCA-supported review candidate (not an established impairment)', () => {
  const r = go('B'); assert.equal(st(r, 'episodic_memory'), 'moca_concern'); assert.match(r.profile.domains.episodic_memory.explanation, /review candidate/);
  assert.equal(r.plan.domainPriorities.episodic_memory.priority, 'secondary');
  assert.ok(r.plan.activities.some(a => a.game === 'm2' && a.eligible));
});
test('C: attention and executive concerns from MoCA sections', () => {
  const r = go('C'); assert.equal(st(r, 'attention'), 'moca_concern'); assert.equal(st(r, 'executive_function'), 'moca_concern'); assert.equal(st(r, 'episodic_memory'), 'no_current_concern');
});
test('D: Hindi MoCA with education adjustment; limited literacy → picture and spoken activities hypothesis', () => {
  const r = go('D'); assert.equal(r.moca.data.result.calculatedTotal.value, 24); assert.equal(r.moca.data.result.language, 'hi');
  assert.ok(r.profile.hypotheses.some(h => h.id === 'picture_spoken'));
});
test('E: CANTAB only — memory and speed concerns; language/orientation NOT treated as normal', () => {
  const r = go('E'); assert.equal(st(r, 'episodic_memory'), 'cantab_concern'); assert.equal(st(r, 'processing_speed'), 'cantab_concern');
  assert.equal(st(r, 'language'), 'not_assessed'); assert.equal(st(r, 'orientation'), 'not_assessed');
});
test('F: low memory with preserved executive strategy → organised-learning hypothesis', () => {
  const r = go('F'); assert.equal(st(r, 'executive_function'), 'relative_strength'); assert.ok(r.profile.hypotheses.some(h => h.id === 'organised_learning'));
});
test('G: concordant memory concern → primary target candidate', () => {
  const r = go('G'); assert.equal(st(r, 'episodic_memory'), 'concordant_concern'); assert.equal(r.plan.domainPriorities.episodic_memory.priority, 'primary');
  assert.ok(r.plan.activities.some(a => a.category === 'primary' && a.game === 'm2'));
});
test('H and I: discordance identified in both directions and flagged; never worse-of or averaged', () => {
  const h = go('H'), i = go('I');
  assert.equal(st(h, 'episodic_memory'), 'discordant'); assert.equal(st(i, 'episodic_memory'), 'discordant');
  assert.match(h.profile.domains.episodic_memory.explanation, /case 3/); assert.match(i.profile.domains.episodic_memory.explanation, /case 2/);
  assert.ok(h.profile.flags.length && i.profile.flags.length);
  assert.equal(h.plan.domainPriorities.episodic_memory.priority, 'secondary', 'not escalated to primary automatically');
});
test('J: 50th-percentile CANTAB is not a deficit; subjective concerns do not invent targets', () => {
  const r = go('J'); assert.ok(['episodic_memory', 'working_memory', 'processing_speed', 'attention', 'executive_function'].every(d => st(r, d) === 'no_current_concern'));
  assert.ok(!r.plan.activities.some(a => a.category === 'primary'));
});
test('K and L: caregiver / supported pathways; L restricted to supported activities only', () => {
  const k = go('K'), l = go('L'); assert.equal(k.plan.startTier, 'supported');
  assert.ok(l.plan.activities.filter(a => a.eligible).every(a => require_supported(a.id)), 'only supported activities eligible for L');
  assert.ok(l.profile.hypotheses.some(h => h.id === 'supported_everyday'));
});
import { ACTIVITY } from '../../src/clinical/catalogue.js';
function require_supported(id) { return ACTIVITY[id].supported; }
test('M: visual/motor difficulties prompt review; time pressure prohibited → no timed activity scheduled', () => {
  const r = go('M'); assert.ok(r.profile.prompts.some(p => /Visual or motor/.test(p)));
  assert.ok(r.plan.activities.filter(a => a.timed).every(a => !a.eligible));
  const w = SCH.weekSchedule(r.plan, { pid: 'M', dayMinutes: six }); assert.ok(w.days.every(d => d.blocks.every(b => !r.plan.activities.find(a => a.id === b.activity).timed)));
});
test('N: incomplete information stays missing / insufficient; terminated test lowers evidence quality', () => {
  const r = go('N'); assert.equal(r.moca.data.result.partial, true); assert.equal(r.moca.data.result.calculatedTotal.value, null);
  assert.equal(st(r, 'working_memory'), 'insufficient'); assert.ok(r.cantab.data.result.measures.swm_err.percentile.status === 'not_assessed');
  assert.equal(r.profile.domains.processing_speed.evidenceQuality, 'includes low-reliability results');
});
test('O: no eligible activity → NO_ELIGIBLE_ACTIVITY, no hidden fallback', () => {
  const r = go('O'); const w = SCH.weekSchedule(r.plan, { pid: 'O', dayMinutes: six });
  assert.equal(w.status, 'NO_ELIGIBLE_ACTIVITY'); assert.equal(w.days.length, 0); assert.match(w.message, /Clinician review/);
});
test('P: a single eligible activity is repeated safely; exclusions never overridden for variety', () => {
  const r = go('P'); const el = SCH.eligibleActivities(r.plan); assert.equal(el.length, 1); assert.equal(el[0].id, 'm8:calendar');
  const w = SCH.weekSchedule(r.plan, { pid: 'P', dayMinutes: six }); assert.ok(w.days.flatMap(d => d.blocks).every(b => b.activity === 'm8:calendar'));
});
test('Legacy alloc-v9-legacy zero-weight defect fixed: all zero → NO_ELIGIBLE_ACTIVITY', () => {
  const s = LEG.suggestion({ weights: { m1: 0, m2: 0, m3: 0, m4: 0, m5: 0, m6: 0, m8: 0 } }, 'p1'); assert.equal(s.status, 'NO_ELIGIBLE_ACTIVITY'); assert.equal(s.game, null);
  const one = LEG.suggestion({ weights: { m1: 0, m2: 0, m3: 0, m4: 0, m5: 0, m6: 0, m8: 2 } }, 'p1'); assert.equal(one.game, 'm8');
});
test('Excluded games and modes are never scheduled (52 weeks)', () => {
  const r = go('B'); r.plan.prefs.excludedGames = ['m3']; const plan = Object.assign({}, r.plan, { activities: SUG.suggestActivities(r.plan.domainPriorities, r.plan.prefs, P.B.clinical) });
  for (let wk = 0; wk < 52; wk++) { const w = SCH.weekSchedule(plan, { pid: 'B', weekIndex: wk, dayMinutes: six }); assert.ok(w.days.flatMap(d => d.blocks).every(b => b.game !== 'm3'), 'week ' + wk); }
});
test('Primary activities receive planned exposure: every approved primary activity appears within 4 weeks; primary ≈ 40 % of minutes', () => {
  const r = go('G'); const prim = SCH.eligibleActivities(r.plan).filter(a => a.category === 'primary').map(a => a.id); const seen = new Set();
  let pm = 0, tot = 0;
  for (let wk = 0; wk < 4; wk++) { const w = SCH.weekSchedule(r.plan, { pid: 'G', weekIndex: wk, dayMinutes: six }); w.days.flatMap(d => d.blocks).forEach(b => { if (b.category === 'primary') seen.add(b.activity); }); const m = SCH.minutesByCategory(w); pm += m.primary || 0; tot += Object.values(m).reduce((a, b) => a + b, 0); }
  assert.deepEqual([...seen].sort(), prim.sort()); assert.ok(Math.abs(pm / tot - 0.4) < 0.06, 'primary share ' + (pm / tot).toFixed(2));
});
test('Unavailable categories are redistributed transparently', () => {
  const r = go('A'); const w = SCH.weekSchedule(r.plan, { pid: 'A', dayMinutes: six });
  assert.ok(w.redistributedFrom.includes('primary')); assert.ok(Math.abs(Object.values(w.budgetEffective).reduce((a, b) => a + b, 0) - 100) < 0.5);
});
test('Correlated measures are not double-counted: both MTS low → Quick Look scheduled once per category share, not doubled', () => {
  const r = run({ clinical: P.E.clinical, cantab: Object.assign({}, P.E.cantab, { measures: Object.assign({}, P.E.cantab.measures, { mts_att: { raw: 300, percentile: 6, lo: 5, hi: 8, classification: 'Poor', verified: true } }) }) });
  assert.ok(r.profile.notes.some(n => /Both MTS measures/.test(n)));
  assert.ok(r.profile.prompts.some(p => /sensory|vision|motor/i.test(p)));
  const ql = r.plan.activities.filter(a => a.game === 'm1'); assert.equal(new Set(ql.map(a => a.id)).size, ql.length, 'each activity listed once');
});
test('Clinician overrides are respected (priority change, mode exclusion, time pressure)', () => {
  const r = go('B'); const prefs = Object.assign({}, r.plan.prefs, { activityPriority: { 'm2:names': 'temp_excluded' }, timePressure: 'prohibited' });
  const acts = SUG.suggestActivities(Object.assign({}, r.plan.domainPriorities, { episodic_memory: { priority: 'primary' } }), prefs, P.B.clinical);
  assert.equal(acts.find(a => a.id === 'm2:names').eligible, false); assert.ok(acts.filter(a => a.timed).every(a => !a.eligible));
  assert.ok(acts.some(a => a.game === 'm2' && a.category === 'primary' && a.eligible));
});
test('Historical schedules are reproducible (same version, participant and week → identical)', () => {
  const r = go('C'); const a = SCH.weekSchedule(r.plan, { pid: 'C', weekIndex: 7, dayMinutes: six, programmeVersion: 3 }), b = SCH.weekSchedule(r.plan, { pid: 'C', weekIndex: 7, dayMinutes: six, programmeVersion: 3 });
  assert.deepEqual(a, b); assert.notDeepEqual(SCH.weekSchedule(r.plan, { pid: 'C', weekIndex: 8, dayMinutes: six, programmeVersion: 3 }).days, a.days);
});
test('Every scheduled block has exactly one budget category and a rationale exists for every activity', () => {
  for (const id of ['B', 'G', 'K', 'T']) { const r = go(id); r.plan.activities.forEach(a => assert.ok(a.rationale, id + ' ' + a.id)); SCH.weekSchedule(r.plan, { pid: id, dayMinutes: six }).days.flatMap(d => d.blocks).forEach(b => assert.ok(SUG.SCHEDULED.includes(b.category))); }
});
test('No unvalidated global score or 1 − score/max severity anywhere in the new engine', async () => {
  const fs = await import('node:fs'); for (const f of ['profile', 'suggest', 'scheduler', 'catalogue']) { const src = fs.readFileSync(new URL('../../src/clinical/' + f + '.js', import.meta.url), 'utf8'); assert.ok(!/1\s*-\s*\w+\s*\/\s*\w*max/i.test(src), f); assert.ok(!/globalScore|impairmentScore|Math\.min\(\s*moca/i.test(src), f); }
});
