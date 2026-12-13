/* Suggested programme (spec §13–§18). Version 'pers-1.0'. Produces an EDITABLE suggestion with a reason for every
   activity; nothing is active until a clinician approves it. Replaces alloc-v9-legacy for new programmes. */
import { ACTIVITIES, ACTIVITY, DOMAINS, DOMAIN_LABEL, DOMAIN_ACTIVITIES } from './catalogue.js';

export const ALLOCATION_VERSION = 'pers-1.0';
export const PRIORITIES = [['primary', 'Primary target'], ['secondary', 'Secondary target'], ['maintenance', 'Maintenance'], ['functional', 'Functional support'], ['optional', 'Optional'], ['temp_excluded', 'Temporarily excluded'], ['perm_excluded', 'Permanently excluded from the current plan']];
export const SCHEDULED = ['primary', 'secondary', 'maintenance', 'functional'];          // the four budget categories
const RANK = { primary: 4, secondary: 3, functional: 2, maintenance: 1, optional: 0, temp_excluded: -1, perm_excluded: -1 };
export const DEFAULT_BUDGET = { primary: 40, secondary: 25, maintenance: 15, functional: 20 };
export const DEFAULT_PREFS = { timePressure: 'permitted', caregiver: false, responseMethods: ['self', 'helper', 'speak', 'type'], excludedGames: [], excludedModes: [], preferredGames: [], preferredModes: [], difficulty: {}, budget: DEFAULT_BUDGET, supportedOnly: false };

/* domain status → suggested priority */
const fromStatus = { concordant_concern: 'primary', clinician_concern: 'primary', moca_concern: 'secondary', cantab_concern: 'secondary', discordant: 'secondary', functional_concern: 'functional', relative_strength: 'maintenance', no_current_concern: 'maintenance', insufficient: 'maintenance', not_assessed: 'maintenance' };
const reasonFor = { concordant_concern: 'both assessments point here', clinician_concern: 'clinician-recorded priority', moca_concern: 'MoCA section below maximum (review candidate)', cantab_concern: 'CANTAB report class in a concern range', discordant: 'assessments disagree — confirm after review', functional_concern: 'functional needs or goals', relative_strength: 'relative strength — maintain', no_current_concern: 'no current concern — maintain', insufficient: 'insufficient information — general practice', not_assessed: 'not assessed — general practice' };

export function suggestDomainPriorities(profile) {
  return Object.fromEntries(DOMAINS.map(([d]) => { const D = profile.domains[d]; return [d, { priority: fromStatus[D.status] || 'maintenance', reason: reasonFor[D.status] || '' }]; }));
}
/* activity eligibility under clinician preferences and the clinical profile; returns {ok, reason} */
export function eligibility(a, prefs, clinical = {}) {
  if ((prefs.excludedGames || []).includes(a.game)) return { ok: false, reason: 'game excluded by clinician' };
  if ((prefs.excludedModes || []).includes(a.id)) return { ok: false, reason: 'mode excluded by clinician' };
  if (prefs.timePressure === 'prohibited' && a.timed) return { ok: false, reason: 'time pressure prohibited' };
  if ((prefs.supportedOnly || clinical.supportedOnly) && !a.supported) return { ok: false, reason: 'restricted to supported functional activities' };
  if ((clinical.access || []).includes('colour') && a.colour) return { ok: false, reason: 'colour discrimination difficulty' };
  if (clinical.literacy === 'none' && a.reading) return { ok: false, reason: 'requires reading' };
  return { ok: true };
}
/* build activity list from domain priorities. Each activity gets ONE budget category: the best priority of its
   primary domain; secondary-tag domains can raise it at most to "secondary"; functional activities are never below
   "functional". So a game touching several domains is counted once. */
export function suggestActivities(domainPriorities, prefs = DEFAULT_PREFS, clinical = {}, profile = null) {
  const pr = d => (domainPriorities[d] || {}).priority || 'maintenance';
  const want = new Map();
  const add = (id, why) => { if (!ACTIVITY[id]) return; if (!want.has(id)) want.set(id, []); want.get(id).push(why); };
  for (const [d] of DOMAINS) {
    const p = pr(d); if (RANK[p] < 0 || p === 'optional') continue;
    const linked = profile ? (profile.domains[d].evidence || []).filter(e => e.reading === 'concern').flatMap(e => e.activities) : [];
    const pool = p === 'maintenance' ? DOMAIN_ACTIVITIES[d].filter(id => ACTIVITY[id].familiar || ACTIVITY[id].primary === d).slice(0, 2) : [...new Set([...linked, ...DOMAIN_ACTIVITIES[d].slice(0, 4)])];
    pool.forEach(id => add(id, `${DOMAIN_LABEL[d]} (${p})`));
  }
  ['m7:checkin', 'm8:calendar', 'm8:medbox', 'm8:hisaab', 'm8:staysafe'].forEach(id => add(id, 'functional activities stay available throughout the programme'));
  (prefs.preferredModes || []).forEach(id => add(id, 'clinician-preferred mode'));
  (prefs.preferredGames || []).forEach(g => ACTIVITIES.filter(a => a.game === g).slice(0, 2).forEach(a => add(a.id, 'clinician-preferred game')));
  const out = [];
  for (const [id, whys] of want) {
    const a = ACTIVITY[id];
    let r = RANK[pr(a.primary)] ?? 1;
    for (const s of a.secondary) r = Math.max(r, Math.min(RANK[pr(s)] ?? 0, RANK.secondary));
    if (a.functional) r = Math.max(r, RANK.functional);
    let category = Object.keys(RANK).find(k => RANK[k] === r && SCHEDULED.includes(k)) || 'maintenance';
    const el = eligibility(a, prefs, clinical);
    const pref = (prefs.activityPriority || {})[id];
    if (pref) category = pref;
    out.push({ id, game: a.game, mode: a.mode, name: a.name, category, primaryDomain: a.primary, domains: [a.primary, ...a.secondary], timed: a.timed, eligible: el.ok && SCHEDULED.includes(category), exclusion: el.ok ? (SCHEDULED.includes(category) ? null : PRIORITIES.find(p => p[0] === category)[1]) : el.reason, rationale: [...new Set(whys)].join('; ') });
  }
  return out.sort((x, y) => RANK[y.category] - RANK[x.category] || x.id.localeCompare(y.id));
}
export function suggestPlan({ profile, clinical = {}, prefs = {} }) {
  const P = Object.assign({}, DEFAULT_PREFS, prefs);
  if (!prefs.timePressure && profile && profile.hypotheses.some(h => h.id === 'untimed_recognition')) P.timePressure = 'gradual';
  if (clinical.supportedOnly) P.supportedOnly = true;
  const domainPriorities = Object.assign(suggestDomainPriorities(profile), prefs.domainPriorities || {});
  const activities = suggestActivities(domainPriorities, P, clinical, profile);
  /* suggested starting tier: supported by default; standard only for independent, smartphone-familiar participants (clinician can change; never from diagnosis or scores alone) */
  const startTier = !clinical.supportedOnly && clinical.independence === 'independent' && clinical.familiarity === 'high' && !['present', 'direct'].includes(clinical.supervision) ? 'standard' : 'supported';
  return { allocationVersion: ALLOCATION_VERSION, domainPriorities, activities, prefs: P, startTier, hypotheses: profile ? profile.hypotheses : [], generatedFrom: profile ? profile.basedOn : null };
}
