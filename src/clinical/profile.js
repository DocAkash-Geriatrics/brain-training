/* Cognitive profiling (spec §11–§16). Transparent rules, version 'profile-1.0'. Statuses are descriptive evidence
   summaries for clinician review — never diagnoses, never severity, never a global score.
   Rules (all provisional):
   - MoCA section below its maximum → "review candidate" for the linked domains; at maximum → relatively preserved.
     A total-only MoCA produces NO domain readings.
   - CANTAB: the report's own classification is used. Very Poor / Poor / Below Average → review candidate;
     Average → no current concern; Above Average / Superior → relative strength. Ambiguous boundaries or ranges that
     span a concern/non-concern boundary → uncertain. Unconfirmed values are not used.
   - Sources are never averaged and the worse one is never chosen automatically; disagreements are shown. */
import { MOCA_LINKS, CANTAB_LINKS, DOMAINS, DOMAIN_LABEL, DOMAIN_ACTIVITIES } from './catalogue.js';
import { MEASURE } from './cantab.js';

export const PROFILE_ALGORITHM = 'profile-1.0';
export const STATUSES = {
  concordant_concern: 'Concordant concern', moca_concern: 'MoCA-supported concern', cantab_concern: 'CANTAB-supported concern', clinician_concern: 'Clinician-reported concern',
  functional_concern: 'Functional concern', discordant: 'Discordant findings', relative_strength: 'Relative strength', no_current_concern: 'No current concern identified',
  insufficient: 'Insufficient information', not_assessed: 'Not assessed'
};
const CONCERN_CLASSES = ['Very Poor', 'Poor', 'Below Average'], STRENGTH_CLASSES = ['Above Average', 'Superior'];
const SECTION_LABEL = { vse: 'Visuospatial/executive', naming: 'Naming', attention: 'Attention', language: 'Language', abstraction: 'Abstraction', recall: 'Delayed recall', orientation: 'Orientation' };
export const DATE_GAP_DAYS = 90;

function cantabReading(x) {
  if (!x || !x.percentile || x.percentile.value == null) return null;
  if (!x.verified) return { reading: 'pending', quality: 'unverified' };
  const quality = x.percentile.status === 'unreliable' ? 'low' : 'reported';
  const spans = x.rangeCrossesBoundary && x.rangeClasses && x.rangeClasses.some(c => CONCERN_CLASSES.includes(c)) && x.rangeClasses.some(c => !CONCERN_CLASSES.includes(c));
  /* the report's own classification is preserved when present; a range spanning a concern boundary is flagged */
  if (spans && !x.originalClassification) return { reading: 'uncertain', quality, why: 'percentile range spans a concern and a non-concern class, and the report gives no classification' };
  const note = spans ? 'percentile range spans a concern boundary (report classification used)' : null;
  if (!x.classification) return { reading: 'uncertain', quality, why: 'classification not stated and percentile is on a boundary' };
  if (CONCERN_CLASSES.includes(x.classification)) return { reading: 'concern', quality, why: note };
  if (STRENGTH_CLASSES.includes(x.classification)) return { reading: 'strength', quality, why: note };
  return { reading: 'preserved', quality, why: note };
}
const pick = (rs, order) => { for (const o of order) if (rs.includes(o)) return o; return null; };

/* build the profile. moca/cantab are assessment records (data.result) or null. clinical = latest profile data. */
export function buildProfile({ moca = null, cantab = null, clinical = {}, now = Date.now() }) {
  const M = moca && moca.data.result, C = cantab && cantab.data.result;
  const doms = Object.fromEntries(DOMAINS.map(([d]) => [d, { domain: d, label: DOMAIN_LABEL[d], evidence: [], missing: [], functionalConcerns: [], strengths: [], flags: [] }]));
  const flags = [], prompts = [], notes = [];
  /* MoCA evidence */
  if (M) {
    if (M.level === 'A') notes.push(`MoCA ${M.date}: total score only (${M.totalForContext.value ?? 'missing'}). Used as clinical context; no domain-level readings are generated.`);
    else for (const [sec, link] of Object.entries(MOCA_LINKS)) {
      const s = M.sections[sec];
      for (const d of link.domains) {
        if (!s || s.value == null) { doms[d].missing.push(`MoCA ${SECTION_LABEL[sec]} not entered`); continue; }
        doms[d].evidence.push({ source: 'MoCA', item: SECTION_LABEL[sec], score: `${s.value}/${s.max}`, reading: s.value < s.max ? 'concern' : 'preserved', quality: 'screening section (not a standalone measure)', date: M.date, activities: link.activities });
      }
    }
  }
  /* CANTAB evidence */
  if (C) {
    for (const [key, link] of Object.entries(CANTAB_LINKS)) {
      const x = C.measures[key], r = cantabReading(x), d = link.domains[0];
      if (!r) { doms[d].missing.push(`CANTAB ${MEASURE[key].label} ${x && x.percentile ? x.percentile.status.replace(/_/g, ' ') : 'missing'}`); continue; }
      doms[d].evidence.push({ source: 'CANTAB', item: MEASURE[key].label, group: link.group, score: `${x.raw.value ?? '—'} ${MEASURE[key].unit}; percentile ${x.percentile.value}${x.range ? ' (' + x.range.lo + '–' + x.range.hi + ')' : ''}; ${x.classification || 'no class'}`, reading: r.reading, quality: r.quality, why: r.why, date: C.date, activities: link.activities });
      if (r.why) doms[d].flags.push(`${MEASURE[key].label}: ${r.why}`);
      if (r.reading === 'pending') doms[d].flags.push(`${MEASURE[key].label}: awaiting clinician confirmation (not used)`);
    }
    const g = k => (doms[CANTAB_LINKS[k].domains[0]].evidence.find(e => e.source === 'CANTAB') || {}).reading;
    if (g('mts_speed') === 'concern' && g('mts_att') === 'concern') { notes.push('Both MTS measures come from one test: treated as one source, not two independent findings.'); prompts.push('Processing speed and attention are both reported low. Consider vision, motor slowing, tremor and device familiarity before approving time-pressured exercises.'); }
    if (g('swm_err') === 'concern' && g('swm_strat') === 'concern') notes.push('Both SWM measures come from one test: treated as one source, not two independent findings.');
  }
  if (M && C && M.date && C.date && Math.abs(Date.parse(M.date) - Date.parse(C.date)) / 864e5 > DATE_GAP_DAYS) flags.push(`MoCA (${M.date}) and CANTAB (${C.date}) were done more than ${DATE_GAP_DAYS} days apart: review in context.`);
  if ((clinical.access || []).some(a => ['visual', 'motor', 'tremor'].includes(a))) prompts.push('Visual or motor difficulties are recorded: review whether time-pressured activities are appropriate.');
  /* synthesis per domain */
  const covered = d => (M && M.level !== 'A' && Object.values(MOCA_LINKS).some(l => l.domains.includes(d))) || (C && Object.values(CANTAB_LINKS).some(l => l.domains.includes(d)));
  for (const [d] of DOMAINS) {
    const D = doms[d];
    const mr = D.evidence.filter(e => e.source === 'MoCA').map(e => e.reading), cr = D.evidence.filter(e => e.source === 'CANTAB').map(e => e.reading);
    const mo = mr.length ? (mr.includes('concern') ? 'concern' : 'preserved') : null;
    const ca = cr.length ? pick(cr, ['concern', 'strength', 'preserved', 'uncertain', 'pending']) : null;
    const caU = ca === 'uncertain' || ca === 'pending' ? null : ca;
    let st, expl;
    if (mo === 'concern' && caU === 'concern') { st = 'concordant_concern'; expl = 'Both MoCA and CANTAB point to this domain (case 1).'; }
    else if (mo === 'concern' && (caU === 'preserved' || caU === 'strength')) { st = 'discordant'; expl = 'MoCA section below maximum, but the related CANTAB measure is ' + (caU === 'strength' ? 'above average' : 'average') + ' (case 2). The tests are built differently and are not interchangeable; please review.'; }
    else if (caU === 'concern' && mo === 'preserved') { st = 'discordant'; expl = 'CANTAB measure in a concern class, but the related MoCA section(s) were at maximum (case 3). Please review.'; }
    else if (mo === 'preserved' && (caU === 'preserved' || caU === 'strength')) { st = caU === 'strength' ? 'relative_strength' : 'no_current_concern'; expl = 'Both sources relatively preserved (case 4): maintenance activities.'; }
    else if (mo === 'concern') { st = 'moca_concern'; expl = 'MoCA section below maximum; no related CANTAB measure (case 5). A section score is a review candidate, not an established impairment.'; }
    else if (caU === 'concern') { st = 'cantab_concern'; expl = 'CANTAB report classification in a concern class; no related MoCA information (case 5).'; }
    else if (caU === 'strength') { st = 'relative_strength'; expl = 'CANTAB above average; one source only (case 5).'; }
    else if (mo === 'preserved' || caU === 'preserved') { st = 'no_current_concern'; expl = 'One source available, relatively preserved (case 5).'; }
    else if (ca === 'uncertain' || ca === 'pending') { st = 'insufficient'; expl = 'Available evidence is uncertain or unconfirmed.'; }
    else if (covered(d) || D.missing.length) { st = 'insufficient'; expl = 'The assessment given covers this domain but the result is missing or partial.'; }
    else { st = 'not_assessed'; expl = 'Neither assessment covers this domain (case 6): use functional goals, clinical review or general maintenance.'; }
    /* clinician and functional information */
    if ((clinical.priorities || []).includes(d)) { D.clinicianPriority = true; if (!/concern/.test(st)) { D.underlying = st; st = 'clinician_concern'; expl = 'The clinician recorded this as a priority. ' + expl; } }
    if (d === 'functional_cognition') {
      if (['some_help', 'substantial_help', 'dependent'].includes(clinical.independence)) D.functionalConcerns.push('Needs help with daily activities');
      (clinical.goals || []).forEach(g => D.functionalConcerns.push('Goal: ' + g));
      if (D.functionalConcerns.length && (st === 'not_assessed' || st === 'insufficient')) { st = 'functional_concern'; expl = 'Functional needs or goals recorded.'; }
    }
    if (st === 'discordant') flags.push(`${D.label}: ${expl}`);
    D.status = st; D.statusLabel = STATUSES[st]; D.explanation = expl;
    D.evidenceQuality = D.evidence.length ? (D.evidence.some(e => e.quality === 'low') ? 'includes low-reliability results' : D.evidence.length > 1 && new Set(D.evidence.map(e => e.source)).size > 1 ? 'two independent sources' : 'single source') : 'none';
    if (st === 'relative_strength' || st === 'no_current_concern') D.strengths.push(D.label + ' relatively preserved');
    D.suggestedActivities = [...new Set([...D.evidence.filter(e => e.reading === 'concern').flatMap(e => e.activities), ...DOMAIN_ACTIVITIES[d].slice(0, 3)])];
  }
  return { algorithmVersion: PROFILE_ALGORITHM, ts: now, basedOn: { moca: moca ? { id: moca.id, date: M.date, level: M.level, total: M.totalForContext && M.totalForContext.value } : null, cantab: cantab ? { id: cantab.id, date: C.date } : null },
    domains: doms, hypotheses: hypotheses(doms, M, clinical), flags, prompts, notes };
}

/* §16 strength-based hypotheses: provisional exercise-selection ideas with their reasons */
export function hypotheses(doms, M, clinical) {
  const st = d => doms[d].status, concern = d => /concern|discordant/.test(st(d)) && st(d) !== 'functional_concern', ok = d => ['relative_strength', 'no_current_concern'].includes(st(d)) || (doms[d].underlying && ['relative_strength', 'no_current_concern'].includes(doms[d].underlying));
  const H = [];
  if (concern('episodic_memory') && ok('executive_function')) H.push({ id: 'organised_learning', text: 'Use structured organisation, categorisation and association during memory learning.', reason: 'Episodic memory is a review priority while executive function appears relatively preserved.' });
  if (concern('language') && ok('visuospatial')) H.push({ id: 'picture_supported', text: 'Use picture-supported learning.', reason: 'Language/retrieval is a review priority while visuospatial ability appears relatively preserved.' });
  if (concern('processing_speed') && (ok('attention') || (M && M.mis && M.mis.components && M.mis.components.category + M.mis.components.multipleChoice > 0))) H.push({ id: 'untimed_recognition', text: 'Begin with untimed recognition and gradual presentation times.', reason: 'Processing speed is a review priority while recognition or attention appears relatively preserved.' });
  if (['limited', 'none'].includes(clinical.literacy)) H.push({ id: 'picture_spoken', text: 'Prioritise picture-based and spoken activities; avoid reading-dependent tasks.', reason: 'Limited literacy recorded.' });
  if (['some_help', 'substantial_help', 'dependent'].includes(clinical.independence) || clinical.supportedOnly) H.push({ id: 'supported_everyday', text: 'Prioritise supported everyday activities and compensatory strategies.', reason: 'Reduced functional independence recorded.' });
  if (M && M.mis && M.mis.value != null && M.mis.components) { const c = M.mis.components; if (c.category + c.multipleChoice > 0 && c.independent < 3) H.push({ id: 'cue_supported', text: 'Cues help recall: use category cues and spaced retrieval.', reason: `MIS components: ${c.independent} free, ${c.category} category-cued, ${c.multipleChoice} multiple-choice.` }); else if (c.independent + c.category + c.multipleChoice <= 2) H.push({ id: 'errorless', text: 'Prefer errorless learning, spaced retrieval with early success, and external memory aids.', reason: 'Few words recalled even with cues (MIS components).' }); }
  return H;
}
