/* Clinician dashboard — programme parts (10.2 baseline). Versions 10.3 and 10.4 extend this module with cognitive
   profiling, allocation, scheduling, adherence and follow-up. */
import { h, clear } from '../core/dom.js';
import { btn, card, banner } from '../ui/components.js';
import * as sync from '../core/sync.js';
import * as cs from '../clinical/clinic-store.js';
import { MEASURES } from '../clinical/cantab.js';
import { ACTIVE_STATUSES } from '../clinical/records.js';
import { DEFAULT_SCHEDULE } from '../core/config.js';
import { assessmentSummary } from './clinician.js';

const soon = (body, what, ver) => body.append(h('p', { class: 'note', text: `${what}: available from version ${ver}.` }));
export const cognitiveTab = (b) => soon(b, 'Cognitive profile', '10.3');
export const planTab = (b) => soon(b, 'Suggested exercise plan', '10.3');
export const adherenceTab = (b) => soon(b, 'Adherence and tolerance', '10.4');
export const followupTab = (b) => soon(b, 'Follow-up schedule', '10.4');
export const reportsTab = (b) => soon(b, 'Progress report', '10.4');
export const allOpenFlags = () => [];
export function programmeTab(body, pid) {
  const c = cs.latest(pid, 'codes'), a = cs.latest(pid, 'approvals');
  body.append(c ? card([h('p', { text: 'Participant access code' }), h('p', { class: 'code big', text: c.data.code })]) : h('p', { text: 'No access code issued yet.' }), a ? h('p', { class: 'small', text: `Approved by ${a.data.approvedBy} on ${new Date(a.ts).toLocaleDateString()} (${a.data.status})` }) : null);
}
export function wizardProfileStep(body, W) {
  const as = cs.list(W.pid, 'assessments');
  body.append(h('p', { text: as.length ? 'Results recorded:' : 'No cognitive assessment results recorded (pathway D).' }), ...as.map(a => card([h('h4', { text: a.data.type.toUpperCase() + ' — ' + a.data.date }), assessmentSummary(a)])));
}
export function wizardPlanStep(body) { body.append(h('p', { text: 'General multidomain programme: every activity equally available (version 10.2 baseline).' })); }

/* reasons a programme cannot be activated */
export function activationBlockers(pid) {
  const out = [], pr = cs.latest(pid, 'profiles'), as = cs.list(pid, 'assessments');
  if (!pr) out.push('No clinical profile recorded');
  const pw = pr && pr.data.pathway;
  if ((pw === 'A' || pw === 'C') && !as.some(a => a.data.type === 'moca')) out.push('Pathway ' + pw + ' needs a MoCA result');
  if ((pw === 'B' || pw === 'C') && !as.some(a => a.data.type === 'cantab')) out.push('Pathway ' + pw + ' needs a CANTAB result');
  for (const a of as.filter(a => a.data.type === 'cantab')) {
    const un = MEASURES.filter(m => { const x = a.data.result.measures[m.key]; return x.percentile && x.percentile.value != null && !x.verified; });
    if (un.length) out.push(`CANTAB ${a.data.date}: ${un.length} measure(s) not confirmed by the clinician (${un.map(m => m.test).join(', ')})`);
  }
  return out;
}
export function recordApproval(pid, { status, approvedBy, notes }) {
  return cs.append(pid, 'approvals', 'approval', { status, approvedBy, notes, programme: currentProgramme(pid) });
}
export function currentProgramme(pid) { const pr = cs.latest(pid, 'profiles'); return { kind: 'general-10.2', weights: { m1: 1, m2: 1, m3: 1, m4: 1, m5: 1, m6: 1, m8: 1 }, schedule: DEFAULT_SCHEDULE, startTier: pr && (pr.data.supportedOnly || pr.data.supervision === 'direct') ? 'supported' : 'standard' }; }
/* the device receives only the approved programme — no assessment results, no labels */
export async function issueCode(pid, key) {
  const st = cs.latest(pid, 'status'); if (!st || !ACTIVE_STATUSES.includes(st.data.status)) return { ok: false, error: 'Programme is not approved for practice' };
  const prog = devicePlan(pid);
  const prev = cs.latest(pid, 'codes');
  const r = await sync.clinicSavePlan(key, Object.assign({ code: prev ? prev.data.code : '' }, prog), !prev);
  if (!r.ok) return { ok: false, error: 'Could not save the code: ' + r.error };
  if (!prev) cs.append(pid, 'codes', 'code', { code: r.code });
  return { ok: true, code: r.code };
}
export function devicePlan(pid) { const p = currentProgramme(pid), st = cs.latest(pid, 'status'); return { type: 'patient', label: cs.participant(pid).pseudonym, clinicalPid: pid, startTier: p.startTier, weights: p.weights, schedule: p.schedule, active: true, supervision: st.data.status === 'caregiver_required' ? 'caregiver' : 'none' }; }
export function onStatusChange(pid, status, key) { const c = cs.latest(pid, 'codes'); if (!c) return; sync.clinicSavePlan(key, Object.assign({ code: c.data.code }, devicePlan(pid), { active: status !== 'discontinued', paused: status === 'paused' }), false); }
export const afterAssessment = () => {};

/* ---------- research exports (10.2: assessments) ---------- */
const csvCell = v => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const toCsv = (cols, rows) => [cols.join(','), ...rows.map(r => cols.map(c => csvCell(r[c])).join(','))].join('\n');
export function assessmentRows() {
  const rows = [];
  for (const p of cs.participants()) for (const a of cs.list(p.pid, 'assessments')) {
    const r = a.data.result, base = { record_id: a.id, pid: p.pid, assessment_type: a.data.type, assessment_date: a.data.date, recorded_ts: new Date(a.ts).toISOString(), app_version: a.appVersion, algorithm_version: a.algorithmVersion, entry_source: a.provenance.source };
    if (a.data.type === 'moca') rows.push(Object.assign(base, { moca_version: r.version, moca_level: r.level, moca_total_context: r.totalForContext.value, moca_total_status: r.totalForContext.status, moca_unadjusted: r.unadjustedTotal.value, moca_edu_points: r.educationAdjustment ? r.educationAdjustment.points : null, moca_partial: !!r.partial, moca_mis: r.mis.value, moca_mis_status: r.mis.status,
      ...Object.fromEntries(Object.entries(r.sections || {}).map(([k, s]) => ['moca_' + k, s.value])) }));
    else for (const m of MEASURES) { const x = r.measures[m.key]; rows.push(Object.assign({}, base, { cantab_measure: m.measureId, cantab_test: m.test, cantab_unit: m.unit, cantab_raw: x.raw && x.raw.value, cantab_percentile: x.percentile && x.percentile.value, cantab_pct_lo: x.range && x.range.lo, cantab_pct_hi: x.range && x.range.hi, cantab_class: x.classification, cantab_status: x.percentile && x.percentile.status, cantab_verified: !!x.verified, cantab_report_format: r.reportFormat })); }
  }
  return rows;
}
function download(name, textOut, type) { const a = h('a', { href: URL.createObjectURL(new Blob([textOut], { type })), download: name }); document.body.appendChild(a); a.click(); a.remove(); }
export function exportsView(box) {
  const rows = assessmentRows(), cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
  box.append(h('h2', { text: 'Research exports' }), h('p', { text: `${cs.participants().length} participants, ${rows.length} assessment rows. Pseudonymous IDs only. Variables are described in docs/phase2/DATA_DICTIONARY.md.` }),
    h('div', { class: 'opt' }, [btn('Assessments (CSV)', () => download('bts-assessments.csv', toCsv(cols, rows), 'text/csv'), { kind: 'primary' }), btn('All clinical records (JSON)', () => download('bts-clinical.json', JSON.stringify(cs.db(), null, 1), 'application/json'), { kind: 'secondary' })]));
}
