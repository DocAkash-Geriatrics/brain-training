/* Plays every mode of every activity with a given strategy and records the outcome. */
import { launch, newPage, register } from './helpers.mjs';
import { playActivity } from './autoplayer.mjs';
import { check } from './invariants.mjs';
const strategy = process.argv[2] || 'perfect', only = process.argv[3] || null, language = process.argv[4] || 'English';
const b = await launch(); const p = await newPage(b, { seed: strategy === 'zero' ? 3 : 11 });
await register(p, { code: 'DEMOSTD1', name: 'Test' + strategy, language });
const modes = await p.evaluate(async () => { const r = await import('/src/games/registry.js'); return r.GAMES.flatMap(g => g.modes.map(m => [g.id, m.id])); });
const results = [];
for (const [g, m] of modes) {
  if (only && !only.split(',').some(o => (g + '/' + m).startsWith(o))) continue;
  p.errors.length = 0;
  await p.evaluate(h => { location.hash = h; }, `#/play/${g}/${m}`);
  await p.waitForSelector('.game .intro');
  const r = await playActivity(p, { strategy, timeoutMs: 240000 });
  const shot = `/tmp/shots/${strategy}-${g}-${m}.png`;
  await p.screenshot({ path: shot });
  const summary = await p.evaluate(() => { const ev = JSON.parse(localStorage.getItem('bts10:' + JSON.parse(localStorage.getItem('bts10:accounts')).current + ':events') || '[]'); const s = ev.filter(e => e.type === 'session_summary').pop(); const end = ev.filter(e => e.type === 'session_end').pop(); return { derived: s && s.derived, end: end && { completed: end.completed, reason: end.discontinuationReason } }; });
  const nullText = await p.evaluate(() => /\bnull\b|\bundefined\b|NaN/.test(document.querySelector('.summary')?.innerText || ''));
  const allEv = await p.evaluate(() => JSON.parse(localStorage.getItem('bts10:' + JSON.parse(localStorage.getItem('bts10:accounts')).current + ':events') || '[]'));
  const sid = allEv.filter(e => e.type === 'session_start').pop().sid;
  const inv = check(allEv.filter(e => e.sid === sid), strategy);
  results.push({ g, m, ok: r.ok && !p.errors.length && !nullText && !inv.bad.length, reason: r.reason, ms: r.ms, errors: p.errors.slice(0, 3), nullText, end: summary.end, behaviour: inv });
  console.log(JSON.stringify(results[results.length - 1]));
  if (!r.ok) { await p.screenshot({ path: `/tmp/shots/STUCK-${strategy}-${g}-${m}.png` }); }
  await p.evaluate(() => { location.hash = '#/home'; });
  await p.waitForTimeout(300);
  // if still in a game (stuck), reload
  if (await p.$('.game')) { await p.goto(p.url().split('#')[0] + '#/home'); await p.waitForTimeout(500); }
}
const fs = await import('fs'); fs.mkdirSync('/tmp/results', { recursive: true }); fs.writeFileSync(`/tmp/results/${strategy}${only ? '-' + only.replace(/\//g, '_') : ''}.json`, JSON.stringify(results, null, 1));
console.log('PASSED', results.filter(r => r.ok).length, 'of', results.length);
await b.close();
