/* CANTAB result entry, validation and local report extraction (spec §8–§10).
   Interpretation rules: the report's normalised percentile is kept exactly as reported (never reversed for error or
   latency measures, never recalculated from raw scores, never replaced by a range midpoint, never re-adjusted for age,
   sex or education). Classification uses the report's own wording; boundaries are configured per report format. */
import { STATUS, parseNum } from './values.js';

export const CANTAB_ALGORITHM = 'cantab-entry-1.0';
export const MEASURES = [
  { key: 'pal', test: 'PAL', measureId: 'PAL-errors-relevant-stages', label: 'PAL — Episodic memory', rawLabel: 'Errors on relevant stages', unit: 'errors', domain: 'episodic_memory', allowNegative: false, re: /Episodic\s+Memory/i },
  { key: 'swm_err', test: 'SWM', measureId: 'SWM-between-errors', label: 'SWM — Working memory', rawLabel: 'Between-search errors', unit: 'errors', domain: 'working_memory', allowNegative: false, re: /Working\s+Memory(?!\s+test)/i },
  { key: 'swm_strat', test: 'SWM', measureId: 'SWM-strategy', label: 'SWM — Executive function', rawLabel: 'Search strategy', unit: 'strategy score', domain: 'executive_function', allowNegative: false, re: /Executive\s+Function/i },
  { key: 'mts_speed', test: 'MTS', measureId: 'MTS-mean-correct-latency', label: 'MTS — Processing speed', rawLabel: 'Mean correct response latency', unit: 'ms', domain: 'processing_speed', allowNegative: false, re: /Processing\s+Speed/i },
  { key: 'mts_att', test: 'MTS', measureId: 'MTS-complex-minus-simple-latency', label: 'MTS — Attention', rawLabel: 'Complex minus simple search latency', unit: 'ms', domain: 'attention', allowNegative: true, re: /\bAttention\b/i }
];
export const MEASURE = Object.fromEntries(MEASURES.map(m => [m.key, m]));
export const CLASSES = ['Very Poor', 'Poor', 'Below Average', 'Average', 'Above Average', 'Superior'];
/* Report formats. The centre's report shows graphical boundaries near 5, 25, 45, 55 and 80. Whether a percentile
   exactly on a boundary belongs to the lower or upper class is NOT stated in the report, so it is left 'unknown' and
   such values are flagged rather than silently assigned. */
export const REPORT_FORMATS = {
  'centre-report-v1': { label: 'Centre CANTAB report (5 measures, 3 tests)', boundaries: [5, 25, 45, 55, 80], classes: CLASSES, boundaryConvention: 'unknown', percentileLimits: { min: 1, max: 99 } },
  other: { label: 'Other report format (boundaries not configured)', boundaries: null, classes: CLASSES, boundaryConvention: 'unknown', percentileLimits: { min: 0, max: 100 } }
};
export const COMPLETION = ['complete', 'incomplete', 'terminated_early', 'not_assessed'];
export const CONTEXT_PROMPTS = [
  ['visual', 'Visual impairment could affect visual search and latency'], ['motor', 'Motor slowing could lengthen latencies'],
  ['touchscreen', 'Touchscreen difficulty could affect responses'], ['comprehension', 'Comprehension difficulty could affect performance'],
  ['incomplete', 'Assessment incomplete'], ['terminated', 'Test terminated early'], ['timing', 'Response timing may be unreliable']
];

/* classify a percentile by the format's boundaries. Returns {cls, ambiguous, candidates} */
export function classify(p, fmt) {
  if (p == null || !fmt || !fmt.boundaries) return { cls: null, ambiguous: false };
  const b = fmt.boundaries;
  if (b.includes(p) && fmt.boundaryConvention === 'unknown') { const i = b.indexOf(p); return { cls: null, ambiguous: true, candidates: [fmt.classes[i], fmt.classes[i + 1]] }; }
  let i = 0; while (i < b.length && (fmt.boundaryConvention === 'upper-inclusive' ? p > b[i] : p >= b[i])) i++;
  return { cls: fmt.classes[i], ambiguous: false };
}
/* entry: { key, raw, unit, percentile, lo, hi, classification, completion, concerns:[], normativeReference, entryMode, verified } */
export function evaluateMeasure(entry, formatKey = 'centre-report-v1') {
  const m = MEASURE[entry.key], fmt = REPORT_FORMATS[formatKey] || REPORT_FORMATS.other, errors = [], flags = [];
  if (!m) return { errors: [{ field: 'key', message: 'Unknown CANTAB measure' }], flags, valid: false };
  const completion = entry.completion || 'complete';
  const out = { key: m.key, test: m.test, measureId: m.measureId, label: m.label, domain: m.domain, unit: m.unit, reportFormat: formatKey, completion, concerns: entry.concerns || [], normativeReference: entry.normativeReference || null, entryMode: entry.entryMode || 'manual', verified: !!entry.verified, errors, flags };
  if (entry.unit && entry.unit !== m.unit) errors.push({ field: 'unit', message: `${m.label}: unit "${entry.unit}" is not valid (expected ${m.unit})` });
  if (completion === 'not_assessed') { Object.assign(out, { raw: { value: null, status: STATUS.not_assessed }, percentile: { value: null, status: STATUS.not_assessed }, range: null, classification: null }); out.valid = errors.length === 0; return out; }
  const raw = parseNum(entry.raw, { allowNegative: m.allowNegative });
  if (!raw.ok) errors.push({ field: 'raw', message: `${m.label} raw score: ${raw.error}` });
  const lim = fmt.percentileLimits;
  const pc = parseNum(entry.percentile, { min: 0, max: 100 }), lo = parseNum(entry.lo, { min: 0, max: 100 }), hi = parseNum(entry.hi, { min: 0, max: 100 });
  [['percentile', pc], ['lo', lo], ['hi', hi]].forEach(([k, r]) => { if (!r.ok) errors.push({ field: k, message: `${m.label} ${k === 'percentile' ? 'percentile' : 'range ' + k}: ${r.error}` }); });
  if (pc.ok && pc.value != null && (pc.value < lim.min || pc.value > lim.max)) flags.push({ code: 'percentile_limit', message: `${m.label}: percentile ${pc.value} is outside this report's usual limits (${lim.min}–${lim.max}); check the report` });
  if (lo.ok && hi.ok && lo.value != null && hi.value != null && lo.value > hi.value) errors.push({ field: 'range', message: `${m.label}: percentile range is reversed (${lo.value}–${hi.value})` });
  if (pc.ok && lo.ok && hi.ok && pc.value != null && lo.value != null && hi.value != null && lo.value <= hi.value && (pc.value < lo.value || pc.value > hi.value)) errors.push({ field: 'percentile', message: `${m.label}: displayed percentile ${pc.value} is outside its range ${lo.value}–${hi.value}` });
  const pending = !entry.verified;
  const st = val => (val == null ? STATUS.missing : pending ? STATUS.pending_verification : (completion !== 'complete' || (entry.concerns || []).length ? STATUS.unreliable : STATUS.entered));
  out.raw = { value: raw.ok ? raw.value : null, status: st(raw.ok ? raw.value : null), unit: m.unit };
  out.percentile = { value: pc.ok ? pc.value : null, status: st(pc.ok ? pc.value : null) };          // the displayed percentile, exactly as reported
  out.range = lo.ok && hi.ok && lo.value != null && hi.value != null ? { lo: lo.value, hi: hi.value } : null;
  out.originalClassification = entry.classification && CLASSES.includes(entry.classification) ? entry.classification : null;
  if (entry.classification && !CLASSES.includes(entry.classification)) errors.push({ field: 'classification', message: `${m.label}: classification "${entry.classification}" is not one of the report's terms` });
  const byP = classify(out.percentile.value, fmt);
  out.boundaryClassification = byP.cls; if (byP.ambiguous) flags.push({ code: 'on_boundary', message: `${m.label}: percentile ${out.percentile.value} sits exactly on a class boundary (${byP.candidates.join(' / ')}); use the report's own classification` });
  if (out.range && fmt.boundaries) {
    const cl = x => { const c = classify(x, fmt); return c.cls ? [c.cls] : (c.candidates || []); };
    const spanned = [...new Set([...cl(out.range.lo), ...fmt.boundaries.filter(b => b > out.range.lo && b < out.range.hi).flatMap(b => cl(b)), ...cl(out.range.hi)])];
    if (spanned.length > 1) { out.rangeCrossesBoundary = true; out.rangeClasses = spanned; flags.push({ code: 'range_crosses_boundary', message: `${m.label}: range ${out.range.lo}–${out.range.hi} spans more than one class (${spanned.join(', ')}); classification is uncertain` }); }
  }
  if (out.originalClassification && byP.cls && out.originalClassification !== byP.cls) flags.push({ code: 'classification_mismatch', message: `${m.label}: report says "${out.originalClassification}" but the configured boundaries give "${byP.cls}"; the report's own term is kept` });
  out.classification = out.originalClassification || byP.cls || null;   // report term first; never invented when ambiguous
  if (completion !== 'complete') flags.push({ code: 'completion', message: `${m.label}: ${completion.replace('_', ' ')}` });
  (entry.concerns || []).forEach(c => { const pr = CONTEXT_PROMPTS.find(x => x[0] === c); flags.push({ code: 'concern_' + c, message: `${m.label}: ${pr ? pr[1] : c}` }); });
  out.valid = errors.length === 0;
  return out;
}
export function evaluateCantab(a) {
  const measures = {}, errors = [], flags = [];
  if (!a.date) errors.push({ field: 'date', message: 'Assessment date is required' });
  if (!REPORT_FORMATS[a.reportFormat]) errors.push({ field: 'reportFormat', message: 'Choose the report format' });
  for (const m of MEASURES) {
    const e = (a.measures || {})[m.key];
    if (!e || [e.raw, e.percentile, e.lo, e.hi].every(x => x == null || x === '') && e.completion !== 'not_assessed') { measures[m.key] = { key: m.key, label: m.label, raw: { value: null, status: STATUS.missing }, percentile: { value: null, status: STATUS.missing }, completion: 'missing', valid: true, errors: [], flags: [] }; continue; }
    const r = evaluateMeasure(Object.assign({ unit: m.unit }, e, { key: m.key }), a.reportFormat); measures[m.key] = r; errors.push(...r.errors); flags.push(...r.flags);
  }
  const verified = MEASURES.every(m => !measures[m.key].percentile || measures[m.key].percentile.value == null || measures[m.key].verified);
  return { algorithmVersion: CANTAB_ALGORITHM, date: a.date || null, reportFormat: a.reportFormat, entryMode: a.entryMode || 'manual', measures, errors, flags, verified, valid: errors.length === 0,
    note: 'Measures from the same test (SWM ×2, MTS ×2) are correlated and are not independent evidence.' };
}

/* ---------- local report extraction (text from the PDF, read in the browser) ----------
   Returns ONLY the five measures and the assessment date. Names, dates of birth, IDs and addresses are never returned. */
const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
export function extractFromText(raw) {
  const text = String(raw || '').replace(/ /g, ' '), flat = text.replace(/[ \t]+/g, ' ');
  const out = { measures: {}, assessmentDate: null, found: 0, identifiersDiscarded: true };
  let m = /Assessment\s+Date:?\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i.exec(flat);
  if (m) { const mi = MONTHS.indexOf(m[2].toLowerCase()); if (mi >= 0) out.assessmentDate = `${m[3]}-${String(mi + 1).padStart(2, '0')}-${String(+m[1]).padStart(2, '0')}`; }
  if (!out.assessmentDate) { m = /Assessment\s+Date:?\s*(\d{4})-(\d{2})-(\d{2})/i.exec(flat); if (m) out.assessmentDate = `${m[1]}-${m[2]}-${m[3]}`; }
  const start = Math.max(0, flat.search(/Cognitive\s+Assessment/i));
  const pos = MEASURES.map(ms => { const r = ms.re.exec(flat.slice(start)); return r ? start + r.index : -1; });
  const order = pos.map((p, i) => ({ p, i })).filter(o => o.p >= 0).sort((a, b) => a.p - b.p);
  const clsRe = new RegExp('(' + CLASSES.slice().sort((a, b) => b.length - a.length).join('|') + ')', 'i');
  order.forEach((o, n) => {
    const end = n + 1 < order.length ? order[n + 1].p : Math.min(flat.length, o.p + 320), seg = flat.slice(o.p, end);
    let res = null, r;
    const accept = (p, rw, l, h) => { if (p >= 0 && p <= 100 && l <= h && p >= l && p <= h) res = { percentile: p, raw: rw, lo: l, hi: h }; };
    r = /(\d{1,3})\s+(-?\d+(?:\.\d+)?)\s+(\d{1,3})\s*[-–]\s*(\d{1,3})/.exec(seg); if (r) accept(+r[1], +r[2], +r[3], +r[4]);
    if (!res) { r = /(-?\d+(?:\.\d+)?)\s+(\d{1,3})\s*[-–]\s*(\d{1,3})\s*(?:\(\w+\))?\s*(\d{1,3})(?!\d|\.)/.exec(seg); if (r) accept(+r[4], +r[1], +r[2], +r[3]); }
    const key = MEASURES[o.i].key;
    if (!res) { out.measures[key] = { status: 'not_found' }; return; }
    const c = clsRe.exec(seg);
    out.measures[key] = Object.assign(res, { classification: c ? CLASSES.find(x => x.toLowerCase() === c[1].toLowerCase()) : null, status: 'extracted' });
    out.found++;
  });
  MEASURES.forEach(ms => { if (!out.measures[ms.key]) out.measures[ms.key] = { status: 'not_found' }; });
  return out;
}
