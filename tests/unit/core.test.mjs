import { clearStore } from './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const D = await import('../../src/core/difficulty.js');
const S = await import('../../src/core/scoring.js');
const store = await import('../../src/core/store.js');
const { makeRng } = await import('../../src/core/rng.js');

test('difficulty: ≥80% chance-adjusted goes up, 60–79% holds, <60% goes down', () => {
  assert.equal(D.decide({ correct: 9, n: 10, chance: 0 }).decision, 'up');
  assert.equal(D.decide({ correct: 7, n: 10, chance: 0 }).decision, 'hold');
  assert.equal(D.decide({ correct: 5, n: 10, chance: 0 }).decision, 'down');
});
test('difficulty: accounts for chance (50% chance tasks)', () => {
  // 80% raw on a two-choice task is only 60% above chance -> hold, not up
  const d = D.decide({ correct: 8, n: 10, chance: 0.5 });
  assert.equal(d.decision, 'hold'); assert.ok(Math.abs(d.adjusted - 0.6) < 1e-9);
  assert.equal(D.decide({ correct: 6, n: 10, chance: 0.5 }).decision, 'down');
});
test('difficulty: too few trials -> insufficient, no change', () => {
  const d = D.decide({ correct: 3, n: 3, chance: 0, minTrials: 6 });
  assert.equal(d.decision, 'insufficient'); assert.equal(D.next(2, d.decision, [1, 2, 3, 4]), 2);
});
test('difficulty: three consecutive misses trigger the help offer', () => {
  const m = new D.MissStreak(); assert.equal(m.record(false), false); assert.equal(m.record(false), false); assert.equal(m.record(true), false);
  m.record(false); m.record(false); assert.equal(m.record(false), true);
});
test('difficulty: level saved per mode; clinician override wins', () => {
  clearStore(); store.addAccount({ id: 'pT', nickname: 'T', createdAt: 1 });
  const steps = [{ tier: 'supported' }, { tier: 'standard' }, { tier: 'advanced' }];
  assert.equal(D.startingStep('m1', 'a', steps, { tier: 'standard' }), 1);
  D.saveComfortable('m1', 'a', 2); assert.equal(D.startingStep('m1', 'a', steps), 2); assert.equal(D.startingStep('m1', 'b', steps), 0);
  assert.equal(D.startingStep('m1', 'a', steps, { clinicianOverride: { 'm1:a': 0 } }), 0);
});
test('scoring: Quick Look threshold is MISSING when accuracy is poor (v9 bug: 1/24 still gave a threshold)', () => {
  // 24 adaptive trials, only the first correct: a 2-down/1-up staircase would drift to the slowest display
  const trials = Array.from({ length: 24 }, (_, i) => ({ adaptive: true, responded: true, correct: i === 0, intendedMs: Math.min(3000, 1400 + i * 100), timing: { interrupted: false } }));
  const r = S.staircaseThreshold(trials, { minMs: 80, maxMs: 3000 });
  assert.equal(r.status, 'missing'); assert.match(r.reason, /accuracy/);
});
test('scoring: a settled staircase gives a threshold; interrupted displays are excluded', () => {
  const ms = [1400, 1200, 1000, 1200, 1000, 800, 1000, 800, 1000, 800, 1000, 800, 1000, 800];
  const ok = ms.map((m, i) => ({ adaptive: true, responded: true, correct: i % 3 !== 2, intendedMs: m, timing: { interrupted: false } }));
  const r = S.staircaseThreshold(ok, { minMs: 120, maxMs: 3000 }); assert.equal(r.status, 'ok'); assert.ok(r.value > 800 && r.value < 1100);
  const bad = ok.map(t => Object.assign({}, t, { timing: { interrupted: true } }));
  assert.equal(S.staircaseThreshold(bad, { minMs: 120, maxMs: 3000 }).status, 'missing');
});
test('scoring: switch cost needs ≥5 correct of each type; negative cost kept', () => {
  assert.equal(S.switchCost([{ trialType: 'switch', correct: true, rtMs: 900 }]).status, 'missing');
  const t = []; for (let i = 0; i < 6; i++) { t.push({ trialType: 'switch', correct: true, rtMs: 800 }); t.push({ trialType: 'repeat', correct: true, rtMs: 900 }); }
  const r = S.switchCost(t); assert.equal(r.status, 'ok'); assert.equal(r.value, -100);
});
test('scoring: span "not established" instead of zero', () => {
  const r = S.span([{ length: 2, correct: false }, { length: 2, correct: false }]);
  assert.equal(r.status, 'missing'); assert.equal(r.value, null);
});
test('scoring: pattern partial credit', () => {
  const c = S.patternCredit([1, 2, 3, 4], [1, 2, 9]);
  assert.deepEqual([c.correctCells, c.missedCells, c.extraCells, c.exact], [2, 2, 1, false]);
});
test('rng: seeded sequences are reproducible', () => {
  const a = makeRng(42), b = makeRng(42); assert.deepEqual([a.next(), a.next(), a.int(1, 9)], [b.next(), b.next(), b.int(1, 9)]);
});
test('missing values are never zero', () => {
  for (const f of [S.missing('x'), S.notApplicable('y'), S.skipped('z')]) assert.equal(f.value, null);
});
