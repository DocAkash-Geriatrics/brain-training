/* 10.5 browser tests: daily progress and split sessions (EN/HI), no duplicate credit, daily variety, weekly schedule
   display, long absence and return, week 24 → 25 maintenance, fatigue, Phase 2 offline/reconnection/duplicates,
   combined and general pathways, seven screen widths. Synthetic data only; days are moved with a fixed fake clock. */
import { launch, newPage, register } from './helpers.mjs';
import { clinicLogin, step1, pathway, mocaSections } from './clinician.mjs';
import { playActivity } from './autoplayer.mjs';
import fs from 'node:fs'; import path from 'node:path'; import url from 'node:url';
const FIX = path.join(path.dirname(url.fileURLToPath(import.meta.url)), '..', 'fixtures');
const results = []; const b = await launch();
const assert = (c, m) => { if (!c) throw new Error(m); };
async function t(name, fn) { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; try { const n = await fn(); results.push({ name, ok: true, note: n || '' }); console.log('PASS', name, n || ''); } catch (e) { const at = (String(e.stack).match(/programme105.mjs:(\d+)/) || [])[1]; results.push({ name, ok: false, note: String(e.message || e).slice(0, 400) + ' @line ' + at }); console.log('FAIL', name, String(e.message || e).slice(0, 300), '@line', at); } }
const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png', fullPage: true }); };
const fieldByLabel = (p, label) => p.locator('.field', { has: p.locator('label', { hasText: label }) }).locator('input, select, textarea').first();
const acct = p => p.evaluate(() => JSON.parse(localStorage.getItem('bts10:accounts')).current);
const devEvents = p => p.evaluate(() => JSON.parse(localStorage.getItem('bts10:' + JSON.parse(localStorage.getItem('bts10:accounts')).current + ':events') || '[]'));
const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return iso(new Date(y, m - 1, d + n)); };
const TODAY = iso(new Date());
const at10 = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 10, 0, 0); };

/* clinician: MoCA-only (or C/D) workflow, then confirm a 7-day schedule from `start` with `minutes` and `sessions` */
async function programme(p, pseudonym, { start = TODAY, minutes = 15, sessions = 1, path: pw = 'A' } = {}) {
  await clinicLogin(p); await step1(p, { pseudonym }); await pathway(p, pw);
  if (pw === 'A' || pw === 'C') { await mocaSections(p, { vse: 5, naming: 3, attention: 6, language: 3, abstraction: 2, recall: 1, orientation: 6 }); await p.locator('input[type=date]').first().fill('2026-11-02'); }
  if (pw === 'C') { await p.setInputFiles('input[type=file]', path.join(FIX, 'synthetic-cantab-patient-e.pdf')); await p.waitForSelector('text=Found 5 of 5'); for (const k of ['pal', 'swm_err', 'swm_strat', 'mts_speed', 'mts_att']) await p.check(`[data-confirm=${k}]`); }
  const next = await p.getByRole('button', { name: /Save results and continue|Continue/ }).first(); await next.click(); await p.waitForSelector('text=step 4 of 8');
  for (const s of ['Save profile and continue', 'Continue', 'Continue to review']) { await p.getByRole('button', { name: s, exact: true }).click(); await p.waitForTimeout(150); }
  await p.waitForSelector('text=step 7 of 8');
  await fieldByLabel(p, 'Approving clinician').fill('AJ'); await p.getByRole('button', { name: 'Record decision' }).click(); await p.waitForSelector('text=step 8 of 8');
  await p.getByRole('button', { name: 'Generate participant access code' }).click(); await p.waitForSelector('[data-code]');
  const code = await p.getAttribute('[data-code]', 'data-code');
  await p.getByRole('button', { name: 'Existing participants' }).first().click();
  await p.locator('tr', { hasText: pseudonym }).getByRole('button', { name: 'Open' }).click(); await p.getByRole('button', { name: 'Active programme' }).click();
  await fieldByLabel(p, 'Scheduled days per week').selectOption('7');
  for (const d of ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']) await p.locator('label.check', { hasText: d }).locator('input').check();
  await fieldByLabel(p, 'Programme start date').fill(start); await fieldByLabel(p, 'Daily minutes').fill(String(minutes));
  await fieldByLabel(p, 'Sessions per day (split)').selectOption(String(sessions));
  await fieldByLabel(p, 'Clinician initials').fill('AJ'); await p.click('#savesched'); await p.waitForSelector('text=Programme schedule v2 (confirmed');
  return code;
}
async function device(p, code, name = 'Ramesh', language) { await p.evaluate(() => { localStorage.removeItem('bts10:accounts'); location.hash = '#/welcome'; }); await p.reload(); await register(p, Object.assign({ code, name }, language ? { language } : {})); }
async function home(p) { await p.evaluate(() => { location.hash = '#/home'; }); await p.reload(); await p.waitForTimeout(300); }
/* add prescribed seconds as the device itself would record them for a block (session_end) */
const addPrescribed = (p, ref, seconds, extra = {}) => p.evaluate(([ref, seconds, extra, td]) => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current, k = 'bts10:' + id + ':events', evs = JSON.parse(localStorage.getItem(k));
  evs.push(Object.assign({ eid: 'inj' + Math.random().toString(36).slice(2), type: 'session_end', localDate: td, ts: Date.now(), pid: id, pathway: 'prescribed', blockRef: ref, completed: false, discontinuationReason: 'left_to_home', time: { activeMs: seconds * 1000 } }, extra)); localStorage.setItem(k, JSON.stringify(evs)); }, [ref, seconds, extra, TODAY]);

let CODE15 = null;
await t('10.5 daily progress (English): counter, remaining time, continue or come back later, lists, split sessions, no duplicate credit', async () => {
  const p = await newPage(b); CODE15 = await programme(p, 'SYN-Q01', { sessions: 3 });
  await device(p, CODE15); await p.getByRole('button', { name: 'Ready to practise' }).click(); await p.waitForSelector('#startmine');
  assert(await p.isVisible('text=Part 1 of 3 for today'), 'split-session part shown');
  assert(await p.isVisible('text=About 15 minutes today.'), 'today minutes');
  /* play the first block for real */
  const first = await p.evaluate(() => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current; return JSON.parse(localStorage.getItem('bts10:' + id + ':events')).filter(e => e.type === 'prescription').pop().blocks[0]; });
  await p.click('#startmine'); await p.waitForSelector('.game .intro'); const r = await playActivity(p, { strategy: 'perfect', timeoutMs: 180000 }); assert(r.ok, 'block finished: ' + r.reason);
  await home(p); if (await p.$('.game')) await home(p);
  let ev = await devEvents(p); const done = ev.filter(e => e.type === 'session_end' && e.blockRef === first.ref);
  assert(done.length === 1 && done[0].pathway === 'prescribed' && (done[0].completed || done[0].endReason === 'time_budget_reached'), 'first block recorded once');
  /* top up the credited time to exactly 5 minutes as further device sessions would */
  const raw = ev.filter(e => e.type === 'session_end' && e.pathway === 'prescribed' && e.localDate === TODAY).reduce((a, e) => a + ((e.time.activeMs || 0) + (e.time.guidedMs || 0)) / 1000, 0);
  if (raw < 300) await addPrescribed(p, first.ref + '-extra', 300 - raw);
  await home(p);
  assert((await p.locator('#progresstext').innerText()).trim() === '5 of 15 minutes completed today. 10 minutes remaining.', 'counter: ' + await p.locator('#progresstext').innerText());
  /* 10.6: the redundant question sentence was removed; the choice is offered by the two buttons */
  assert(await p.isVisible('#startmine:has-text("CONTINUE MY ACTIVITIES")') && await p.isVisible('#later:has-text("Come back later")'), 'continue or come back later');
  assert(await p.isVisible('text=CONTINUE MY ACTIVITIES') && await p.isVisible('#later'), 'resume and later');
  assert(await p.locator('.donelist li').count() === 1, 'one completed activity listed'); const left = await p.locator('.leftlist li').count(); assert(left >= 2, 'remaining activities listed: ' + left);
  await shot(p, 'v105-en-progress');
  /* refresh: nothing changes (no duplicate credit) */
  const before = await p.locator('#progresstext').innerText(); await p.reload(); await p.waitForTimeout(400); await p.reload(); await p.waitForTimeout(400);
  assert(await p.locator('#progresstext').innerText() === before, 'counter unchanged after refresh');
  ev = await devEvents(p); assert(new Set(ev.map(e => e.eid)).size === ev.length, 'no duplicate events');
  /* the completed block cannot be restarted for credit */
  const [fg, fm] = first.activity.split(':');
  await p.evaluate(([ref, d, g, m, part]) => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current; localStorage.setItem('bts10:' + id + ':activeBlock', JSON.stringify({ ref, iso: d, game: g, mode: m, part })); location.hash = '#/play/' + g + '/' + m + (part ? '/' + part : ''); }, [first.ref, TODAY, fg, fm, first.part || null]);
  await p.waitForSelector('.game .intro'); await p.waitForTimeout(300);
  const st = (await devEvents(p)).filter(e => e.type === 'session_start').pop();
  assert(st.pathway === 'optional' && !st.blockRef, 'a completed block reopened runs as optional practice: ' + st.pathway);
  await home(p); if (await p.$('.game')) await home(p);
  /* optional practice is separate */
  await p.evaluate(td => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current, k = 'bts10:' + id + ':events', evs = JSON.parse(localStorage.getItem(k)); evs.push({ eid: 'opt1', type: 'session_end', localDate: td, ts: Date.now(), pid: id, pathway: 'optional', completed: true, time: { activeMs: 120000 } }); localStorage.setItem(k, JSON.stringify(evs)); }, TODAY);
  await home(p); assert(await p.isVisible('text=Optional practice today: 2 minutes (extra, not part of your plan).'), 'optional shown separately');
  assert((await p.locator('#progresstext').innerText()).startsWith('5 of 15'), 'optional does not change the prescribed counter');
  await p.click('#later'); await p.waitForSelector('text=See you later today'); assert(await p.isVisible('text=Your progress is saved'), 'come back later');
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | ')); await p.context().close();
});
await t('10.5 daily progress (Hindi): natural Hindi counter and continue question', async () => {
  const p = await newPage(b); const code = await programme(p, 'SYN-Q02');
  await device(p, code, 'सरला', 'हिंदी'); await p.getByRole('button', { name: 'अभ्यास के लिए तैयार' }).click(); await p.waitForSelector('#startmine');
  const ref = await p.evaluate(() => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current; return JSON.parse(localStorage.getItem('bts10:' + id + ':events')).filter(e => e.type === 'prescription').pop().blocks[0].ref; });
  await addPrescribed(p, ref, 300, { completed: true, discontinuationReason: null });
  await home(p);
  assert((await p.locator('#progresstext').innerText()).trim() === 'आज 15 में से 5 मिनट पूरे हुए। 10 मिनट बाकी हैं।', 'Hindi counter: ' + await p.locator('#progresstext').innerText());
  assert(await p.isVisible('text=मेरी गतिविधियाँ जारी रखें') && await p.isVisible('text=बाद में आऊँगा'), 'Hindi actions');
  await shot(p, 'v105-hi-progress'); assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | ')); await p.context().close();
});
await t('10.5 daily variety, weekly schedule display (participant and clinician) and fatigue adjustment across days', async () => {
  const p = await newPage(b); const code = await programme(p, 'SYN-Q03', { minutes: 15 });
  await p.clock.setFixedTime(at10(TODAY)); await device(p, code);
  const lists = [];
  for (let d = 0; d < 3; d++) {
    await p.clock.setFixedTime(at10(addDays(TODAY, d))); await home(p);
    await p.getByRole('button', { name: d === 2 ? 'A little tired' : 'Ready to practise' }).click(); await p.waitForSelector('#startmine');
    lists.push(await p.locator('.leftlist li').allInnerTexts());
    if (d === 2) assert(+(await p.locator('#todaymins').innerText()).match(/\d+/)[0] <= 10, 'tired → lighter session');
  }
  assert(lists[0].join('|') !== lists[1].join('|'), 'day 1 and day 2 differ'); assert(lists[1].join('|') !== lists[2].join('|') || lists[2].length < lists[1].length, 'day 2 and day 3 differ');
  await p.evaluate(() => { location.hash = '#/routine'; }); await p.waitForSelector('#weekplan');
  assert(await p.locator('#weekplan li').count() === 7, 'participant weekly schedule has 7 days'); await shot(p, 'v105-en-routine');
  await p.clock.setFixedTime(at10(addDays(TODAY, 2)));
  await p.evaluate(() => { location.hash = '#/clinic'; }); await p.reload(); await clinicLogin(p);
  await p.getByRole('button', { name: 'Existing participants' }).first().click(); await p.locator('tr', { hasText: 'SYN-Q03' }).getByRole('button', { name: 'Open' }).click();
  await p.getByRole('button', { name: 'Adherence and tolerance' }).click(); await p.waitForSelector('#weekschedule');
  assert(await p.locator('#weekschedule tr').count() === 8, 'clinician weekly schedule table'); assert(await p.isVisible('#allocmonitor') || await p.isVisible('text=No completed programme week yet.'), 'allocation monitor present');
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | ')); await p.context().close(); return lists.map(l => l.length).join('/');
});
await t('10.5 long-term absence and return: 120 days back-filled once each, no duplicates after refresh', async () => {
  const p = await newPage(b); const start = addDays(TODAY, -120); const code = await programme(p, 'SYN-Q04', { start });
  await device(p, code); await p.waitForSelector('text=How are you feeling today?');
  assert(await p.isVisible('text=Week 18 of your programme'), 'week 18 shown');
  let rx = (await devEvents(p)).filter(e => e.type === 'prescription');
  assert(rx.length === 121 && new Set(rx.map(e => e.localDate)).size === 121, 'ledger days: ' + rx.length);
  assert(rx.every(e => e.plannedSeconds === 900 && e.blocks.reduce((a, x) => a + x.seconds, 0) === 900), 'every day 900 s, blocks sum exactly');
  assert(rx.filter(e => e.backfilled).length === 120, 'absent days flagged back-filled');
  await p.reload(); await p.waitForTimeout(400); await p.reload(); await p.waitForTimeout(400);
  rx = (await devEvents(p)).filter(e => e.type === 'prescription'); assert(rx.length === 121, 'no duplicates after refresh');
  await p.waitForTimeout(1500); const server = await p.evaluate(() => JSON.parse(localStorage.getItem('bts10:mockdb')).events.filter(e => e.type === 'prescription').length);
  assert(server === 121, 'server received the ledger once: ' + server);
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | ')); await p.context().close();
});
await t('10.5 week 24 → week 25 maintenance transition', async () => {
  const p = await newPage(b); const start = addDays(TODAY, -167); const code = await programme(p, 'SYN-Q05', { start });
  await p.clock.setFixedTime(at10(TODAY)); await device(p, code); await p.waitForSelector('text=Week 24 of your programme');
  await p.clock.setFixedTime(at10(addDays(TODAY, 1))); await home(p); await p.waitForSelector('text=Your maintenance programme');
  const rx = (await devEvents(p)).filter(e => e.type === 'prescription'); const last = rx[rx.length - 1];
  assert(last.week === 25 && last.maintenance === true, 'ledger marks week 25 as maintenance'); assert(new Set(rx.map(e => e.localDate)).size === rx.length, 'no duplicates');
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | ')); await p.context().close();
});
await t('10.5 offline with a Phase 2 programme: practice offline, reconnect, events delivered once', async () => {
  const p = await newPage(b); const code = await programme(p, 'SYN-Q06'); await device(p, code); await p.waitForTimeout(1500);
  const id = await acct(p);
  await p.context().setOffline(true);
  await p.getByRole('button', { name: 'Ready to practise' }).click(); await p.waitForSelector('#startmine');
  await p.click('#startmine'); await p.waitForSelector('.game .intro'); const r = await playActivity(p, { strategy: 'perfect', timeoutMs: 180000 }); assert(r.ok, 'offline block: ' + r.reason);
  await p.waitForTimeout(1200);
  const pend = await p.evaluate(id => JSON.parse(localStorage.getItem('bts10:' + id + ':outbox') || '[]').length, id); assert(pend > 0, 'events queued offline: ' + pend);
  const srv0 = await p.evaluate(() => JSON.parse(localStorage.getItem('bts10:mockdb')).events.filter(e => e.type === 'readiness').length); assert(srv0 === 0, 'nothing sent while offline');
  await p.context().setOffline(false); await home(p); await p.waitForTimeout(2500); await home(p); await p.waitForTimeout(2500);
  const srv = await p.evaluate(id => { const evs = JSON.parse(localStorage.getItem('bts10:mockdb')).events.filter(e => e.pid === id); return { n: evs.length, u: new Set(evs.map(e => e.eid)).size, readiness: evs.filter(e => e.type === 'readiness').length, ends: evs.filter(e => e.type === 'session_end' && e.pathway === 'prescribed').length, rx: evs.filter(e => e.type === 'prescription').length }; }, id);
  assert(srv.n === srv.u, 'no duplicate events at the server'); assert(srv.readiness === 1 && srv.ends === 1 && srv.rx === 1, 'delivered once: ' + JSON.stringify(srv));
  const out = await p.evaluate(id => JSON.parse(localStorage.getItem('bts10:' + id + ':outbox') || '[]').length, id); assert(out === 0, 'outbox empty');
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | ')); await p.context().close();
});
await t('10.5 combined (MoCA + CANTAB) and general (function-based) pathways register and run a programme', async () => {
  for (const [pw, ps] of [['C', 'SYN-Q07'], ['D', 'SYN-Q08']]) {
    const p = await newPage(b); const code = await programme(p, ps, { path: pw }); await device(p, code);
    await p.getByRole('button', { name: 'Ready to practise' }).click(); await p.waitForSelector('#startmine');
    const plan = await p.evaluate(() => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current; return JSON.parse(localStorage.getItem('bts10:' + id + ':profile')).plan; });
    assert(!JSON.stringify(plan).match(/moca|cantab|percentile/i), pw + ': no assessment data on the device');
    assert(plan.programme.timeline && plan.programme.timeline.segments.length >= 1, pw + ': versioned timeline on device');
    assert(p.errors.length === 0, pw + ' page errors: ' + p.errors.join(' | ')); await p.context().close();
  }
});
await t('10.5 clinical programme screens at 320, 360, 390, 430, 768, 1024 and 1280 px: no horizontal overflow', async () => {
  const p = await newPage(b, { width: 1280, height: 900 }); const code = await programme(p, 'SYN-Q09', { sessions: 2 });
  await p.evaluate(() => { location.hash = '#/clinic'; }); await p.reload(); await clinicLogin(p);
  await p.getByRole('button', { name: 'Existing participants' }).first().click(); await p.locator('tr', { hasText: 'SYN-Q09' }).getByRole('button', { name: 'Open' }).click();
  const bad = [];
  for (const tab of ['Active programme', 'Adherence and tolerance']) { await p.getByRole('button', { name: tab }).click(); await p.waitForTimeout(700);
    for (const w of [320, 360, 390, 430, 768, 1024, 1280]) { await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(120); const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (o > 2) bad.push(`${tab}@${w}:${o}`); } }
  await p.setViewportSize({ width: 390, height: 844 }); await device(p, code);
  await p.getByRole('button', { name: 'Ready to practise' }).click(); await p.waitForSelector('#startmine');
  const ref = await p.evaluate(() => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current; return JSON.parse(localStorage.getItem('bts10:' + id + ':events')).filter(e => e.type === 'prescription').pop().blocks[0].ref; });
  await addPrescribed(p, ref, 240, { completed: true, discontinuationReason: null }); await home(p);
  for (const [route, label] of [['#/home', 'home'], ['#/routine', 'routine']]) { await p.evaluate(r => { location.hash = r; }, route); await p.waitForTimeout(300);
    for (const w of [320, 360, 390, 430, 768, 1024, 1280]) { await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(120); const o = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); if (o > 2) bad.push(`${label}@${w}:${o}`); if (w === 320 && label === 'home') await shot(p, 'v105-en-progress-320'); } }
  assert(!bad.length, 'overflow: ' + bad.join(', '));
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | ')); await p.context().close();
});
await b.close();
fs.mkdirSync('/tmp/results', { recursive: true }); fs.writeFileSync('/tmp/results/programme105.json', JSON.stringify(results, null, 1));
console.log('PROGRAMME105 PASSED', results.filter(r => r.ok).length, 'of', results.length);
