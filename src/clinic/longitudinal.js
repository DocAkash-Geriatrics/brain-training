/* Longitudinal programme parts of the clinician dashboard (spec §19–§22, §25, §28, §30–§34). Version 10.4.
   Schedule configuration and pauses (versioned), duration decisions needing clinician review, adherence and tolerance
   with eight separate charts, follow-up checkpoints, functional goals, review flags, reports and research exports.
   Game performance is shown as raw values per activity and is never combined into a cognitive score, and never
   presented as change in independently assessed cognition. */
import { h, clear } from '../core/dom.js';
import { btn, card } from '../ui/components.js';
import * as cs from '../clinical/clinic-store.js';
import * as sync from '../core/sync.js';
import { backendMode } from '../core/config.js';
import { seedSynthetic } from '../dev/seed-clinic.js';
import { SYNTHETIC_PATIENTS } from '../dev/synthetic-patients.js';
import { simulate } from '../dev/simulate.js';
import { field, text, num, date, select, checkbox, errorList } from './forms.js';
import { TEMPLATES, DAY_TYPES, PROGRAMME_VERSION, defaultConfig, validateConfig, suggestTemplate, checkpoints, programmeWeek, phaseOf, addDays, isoLocal, dayPlan } from '../clinical/programme.js';
import { dayRecords, summarise, ADHERENCE_VERSION } from '../clinical/adherence.js';
import { DURATION_VERSION } from '../clinical/duration.js';
import { weekUnder, segmentOn, plannedDay, LEDGER_VERSION } from '../clinical/ledger.js';
import { allocationMonitor, DEFAULT_ALLOCATION, WEEKLY_VERSION } from '../clinical/weekly.js';
import { reviewFlags, FLAGS_VERSION } from '../clinical/flags.js';
import { ACTIVITY, DOMAIN_LABEL } from '../clinical/catalogue.js';
import { byId } from '../games/registry.js';
import * as X from './extensions.js';
import * as C from './clinician.js';

/* reference date: the participant-local calendar date of "today". In development it can be fixed (Programme settings),
   so synthetic regression results never depend on the computer's date. */
export const clinicToday = () => cs.setting('dev:referenceDate', null) || isoLocal(new Date());
const todayIso = clinicToday;
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const plainClinical = pr => pr ? Object.assign({}, pr.data) : {};
export const schedule = pid => cs.latest(pid, 'schedules');
const activePauses = pid => cs.list(pid, 'pauses').filter(p => !cs.list(pid, 'pauses').some(q => q.supersedes === p.id)).map(p => p.data).filter(p => !p.cancelled);
const approvedDuration = pid => { const d = cs.latest(pid, 'durationTransitions', r => r.data.clinicianApproved && r.data.applied); const s = schedule(pid); return d && s && d.ts > s.ts ? d.data.to : null; };

/* ---------- hooks used by extensions.js ---------- */
export function afterPlanSave(W) {
  if (schedule(W.pid)) return;
  const clinical = W.clinical || plainClinical(cs.latest(W.pid, 'profiles')), template = suggestTemplate(clinical);
  const days = (W.dayMinutes || []).filter(m => m > 0).length || 6;
  const cfg = defaultConfig({ startDate: todayIso(), template, daysPerWeek: Math.min(7, Math.max(3, days)), clinical });
  cs.append(W.pid, 'schedules', 'schedule', { state: 'proposed', config: cfg, reason: `starting template "${TEMPLATES[template].label}" suggested from category, function and support needs; awaiting clinician confirmation` }, { algorithmVersion: PROGRAMME_VERSION });
}
export function deviceExtras(pid) {
  const s = schedule(pid); if (!s) return {};
  const tl = timelineFor(pid);
  const c = s.data.config, minutes = approvedDuration(pid) ?? c.minutes;
  return { schedule: { daysPerWeek: c.daysPerWeek, minutesPerSession: minutes },
    programme: { config: c, minutes, scheduleVersion: s.version, scheduleId: s.id, pauses: activePauses(pid), discontinuedOn: tl ? tl.discontinuedOn : null, timeline: tl } };
}
/* the versioned programme timeline (ledger input): every approved programme version and schedule version with the date
   from which it applies; clinician duration approvals with their effective dates; pauses with the date they were recorded */
const actsOf = prog => prog.data.plan.activities.filter(a => a.eligible).map(a => ({ id: a.id, game: a.game, mode: a.mode, category: a.category, domains: a.domains, timed: a.timed, eligible: true, repeat: !!(prog.data.plan.prefs.repeatActivities || []).includes(a.id) }));
const schedFrom = s => s.data.effectiveFrom || (s.version === 1 ? s.data.config.startDate : isoLocal(new Date(s.ts)));
export function timelineFor(pid) {
  const scheds = cs.list(pid, 'schedules'), progs = cs.list(pid, 'programmes').filter(p => p.data.state === 'approved');
  if (!scheds.length || !progs.length) return null;
  const startDate = scheds[scheds.length - 1].data.config.startDate;
  const progFrom = p => p.data.effectiveFrom || isoLocal(new Date(p.data.approvedAt || p.ts));
  const clamp = d => (d < startDate ? startDate : d);
  const points = [...new Set([startDate, ...scheds.map(x => clamp(schedFrom(x))), ...progs.map(x => clamp(progFrom(x)))])].sort();
  const latestBy = (list, from, pt) => { let r = null; for (const x of list) if (clamp(from(x)) <= pt) r = x; return r || list[0]; };
  const segments = [];
  for (const pt of points) {
    const sc = latestBy(scheds, schedFrom, pt), pr = latestBy(progs, progFrom, pt), last = segments[segments.length - 1];
    if (last && last.scheduleVersion === sc.version && last.programmeVersion === pr.version) continue;
    segments.push({ from: pt, programmeVersion: pr.version, scheduleVersion: sc.version, config: sc.data.config, activities: actsOf(pr), allocation: pr.data.plan.prefs.budget || DEFAULT_ALLOCATION, minutes: sc.data.config.minutes, source: `programme v${pr.version} / schedule v${sc.version}` });
  }
  const durations = cs.list(pid, 'durationTransitions').filter(t => t.data.applied && t.data.clinicianApproved).map(t => ({ from: t.data.effectiveFrom || addDays(isoLocal(new Date(t.ts)), 1), minutes: t.data.to, scheduleVersion: t.data.scheduleVersion ?? null, source: 'clinician' }));
  const disc = cs.latest(pid, 'discontinuations');
  return { pid, startDate, segments, durations, pauses: activePauses(pid).map(p => Object.assign({}, p)), discontinuedOn: disc ? disc.data.date || null : null };
}
async function resend(pid) { const c = cs.latest(pid, 'codes'); if (c) await X.issueCode(pid, C.KEY()); }

/* ---------- device data (mock backend) or deterministic simulation for synthetic patients ---------- */
const cache = new Map();
function syntheticEvents(pid) {
  const sid = cs.setting('synthetic:' + pid, null), s = schedule(pid); if (!sid || !s) return null;
  const key = pid + s.id + todayIso() + cs.list(pid, 'pauses').length;
  if (!cache.has(key)) { const sp = SYNTHETIC_PATIENTS.find(p => p.id === sid); const r = sp ? simulate(sp, { start: s.data.config.startDate, weeks: 60, config: s.data.config, untilDate: addDays(todayIso(), -1), pauses: activePauses(pid) }) : null; cache.set(key, r ? r.events : []); simTimelines.set(pid, r ? r.timeline : null); }
  return cache.get(key);
}
const simTimelines = new Map();
/* the timeline the participant's ledger was built from (synthetic simulations carry their own) */
export const ledgerTimeline = pid => (cs.setting('synthetic:' + pid, null) && simTimelines.get(pid)) || timelineFor(pid);
export async function participantEvents(pid) {
  const se = syntheticEvents(pid); if (se) return { events: se, source: 'synthetic simulation (deterministic, not stored)' };
  const code = cs.latest(pid, 'codes'); if (!code) return { events: [], source: 'no access code issued' };
  try {
    const r = await sync.clinicLoad(C.KEY()); if (!r || !r.ok) return { events: [], source: 'device data unavailable' };
    const ids = new Set((r.participants || []).filter(p => p.code === code.data.code).map(p => p.id));
    return { events: (r.events || []).filter(e => ids.has(e.pid)), source: backendMode() === 'mock' ? 'development mock server' : 'clinic server' };
  } catch (e) { return { events: [], source: 'device data unavailable' }; }
}

/* ---------- derived longitudinal data ---------- */
export function longitudinal(pid, events, today = todayIso()) {
  const s = schedule(pid); if (!s) return null;
  const c = s.data.config, days = dayRecords(events), week = today >= c.startDate ? programmeWeek(c.startDate, today) : 0;
  const weeks = [];
  for (let w = 1; w <= Math.max(0, week); w++) { const dates = Array.from({ length: 7 }, (_, i) => addDays(c.startDate, (w - 1) * 7 + i)).filter(d => d <= today); weeks.push(Object.assign({ week: w, from: dates[0], phase: phaseOf(w).label }, summarise(days, dates))); }
  const allDates = Object.keys(days).filter(d => d >= c.startDate && d <= today);
  const cumulative = summarise(days, allDates);
  /* domain exposure (prescribed minutes by primary domain), per-session performance and difficulty, assistance */
  const ends = events.filter(e => e.type === 'session_end' && e.pathway === 'prescribed');
  const domain = {}; for (const e of ends) { const a = ACTIVITY[e.game + ':' + e.mode]; const m = ((e.time && (e.time.activeMs || 0) + (e.time.guidedMs || 0)) || 0) / 6e4; if (a) domain[a.primary] = (domain[a.primary] || 0) + m; }
  const trialsBySid = {}; for (const e of events) if (e.type === 'trial' && e.scored && e.correct != null) { const t = trialsBySid[e.sid] || (trialsBySid[e.sid] = { n: 0, c: 0 }); t.n++; if (e.correct) t.c++; }
  for (const e of events) if (e.type === 'session_summary' && e.derived && e.derived.simulated) trialsBySid[e.sid] = { n: e.derived.scoredTrials, c: e.derived.correct };
  const perf = {}, level = {};
  for (const e of events) {
    if (e.type !== 'session_start' || e.pathway !== 'prescribed') continue;
    const id = e.game + ':' + e.mode, w = programmeWeek(c.startDate, e.localDate);
    const li = e.levelIndex ?? (() => { const g = byId(e.game), m = g && g.modes.find(x => x.id === e.mode); return m ? m.steps.findIndex(st => st.id === e.level) : null; })();
    (level[id] = level[id] || []).push({ week: w, date: e.localDate, level: li });
    const t = trialsBySid[e.sid]; if (t && t.n) { const p = perf[id] = perf[id] || {}; const x = p[w] = p[w] || { n: 0, c: 0 }; x.n += t.n; x.c += t.c; }
  }
  const durations = events.filter(e => e.type === 'duration_review');
  const prescriptions = events.filter(e => e.type === 'prescription');
  return { config: c, schedule: s, week, phase: phaseOf(Math.max(1, week)), days, weeks, cumulative, domain, perf, level, durations, prescriptions,
    currentMinutes: (durations.filter(d => d.applied).slice(-1)[0] || {}).to ?? approvedDuration(pid) ?? c.minutes };
}
export function flagsFor(pid, events, lg) {
  const res = cs.latest(pid, 'resolutions'), prof = cs.latest(pid, 'cognitiveProfiles'), apps = cs.list(pid, 'approvals').map(a => ({ ts: a.ts }));
  const reviews = new Set(cs.list(pid, 'reviews').map(r => r.data.checkpoint));
  const st = cs.latest(pid, 'status'), sch = !X.approvedProgramme(pid) && st && /NO_ELIGIBLE/.test(st.data.reason || '') ? 'NO_ELIGIBLE_ACTIVITY' : 'OK';
  const cps = lg ? checkpoints(lg.config).map(c => Object.assign({}, c, { done: reviews.has(c.key) })).filter(c => c.date >= addDays(todayIso(), -56)) : [];
  const f = reviewFlags({ today: todayIso(), programmeStart: lg ? lg.config.startDate : null, events, days: lg ? lg.days : {}, profile: prof && prof.data, resolutions: res && res.data, assessments: cs.list(pid, 'assessments'), approvals: apps, checkpoints: cps, scheduleStatus: sch });
  if (lg && lg.schedule.data.state === 'proposed') f.push({ code: 'schedule_unconfirmed', message: 'Programme schedule (frequency and minutes) is a proposed template awaiting clinician confirmation.', version: FLAGS_VERSION });
  for (const d of (lg ? lg.durations : []).filter(d => d.clinicianReviewRequested)) if (!cs.list(pid, 'durationTransitions').some(t => t.data.eventId === d.eid)) f.push({ code: 'duration_review', message: `Week ${d.week}: duration rule ${d.rule} (${d.action}) — ${d.reasons[0]}`, eventId: d.eid, version: FLAGS_VERSION });
  return f;
}
let flagCache = null;
export function allOpenFlags() {
  if (flagCache && flagCache.day === todayIso() && Date.now() - flagCache.at < 60000) return flagCache.list;
  const out = [];
  for (const p of cs.participants()) {
    const events = syntheticEvents(p.pid) || [];   // device data of real participants is checked when their record is opened
    const lg = schedule(p.pid) ? longitudinal(p.pid, events) : null;
    for (const f of flagsFor(p.pid, events, lg)) out.push(Object.assign({ pid: p.pid, pseudonym: p.pseudonym }, f));
  }
  flagCache = { day: todayIso(), at: Date.now(), list: out };
  return out;
}

/* ---------- small SVG charts (raw values, labelled axes) ---------- */
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function bars({ labels, series, yMax = null, unit = '', title, height = 170 }) {
  const n = labels.length, W = Math.max(320, 40 + n * (series.length * 9 + 8)), H = height, top = 12, bot = 26, left = 34;
  const max = yMax || Math.max(1, ...series.flatMap(s => s.values.filter(v => typeof v === 'number')));
  const bw = (W - left - 8) / Math.max(1, n), sw = Math.max(3, (bw - 4) / series.length);
  const y = v => top + (H - top - bot) * (1 - v / max);
  let g = `<line x1="${left}" x2="${W - 4}" y1="${H - bot}" y2="${H - bot}" stroke="var(--line,#bbb)"/>` + [0, 0.5, 1].map(f => `<text x="${left - 4}" y="${y(max * f) + 4}" font-size="10" text-anchor="end" fill="var(--ink2)">${Math.round(max * f)}</text>`).join('');
  labels.forEach((l, i) => { series.forEach((s, j) => { const v = s.values[i]; if (typeof v !== 'number') { g += `<text x="${left + i * bw + j * sw + sw / 2}" y="${H - bot - 3}" font-size="8" text-anchor="middle" fill="var(--ink2)">–</text>`; return; } g += `<rect x="${left + i * bw + j * sw + 1}" y="${y(v)}" width="${sw - 1}" height="${H - bot - y(v)}" fill="${s.color}"><title>${esc(s.name)} ${esc(l)}: ${v}${unit}</title></rect>`; });
    if (n <= 30 || i % Math.ceil(n / 30) === 0) g += `<text x="${left + i * bw + bw / 2}" y="${H - bot + 12}" font-size="9" text-anchor="middle" fill="var(--ink2)">${esc(l)}</text>`; });
  const legend = series.map(s => `<span class="lg"><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join(' ');
  return h('figure', { class: 'chart' }, [h('figcaption', { html: `<strong>${esc(title)}</strong> ${legend}` }), h('div', { class: 'tablewrap', html: `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${g}</svg>` })]);
}
function hbars({ title, rows, unit = '', color }) {
  const max = Math.max(1, ...rows.map(r => r[1]));
  return h('figure', { class: 'chart' }, [h('figcaption', { html: `<strong>${esc(title)}</strong>` }), h('div', { class: 'hbars' }, rows.length ? rows.map(([l, v]) => h('div', { class: 'hb' }, [h('span', { class: 'hbl', text: l }), h('span', { class: 'hbt' }, [h('i', { style: { width: (100 * v / max) + '%', background: color } })]), h('span', { class: 'hbv', text: v + unit })])) : [h('p', { class: 'note', text: 'No prescribed sessions yet.' })])]);
}
function lines({ xs, series, yMax, yMin = 0, title, unit = '', yLabels = null }) {
  const W = Math.max(320, 40 + xs.length * 14), H = 170, top = 12, bot = 26, left = 40, n = xs.length;
  const x = i => left + (W - left - 10) * (n <= 1 ? 0.5 : i / (n - 1)), y = v => top + (H - top - bot) * (1 - (v - yMin) / Math.max(1e-9, yMax - yMin));
  let g = `<line x1="${left}" x2="${W - 4}" y1="${H - bot}" y2="${H - bot}" stroke="var(--line,#bbb)"/>`;
  const ticks = yLabels || [yMin, (yMin + yMax) / 2, yMax].map(v => [v, Math.round(v) + unit]);
  g += ticks.map(([v, l]) => `<text x="${left - 4}" y="${y(v) + 4}" font-size="10" text-anchor="end" fill="var(--ink2)">${esc(l)}</text>`).join('');
  series.forEach(s => { let d = '', pen = false; s.values.forEach((v, i) => { if (v == null) { pen = false; return; } d += (pen ? 'L' : 'M') + x(i).toFixed(1) + ' ' + y(v).toFixed(1); pen = true; g += `<circle cx="${x(i)}" cy="${y(v)}" r="2.4" fill="${s.color}"><title>${esc(s.name)} ${esc(xs[i])}: ${v}${unit}</title></circle>`; }); g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="1.8"/>`; });
  xs.forEach((l, i) => { if (n <= 26 || i % Math.ceil(n / 26) === 0) g += `<text x="${x(i)}" y="${H - bot + 12}" font-size="9" text-anchor="middle" fill="var(--ink2)">${esc(l)}</text>`; });
  const legend = series.map(s => `<span class="lg"><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join(' ');
  return h('figure', { class: 'chart' }, [h('figcaption', { html: `<strong>${esc(title)}</strong> ${legend}` }), h('div', { class: 'tablewrap', html: `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}">${g}</svg>` })]);
}
const COL = ['#1F6F68', '#D27A45', '#5B6CB2', '#8A9A3B', '#A2577F', '#3F9E7E', '#B08A2E', '#666'];
const pct = v => typeof v === 'number' ? v + ' %' : 'N/A';
const kv = rows => h('dl', { class: 'kv' }, rows.flatMap(([k, v]) => [h('dt', { text: k }), h('dd', { text: v == null || v === '' ? '—' : String(v) })]));

/* ---------- adherence and tolerance tab (§28, §30) ---------- */
export function adherenceTab(body, pid) {
  const s = schedule(pid);
  if (!s) { body.append(h('p', { text: 'No programme schedule yet. Approve a programme first; a schedule is proposed from the starting-duration templates for you to confirm.' })); return; }
  const box = h('div', null, [h('p', { class: 'note', text: 'Loading device data…' })]); body.append(box);
  participantEvents(pid).then(({ events, source }) => { clear(box); renderAdherence(box, pid, events, source); });
}
function renderAdherence(box, pid, events, source) {
  const lg = longitudinal(pid, events), c = lg.config, prof = cs.latest(pid, 'profiles'), res = cs.latest(pid, 'resolutions');
  const as = cs.list(pid, 'assessments'), pri = res ? Object.entries(res.data.domains || {}).filter(([, d]) => ['primary', 'secondary'].includes(d.priority)).map(([d, x]) => `${DOMAIN_LABEL[d] || d} (${x.priority})`).join(', ') : '';
  box.append(h('p', { class: 'small note', text: `Data source: ${source}. ${events.length} device events. Adherence ${ADHERENCE_VERSION}, duration ${DURATION_VERSION}, programme ${PROGRAMME_VERSION}.` }),
    card([h('h3', { text: 'Programme summary' }), kv([
      ['Programme start date', c.startDate], ['Current programme week', lg.week > c.plannedWeeks ? `${lg.week} (maintenance)` : `${lg.week} of ${c.plannedWeeks} — ${lg.phase.label}`],
      ['Assessment pathway', prof ? prof.data.pathway : ''], ['Latest assessment date', as.length ? as.map(a => a.data.date).sort().pop() : ''],
      ['Baseline and follow-up assessments', as.map(a => `${a.data.type.toUpperCase()} ${a.data.date}`).join('; ')],
      ['Clinician-approved priorities', pri], ['Current frequency', `${c.daysPerWeek} days a week (${c.preferredDays.map(d => DAYS[d]).join(', ')}), ${c.sessionsPerDay} session(s) a day`],
      ['Current duration', `${lg.currentMinutes} minutes a day (template ${TEMPLATES[c.template].label}; ceiling ${c.ceiling})`],
      ['Programme adherence (cumulative)', pct(lg.cumulative.weeklyAdherence)], ['Cumulative prescribed / completed minutes', `${lg.cumulative.prescribedMinutes} / ${lg.cumulative.completedPrescribedMinutes}`],
      ['Optional practice (separate)', `${lg.cumulative.optionalMinutes} minutes`],
      ['Revised-plan adherence (participant same-day choices, daily caps)', pct(lg.cumulative.revisedAdherence)],
      ['Raw prescribed training (uncapped)', `${lg.cumulative.rawPrescribedMinutes} minutes — independent ${lg.cumulative.independentMinutes}, caregiver-assisted ${lg.cumulative.assistedMinutes}, guided ${lg.cumulative.guidedMinutes}`],
      ['Total engagement (prescribed + optional)', `${lg.cumulative.totalEngagementMinutes} minutes`],
      ['Scheduled days without any device data (unverified) / with device data but no prescribed training', `${lg.cumulative.unverifiedDays} / ${lg.cumulative.confirmedNonParticipationDays}`], ['Fatigue days / frustration days', `${lg.cumulative.fatigueDays} / ${lg.cumulative.frustrationDays}`],
      ['Caregiver-assisted / independent sessions', `${lg.cumulative.caregiverAssistedSessions} / ${lg.cumulative.independentSessions}`],
      ['Clinician-approved pauses', activePauses(pid).map(p => `${p.from}–${p.to || 'open'} (${p.reason})`).join('; ')],
      ['Programme modifications', `${cs.list(pid, 'programmes').length} programme version(s), ${cs.list(pid, 'schedules').length} schedule version(s), ${cs.list(pid, 'durationTransitions').length} clinician duration decision(s)`]])]));
  /* weekly table */
  const W = lg.weeks;
  box.append(card([h('h3', { text: 'Weekly adherence (prescribed training only)' }), h('p', { class: 'small note', text: 'Weekly adherence = Σ min(completed prescribed minutes, scheduled minutes) ÷ Σ scheduled minutes. N/A when nothing was scheduled (e.g. an approved pause). Optional practice is reported separately and never raises adherence.' }),
    h('div', { class: 'tablewrap' }, [h('table', { class: 'data small' }, [h('tr', null, ['Week', 'Phase', 'Scheduled days', 'Completed days', 'Prescribed min', 'Completed min', 'Adherence', 'Optional min', 'Session completion', 'Early stops', 'Fatigue days', 'Assisted', 'Paused days', 'Rest by choice'].map(x => h('th', { scope: 'col', text: x }))),
      ...W.slice().reverse().map(w => h('tr', null, [w.week, w.phase, w.scheduledDays, w.completedDays, w.prescribedMinutes, w.completedPrescribedMinutes, pct(w.weeklyAdherence), w.optionalMinutes, w.sessionCompletionPct == null ? '—' : w.sessionCompletionPct + ' %', w.earlyStops, w.fatigueDays, w.caregiverAssistedSessions, w.pausedDays, w.restByChoiceDays].map(v => h('td', { text: String(v) }))))])])]));
  /* this week's schedule and the rolling four-week allocation monitor (from the schedule ledger) */
  const tl = ledgerTimeline(pid);
  if (tl) box.append(weekScheduleCard(tl, lg.week, todayIso()), allocationCard(tl, lg.week, events));
  /* the eight charts */
  const wl = W.map(w => 'W' + w.week);
  const acts = Object.keys(lg.perf).sort(), lacts = Object.keys(lg.level).sort();
  const goals = goalTimeline(pid);
  box.append(card([h('h3', { text: 'Charts' }), h('p', { class: 'small note', text: 'Each chart shows raw values. Game performance reflects practice on these activities only; it is not a measure of cognition and is not evidence of clinical improvement. Independently assessed cognition is shown only in the follow-up tab.' }),
    h('div', { class: 'charts' }, [
      bars({ title: '1. Weekly engagement (prescribed adherence, %)', labels: wl, yMax: 100, unit: ' %', series: [{ name: 'Adherence', color: COL[0], values: W.map(w => w.weeklyAdherence) }] }),
      bars({ title: '2. Prescribed versus completed minutes', labels: wl, unit: ' min', series: [{ name: 'Prescribed', color: '#9BB8B4', values: W.map(w => w.prescribedMinutes) }, { name: 'Completed (prescribed)', color: COL[0], values: W.map(w => w.completedPrescribedMinutes) }, { name: 'Optional (separate)', color: COL[1], values: W.map(w => w.optionalMinutes) }] }),
      hbars({ title: '3. Domain-specific exercise exposure (prescribed minutes, primary domain)', rows: Object.entries(lg.domain).sort((a, b) => b[1] - a[1]).map(([d, v]) => [DOMAIN_LABEL[d] || d, Math.round(v)]), unit: ' min', color: COL[2] }),
      lines({ title: '4. Individual exercise performance (% correct of scored trials, per activity per week)', xs: wl, yMax: 100, unit: ' %', series: acts.slice(0, 8).map((a, i) => ({ name: a, color: COL[i % COL.length], values: W.map(w => { const x = lg.perf[a][w.week]; return x ? Math.round(100 * x.c / x.n) : null; }) })) }),
      lines({ title: '5. Difficulty progression (level index at session start, per activity)', xs: wl, yMax: 4, unit: '', yLabels: [[0, 'L1'], [1, 'L2'], [2, 'L3'], [3, 'L4'], [4, 'L5']], series: lacts.slice(0, 8).map((a, i) => ({ name: a, color: COL[i % COL.length], values: W.map(w => { const r = lg.level[a].filter(x => x.week === w.week); return r.length ? r[r.length - 1].level : null; }) })) }),
      bars({ title: '6. Assistance requirements (sessions per week)', labels: wl, series: [{ name: 'Caregiver-assisted', color: COL[1], values: W.map(w => w.caregiverAssistedSessions) }, { name: 'Independent', color: COL[0], values: W.map(w => w.independentSessions) }] }),
      bars({ title: '7. Fatigue and early termination', labels: wl, series: [{ name: 'Days with fatigue reported', color: COL[4], values: W.map(w => w.fatigueDays) }, { name: 'Early stops', color: COL[6], values: W.map(w => w.earlyStops) }, { name: 'Shorter-session requests', color: COL[3], values: W.map(w => w.shorterRequests) }] }),
      goals ? lines({ title: '8. Functional goal completion (0 not started · 1 partly · 2 achieved)', xs: goals.dates, yMax: 2, yLabels: [[0, 'not started'], [1, 'partly'], [2, 'achieved']], series: goals.series }) : h('p', { class: 'note', text: '8. Functional goal completion: no functional goals recorded (add them in the follow-up tab).' })
    ])]));
  /* duration decisions */
  const dr = lg.durations.slice().reverse();
  box.append(card([h('h3', { text: 'Duration decisions (rules A–H)' }), dr.length ? h('div', { class: 'tablewrap' }, [h('table', { class: 'data small' }, [h('tr', null, ['Week', 'Rule', 'Recommendation', 'From', 'Recommended', 'Applied', 'Decision', 'Reason'].map(x => h('th', { scope: 'col', text: x }))),
    ...dr.slice(0, 30).map(d => h('tr', null, [d.week, d.rule, d.action, d.from, d.recommended, d.applied ? d.to : 'no', d.decisionReason, (d.reasons || [])[0]].map(v => h('td', { text: String(v ?? '') }))))])]) : h('p', { class: 'note', text: 'No weekly duration review yet (the first review happens after week 1).' })]));
  /* current difficulty by activity */
  box.append(card([h('h3', { text: 'Current difficulty by activity (prescribed sessions)' }), h('ul', null, lacts.map(a => { const r = lg.level[a], l = r[r.length - 1]; return h('li', { text: `${a}: level L${(l.level ?? 0) + 1} (last ${l.date}; ${r.length} sessions)` }); }))]));
}
function goalTimeline(pid) {
  const recs = cs.list(pid, 'goals'); if (!recs.length) return null;
  const ids = [...new Set(recs.map(r => r.data.goalId))], dates = [...new Set(recs.map(r => isoLocal(new Date(r.ts))))].sort();
  const sc = { not_started: 0, partly: 1, achieved: 2 };
  const series = ids.map((g, i) => ({ name: (recs.find(r => r.data.goalId === g).data.text || g).slice(0, 40), color: COL[i % COL.length], values: dates.map(d => { const r = recs.filter(x => x.data.goalId === g && isoLocal(new Date(x.ts)) <= d).pop(); return r ? sc[r.data.status] ?? null : null; }) }));
  return { dates, series };
}

/* ---------- programme tab extras: schedule (§19–§22), pauses, duration decisions needing review ---------- */
export function programmeExtra(body, pid) {
  const s = schedule(pid); if (!X.approvedProgramme(pid) && !s) return;
  const c = s ? s.data.config : defaultConfig({ startDate: todayIso(), template: suggestTemplate(plainClinical(cs.latest(pid, 'profiles'))) });
  const tpl = select(Object.entries(TEMPLATES).map(([k, v]) => [k, v.label]), c.template), start = date(c.startDate), dpw = select([3, 4, 5, 6, 7].map(n => [n, n + ' days']), c.daysPerWeek);
  const dayBoxes = DAYS.map((d, i) => checkbox(d, c.preferredDays.includes(i), { 'data-day': i }));
  const mins = num(c.minutes, { 'data-sched': 'minutes' }), floor = num(c.floor), ceil = num(c.ceiling), spd = select([1, 2, 3, 4].map(n => [n, String(n)]), c.sessionsPerDay);
  const seventh = select([['optional_light', 'Optional light activity'], ['rest', 'Rest']], c.seventhDay), dtype = select(Object.entries(DAY_TYPES).map(([k, v]) => [k, `${v.label} (${v.range.join('–')} min)`]), c.dayType);
  const mdays = num(c.maintenance.daysPerWeek), mmin = num(c.maintenance.minutes ?? ''), weeks = num(c.plannedWeeks), who = text('', { 'aria-label': 'Clinician initials' }), err = h('div');
  /* a revision applies from a stated date; earlier dates keep the schedule that was in force then (never rewritten) */
  const started = s && s.data.state === 'confirmed' && todayIso() >= c.startDate, eff = date(started ? addDays(todayIso(), 1) : '');
  tpl.addEventListener('change', () => { const T = TEMPLATES[tpl.value]; mins.value = T.initial[0]; ceil.value = T.ceiling; floor.value = Math.min(5, T.initial[0]); });
  const save = async () => {
    const pref = dayBoxes.map((b, i) => b.input.checked ? i : -1).filter(i => i >= 0);
    const cfg = Object.assign({}, c, { template: tpl.value, startDate: start.value, daysPerWeek: +dpw.value, preferredDays: pref, minutes: +mins.value, floor: +floor.value, ceiling: +ceil.value, sessionsPerDay: +spd.value, seventhDay: seventh.value, dayType: dtype.value, plannedWeeks: +weeks.value || 24, maintenance: { daysPerWeek: +mdays.value || Math.min(+dpw.value, 5), minutes: mmin.value ? +mmin.value : null }, target: TEMPLATES[tpl.value].target });
    const e = validateConfig(cfg); if (!who.value.trim()) e.push('Clinician initials are required');
    const effectiveFrom = started ? eff.value : null;
    if (started && (!effectiveFrom || effectiveFrom <= todayIso())) e.push('A revision of a running programme applies from tomorrow or later (earlier days keep their original schedule)');
    clear(err); if (e.length) { err.append(errorList(e.map(m => ({ message: m })), [])); return; }
    if (started) cfg.startDate = c.startDate;   // the programme start cannot move once it has begun
    cs.append(pid, 'schedules', 'schedule', { state: 'confirmed', confirmedBy: who.value.trim(), config: cfg, effectiveFrom: effectiveFrom || cfg.startDate, reason: s ? 'schedule revised' : 'schedule confirmed' }, { algorithmVersion: PROGRAMME_VERSION, supersedes: s ? s.id : null });
    await resend(pid); C.openParticipant(pid, 'programme');
  };
  body.append(card([h('h3', { text: `Programme schedule ${s ? `v${s.version} (${s.data.state}${s.data.confirmedBy ? ', ' + s.data.confirmedBy : ''})` : '(not yet set)'}` }),
    s && s.data.state === 'proposed' ? h('p', { class: 'flag', text: 'Proposed from the starting-duration template (' + TEMPLATES[c.template].label + '). Templates are provisional; confirm or change them using clinical judgement. Duration is never assigned from a MoCA total, CANTAB percentile or diagnosis alone.' }) : null,
    h('div', { class: 'grid3' }, [field('Starting template', tpl), field('Programme start date', start), field('Scheduled days per week', dpw), field('Daily minutes', mins), field('Minimum minutes', floor), field('Maximum minutes (ceiling)', ceil), field('Sessions per day (split)', spd), field('Training-day type', dtype), field('Seventh day', seventh), field('Planned weeks', weeks), field('Maintenance days per week', mdays), field('Maintenance minutes (blank = same)', mmin)]),
    h('fieldset', { class: 'checks' }, [h('legend', { text: 'Preferred training days' }), ...dayBoxes.map(b => b.el)]),
    h('p', { class: 'small note', text: 'Frequency is changed only here, by a clinician. The duration engine may suggest small changes (2–5 minutes, not in consecutive weeks) that the participant must agree to; changes above 5 minutes or more than 10 minutes above the starting duration need your approval below.' }),
    started ? field('Revision applies from', eff) : null, field('Clinician initials', who), err, btn(s && s.data.state === 'confirmed' ? 'Save schedule as a new version' : 'Confirm schedule', save, { kind: 'primary', id: 'savesched' })]));
  /* pauses */
  const pf = date(todayIso()), pt = date(''), pr = text('', { 'aria-label': 'Reason for pause' }), perr = h('p', { class: 'err' });
  body.append(card([h('h3', { text: 'Clinician-approved pauses' }), activePauses(pid).length ? h('ul', null, activePauses(pid).map(p => h('li', { text: `${p.from} to ${p.to || '(open)'} — ${p.reason}` }))) : h('p', { class: 'note', text: 'No pauses.' }),
    h('div', { class: 'grid3' }, [field('From', pf), field('To (inclusive, optional)', pt), field('Reason', pr)]), perr,
    btn('Add pause', async () => { if (!pf.value || !pr.value.trim()) { perr.textContent = 'Start date and reason are required.'; return; } if (pt.value && pt.value < pf.value) { perr.textContent = 'The end date is before the start date.'; return; } cs.append(pid, 'pauses', 'pause', { from: pf.value, to: pt.value || null, reason: pr.value.trim() }); await resend(pid); C.openParticipant(pid, 'programme'); }, { kind: 'secondary' })]));
  /* duration decisions waiting for the clinician */
  const box = h('div'); body.append(box);
  participantEvents(pid).then(({ events }) => {
    const pend = events.filter(e => e.type === 'duration_review' && e.clinicianReviewRequested && !cs.list(pid, 'durationTransitions').some(t => t.data.eventId === e.eid)).slice(-5);
    if (!pend.length) return;
    box.append(card([h('h3', { text: 'Duration reviews waiting for you' }), ...pend.map(e => h('div', { class: 'summarybox' }, [h('p', { text: `Week ${e.week}, rule ${e.rule}: ${e.action}. ${(e.reasons || []).join(' ')}` }),
      e.action === 'increase' ? btn(`Approve ${e.recommended} minutes a day`, async () => { cs.append(pid, 'durationTransitions', 'duration_transition', { eventId: e.eid, week: e.week, rule: e.rule, action: e.action, from: e.from, to: e.recommended, applied: true, clinicianApproved: true, participantAgreementRequired: true, effectiveFrom: addDays(todayIso(), 1), scheduleVersion: schedule(pid).version }, { algorithmVersion: DURATION_VERSION }); await resend(pid); C.openParticipant(pid, 'programme'); }, { kind: 'secondary' }) : null,
      btn('Acknowledge — no change', () => { cs.append(pid, 'durationTransitions', 'duration_transition', { eventId: e.eid, week: e.week, rule: e.rule, action: e.action, from: e.from, to: e.from, applied: false, clinicianApproved: false, note: 'acknowledged' }, { algorithmVersion: DURATION_VERSION }); C.openParticipant(pid, 'programme'); }, { kind: 'ghost' })]))]));
  });
}

/* ---------- follow-up tab (§31) ---------- */
export function followupTab(body, pid) {
  const s = schedule(pid), as = cs.list(pid, 'assessments').slice().sort((a, b) => (a.data.date || '').localeCompare(b.data.date || ''));
  const reviews = cs.list(pid, 'reviews');
  if (s) {
    const cps = checkpoints(s.data.config), t = todayIso();
    body.append(card([h('h3', { text: 'Review checkpoints' }), h('div', { class: 'tablewrap' }, [h('table', { class: 'data small' }, [h('tr', null, ['Checkpoint', 'Due', 'Status', 'Items'].map(x => h('th', { scope: 'col', text: x }))),
      ...cps.map(cp => { const r = reviews.filter(x => x.data.checkpoint === cp.key).pop(); return h('tr', null, [h('td', { text: cp.key }), h('td', { text: cp.date }), h('td', { text: r ? `done ${isoLocal(new Date(r.ts))} (${r.data.by})` : cp.date <= t ? 'due' : 'planned' }), h('td', { text: cp.items.join(', ') })]); })])])]));
    const sel = select(cps.map(c => [c.key, `${c.key} (${c.date})`]), (cps.find(c => c.date <= t && !reviews.some(r => r.data.checkpoint === c.key)) || cps[0]).key);
    const notes = h('textarea', { rows: 3, 'aria-label': 'Review notes' }), by = text('', { 'aria-label': 'Clinician initials' }), sat = select([['', 'not recorded'], ['satisfied', 'Satisfied'], ['neutral', 'Neutral'], ['not_satisfied', 'Not satisfied']], ''), e = h('p', { class: 'err' });
    body.append(card([h('h3', { text: 'Record a review' }), h('div', { class: 'grid3' }, [field('Checkpoint', sel), field('Clinician initials', by), field('Participant / caregiver satisfaction', sat)]), field('Notes (no identifying details)', notes), e,
      btn('Save review', () => { if (!by.value.trim()) { e.textContent = 'Initials are required.'; return; } cs.append(pid, 'reviews', 'review', { checkpoint: sel.value, by: by.value.trim(), notes: notes.value, satisfaction: sat.value || null }); flagCache = null; C.openParticipant(pid, 'followup'); }, { kind: 'secondary' }),
      h('p', { class: 'small note', text: 'To add a follow-up MoCA or CANTAB result, use the Assessments tab. Follow-up may use MoCA only, CANTAB only or both; a CANTAB report is never required.' })]));
  }
  /* assessment history with raw changes and comparability warnings */
  const mocas = as.filter(a => a.data.type === 'moca'), cans = as.filter(a => a.data.type === 'cantab');
  const rows = [];
  for (let i = 1; i < mocas.length; i++) { const a = mocas[i - 1].data, b = mocas[i].data, ra = a.result, rb = b.result;
    const warn = a.input.version !== b.input.version ? 'Different MoCA versions — compare with caution' : ''; const ta = ra.totalForContext, tb = rb.totalForContext;
    rows.push([`MoCA ${a.date} → ${b.date}`, ta == null || tb == null ? 'total not available for both' : `${ta} → ${tb} (${tb - ta >= 0 ? '+' : ''}${tb - ta})`, warn || (b.input.alternateForm ? 'alternate form' : 'same version; repeat testing may show practice effects')]); }
  for (let i = 1; i < cans.length; i++) { const a = cans[i - 1].data, b = cans[i].data;
    const warn = (a.input.reportFormat !== b.input.reportFormat) ? 'Different report formats or normative references — do not compare directly' : '';
    for (const [k, m] of Object.entries(b.result.measures)) { const pa = a.result.measures[k] && a.result.measures[k].percentile && a.result.measures[k].percentile.value, pb = m.percentile && m.percentile.value; if (pa == null || pb == null) continue; rows.push([`CANTAB ${m.label} ${a.date} → ${b.date}`, `percentile ${pa} → ${pb} (as reported)`, warn || 'percentiles as reported; reliable-change criteria not applied']); } }
  body.append(card([h('h3', { text: 'Baseline and follow-up assessments' }), h('ul', null, as.map(a => h('li', { text: `${a.data.type.toUpperCase()} ${a.data.date}: ${C.assessmentSummary(a)}` }))),
    rows.length ? h('div', { class: 'tablewrap' }, [h('table', { class: 'data small' }, [h('tr', null, ['Comparison', 'Raw values and change', 'Comparability'].map(x => h('th', { scope: 'col', text: x }))), ...rows.map(r => h('tr', null, r.map(v => h('td', { text: v }))))])]) : h('p', { class: 'note', text: 'No follow-up assessment yet.' }),
    h('p', { class: 'small note', text: 'Changes are shown as raw values. They are not interpreted as improvement or decline; repeat testing, alternate forms and measurement error must be considered clinically.' })]));
  /* functional goals */
  const goals = cs.list(pid, 'goals'), ids = [...new Set(goals.map(g => g.data.goalId))];
  const gt = text('', { 'aria-label': 'New functional goal' });
  body.append(card([h('h3', { text: 'Functional goals' }), ...ids.map(id => { const g = goals.filter(x => x.data.goalId === id).pop(), st = select([['not_started', 'Not started'], ['partly', 'Partly achieved'], ['achieved', 'Achieved']], g.data.status);
      return h('div', { class: 'grid3' }, [h('p', { text: g.data.text }), field('Status', st), btn('Update', () => { cs.append(pid, 'goals', 'goal', { goalId: id, text: g.data.text, status: st.value }, { supersedes: g.id }); C.openParticipant(pid, 'followup'); }, { kind: 'ghost' })]); }),
    field('New goal (no identifying details)', gt), btn('Add goal', () => { if (!gt.value.trim()) return; cs.append(pid, 'goals', 'goal', { goalId: 'g' + (ids.length + 1), text: gt.value.trim(), status: 'not_started' }); C.openParticipant(pid, 'followup'); }, { kind: 'secondary' })]));
}

/* ---------- reports tab: review flags and a progress report ---------- */
export function reportsTab(body, pid) {
  const box = h('div', null, [h('p', { class: 'note', text: 'Loading…' })]); body.append(box);
  participantEvents(pid).then(({ events, source }) => {
    clear(box); const lg = longitudinal(pid, events), flags = flagsFor(pid, events, lg), p = cs.participant(pid);
    box.append(card([h('h3', { text: `Review notifications (${flags.length})` }), flags.length ? h('ul', null, flags.map(f => h('li', { class: 'flag', text: f.message }))) : h('p', { text: 'None.' }),
      h('p', { class: 'small note', text: 'Workflow notifications only. They do not indicate cognitive decline, delirium, disease progression or treatment failure, and are never shown to participants.' })]));
    if (!lg) return;
    const last4 = summarise(lg.days, Array.from({ length: 28 }, (_, i) => addDays(todayIso(), -i - 1)));
    const rep = { participant: p.pseudonym, synthetic: !!p.synthetic, generated: new Date().toISOString(), source, programme: { start: lg.config.startDate, week: lg.week, phase: lg.phase.label, daysPerWeek: lg.config.daysPerWeek, minutes: lg.currentMinutes, template: lg.config.template },
      cumulative: lg.cumulative, last28Days: last4, weekly: lg.weeks, durationDecisions: lg.durations.map(d => ({ week: d.week, rule: d.rule, action: d.action, from: d.from, to: d.to, applied: d.applied })), flags: flags.map(f => f.code),
      versions: { adherence: ADHERENCE_VERSION, duration: DURATION_VERSION, programme: PROGRAMME_VERSION, flags: FLAGS_VERSION } };
    box.append(card([h('h3', { text: 'Progress report' }), kv([['Participant', p.pseudonym + (p.synthetic ? ' (synthetic)' : '')], ['Programme', `week ${lg.week}, ${lg.phase.label}`], ['Frequency and duration', `${lg.config.daysPerWeek} days a week, ${lg.currentMinutes} minutes a day`],
      ['Prescribed adherence, last 28 days', pct(last4.weeklyAdherence)], ['Prescribed adherence, whole programme', pct(lg.cumulative.weeklyAdherence)], ['Optional practice, last 28 days', last4.optionalMinutes + ' minutes'],
      ['Fatigue days / early stops, last 28 days', `${last4.fatigueDays} / ${last4.earlyStops}`], ['Assisted sessions, last 28 days', String(last4.caregiverAssistedSessions)]]),
      h('p', { class: 'small note', text: 'This report describes engagement and practice. It contains no diagnosis and no global cognitive score.' }),
      h('div', { class: 'choices row' }, [btn('Download report (JSON)', () => X.download(`bts-report-${p.pseudonym}.json`, JSON.stringify(rep, null, 1), 'application/json'), { kind: 'secondary' }),
        btn('Download weekly table (CSV)', () => { const cols = Object.keys(lg.weeks[0] || { week: 0 }); X.download(`bts-weekly-${p.pseudonym}.csv`, X.toCsv(cols, lg.weeks), 'text/csv'); }, { kind: 'secondary' })])]));
  });
}

/* ---------- research exports (§33–§34) ---------- */
export function exportSets() {
  const sched = [], pauses = [], dur = [], goals = [], reviews = [];
  for (const p of cs.participants()) {
    for (const s of cs.list(p.pid, 'schedules')) sched.push({ participant: p.pseudonym, synthetic: !!p.synthetic, recordId: s.id, version: s.version, supersedes: s.supersedes || '', ts: new Date(s.ts).toISOString(), state: s.data.state, template: s.data.config.template, startDate: s.data.config.startDate, daysPerWeek: s.data.config.daysPerWeek, preferredDays: s.data.config.preferredDays.join(' '), minutes: s.data.config.minutes, floor: s.data.config.floor, ceiling: s.data.config.ceiling, sessionsPerDay: s.data.config.sessionsPerDay, plannedWeeks: s.data.config.plannedWeeks, algorithmVersion: s.algorithmVersion || PROGRAMME_VERSION });
    for (const r of cs.list(p.pid, 'pauses')) pauses.push({ participant: p.pseudonym, recordId: r.id, from: r.data.from, to: r.data.to || '', reason: r.data.reason, ts: new Date(r.ts).toISOString() });
    for (const r of cs.list(p.pid, 'durationTransitions')) dur.push(Object.assign({ participant: p.pseudonym, recordId: r.id, ts: new Date(r.ts).toISOString() }, r.data));
    for (const r of cs.list(p.pid, 'goals')) goals.push({ participant: p.pseudonym, recordId: r.id, goalId: r.data.goalId, text: r.data.text, status: r.data.status, ts: new Date(r.ts).toISOString() });
    for (const r of cs.list(p.pid, 'reviews')) reviews.push({ participant: p.pseudonym, recordId: r.id, checkpoint: r.data.checkpoint, by: r.data.by, satisfaction: r.data.satisfaction || '', ts: new Date(r.ts).toISOString() });
  }
  return [['schedules', 'Programme schedules (versions)', sched], ['pauses', 'Clinician-approved pauses', pauses], ['durations', 'Clinician duration decisions', dur], ['goals', 'Functional goals (versions)', goals], ['reviews', 'Checkpoint reviews', reviews]];
}
export function afterAssessment() { flagCache = null; }

/* ---------- settings (development) ---------- */
export function settingsExtra(box) {
  box.append(card([h('h3', { text: 'Starting-duration templates (provisional)' }), h('div', { class: 'tablewrap' }, [h('table', { class: 'data small' }, [h('tr', null, ['Template', 'Initial', 'Target', 'Ceiling'].map(x => h('th', { scope: 'col', text: x }))), ...Object.values(TEMPLATES).map(t => h('tr', null, [t.label, t.initial.join('–'), t.target.join('–'), t.ceiling].map(v => h('td', { text: String(v) }))))])]),
    h('p', { class: 'small note', text: 'Engineering parameters for clinician review, not validated prescriptions. The clinician confirms or changes the schedule for each participant.' })]));
  if (backendMode() !== 'mock') return;
  const out = h('p', { role: 'status' });
  const rd = date(cs.setting('dev:referenceDate', '') || '');
  box.append(card([h('h3', { text: 'Development: reference date' }), h('p', { class: 'small note', text: 'Fixes "today" for the clinician dashboard and the synthetic patients, so results do not depend on the computer date. Leave empty to use the real date.' }),
    field('Reference date', rd), btn('Save reference date', () => { cs.setSetting('dev:referenceDate', rd.value || null); flagCache = null; cache.clear(); out.textContent = rd.value ? `Reference date set to ${rd.value}.` : 'Using the real date.'; }, { kind: 'secondary', id: 'saverefdate' })]));
  box.append(card([h('h3', { text: 'Development: synthetic patients A–T' }), h('p', { class: 'small note', text: 'Loads 20 invented patients through the same pipeline (profile, suggestion, approval, schedule starting 15 weeks ago). Their device data is simulated deterministically when viewed and is never stored. Never use with real data.' }),
    btn('Load synthetic patients', () => { const m = seedSynthetic(); flagCache = null; out.textContent = `Loaded ${m.length} synthetic patients.`; }, { kind: 'secondary' }), out]));
}

/* ---------- weekly schedule and allocation monitor (10.5) ---------- */
const CAT_LABEL = { primary: 'Primary', secondary: 'Secondary', maintenance: 'Maintenance', functional: 'Functional' };
function weekScheduleCard(tl, week, today) {
  const w = Math.max(1, week), start = addDays(tl.startDate, (w - 1) * 7);
  const days = Array.from({ length: 7 }, (_, i) => plannedDay(tl, addDays(start, i)));
  return card([h('h3', { text: `This programme week (week ${w}) — planned schedule` }), h('p', { class: 'small note', text: `Generated once for the whole week (${WEEKLY_VERSION}, ${LEDGER_VERSION}); each day's blocks sum exactly to the prescribed seconds.` }),
    h('div', { class: 'tablewrap' }, [h('table', { class: 'data small', id: 'weekschedule' }, [h('tr', null, ['Date', 'Planned', 'Activities (category, seconds)'].map(x => h('th', { scope: 'col', text: x }))),
      ...days.map(d => h('tr', { class: d.date === today ? 'today' : '' }, [h('td', { text: d.date + (d.date === today ? ' (today)' : '') }), h('td', { text: d.scheduled ? `${d.plannedSeconds / 60} min` : d.paused ? 'paused' : 'rest' }),
        h('td', { text: (d.blocks || []).map(b => `${b.activity}${b.part ? '/' + b.part : ''} (${b.category}, ${b.seconds}s)`).join(' · ') || '—' })]))])])]);
}
function allocationCard(tl, week, events) {
  const done = {}; for (const e of events) if (e.type === 'session_end' && e.pathway === 'prescribed' && e.blockRef) done[e.blockRef] = (done[e.blockRef] || 0) + (((e.time && (e.time.activeMs || 0) + (e.time.guidedMs || 0)) || 0) / 1000);
  const last = Math.max(0, week - 1), first = Math.max(1, last - 3), plans = [];
  for (let w = first; w <= last; w++) { const ws = addDays(tl.startDate, (w - 1) * 7); plans.push(weekUnder(tl, segmentOn(tl, ws), w)); }
  const rows = plans.length ? allocationMonitor(plans, done) : [];
  return card([h('h3', { text: `Allocation monitor — completed weeks ${plans.length ? first + '–' + last : '(none yet)'}` }),
    h('p', { class: 'small note', text: 'Category percentages (default 40/25/15/20) are provisional research parameters. Targets are calculated on the weekly budget; any residual caused by block lengths is carried into the next week and shown here.' }),
    rows.length ? h('div', { class: 'tablewrap' }, [h('table', { class: 'data small', id: 'allocmonitor' }, [h('tr', null, ['Category', 'Intended %', 'Target s', 'Scheduled s', 'Completed s', 'Scheduled %', 'Completed %', 'Difference (s / points)', 'Reasons for deviation'].map(x => h('th', { scope: 'col', text: x }))),
      ...rows.map(r => h('tr', null, [CAT_LABEL[r.category] || r.category, r.intendedPct, r.targetSeconds, r.scheduledSeconds, r.completedSeconds, r.scheduledPct ?? '—', r.completedPct ?? '—', `${r.differenceSeconds} / ${r.differencePctPoints ?? '—'}`, r.reasons.join('; ') || '—'].map(v => h('td', { text: String(v) }))))])]) : h('p', { class: 'note', text: 'No completed programme week yet.' })]);
}
