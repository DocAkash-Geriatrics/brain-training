/* 10.6 interface option: suggested from support needs only; device choice overrides the clinic default */
import './setup.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { suggestInterface } from '../../src/clinic/extensions.js';
import * as store from '../../src/core/store.js';
import * as settings from '../../src/core/settings.js';

test('suggestion uses support needs, never scores or diagnoses', () => {
  assert.equal(suggestInterface({ independence: 'independent', supervision: 'none', familiarity: 'high' }), 'standard');
  assert.equal(suggestInterface({ independence: 'some_help' }), 'simplified');
  assert.equal(suggestInterface({ familiarity: 'none', independence: 'independent' }), 'simplified');
  assert.equal(suggestInterface({ supervision: 'present', independence: 'independent' }), 'simplified');
  assert.equal(suggestInterface({ independence: 'dependent' }), 'supported');
  assert.equal(suggestInterface({ supervision: 'direct' }), 'supported');
  assert.equal(suggestInterface({}, { supportedOnly: true }), 'supported');
  /* adding test scores or a diagnostic category changes nothing */
  const base = { independence: 'independent', supervision: 'none', familiarity: 'high' };
  for (const extra of [{ category: 'major_ncd', severity: 'moderate' }, { mocaTotal: 12 }, { cantab: { pal: 1 } }, { category: 'mci' }]) assert.equal(suggestInterface(Object.assign({}, base, extra)), 'standard');
});
test('effective interface: device choice, else clinic plan, else standard', () => {
  store.addAccount({ id: 'u1', nickname: 'A', createdAt: 0, plan: { interface: 'supported' } });
  assert.equal(settings.uiLevel(), 'supported');
  settings.update({ ui: 'simplified' }); assert.equal(settings.uiLevel(), 'simplified');
  settings.update({ ui: 'bogus' }); assert.equal(settings.uiLevel(), 'supported', 'invalid values fall back to the clinic choice');
  store.addAccount({ id: 'u2', nickname: 'B', createdAt: 0, plan: null }); assert.equal(settings.uiLevel(), 'standard');
});
