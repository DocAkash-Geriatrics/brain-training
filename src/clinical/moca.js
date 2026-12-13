/* MoCA result entry and validation (spec §7, §10). Only section names, maxima and clinician-entered scores are used.
   No MoCA items, word lists, images or wording are reproduced. Results are clinical context; nothing here classifies
   or diagnoses. */
import { STATUS, parseNum } from './values.js';

export const MOCA_ALGORITHM = 'moca-entry-1.0';
export const SECTIONS = [
  { key: 'vse', label: 'Visuospatial / executive', max: 5 },
  { key: 'naming', label: 'Naming', max: 3 },
  { key: 'attention', label: 'Attention', max: 6 },
  { key: 'language', label: 'Language', max: 3 },
  { key: 'abstraction', label: 'Abstraction', max: 2 },
  { key: 'recall', label: 'Delayed recall', max: 5 },
  { key: 'orientation', label: 'Orientation', max: 6 }
];
/* Scoring configurations. "other" versions must state their own configuration before they can be used. */
export const VERSIONS = {
  'moca-8.1-en': { label: 'MoCA 8.1 English', language: 'en', sections: SECTIONS, total: 30, educationAdjustment: { maxYears: 12, points: 1 } },
  'moca-8.1-hi-in': { label: 'MoCA 8.1 Hindi (India)', language: 'hi', sections: SECTIONS, total: 30, educationAdjustment: { maxYears: 12, points: 1 } },
  other: { label: 'Other version (state the version and its scoring)', language: null, sections: SECTIONS, total: 30, educationAdjustment: null, requiresDescription: true }
};
export const LEVELS = { A: 'Total score only', B: 'Section scores', C: 'Section scores plus Memory Index Score' };
export const PARTIAL_MESSAGE = 'Partial assessment — total cannot be calculated.';

/* entry: { version, versionDescription, language, date, level:'A'|'B'|'C', reportedTotal, reportedIncludesAdjustment:'yes'|'no'|'unknown',
            applyAdjustment:boolean, educationYears, sections:{key:value}, mis:{independent, category, multipleChoice, reported} } */
export function evaluateMoca(entry) {
  const errors = [], flags = [], cfg = VERSIONS[entry.version];
  if (!cfg) errors.push({ field: 'version', message: 'Choose the MoCA version' });
  if (cfg && cfg.requiresDescription && !String(entry.versionDescription || '').trim()) errors.push({ field: 'versionDescription', message: 'Describe the version and its scoring before using it' });
  if (!entry.date) errors.push({ field: 'date', message: 'Assessment date is required' });
  const level = ['A', 'B', 'C'].includes(entry.level) ? entry.level : 'A';
  const out = { algorithmVersion: MOCA_ALGORITHM, version: entry.version, versionLabel: cfg ? cfg.label : null, language: entry.language || (cfg && cfg.language) || null, date: entry.date || null, level, errors, flags };

  /* reported total */
  const rt = parseNum(entry.reportedTotal, { integer: true, min: 0, max: 30 });
  if (!rt.ok) errors.push({ field: 'reportedTotal', message: 'MoCA total: ' + rt.error });
  out.reportedTotal = rt.ok && rt.value != null ? { value: rt.value, status: STATUS.entered, includesAdjustment: entry.reportedIncludesAdjustment || 'unknown' } : { value: null, status: STATUS.missing };

  /* education */
  const ey = parseNum(entry.educationYears, { min: 0, max: 30, allowNegative: false });
  if (!ey.ok) errors.push({ field: 'educationYears', message: 'Years of education: ' + ey.error });
  const eduRule = cfg && cfg.educationAdjustment;
  const eligibleForAdjustment = !!(eduRule && ey.ok && ey.value != null && ey.value <= eduRule.maxYears);
  if (entry.applyAdjustment && entry.reportedIncludesAdjustment === 'yes' && level === 'A') errors.push({ field: 'applyAdjustment', message: 'Duplicate education adjustment: the reported total already includes it' });
  if (entry.applyAdjustment && !eligibleForAdjustment) errors.push({ field: 'applyAdjustment', message: eduRule ? 'Education adjustment applies only with ≤ ' + eduRule.maxYears + ' years of formal education (enter the years)' : 'This version has no defined education adjustment' });

  /* sections (levels B, C) */
  out.sections = {};
  let present = 0;
  if (level !== 'A') {
    for (const s of (cfg ? cfg.sections : SECTIONS)) {
      const p = parseNum(entry.sections && entry.sections[s.key], { integer: true, min: 0, max: s.max });
      if (!p.ok) { errors.push({ field: 'sections.' + s.key, message: `${s.label}: ${p.error}` }); out.sections[s.key] = { value: null, status: STATUS.missing, max: s.max }; continue; }
      if (p.value == null) out.sections[s.key] = { value: null, status: STATUS.missing, max: s.max };
      else { out.sections[s.key] = { value: p.value, status: STATUS.entered, max: s.max }; present++; }
    }
  }
  const allSections = level !== 'A' && present === SECTIONS.length;
  out.sectionsEntered = present;
  if (level !== 'A' && present > 0 && !allSections) { out.partial = true; out.message = PARTIAL_MESSAGE; flags.push({ code: 'partial_assessment', message: PARTIAL_MESSAGE }); }

  /* unadjusted subtotal and adjusted total — the adjustment is never assigned to a section */
  if (allSections) {
    const sum = SECTIONS.reduce((a, s) => a + out.sections[s.key].value, 0);
    out.unadjustedTotal = { value: sum, status: STATUS.entered };
    const adj = eligibleForAdjustment && entry.applyAdjustment !== false && entry.applyAdjustment != null ? eduRule.points : 0;
    out.educationAdjustment = { applied: adj > 0, points: adj, source: adj ? 'calculated_from_sections' : (eligibleForAdjustment ? 'not_applied' : 'not_applicable') };
    out.calculatedTotal = { value: Math.min(cfg ? cfg.total : 30, sum + adj), status: STATUS.entered };
    if (out.reportedTotal.value != null) {
      const inc = out.reportedTotal.includesAdjustment;
      const expect = inc === 'yes' ? Math.min(30, sum + (eligibleForAdjustment ? eduRule.points : 0)) : inc === 'no' ? sum : null;
      if (expect != null && expect !== out.reportedTotal.value) flags.push({ code: 'total_discrepancy', message: `Reported total ${out.reportedTotal.value} differs from the total calculated from sections (${expect}). Please review.` });
      if (expect == null && out.reportedTotal.value !== sum && out.reportedTotal.value !== Math.min(30, sum + (eligibleForAdjustment ? eduRule.points : 0))) flags.push({ code: 'total_discrepancy', message: `Reported total ${out.reportedTotal.value} matches neither the unadjusted (${sum}) nor the adjusted calculation. Please review.` });
    }
    out.totalForContext = out.calculatedTotal;
  } else {
    out.unadjustedTotal = { value: null, status: level === 'A' ? STATUS.not_applicable : STATUS.incomplete };
    out.calculatedTotal = { value: null, status: level === 'A' ? STATUS.not_applicable : STATUS.incomplete };
    if (out.reportedTotal.value != null) {
      let t = out.reportedTotal.value, applied = false;
      if (entry.applyAdjustment && eligibleForAdjustment && out.reportedTotal.includesAdjustment === 'no') { t = Math.min(30, t + eduRule.points); applied = true; }
      if (entry.applyAdjustment && out.reportedTotal.includesAdjustment === 'unknown') flags.push({ code: 'adjustment_unknown', message: 'It is not recorded whether the reported total already includes the education point; the adjustment was not applied.' });
      out.educationAdjustment = { applied, points: applied ? eduRule.points : 0, source: applied ? 'applied_to_reported_total' : out.reportedTotal.includesAdjustment === 'yes' ? 'already_in_reported_total' : 'not_applied' };
      out.totalForContext = { value: t, status: STATUS.entered };
    } else { out.educationAdjustment = { applied: false, points: 0, source: 'not_applicable' }; out.totalForContext = { value: null, status: STATUS.missing }; }
  }

  /* Memory Index Score (level C) */
  out.mis = { value: null, status: STATUS.not_applicable };
  if (level === 'C') out.mis = evaluateMis(entry.mis || {}, out.sections.recall, errors, flags);
  out.valid = errors.length === 0;
  return out;
}

export function evaluateMis(m, recallSection, errors = [], flags = []) {
  const f = k => parseNum(m[k], { integer: true, min: 0, max: 5, allowNegative: false });
  const ind = f('independent'), cat = f('category'), mc = f('multipleChoice'), rep = parseNum(m.reported, { integer: true, min: 0, max: 15, allowNegative: false });
  [['independent', ind], ['category', cat], ['multipleChoice', mc]].forEach(([k, r]) => { if (!r.ok) errors.push({ field: 'mis.' + k, message: 'MIS ' + k + ': ' + r.error }); });
  if (!rep.ok) errors.push({ field: 'mis.reported', message: 'Reported MIS: ' + rep.error });
  const comps = { independent: ind.ok ? ind.value : null, category: cat.ok ? cat.value : null, multipleChoice: mc.ok ? mc.value : null };
  const out = { components: comps, reported: rep.ok && rep.value != null ? rep.value : null };
  const complete = comps.independent != null && comps.category != null && comps.multipleChoice != null;
  if (complete && comps.independent + comps.category + comps.multipleChoice > 5) errors.push({ field: 'mis', message: 'Impossible MIS combination: free + category-cued + multiple-choice recall exceeds 5 words' });
  if (comps.independent != null && recallSection && recallSection.value != null && comps.independent !== recallSection.value) errors.push({ field: 'mis.independent', message: `Independent recall (${comps.independent}) must match the delayed recall section (${recallSection.value})` });
  if (complete && errors.every(e => !String(e.field).startsWith('mis'))) {
    out.value = 3 * comps.independent + 2 * comps.category + comps.multipleChoice; out.status = STATUS.entered; out.max = 15;
    if (out.reported != null && out.reported !== out.value) flags.push({ code: 'mis_discrepancy', message: `Reported MIS ${out.reported} differs from the calculated MIS ${out.value}. Please review.` });
    const notRecalled = 5 - comps.independent - comps.category - comps.multipleChoice;
    out.cueResponsiveness = `Of 5 words: ${comps.independent} recalled without cues, ${comps.category} more with a category cue, ${comps.multipleChoice} more with multiple choice, ${notRecalled} not recalled even with cues. Descriptive only; not diagnostic.`;
  } else {
    out.value = out.reported; out.status = out.reported != null ? STATUS.entered : (Object.values(comps).some(x => x != null) ? STATUS.incomplete : STATUS.missing);
    out.source = out.reported != null ? 'reported' : null;
    if (Object.values(comps).some(x => x != null) && !complete) flags.push({ code: 'mis_incomplete', message: 'MIS components incomplete: MIS not calculated.' });
  }
  return out;
}
