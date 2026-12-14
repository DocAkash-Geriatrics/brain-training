/* Daily prescription (10.5, 'daily-2.0'). The day's blocks are taken from the complete weekly plan (weekly.js, via the
   ledger), never regenerated from today's budget alone. Durations are integer seconds and sum exactly to the prescribed
   seconds. The planned prescription is a frozen snapshot; participant same-day choices produce a separate revision. */
import { plannedDay, revisedDay, timelineFromProgramme } from './ledger.js';

export const DAILY_VERSION = 'daily-2.0';
export const READINESS = [
  ['ready', ['Ready to practise', 'अभ्यास के लिए तैयार']], ['tired', ['A little tired', 'थोड़ा थका हुआ']],
  ['easier', ['I would like something easier', 'मुझे कुछ आसान चाहिए']], ['rest', ['I prefer to rest today', 'आज आराम करना चाहूँगा']]
];
export const BLOCK_MINUTES = 4;

/* timeline: a ledger timeline. For compatibility, a single-segment timeline is built from programme/config/minutes/pauses. */
export function prescription({ timeline = null, programme, config, iso, pid, minutes, pauses = [], durations = [], readiness = null, shorterTo = null, discontinuedOn = null }) {
  const tl = timeline || timelineFromProgramme({ pid, programme, config, minutes, pauses, durations, discontinuedOn });
  const planned = plannedDay(tl, iso);
  const out = revisedDay(planned, { readiness, shorterTo });
  out.version = DAILY_VERSION;
  if (out.blocks && out.blocks.length) out.sessions = splitSessions(out.blocks, (segConfig(tl, iso).sessionsPerDay) || 1);
  return out;
}
const segConfig = (tl, iso) => { let s = tl.segments[0]; for (const x of tl.segments) if (x.from <= iso) s = x; return s.config; };
/* group a day's blocks into N short sessions in order; learning and its delayed retrieval may fall in different sessions */
export function splitSessions(blocks, n) {
  if (n <= 1) return [blocks.map(b => b.ref)];
  const total = blocks.reduce((a, b) => a + (b.seconds ?? b.minutes * 60), 0), per = total / n, out = [[]]; let acc = 0;
  for (const b of blocks) { if (acc >= per * out.length - 1e-9 && out.length < n && out[out.length - 1].length) out.push([]); out[out.length - 1].push(b.ref); acc += (b.seconds ?? b.minutes * 60); }
  return out;
}
export function nextBlock(px, doneRefs) { return (px.blocks || []).find(b => !doneRefs.includes(b.ref)) || null; }
