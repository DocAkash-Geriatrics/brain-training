/* Clinician review notifications (spec §32). Version 'flags-1.0'. Workflow prompts only: they never diagnose cognitive
   decline, delirium, disease progression or treatment failure, and they are never shown to participants.
   Thresholds are configurable provisional parameters. */
import { summarise } from './adherence.js';
import { addDays } from './programme.js';
export const FLAGS_VERSION = 'flags-1.1';
export const FLAG_RULES = { comprehensionFailures: 3, assistanceRequests: 5, fatigueDays: 3, earlyStops: 3, engagementLow: 40, engagementDrop: 30, minObservedDays: 4, approvalValidityWeeks: 26, windowDays: 14 };
const last = (iso, n) => Array.from({ length: n }, (_, i) => addDays(iso, -i));
export function reviewFlags({ today, programmeStart = null, events = [], days = {}, profile = null, resolutions = null, assessments = [], approvals = [], checkpoints = [], scheduleStatus = 'OK', rules = FLAG_RULES }) {
  const F = [], add = (code, message, extra = {}) => F.push(Object.assign({ code, message, date: today, version: FLAGS_VERSION }, extra));
  const win = new Set(last(today, rules.windowDays)), inWin = e => win.has(e.localDate);
  const unconf = events.filter(e => e.type === 'comprehension_status' && inWin(e) && e.status === 'unconfirmed').length;
  if (unconf >= rules.comprehensionFailures) add('comprehension', `Comprehension was not confirmed in ${unconf} activities in the last ${rules.windowDays} days.`);
  const help = events.filter(e => inWin(e) && (e.type === 'help_opened' || (e.type === 'struggle_offer' && e.choice !== 'go') || e.type === 'help_easier_requested')).length;
  if (help >= rules.assistanceRequests) add('assistance', `${help} requests for help or easier activities in the last ${rules.windowDays} days.`);
  /* recent tolerance windows include today so far; retrospective engagement uses COMPLETED days only (see below) */
  const w7 = last(today, 7), s7 = summarise(days, w7);
  if (s7.fatigueDays >= rules.fatigueDays) add('fatigue', `Fatigue reported on ${s7.fatigueDays} of the last 7 days.`);
  if (s7.earlyStops >= rules.earlyStops) add('early_stops', `${s7.earlyStops} early stops in the last 7 days.`);
  const [w1, w2] = engagementWindows(days, today, { programmeStart, minObservedDays: rules.minObservedDays });
  if (w1.evaluable && w2.evaluable) {
    if (w1.adherence < rules.engagementLow && w2.adherence < rules.engagementLow) add('engagement_low', `Prescribed adherence below ${rules.engagementLow} % in two consecutive completed weeks (${w1.from}–${w1.to}: ${w1.adherence} %; ${w2.from}–${w2.to}: ${w2.adherence} %).`, { windows: [w1, w2] });
    else if (w1.adherence - w2.adherence >= rules.engagementDrop) add('engagement_drop', `Prescribed adherence fell from ${w1.adherence} % (${w1.from}–${w1.to}) to ${w2.adherence} % (${w2.from}–${w2.to}).`, { windows: [w1, w2] });
  }
  if (profile) for (const [d, D] of Object.entries(profile.domains)) if (D.status === 'discordant' && !(resolutions && resolutions.domains && resolutions.domains[d] && resolutions.domains[d].interpretation)) add('discrepancy', `${D.label}: assessment findings disagree and no clinician interpretation is recorded.`, { domain: d });
  for (const x of assessments) if (x.data.type === 'cantab') for (const [k, m] of Object.entries(x.data.result.measures)) if (m.percentile && m.percentile.status === 'unreliable') add('unreliable', `CANTAB ${x.data.date} ${m.label}: result marked as potentially unreliable.`);
  const ap = approvals[approvals.length - 1];
  if (!ap) add('approval_missing', 'No clinician approval recorded.');
  else if ((Date.parse(today) - ap.ts) / 864e5 > rules.approvalValidityWeeks * 7) add('approval_expired', `Programme approval is older than ${rules.approvalValidityWeeks} weeks.`);
  for (const cp of checkpoints) if (cp.date <= today && !cp.done && cp.key !== 'baseline') add('review_due', `Review due: ${cp.key} (${cp.date}) — ${cp.items.join(', ')}.`, { checkpoint: cp.key });
  if (scheduleStatus === 'NO_ELIGIBLE_ACTIVITY') add('no_eligible', 'No eligible activity is available in the approved plan.');
  return F;
}

/* Two COMPLETED seven-day observation periods ending yesterday (the reference date `today` is excluded because it is
   incomplete). A window is evaluated only when it lies entirely within the programme and contains at least
   `minObservedDays` prescribed (scheduled, not paused) training days; otherwise it is reported as not evaluable
   (onboarding, pauses or no prescriptions). The threshold is strict: adherence < 40 % flags; exactly 40 % does not. */
export function engagementWindows(days, today, { programmeStart = null, minObservedDays = FLAG_RULES.minObservedDays } = {}) {
  return [[-14, -8], [-7, -1]].map(([a, b]) => {
    const from = addDays(today, a), to = addDays(today, b), dates = Array.from({ length: 7 }, (_, i) => addDays(from, i));
    const s = summarise(days, dates);
    const reason = programmeStart && from < programmeStart ? 'window starts before the programme (onboarding)' : s.scheduledDays < minObservedDays ? `only ${s.scheduledDays} prescribed training day(s)` : null;
    return { from, to, adherence: typeof s.weeklyAdherence === 'number' ? s.weeklyAdherence : null, scheduledDays: s.scheduledDays, pausedDays: s.pausedDays, evaluable: !reason && typeof s.weeklyAdherence === 'number', reason };
  });
}
