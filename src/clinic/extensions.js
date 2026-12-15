/* Clinician dashboard — programme parts. 10.3: cognitive profile review, editable suggested programme, approval with
   version history, schedule preview, device programme. (10.4 adds adherence, follow-up, reports via ./longitudinal.js.) */
import { h, clear } from '../core/dom.js';
import { btn, card, banner } from '../ui/components.js';
import * as sync from '../core/sync.js';
import * as cs from '../clinical/clinic-store.js';
import { MEASURES } from '../clinical/cantab.js';
import { ACTIVE_STATUSES } from '../clinical/records.js';
import { buildProfile, STATUSES, PROFILE_ALGORITHM } from '../clinical/profile.js';
import { suggestPlan, suggestActivities, PRIORITIES, SCHEDULED, DEFAULT_BUDGET, ALLOCATION_VERSION } from '../clinical/suggest.js';
import { weekSchedule, minutesByCategory, NO_ELIGIBLE, SCHEDULER_VERSION } from '../clinical/scheduler.js';
import { ACTIVITY, DOMAINS, DOMAIN_LABEL } from '../clinical/catalogue.js';
import { GAMES, byId } from '../games/registry.js';
import { assessmentSummary, KEY, openParticipant, labelOf } from './clinician.js';
import { field, select, checkbox, num, errorList } from './forms.js';
import * as L from './longitudinal.js';

export const { adherenceTab, followupTab, reportsTab, allOpenFlags, settingsExtra } = L;
const PRI = Object.fromEntries(PRIORITIES);
const CAT_LABEL = { primary: 'Primary', secondary: 'Secondary', maintenance: 'Maintenance', functional: 'Functional' };
const latestOf = (pid, type) => cs.latest(pid, 'assessments', a => a.data.type === type);

/* ---------- cognitive profile ---------- */
export function computeProfile(pid) {
  const pr = cs.latest(pid, 'profiles');
  return buildProfile({ moca: latestOf(pid, 'moca'), cantab: latestOf(pid, 'cantab'), clinical: pr ? plainClinical(pr.data) : {} });
}
export const plainClinical = d => Object.assign({}, d, { educationYears: d.educationYears && d.educationYears.value, ageAtAssessment: d.ageAtAssessment && d.ageAtAssessment.value, preferredMinutes: d.preferredMinutes && d.preferredMinutes.value });
function profileTable(prof, resolutions, editable) {
  const rows = DOMAINS.map(([d]) => {
    const D = prof.domains[d], res = resolutions[d] || {};
    const pri = select(PRIORITIES, res.priority || null, { 'aria-label': D.label + ' approved priority', 'data-domain-priority': d, disabled: !editable, onChange: e => { resolutions[d] = Object.assign({}, resolutions[d], { priority: e.target.value }); } });
    const interp = h('input', { type: 'text', value: res.interpretation || '', 'aria-label': D.label + ' clinician interpretation', disabled: !editable, onInput: e => { resolutions[d] = Object.assign({}, resolutions[d], { interpretation: e.target.value }); } });
    return h('tr', null, [h('th', { scope: 'row', text: D.label }), h('td', null, [h('span', { class: 'pill', text: D.statusLabel })]),
      h('td', null, D.evidence.length ? D.evidence.map(e => h('div', { class: 'small', text: `${e.source} ${e.item}: ${e.score} → ${e.reading}${e.date ? ' (' + e.date + ')' : ''}` })) : [h('span', { class: 'small', text: '—' })]),
      h('td', { class: 'small', text: [D.evidenceQuality, ...D.missing, ...D.flags, ...D.functionalConcerns].filter(Boolean).join('; ') }),
      h('td', { class: 'small', text: D.explanation }), h('td', null, [interp]), h('td', null, [pri])]);
  });
  return h('div', { class: 'tablewrap' }, [h('table', { class: 'data' }, [h('tr', null, ['Domain', 'Evidence status', 'Evidence', 'Quality / missing / flags', 'Explanation', 'Clinician interpretation', 'Approved priority'].map(x => h('th', { scope: 'col', text: x }))), ...rows])]);
}
function profileNotes(prof) {
  return h('div', null, [
    prof.prompts.length ? card([h('h3', { text: 'Review prompts' }), ...prof.prompts.map(p => h('p', { class: 'flag', text: '⚑ ' + p }))]) : null,
    prof.flags.length ? card([h('h3', { text: 'Discrepancies and timing' }), ...prof.flags.map(p => h('p', { class: 'flag', text: '⚑ ' + p }))]) : null,
    prof.notes.length ? h('div', null, prof.notes.map(n => h('p', { class: 'small note', text: n }))) : null,
    prof.hypotheses.length ? card([h('h3', { text: 'Strength-based hypotheses (provisional)' }), h('ul', null, prof.hypotheses.map(x => h('li', null, [h('strong', { text: x.text }), ' ', h('span', { class: 'small', text: '— ' + x.reason })])))]) : null,
    h('p', { class: 'small note', text: 'These statuses summarise evidence for review. They are not diagnoses and do not indicate severity, aetiology or pathology.' })]);
}
export function wizardProfileStep(body, W) {
  W.prof = computeProfile(W.pid);
  const sug = suggestPlan({ profile: W.prof, clinical: plainClinical(cs.latest(W.pid, 'profiles').data), prefs: W.prefsSeed || {} });
  W.resolutions = W.resolutions || Object.fromEntries(Object.entries(sug.domainPriorities).map(([d, x]) => [d, { priority: x.priority }]));
  body.append(h('p', { text: 'Suggested priorities are pre-filled from the evidence. Confirm, dismiss or change each, and record your interpretation where findings disagree.' }), profileTable(W.prof, W.resolutions, true), profileNotes(W.prof));
}
export function wizardProfileSave(W) {
  W.profRec = cs.append(W.pid, 'cognitiveProfiles', 'cognitive_profile', W.prof, { algorithmVersion: PROFILE_ALGORITHM });
  W.resRec = cs.append(W.pid, 'resolutions', 'clinician_resolution', { profileId: W.profRec.id, domains: W.resolutions });
  W.plan = null;
}
export function cognitiveTab(body, pid) {
  const rec = cs.latest(pid, 'cognitiveProfiles'), res = cs.latest(pid, 'resolutions');
  if (!rec) { body.append(h('p', { text: 'No cognitive profile yet.' }), btn('Build profile from current assessments', () => { cs.append(pid, 'cognitiveProfiles', 'cognitive_profile', computeProfile(pid), { algorithmVersion: PROFILE_ALGORITHM }); openParticipant(pid, 'cognitive'); }, { kind: 'secondary' })); return; }
  const fresh = computeProfile(pid), changed = JSON.stringify(fresh.basedOn) !== JSON.stringify(rec.data.basedOn);
  body.append(h('p', { class: 'small note', text: `Profile ${rec.algorithmVersion}, ${new Date(rec.ts).toLocaleDateString()} · ${cs.list(pid, 'cognitiveProfiles').length} version(s) kept` }),
    changed ? banner('Newer assessment results exist. Rebuild the profile to review them (the earlier profile is kept).', 'warn') : null, profileTable(rec.data, (res && res.data.domains) || {}, false), profileNotes(rec.data),
    btn('Rebuild profile (new version)', () => { cs.append(pid, 'cognitiveProfiles', 'cognitive_profile', fresh, { algorithmVersion: PROFILE_ALGORITHM }); openParticipant(pid, 'cognitive'); }, { kind: 'secondary' }));
}

/* ---------- suggested programme ---------- */
export const DEFAULT_DAY_MINUTES = [15, 15, 15, 15, 15, 15, 0];
function buildPlan(W) {
  const clinical = plainClinical(cs.latest(W.pid, 'profiles').data);
  const dp = Object.fromEntries(Object.entries(W.resolutions || {}).map(([d, r]) => [d, { priority: r.priority || 'maintenance', reason: 'clinician-approved' }]));
  const base = suggestPlan({ profile: W.prof || computeProfile(W.pid), clinical, prefs: Object.assign({}, W.prefsSeed || {}, { domainPriorities: dp }) });
  return { base, plan: JSON.parse(JSON.stringify(base)), clinical };
}
export function recompute(W) { W.plan.activities = suggestActivities(W.plan.domainPriorities, W.plan.prefs, W.clinical, W.prof); }
export function wizardPlanStep(body, W) {
  if (!W.plan) { const b = buildPlan(W); W.suggestion = b.base; W.plan = b.plan; W.clinical = b.clinical; W.dayMinutes = W.dayMinutes || DEFAULT_DAY_MINUTES.slice(); }
  const P = W.plan, pr = P.prefs, wrap = h('div');
  const redraw = () => { clear(wrap); drawPlan(wrap, W); };
  const tp = select([['permitted', 'Permitted'], ['gradual', 'Gradual (start untimed; limited time pressure)'], ['prohibited', 'Prohibited (no timed activities)']], pr.timePressure, { onChange: e => { pr.timePressure = e.target.value; recompute(W); redraw(); } });
  const cg = checkbox('Caregiver assistance during sessions', pr.caregiver); cg.input.addEventListener('change', e => { pr.caregiver = e.target.checked; });
  /* 10.6 patient interface option: suggested from support needs only (independence, supervision, device familiarity, supported-only) */
  const uiSug = suggestInterface(W.clinical || {}, pr);
  if (!pr.interface) pr.interface = uiSug;
  const ui = select([['standard', 'Standard — for independent users'], ['simplified', 'Simplified — less information, fewer choices'], ['supported', 'Supported — one action at a time, helper guidance']], pr.interface, { 'data-interface': '1', onChange: e => { pr.interface = e.target.value; } });
  const so = checkbox('Supported functional activities only', pr.supportedOnly); so.input.addEventListener('change', e => { pr.supportedOnly = e.target.checked; recompute(W); redraw(); });
  const rm = [['self', 'Self-check'], ['helper', 'Helper scores'], ['speak', 'Speaking (microphone)'], ['type', 'Typing']].map(([k, l]) => { const c = checkbox(l, pr.responseMethods.includes(k)); c.input.addEventListener('change', e => { pr.responseMethods = e.target.checked ? [...new Set([...pr.responseMethods, k])] : pr.responseMethods.filter(x => x !== k); }); return c.el; });
  const games = GAMES.map(g => { const c = checkbox(g.name[0], (pr.excludedGames || []).includes(g.id)); c.input.setAttribute('data-exclude-game', g.id); c.input.addEventListener('change', e => { pr.excludedGames = e.target.checked ? [...new Set([...(pr.excludedGames || []), g.id])] : pr.excludedGames.filter(x => x !== g.id); recompute(W); redraw(); }); return c.el; });
  const bud = SCHEDULED.map(k => { const t = num(pr.budget[k], { 'data-budget': k }); t.addEventListener('change', e => { pr.budget = Object.assign({}, pr.budget, { [k]: Number(e.target.value) || 0 }); redraw(); }); return field(CAT_LABEL[k] + ' %', t); });
  body.append(h('p', { text: 'An editable suggestion. Every activity shows why it was chosen. Nothing is active until you approve it in the next step.' }),
    h('div', { class: 'grid2' }, [field('Time pressure', tp), h('div', null, [cg.el, so.el])]),
    h('div', { class: 'grid2' }, [field('Patient interface', ui), h('p', { class: 'small note', text: `Suggested from support needs: ${uiSug}. Never set from MoCA, CANTAB or a diagnosis. The participant or caregiver can also change it in the device settings.` })]), h('fieldset', null, [h('legend', { text: 'Allowed response methods' }), h('div', { class: 'checks' }, rm)]),
    h('fieldset', null, [h('legend', { text: 'Exclude whole games' }), h('div', { class: 'checks' }, games)]),
    h('fieldset', null, [h('legend', { text: 'Weekly time budget (provisional targets; must total 100)' }), h('div', { class: 'grid3' }, bud)]), wrap);
  redraw();
}
function drawPlan(wrap, W) {
  const P = W.plan, total = SCHEDULED.reduce((a, k) => a + (Number(P.prefs.budget[k]) || 0), 0);
  if (total !== 100) wrap.append(h('p', { class: 'err', text: `Budget totals ${total} %; it must total 100 %.` }));
  const rows = P.activities.map(a => {
    const cat = select(PRIORITIES, a.category, { 'aria-label': a.name + ' priority', 'data-activity': a.id, onChange: e => { P.prefs.activityPriority = Object.assign({}, P.prefs.activityPriority, { [a.id]: e.target.value }); recompute(W); clear(wrap); drawPlan(wrap, W); } });
    const g = byId(a.game), m = g.modes.find(x => x.id === a.mode), steps = m.steps;
    const dsel = (k, blank) => select([['', blank], ...steps.map((s, i) => [String(i), (i + 1) + ' ' + s.id])], (P.prefs.difficulty[a.id] || {})[k] ?? '', { 'aria-label': a.name + ' ' + k, onChange: e => { P.prefs.difficulty[a.id] = Object.assign({}, P.prefs.difficulty[a.id], { [k]: e.target.value === '' ? null : Number(e.target.value) }); } });
    return h('tr', { class: a.eligible ? '' : 'muted' }, [h('td', { text: a.name + (a.timed ? ' ⏱' : '') }), h('td', null, [cat]), h('td', { class: 'small', text: a.domains.map(d => DOMAIN_LABEL[d]).join(', ') }), h('td', { class: 'small', text: a.rationale }),
      h('td', { class: 'small', text: a.eligible ? 'scheduled' : 'not scheduled: ' + a.exclusion }), h('td', null, steps.length > 1 ? [dsel('start', 'auto'), dsel('min', 'lowest'), dsel('max', 'highest')] : [h('span', { class: 'small', text: '—' })])]);
  });
  wrap.append(h('h3', { text: 'Activities' }), h('div', { class: 'tablewrap' }, [h('table', { class: 'data' }, [h('tr', null, ['Activity', 'Priority / budget category', 'Domains', 'Why suggested', 'Scheduling', 'Difficulty: start / min / max'].map(x => h('th', { scope: 'col', text: x }))), ...rows])]));
  const wk = weekSchedule(P, { pid: W.pid, weekIndex: 0, dayMinutes: W.dayMinutes });
  if (wk.status === NO_ELIGIBLE) wrap.append(banner('NO_ELIGIBLE_ACTIVITY — ' + wk.message, 'warn'));
  else {
    const m = minutesByCategory(wk), tot = Object.values(m).reduce((a, b) => a + b, 0);
    wrap.append(h('h3', { text: 'Week 1 preview' }), h('p', { class: 'small', text: SCHEDULED.map(c => `${CAT_LABEL[c]} ${Math.round(m[c] || 0)} min (${tot ? Math.round(100 * (m[c] || 0) / tot) : 0} %)`).join(' · ') + (wk.redistributedFrom.length ? ` · redistributed from: ${wk.redistributedFrom.join(', ')} (no eligible activity)` : '') }),
      h('div', { class: 'tablewrap' }, [h('table', { class: 'data small' }, [h('tr', null, ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(x => h('th', { text: x }))), h('tr', null, wk.days.map(d => h('td', null, d.blocks.length ? d.blocks.map(b => h('div', { text: `${ACTIVITY[b.activity].name.split(' — ')[0]} (${b.category[0].toUpperCase()})` })) : [h('span', { text: 'rest / optional' })])))])]));
  }
}
export function wizardPlanSave(W) {
  const total = SCHEDULED.reduce((a, k) => a + (Number(W.plan.prefs.budget[k]) || 0), 0);
  if (total !== 100) return { errors: [{ message: 'The weekly budget must total 100 %.' }] };
  W.sugRec = cs.append(W.pid, 'suggestions', 'allocation_suggestion', W.suggestion, { algorithmVersion: ALLOCATION_VERSION });
  const mods = W.plan.activities.filter(a => { const o = W.suggestion.activities.find(x => x.id === a.id); return !o || o.category !== a.category || o.eligible !== a.eligible; }).map(a => ({ id: a.id, category: a.category, eligible: a.eligible }));
  const prev = cs.latest(W.pid, 'programmes');
  W.progRec = cs.append(W.pid, 'programmes', 'programme', { state: 'draft', plan: W.plan, dayMinutes: W.dayMinutes, suggestionId: W.sugRec.id, clinicianModifications: mods, schedulerVersion: SCHEDULER_VERSION }, { algorithmVersion: ALLOCATION_VERSION, supersedes: prev ? prev.id : null });
  if (L.afterPlanSave) L.afterPlanSave(W);
}
export function planTab(body, pid) {
  const progs = cs.list(pid, 'programmes'), cur = progs[progs.length - 1];
  if (!cur) { body.append(h('p', { text: 'No programme yet. Use "Edit clinical profile" or complete the new-participant workflow.' })); return; }
  const W = { pid, plan: JSON.parse(JSON.stringify(cur.data.plan)), dayMinutes: cur.data.dayMinutes, clinical: plainClinical(cs.latest(pid, 'profiles').data), prof: (cs.latest(pid, 'cognitiveProfiles') || {}).data, suggestion: (cs.list(pid, 'suggestions').slice(-1)[0] || {}).data || cur.data.plan };
  body.append(h('p', { class: 'small note', text: `${progs.length} programme version(s) · current v${cur.version} (${cur.data.state}) · ${cs.list(pid, 'suggestions').length} algorithm suggestion(s) kept` }),
    h('ul', { class: 'small' }, progs.map(p => h('li', { text: `v${p.version} ${p.data.state} ${new Date(p.ts).toLocaleString()}${p.data.approvedBy ? ' — approved by ' + p.data.approvedBy : ''}${p.data.clinicianModifications && p.data.clinicianModifications.length ? ' — ' + p.data.clinicianModifications.length + ' clinician change(s)' : ''}` }))));
  wizardPlanStep(body, W);
  const err = h('div', { role: 'alert' });
  body.append(err, btn('Save as a new draft version (requires re-approval)', () => { const r = wizardPlanSave(W); if (r && r.errors) { clear(err); err.append(errorList(r.errors, [])); return; } cs.append(pid, 'status', 'status', { status: 'awaiting_review', reason: 'programme revised' }); openParticipant(pid, 'plan'); }, { kind: 'secondary' }),
    btn('Approve this version', () => openParticipant(pid, 'programme'), { kind: 'ghost' }));
}

/* ---------- activation and approval ---------- */
export function activationBlockers(pid) {
  const out = [], pr = cs.latest(pid, 'profiles'), as = cs.list(pid, 'assessments');
  if (!pr) out.push('No clinical profile recorded');
  const pw = pr && pr.data.pathway;
  if ((pw === 'A' || pw === 'C') && !as.some(a => a.data.type === 'moca')) out.push('Pathway ' + pw + ' needs a MoCA result');
  if ((pw === 'B' || pw === 'C') && !as.some(a => a.data.type === 'cantab')) out.push('Pathway ' + pw + ' needs a CANTAB result');
  for (const a of as.filter(a => a.data.type === 'cantab')) {
    const un = MEASURES.filter(m => { const x = a.data.result.measures[m.key]; return x.percentile && x.percentile.value != null && !x.verified; });
    if (un.length) out.push(`CANTAB ${a.data.date}: ${un.length} measure(s) not confirmed by the clinician (${un.map(m => m.test).join(', ')}) — unverified results cannot activate a plan`);
  }
  const prog = cs.latest(pid, 'programmes');
  if (!prog) out.push('No programme has been prepared');
  else if (weekSchedule(prog.data.plan, { pid, weekIndex: 0, dayMinutes: prog.data.dayMinutes }).status === NO_ELIGIBLE) out.push('NO_ELIGIBLE_ACTIVITY: every activity is excluded or has zero weight; revise the plan');
  return out;
}
export function recordApproval(pid, { status, approvedBy, notes }) {
  const draft = cs.latest(pid, 'programmes');
  let approvedProg = null;
  if (draft && ACTIVE_STATUSES.includes(status)) approvedProg = cs.append(pid, 'programmes', 'programme', Object.assign({}, draft.data, { state: 'approved', approvedBy, approvedAt: Date.now(), notes }), { algorithmVersion: draft.algorithmVersion, supersedes: draft.id });
  return cs.append(pid, 'approvals', 'approval', { status, approvedBy, notes, programmeId: approvedProg ? approvedProg.id : null, programmeVersion: approvedProg ? approvedProg.version : null });
}
export const approvedProgramme = pid => cs.latest(pid, 'programmes', p => p.data.state === 'approved');

/* the device receives only the approved programme — activities, schedule, difficulty limits — never assessment results */
export function devicePlan(pid) {
  const prog = approvedProgramme(pid), st = cs.latest(pid, 'status');
  if (!prog) return null;
  const P = prog.data.plan, acts = P.activities.filter(a => a.eligible);
  const levelOverride = {}, levelBounds = {};
  for (const a of acts) {
    const d = P.prefs.difficulty[a.id] || {}, steps = byId(a.game).modes.find(m => m.id === a.mode).steps;
    if (d.start != null) levelOverride[a.id] = d.start;
    const b = {}; if (d.min != null) b.min = d.min; if (d.max != null) b.max = d.max;
    if (P.prefs.timePressure === 'gradual' && a.timed && steps.length > 2 && b.max == null) b.max = steps.length - 2;   // provisional: keep the most time-pressured step out
    if (Object.keys(b).length) levelBounds[a.id] = b;
  }
  const weights = Object.fromEntries(['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm8'].map(g => [g, acts.some(a => a.game === g) ? 1 : 0]));
  const out = Object.assign({ type: 'patient', label: cs.participant(pid).pseudonym, clinicalPid: pid, startTier: P.startTier, weights, levelOverride, levelBounds, active: true, paused: st && st.data.status === 'paused', supervision: st && st.data.status === 'caregiver_required' ? 'caregiver' : 'none',
    schedule: { daysPerWeek: prog.data.dayMinutes.filter(m => m > 0).length, minutesPerSession: Math.max(...prog.data.dayMinutes) },
    programme: { version: prog.version, programmeId: prog.id, approvedAt: prog.data.approvedAt, allocationVersion: P.allocationVersion, schedulerVersion: prog.data.schedulerVersion, dayMinutes: prog.data.dayMinutes, startTier: P.startTier,
      activities: acts.map(a => ({ id: a.id, game: a.game, mode: a.mode, category: a.category, domains: a.domains, timed: a.timed, eligible: true })), prefs: { budget: P.prefs.budget, timePressure: P.prefs.timePressure, responseMethods: P.prefs.responseMethods, caregiver: P.prefs.caregiver, interface: P.prefs.interface || 'standard' } }, interface: P.prefs.interface || 'standard' });
  const x = L.deviceExtras ? L.deviceExtras(pid, prog) : {};   // 10.4: schedule configuration, current minutes, pauses
  if (x.programme) Object.assign(out.programme, x.programme);
  if (x.schedule) out.schedule = x.schedule;
  return out;
}
export async function issueCode(pid, key) {
  const st = cs.latest(pid, 'status'); if (!st || !ACTIVE_STATUSES.includes(st.data.status)) return { ok: false, error: 'Programme is not approved for practice' };
  const plan = devicePlan(pid); if (!plan) return { ok: false, error: 'No approved programme' };
  const prev = cs.latest(pid, 'codes');
  const r = await sync.clinicSavePlan(key, Object.assign({ code: prev ? prev.data.code : '' }, plan), !prev);
  if (!r.ok) return { ok: false, error: 'Could not save the code: ' + r.error };
  if (!prev) cs.append(pid, 'codes', 'code', { code: r.code });
  return { ok: true, code: r.code };
}
export function onStatusChange(pid, status, key) { const c = cs.latest(pid, 'codes'), p = devicePlan(pid); if (!c || !p) return; sync.clinicSavePlan(key, Object.assign({ code: c.data.code }, p, { active: status !== 'discontinued', paused: status === 'paused' }), false); }
export function afterAssessment(pid) { L.afterAssessment && L.afterAssessment(pid); }
export function programmeTab(body, pid) {
  const c = cs.latest(pid, 'codes'), prog = approvedProgramme(pid), blockers = activationBlockers(pid);
  body.append(c ? card([h('p', { text: 'Participant access code' }), h('p', { class: 'code big', text: c.data.code })]) : h('p', { text: 'No access code issued yet.' }),
    prog ? h('p', { text: `Active programme v${prog.version}, approved by ${prog.data.approvedBy} on ${new Date(prog.data.approvedAt).toLocaleDateString()}.` }) : h('p', { text: 'No approved programme.' }),
    blockers.length ? errorList(blockers.map(b => ({ message: b })), []) : null);
  const draft = cs.latest(pid, 'programmes');
  if (draft && draft.data.state === 'draft' && !blockers.length) {
    const who = h('input', { type: 'text', 'aria-label': 'Approving clinician (initials)' });
    body.append(card([h('h3', { text: `Draft v${draft.version} awaiting approval` }), field('Approving clinician (initials)', who), btn('Approve and activate', async () => { if (!who.value.trim()) return; const st = cs.latest(pid, 'status'); const status = st && ACTIVE_STATUSES.includes(st.data.status) ? st.data.status : 'approved_independent'; recordApproval(pid, { status, approvedBy: who.value.trim(), notes: 'revision approved' }); cs.append(pid, 'status', 'status', { status, reason: 'revision approved' }); if (c) await issueCode(pid, KEY()); openParticipant(pid, 'programme'); }, { kind: 'primary' })]));
  }
  if (L.programmeExtra) L.programmeExtra(body, pid);
}

/* ---------- research exports ---------- */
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
export function profileRows() {
  const rows = [];
  for (const p of cs.participants()) for (const r of cs.list(p.pid, 'cognitiveProfiles')) for (const [d, D] of Object.entries(r.data.domains)) rows.push({ record_id: r.id, pid: p.pid, profile_ts: new Date(r.ts).toISOString(), algorithm_version: r.algorithmVersion, domain: d, evidence_status: D.status, evidence_sources: D.evidence.map(e => e.source + ':' + e.item + '=' + e.reading).join('|'), evidence_quality: D.evidenceQuality, moca_assessment_id: r.data.basedOn.moca && r.data.basedOn.moca.id, cantab_assessment_id: r.data.basedOn.cantab && r.data.basedOn.cantab.id });
  return rows;
}
export function programmeRows() {
  const rows = [];
  for (const p of cs.participants()) for (const v of cs.list(p.pid, 'programmes')) for (const a of v.data.plan.activities) rows.push({ record_id: v.id, pid: p.pid, programme_version: v.version, programme_state: v.data.state, programme_ts: new Date(v.ts).toISOString(), allocation_version: v.algorithmVersion, activity: a.id, category: a.category, scheduled: a.eligible, exclusion: a.exclusion, rationale: a.rationale, budget_primary: v.data.plan.prefs.budget.primary, budget_secondary: v.data.plan.prefs.budget.secondary, budget_maintenance: v.data.plan.prefs.budget.maintenance, budget_functional: v.data.plan.prefs.budget.functional, time_pressure: v.data.plan.prefs.timePressure });
  return rows;
}
export function download(name, textOut, type) { const a = h('a', { href: URL.createObjectURL(new Blob([textOut], { type })), download: name }); document.body.appendChild(a); a.click(); a.remove(); }
export function exportsView(box) {
  const sets = [['assessments', 'Assessments', assessmentRows()], ['profiles', 'Cognitive profiles (one row per domain)', profileRows()], ['programmes', 'Programme versions (one row per activity)', programmeRows()], ...(L.exportSets ? L.exportSets() : [])];
  box.append(h('h2', { text: 'Research exports' }), h('p', { text: `${cs.participants().length} participants. Pseudonymous IDs only; clinical records and device data are exported separately. Variables are described in docs/phase2/DATA_DICTIONARY.md.` }),
    h('div', { class: 'cgrid' }, sets.map(([k, l, rows]) => { const cols = [...new Set(rows.flatMap(r => Object.keys(r)))]; return card([h('h3', { text: l }), h('p', { class: 'small', text: rows.length + ' rows' }), btn('CSV', () => download(`bts-${k}.csv`, toCsv(cols, rows), 'text/csv'), { kind: 'secondary' })]); })),
    btn('All clinical records (JSON)', () => download('bts-clinical.json', JSON.stringify(cs.db(), null, 1), 'application/json'), { kind: 'secondary' }));
}
export function settingsView(box) { if (L.settingsExtra) L.settingsExtra(box); }

/* 10.6: interface suggestion from support needs only */
export function suggestInterface(clinical = {}, prefs = {}) {
  if (prefs.supportedOnly || clinical.supportedOnly || ['substantial_help', 'dependent'].includes(clinical.independence) || clinical.supervision === 'direct') return 'supported';
  if (['some_help'].includes(clinical.independence) || clinical.supervision === 'present' || ['none', 'low'].includes(clinical.familiarity) || prefs.caregiver) return 'simplified';
  return 'standard';
}
