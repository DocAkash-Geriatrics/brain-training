/* Daily prescription (spec §22–§24, §26). Version 'daily-1.0'. Pure: the same inputs always give the same day.
   The planned minutes are a frozen snapshot for research (never rewritten); a participant's same-day choices
   (tired, easier, shorter, rest) are stored separately as the revised minutes. */
import { weekSchedule } from './scheduler.js';
import { dayPlan, phaseOf, phaseBudget, phaseActivities, dayIndex, DAY_TYPES } from './programme.js';
import { ACTIVITY } from './catalogue.js';

export const DAILY_VERSION = 'daily-1.0';
export const READINESS = [
  ['ready', ['Ready to practise', 'अभ्यास के लिए तैयार']], ['tired', ['A little tired', 'थोड़ा थका हुआ']],
  ['easier', ['I would like something easier', 'मुझे कुछ आसान चाहिए']], ['rest', ['I prefer to rest today', 'आज आराम करना चाहूँगा']]
];
const LEARNABLE = ['m2:names', 'm2:places', 'm2:shopping', 'm2:facename'];
export const BLOCK_MINUTES = 4;

export function prescription({ programme, config, iso, pid, minutes, pauses = [], readiness = null, shorterTo = null, discontinuedOn = null }) {
  const dp = dayPlan(config, iso, { pauses, minutes, discontinuedOn });
  const base = { version: DAILY_VERSION, date: iso, week: dp.week, phase: dp.phase, maintenance: !!dp.maintenance, dayType: dp.dayType, scheduled: dp.scheduled, paused: !!dp.paused, plannedMinutes: dp.minutes, programmeVersion: programme.version };
  if (!dp.scheduled) {
    const light = dp.dayType === 'optional_light' ? lightOptions(programme) : [];
    return Object.assign(base, { revisedMinutes: 0, blocks: [], optionalLight: light });
  }
  /* participant choices for today (never penalised, never change the planned snapshot) */
  let revised = dp.minutes, supportedOnly = false, lowerDifficulty = false, reason = null;
  if (readiness === 'rest') { revised = 0; reason = 'participant chose rest'; }
  if (readiness === 'tired') { revised = Math.min(dp.minutes, DAY_TYPES.light.range[1]); reason = 'participant tired: lighter session offered'; }
  if (readiness === 'easier') { supportedOnly = true; lowerDifficulty = true; reason = 'participant asked for something easier'; }
  if (shorterTo != null) { revised = Math.min(revised, shorterTo); reason = (reason ? reason + '; ' : '') + 'participant asked for a shorter session'; }
  const out = Object.assign(base, { revisedMinutes: revised, readiness, choiceReason: reason, lowerDifficulty, blocks: [] });
  if (revised <= 0) return out;
  /* content: the approved weekly schedule for this programme week, with phase emphasis */
  const ph = phaseOf(dp.week);
  let acts = phaseActivities(ph.key, programme.activities, ACTIVITY);
  if (supportedOnly) { const s = acts.filter(a => ACTIVITY[a.id] && ACTIVITY[a.id].supported); if (s.length) acts = s; }
  const plan = { activities: acts.map(a => Object.assign({ eligible: true }, a)), prefs: { budget: phaseBudget(ph.key, programme.prefs.budget) } };
  const dm = [0, 0, 0, 0, 0, 0, 0]; dm[dayIndex(iso)] = revised;
  const wk = weekSchedule(plan, { pid, weekIndex: dp.week - 1, dayMinutes: dm, blockMinutes: BLOCK_MINUTES, programmeVersion: programme.version });
  if (wk.status !== 'OK') return Object.assign(out, { status: wk.status });
  let blocks = wk.days[dayIndex(iso)].blocks.map(b => Object.assign({}, b));
  /* session structure (§23): a familiar start; memory learning early with retrieval later in the same session */
  if (revised >= 12 && blocks.length >= 3) {
    const fam = blocks.findIndex(b => ACTIVITY[b.activity] && ACTIVITY[b.activity].familiar);
    if (fam > 0) blocks.unshift(blocks.splice(fam, 1)[0]);
    const li = blocks.findIndex(b => LEARNABLE.includes(b.activity));
    if (li >= 0) {
      const learn = Object.assign({}, blocks[li], { part: 'learn', role: 'learning' });
      blocks.splice(li, 1); blocks.splice(Math.min(1, blocks.length), 0, learn);
      const recallMin = Math.max(2, Math.round(learn.minutes / 2));
      learn.minutes = Math.max(2, learn.minutes - recallMin);
      blocks.push(Object.assign({}, learn, { part: 'retrieve', role: 'delayed_retrieval', minutes: recallMin }));
    }
  }
  blocks = blocks.map((b, i) => Object.assign(b, { ref: iso + '#' + i, role: b.role || (i === 0 && revised >= 12 ? 'introductory' : b.category) }));
  return Object.assign(out, { status: 'OK', blocks, sessions: splitSessions(blocks, config.sessionsPerDay || 1) });
}
/* split a day's blocks into N short sessions (§26); learning and its retrieval may fall in different sessions of the same day */
export function splitSessions(blocks, n) {
  if (n <= 1) return [blocks.map(b => b.ref)];
  const total = blocks.reduce((a, b) => a + b.minutes, 0), per = total / n, out = [[]]; let acc = 0;
  for (const b of blocks) { if (acc >= per * out.length && out.length < n) out.push([]); out[out.length - 1].push(b.ref); acc += b.minutes; }
  return out;
}
function lightOptions(programme) { return programme.activities.filter(a => ACTIVITY[a.id] && ACTIVITY[a.id].familiar).slice(0, 3).map(a => a.id); }
/* which prescribed block is next today, given the refs already completed */
export function nextBlock(px, doneRefs) { return (px.blocks || []).find(b => !doneRefs.includes(b.ref)) || null; }
