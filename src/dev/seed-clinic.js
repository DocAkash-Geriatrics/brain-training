/* Loads the synthetic patients A–T into the development clinic store, running the same pipeline as the dashboard.
   Development only. Every record is marked synthetic. */
import * as cs from '../clinical/clinic-store.js';
import { SYNTHETIC_PATIENTS } from './synthetic-patients.js';
import { validateProfile } from '../clinical/records.js';
import { evaluateMoca } from '../clinical/moca.js';
import { evaluateCantab } from '../clinical/cantab.js';
import { buildProfile, PROFILE_ALGORITHM } from '../clinical/profile.js';
import { suggestPlan, ALLOCATION_VERSION } from '../clinical/suggest.js';
import { weekSchedule, NO_ELIGIBLE, SCHEDULER_VERSION } from '../clinical/scheduler.js';
import { defaultConfig, suggestTemplate, addDays, isoLocal } from '../clinical/programme.js';
export const SYNTHETIC_WEEKS_AGO = 15;

export function seedSynthetic({ now = Date.now(), dayMinutes = [15, 15, 15, 15, 15, 15, 0] } = {}) {
  const made = [];
  for (const sp of SYNTHETIC_PATIENTS) {
    const pseudonym = 'SYN-' + sp.id;
    if (cs.participants().some(p => p.pseudonym === pseudonym)) continue;
    const pid = cs.createParticipant({ pseudonym, synthetic: true, now });
    const v = validateProfile(Object.assign({ pseudonym }, sp.clinical));
    const prof = cs.append(pid, 'profiles', 'profile', Object.assign({}, v.profile, { pseudonym: undefined, syntheticNote: sp.note }), { provenance: { source: 'synthetic' } });
    let m = null, c = null;
    if (sp.moca) m = cs.append(pid, 'assessments', 'moca', { type: 'moca', date: sp.moca.date, input: sp.moca, result: evaluateMoca(sp.moca) }, { provenance: { source: 'synthetic' } });
    if (sp.cantab) c = cs.append(pid, 'assessments', 'cantab', { type: 'cantab', date: sp.cantab.date, input: sp.cantab, result: evaluateCantab(sp.cantab) }, { provenance: { source: 'synthetic' } });
    const clinical = Object.assign({}, sp.clinical);
    const profile = buildProfile({ moca: m, cantab: c, clinical });
    const pr = cs.append(pid, 'cognitiveProfiles', 'cognitive_profile', profile, { algorithmVersion: PROFILE_ALGORITHM });
    const plan = suggestPlan({ profile, clinical, prefs: sp.prefs || {} });
    cs.append(pid, 'resolutions', 'clinician_resolution', { profileId: pr.id, domains: Object.fromEntries(Object.entries(plan.domainPriorities).map(([d, x]) => [d, { priority: x.priority }])) });
    const sug = cs.append(pid, 'suggestions', 'allocation_suggestion', plan, { algorithmVersion: ALLOCATION_VERSION });
    const draft = cs.append(pid, 'programmes', 'programme', { state: 'draft', plan, dayMinutes: sp.dayMinutes || dayMinutes, suggestionId: sug.id, clinicianModifications: [], schedulerVersion: SCHEDULER_VERSION }, { algorithmVersion: ALLOCATION_VERSION });
    const ok = weekSchedule(plan, { pid, dayMinutes: draft.data.dayMinutes }).status !== NO_ELIGIBLE;
    const status = !ok ? 'awaiting_review' : sp.clinical.supervision === 'direct' || sp.clinical.supervision === 'present' ? 'caregiver_required' : sp.clinical.supportedOnly ? 'approved_supported' : 'approved_independent';
    if (ok) { const ap = cs.append(pid, 'programmes', 'programme', Object.assign({}, draft.data, { state: 'approved', approvedBy: 'SYN', approvedAt: now }), { algorithmVersion: ALLOCATION_VERSION, supersedes: draft.id }); cs.append(pid, 'approvals', 'approval', { status, approvedBy: 'SYN', programmeId: ap.id, programmeVersion: ap.version }); }
    const template = suggestTemplate(sp.clinical), startDate = addDays(cs.setting('dev:referenceDate', null) || isoLocal(new Date(now)), -7 * SYNTHETIC_WEEKS_AGO);
    cs.append(pid, 'schedules', 'schedule', { state: 'confirmed', confirmedBy: 'SYN', config: defaultConfig({ startDate, template, clinical: sp.clinical }), reason: 'synthetic baseline schedule' });
    cs.append(pid, 'goals', 'goal', { goalId: 'g1', text: 'Remember the weekly medicine routine without reminders', status: 'not_started' });
    cs.append(pid, 'goals', 'goal', { goalId: 'g2', text: 'Keep track of household money for the week', status: 'not_started' });
    cs.append(pid, 'status', 'status', { status, reason: ok ? 'synthetic approval' : 'NO_ELIGIBLE_ACTIVITY — review needed' });
    made.push({ id: sp.id, pid, status });
    cs.setSetting('synthetic:' + pid, sp.id);
  }
  return made;
}
