/* Clinician view (#/clinic). Organiser key → participants, adherence, derived metrics (with missing values and reasons
   shown, never as zero), clinic codes with assessment entry, allocation preview, schedule, start tier and per-activity
   level overrides; CSV/JSON export. Assessment scores entered here are used to compute weights and are kept on the
   clinic side only — devices receive weights, focus domains and schedule. Nothing here makes a diagnosis. */
import { h, clear } from '../core/dom.js';
import * as sync from '../core/sync.js';
import { btn, banner, card } from '../ui/components.js';
import { DOMS, MOCA_MAP, CAN_MAP, GAME_KEYS, domainDeficits, autoWeights, focusOf, ALLOCATION_VERSION } from './allocation.js';
import { GAMES, byId } from '../games/registry.js';
import { DEFAULT_SCHEDULE, backendMode } from '../core/config.js';

let KEY = null, DATA = null, TAB = 'participants';
const fmtDate = ms => (ms ? new Date(ms).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const DAY = 864e5;

export async function renderClinic(app, { go, dev, embedded = false, key = null }) {
  if (key && !KEY) { KEY = key; DATA = await sync.clinicLoad(key); }
  clear(app);
  const main = h(embedded ? 'div' : 'main', embedded ? { class: 'clinic' } : { id: 'main', class: 'clinic' });
  app.appendChild(main);
  main.append(h('h1', { text: 'Clinician view' }), dev ? banner('Development preview with the mock backend and synthetic records. Organiser key for the mock: DEMO-ORGANISER', 'warn') : null);
  if (!KEY) {
    const inp = h('input', { type: 'password', id: 'okey', autocomplete: 'off' });
    const err = h('p', { class: 'hint', role: 'alert' });
    const submit = async () => { err.textContent = 'Loading…'; try { const r = await sync.clinicLoad(inp.value.trim()); if (!r.ok) { err.textContent = 'That organiser key was not accepted.'; return; } KEY = inp.value.trim(); DATA = r; renderClinic(app, { go, dev, embedded }); } catch (e) { err.textContent = 'Could not reach the clinic server.'; } };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    main.append(h('div', { class: 'field' }, [h('label', { for: 'okey', text: 'Organiser key' }), inp]), err, btn('Open', submit, { kind: 'primary' }), btn('Back to the app', () => go('#/home'), { kind: 'ghost' }));
    return;
  }
  const tabs = [['participants', 'Participants'], ['metrics', 'Activity metrics'], ['codes', 'Clinic codes & plans'], ['export', 'Export']];
  main.append(h('div', { class: 'opt', role: 'tablist' }, tabs.map(([id, l]) => btn(l, () => { TAB = id; renderClinic(app, { go, dev, embedded }); }, { kind: TAB === id ? 'primary' : 'secondary' }))),
    btn('Reload data', async () => { DATA = await sync.clinicLoad(KEY); renderClinic(app, { go, dev, embedded }); }, { kind: 'ghost' }),
    btn('Lock', () => { KEY = null; DATA = null; renderClinic(app, { go, dev, embedded }); }, { kind: 'ghost' }));
  const box = h('section'); main.appendChild(box);
  ({ participants, metrics, codes, export: exporter })[TAB](box, () => renderClinic(app, { go, dev, embedded }));
}

function evByPid() { const m = {}; (DATA.events || []).forEach(e => { (m[e.pid] = m[e.pid] || []).push(e); }); return m; }
function adherence(evs, sch) {
  const by = {}; evs.filter(e => e.type === 'session_end' && e.time).forEach(e => { const d = new Date(e.ts).toISOString().slice(0, 10); by[d] = (by[d] || 0) + (e.time.activeMs || 0) + (e.time.guidedMs || 0); });
  const last14 = Array.from({ length: 14 }, (_, i) => new Date(Date.now() - (13 - i) * DAY).toISOString().slice(0, 10));
  return { strip: last14.map(d => ({ d, min: Math.round((by[d] || 0) / 60000) })), daysMet: last14.filter(d => (by[d] || 0) >= sch.minutesPerSession * 60000).length, totalMin: Math.round(Object.values(by).reduce((s, x) => s + x, 0) / 60000) };
}
function participants(box) {
  const E = evByPid(), plans = {}; (DATA.plans || []).forEach(p => { plans[p.code] = p; });
  const rows = (DATA.participants || []).map(p => {
    const evs = E[p.id] || [], sch = (plans[p.code] && plans[p.code].schedule) || DEFAULT_SCHEDULE, a = adherence(evs, sch);
    const last = evs.reduce((m, e) => Math.max(m, e.ts || 0), 0);
    return h('tr', null, [h('td', { text: p.id + (p.synthetic ? ' (synthetic)' : '') }), h('td', { text: p.code || '—' }), h('td', { text: (plans[p.code] && plans[p.code].label) || '—' }),
      h('td', { text: fmtDate(p.createdAt) }), h('td', { text: fmtDate(last) }), h('td', { text: String(evs.filter(e => e.type === 'session_end').length) }),
      h('td', { text: a.daysMet + ' / 14 (target ' + sch.minutesPerSession + ' min)' }), h('td', { text: String(a.totalMin) }),
      h('td', { html: `<svg width="140" height="24" role="img" aria-label="practice minutes last 14 days">${a.strip.map((x, i) => `<rect x="${i * 10}" y="${24 - Math.min(24, x.min * 24 / Math.max(1, sch.minutesPerSession))}" width="8" height="${Math.min(24, x.min * 24 / Math.max(1, sch.minutesPerSession))}" fill="${x.min >= sch.minutesPerSession ? '#1D6B3A' : '#9DB8B4'}"/>`).join('')}</svg>` })]);
  });
  box.append(h('p', { class: 'small', text: 'Practice minutes = active + guided time from the time ledger (instructions, breaks, pauses, background and idle time excluded). Days met = days in the last 14 reaching the plan\'s daily minutes.' }),
    h('div', { class: 'tablewrap' }, [h('table', { class: 'data' }, [h('tr', null, ['Participant (pseudonymous id)', 'Code', 'Plan label', 'Joined', 'Last activity', 'Sessions', 'Days met (14 d)', 'Total minutes', '14-day strip'].map(x => h('th', { scope: 'col', text: x }))), ...rows])]),
    rows.length ? null : h('p', { text: 'No participants yet.' }));
}
function metricCell(v) {
  if (v == null) return h('td', { text: '—' });
  if (typeof v === 'object' && 'status' in v) return v.status === 'ok' ? h('td', { text: String(v.value) + (v.note ? ' †' : ''), title: v.note || '' }) : h('td', { class: 'status-missing', text: v.status + (v.reason ? ': ' + v.reason : '') });
  return h('td', { text: typeof v === 'object' ? JSON.stringify(v) : String(v) });
}
function metrics(box) {
  const sums = (DATA.events || []).filter(e => e.type === 'session_summary').sort((a, b) => b.ts - a.ts);
  const sel = h('select', { 'aria-label': 'Activity' }, [h('option', { value: '', text: 'All activities' }), ...GAMES.map(g => h('option', { value: g.id, text: g.name[0] }))]);
  const out = h('div');
  const draw = () => {
    clear(out);
    const list = sums.filter(s => !sel.value || s.game === sel.value).slice(0, 200);
    const groups = {}; list.forEach(s => { const k = s.game + ':' + s.mode; (groups[k] = groups[k] || []).push(s); });
    Object.entries(groups).forEach(([k, arr]) => {
      const keys = [...new Set(arr.flatMap(s => Object.keys(s.derived || {})))];
      const g = byId(arr[0].game);
      out.append(h('h3', { text: (g ? g.name[0] : arr[0].game) + ' — ' + arr[0].mode }),
        h('div', { class: 'tablewrap' }, [h('table', { class: 'data' }, [h('tr', null, ['Date', 'Participant', 'Level', 'Algorithm', 'Scored trials', ...keys].map(x => h('th', { scope: 'col', text: x }))),
          ...arr.map(s => h('tr', null, [h('td', { text: fmtDate(s.ts) }), h('td', { text: s.pid }), h('td', { text: (s.level || '—') + (s.tier ? ' (' + s.tier + ')' : '') }), h('td', { text: s.algorithmVersion || '—' }), h('td', { text: String(s.scoredTrials ?? '—') }), ...keys.map(kk => metricCell((s.derived || {})[kk]))]))])]));
    });
    if (!list.length) out.append(h('p', { text: 'No summaries yet.' }));
  };
  sel.addEventListener('change', draw);
  box.append(banner('Practice metrics only. They are not diagnostic measures and have no normative comparison. Missing values are shown with the reason; they are never reported as zero. Values marked † carry a note (hover). Negative switch costs are kept as computed.', 'info'), sel, out);
  draw();
}
function codes(box, rerender) {
  const plans = (DATA.plans || []).slice().sort((a, b) => (b.updated || 0) - (a.updated || 0));
  const list = h('div', { class: 'tablewrap' }, [h('table', { class: 'data' }, [h('tr', null, ['Code', 'Label', 'Type', 'Active', 'Start tier', 'Schedule', 'Focus', 'Weights', ''].map(x => h('th', { scope: 'col', text: x }))),
    ...plans.map(p => h('tr', null, [h('td', { text: p.code }), h('td', { text: p.label || '' }), h('td', { text: p.type || '' }), h('td', { text: p.active === false ? 'no' : 'yes' }), h('td', { text: p.startTier || '' }),
      h('td', { text: p.schedule ? p.schedule.daysPerWeek + ' d/wk × ' + p.schedule.minutesPerSession + ' min' : 'default' }), h('td', { text: (p.focus || []).join(', ') }), h('td', { text: GAME_KEYS.map(k => k + ':' + ((p.weights || {})[k] ?? 1)).join(' ') }),
      h('td', null, [btn('Edit', () => editor(box, p, rerender), { kind: 'secondary' })])]))])]);
  box.append(btn('New clinic code', () => editor(box, null, rerender), { kind: 'primary' }), list);
}
function editor(box, plan, rerender) {
  clear(box);
  const p = plan ? JSON.parse(JSON.stringify(plan)) : { code: '', label: '', type: 'patient', startTier: 'supported', schedule: Object.assign({}, DEFAULT_SCHEDULE), weights: {}, focus: [], active: true, scores: { moca: {}, cantab: {} }, levelOverride: {} };
  p.scores = p.scores || { moca: {}, cantab: {} }; p.levelOverride = p.levelOverride || {};
  const f = (label, el) => h('div', { class: 'field' }, [h('label', { text: label }), el]);
  const inp = (val, attrs = {}) => h('input', Object.assign({ type: 'text', value: val == null ? '' : val }, attrs));
  const code = inp(p.code, { disabled: !!plan, 'aria-label': 'Code' }), label = inp(p.label, { 'aria-label': 'Label (clinic-side only; not sent to the device)' });
  const type = h('select', null, ['patient', 'general'].map(t => h('option', { value: t, text: t, selected: p.type === t })));
  const tier = h('select', null, ['supported', 'standard', 'advanced'].map(t => h('option', { value: t, text: t, selected: p.startTier === t })));
  const days = inp(p.schedule.daysPerWeek, { type: 'number', min: '1', max: '7' }), mins = inp(p.schedule.minutesPerSession, { type: 'number', min: '5', max: '60' });
  const active = h('select', null, [h('option', { value: 'yes', text: 'active', selected: p.active !== false }), h('option', { value: 'no', text: 'switched off', selected: p.active === false })]);
  const mocaIn = {}, canIn = {};
  const mocaBox = h('div', { class: 'opt' }, MOCA_MAP.map(m => { mocaIn[m[0]] = inp(p.scores.moca[m[0]], { type: 'number', min: '0', max: String(m[2]), style: { width: '90px' } }); return h('label', { class: 'small' }, [m[1] + ' (/' + m[2] + ') ', mocaIn[m[0]]]); }));
  const canBox = h('div', { class: 'opt' }, CAN_MAP.map(c => { canIn[c[0]] = inp(p.scores.cantab[c[0]], { type: 'number', min: '0', max: '100', style: { width: '90px' } }); return h('label', { class: 'small' }, [c[1] + ' percentile ', canIn[c[0]]]); }));
  const preview = h('div'); let manual = !!plan;
  const wIn = {}; const wBox = h('div', { class: 'opt' }, GAME_KEYS.map(k => { wIn[k] = inp((p.weights || {})[k] ?? 1, { type: 'number', min: '0', max: '5', step: '0.5', style: { width: '80px' } }); wIn[k].addEventListener('input', () => { manual = true; }); return h('label', { class: 'small' }, [(byId(k) ? byId(k).name[0] : k) + ' ', wIn[k]]); }));
  const readScores = () => { const moca = {}, cantab = {}; MOCA_MAP.forEach(m => { const v = mocaIn[m[0]].value; if (v !== '') moca[m[0]] = +v; }); CAN_MAP.forEach(c => { const v = canIn[c[0]].value; if (v !== '') cantab[c[0]] = +v; }); return { moca, cantab }; };
  const calc = () => { const sc = readScores(), d = domainDeficits(sc.moca, sc.cantab), w = autoWeights(d.def), fo = focusOf(d.def);
    clear(preview); preview.append(h('p', { class: 'small', text: 'Allocation preview (' + ALLOCATION_VERSION + ', not clinically validated — practice prioritisation only):' }),
      h('ul', { class: 'small' }, DOMS.map(dm => h('li', { text: dm[1][0] + ': ' + (d.def[dm[0]] == null ? 'no data' : 'priority ' + d.def[dm[0]].toFixed(2)) + (d.src[dm[0]].length ? ' — from ' + d.src[dm[0]].join('; ') : '') }))),
      h('p', { class: 'small', text: 'Suggested weights: ' + GAME_KEYS.map(k => k + ' ' + w[k]).join(', ') + '. Focus: ' + (fo.join(', ') || 'none') }),
      btn('Use these weights', () => { GAME_KEYS.forEach(k => { wIn[k].value = w[k]; }); p.focus = fo; manual = false; }, { kind: 'secondary' }));
    return { w, fo }; };
  [...Object.values(mocaIn), ...Object.values(canIn)].forEach(i => i.addEventListener('input', () => { const r = calc(); if (!manual) { GAME_KEYS.forEach(k => { wIn[k].value = r.w[k]; }); p.focus = r.fo; } }));
  p.levelBounds = p.levelBounds || {};
  const ovIn = {}, minIn = {}, maxIn = {};
  const stepSel = (m, label, cur, blank) => h('select', { 'aria-label': label }, [h('option', { value: '', text: blank }), ...m.steps.map((s, i) => h('option', { value: String(i), text: (i + 1) + ' ' + s.id + ' (' + s.tier + ')', selected: cur === i }))]);
  const ovBox = h('div', { class: 'tablewrap' }, [h('table', { class: 'data' }, [h('tr', null, ['Activity', 'Start at', 'Lowest allowed', 'Highest allowed'].map(x => h('th', { scope: 'col', text: x }))),
    ...GAMES.flatMap(g => g.modes.filter(m => m.steps.length > 1).map(m => { const key = g.id + ':' + m.id, bd = p.levelBounds[key] || {};
      ovIn[key] = stepSel(m, g.name[0] + ' ' + m.name[0] + ' start', p.levelOverride[key], 'adaptive');
      minIn[key] = stepSel(m, g.name[0] + ' ' + m.name[0] + ' lowest', bd.min, 'no limit');
      maxIn[key] = stepSel(m, g.name[0] + ' ' + m.name[0] + ' highest', bd.max, 'no limit');
      return h('tr', null, [h('td', { text: g.name[0] + ' — ' + m.name[0] }), h('td', null, [ovIn[key]]), h('td', null, [minIn[key]]), h('td', null, [maxIn[key]])]); }))])]);
  const err = h('p', { class: 'hint', role: 'alert' });
  const save = async () => {
    const sc = readScores(); const weights = {}; GAME_KEYS.forEach(k => { weights[k] = Math.max(0, Math.min(5, +wIn[k].value || 0)); });
    const levelOverride = {}; Object.entries(ovIn).forEach(([k, s]) => { if (s.value !== '') levelOverride[k] = +s.value; });
    const levelBounds = {}; Object.keys(minIn).forEach(k => { const lo = minIn[k].value, hi = maxIn[k].value; if (lo !== '' || hi !== '') { const b = {}; if (lo !== '') b.min = +lo; if (hi !== '') b.max = +hi; if (b.min != null && b.max != null && b.min > b.max) [b.min, b.max] = [b.max, b.min]; levelBounds[k] = b; } });
    const out = Object.assign({}, p, { code: code.value.trim().toUpperCase(), label: label.value.trim(), type: type.value, startTier: tier.value, active: active.value === 'yes', weights, levelOverride, levelBounds,
      schedule: { daysPerWeek: Math.max(1, Math.min(7, +days.value || 5)), minutesPerSession: Math.max(5, Math.min(60, +mins.value || 15)) }, scores: sc, allocationVersion: ALLOCATION_VERSION });
    if (!plan && out.code && !/^[A-Z0-9]{4,16}$/.test(out.code)) { err.textContent = 'Codes use 4–16 letters or digits (or leave blank to generate one).'; return; }
    const r = await sync.clinicSavePlan(KEY, out, !plan);
    if (!r.ok) { err.textContent = r.error === 'taken' ? 'That code is already in use.' : 'Not saved: ' + r.error; return; }
    DATA = await sync.clinicLoad(KEY); TAB = 'codes'; rerender();
  };
  box.append(h('h2', { text: plan ? 'Edit ' + plan.code : 'New clinic code' }),
    f('Code (blank = generate)', code), f('Label — clinic side only, never sent to devices; do not use full names', label), f('Type', type), f('Status', active), f('Starting tier', tier),
    h('h3', { text: 'Schedule (shown identically everywhere in the app)' }), f('Days per week', days), f('Minutes per day', mins),
    h('h3', { text: 'Assessment results (optional) — section totals only' }), banner('Enter results already obtained in clinic. They only adjust which practice activities are suggested more often. No item content is collected.', 'info'),
    h('p', { class: 'small', text: 'MoCA section scores' }), mocaBox, h('p', { class: 'small', text: 'CANTAB percentiles' }), canBox, preview,
    h('h3', { text: 'Activity weights (0 = never suggested, 5 = most often)' }), wBox,
    h('h3', { text: 'Clinician difficulty settings' }), h('p', { class: 'small', text: 'Start level, and the lowest and highest levels the automatic engine may use. A participant asking for easier is always honoured down to the lowest allowed level.' }), ovBox, err,
    h('div', { class: 'opt' }, [btn('Save', save, { kind: 'primary' }), btn('Cancel', () => { TAB = 'codes'; rerender(); }, { kind: 'ghost' })]));
  calc();
}
function download(name, text, type) { const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); document.body.appendChild(a); a.click(); a.remove(); }
const csvCell = v => { const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export function eventsToCsv(evs) {
  const cols = ['schema', 'eid', 'type', 'ts', 'pid', 'sid', 'game', 'mode', 'phase', 'trial', 'scored', 'level', 'tier', 'algorithmVersion', 'stimulusId', 'correctResponse', 'responseCategory', 'correct', 'rtMs', 'omission', 'hints', 'replays', 'caregiverAssist', 'appVersion', 'lang', 'synthetic', 'extra'];
  const known = new Set(cols);
  return [cols.join(','), ...evs.map(e => cols.map(c => c === 'extra' ? csvCell(Object.fromEntries(Object.entries(e).filter(([k]) => !known.has(k)))) : csvCell(e[c])).join(','))].join('\n');
}
function exporter(box) {
  const evs = DATA.events || [];
  box.append(h('p', { text: evs.length + ' events from ' + (DATA.participants || []).length + ' participants.' + (backendMode() === 'mock' ? ' (Mock backend — synthetic data.)' : '') }),
    h('div', { class: 'opt' }, [btn('Download events (CSV)', () => download('bts-events.csv', eventsToCsv(evs), 'text/csv'), { kind: 'primary' }),
      btn('Download everything (JSON)', () => download('bts-export.json', JSON.stringify({ exportedAt: new Date().toISOString(), schema: 10, plans: (DATA.plans || []).map(({ scores, ...p }) => p), participants: DATA.participants, events: evs }, null, 1), 'application/json'), { kind: 'secondary' })]),
    h('p', { class: 'small', text: 'Exports exclude assessment scores entered on codes. Event fields are described in docs/DATA_DICTIONARY.md.' }));
}
