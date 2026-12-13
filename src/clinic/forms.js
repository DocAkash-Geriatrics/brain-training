/* Clinician forms: small accessible field helpers plus the MoCA and CANTAB entry forms (spec §6–§10).
   Every form re-validates on each change using the same functions the data layer uses (src/clinical/*). */
import { h, clear } from '../core/dom.js';
import { btn, banner } from '../ui/components.js';
import { SECTIONS, VERSIONS, LEVELS, evaluateMoca } from '../clinical/moca.js';
import { MEASURES, REPORT_FORMATS, CLASSES, COMPLETION, CONTEXT_PROMPTS, evaluateCantab, extractFromText } from '../clinical/cantab.js';
import { readCantabPdf } from '../clinical/pdf-import.js';
import { LABEL } from '../clinical/values.js';

let fid = 0;
export const field = (label, input, help) => { const id = input.id || (input.id = 'f' + (++fid)); return h('div', { class: 'field' }, [h('label', { for: id, text: label }), input, help ? h('p', { class: 'small note', text: help }) : null]); };
export const text = (value = '', attrs = {}) => h('input', Object.assign({ type: 'text', value: value ?? '', autocomplete: 'off' }, attrs));
export const num = (value = '', attrs = {}) => h('input', Object.assign({ type: 'text', inputmode: 'decimal', value: value ?? '', autocomplete: 'off' }, attrs));
export const date = (value = '') => h('input', { type: 'date', value: value || '' });
export const select = (opts, value, attrs = {}) => h('select', attrs, opts.map(([v, l]) => h('option', { value: v, text: l, selected: String(v) === String(value ?? '') })));
export const checkbox = (label, checked, attrs = {}) => { const c = h('input', Object.assign({ type: 'checkbox', checked: !!checked }, attrs)); return { el: h('label', { class: 'check' }, [c, ' ', label]), input: c }; };
export const errorList = (errs, flags) => h('div', { class: 'msgs', role: 'status', 'aria-live': 'polite' }, [
  ...(errs || []).map(e => h('p', { class: 'err', text: '✕ ' + e.message })), ...(flags || []).map(f => h('p', { class: 'flag', text: '⚑ ' + f.message }))]);
const statusText = f => (f && f.value != null ? String(f.value) + (f.status !== 'entered' ? ` (${LABEL[f.status] || f.status})` : '') : (LABEL[f && f.status] || 'Missing'));

/* ---------- MoCA ---------- */
export function mocaForm(initial = {}, onChange = () => {}) {
  const st = Object.assign({ version: 'moca-8.1-en', level: 'B', date: '', sections: {}, mis: {}, reportedIncludesAdjustment: 'unknown', applyAdjustment: false }, initial);
  const box = h('div', { class: 'mocaform' }), out = h('div');
  const set = (k, v) => { st[k] = v; render(); };
  function render() {
    clear(box);
    const ver = select(Object.entries(VERSIONS).map(([k, c]) => [k, c.label]), st.version, { onChange: e => set('version', e.target.value) });
    const lvl = select(Object.entries(LEVELS).map(([k, l]) => [k, k + ' — ' + l]), st.level, { onChange: e => set('level', e.target.value) });
    const d = date(st.date); d.addEventListener('change', e => { st.date = e.target.value; recalc(); });
    box.append(h('div', { class: 'grid2' }, [field('MoCA version', ver), field('Information available', lvl), field('Assessment date', d),
      st.version === 'other' ? field('Describe the version and its scoring', (() => { const t = text(st.versionDescription); t.addEventListener('input', e => { st.versionDescription = e.target.value; recalc(); }); return t; })()) : null,
      field('Years of formal education (for the education adjustment)', (() => { const t = num(st.educationYears); t.addEventListener('input', e => { st.educationYears = e.target.value; recalc(); }); return t; })())]));
    const tot = num(st.reportedTotal, { 'aria-label': 'Reported total (0–30)' }); tot.addEventListener('input', e => { st.reportedTotal = e.target.value; recalc(); });
    const inc = select([['unknown', 'Not known'], ['yes', 'Yes — already includes the education point'], ['no', 'No — unadjusted']], st.reportedIncludesAdjustment, { onChange: e => { st.reportedIncludesAdjustment = e.target.value; recalc(); } });
    const adj = checkbox('Apply the one-point education adjustment here (≤ 12 years)', st.applyAdjustment); adj.input.addEventListener('change', e => { st.applyAdjustment = e.target.checked; recalc(); });
    box.append(h('div', { class: 'grid2' }, [field('Reported total (0–30), if available', tot), field('Does the reported total include the education point?', inc)]), adj.el);
    if (st.level !== 'A') {
      box.append(h('h4', { text: 'Section scores' }), h('div', { class: 'grid3' }, SECTIONS.map(s => { const t = num(st.sections[s.key], { 'data-sec': s.key }); t.addEventListener('input', e => { st.sections[s.key] = e.target.value; recalc(); }); return field(`${s.label} (0–${s.max})`, t); })));
    }
    if (st.level === 'C') {
      box.append(h('h4', { text: 'Memory Index Score components (words, of 5)' }), h('div', { class: 'grid2' }, [['independent', 'Recalled without cues'], ['category', 'Additional with category cue'], ['multipleChoice', 'Additional with multiple choice'], ['reported', 'Reported MIS, if stated (0–15)']].map(([k, l]) => { const t = num(st.mis[k], { 'data-mis': k }); t.addEventListener('input', e => { st.mis[k] = e.target.value; recalc(); }); return field(l, t); })));
    }
    box.appendChild(out); recalc();
  }
  function recalc() {
    const r = evaluateMoca(st); clear(out);
    out.append(h('div', { class: 'summarybox' }, [
      r.partial ? h('p', { class: 'flag', text: r.message }) : null,
      h('p', { text: 'Unadjusted subtotal: ' + statusText(r.unadjustedTotal) }),
      h('p', { text: 'Education adjustment: ' + (r.educationAdjustment && r.educationAdjustment.applied ? '+' + r.educationAdjustment.points + ' (' + r.educationAdjustment.source.replace(/_/g, ' ') + ')' : 'not applied') }),
      h('p', { text: 'Total used for clinical context: ' + statusText(r.totalForContext) }),
      st.level === 'C' ? h('p', { text: 'Memory Index Score: ' + statusText(r.mis) + (r.mis.cueResponsiveness ? ' — ' + r.mis.cueResponsiveness : '') }) : null,
      st.level === 'A' ? h('p', { class: 'small note', text: 'Total score only: no section-level concerns will be generated.' }) : null
    ]), errorList(r.errors, r.flags));
    onChange(st, r);
  }
  render();
  return { el: box, state: st, evaluate: () => evaluateMoca(st) };
}

/* ---------- CANTAB (manual or PDF-assisted) ---------- */
export function cantabForm(initial = {}, onChange = () => {}) {
  const st = Object.assign({ reportFormat: 'centre-report-v1', date: '', entryMode: 'manual', reportFingerprint: null, measures: {} }, initial);
  MEASURES.forEach(m => { st.measures[m.key] = Object.assign({ unit: m.unit, completion: 'complete', concerns: [], verified: false }, st.measures[m.key] || {}); });
  const box = h('div', { class: 'cantabform' }), tbl = h('div', { class: 'tablewrap' }), out = h('div'), pdfMsg = h('p', { class: 'small', role: 'status' });
  const fmt = select(Object.entries(REPORT_FORMATS).map(([k, f]) => [k, f.label]), st.reportFormat, { onChange: e => { st.reportFormat = e.target.value; recalc(); } });
  const d = date(st.date); d.addEventListener('change', e => { st.date = e.target.value; recalc(); });
  const file = h('input', { type: 'file', accept: 'application/pdf,.pdf', 'aria-label': 'CANTAB report PDF' });
  file.addEventListener('change', async () => {
    const f = file.files[0]; if (!f) return;
    clearAll(); pdfMsg.textContent = 'Reading the report in this browser…';
    const r = await readCantabPdf(f); file.value = '';            // the file is released; it is not stored
    if (!r.ok) { pdfMsg.textContent = r.error; st.entryMode = 'manual'; drawTable(); recalc(); return; }
    applyExtraction(r.result);
    pdfMsg.textContent = `Found ${r.result.found} of 5 measures. Check each value against the report and tick "Confirmed". Names, dates of birth and other identifiers were not kept; the PDF was not stored.`;
  });
  const pasteBtn = btn('Paste report text instead', () => showPaste(), { kind: 'ghost' });
  const pasteBox = h('div', { hidden: true });
  function showPaste() { clear(pasteBox); pasteBox.hidden = false; const ta = h('textarea', { rows: '5', 'aria-label': 'Report text' }); pasteBox.append(ta, btn('Extract from text', () => { clearAll(); applyExtraction(Object.assign(extractFromText(ta.value), { reportFingerprint: 'text-' + ta.value.length })); ta.value = ''; pasteBox.hidden = true; }, { kind: 'secondary' })); }
  function clearAll() { st.reportFingerprint = null; st.entryMode = 'manual'; MEASURES.forEach(m => { st.measures[m.key] = { unit: m.unit, completion: 'complete', concerns: [], verified: false }; }); st.date = ''; d.value = ''; drawTable(); recalc(); }
  function applyExtraction(x) {
    st.entryMode = 'pdf'; st.reportFingerprint = x.reportFingerprint || null; if (x.assessmentDate) { st.date = x.assessmentDate; d.value = x.assessmentDate; }
    MEASURES.forEach(m => { const e = x.measures[m.key]; st.measures[m.key] = e && e.status === 'extracted' ? { unit: m.unit, raw: e.raw, percentile: e.percentile, lo: e.lo, hi: e.hi, classification: e.classification, completion: 'complete', concerns: [], verified: false, extraction: 'extracted' } : { unit: m.unit, completion: 'complete', concerns: [], verified: false, extraction: 'not_found' }; });
    drawTable(); recalc();
  }
  function drawTable() {
    clear(tbl);
    const head = ['Measure', 'Raw score', 'Percentile (as displayed)', 'Range low', 'Range high', 'Report classification', 'Completion', 'Concerns', 'Extraction', 'Confirmed'];
    tbl.appendChild(h('table', { class: 'data' }, [h('tr', null, head.map(x => h('th', { scope: 'col', text: x }))), ...MEASURES.map(m => {
      const e = st.measures[m.key];
      const inp = (k, w) => { const t = num(e[k], { 'aria-label': m.label + ' ' + k, 'data-m': m.key + '.' + k, style: { width: w || '90px' } }); t.addEventListener('input', ev => { e[k] = ev.target.value; e.verified = false; conf.checked = false; recalc(); }); return t; };
      const cls = select([['', '—'], ...CLASSES.map(c => [c, c])], e.classification, { 'aria-label': m.label + ' classification', onChange: ev => { e.classification = ev.target.value || null; e.verified = false; conf.checked = false; recalc(); } });
      const comp = select(COMPLETION.map(c => [c, c.replace('_', ' ')]), e.completion, { 'aria-label': m.label + ' completion', onChange: ev => { e.completion = ev.target.value; recalc(); } });
      const conc = select([['', 'none'], ...CONTEXT_PROMPTS.map(([k, l]) => [k, l])], (e.concerns || [])[0] || '', { 'aria-label': m.label + ' concern', onChange: ev => { e.concerns = ev.target.value ? [ev.target.value] : []; recalc(); } });
      const conf = h('input', { type: 'checkbox', checked: !!e.verified, 'aria-label': 'Confirm ' + m.label, 'data-confirm': m.key, onChange: ev => { e.verified = ev.target.checked; recalc(); } });
      return h('tr', null, [h('th', { scope: 'row', text: m.label + ' (' + m.unit + ')' }), h('td', null, [inp('raw')]), h('td', null, [inp('percentile', '70px')]), h('td', null, [inp('lo', '60px')]), h('td', null, [inp('hi', '60px')]), h('td', null, [cls]), h('td', null, [comp]), h('td', null, [conc]),
        h('td', { text: e.extraction === 'extracted' ? 'extracted' : e.extraction === 'not_found' ? 'not found — enter manually' : 'manual' }), h('td', null, [conf])]);
    })]));
  }
  function recalc() {
    const r = evaluateCantab(st); clear(out);
    const unverified = MEASURES.filter(m => r.measures[m.key].percentile && r.measures[m.key].percentile.value != null && !st.measures[m.key].verified).length;
    out.append(unverified ? h('p', { class: 'flag', text: `⚑ ${unverified} measure(s) not yet confirmed by the clinician. Unconfirmed results cannot be used to activate a plan.` }) : null, errorList(r.errors, r.flags), h('p', { class: 'small note', text: r.note }));
    onChange(st, r);
  }
  box.append(h('div', { class: 'grid2' }, [field('Report format', fmt), field('Assessment date', d)]),
    h('div', { class: 'card' }, [h('h4', { text: 'Optional: read a CANTAB report PDF in this browser' }), h('p', { class: 'small note', text: 'The file stays on this computer. Only the five measures and the assessment date are taken; names, dates of birth and other identifiers are discarded. Every value must be checked and confirmed.' }), file, pdfMsg, pasteBtn, pasteBox]),
    tbl, out);
  drawTable(); recalc();
  return { el: box, state: st, evaluate: () => evaluateCantab(st), clearAll, applyExtraction };
}
