/* Weekly scheduling engine (spec §18). Version 'sched-1.0'. Deterministic: the same programme version, participant
   and week always give the same schedule, so historical schedules can be reproduced exactly.
   - Budget percentages (default 40/25/15/20) are provisional time targets over the WEEK, not per session.
   - A category with no eligible activity has its share redistributed in proportion to the others (recorded).
   - Each block has ONE budget category plus domain tags (no double counting).
   - Exclusions and zero weights are always respected; no hidden fallback. NO_ELIGIBLE_ACTIVITY is returned instead. */
import { SCHEDULED } from './suggest.js';

export const SCHEDULER_VERSION = 'sched-1.0';
export const NO_ELIGIBLE = 'NO_ELIGIBLE_ACTIVITY';
function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const hash = s => { let x = 2166136261; for (const c of String(s)) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; };
const shuffle = (arr, rnd) => { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export function eligibleActivities(plan) { return (plan.activities || []).filter(a => a.eligible && SCHEDULED.includes(a.category) && (a.weight == null || a.weight > 0)); }
/* split a whole number of blocks across categories by budget (largest remainder) */
export function apportion(n, budget, available) {
  const cats = SCHEDULED.filter(c => available.includes(c) && (budget[c] || 0) > 0);
  const total = cats.reduce((s, c) => s + budget[c], 0);
  if (!cats.length || !total) return { counts: {}, effective: {}, redistributed: SCHEDULED.filter(c => !cats.includes(c) && (budget[c] || 0) > 0) };
  const raw = cats.map(c => ({ c, x: n * budget[c] / total }));
  const counts = Object.fromEntries(raw.map(r => [r.c, Math.floor(r.x)]));
  let left = n - Object.values(counts).reduce((a, b) => a + b, 0);
  raw.sort((a, b) => (b.x - Math.floor(b.x)) - (a.x - Math.floor(a.x)) || SCHEDULED.indexOf(a.c) - SCHEDULED.indexOf(b.c)).forEach(r => { if (left > 0) { counts[r.c]++; left--; } });
  return { counts, effective: Object.fromEntries(cats.map(c => [c, Math.round(1000 * budget[c] / total) / 10])), redistributed: SCHEDULED.filter(c => !cats.includes(c) && (budget[c] || 0) > 0) };
}
/* dayMinutes: array of 7 numbers (0 = rest/not scheduled), Monday first. blockMinutes: typical active block length. */
export function weekSchedule(plan, { pid, weekIndex = 0, dayMinutes, blockMinutes = 4, programmeVersion = 1 }) {
  const el = eligibleActivities(plan);
  if (!el.length) return { status: NO_ELIGIBLE, schedulerVersion: SCHEDULER_VERSION, message: 'No eligible activity: every activity is excluded or has zero weight. Clinician review is needed before this programme can be activated.', days: [] };
  const byCat = Object.fromEntries(SCHEDULED.map(c => [c, el.filter(a => a.category === c)]));
  const avail = SCHEDULED.filter(c => byCat[c].length);
  const rnd = mulberry(hash(`${pid}|${programmeVersion}|${weekIndex}|${SCHEDULER_VERSION}`));
  const dayBlocks = dayMinutes.map(m => (m > 0 ? Math.max(1, Math.round(m / blockMinutes)) : 0));
  const N = dayBlocks.reduce((a, b) => a + b, 0);
  const ap = apportion(N, plan.prefs && plan.prefs.budget || {}, avail);
  /* category sequence for the week: interleave so every day mixes categories */
  const seq = []; const rem = Object.assign({}, ap.counts);
  while (seq.length < N) { for (const c of SCHEDULED) if (rem[c] > 0 && seq.length < N) { seq.push(c); rem[c]--; } if (!Object.values(rem).some(x => x > 0)) break; }
  /* activities within a category rotate (deterministic order, offset by week so every approved activity gets exposure across weeks) */
  const order = Object.fromEntries(avail.map(c => { const o = shuffle(byCat[c], rnd); const k = weekIndex % o.length; return [c, o.slice(k).concat(o.slice(0, k))]; }));
  const ptr = Object.fromEntries(avail.map(c => [c, 0]));
  const days = []; let s = 0;
  for (let d = 0; d < 7; d++) {
    const blocks = [];
    for (let b = 0; b < dayBlocks[d]; b++) {
      const cat = seq[s++] || avail[0];
      const list = order[cat]; let a = list[ptr[cat] % list.length];
      if (blocks.length && blocks[blocks.length - 1].activity === a.id && list.length > 1) { ptr[cat]++; a = list[ptr[cat] % list.length]; }   // avoid back-to-back repetition when possible
      if (blocks.length && blocks[blocks.length - 1].game === a.game && list.length > 2) { const alt = list.find((x, i) => i !== ptr[cat] % list.length && x.game !== a.game); if (alt) a = alt; }   // alternate games/modalities
      ptr[cat]++;
      blocks.push({ activity: a.id, game: a.game, mode: a.mode, category: cat, domains: a.domains, minutes: Math.round(dayMinutes[d] / dayBlocks[d] * 10) / 10 });
    }
    days.push({ day: d, minutes: dayMinutes[d], blocks });
  }
  return { status: 'OK', schedulerVersion: SCHEDULER_VERSION, weekIndex, programmeVersion, budgetRequested: plan.prefs && plan.prefs.budget, budgetEffective: ap.effective, redistributedFrom: ap.redistributed, blockCounts: ap.counts, days };
}
/* minutes per category actually scheduled in a week (for tests and the clinician view) */
export function minutesByCategory(week) { const m = {}; for (const d of week.days) for (const b of d.blocks) m[b.category] = (m[b.category] || 0) + b.minutes; return m; }
