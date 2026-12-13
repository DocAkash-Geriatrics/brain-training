/* Shared pipeline: inputs → evaluated assessments → cognitive profile → suggested plan. Pure; used by the clinician
   dashboard, the synthetic-patient loader and the tests, so every path applies identical rules. */
import { evaluateMoca } from './moca.js';
import { evaluateCantab } from './cantab.js';
import { buildProfile } from './profile.js';
import { suggestPlan } from './suggest.js';
import { makeRecord } from './records.js';

export function assessmentRecord(pid, type, entry) {
  const result = type === 'moca' ? evaluateMoca(entry) : evaluateCantab(entry);
  return makeRecord(type, pid, { type, date: result.date, input: entry, result });
}
export function run({ pid = 'SIM', clinical, moca = null, cantab = null, prefs = {} }) {
  const m = moca ? assessmentRecord(pid, 'moca', moca) : null, c = cantab ? assessmentRecord(pid, 'cantab', cantab) : null;
  const profile = buildProfile({ moca: m, cantab: c, clinical });
  const plan = suggestPlan({ profile, clinical, prefs });
  return { moca: m, cantab: c, profile, plan };
}
