/* Clinical record model (spec §3, §6, §33). Every record: id, pid (pseudonymous), ts, appVersion, algorithmVersion,
   schema, provenance. Records are immutable; a change creates a new version that points to the one it replaces. */
import { APP_VERSION } from '../core/config.js';
import { parseNum, STATUS } from './values.js';

export const CLINICAL_SCHEMA = 'clin-1.0';
let seq = 0;
export const newRecordId = (kind) => kind.slice(0, 3) + '-' + Date.now().toString(36) + '-' + (++seq).toString(36) + Math.random().toString(36).slice(2, 6);
export function makeRecord(kind, pid, data, { algorithmVersion = null, provenance = {}, version = 1, supersedes = null, now = Date.now() } = {}) {
  return Object.freeze({ id: newRecordId(kind), kind, pid, ts: now, appVersion: APP_VERSION, schema: CLINICAL_SCHEMA, algorithmVersion, version, supersedes, provenance: Object.freeze(Object.assign({ enteredBy: 'clinician', source: 'manual' }, provenance)), data: Object.freeze(data) });
}

/* §3 categories — the clinician decides; nothing is inferred from scores or games */
export const CATEGORIES = [
  ['scd', 'Subjective cognitive impairment / decline'], ['mci', 'Mild cognitive impairment'],
  ['major_ncd', 'Major neurocognitive disorder (includes mild dementia)'], ['other', 'Other clinician-defined cognitive impairment'], ['under_evaluation', 'Diagnosis under evaluation']
];
export const SEVERITY = [['none', 'Not applicable'], ['mild', 'Mild'], ['moderate', 'Moderate'], ['severe', 'Severe'], ['not_stated', 'Not stated']];
export const INDEPENDENCE = [['independent', 'Independent'], ['some_help', 'Needs some help'], ['substantial_help', 'Needs substantial help'], ['dependent', 'Dependent']];
export const SUPERVISION = [['none', 'None'], ['available', 'Caregiver available if needed'], ['present', 'Caregiver present during sessions'], ['direct', 'Direct supervision required']];
export const LITERACY = [['reads_writes', 'Reads and writes comfortably'], ['limited', 'Limited reading'], ['none', 'Does not read']];
export const FAMILIARITY = [['high', 'Uses a smartphone daily'], ['some', 'Some experience'], ['none', 'No experience']];
export const PROGRAMME_STATUS = [
  ['draft', 'Draft'], ['awaiting_review', 'Awaiting clinical review'], ['approved_independent', 'Approved for independent practice'], ['approved_supported', 'Approved for supported practice'],
  ['caregiver_required', 'Caregiver supervision required'], ['paused', 'Temporarily paused'], ['reassessment_requested', 'Repeat assessment requested'], ['discontinued', 'Programme discontinued']
];
export const ACTIVE_STATUSES = ['approved_independent', 'approved_supported', 'caregiver_required'];
export const ACCESS_FLAGS = [['visual', 'Visual difficulties'], ['hearing', 'Hearing difficulties'], ['motor', 'Motor impairment'], ['tremor', 'Tremor or touchscreen difficulties'], ['colour', 'Colour discrimination difficulties'], ['speech', 'Speech or language difficulties']];
/* Optional clinician-assessed results: score ranges only (instruments are not reproduced; no cut-offs are applied). */
export const OPTIONAL_SCALES = [
  { key: 'cdr_global', label: 'Clinical Dementia Rating — global', values: [0, 0.5, 1, 2, 3] },
  { key: 'cdr_sb', label: 'Clinical Dementia Rating — sum of boxes', min: 0, max: 18, step: 0.5 },
  { key: 'lawton', label: 'Lawton IADL', min: 0, max: 8, integer: true },
  { key: 'katz', label: 'Katz ADL', min: 0, max: 6, integer: true },
  { key: 'gds', label: 'Geriatric Depression Scale (state version in notes)', min: 0, max: 30, integer: true, needsVersion: true },
  { key: 'cfs', label: 'Clinical Frailty Scale', min: 1, max: 9, integer: true },
  { key: 'caregiver_burden', label: 'Caregiver burden (state instrument)', min: 0, max: 200, needsVersion: true }
];
export const PATHWAYS = [['A', 'MoCA only (default)'], ['B', 'CANTAB only'], ['C', 'MoCA and CANTAB'], ['D', 'General / function-based programme']];

/* validate a clinical profile. Returns {errors, profile} with numbers parsed and missing kept missing */
export function validateProfile(p) {
  const errors = [], o = Object.assign({}, p);
  const num = (k, opts, label) => { const r = parseNum(p[k], opts); if (!r.ok) errors.push({ field: k, message: `${label}: ${r.error}` }); o[k] = r.ok ? (r.value == null ? { value: null, status: STATUS.missing } : { value: r.value, status: STATUS.entered }) : { value: null, status: STATUS.missing }; };
  num('ageAtAssessment', { integer: true, min: 18, max: 110 }, 'Age at assessment');
  num('educationYears', { min: 0, max: 30, allowNegative: false }, 'Years of formal education');
  num('preferredMinutes', { integer: true, min: 3, max: 60 }, 'Preferred exercise duration');
  if (!p.category) errors.push({ field: 'category', message: 'Choose the clinical category (the clinician decides; it is never inferred)' });
  if (!p.pseudonym || !/^[A-Za-z0-9-]{3,20}$/.test(p.pseudonym)) errors.push({ field: 'pseudonym', message: 'Pseudonymous ID: 3–20 letters, digits or hyphens; no names' });
  o.scales = {};
  for (const s of OPTIONAL_SCALES) {
    const raw = p.scales && p.scales[s.key]; if (raw == null || raw === '') { o.scales[s.key] = { value: null, status: STATUS.not_assessed }; continue; }
    if (s.values) { const n = Number(raw); if (!s.values.includes(n)) errors.push({ field: 'scales.' + s.key, message: `${s.label}: must be one of ${s.values.join(', ')}` }); o.scales[s.key] = { value: n, status: STATUS.entered }; continue; }
    const r = parseNum(raw, { integer: !!s.integer, min: s.min, max: s.max }); if (!r.ok) errors.push({ field: 'scales.' + s.key, message: `${s.label}: ${r.error}` });
    o.scales[s.key] = r.ok ? { value: r.value, status: STATUS.entered, version: p.scaleVersions && p.scaleVersions[s.key] || null } : { value: null, status: STATUS.missing };
  }
  return { errors, profile: o };
}
