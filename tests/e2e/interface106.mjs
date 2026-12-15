/* 10.6 browser tests: interface options (clinician choice, device adjustment), simplified and supported home and
   activity screens, combined check-in, completion message, welcome back, offline note, review environment.
   Synthetic data only. */
import { launch, newPage } from './helpers.mjs';
import { programme, device, home, devEvents, addPrescribed, TODAY } from './programme-helpers.mjs';
import { clinicLogin } from './clinician.mjs';
import { playActivity } from './autoplayer.mjs';
import fs from 'node:fs';
const results = []; const b = await launch();
const assert = (c, m) => { if (!c) throw new Error(m); };
async function t(name, fn) { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; try { const n = await fn(); results.push({ name, ok: true, note: n || '' }); console.log('PASS', name, n || ''); } catch (e) { const at = (String(e.stack).match(/interface106.mjs:(\d+)/) || [])[1]; results.push({ name, ok: false, note: String(e.message || e).slice(0, 400) + ' @line ' + at }); console.log('FAIL', name, String(e.message || e).slice(0, 300), '@line', at); } }
const blocksToday = p => p.evaluate(() => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current; return JSON.parse(localStorage.getItem('bts10:' + id + ':events')).filter(e => e.type === 'prescription').pop().blocks; });
const BASE = (process.env.BTS_URL || 'http://localhost:8765/').replace(/\/$/, '');

await t('10.6 clinician sets Supported: device plan, helper guidance, one primary action, minimal navigation, combined check-in, back to plan', async () => {
  const p = await newPage(b);
  /* the interface select shows a suggestion from support needs only */
  const code = await programme(p, 'SYN-UI-01', { ui: 'supported' });
  const plan = await p.evaluate(c => JSON.parse(localStorage.getItem('bts10:mockdb')).plans[c], code);
  assert(plan.interface === 'supported' && plan.programme.prefs.interface === 'supported', 'interface in device plan: ' + plan.interface);
  await device(p, code);
  assert(await p.isVisible('#helpertip'), 'helper guidance on readiness'); assert(!(await p.isVisible('text=I would like something easier')), 'fewer readiness choices');
  await p.getByRole('button', { name: 'Ready to practise' }).click(); await p.waitForSelector('#startmine');
  assert(await p.isVisible('text=More options (for the helper)') && !(await p.isVisible('text=Other activities')), 'minimal navigation');
  assert(await p.isVisible('#thisactivity') && await p.isVisible('#todaymins'), 'this activity vs whole plan');
  assert(!(await p.isVisible('#shorter')), 'no shorter-session choice competing with the primary action');
  const primaries = await p.evaluate(() => [...document.querySelectorAll('main .btn.primary')].filter(e => e.offsetParent).length); assert(primaries === 1, 'one primary action: ' + primaries);
  await p.click('#startmine'); await p.waitForSelector('.game .intro');
  const ctrl = await p.locator('.gctrl button').allInnerTexts(); assert(ctrl.length === 2, 'Pause and Help only: ' + ctrl.join('|'));
  assert(await p.isVisible('.game .helpertip'), 'helper guidance on instructions');
  const r = await playActivity(p, { strategy: 'perfect', timeoutMs: 180000, dialogs: [['How is it going', 'I am a little tired']] }); assert(r.ok, 'played: ' + r.reason);
  assert(await p.isVisible("text=Back to today's plan") && (await p.locator('.summary button').count()) === 1, 'single completion action');
  const ev = await devEvents(p);
  const bc = ev.filter(e => e.type === 'block_choice' && e.merged); if (bc.length) { assert(ev.some(e => e.type === 'check_in' && e.merged && e.response === 'tired'), 'tired recorded as check-in'); assert(ev.some(e => e.type === 'break_start'), 'short rest taken'); }
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | ')); await p.context().close(); return bc.length ? 'combined check-in used' : 'single-block activity (no check-in)';
});
await t('10.6 device adjustment: Settings changes the interface; Simplified folds lists and navigation; event recorded', async () => {
  const p = await newPage(b); const code = await programme(p, 'SYN-UI-02'); await device(p, code);
  await p.evaluate(() => { location.hash = '#/settings'; }); await p.waitForSelector('#ui-simplified'); await p.click('#ui-simplified'); await p.waitForTimeout(300);
  assert((await p.locator('#ui-simplified').innerText()).includes('✓'), 'selected');
  const ev = await devEvents(p); assert(ev.some(e => e.type === 'interface_changed' && e.to === 'simplified' && e.from === 'standard'), 'interface_changed event');
  await home(p); assert(!(await p.isVisible('text=I would like something easier')), 'simplified readiness');
  await p.getByRole('button', { name: 'Ready to practise' }).click(); await p.waitForSelector('#startmine');
  assert(await p.isVisible("text=See today's activities") && !(await p.isVisible('.leftlist')), 'lists folded');
  assert(await p.isVisible('text=More options') && !(await p.isVisible('.week')), 'navigation folded, no week strip');
  assert(await p.evaluate(() => document.documentElement.classList.contains('ui-simplified')), 'class applied');
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | ')); await p.context().close();
});
await t('10.6 completion message never says minutes remain when every activity is done; welcome back after an absence; offline note', async () => {
  const p = await newPage(b); const code = await programme(p, 'SYN-UI-03'); await device(p, code);
  await p.getByRole('button', { name: 'Ready to practise' }).click(); await p.waitForSelector('#startmine');
  const blocks = await blocksToday(p); for (const bl of blocks) await addPrescribed(p, bl.ref, 60, { completed: true, discontinuationReason: null });
  await home(p); await p.waitForSelector("text=You have completed today's planned activities.");
  const txt = await p.locator('#progresstext').innerText(); assert(/All of today's activities are done/.test(txt) && !/remaining/.test(txt), 'completion text: ' + txt);
  await p.evaluate(() => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current, k = 'bts10:' + id + ':events'; const evs = JSON.parse(localStorage.getItem(k)).map(e => e.type === 'session_end' ? Object.assign(e, { ts: Date.now() - 9 * 864e5 }) : e); localStorage.setItem(k, JSON.stringify(evs)); });
  await home(p); assert(await p.isVisible('#welcomeback'), 'welcome back shown'); assert(!(await p.isVisible('text=/missed/i')), 'no mention of missed days');
  await p.context().setOffline(true); await p.evaluate(() => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current, k = 'bts10:' + id + ':outbox'; const o = JSON.parse(localStorage.getItem(k) || '[]'); o.push({ eid: 'p1', type: 'app_open', ts: Date.now() }); localStorage.setItem(k, JSON.stringify(o)); location.hash = '#/progress'; });
  await p.waitForTimeout(200); await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForTimeout(500);
  assert(await p.isVisible('#offlinenote'), 'offline note on the programme home'); await p.context().setOffline(false);
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | ')); await p.context().close();
});
await t('10.6 review environment: every mode opens; deterministic items; Hindi, interfaces, levels, helper and text controls', async () => {
  const p = await newPage(b, { width: 1280, height: 900 });
  const { GAMES_INDEX } = await import('./review-index.mjs');
  for (const m of GAMES_INDEX) { await p.goto(`${BASE}/review.html?mode=${m.id}&panel=0`); await p.waitForSelector('.game .intro', { timeout: 15000 }); }
  const first = async () => { await p.goto(`${BASE}/review.html?mode=m2:shopping&level=1&seed=99&panel=0&speed=8`); await p.waitForSelector('.game .intro'); await p.evaluate(() => window.__review.toScored()); await p.waitForTimeout(300); return p.locator('.stage').innerText(); };
  const a = await first(), c = await first(); assert(a === c, 'deterministic for the same seed');
  await p.goto(`${BASE}/review.html?mode=m5:pattern&lang=hi&ui=supported&level=2&helper=1&text=1.5`); await p.waitForSelector('.game .intro');
  assert(await p.evaluate(() => document.documentElement.lang === 'hi' && document.documentElement.classList.contains('ui-supported')), 'Hindi and supported applied');
  assert((await p.locator('#rv-level option').count()) === 6 && (await p.locator('#rv-level').inputValue()) === '2', 'level select');
  assert(await p.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--text-scale').trim() === '1.5'), 'enlarged text');
  const acc = await p.evaluate(() => JSON.parse(localStorage.getItem('bts10:accounts')).list.find(x => x.id === 'review-demo')); assert(acc, 'synthetic review profile');
  const sent = await p.evaluate(() => (JSON.parse(localStorage.getItem('bts10:mockdb') || '{"events":[]}').events || []).filter(e => e.pid === 'review-demo').length); assert(sent === 0, 'review sessions are not sent to the clinic: ' + sent);
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | ')); await p.context().close(); return GAMES_INDEX.length + ' modes opened';
});
await t('10.6 combined check-in between blocks (Simplified and Supported): options, short rest, same values recorded', async () => {
  const p = await newPage(b, { width: 390, height: 844 });
  for (const [ui, n] of [['supported', 4], ['simplified', 5]]) {
    await p.goto(`${BASE}/review.html?mode=m5:match&ui=${ui}&path=free&panel=0&speed=8`); await p.waitForSelector('.game .intro');
    await p.evaluate(() => window.__review.toBlockEnd()); await p.waitForSelector('.scrim .dialog');
    assert((await p.locator('.scrim h2').innerText()) === 'How is it going?', ui + ' title');
    const opts = await p.locator('.scrim button').allInnerTexts(); assert(opts.length === n, ui + ' options: ' + opts.join('|'));
    assert(opts.includes('I do not feel well') && opts.includes('Finish for today'), ui + ' safety and finish kept');
    await p.getByRole('button', { name: 'I am a little tired — short rest' }).click(); await p.waitForSelector('text=Rest your eyes');
    const ev = await p.evaluate(() => JSON.parse(localStorage.getItem('bts10:review-demo:events')));
    assert(ev.some(e => e.type === 'check_in' && e.merged && e.response === 'tired') && ev.some(e => e.type === 'block_choice' && e.merged && e.choice === 'tired'), ui + ' recorded');
  }
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | ')); await p.context().close();
});
await b.close();
fs.mkdirSync('/tmp/results', { recursive: true }); fs.writeFileSync('/tmp/results/interface106.json', JSON.stringify(results, null, 1));
console.log('INTERFACE106 PASSED', results.filter(r => r.ok).length, 'of', results.length);
