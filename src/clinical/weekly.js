/* True weekly scheduler (10.5, 'sched-2.0'). Replaces per-day regeneration (sched-1.0 is kept for reproducing 10.3–10.4).
   - The whole week is allocated at once from all seven actual daily budgets, in INTEGER SECONDS.
   - Category targets are computed on the weekly budget (default 40/25/15/20, provisional research parameters) and
     assigned to blocks across the week by greedy error-minimisation; the unavoidable residual is disclosed and carried
     into the next week, so no eligible category is systematically omitted by rounding.
   - Activities are chosen with a variety policy (previous day, previous 7 days, today) while keeping category/domain
     targeting; every repetition carries its justification.
   - Memory learning and delayed retrieval of the same items are split from one block so that
     learningSeconds + retrievalSeconds = originalBlockSeconds exactly.
   - Deterministic: the same inputs (pseudonymous id, programme/schedule versions, week, budgets, activities, carry)
     always reproduce the same plan. */
import { SCHEDULED } from './suggest.js';

export const WEEKLY_VERSION = 'sched-2.0';
export const NO_ELIGIBLE = 'NO_ELIGIBLE_ACTIVITY';
/* provisional, configurable research parameters */
export const DEFAULT_ALLOCATION = Object.freeze({ primary: 40, secondary: 25, maintenance: 15, functional: 20 });
export const BLOCK_SECONDS = 240;          // nominal block length
export const MIN_PART_SECONDS = 90;        // learning or retrieval part must be at least this long
export const SPLIT_MIN_DAY_SECONDS = 720;  // learning/retrieval split used on days of at least 12 minutes
export const MAX_CARRY_SECONDS = BLOCK_SECONDS;
export const VARIETY = Object.freeze({ avoidSameModeConsecutiveDays: true, lookbackDays: 7, sameDayPenalty: 100, previousDayPenalty: 40, perRecentUsePenalty: 6 });
export const LEARNABLE = Object.freeze(['m2:names', 'm2:places', 'm2:shopping', 'm2:facename']);

function mulberry(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const hash = s => { let x = 2166136261; for (const c of String(s)) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; };

/* split an integer number of seconds into n integer parts that sum exactly (deterministic remainder: earliest parts +1) */
export function splitSeconds(total, n) {
  if (n <= 0) return [];
  const base = Math.floor(total / n), r = total - base * n;
  return Array.from({ length: n }, (_, i) => base + (i < r ? 1 : 0));
}
export const blocksForDay = sec => (sec > 0 ? splitSeconds(sec, Math.max(1, Math.round(sec / BLOCK_SECONDS))) : []);

/* category targets in seconds for a weekly budget; unavailable categories are redistributed proportionally */
export function categoryTargets(weekSeconds, allocation, available) {
  const cats = SCHEDULED.filter(c => available.includes(c) && (allocation[c] || 0) > 0);
  const sum = cats.reduce((s, c) => s + allocation[c], 0);
  const redistributedFrom = SCHEDULED.filter(c => !cats.includes(c) && (allocation[c] || 0) > 0);
  const effective = {}, targets = {};
  for (const c of cats) { effective[c] = allocation[c] / sum * 100; targets[c] = weekSeconds * allocation[c] / sum; }
  return { cats, effective, targets, redistributedFrom };
}

/* assign a category to each block (any order of equal-ish blocks) minimising the absolute deviation from goals */
export function assignCategories(blockSeconds, goals, cats, rnd) {
  const assigned = Object.fromEntries(cats.map(c => [c, 0])), out = new Array(blockSeconds.length);
  const order = blockSeconds.map((s, i) => i).sort((a, b) => blockSeconds[b] - blockSeconds[a] || a - b);
  for (const i of order) {
    const s = blockSeconds[i]; let best = null, bestScore = -Infinity;
    for (const c of cats) {
      const d = goals[c] - assigned[c], improve = Math.abs(d) - Math.abs(d - s);
      const score = improve * 1e3 + d + rnd() * 1e-3;
      if (score > bestScore) { bestScore = score; best = c; }
    }
    out[i] = best; assigned[best] += s;
  }
  return { cats: out, assigned };
}

/* Build one programme week.
   days: 7 entries {date, seconds, scheduled}; activities: eligible approved activities [{id, game, mode, category, domains, familiar, supported, repeat}]
   allocation: category percentages for this week (phase-adjusted); carryIn: {category: seconds}; history: arrays of activity ids for the
   preceding days (most recent last, up to 7). */
export function weeklyPlan({ pid, programmeVersion = 1, scheduleVersion = 1, week, days, activities, allocation = DEFAULT_ALLOCATION, carryIn = {}, history = [], catalogue = {}, variety = VARIETY, phase = null }) {
  const base = { version: WEEKLY_VERSION, pid, programmeVersion, scheduleVersion, week, phase };
  const acts = (activities || []).filter(a => SCHEDULED.includes(a.category));
  const weekSeconds = days.reduce((s, d) => s + (d.scheduled ? d.seconds : 0), 0);
  if (!acts.length) return Object.assign(base, { status: NO_ELIGIBLE, weekSeconds, days: days.map(d => ({ date: d.date, seconds: 0, scheduled: d.scheduled, blocks: [] })), carryOut: {}, allocation: null });
  const byCat = Object.fromEntries(SCHEDULED.map(c => [c, acts.filter(a => a.category === c)]));
  const avail = SCHEDULED.filter(c => byCat[c].length);
  const T = categoryTargets(weekSeconds, allocation, avail);
  const goals = Object.fromEntries(T.cats.map(c => [c, Math.max(0, T.targets[c] + (carryIn[c] || 0))]));
  const rnd = mulberry(hash(`${pid}|${programmeVersion}|${scheduleVersion}|${week}|${WEEKLY_VERSION}`));
  /* 1. block grid for the whole week (exact seconds per day) */
  const grid = days.map(d => (d.scheduled ? blocksForDay(d.seconds) : []));
  const flat = grid.flat();
  /* 2. weekly category assignment, then spread over the days */
  const { cats: labels, assigned } = assignCategories(flat, goals, T.cats, rnd);
  const pool = {}; labels.forEach((c, i) => { (pool[c] = pool[c] || []).push(flat[i]); });
  const remaining = Object.fromEntries(T.cats.map(c => [c, (pool[c] || []).length]));
  let left = labels.length;
  const dayCats = grid.map(blocks => {
    const seq = [], used = {};
    for (let k = 0; k < blocks.length; k++) {
      let best = null, bestScore = -Infinity;
      for (const c of T.cats) {
        if (!remaining[c]) continue;
        const score = remaining[c] / left - 0.6 * (used[c] || 0) - (seq[seq.length - 1] === c ? 0.4 : 0) + rnd() * 1e-3;
        if (score > bestScore) { bestScore = score; best = c; }
      }
      seq.push(best); used[best] = (used[best] || 0) + 1; remaining[best]--; left--;
    }
    return seq;
  });
  /* 3. activity selection with the variety policy */
  const hist = history.slice(-variety.lookbackDays);   // arrays of activity ids, oldest first
  const recentUses = id => hist.reduce((n, day) => n + day.filter(x => x === id).length, 0);
  const lastGap = id => { for (let k = hist.length - 1; k >= 0; k--) if (hist[k].includes(id)) return hist.length - k; return variety.lookbackDays + 1; };
  const outDays = [];
  for (let d = 0; d < 7; d++) {
    const today = [], blocks = [];
    /* the previous TRAINING day (rest days are skipped), so a Mon/Wed/Fri schedule also avoids repeating Monday's activities on Wednesday */
    let yesterday = []; for (let k = hist.length - 1; k >= 0; k--) if (hist[k].length) { yesterday = hist[k]; break; }
    for (let k = 0; k < grid[d].length; k++) {
      const c = dayCats[d][k], cand = byCat[c];
      let best = null, bestScore = -Infinity;
      for (const a of cand) {
        let s = Math.min(lastGap(a.id), variety.lookbackDays + 1) - variety.perRecentUsePenalty * recentUses(a.id) / Math.max(1, cand.length);
        if (today.includes(a.id)) s -= variety.sameDayPenalty;
        if (variety.avoidSameModeConsecutiveDays && yesterday.includes(a.id) && !a.repeat) s -= variety.previousDayPenalty;
        if (today.length && blocks[blocks.length - 1].game === a.game) s -= 2;          // alternate games/modalities within a day
        s += rnd() * 0.5;
        if (s > bestScore) { bestScore = s; best = a; }
      }
      const reasons = [];
      if (yesterday.includes(best.id)) reasons.push(best.repeat ? 'clinician_directed_repetition' : cand.every(a => yesterday.includes(a.id) || today.includes(a.id)) ? 'limited_eligible_activities' : 'variety_tradeoff');
      if (today.includes(best.id)) reasons.push(cand.length === 1 ? 'limited_eligible_activities' : 'limited_eligible_activities_today');
      today.push(best.id);
      blocks.push({ activity: best.id, game: best.game, mode: best.mode, category: c, domains: best.domains, seconds: grid[d][k], part: null, role: c, repeatReason: reasons.length ? reasons.join(',') : null });
    }
    structureDay(blocks, days[d].seconds, catalogue);
    avoidIdenticalDay(blocks, hist, byCat);
    labelRepeats(blocks, yesterday, byCat);
    blocks.forEach((b, i) => { b.ref = days[d].date + '#' + i; b.minutes = b.seconds / 60; });
    outDays.push({ date: days[d].date, scheduled: days[d].scheduled, seconds: days[d].scheduled ? days[d].seconds : 0, blocks });
    hist.push(blocks.filter(b => b.part !== 'retrieve').map(b => b.activity)); if (hist.length > variety.lookbackDays) hist.shift();
  }
  const residual = Object.fromEntries(T.cats.map(c => [c, goals[c] - assigned[c]]));
  const cap = Math.max(MAX_CARRY_SECONDS, ...flat, 0);   // carry up to one (largest) block per category
  const carryOut = Object.fromEntries(T.cats.map(c => [c, Math.max(-cap, Math.min(cap, residual[c]))]));
  return Object.assign(base, { status: 'OK', weekSeconds, days: outDays, carryOut, history: hist,
    allocation: { requested: Object.assign({}, allocation), effective: T.effective, targetSeconds: T.targets, goalSeconds: goals, assignedSeconds: assigned, residualSeconds: residual, redistributedFrom: T.redistributedFrom, carryIn: Object.assign({}, carryIn) } });
}

/* avoid a full-day sequence identical to any of the previous seven days: swap one block for an unused activity of the
   same category (least recently used), otherwise change the order; with too few activities the repeat is unavoidable */
function avoidIdenticalDay(blocks, hist, byCat) {
  const free = blocks.map((b, i) => (b.part ? -1 : i)).filter(i => i >= 0);   // learning/retrieval blocks keep their places
  if (blocks.length < 2) return;
  const sig = () => blocks.filter(b => b.part !== 'retrieve').map(b => b.activity).join('>');
  const seen = new Set(hist.filter(x => x.length).map(x => x.join('>')));
  if (!seen.has(sig())) return;
  const used = new Set(blocks.map(b => b.activity));
  const last = id => { for (let k = hist.length - 1; k >= 0; k--) if (hist[k].includes(id)) return hist.length - k; return 99; };
  for (let j = free.length - 1; j >= 0; j--) {
    const k = free[j], alt = byCat[blocks[k].category].filter(a => !used.has(a.id)).sort((x, y) => last(y.id) - last(x.id) || x.id.localeCompare(y.id))[0];
    if (!alt) continue;
    const before = blocks[k];
    blocks[k] = Object.assign({}, before, { activity: alt.id, game: alt.game, mode: alt.mode, domains: alt.domains, repeatReason: null });
    if (!seen.has(sig())) return;
    blocks[k] = before;
  }
  const keep = free.map(i => blocks[i]);
  for (let r = 1; r < keep.length; r++) { const rot = keep.slice(r).concat(keep.slice(0, r)); free.forEach((i, n) => { blocks[i] = rot[n]; }); if (!seen.has(sig())) return; }
  free.forEach((i, n) => { blocks[i] = keep[n]; });
  blocks.forEach(b => { b.repeatReason = b.repeatReason || 'limited_eligible_activities'; });
}
/* every activity repeated from the previous training day carries its justification (computed on the final day) */
function labelRepeats(blocks, yesterday, byCat) {
  const todayIds = blocks.map(b => b.activity);
  for (const b of blocks) {
    if (b.part === 'retrieve') { b.repeatReason = 'spaced_retrieval'; continue; }
    if (!yesterday.includes(b.activity)) { if (b.repeatReason !== 'limited_eligible_activities') b.repeatReason = null; continue; }
    b.repeatReason = b.repeat ? 'clinician_directed_repetition' : byCat[b.category].every(a => yesterday.includes(a.id) || todayIds.includes(a.id)) ? 'limited_eligible_activities' : 'variety_tradeoff';
  }
}
/* session structure: a familiar block first; one learnable memory block split into learning (early) and delayed retrieval (last).
   learning + retrieval seconds always equal the original block seconds. If the block is too short for both parts the
   activity runs unsplit (immediate recall within the same activity). */
export function structureDay(blocks, daySeconds, catalogue = {}) {
  if (!blocks.length) return blocks;
  const fam = blocks.findIndex(b => catalogue[b.activity] && catalogue[b.activity].familiar);
  if (fam > 0 && blocks.length >= 3) blocks.unshift(blocks.splice(fam, 1)[0]);
  if (blocks.length >= 3) blocks[0].role = 'introductory';
  if (daySeconds >= SPLIT_MIN_DAY_SECONDS && blocks.length >= 3) {
    const li = blocks.findIndex(b => LEARNABLE.includes(b.activity));
    if (li >= 0) {
      const at = li === 0 ? 0 : 1, b = blocks.splice(li, 1)[0], total = b.seconds;
      if (total >= 2 * MIN_PART_SECONDS) {
        const retrieve = Math.floor(total / 2), learn = total - retrieve;
        blocks.splice(at, 0, Object.assign({}, b, { part: 'learn', role: 'learning', seconds: learn, originalSeconds: total }));
        blocks.push(Object.assign({}, b, { part: 'retrieve', role: 'delayed_retrieval', seconds: retrieve, originalSeconds: total, repeatReason: 'spaced_retrieval' }));
      } else blocks.splice(at, 0, Object.assign(b, { role: 'learning_immediate_recall' }));
    }
  }
  return blocks;
}

/* participant's same-day revision: keep the planned order, trim to exactly `seconds`, keep learning linked to retrieval */
export const MIN_TRIM_SECONDS = 60;
export function trimBlocks(blocks, seconds) {
  const total = blocks.reduce((s, b) => s + b.seconds, 0);
  if (seconds >= total) return blocks.map(b => Object.assign({}, b));
  if (seconds <= 0) return [];
  const ret = blocks.find(b => b.part === 'retrieve'), rest = blocks.filter(b => b.part !== 'retrieve');
  const out = []; let left = seconds, reserved = null;
  for (const b of rest) {
    if (left <= 0) break;
    if (b.part === 'learn' && ret) {
      if (left >= b.seconds + ret.seconds) { out.push(Object.assign({}, b)); reserved = Object.assign({}, ret); left -= b.seconds + ret.seconds; continue; }
      const take = Math.min(left, b.seconds + ret.seconds);       // not enough time for learning + delayed retrieval: run the activity unsplit
      if (take >= MIN_TRIM_SECONDS || !out.length) { out.push(Object.assign({}, b, { part: null, role: 'learning_immediate_recall', seconds: take, trimmed: true })); left -= take; }
      continue;
    }
    const take = Math.min(left, b.seconds);
    if (take >= MIN_TRIM_SECONDS || !out.length) { out.push(Object.assign({}, b, take < b.seconds ? { seconds: take, trimmed: true } : {})); left -= take; }
    else break;   // a remainder too short for its own block is placed below
  }
  if (reserved) out.push(reserved);
  if (left > 0 && out.length) {
    /* never change a linked learning/retrieval pair: add the remainder to another block, or, if the pair is all that
       remains, run that activity unsplit for exactly the revised time */
    let j = -1; for (let i = out.length - 1; i >= 0; i--) if (out[i].part !== 'learn' && out[i].part !== 'retrieve') { j = i; break; }
    if (j >= 0) out[j] = Object.assign({}, out[j], { seconds: out[j].seconds + left, trimmed: true });
    else { const l = out.find(x => x.part === 'learn'); const tot = out.reduce((s2, x) => s2 + x.seconds, 0) + left; out.length = 0; out.push(Object.assign({}, l, { part: null, role: 'learning_immediate_recall', seconds: tot, trimmed: true })); }
  }
  out.forEach(b => { b.minutes = b.seconds / 60; });
  return out;
}

/* rolling allocation monitor over a list of week plans (and optional completed seconds per block ref) */
export function allocationMonitor(weeks, completedByRef = {}) {
  const cats = new Set(), row = {};
  let target = 0;
  for (const w of weeks) {
    if (!w || w.status !== 'OK') continue;
    target += w.weekSeconds;
    for (const c of Object.keys(w.allocation.targetSeconds)) { cats.add(c); const r = row[c] = row[c] || { category: c, intendedPct: 0, targetSeconds: 0, scheduledSeconds: 0, completedSeconds: 0, weeks: 0, reasons: new Set() }; r.targetSeconds += w.allocation.targetSeconds[c]; r.intendedPct += w.allocation.effective[c]; r.weeks++; }
    for (const c of w.allocation.redistributedFrom) { const r = row[c] = row[c] || { category: c, intendedPct: 0, targetSeconds: 0, scheduledSeconds: 0, completedSeconds: 0, weeks: 0, reasons: new Set() }; r.reasons.add('no eligible activity: share redistributed'); }
    for (const d of w.days) for (const b of d.blocks) { const r = row[b.category]; r.scheduledSeconds += b.seconds; r.completedSeconds += Math.min(b.seconds, completedByRef[b.ref] || 0); }
  }
  const sched = Object.values(row).reduce((s, r) => s + r.scheduledSeconds, 0), done = Object.values(row).reduce((s, r) => s + r.completedSeconds, 0);
  return SCHEDULED.filter(c => row[c]).map(c => {
    const r = row[c], intended = r.weeks ? r.intendedPct / r.weeks : 0, diff = r.scheduledSeconds - r.targetSeconds;
    if (Math.abs(diff) >= 1 && r.weeks) r.reasons.add(Math.abs(diff) < BLOCK_SECONDS ? 'block-length granularity (residual carried to the next week)' : 'block-length granularity over a short horizon');
    if (done < sched && r.completedSeconds < r.scheduledSeconds) r.reasons.add('not all scheduled time completed');
    return { category: c, intendedPct: round1(intended), targetSeconds: Math.round(r.targetSeconds), scheduledSeconds: r.scheduledSeconds, completedSeconds: Math.round(r.completedSeconds),
      scheduledPct: sched ? round1(100 * r.scheduledSeconds / sched) : null, completedPct: done ? round1(100 * r.completedSeconds / done) : null,
      differenceSeconds: Math.round(diff), differencePctPoints: sched ? round1(100 * r.scheduledSeconds / sched - intended) : null, reasons: [...r.reasons] };
  });
}
const round1 = x => Math.round(x * 10) / 10;
