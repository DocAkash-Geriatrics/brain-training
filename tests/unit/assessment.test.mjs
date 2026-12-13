/* Phase 2 — 10.2 assessment infrastructure (spec §7–§10, §35 assessment tests). Synthetic values only. */
import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const M = await import('../../src/clinical/moca.js');
const C = await import('../../src/clinical/cantab.js');
const V = await import('../../src/clinical/values.js');
const R = await import('../../src/clinical/records.js');
const full = (o = {}) => Object.assign({ vse: 4, naming: 3, attention: 5, language: 2, abstraction: 2, recall: 2, orientation: 6 }, o);
const moca = (o) => M.evaluateMoca(Object.assign({ version: 'moca-8.1-en', date: '2026-11-01', level: 'B', sections: full() }, o));

test('values: empty input is missing, never zero; zero stays zero', () => {
  assert.deepEqual(V.parseNum(''), { ok: true, value: null, empty: true });
  assert.equal(V.parseNum('0').value, 0);
  assert.equal(V.parseNum('abc').ok, false);
  assert.equal(V.parseNum('2.5', { integer: true }).ok, false);
});
test('MoCA level A: total only; no section values invented', () => {
  const r = moca({ level: 'A', sections: undefined, reportedTotal: '23', reportedIncludesAdjustment: 'no' });
  assert.equal(r.valid, true); assert.equal(r.totalForContext.value, 23); assert.deepEqual(r.sections, {}); assert.equal(r.calculatedTotal.status, 'not_applicable');
});
test('MoCA: totals outside 0–30, sections above maximum, negative and non-integer sections are rejected', () => {
  assert.equal(moca({ level: 'A', sections: undefined, reportedTotal: '31' }).valid, false);
  assert.equal(moca({ sections: full({ vse: 6 }) }).valid, false);
  assert.equal(moca({ sections: full({ naming: -1 }) }).valid, false);
  assert.equal(moca({ sections: full({ attention: 4.5 }) }).valid, false);
});
test('MoCA: complete sections → unadjusted subtotal; one education point for ≤12 years, capped at 30, never twice', () => {
  const r = moca({ educationYears: 10, applyAdjustment: true });
  assert.equal(r.unadjustedTotal.value, 24); assert.equal(r.calculatedTotal.value, 25); assert.equal(r.educationAdjustment.points, 1);
  const cap = moca({ sections: { vse: 5, naming: 3, attention: 6, language: 3, abstraction: 2, recall: 5, orientation: 6 }, educationYears: 8, applyAdjustment: true });
  assert.equal(cap.unadjustedTotal.value, 30); assert.equal(cap.calculatedTotal.value, 30);
  const hiEd = moca({ educationYears: 16, applyAdjustment: true }); assert.equal(hiEd.valid, false, 'no adjustment above 12 years');
  const dup = moca({ level: 'A', sections: undefined, reportedTotal: '24', reportedIncludesAdjustment: 'yes', applyAdjustment: true, educationYears: 10 });
  assert.equal(dup.valid, false); assert.match(dup.errors[0].message, /Duplicate education adjustment/);
  const totOnly = moca({ level: 'A', sections: undefined, reportedTotal: '24', reportedIncludesAdjustment: 'no', applyAdjustment: true, educationYears: 10 });
  assert.equal(totOnly.totalForContext.value, 25);
});
test('MoCA: the education point is never assigned to a section', () => {
  const r = moca({ educationYears: 10, applyAdjustment: true });
  assert.equal(Object.values(r.sections).reduce((a, s) => a + s.value, 0), 24);
});
test('MoCA: partial sections → "Partial assessment — total cannot be calculated", no subtotal out of 30', () => {
  const r = moca({ sections: { vse: 4, naming: 3, recall: 1 } });
  assert.equal(r.partial, true); assert.equal(r.message, 'Partial assessment — total cannot be calculated.');
  assert.equal(r.calculatedTotal.value, null); assert.equal(r.calculatedTotal.status, 'incomplete');
  assert.equal(r.sections.attention.status, 'missing'); assert.equal(r.sections.attention.value, null);
});
test('MoCA: reported total compared with calculated; discrepancy flagged', () => {
  assert.ok(moca({ reportedTotal: '27', reportedIncludesAdjustment: 'no' }).flags.some(f => f.code === 'total_discrepancy'));
  assert.ok(!moca({ reportedTotal: '24', reportedIncludesAdjustment: 'no' }).flags.some(f => f.code === 'total_discrepancy'));
});
test('MoCA MIS: 3×free + 2×category + 1×multiple choice; maximum 15', () => {
  const r = moca({ level: 'C', mis: { independent: 2, category: 2, multipleChoice: 1 } });
  assert.equal(r.mis.value, 11); assert.equal(r.mis.max, 15); assert.match(r.mis.cueResponsiveness, /2 recalled without cues/);
  const max = moca({ level: 'C', sections: full({ recall: 5 }), mis: { independent: 5, category: 0, multipleChoice: 0 } }); assert.equal(max.mis.value, 15);
});
test('MoCA MIS validation: sum > 5, negative, mismatch with delayed recall, incomplete, reported discrepancy', () => {
  assert.equal(moca({ level: 'C', mis: { independent: 2, category: 3, multipleChoice: 1 } }).valid, false);
  assert.equal(moca({ level: 'C', mis: { independent: 2, category: -1, multipleChoice: 1 } }).valid, false);
  assert.equal(moca({ level: 'C', mis: { independent: 3, category: 1, multipleChoice: 1 } }).valid, false, 'independent ≠ delayed recall');
  const inc = moca({ level: 'C', mis: { independent: 2, category: 1 } }); assert.equal(inc.mis.value, null); assert.equal(inc.mis.status, 'incomplete');
  assert.ok(moca({ level: 'C', mis: { independent: 2, category: 2, multipleChoice: 1, reported: 9 } }).flags.some(f => f.code === 'mis_discrepancy'));
  const rep = moca({ level: 'C', mis: { reported: 9 } }); assert.equal(rep.mis.value, 9); assert.equal(rep.mis.source, 'reported');
});
test('MoCA: other versions need a description; Hindi version is supported', () => {
  assert.equal(moca({ version: 'other' }).valid, false);
  assert.equal(moca({ version: 'other', versionDescription: 'MoCA 7.1 alternate, standard scoring' }).valid, true);
  assert.equal(moca({ version: 'moca-8.1-hi-in' }).language, 'hi');
});

const meas = (o) => C.evaluateMeasure(Object.assign({ key: 'pal', raw: '14', unit: 'errors', percentile: '29', lo: '22', hi: '29', classification: 'Below Average', verified: true }, o));
test('CANTAB: displayed percentile and tied range are stored separately; no midpoint', () => {
  const r = meas(); assert.equal(r.percentile.value, 29); assert.deepEqual(r.range, { lo: 22, hi: 29 }); assert.equal(r.valid, true);
});
test('CANTAB: percentile direction preserved for error and latency measures (never reversed)', () => {
  const r = meas({ key: 'mts_speed', unit: 'ms', raw: '1450', percentile: '12', lo: '10', hi: '14', classification: 'Poor' });
  assert.equal(r.percentile.value, 12); assert.equal(r.classification, 'Poor');
});
test('CANTAB validation: percentile outside 0–100, reversed range, percentile outside its range, wrong unit, malformed', () => {
  assert.equal(meas({ percentile: '120' }).valid, false);
  assert.equal(meas({ lo: '30', hi: '22' }).valid, false);
  assert.equal(meas({ percentile: '40' }).valid, false);
  assert.equal(meas({ unit: 'ms' }).valid, false);
  assert.equal(meas({ raw: '1o' }).valid, false);
  assert.equal(meas({ key: 'pal', raw: '-3' }).valid, false, 'negative errors impossible');
  assert.equal(meas({ key: 'mts_att', unit: 'ms', raw: '-40', percentile: '60', lo: '55', hi: '62', classification: 'Average' }).valid, true, 'negative latency difference is legitimate');
});
test('CANTAB: range crossing a class boundary is flagged; boundary values are ambiguous, not silently assigned', () => {
  const r = meas({ percentile: '24', lo: '20', hi: '27', classification: 'Poor' });
  assert.ok(r.flags.some(f => f.code === 'range_crosses_boundary'));
  const b = meas({ percentile: '25', lo: '25', hi: '25', classification: null });
  assert.ok(b.flags.some(f => f.code === 'on_boundary')); assert.equal(b.classification, null);
});
test('CANTAB: 50th percentile is Average, not a deficit; report term kept over boundary-derived term', () => {
  assert.equal(meas({ percentile: '50', lo: '48', hi: '52', classification: null }).classification, 'Average');
  const r = meas({ percentile: '50', lo: '48', hi: '52', classification: 'Below Average' });
  assert.equal(r.classification, 'Below Average'); assert.ok(r.flags.some(f => f.code === 'classification_mismatch'));
});
test('CANTAB: unverified values are pending verification; missing measures stay missing; not assessed stays not assessed', () => {
  assert.equal(meas({ verified: false }).percentile.status, 'pending_verification');
  const all = C.evaluateCantab({ date: '2026-11-01', reportFormat: 'centre-report-v1', measures: { pal: { raw: '14', percentile: '29', lo: '22', hi: '29', verified: true }, mts_speed: { completion: 'not_assessed' } } });
  assert.equal(all.measures.swm_err.percentile.status, 'missing'); assert.equal(all.measures.swm_err.percentile.value, null);
  assert.equal(all.measures.mts_speed.percentile.status, 'not_assessed');
});
test('CANTAB text extraction: five measures + date only; identifiers discarded', () => {
  const text = `Name: Synthetic Person  Date of Birth: 01/02/1950  Patient ID: XYZ-123  Address: 1 Test Road
  Assessment Date: 14 March 2026
  Cognitive Assessment
  Episodic Memory (PAL) 14 22-29 29 Below Average
  Working Memory (SWM) 21 40-48 45 Average
  Executive Function (SWM) 9 60-66 64 Above Average
  Processing Speed (MTS) 1450 10-14 12 Poor
  Attention (MTS) -40 55-62 60 Average`;
  const x = C.extractFromText(text);
  assert.equal(x.found, 5); assert.equal(x.assessmentDate, '2026-03-14');
  assert.deepEqual([x.measures.pal.percentile, x.measures.pal.lo, x.measures.pal.hi, x.measures.pal.raw, x.measures.pal.classification], [29, 22, 29, 14, 'Below Average']);
  assert.equal(x.measures.mts_att.raw, -40);
  const json = JSON.stringify(x); assert.ok(!/Synthetic Person|1950|XYZ-123|Test Road/.test(json), 'no identifiers returned');
  assert.equal(C.extractFromText('nothing useful here').found, 0);
});
test('Records: immutable, versioned, with provenance and app/algorithm versions', () => {
  const r = R.makeRecord('assessment', 'PABC', { a: 1 }, { algorithmVersion: 'x-1' });
  assert.ok(Object.isFrozen(r) && Object.isFrozen(r.data)); assert.ok(r.id && r.ts && r.appVersion && r.schema); assert.equal(r.algorithmVersion, 'x-1');
});
test('Clinical profile: category required (never inferred); pseudonym only; optional scales range-checked, no cut-offs', () => {
  assert.ok(R.validateProfile({ pseudonym: 'SYN-001' }).errors.some(e => e.field === 'category'));
  assert.ok(R.validateProfile({ pseudonym: 'Ram Kumar', category: 'mci' }).errors.some(e => e.field === 'pseudonym'));
  const ok = R.validateProfile({ pseudonym: 'SYN-001', category: 'mci', scales: { cfs: '4', lawton: '' } });
  assert.equal(ok.errors.length, 0); assert.equal(ok.profile.scales.cfs.value, 4); assert.equal(ok.profile.scales.lawton.status, 'not_assessed');
  assert.ok(R.validateProfile({ pseudonym: 'SYN-001', category: 'mci', scales: { cfs: '12' } }).errors.length);
});
