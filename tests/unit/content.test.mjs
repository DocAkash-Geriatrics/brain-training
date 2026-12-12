import { clearStore } from './setup.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
const shapes = await import('../../src/games/shapes.js');
const { makeRng } = await import('../../src/core/rng.js');
const hm = await import('../../src/data/hindi-match.js');
const recall = await import('../../src/flow/recall.js');
const store = await import('../../src/core/store.js');
const everyday = await import('../../src/games/everyday.js');
const fs = await import('node:fs');

test('Shape Space: 2,000 generated rotation and odd-one-out puzzles each have exactly one valid answer', () => {
  const r = makeRng(1);
  for (let i = 0; i < 1000; i++) {
    const n = 4 + (i % 2), o = 2 + (i % 3);
    const p = shapes.rotationPuzzle(r, o, n); assert.ok(shapes.verifyRotationPuzzle(p), 'rotation puzzle ' + i);
    const q = shapes.oddPuzzle(r, n, 3 + (i % 2)); assert.ok(shapes.verifyOddPuzzle(q), 'odd puzzle ' + i);
  }
});
test('Shape Space: generated shapes are chiral and have no rotational symmetry', () => {
  const r = makeRng(5); for (let i = 0; i < 200; i++) assert.ok(shapes.isChiralAsymmetric(shapes.randomShape(r, 5)));
  assert.equal(shapes.isChiralAsymmetric([[0, 0], [1, 0], [0, 1], [1, 1]]), false);   // square: symmetric
});
test('Hindi/Hinglish matching: Devanagari, transliteration and spelling variants', () => {
  assert.ok(recall.matches('केला', ['kela'])); assert.ok(recall.matches('kela', ['केला']));
  assert.ok(recall.matches('chhata', ['छाता'])); assert.ok(recall.matches('chata', ['chhata']));
  assert.ok(!recall.matches('kursi', ['chabi']));
  assert.ok(hm.catMatch('fruits', 'aam')); assert.ok(hm.catMatch('animals', 'elephants')); assert.equal(hm.catMatch('fruits', 'car'), null);
});
test('Medicine box: no real medicine names anywhere in the v10 source; banner text is exact', () => {
  const real = /paracetamol|metformin|amlodipine|aspirin|atorvastatin|telmisartan|glimepiride|losartan|omeprazole|pantoprazole|thyroxine|levothyroxine|donepezil|\b\d+\s?mg\b/i;
  const files = ['src/games/everyday.js', 'src/games/anchors.js', 'src/games/remember.js', 'src/games/sequence.js'];
  for (const f of files) assert.ok(!real.test(fs.readFileSync(new URL('../../' + f, import.meta.url), 'utf8')), f);
  assert.equal(everyday.MED_BANNER[0], 'Practice only. These are imaginary medicines. Do not use this game to decide how to take your own medicines.');
});
test('Stay Safe: 8 scenario types, fictional numbers and non-working links only', () => {
  assert.equal(new Set(everyday.SCAM_TYPES.map(s => s.type)).size, 8);
  const all = JSON.stringify(everyday.SCAM_TYPES);
  assert.ok(!/https?:\/\//.test(all)); assert.ok(/\.invalid/.test(all));
  const phones = all.match(/\+91[\d ]+/g) || []; phones.forEach(p => assert.match(p, /^\+91 0+ 0+/));
});
test('v9 migration: old profile and history become a legacy account; consent asked again; originals untouched', () => {
  clearStore();
  localStorage.setItem('bts2-profile', JSON.stringify({ name: 'Ramesh', age: 72, consentAt: 1700000000000 }));
  localStorage.setItem('bts2-history', JSON.stringify([{ ts: 1700000100000, key: 'm2', headline: '5/8' }, { ts: 1700000200000, key: 'm3' }]));
  localStorage.setItem('bts2-lang', JSON.stringify('hi'));
  const p = store.migrateV9();
  assert.equal(p.nickname, 'Ramesh'); assert.equal(p.consent, null); assert.equal(p.lang, 'hi');
  assert.equal(store.events(p.id).length, 2); assert.equal(store.events(p.id)[0].type, 'legacy_session_v9');
  assert.ok(localStorage.getItem('bts2-profile'));
  assert.equal(store.migrateV9(), null, 'runs once');
});
test('shared device: accounts are separate', () => {
  clearStore(); store.listAccounts().forEach(a => store.removeAccountFromDevice(a.id));
  store.addAccount({ id: 'pA', nickname: 'A', createdAt: 1 }); store.appendEvents([{ eid: 'e1', type: 'x' }]);
  store.addAccount({ id: 'pB', nickname: 'B', createdAt: 2 });
  assert.equal(store.events('pB').length, 0); assert.equal(store.events('pA').length, 1);
  store.setCurrent('pA'); assert.equal(store.profile().nickname, 'A');
  store.removeAccountFromDevice('pA'); assert.equal(store.listAccounts().length, 1); assert.equal(store.events('pA').length, 0);
});
