/* 10.4 browser tests: adaptive daily training, participant home, prescribed vs optional pathway, schedule and pauses,
   longitudinal clinician dashboard. Synthetic data only. Run with a server at BTS_URL (repo root). */
import { launch, newPage, register } from './helpers.mjs';
import { clinicLogin, step1, pathway, mocaSections } from './clinician.mjs';
import { playActivity } from './autoplayer.mjs';
import fs from 'node:fs';
const results = []; const b = await launch();
const assert = (c, m) => { if (!c) throw new Error(m); };
async function t(name, fn) { if (process.env.ONLY && !name.includes(process.env.ONLY)) return; try { const n = await fn(); results.push({ name, ok: true, note: n || '' }); console.log('PASS', name, n || ''); } catch (e) { const at = (String(e.stack).match(/programme.mjs:(\d+)/) || [])[1]; results.push({ name, ok: false, note: String(e.message || e).slice(0, 400) + ' @line ' + at }); console.log('FAIL', name, String(e.message || e).slice(0, 300), '@line', at); } }
const shot = async (p, n) => { if (process.env.SHOTS) await p.screenshot({ path: process.env.SHOTS + '/' + n + '.png', fullPage: true }); };
const fieldByLabel = (p, label) => p.locator('.field', { has: p.locator('label', { hasText: label }) }).locator('input, select, textarea').first();
const devEvents = p => p.evaluate(() => JSON.parse(localStorage.getItem('bts10:' + JSON.parse(localStorage.getItem('bts10:accounts')).current + ':events') || '[]'));
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

async function clinicianProgramme(p, pseudonym) {
  await clinicLogin(p); await step1(p, { pseudonym }); await pathway(p, 'A');
  await mocaSections(p, { vse: 5, naming: 3, attention: 6, language: 3, abstraction: 2, recall: 1, orientation: 6 }); await p.fill('input[type=date]', '2026-11-02');
  await p.getByRole('button', { name: 'Save results and continue' }).click(); await p.waitForSelector('text=step 4 of 8');
  await p.getByRole('button', { name: 'Save profile and continue' }).click(); await p.waitForSelector('text=step 5 of 8');
  await p.getByRole('button', { name: 'Continue', exact: true }).click(); await p.waitForSelector('text=step 6 of 8');
  await p.getByRole('button', { name: 'Continue to review' }).click(); await p.waitForSelector('text=step 7 of 8');
  await fieldByLabel(p, 'Approving clinician').fill('AJ'); await p.getByRole('button', { name: 'Record decision' }).click(); await p.waitForSelector('text=step 8 of 8');
  await p.getByRole('button', { name: 'Generate participant access code' }).click(); await p.waitForSelector('[data-code]');
  const code = await p.getAttribute('[data-code]', 'data-code');
  /* confirm the proposed schedule: every day, so the test day is always a training day */
  await p.getByRole('button', { name: 'Existing participants' }).first().click();
  await p.locator('tr', { hasText: pseudonym }).getByRole('button', { name: 'Open' }).click(); await p.getByRole('button', { name: 'Active programme' }).click();
  assert(await p.isVisible('text=Programme schedule v1 (proposed'), 'schedule proposed from template');
  await fieldByLabel(p, 'Scheduled days per week').selectOption('7');
  for (const d of ['Sat', 'Sun']) await p.locator('label.check', { hasText: d }).locator('input').check();
  await fieldByLabel(p, 'Programme start date').fill(today()); await fieldByLabel(p, 'Daily minutes').fill('15');
  await fieldByLabel(p, 'Clinician initials').fill('AJ'); await p.click('#savesched'); await p.waitForSelector('text=Programme schedule v2 (confirmed');
  return code;
}

let CODE = null;
await t('10.4 English: readiness check, week of programme, shorter session, prescribed pathway, completion, routine, optional practice, pause', async () => {
  const p = await newPage(b); CODE = await clinicianProgramme(p, 'SYN-P01');
  const plan = await p.evaluate(c => JSON.parse(localStorage.getItem('bts10:mockdb')).plans[c], CODE);
  assert(plan.programme.config && plan.programme.config.daysPerWeek === 7 && plan.programme.minutes === 15, 'device receives schedule config: ' + JSON.stringify(plan.programme.config).slice(0, 160));
  assert(!JSON.stringify(plan).match(/moca|cantab|percentile/i), 'no assessment data in the device plan');
  await p.evaluate(() => { localStorage.removeItem('bts10:accounts'); location.hash = '#/welcome'; }); await p.reload(); await register(p, { code: CODE, name: 'Ramesh' });
  assert(await p.isVisible('text=How are you feeling today?'), 'readiness check'); await shot(p, 'device-en-readiness');
  for (const x of ['Ready to practise', 'A little tired', 'I would like something easier', 'I prefer to rest today']) assert(await p.isVisible(`text=${x}`), x);
  await p.getByRole('button', { name: 'A little tired' }).click();
  await p.waitForSelector('text=Week 1 of your programme');
  const mins = +(await p.locator('text=/About \\d+ minutes today/').innerText()).match(/\d+/)[0]; assert(mins <= 10, 'tired → lighter session: ' + mins);
  assert(await p.isVisible('#startmine') && await p.isVisible('text=Other activities') && await p.isVisible('text=My progress') && await p.isVisible('text=Help'), 'home actions');
  await shot(p, 'device-en-home'); await p.click('#shorter'); await p.getByRole('button', { name: 'About 5 minutes' }).click(); await p.waitForSelector('text=Week 1 of your programme');
  const m2 = +(await p.locator('text=/About \\d+ minutes today/').innerText()).match(/\d+/)[0]; assert(m2 <= 5, 'shorter: ' + m2);
  let ev = await devEvents(p);
  const px = ev.filter(e => e.type === 'prescription'); assert(px.length === 1 && px[0].plannedMinutes === 15 && px[0].localDate === today(), 'one frozen prescription with planned 15: ' + JSON.stringify(px.map(e => [e.localDate, e.plannedMinutes])));
  assert(ev.some(e => e.type === 'readiness' && e.response === 'tired') && ev.filter(e => e.type === 'prescription_revised').length === 2 && ev.some(e => e.type === 'shorter_session_request'), 'choices recorded separately');
  await p.click('#startmine'); await p.waitForSelector('.game, [data-phase], .stage', { timeout: 8000 }); await p.waitForTimeout(400);
  ev = await devEvents(p); const st = ev.filter(e => e.type === 'session_start').pop();
  assert(st && st.pathway === 'prescribed' && st.blockRef && st.blockRef.startsWith(today()), 'prescribed session with block reference: ' + JSON.stringify(st && { p: st.pathway, r: st.blockRef }));
  /* complete today's blocks (as the device would record them) and return home */
  await p.evaluate(td => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current, k = 'bts10:' + id + ':events', evs = JSON.parse(localStorage.getItem(k)), px = evs.filter(e => e.type === 'prescription').pop();
    const prog = JSON.parse(localStorage.getItem('bts10:' + id + ':programme')); for (const b of px.blocks) evs.push({ eid: 'x' + b.ref, type: 'session_end', localDate: td, ts: Date.now(), pid: id, pathway: 'prescribed', blockRef: b.ref, completed: true, time: { activeMs: b.minutes * 6e4 } });
    localStorage.setItem(k, JSON.stringify(evs)); prog.shorter = {}; prog.readiness[td] = 'ready'; localStorage.setItem('bts10:' + id + ':programme', JSON.stringify(prog)); location.hash = '#/home'; }, today());
  await p.reload(); await p.waitForSelector('text=You have completed today\'s planned activities.');
  for (const x of ['Finish for today', 'Optional enjoyable practice', 'Review my routine']) assert(await p.isVisible(`text=${x}`), x); await shot(p, 'device-en-complete');
  assert(!(await p.isVisible('text=/percentile|score|impair|dementia/i')), 'no scores or labels on the participant home');
  await p.getByRole('button', { name: 'Review my routine' }).click(); await p.waitForSelector('h1:text-is("My routine")'); assert(await p.isVisible('text=/About 15 minutes a day/'), 'routine minutes: ' + (await p.locator('main').innerText()).slice(0, 200));
  await p.evaluate(() => { location.hash = '#/activities'; }); await p.waitForSelector('text=Optional practice');
  await p.locator('.modes button').first().click(); await p.waitForTimeout(800);
  ev = await devEvents(p); assert(ev.filter(e => e.type === 'session_start').pop().pathway === 'optional', 'optional pathway');
  /* clinician adds a pause covering today; the device shows the paused message after it refreshes its plan */
  await p.evaluate(() => { location.hash = '#/clinic'; }); await p.reload(); await clinicLogin(p);
  await p.getByRole('button', { name: 'Existing participants' }).first().click(); await p.locator('tr', { hasText: 'SYN-P01' }).getByRole('button', { name: 'Open' }).click();
  await p.getByRole('button', { name: 'Active programme' }).click(); await fieldByLabel(p, 'Reason').fill('Synthetic hospital admission'); await p.getByRole('button', { name: 'Add pause' }).click();
  await p.waitForSelector('text=Synthetic hospital admission');
  await p.evaluate(() => { location.hash = '#/home'; }); await p.reload(); await p.waitForTimeout(700); await p.reload();
  await p.waitForSelector('text=Your programme is paused'); await shot(p, 'device-en-paused'); assert(!(await p.isVisible('#startmine')), 'no prescribed start while paused');
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | '));
  await p.context().close(); return 'code ' + CODE;
});
await t('10.4 Hindi: readiness check and programme home in natural Hindi', async () => {
  assert(CODE, 'needs the code from the previous test');
  const p = await newPage(b); const code = await clinicianProgramme(p, 'SYN-P02');
  await p.evaluate(() => { localStorage.removeItem('bts10:accounts'); location.hash = '#/welcome'; }); await p.reload(); await register(p, { code, name: 'सरला', language: 'हिंदी' });
  await p.waitForSelector('text=आज आप कैसा महसूस कर रहे हैं?'); await shot(p, 'device-hi-readiness');
  for (const x of ['अभ्यास के लिए तैयार', 'थोड़ा थका हुआ', 'मुझे कुछ आसान चाहिए', 'आज आराम करना चाहूँगा']) assert(await p.isVisible(`text=${x}`), x);
  await p.getByRole('button', { name: 'अभ्यास के लिए तैयार' }).click();
  await p.waitForSelector('text=आपके कार्यक्रम का सप्ताह 1'); assert(await p.isVisible('text=मेरी गतिविधि शुरू करें') && await p.isVisible('text=आज थोड़ा कम समय चाहिए'), 'Hindi actions');
  assert(await p.isVisible('text=/आज लगभग \\d+ मिनट।/'), 'Hindi minutes'); await shot(p, 'device-hi-home');
  await p.getByRole('button', { name: 'आज थोड़ा कम समय चाहिए' }).click(); await p.getByRole('button', { name: 'लगभग 5 मिनट' }).click(); await p.waitForSelector('text=आपके कार्यक्रम का सप्ताह 1');
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | '));
  await p.context().close();
});
await t('10.4 rest by choice is allowed without penalty and is not counted as a missed day', async () => {
  const p = await newPage(b); await p.evaluate(() => { location.hash = '#/clinic'; }); const code = await clinicianProgramme(p, 'SYN-P03');
  await p.evaluate(() => { localStorage.removeItem('bts10:accounts'); location.hash = '#/welcome'; }); await p.reload(); await register(p, { code, name: 'Usha' });
  await p.getByRole('button', { name: 'I prefer to rest today' }).click(); await p.waitForSelector('text=Resting today is fine');
  assert(!(await p.isVisible('text=/missed|failed|streak/i')), 'no guilt language');
  await p.getByRole('button', { name: 'I feel ready after all' }).click(); await p.waitForSelector('#startmine');
  await p.context().close();
});
await t('10.4 session coordinator: learning block then delayed retrieval of the same items, with the actual interval recorded', async () => {
  const p = await newPage(b); const code = await clinicianProgramme(p, 'SYN-P04');
  await p.evaluate(() => { localStorage.removeItem('bts10:accounts'); location.hash = '#/welcome'; }); await p.reload(); await register(p, { code, name: 'Mohan' });
  await p.getByRole('button', { name: 'Ready to practise' }).click(); await p.waitForSelector('#startmine');
  const run = async part => {
    await p.evaluate(([td, part]) => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current; localStorage.setItem('bts10:' + id + ':activeBlock', JSON.stringify({ ref: td + '#t' + part, iso: td, minutes: 4, game: 'm2', mode: 'names', part })); location.hash = '#/play/m2/names/' + part; }, [today(), part]);
    await p.waitForSelector('.game .intro'); const r = await playActivity(p, { strategy: 'perfect', timeoutMs: 180000 }); assert(r.ok, part + ' did not finish: ' + r.reason);
    await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForTimeout(300); if (await p.$('.game')) { await p.reload(); await p.waitForTimeout(400); }
  };
  await run('learn');
  let ev = await devEvents(p); let end = ev.filter(e => e.type === 'session_end').pop();
  assert(end.pathway === 'prescribed' && end.part === 'learn' && end.blockRef === today() + '#tlearn', 'learn session: ' + JSON.stringify({ p: end.pathway, part: end.part, r: end.blockRef }));
  const pend = await p.evaluate(() => Object.keys(localStorage).filter(k => /pendingRecall/.test(k)).map(k => JSON.parse(localStorage.getItem(k))));
  assert(pend.length === 1 && pend[0].n > 0, 'pending recall stored: ' + JSON.stringify(pend));
  await run('retrieve');
  ev = await devEvents(p); end = ev.filter(e => e.type === 'session_end').pop();
  const iv = ev.filter(e => e.type === 'delayed_retrieval_interval').pop();
  assert(end.part === 'retrieve' && iv && iv.intervalCategory === 'within_session' && iv.intervalMs > 0, 'retrieval interval recorded: ' + JSON.stringify(iv));
  const left = await p.evaluate(() => Object.keys(localStorage).filter(k => /pendingRecall/.test(k)).length); assert(left === 0, 'pending recall cleared');
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | '));
  await p.context().close(); return 'interval ' + Math.round(iv.intervalMs / 1000) + ' s';
});
await t('10.4 clinician longitudinal dashboard: synthetic patients, 8 charts, weekly adherence, flags, follow-up, reports, exports', async () => {
  const p = await newPage(b, { width: 1280, height: 900 }); await p.evaluate(() => { location.hash = '#/clinic'; }); await clinicLogin(p);
  await p.getByRole('button', { name: 'Programme settings' }).first().click();
  /* fixed reference date: the synthetic regression never depends on the computer's date (10.5 §6) */
  await fieldByLabel(p, 'Reference date').fill('2026-12-14'); await p.click('#saverefdate'); await p.waitForSelector('text=Reference date set to 2026-12-14');
  await p.getByRole('button', { name: 'Load synthetic patients' }).click(); await p.waitForSelector('text=Loaded 20 synthetic patients');
  assert(await p.isVisible('text=Starting-duration templates (provisional)'), 'templates shown');
  await p.getByRole('button', { name: 'Existing participants' }).first().click();
  await p.locator('tr', { hasText: 'SYN-B' }).getByRole('button', { name: 'Open' }).click(); await p.getByRole('button', { name: 'Adherence and tolerance' }).click();
  await p.waitForSelector('text=Programme summary', { timeout: 15000 });
  const n = await p.locator('figure.chart').count(); assert(n === 8, 'eight charts: ' + n);
  for (const c of ['1. Weekly engagement', '2. Prescribed versus completed minutes', '3. Domain-specific exercise exposure', '4. Individual exercise performance', '5. Difficulty progression', '6. Assistance requirements', '7. Fatigue and early termination', '8. Functional goal completion']) assert(await p.isVisible(`text=${c}`), c);
  const wk = await p.locator('dd').nth(1).innerText(); assert(/^16 of 24/.test(wk), 'current week: ' + wk);
  const rows = await p.locator('table.data tr').count(); assert(rows >= 16, 'weekly rows ' + rows);
  const adh = await p.locator('table.data').first().locator('tr td:nth-child(7)').allTextContents(); assert(adh.every(a => a === 'N/A' || (parseFloat(a) >= 0 && parseFloat(a) <= 100)), 'adherence within 0–100: ' + adh.slice(0, 5));
  assert(await p.isVisible('text=Duration decisions (rules A–H)'), 'duration table');
  assert(!(await p.isVisible('text=/global cognitive|cognitive score/i')), 'no global score');
  /* S: high optional practice, low prescribed adherence — optional never raises adherence */
  await p.getByRole('button', { name: 'Existing participants' }).first().click(); await p.locator('tr', { hasText: 'SYN-S' }).getByRole('button', { name: 'Open' }).click();
  await p.getByRole('button', { name: 'Adherence and tolerance' }).click(); await p.waitForSelector('text=Programme summary', { timeout: 15000 });
  const cum = await p.locator('dt:has-text("Programme adherence (cumulative)") + dd').innerText(), opt = await p.locator('dt:has-text("Optional practice (separate)") + dd').innerText();
  assert(parseFloat(cum) < 50 && parseFloat(opt) > 500, `S adherence ${cum}, optional ${opt}`);
  await p.getByRole('button', { name: 'Progress report', exact: true }).click(); await p.waitForSelector('text=/Review notifications \\(\\d+\\)/');
  assert(await p.isVisible('text=/below 40 %/'), 'engagement flag for S'); assert(await p.isVisible('text=Download report (JSON)'), 'report download');
  await p.getByRole('button', { name: 'Follow-up', exact: true }).click(); await p.waitForSelector('text=Review checkpoints');
  const due = await p.locator('tr', { hasText: 'week6' }).innerText(); assert(/due/.test(due), 'week 6 review due: ' + due);
  await p.selectOption('select:near(:text("Checkpoint"))', 'week2').catch(() => {});
  await fieldByLabel(p, 'Clinician initials').fill('AJ'); await p.getByRole('button', { name: 'Save review' }).click(); await p.waitForSelector('text=Review checkpoints');
  assert(/done/.test(await p.locator('tr', { hasText: 'week2' }).first().innerText()), 'review recorded');
  await p.getByRole('button', { name: 'Overview' }).first().click(); assert(await p.isVisible('text=/Review notifications \\(\\d+\\)/'), 'overview notifications');
  await p.getByRole('button', { name: 'Research exports' }).first().click();
  for (const x of ['Programme schedules (versions)', 'Clinician-approved pauses', 'Clinician duration decisions', 'Functional goals (versions)', 'Checkpoint reviews']) assert(await p.isVisible(`text=${x}`), x);
  /* phone width: no horizontal page scroll */
  await p.setViewportSize({ width: 390, height: 844 }); await p.getByRole('button', { name: 'Existing participants' }).first().click(); await p.locator('tr', { hasText: 'SYN-K' }).getByRole('button', { name: 'Open' }).click();
  await p.getByRole('button', { name: 'Adherence and tolerance' }).click(); await p.waitForSelector('text=Programme summary', { timeout: 15000 });
  const sw = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert(sw <= 2, 'horizontal overflow ' + sw);
  assert(p.errors.length === 0, 'page errors: ' + p.errors.join(' | '));
  await p.context().close();
});
await b.close();
fs.mkdirSync('/tmp/results', { recursive: true }); fs.writeFileSync('/tmp/results/programme.json', JSON.stringify(results, null, 1));
console.log('PROGRAMME PASSED', results.filter(r => r.ok).length, 'of', results.length);
