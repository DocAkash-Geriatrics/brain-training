/* Clinician dashboard (spec §5). Separate from the participant interface; reached at #/clinic.
   Sections: new participant (8-step workflow), existing participants, assessments, cognitive profile, suggested plan,
   active programme, adherence and tolerance, follow-up, progress reports, research exports, programme settings. */
import { h, clear } from '../core/dom.js';
import { btn, banner, card } from '../ui/components.js';
import * as sync from '../core/sync.js';
import * as cs from '../clinical/clinic-store.js';
import { CATEGORIES, SEVERITY, INDEPENDENCE, SUPERVISION, LITERACY, FAMILIARITY, PROGRAMME_STATUS, ACTIVE_STATUSES, ACCESS_FLAGS, OPTIONAL_SCALES, PATHWAYS, validateProfile } from '../clinical/records.js';
import { field, text, num, date, select, checkbox, errorList, mocaForm, cantabForm } from './forms.js';
import { MOCA_ALGORITHM } from '../clinical/moca.js';
import { CANTAB_ALGORITHM, MEASURES } from '../clinical/cantab.js';
import * as ext from './extensions.js';
import { renderClinic as renderLegacyCodes } from './dashboard.js';

const S = { key: null, view: 'home', pid: null, tab: 'profile', wizard: null };
let APP = null, GO = null;
const DOMAINS_FOR_PRIORITY = [['episodic_memory', 'Episodic memory'], ['working_memory', 'Working memory'], ['attention', 'Attention'], ['processing_speed', 'Processing speed'], ['executive_function', 'Executive function'], ['visuospatial', 'Visuospatial ability'], ['language', 'Language'], ['orientation', 'Orientation'], ['prospective_memory', 'Prospective memory'], ['functional_cognition', 'Functional cognition']];
export const DOMAIN_LABEL = Object.fromEntries(DOMAINS_FOR_PRIORITY);

export async function renderClinician(app, { go, dev }) {
  APP = app; GO = go; clear(app); document.body.classList.add('wide');
  const main = h('main', { id: 'main', class: 'clinic' }); app.appendChild(main);
  main.append(h('div', { class: 'topbar' }, [h('h1', { text: 'Clinician dashboard' }), S.key ? btn('Lock', () => { S.key = null; renderClinician(app, { go, dev }); }, { kind: 'ghost' }) : null]),
    dev ? banner('Development preview: mock clinic server and synthetic records only. Mock organiser key: DEMO-ORGANISER', 'warn') : null,
    banner('Personalisation rules are provisional research parameters, not validated prescriptions. Nothing here diagnoses, classifies or predicts.', 'info'));
  if (!S.key) return login(main, dev);
  const nav = h('nav', { class: 'cnav', 'aria-label': 'Clinician sections' }, [
    ['home', 'Overview'], ['new', 'New participant'], ['list', 'Existing participants'], ['exports', 'Research exports'], ['settings', 'Programme settings']].map(([v, l]) => btn(l, () => { S.view = v; S.pid = v === 'list' ? null : S.pid; if (v === 'new') S.wizard = null; rerender(); }, { kind: S.view === v ? 'primary' : 'secondary' })));
  const box = h('section', { class: 'cbody' }); main.append(nav, box);
  ({ home, new: wizard, list: participantList, participant: participantView, exports: ext.exportsView, settings: settingsView })[S.view](box);
}
const rerender = () => renderClinician(APP, { go: GO, dev: true });
function login(main) {
  const inp = h('input', { type: 'password', id: 'okey', autocomplete: 'off' }), err = h('p', { class: 'hint', role: 'alert' });
  const submit = async () => { err.textContent = 'Checking…'; try { const r = await sync.clinicLoad(inp.value.trim()); if (!r.ok) { err.textContent = 'That organiser key was not accepted.'; return; } S.key = inp.value.trim(); S.view = 'home'; rerender(); } catch (e) { err.textContent = 'Could not reach the clinic server.'; } };
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
  main.append(field('Organiser key', inp), err, btn('Open', submit, { kind: 'primary' }), btn('Back to the participant app', () => GO('#/home'), { kind: 'ghost' }));
}
export const KEY = () => S.key;
export function openParticipant(pid, tab = 'profile') { S.pid = pid; S.tab = tab; S.view = 'participant'; rerender(); }

/* ---------- overview: the eleven sections ---------- */
function home(box) {
  const ps = cs.participants();
  const sec = [['New participant', 'Start the 8-step workflow', () => { S.view = 'new'; S.wizard = null; rerender(); }],
    ['Existing participants', ps.length + ' participant(s)', () => { S.view = 'list'; rerender(); }],
    ...[['assessments', 'Clinical assessments'], ['cognitive', 'Cognitive profile'], ['plan', 'Suggested exercise plan'], ['programme', 'Active programme'], ['adherence', 'Adherence and tolerance'], ['followup', 'Follow-up assessments'], ['reports', 'Progress reports']].map(([t, l]) => [l, 'Choose a participant', () => { S.view = 'list'; S.tab = t; rerender(); }]),
    ['Research exports', 'CSV and JSON', () => { S.view = 'exports'; rerender(); }], ['Programme settings', 'Templates, allocation, report formats', () => { S.view = 'settings'; rerender(); }]];
  box.append(h('div', { class: 'cgrid' }, sec.map(([t, d, f]) => h('button', { type: 'button', class: 'ccard', onClick: f }, [h('strong', { text: t }), h('span', { text: d })]))));
  const flags = ext.allOpenFlags ? ext.allOpenFlags() : [];
  if (flags.length) box.append(card([h('h2', { text: 'Review notifications (' + flags.length + ')' }), h('ul', null, flags.slice(0, 12).map(f => h('li', null, [h('button', { type: 'button', class: 'linkbtn', text: f.pseudonym + ': ' + f.message, onClick: () => openParticipant(f.pid, 'reports') })])))]));
}

/* ---------- existing participants ---------- */
function participantList(box) {
  const ps = cs.participants().sort((a, b) => b.createdAt - a.createdAt);
  box.append(h('h2', { text: 'Existing participants' }), ps.length ? h('div', { class: 'tablewrap' }, [h('table', { class: 'data stack' }, [h('tr', null, ['Pseudonymous ID', 'Category', 'Pathway', 'Status', 'Assessments', 'Latest assessment', ''].map(x => h('th', { scope: 'col', text: x }))),
    ...ps.map(p => { const pr = cs.latest(p.pid, 'profiles'), st = cs.latest(p.pid, 'status'), as = cs.list(p.pid, 'assessments');
      return h('tr', null, [h('td', { text: p.pseudonym + (p.synthetic ? ' (synthetic)' : '') }), h('td', { text: pr ? labelOf(CATEGORIES, pr.data.category) : '—' }), h('td', { text: pr ? labelOf(PATHWAYS, pr.data.pathway) : '—' }), h('td', { text: st ? labelOf(PROGRAMME_STATUS, st.data.status) : 'Draft' }),
        h('td', { text: String(as.length) }), h('td', { text: as.length ? as.map(a => a.data.date).sort().pop() : '—' }), h('td', null, [btn('Open', () => openParticipant(p.pid, S.tab || 'profile'), { kind: 'secondary' })])]); })])]) : h('p', { text: 'No participants yet.' }));
}
export const labelOf = (list, v) => (list.find(x => x[0] === v) || [, v || '—'])[1];

/* ---------- participant record ---------- */
function participantView(box) {
  const p = cs.participant(S.pid); if (!p) { S.view = 'list'; return participantList(box); }
  const tabs = [['profile', 'Clinical profile'], ['assessments', 'Assessments'], ['cognitive', 'Cognitive profile'], ['plan', 'Suggested plan'], ['programme', 'Active programme'], ['adherence', 'Adherence and tolerance'], ['followup', 'Follow-up'], ['reports', 'Progress report']];
  box.append(h('h2', { text: 'Participant ' + p.pseudonym }), h('div', { class: 'opt', role: 'tablist' }, tabs.map(([t, l]) => btn(l, () => { S.tab = t; rerender(); }, { kind: S.tab === t ? 'primary' : 'secondary' }))));
  const body = h('div'); box.appendChild(body);
  const f = { profile: profileTab, assessments: assessmentsTab, cognitive: ext.cognitiveTab, plan: ext.planTab, programme: ext.programmeTab, adherence: ext.adherenceTab, followup: ext.followupTab, reports: ext.reportsTab }[S.tab] || profileTab;
  f(body, p.pid, { rerender });
}
function profileTab(body, pid) {
  const pr = cs.latest(pid, 'profiles'), st = cs.latest(pid, 'status');
  if (!pr) { body.append(h('p', { text: 'No clinical profile recorded yet.' })); return; }
  const d = pr.data;
  const rows = [['Age at assessment', fv(d.ageAtAssessment)], ['Sex', d.sex || '—'], ['Preferred language', d.language === 'hi' ? 'Hindi' : 'English'], ['Years of formal education', fv(d.educationYears)], ['Literacy', labelOf(LITERACY, d.literacy)],
    ['Clinical category (clinician-entered)', labelOf(CATEGORIES, d.category)], ['Aetiology (if provided)', d.aetiology || '—'], ['Severity', labelOf(SEVERITY, d.severity)], ['Functional independence', labelOf(INDEPENDENCE, d.independence)], ['Required supervision', labelOf(SUPERVISION, d.supervision)],
    ['Caregiver available', d.caregiver ? 'Yes' : 'No'], ['Preferred time', d.preferredTime || '—'], ['Preferred minutes', fv(d.preferredMinutes)], ['Smartphone familiarity', labelOf(FAMILIARITY, d.familiarity)],
    ['Accessibility', (d.access || []).map(a => labelOf(ACCESS_FLAGS, a)).join(', ') || 'None recorded'], ['Participant-reported concerns', d.concerns || '—'], ['Clinician priorities', (d.priorities || []).map(x => DOMAIN_LABEL[x]).join(', ') || '—'],
    ['Functional goals', (d.goals || []).join('; ') || '—'], ['Assessment pathway', labelOf(PATHWAYS, d.pathway)],
    ...OPTIONAL_SCALES.map(s => [s.label, fv(d.scales && d.scales[s.key])])];
  body.append(h('p', { class: 'small note', text: `Profile version ${pr.version} · ${new Date(pr.ts).toLocaleString()} · ${cs.list(pid, 'profiles').length} version(s) kept` }),
    h('table', { class: 'data' }, rows.map(([a, b]) => h('tr', null, [h('th', { scope: 'row', text: a }), h('td', { text: b })]))));
  const sel = select(PROGRAMME_STATUS, st ? st.data.status : 'draft'), why = text('', { 'aria-label': 'Reason' });
  body.append(card([h('h3', { text: 'Programme status: ' + labelOf(PROGRAMME_STATUS, st ? st.data.status : 'draft') }), field('Change status', sel), field('Reason (recorded)', why),
    btn('Record status', () => { cs.append(pid, 'status', 'status', { status: sel.value, reason: why.value }); ext.onStatusChange && ext.onStatusChange(pid, sel.value, KEY()); rerender(); }, { kind: 'secondary' }),
    h('ul', { class: 'small' }, cs.list(pid, 'status').map(s => h('li', { text: `${new Date(s.ts).toLocaleDateString()}: ${labelOf(PROGRAMME_STATUS, s.data.status)}${s.data.reason ? ' — ' + s.data.reason : ''}` })))]));
  body.append(btn('Edit clinical profile (creates a new version)', () => { S.view = 'new'; S.wizard = wizardFromExisting(pid); S.wizard.step = 1; rerender(); }, { kind: 'ghost' }));
}
const fv = f => (f && typeof f === 'object' ? (f.value != null ? String(f.value) : (f.status || 'missing').replace(/_/g, ' ')) : (f ?? '—'));
function assessmentsTab(body, pid) {
  const as = cs.list(pid, 'assessments').slice().sort((a, b) => String(a.data.date).localeCompare(String(b.data.date)));
  body.append(h('p', { class: 'small note', text: 'Every assessment is a separate dated record. Baseline results are never overwritten.' }));
  as.forEach((a, i) => body.append(card([h('h3', { text: `${a.data.type === 'moca' ? 'MoCA' : 'CANTAB'} — ${a.data.date} ${i === 0 ? '(baseline)' : ''}` }), assessmentSummary(a)])));
  body.append(h('div', { class: 'opt' }, [btn('Add MoCA result', () => addAssessment(body, pid, 'moca'), { kind: 'secondary' }), btn('Add CANTAB result', () => addAssessment(body, pid, 'cantab'), { kind: 'secondary' })]));
}
export function assessmentSummary(a) {
  const r = a.data.result;
  if (a.data.type === 'moca') return h('div', null, [h('p', { text: `${r.versionLabel} · level ${r.level} · total for context: ${fv(r.totalForContext)}${r.partial ? ' · ' + r.message : ''}${r.mis && r.mis.value != null ? ' · MIS ' + r.mis.value : ''}` }),
    r.level !== 'A' ? h('p', { class: 'small', text: Object.entries(r.sections).map(([k, s]) => `${k} ${s.value != null ? s.value + '/' + s.max : s.status}`).join(' · ') }) : null, errorList([], r.flags)]);
  return h('div', null, [h('div', { class: 'tablewrap' }, [h('table', { class: 'data' }, [h('tr', null, ['Measure', 'Raw', 'Percentile', 'Range', 'Classification', 'Status'].map(x => h('th', { scope: 'col', text: x }))),
    ...MEASURES.map(m => { const x = r.measures[m.key]; return h('tr', null, [h('td', { text: m.label }), h('td', { text: x.raw && x.raw.value != null ? x.raw.value + ' ' + m.unit : '—' }), h('td', { text: fv(x.percentile) }), h('td', { text: x.range ? x.range.lo + '–' + x.range.hi : '—' }), h('td', { text: x.classification || '—' }), h('td', { text: x.verified ? 'confirmed' : (x.percentile && x.percentile.value != null ? 'pending verification' : (x.percentile ? x.percentile.status : 'missing')) })]); })])]),
    h('p', { class: 'small note', text: 'Entry: ' + r.entryMode + '. ' + r.note }), errorList([], r.flags)]);
}
function addAssessment(body, pid, type) {
  clear(body);
  const pr = cs.latest(pid, 'profiles'), f = type === 'moca' ? mocaForm({ educationYears: pr && pr.data.educationYears && pr.data.educationYears.value, version: pr && pr.data.language === 'hi' ? 'moca-8.1-hi-in' : 'moca-8.1-en' }) : cantabForm();
  const err = h('p', { class: 'err', role: 'alert' });
  body.append(h('h3', { text: 'New ' + (type === 'moca' ? 'MoCA' : 'CANTAB') + ' result (added as a new dated record)' }), f.el, err,
    btn('Save assessment', () => { const r = f.evaluate(); if (!r.valid) { err.textContent = 'Please correct the errors above before saving.'; return; } saveAssessment(pid, type, f.state, r); ext.afterAssessment && ext.afterAssessment(pid); rerender(); }, { kind: 'primary' }),
    btn('Cancel', rerender, { kind: 'ghost' }));
}
export function saveAssessment(pid, type, state, result) {
  return cs.append(pid, 'assessments', type, { type, date: result.date, input: JSON.parse(JSON.stringify(state)), result }, { algorithmVersion: type === 'moca' ? MOCA_ALGORITHM : CANTAB_ALGORITHM, provenance: { source: type === 'cantab' ? state.entryMode : 'manual', reportFingerprint: state.reportFingerprint || null } });
}

/* ---------- new participant: 8 steps ---------- */
const STEPS = ['Clinical profile', 'Assessment pathway', 'Assessment results', 'Function and accessibility', 'Cognitive profile', 'Suggested programme', 'Clinician review and approval', 'Participant access code'];
function blankWizard() { return { step: 1, pid: null, profile: { language: 'en', pathway: 'A', access: [], goals: [], priorities: [], scales: {} }, moca: null, cantab: null, mocaR: null, cantabR: null }; }
function wizardFromExisting(pid) { const w = blankWizard(), pr = cs.latest(pid, 'profiles'); w.pid = pid; w.existing = true; if (pr) { const d = JSON.parse(JSON.stringify(pr.data)); ['ageAtAssessment', 'educationYears', 'preferredMinutes'].forEach(k => { d[k] = d[k] && d[k].value != null ? d[k].value : ''; }); d.scales = Object.fromEntries(Object.entries(d.scales || {}).map(([k, x]) => [k, x.value ?? ''])); d.pseudonym = cs.participant(pid).pseudonym; w.profile = d; } return w; }
function wizard(box) {
  const W = S.wizard || (S.wizard = blankWizard());
  box.append(h('h2', { text: `New participant — step ${W.step} of 8: ${STEPS[W.step - 1]}` }), h('ol', { class: 'wsteps' }, STEPS.map((s, i) => h('li', { class: i + 1 === W.step ? 'on' : i + 1 < W.step ? 'done' : '', text: s }))));
  const body = h('div'), err = h('div', { role: 'alert' }), nav = h('div', { class: 'opt wnav' });
  box.append(body, err, nav);
  const back = W.step > 1 ? btn('Back', () => { W.step--; rerender(); }, { kind: 'ghost' }) : null;
  const next = (label, fn) => btn(label, async () => { clear(err); const r = await fn(); if (r && r.errors && r.errors.length) { err.appendChild(errorList(r.errors, [])); return; } W.step++; rerender(); }, { kind: 'primary' });
  const step = [step1, step2, step3, step4, step5, step6, step7, step8][W.step - 1];
  step(body, W, nav, next, back);
}
function step1(body, W, nav, next, back) {
  const P = W.profile, bind = (el, k, ev = 'input') => { el.addEventListener(ev, e => { P[k] = e.target.value; }); return el; };
  const pri = DOMAINS_FOR_PRIORITY.map(([k, l]) => { const c = checkbox(l, (P.priorities || []).includes(k)); c.input.addEventListener('change', e => { P.priorities = e.target.checked ? [...new Set([...(P.priorities || []), k])] : (P.priorities || []).filter(x => x !== k); }); return c.el; });
  const goals = h('textarea', { rows: '3', 'aria-label': 'Functional goals, one per line', text: (P.goals || []).join('\n') }); goals.addEventListener('input', e => { P.goals = e.target.value.split('\n').map(s => s.trim()).filter(Boolean); });
  body.append(banner('Use a pseudonymous ID only. Do not enter names, phone numbers or addresses. The clinical category is the clinician\'s decision and is never inferred from scores or games.', 'info'),
    h('div', { class: 'grid2' }, [
      field('Pseudonymous participant ID', bind(text(P.pseudonym, { disabled: W.existing }), 'pseudonym'), 'e.g. SYN-0042'),
      field('Age at assessment', bind(num(P.ageAtAssessment), 'ageAtAssessment')), field('Sex', bind(select([['', '—'], ['female', 'Female'], ['male', 'Male'], ['other', 'Other / prefer not to say']], P.sex), 'sex', 'change')),
      field('Preferred language', bind(select([['en', 'English'], ['hi', 'Hindi']], P.language), 'language', 'change')), field('Years of formal education', bind(num(P.educationYears), 'educationYears')),
      field('Literacy', bind(select([['', '—'], ...LITERACY], P.literacy), 'literacy', 'change')),
      field('Clinical category', bind(select([['', 'Choose…'], ...CATEGORIES], P.category), 'category', 'change')), field('Suspected or established aetiology (optional)', bind(text(P.aetiology), 'aetiology')),
      field('Clinical severity', bind(select([['', '—'], ...SEVERITY], P.severity), 'severity', 'change')),
      field('Preferred training time', bind(select([['', '—'], ['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening']], P.preferredTime), 'preferredTime', 'change')),
      field('Preferred exercise duration (minutes)', bind(num(P.preferredMinutes), 'preferredMinutes')),
      field('Participant-reported cognitive concerns', bind(text(P.concerns), 'concerns'))]),
    h('fieldset', null, [h('legend', { text: 'Clinician-defined cognitive priorities (optional)' }), h('div', { class: 'checks' }, pri)]), field('Participant-specific functional goals (one per line)', goals));
  nav.append(...[back, next('Save and continue', () => {
    const v = validateProfile(Object.assign({}, P, { pseudonym: W.existing ? cs.participant(W.pid).pseudonym : P.pseudonym }));
    if (v.errors.filter(e => !e.field.startsWith('scales')).length) return { errors: v.errors };
    if (!W.pid) { try { W.pid = cs.createParticipant({ pseudonym: P.pseudonym }); cs.append(W.pid, 'status', 'status', { status: 'draft', reason: 'created' }); } catch (e) { return { errors: [{ message: e.message }] }; } }
  })].filter(Boolean));
}
function step2(body, W, nav, next, back) {
  const P = W.profile;
  const opts = PATHWAYS.map(([k, l]) => { const r = h('input', { type: 'radio', name: 'pathway', value: k, checked: P.pathway === k, onChange: () => { P.pathway = k; } }); return h('label', { class: 'radio' }, [r, ' ', h('strong', { text: k }), ' — ', l]); });
  body.append(h('fieldset', null, [h('legend', { text: 'Which assessment results are available?' }), ...opts]),
    h('p', { class: 'small note', text: 'CANTAB is never required. Missing results stay missing and are never treated as normal, abnormal or zero. More results can be added at any later visit.' }));
  nav.append(back, next('Continue', () => {}));
}
function step3(body, W, nav, next, back) {
  const P = W.profile;
  if (P.pathway === 'A' || P.pathway === 'C') { if (!W.moca) W.moca = mocaForm({ educationYears: P.educationYears, version: P.language === 'hi' ? 'moca-8.1-hi-in' : 'moca-8.1-en' }); body.append(h('h3', { text: 'MoCA' }), W.moca.el); }
  if (P.pathway === 'B' || P.pathway === 'C') { if (!W.cantab) W.cantab = cantabForm(); body.append(h('h3', { text: 'CANTAB' }), W.cantab.el); }
  if (P.pathway === 'D') body.append(h('p', { class: 'big', text: 'General / function-based programme: no cognitive assessment results are needed. The programme will be built from functional goals, clinical category and clinician preferences.' }));
  nav.append(back, next('Save results and continue', () => {
    const errors = [];
    if (W.moca) { const r = W.moca.evaluate(); if (!r.valid) errors.push(...r.errors.map(e => ({ message: 'MoCA: ' + e.message }))); else W.mocaR = r; }
    if (W.cantab) { const r = W.cantab.evaluate(); if (!r.valid) errors.push(...r.errors.map(e => ({ message: 'CANTAB: ' + e.message }))); else W.cantabR = r; }
    if (errors.length) return { errors };
    if (W.mocaR && !W.mocaSaved) { saveAssessment(W.pid, 'moca', W.moca.state, W.mocaR); W.mocaSaved = true; }
    if (W.cantabR && !W.cantabSaved) { saveAssessment(W.pid, 'cantab', W.cantab.state, W.cantabR); W.cantabSaved = true; }
  }));
}
function step4(body, W, nav, next, back) {
  const P = W.profile, bind = (el, k, ev = 'change') => { el.addEventListener(ev, e => { P[k] = e.target.value; }); return el; };
  const acc = ACCESS_FLAGS.map(([k, l]) => { const c = checkbox(l, (P.access || []).includes(k)); c.input.setAttribute('data-access', k); c.input.addEventListener('change', e => { P.access = e.target.checked ? [...new Set([...(P.access || []), k])] : P.access.filter(x => x !== k); }); return c.el; });
  const cg = checkbox('A caregiver is available to help', P.caregiver); cg.input.addEventListener('change', e => { P.caregiver = e.target.checked; });
  const sup = checkbox('Restrict to supported functional activities only', P.supportedOnly); sup.input.addEventListener('change', e => { P.supportedOnly = e.target.checked; });
  P.scales = P.scales || {};
  const scales = OPTIONAL_SCALES.map(s => { const t = num(P.scales[s.key], { 'data-scale': s.key }); t.addEventListener('input', e => { P.scales[s.key] = e.target.value; }); return field(s.label + (s.values ? ` (${s.values.join(', ')})` : ` (${s.min}–${s.max})`), t); });
  body.append(h('div', { class: 'grid2' }, [field('Functional independence', bind(select([['', '—'], ...INDEPENDENCE], P.independence), 'independence')), field('Required supervision', bind(select([['', '—'], ...SUPERVISION], P.supervision), 'supervision')),
    field('Smartphone familiarity', bind(select([['', '—'], ...FAMILIARITY], P.familiarity), 'familiarity'))]), cg.el, sup.el,
    h('fieldset', null, [h('legend', { text: 'Sensory, motor and communication considerations' }), h('div', { class: 'checks' }, acc)]),
    h('fieldset', null, [h('legend', { text: 'Optional clinician-assessed results (scores only; no cut-offs are applied)' }), h('div', { class: 'grid3' }, scales)]));
  nav.append(back, next('Save profile and continue', () => {
    const v = validateProfile(Object.assign({}, P, { pseudonym: cs.participant(W.pid).pseudonym })); if (v.errors.length) return { errors: v.errors };
    const prev = cs.latest(W.pid, 'profiles');
    W.profileRec = cs.append(W.pid, 'profiles', 'profile', Object.assign({}, v.profile, { pseudonym: undefined }), { supersedes: prev ? prev.id : null });
  }));
}
function step5(body, W, nav, next, back) { ext.wizardProfileStep(body, W); nav.append(back, next('Continue', () => ext.wizardProfileSave ? ext.wizardProfileSave(W) : null)); }
function step6(body, W, nav, next, back) { ext.wizardPlanStep(body, W); nav.append(back, next('Continue to review', () => ext.wizardPlanSave ? ext.wizardPlanSave(W) : null)); }
function step7(body, W, nav, next, back) {
  const blockers = ext.activationBlockers(W.pid);
  const sel = select(PROGRAMME_STATUS.filter(([k]) => k !== 'discontinued'), (W.profile.supervision === 'direct' || W.profile.supervision === 'present') ? 'caregiver_required' : W.profile.supportedOnly ? 'approved_supported' : 'approved_independent');
  const who = text('', { 'aria-label': 'Approving clinician (initials)' }), notes = h('textarea', { rows: '2', 'aria-label': 'Approval notes' });
  body.append(blockers.length ? h('div', null, [h('h3', { text: 'Activation is blocked until these are resolved' }), errorList(blockers.map(b => ({ message: b })), [])]) : h('p', { class: 'big', text: 'No blocking issues. Review the plan, then record your decision.' }),
    field('Programme status', sel), field('Approving clinician (initials)', who), field('Notes', notes));
  nav.append(back, next('Record decision', () => {
    if (!who.value.trim()) return { errors: [{ message: 'Enter the approving clinician\'s initials' }] };
    if (ACTIVE_STATUSES.includes(sel.value) && blockers.length) return { errors: blockers.map(b => ({ message: b })) };
    W.approval = ext.recordApproval(W.pid, { status: sel.value, approvedBy: who.value.trim(), notes: notes.value });
    cs.append(W.pid, 'status', 'status', { status: sel.value, reason: 'clinician review' });
  }));
}
function step8(body, W, nav, next, back) {
  const st = cs.latest(W.pid, 'status'), active = st && ACTIVE_STATUSES.includes(st.data.status);
  if (!active) { body.append(h('p', { class: 'big', text: 'The programme is not approved for practice (status: ' + labelOf(PROGRAMME_STATUS, st && st.data.status) + '), so no access code is issued yet.' })); nav.append(back, btn('Open participant record', () => openParticipant(W.pid), { kind: 'secondary' })); return; }
  const out = h('div', { role: 'status' });
  const gen = btn('Generate participant access code', async () => { gen.disabled = true; const r = await ext.issueCode(W.pid, KEY()); clear(out); if (!r.ok) { out.append(h('p', { class: 'err', text: r.error })); gen.disabled = false; return; } out.append(card([h('p', { text: 'Participant access code' }), h('p', { class: 'code big', text: r.code, 'data-code': r.code }), h('p', { class: 'small note', text: 'Give this code to the participant. Only the approved programme (activities, schedule, durations, difficulty limits) is sent to their device; assessment results are not.' })], 'hero')); }, { kind: 'primary', big: true });
  body.append(gen, out); nav.append(back, btn('Open participant record', () => openParticipant(W.pid), { kind: 'secondary' }));
}

/* ---------- programme settings ---------- */
function settingsView(box) {
  ext.settingsView ? ext.settingsView(box) : null;
  const legacy = h('div'); box.append(card([h('h3', { text: 'Legacy clinic codes (v10.1 plans)' }), h('p', { class: 'small note', text: 'Codes created before Phase 2 keep working with their original settings. New programmes are created through the New participant workflow.' }), btn('Open legacy code manager', () => { renderLegacyCodes(legacy, { go: GO, dev: true, embedded: true, key: S.key }); }, { kind: 'ghost' }), legacy]));
}
