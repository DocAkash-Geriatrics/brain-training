/* Longitudinal programme (spec §19–§22, §31). Version 'prog-1.0'. All values are provisional, editable templates that a
   clinician approves; nothing is assigned from a MoCA total, CANTAB percentile or diagnosis alone.
   Calendar progression NEVER makes activities harder or sessions longer: phases change only the emphasis of content. */
export const PROGRAMME_VERSION = 'prog-1.0';
export const PLANNED_WEEKS = 24;
/* §20 starting duration templates (minutes) */
export const TEMPLATES = {
  scd: { label: 'Subjective cognitive impairment / decline', initial: [10, 15], target: [20, 20], ceiling: 30 },
  mci: { label: 'Mild cognitive impairment', initial: [10, 10], target: [15, 20], ceiling: 25 },
  mild_dementia: { label: 'Mild dementia', initial: [5, 10], target: [10, 15], ceiling: 20 },
  greater_support: { label: 'Greater support requirements', initial: [5, 5], target: [5, 10], ceiling: 15, supervision: true },
  wellness: { label: 'Generic wellness (future pathway)', initial: [15, 15], target: [20, 20], ceiling: 30 }
};
/* a SUGGESTION for the clinician to confirm (uses function and support needs, not scores) */
export function suggestTemplate(clinical = {}) {
  if (clinical.supportedOnly || ['substantial_help', 'dependent'].includes(clinical.independence) || clinical.supervision === 'direct') return 'greater_support';
  if (clinical.category === 'major_ncd') return clinical.severity === 'mild' ? 'mild_dementia' : 'greater_support';
  if (clinical.category === 'scd') return 'scd';
  return 'mci';
}
/* §22 day types (configurable) */
export const DAY_TYPES = { light: { label: 'Light day', range: [5, 10] }, standard: { label: 'Standard day', range: [15, 20] }, extended: { label: 'Extended day', range: [20, 25] } };
/* §21 phases */
export const PHASES = [
  { key: 'familiarisation', from: 1, to: 2, label: 'Familiarisation', aims: ['Accessibility calibration', 'Guided demonstrations', 'Establish comprehension', 'Identify assistance needs', 'Find a comfortable starting duration', 'Familiar activities'] },
  { key: 'foundation', from: 3, to: 4, label: 'Foundation', aims: ['Predictable routine', 'Introduce approved cognitive priorities', 'Reinforce success', 'Identify barriers'] },
  { key: 'targeted', from: 5, to: 8, label: 'Targeted training', aims: ['More exposure to primary priorities', 'Supporting strategies', 'Functional activities maintained'] },
  { key: 'adaptive', from: 9, to: 12, label: 'Adaptive training', aims: ['Gradual difficulty changes', 'Review tolerance', 'Additional activities when appropriate', 'Interim clinician review'] },
  { key: 'consolidation', from: 13, to: 18, label: 'Consolidation', aims: ['Reinforce strategies', 'Variety', 'Continue targeted exercises', 'Review assistance needs'] },
  { key: 'functional_integration', from: 19, to: 24, label: 'Functional integration', aims: ['Everyday applications', 'Compensatory strategies', 'Review functional goals', 'Prepare for reassessment'] },
  { key: 'maintenance', from: 25, to: Infinity, label: 'Maintenance', aims: ['Individualised activities', 'Sustainable schedule', 'Clinician-directed reassessment', 'Longitudinal data preserved'] }
];
export const phaseOf = week => PHASES.find(p => week >= p.from && week <= p.to) || PHASES[PHASES.length - 1];
/* phase content emphasis: adjusts the budget mix only (never minutes or difficulty). Familiarisation uses familiar and
   supported activities where available; functional integration shifts 10 points from maintenance to functional. */
export function phaseBudget(phaseKey, budget) {
  const b = Object.assign({}, budget);
  if (phaseKey === 'foundation') { const half = Math.round((b.primary || 0) / 2); b.primary -= half; b.maintenance = (b.maintenance || 0) + half; }
  if (phaseKey === 'functional_integration') { const k = Math.min(10, b.maintenance || 0); b.maintenance -= k; b.functional = (b.functional || 0) + k; }
  return b;
}
export function phaseActivities(phaseKey, activities, catalogue) {
  if (phaseKey !== 'familiarisation') return activities;
  const fam = activities.filter(a => catalogue[a.id] && (catalogue[a.id].familiar || catalogue[a.id].supported));
  return fam.length ? fam : activities;
}

/* ---------- local calendar ---------- */
export const parseLocal = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export const isoLocal = dt => dt.getFullYear() + '-' + String(dt.getMonth() + 1).padStart(2, '0') + '-' + String(dt.getDate()).padStart(2, '0');
export const addDays = (iso, n) => { const d = parseLocal(iso); d.setDate(d.getDate() + n); return isoLocal(d); };
export const dayIndex = iso => (parseLocal(iso).getDay() + 6) % 7;            // Monday = 0
export const daysBetween = (a, b) => Math.round((parseLocal(b) - parseLocal(a)) / 864e5);   // DST-safe for whole days
/* programme week, 1-based; week 1 starts on the start date (not on a Monday) */
export const programmeWeek = (startIso, iso) => Math.floor(daysBetween(startIso, iso) / 7) + 1;

/* default schedule configuration (§19) */
export function defaultConfig({ startDate, template = 'mci', daysPerWeek = 6, minutes = null, clinical = {} }) {
  const T = TEMPLATES[template];
  return { version: PROGRAMME_VERSION, startDate, template, daysPerWeek, preferredDays: [0, 1, 2, 3, 4, 5].slice(0, daysPerWeek), seventhDay: daysPerWeek === 6 ? 'optional_light' : 'rest',
    minutes: minutes ?? T.initial[0], floor: Math.min(5, T.initial[0]), ceiling: T.ceiling, target: T.target, sessionsPerDay: 1, dayType: 'standard',
    adaptation: { stepMin: 2, stepMax: 5, clinicianReviewAbove: 5, maxAboveInitialWithoutReview: 10, minWeeksBetweenIncreases: 2, requireAgreement: true },
    supervision: !!T.supervision || ['present', 'direct'].includes(clinical.supervision), plannedWeeks: PLANNED_WEEKS,
    maintenance: { daysPerWeek: Math.min(daysPerWeek, 5), minutes: null }, reviewWeeks: [2, 6, 12, 18, 24], maintenanceReviewEveryWeeks: 12 };
}
export function validateConfig(c) {
  const e = [];
  if (!(c.daysPerWeek >= 3 && c.daysPerWeek <= 7)) e.push('Scheduled days per week must be 3–7');
  if (!c.startDate || !/^\d{4}-\d{2}-\d{2}$/.test(c.startDate)) e.push('Programme start date is required');
  if (!(c.minutes >= 3 && c.minutes <= 60)) e.push('Daily minutes must be 3–60');
  if (c.minutes > c.ceiling) e.push('Daily minutes exceed the approved ceiling');
  if (c.floor > c.minutes) e.push('Minimum minutes exceed the daily minutes');
  if ((c.preferredDays || []).length !== c.daysPerWeek) e.push('Choose exactly as many training days as days per week');
  if (![1, 2, 3, 4].includes(c.sessionsPerDay)) e.push('Sessions per day must be 1–4');
  return e;
}
/* pauses: [{from, to (inclusive, ISO), reason}] approved by the clinician */
export const isPaused = (iso, pauses = []) => pauses.some(p => iso >= p.from && (!p.to || iso <= p.to));
/* the plan for one local date. minutes = the duration engine's current prescribed minutes (passed in) */
export function dayPlan(config, iso, { pauses = [], minutes = config.minutes, discontinuedOn = null } = {}) {
  if (iso < config.startDate) return { date: iso, before: true, scheduled: false, minutes: 0 };
  const week = programmeWeek(config.startDate, iso), phase = phaseOf(week), maint = week > config.plannedWeeks;
  if (discontinuedOn && iso >= discontinuedOn) return { date: iso, week, phase: phase.key, scheduled: false, minutes: 0, discontinued: true };
  const di = dayIndex(iso), days = maint && config.maintenance ? (config.preferredDays || []).slice(0, config.maintenance.daysPerWeek) : config.preferredDays;
  const scheduled = days.includes(di);
  const paused = isPaused(iso, pauses);
  const m = maint && config.maintenance && config.maintenance.minutes ? config.maintenance.minutes : minutes;
  const dayType = !scheduled ? (config.seventhDay === 'optional_light' && !maint ? 'optional_light' : 'rest') : config.dayType || 'standard';
  return { date: iso, week, phase: phase.key, maintenance: maint, scheduled: scheduled && !paused, paused: scheduled && paused, dayType, minutes: scheduled && !paused ? Math.min(m, config.ceiling) : 0, sessionsPerDay: config.sessionsPerDay };
}
/* §31 checkpoints */
export function checkpoints(config) {
  const out = [{ key: 'baseline', week: 0, date: config.startDate, items: ['Clinical profile', 'Available cognitive assessment', 'Functional assessment', 'Accessibility', 'Programme approval'] }];
  const items = { 2: ['Familiarisation', 'Comprehension', 'Technical difficulties', 'Tolerance'], 6: ['Adherence', 'Difficulty', 'Exercise duration', 'Participant and caregiver feedback'], 12: ['Interim clinical review', 'Functional goals', 'Optional repeat cognitive assessment', 'Programme revision'], 18: ['Engagement', 'Assistance requirements', 'Fatigue', 'Functional progress'], 24: ['Formal programme review', 'Repeat cognitive assessment where available', 'Functional reassessment', 'Participant and caregiver satisfaction', 'Maintenance planning'] };
  for (const w of config.reviewWeeks) out.push({ key: 'week' + w, week: w, date: addDays(config.startDate, w * 7 - 1), items: items[w] || ['Review'] });
  for (let w = config.plannedWeeks + config.maintenanceReviewEveryWeeks; w <= config.plannedWeeks + 5 * config.maintenanceReviewEveryWeeks; w += config.maintenanceReviewEveryWeeks) out.push({ key: 'maintenance' + w, week: w, date: addDays(config.startDate, w * 7 - 1), items: ['Maintenance review'] });
  return out;
}
