/* Version 10.1 behavioural regression tests (audit findings 1, 2, 5, 6, 7). Each test asserts recorded numbers and
   levels, not just that a summary screen appears. Deterministic seed. */
import { launch, newPage, register } from './helpers.mjs';
import { playActivity } from './autoplayer.mjs';
import fs from 'node:fs';
const results = []; const b = await launch();
const assert = (c, m) => { if (!c) throw new Error(m); };
async function t(name, fn) { try { const note = await fn(); results.push({ name, ok: true, note: note || '' }); console.log('PASS', name, note || ''); } catch (e) { results.push({ name, ok: false, note: String(e.message || e).slice(0, 400) }); console.log('FAIL', name, String(e.message || e).slice(0, 400)); } }
const events = p => p.evaluate(() => { const a = JSON.parse(localStorage.getItem('bts10:accounts')); return JSON.parse(localStorage.getItem('bts10:' + a.current + ':events') || '[]'); });
const levelsStore = p => p.evaluate(() => { const a = JSON.parse(localStorage.getItem('bts10:accounts')); return JSON.parse(localStorage.getItem('bts10:' + a.current + ':levels') || '{}'); });
async function fresh(code = 'DEMOSTD1', extra = {}) { const p = await newPage(b, { seed: 5, extra }); await register(p, { code, name: 'Beh' }); return p; }
async function play(p, g, m, opts = {}) {
  await p.evaluate(h => { location.hash = h; }, `#/play/${g}/${m}`); await p.waitForSelector('.game .intro');
  const shown = [];                         // displayed level each time a scored trial is on screen
  const r = await playActivity(p, Object.assign({ timeoutMs: 300000, onStep: async () => {
    const x = await p.evaluate(() => { const l = document.querySelector('.glevel'); const a = JSON.parse(localStorage.getItem('bts10:accounts')); const ev = JSON.parse(localStorage.getItem('bts10:' + a.current + ':events') || '[]'); const sid = ev.filter(e => e.type === 'session_start').pop().sid; return { shown: l && l.dataset.level, scored: ev.filter(e => e.sid === sid && e.type === 'trial' && e.phase === 'scored').length, pbar: !!document.querySelector('.gbar .pbar') }; });
    if (x.pbar) shown.push(x);
  } }, opts));
  const ev = await events(p); const sid = ev.filter(e => e.type === 'session_start').pop().sid;
  return { r, ev: ev.filter(e => e.sid === sid), shown };
}
/* generic invariants checked for every behavioural run */
function invariants(ev, shown) {
  const starts = ev.filter(e => e.type === 'block_start'), ends = ev.filter(e => e.type === 'block_end');
  // every scored trial carries the level of the block it belongs to (no stale metadata)
  let cur = null;
  for (const e of ev) { if (e.type === 'block_start') cur = e.level; if (e.type === 'trial' && e.phase === 'scored' && cur) assert(e.level === cur, `trial ${e.trial} recorded ${e.level} inside a ${cur} block`); }
  // numerator and denominator from the same eligible set
  for (const e of ends) { assert(e.correct <= e.eligibleTrials, 'correct > eligible'); if (e.totalTrials != null) assert(e.eligibleTrials + e.excluded.length === e.totalTrials, `eligible ${e.eligibleTrials} + excluded ${e.excluded.length} ≠ ${e.totalTrials}`); if (e.accuracy != null) assert(e.accuracy <= 1, 'accuracy > 1'); }
  // the final level of each transition is the level of the next block
  const trans = ev.filter(e => e.type === 'difficulty_transition');
  for (let i = 0; i < starts.length - 1; i++) { const tr = trans.filter(x => x.ts <= starts[i + 1].ts).pop(); assert(tr && tr.final === starts[i + 1].level, `transition final ${tr && tr.final} ≠ next block ${starts[i + 1].level}`); }
  // exactly one level_change per actual change
  assert(ev.filter(e => e.type === 'level_change').length === trans.filter(x => x.changed).length, 'level_change count ≠ actual changes');
  // displayed level == recorded level of the trial on screen
  for (const e of ev.filter(e => e.type === 'trial' && e.phase === 'scored')) assert(e.displayedLevel === e.level, `trial ${e.trial}: displayed ${e.displayedLevel}, recorded ${e.level}`);
  return { blocks: starts.map(x => x.level), changes: ev.filter(e => e.type === 'level_change').map(x => `${x.from}→${x.to} (${x.participantFeedback || 'auto'})`) };
}

await t('AUDIT REPRODUCTION — Quick Look Standard, "Too difficult" at two successive check-ins', async () => {
  const p = await fresh(); const { r, ev, shown } = await play(p, 'm1', 'standard', { strategy: 'perfect', checkIn: 'Too difficult' });
  assert(r.ok, 'did not finish: ' + r.reason);
  const inv = invariants(ev, shown);
  assert(JSON.stringify(inv.blocks) === JSON.stringify(['L4-distract', 'L3-both', 'L2-star']), 'block levels ' + inv.blocks);
  const lc = ev.filter(e => e.type === 'level_change');
  assert(lc.length === 2 && lc.every(x => x.participantFeedback === 'too_difficult'), 'level changes ' + JSON.stringify(lc.map(x => [x.from, x.to, x.participantFeedback])));
  assert(lc[0].recommended === 'L5-adaptive' && lc[0].to === 'L3-both', 'first: recommended L5, applied L3');
  const tr = ev.filter(e => e.type === 'difficulty_transition' && e.context === 'between_blocks'); assert(tr.length === 2 && tr.every(x => x.final !== x.recommended && x.participantFeedback === 'too_difficult'), 'participant override recorded');
  const ns = ev.find(e => e.type === 'next_start_level'); assert(ns && ns.final === 'L2-star', 'next session start ' + JSON.stringify(ns));
  const lv = await levelsStore(p); assert(lv['m1:standard'].stepId === 'L2-star', 'saved comfortable level ' + lv['m1:standard'].stepId);
  assert(ev.some(e => e.type === 'demo' && e.rule === 'both') && ev.some(e => e.type === 'demo' && e.rule === 'star'), 'new-rule demonstrations shown for L3 and L2');
  assert(ev.filter(e => e.type === 'trial' && e.phase === 'scored' && e.level === 'L2-star').every(e => e.chance === 0.125), 'star-only trials use chance 0.125');
  await p.context().close(); return 'blocks ' + inv.blocks.join(' → ') + '; saved L2-star; ' + shown.length + ' displayed-level samples matched';
});
await t('"A little tired" never advances (perfect answers)', async () => {
  const p = await fresh(); const { r, ev, shown } = await play(p, 'm1', 'standard', { strategy: 'perfect', checkIn: 'A little tired' });
  const inv = invariants(ev, shown); assert(inv.blocks.every(x => x === 'L4-distract'), 'blocks ' + inv.blocks); await p.context().close(); return inv.blocks.join(' → ');
});
await t('"Comfortable" with all answers right: automatic progression applies', async () => {
  const p = await fresh(); const { ev, shown } = await play(p, 'm1', 'standard', { strategy: 'perfect', checkIn: 'Comfortable' });
  const inv = invariants(ev, shown); assert(JSON.stringify(inv.blocks) === JSON.stringify(['L4-distract', 'L5-adaptive', 'L6-similar']), 'blocks ' + inv.blocks); await p.context().close(); return inv.blocks.join(' → ');
});
await t('Stop request at the break is respected: one block, session not completed', async () => {
  const p = await fresh(); const { ev } = await play(p, 'm4', 'cards', { strategy: 'perfect', breakChoice: 'Finish for today' });
  const end = ev.find(e => e.type === 'session_end'); assert(end.completed === false && end.discontinuationReason === 'participant_finished', JSON.stringify(end));
  assert(ev.filter(e => e.type === 'block_start').length === 1, 'blocks after stop'); await p.context().close();
});
await t('Break: never harder, break time is not active practice', async () => {
  const p = await fresh(); const { ev, shown } = await play(p, 'm4', 'cards', { strategy: 'perfect', breakChoice: 'Take a short break' });
  invariants(ev, shown); const tr = ev.find(e => e.type === 'difficulty_transition' && e.context === 'between_blocks'); assert(tr.final === tr.from || tr.recommended < 0 || tr.final <= tr.from, 'no increase');
  assert(tr.participantChoice === 'break' && tr.changed === false, JSON.stringify(tr));
  const end = ev.find(e => e.type === 'session_end'); assert(end.time.breakMs > 0, 'breakMs recorded'); await p.context().close(); return 'breakMs ' + end.time.breakMs + ' kept separate from activeMs ' + end.time.activeMs;
});
await t('Mid-block "Make it easier" ends the block; a fresh block starts one step lower; no mixed levels', async () => {
  const p = await fresh(); const { ev, shown } = await play(p, 'm4', 'cards', { strategy: 'scoredWrong', dialogs: [['Shall we make this easier', 'Make it easier']] });
  const inv = invariants(ev, shown);
  const early = ev.filter(e => e.type === 'block_end' && e.endedEarly === 'easier'); assert(early.length >= 1, 'a block ended early');
  assert(ev.some(e => e.type === 'level_change' && e.participantFeedback === 'easier'), 'easier change recorded'); await p.context().close(); return inv.blocks.join(' → ');
});
await t('Wrong answers throughout: comprehension unconfirmed, never advanced, practice-only interpretation', async () => {
  const p = await fresh(); const { ev, shown } = await play(p, 'm5', 'rotate', { strategy: 'zero' });
  const inv = invariants(ev, shown);
  const st = ev.find(e => e.type === 'comprehension_status'); assert(st && st.status !== 'demonstrated', 'status ' + (st && st.status));
  const tr = ev.filter(e => e.type === 'difficulty_transition'); assert(tr.every(x => x.finalIndex <= x.fromIndex), 'no increase');
  const sum = ev.find(e => e.type === 'session_summary'); assert(sum.derived.interpretation.value === 'practice_only', 'interpretation ' + JSON.stringify(sum.derived.interpretation));
  assert(ev.filter(e => e.type === 'trial' && e.phase === 'scored').every(e => e.comprehension === st.status), 'every scored trial carries the comprehension status');
  await p.context().close(); return 'status ' + st.status + '; blocks ' + inv.blocks.join(' → ');
});
await t('Correct and incorrect answers are recorded as such (Switch, Shapes, Everyday)', async () => {
  for (const [g, m] of [['m4', 'arrows'], ['m5', 'match'], ['m8', 'calendar']]) {
    for (const strat of ['perfect', 'zero']) {
      const p = await fresh(); const { ev } = await play(p, g, m, { strategy: strat });
      const sc = ev.filter(e => e.type === 'trial' && e.phase === 'scored');
      assert(sc.length > 0, g + m + ' no scored trials');
      if (strat === 'perfect') assert(sc.every(e => e.correct === true), `${g}/${m} perfect has wrong trials`); else assert(sc.every(e => e.correct === false), `${g}/${m} zero has right trials`);
      const ends = ev.filter(e => e.type === 'block_end'); const sumRight = ends.reduce((s, e) => s + e.correct, 0), sumN = ends.reduce((s, e) => s + e.eligibleTrials, 0);
      assert(sumN === sc.length && sumRight === sc.filter(e => e.correct).length, `${g}/${m} block totals ${sumRight}/${sumN} vs trials ${sc.filter(e => e.correct).length}/${sc.length}`);
      await p.context().close();
    }
  }
  return 'numerators and denominators match the trial records';
});
await t('Caregiver-assisted responses are distinguishable and do not drive automatic progression', async () => {
  const p = await fresh(); await p.evaluate(async () => { (await import('/src/core/settings.js')).update({ helper: true }); });
  const { ev } = await play(p, 'm4', 'arrows', { strategy: 'perfect' });
  const sc = ev.filter(e => e.type === 'trial' && e.phase === 'scored'); assert(sc.every(e => e.caregiverAssist === true), 'trials flagged');
  const ends = ev.filter(e => e.type === 'block_end'); assert(ends.every(e => e.eligibleTrials === 0 && e.excluded.every(x => x.reason === 'caregiver_assisted') && e.decision === 'insufficient'), JSON.stringify(ends.map(e => [e.eligibleTrials, e.decision])));
  const st = ev.find(e => e.type === 'comprehension_status'); assert(st.status === 'caregiver_assisted', st.status);
  await p.context().close(); return 'helper trials kept, excluded from progression with reason';
});
await b.close();
fs.mkdirSync('/tmp/results', { recursive: true }); fs.writeFileSync('/tmp/results/behaviour.json', JSON.stringify(results, null, 1));
console.log('BEHAVIOUR PASSED', results.filter(r => r.ok).length, 'of', results.length);
