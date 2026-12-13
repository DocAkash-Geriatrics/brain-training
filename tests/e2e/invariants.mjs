/* Behavioural invariants checked on the recorded events of one activity session (audit finding 7). Returns a list of problems. */
export function check(ev, strategy) {
  const bad = [], starts = ev.filter(e => e.type === 'block_start'), ends = ev.filter(e => e.type === 'block_end');
  const scored = ev.filter(e => e.type === 'trial' && e.phase === 'scored'), trans = ev.filter(e => e.type === 'difficulty_transition');
  let cur = null;
  for (const e of ev) { if (e.type === 'block_start') cur = e.level; if (e.type === 'trial' && e.phase === 'scored' && cur && e.level !== cur) bad.push(`trial ${e.trial} level ${e.level} in ${cur} block`); }
  for (const e of scored) if (e.displayedLevel != null && e.displayedLevel !== e.level) bad.push(`trial ${e.trial} displayed ${e.displayedLevel} recorded ${e.level}`);
  for (const e of ends) {
    if (e.correct > e.eligibleTrials) bad.push('correct > eligible');
    if (e.accuracy != null && e.accuracy > 1) bad.push('accuracy > 1');
    if (e.totalTrials != null && e.eligibleTrials + e.excluded.length !== e.totalTrials) bad.push(`eligible+excluded ≠ total in block ${e.block}`);
    if (e.decision === 'up' && e.eligibleTrials < 1) bad.push('increase without data');
  }
  for (let i = 0; i < starts.length - 1; i++) { const tr = trans.filter(x => x.ts <= starts[i + 1].ts).pop(); if (!tr || tr.final !== starts[i + 1].level) bad.push(`block ${i + 2} starts at ${starts[i + 1].level}, transition said ${tr && tr.final}`); }
  if (ev.filter(e => e.type === 'level_change').length !== trans.filter(x => x.changed).length) bad.push('level_change count ≠ actual changes');
  const st = ev.find(e => e.type === 'comprehension_status');
  if (!st) bad.push('no comprehension status');
  if (st && st.status !== 'demonstrated' && st.status !== 'not_applicable') {
    if (trans.some(t => t.finalIndex > t.fromIndex)) bad.push('increase despite unconfirmed comprehension');
    const ns = ev.find(e => e.type === 'next_start_level'); if (ns && trans.length && false) bad.push('');
  }
  if (strategy === 'zero' && (ends.some(e => e.decision === 'up') || trans.some(t => t.finalIndex > t.fromIndex))) bad.push('wrong answers produced an increase');
  if (strategy === 'perfect' && ends.some(e => e.decision === 'down')) bad.push('right answers produced a decrease');
  const end = ev.find(e => e.type === 'session_end'); if (!end || end.completed !== true) bad.push('session not completed');
  if (end && end.time && end.time.activeMs < 0) bad.push('negative active time');
  const sum = ev.find(e => e.type === 'session_summary');
  if (sum) for (const [k, v] of Object.entries(sum.derived || {})) if (v && typeof v === 'object' && 'status' in v && v.status !== 'ok' && v.value === 0) bad.push(`missing value ${k} written as 0`);
  return { bad, blocks: starts.map(s => s.level), comprehension: st && st.status, scored: scored.length, right: scored.filter(e => e.correct === true).length, wrong: scored.filter(e => e.correct === false).length };
}
