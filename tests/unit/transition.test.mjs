/* Version 10.1 regression tests for audit findings 1, 2, 3 and 6. Pure functions, deterministic. */
import './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const X = await import('../../src/core/transition.js');
const ql = (await import('../../src/games/quicklook.js')).default;
const words = (await import('../../src/games/words.js')).default;

const T = (o) => X.decideTransition(Object.assign({ nSteps: 6, comprehension: 'demonstrated' }, o));
const up = { decision: 'up', reason: 'good' }, hold = { decision: 'hold', reason: 'ok' }, down = { decision: 'down', reason: 'low' }, insuff = { decision: 'insufficient', reason: 'few' };

/* ---------- finding 1: participant feedback overrides automatic progression ---------- */
test('F1 audit reproduction: L4 + "Too difficult" → L3 even when performance says "up"', () => {
  const t = T({ current: 3, recommendation: up, feedback: 'too_difficult' });
  assert.equal(t.final, 2); assert.equal(t.recommended, 4); assert.equal(t.changed, true); assert.match(t.reason, /easier/);
});
test('F1 two successive "Too difficult" check-ins: L4 → L3 → L2 (never back up)', () => {
  let cur = 3; const seen = [];
  for (const rec of [up, up]) { const t = T({ current: cur, recommendation: rec, feedback: 'too_difficult' }); cur = t.final; seen.push(cur); }
  assert.deepEqual(seen, [2, 1]);
});
test('F1 "Too difficult" at the easiest level: stays, offers alternatives', () => {
  const t = T({ current: 0, recommendation: up, feedback: 'too_difficult' });
  assert.equal(t.final, 0); assert.equal(t.offerAlternatives, true); assert.equal(t.changed, false);
});
test('F1 "Too difficult" respects the clinician minimum', () => {
  const t = T({ current: 2, recommendation: hold, feedback: 'too_difficult', bounds: { min: 2, max: 5 } });
  assert.equal(t.final, 2); assert.equal(t.offerAlternatives, true);
});
test('F1 "A little tired" never increases; a performance decrease is still allowed', () => {
  assert.equal(T({ current: 2, recommendation: up, feedback: 'tired' }).final, 2);
  assert.equal(T({ current: 2, recommendation: down, feedback: 'tired' }).final, 1);
});
test('F1 break or help choice never increases', () => {
  assert.equal(T({ current: 2, recommendation: up, choice: 'break' }).final, 2);
  assert.equal(T({ current: 2, recommendation: up, choice: 'help' }).final, 2);
});
test('F1 stop has top priority and changes nothing', () => {
  const t = T({ current: 3, recommendation: down, feedback: 'too_difficult', choice: 'stop' });
  assert.equal(t.stop, true); assert.equal(t.final, 3);
  assert.equal(T({ current: 3, recommendation: up, feedback: 'stop' }).stop, true);
});
test('F1 "Comfortable" lets automatic progression apply, within clinician maximum', () => {
  assert.equal(T({ current: 2, recommendation: up, feedback: 'comfortable' }).final, 3);
  assert.equal(T({ current: 3, recommendation: up, bounds: { min: 0, max: 3 } }).final, 3);
  assert.equal(T({ current: 2, recommendation: down }).final, 1);
});
test('F1 mid-block "easier" request lowers by exactly one step; comprehension simplification goes to the minimum', () => {
  assert.equal(T({ current: 4, request: 'easier' }).final, 3);
  assert.equal(T({ current: 4, request: 'simplest', bounds: { min: 1 } }).final, 1);
});
test('F1 fixed-level activities never move automatically', () => {
  assert.equal(T({ current: 0, nSteps: 1, recommendation: up, fixed: true }).final, 0);
});

/* ---------- finding 2: same eligible set for numerator and denominator ---------- */
const ok = c => ({ correct: c, chance: 0 });
test('F2 eight valid + two unusable correct trials → 8 in denominator, only valid correct in numerator', () => {
  const res = [...Array(6).fill(0).map(() => ok(true)), ok(false), ok(false), { correct: true, unusable: true, excludeReason: 'interrupted_presentation' }, { correct: true, unusable: true, excludeReason: 'interrupted_presentation' }];
  const e = X.eligibility(res);
  assert.equal(e.n, 8); assert.equal(e.right, 6); assert.equal(e.accuracy, 0.75);
  assert.equal(e.excluded.length, 2); assert.equal(e.excluded[0].reason, 'interrupted_presentation');
});
test('F2 all trials unusable / zero valid trials → insufficient, never an increase', () => {
  const e = X.eligibility([{ correct: true, unusable: true }, { correct: true, unusable: true }]);
  assert.equal(e.n, 0); assert.equal(e.accuracy, null);
  const r = X.recommend(e, { minTrials: 6 }); assert.equal(r.decision, 'insufficient');
  assert.equal(T({ current: 2, recommendation: r }).final, 2);
  assert.equal(X.recommend(X.eligibility([]), { minTrials: 6 }).decision, 'insufficient');
});
test('F2 missing responses: omissions count as not correct; null outcomes are excluded', () => {
  const e = X.eligibility([ok(true), { correct: false, omission: true }, { correct: null }]);
  assert.equal(e.n, 2); assert.equal(e.right, 1); assert.equal(e.excluded[0].reason, 'no_outcome');
});
test('F2 speech-recognition failures are excluded, not counted as errors', () => {
  const e = X.eligibility([ok(true), { correct: false, unusable: true, excludeReason: 'recognition_failed' }]);
  assert.equal(e.n, 1); assert.equal(e.right, 1); assert.equal(e.excluded[0].reason, 'recognition_failed');
});
test('F2 replayed trials stay eligible', () => {
  const e = X.eligibility([{ correct: true, replays: 2 }, ok(false)]); assert.equal(e.n, 2);
});
test('F2 caregiver-assisted responses are kept but excluded from automatic progression', () => {
  const e = X.eligibility([ok(true), { correct: true, caregiver: true }]);
  assert.equal(e.n, 1); assert.equal(e.excluded[0].reason, 'caregiver_assisted');
});
test('F2 accuracy can never exceed 100%', () => {
  const res = [ok(true), ok(true), { correct: true, unusable: true }, { correct: true, unusable: true }, { correct: true, unusable: true }];
  const e = X.eligibility(res); assert.ok(e.accuracy <= 1); assert.ok(X.chanceAdjusted(e) <= 1);
});

/* ---------- finding 3: task-specific guessing probabilities ---------- */
test('F3 chance adjustment with per-trial probabilities', () => {
  // 10 two-choice trials, 8 right: (8 − 5)/(10 − 5) = 0.6 → hold, not up
  const e = X.eligibility(Array(10).fill(0).map((_, i) => ({ correct: i < 8, chance: 0.5 })));
  assert.equal(X.chanceAdjusted(e), 0.6); assert.equal(X.recommend(e, { minTrials: 6 }).decision, 'hold');
  // a mixed block uses the sum of the individual probabilities
  const m = X.eligibility([{ correct: true, chance: 0.5 }, { correct: true, chance: 0.125 }, { correct: false, chance: 0.0625 }]);
  assert.ok(Math.abs(m.chanceSum - 0.6875) < 1e-12);
  assert.ok(Math.abs(X.chanceAdjusted(m) - (2 - 0.6875) / (3 - 0.6875)) < 1e-12);
});

test('F3 Quick Look: centre-only 0.5, star-only 0.125, combined 0.0625 (from the actual options)', async () => {
  const Q = await import('../../src/games/quicklook.js');
  const mode = ql.modes.find(m => m.id === 'standard');
  assert.equal(mode.chance, null, 'no single block-wide constant any more');
  const want = { 'L1-centre': 0.5, 'L2-star': 0.125, 'L3-both': 0.0625, 'L4-distract': 0.0625, 'L5-adaptive': 0.0625, 'L6-similar': 0.0625 };
  for (const st of mode.steps) assert.equal(Q.taskChance(st), want[st.id], st.id);
  assert.equal(Q.CENTRE_OPTIONS, 2); assert.equal(Q.POSITIONS, 8);
});
test('F3 free-recall and multi-select modes use no guessing correction', () => {
  assert.equal(words.modes.find(m => m.id === 'sort').chance, 0);
  for (const m of words.modes.filter(m => ['category', 'letter', 'naming', 'gap'].includes(m.id))) assert.equal(m.chance, 0, m.id);
});

/* ---------- finding 6: comprehension status ---------- */
test('F6 comprehension statuses are distinguished', () => {
  assert.equal(X.comprehensionStatus({ passedOnAttempt: 1 }), 'demonstrated');
  assert.equal(X.comprehensionStatus({ passedOnAttempt: 2 }), 'demonstrated');
  assert.equal(X.comprehensionStatus({ passedOnAttempt: 3 }), 'uncertain');
  assert.equal(X.comprehensionStatus({ passedOnAttempt: 1, helperOn: true }), 'caregiver_assisted');
  assert.equal(X.comprehensionStatus({ outcome: 'helper' }), 'caregiver_assisted');
  assert.equal(X.comprehensionStatus({ outcome: 'guided' }), 'guided');
  assert.equal(X.comprehensionStatus({ outcome: 'go' }), 'unconfirmed');
  assert.equal(X.comprehensionStatus({ noCheck: true }), 'not_applicable');
});
test('F6 automatic increases are withheld unless comprehension was demonstrated', () => {
  for (const c of ['uncertain', 'guided', 'caregiver_assisted', 'unconfirmed']) assert.equal(T({ current: 2, recommendation: up, comprehension: c }).final, 2, c);
  assert.equal(T({ current: 2, recommendation: down, comprehension: 'unconfirmed' }).final, 1);
});
test('Every game step that changes the task carries an explicit rule (demonstrated on first arrival)', async () => {
  const { GAMES } = await import('../../src/games/registry.js');
  const ruleSteps = GAMES.flatMap(g => g.modes.flatMap(m => m.steps.filter(s => s.rule || s.task).map(s => g.id + '/' + m.id + '/' + s.id)));
  for (const must of ['m1/standard/L2-star', 'm1/standard/L4-distract', 'm4/cards/switch-paused', 'm4/colour/some-conflict', 'm3/nback/2back-slow', 'm5/match/missing-part', 'm8/hisaab/mixed']) assert.ok(ruleSteps.includes(must), must);
});
test('F2 self-counted fluency rounds are excluded (unverifiable), so they can never lower or raise the level', () => {
  const e = X.eligibility([{ correct: null, unusable: true, excludeReason: 'unverified_self_report' }, { correct: null, unusable: true, excludeReason: 'unverified_self_report' }]);
  assert.equal(e.n, 0); assert.equal(e.excluded[0].reason, 'unverified_self_report');
  assert.equal(X.recommend(e, { minTrials: 1 }).decision, 'insufficient');
});
