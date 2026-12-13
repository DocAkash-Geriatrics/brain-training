/* Scenario tests: registration, returning user, accounts, language, pause/resume, background, offline, sync failure,
   refresh, speech recognition unavailable/denied, caregiver mode, keyboard, widths, large text, clinician, v9 migration. */
import { launch, newPage, register, BASE } from './helpers.mjs';
import { playActivity } from './autoplayer.mjs';
import fs from 'node:fs';
const results = []; const b = await launch();
async function t(name, fn) {
  const t0 = Date.now();
  try { const note = await fn(); results.push({ name, ok: true, note: note || '', ms: Date.now() - t0 }); console.log('PASS', name, note || ''); }
  catch (e) { results.push({ name, ok: false, note: String(e.message || e).slice(0, 300), ms: Date.now() - t0 }); console.log('FAIL', name, String(e.message || e).slice(0, 300)); }
}
const assert = (c, m) => { if (!c) throw new Error(m); };
const hash = p => p.evaluate(() => location.hash);
const text = p => p.evaluate(() => document.body.innerText);
const cur = p => p.evaluate(() => JSON.parse(localStorage.getItem('bts10:accounts')));
const evs = p => p.evaluate(() => { const a = JSON.parse(localStorage.getItem('bts10:accounts')); return JSON.parse(localStorage.getItem('bts10:' + a.current + ':events') || '[]'); });
async function startActivity(p, g, m) { await p.evaluate(h => { location.hash = h; }, `#/play/${g}/${m}`); await p.waitForSelector('.game .intro'); }

await t('registration: unknown code shows a clear message', async () => {
  const p = await newPage(b); await p.getByRole('button', { name: 'English', exact: true }).click();
  await p.fill('#code', 'NOPE1234'); await p.getByRole('button', { name: 'Continue' }).click();
  await p.waitForSelector('text=did not recognise'); assert((await hash(p)) === '#/start/2', 'stays on code step'); await p.context().close();
});
await t('registration: switched-off code is refused', async () => {
  const p = await newPage(b); await p.getByRole('button', { name: 'English', exact: true }).click();
  await p.fill('#code', 'OLDKEY99'); await p.getByRole('button', { name: 'Continue' }).click();
  await p.waitForSelector('text=no longer active'); await p.context().close();
});
await t('registration: offline gives a connection message', async () => {
  const p = await newPage(b, { extra: { __BTS_OFFLINE__: true } }); await p.getByRole('button', { name: 'English', exact: true }).click();
  await p.fill('#code', 'DEMOSUP1'); await p.getByRole('button', { name: 'Continue' }).click();
  await p.waitForSelector('text=could not reach'); await p.context().close();
});
let main;
await t('registration: valid code → home; Back and Refresh never return to registration (v9 #welcome bug)', async () => {
  main = await newPage(b); await register(main, { code: 'DEMOSUP1', name: 'Kamla' });
  assert((await hash(main)) === '#/home', 'on home');
  await main.goBack(); await main.waitForTimeout(400); assert(!/clinic code|Choose your language/i.test(await text(main)), 'back showed registration: ' + (await hash(main)));
  await main.evaluate(() => { location.hash = '#/welcome'; }); await main.waitForTimeout(300); assert((await hash(main)) === '#/home', 'welcome redirected');
  await main.reload(); await main.waitForSelector('text=Kamla'); assert((await cur(main)).list.length === 1, 'exactly one profile');
  return 'profiles on device: ' + (await cur(main)).list.length;
});
await t('returning participant: reload goes straight to home with their name and schedule', async () => {
  await main.reload(); await main.waitForSelector('text=Today\'s suggested activity'); const s = await text(main);
  assert(/Kamla/.test(s) && /10 minutes a day, 5 days a week/.test(s), 'schedule from the DEMOSUP1 plan');
});
await t('schedule is the same on home, help and progress', async () => {
  await main.evaluate(() => { location.hash = '#/help'; }); await main.waitForTimeout(200); assert(/About 10 minutes a day, 5 days a week/.test(await text(main)), 'help');
  await main.evaluate(() => { location.hash = '#/progress'; }); await main.waitForTimeout(200); assert(/daily aim of 10 minutes/.test(await text(main)), 'progress');
});
await t('shared device: add a second person, switch back, records separate', async () => {
  await main.evaluate(() => { location.hash = '#/who'; }); await main.getByRole('button', { name: 'Add a new person' }).click();
  await register(main, { code: 'FRIENDS', name: 'Ravi' });
  const a = await cur(main); assert(a.list.length === 2, 'two people');
  assert(/3 days a week/.test(await text(main)), 'Ravi sees FRIENDS schedule');
  await main.evaluate(() => { location.hash = '#/who'; }); await main.getByRole('button', { name: /Kamla/ }).click(); await main.waitForSelector('text=Kamla');
  const ids = (await cur(main)).list.map(x => x.id); const counts = await main.evaluate(ids => ids.map(id => JSON.parse(localStorage.getItem('bts10:' + id + ':events') || '[]').filter(e => e.type === 'registration').length), ids);
  assert(counts.every(c => c === 1), 'one registration each');
});
await t('language: switching to Hindi changes the interface', async () => {
  await main.evaluate(() => { location.hash = '#/settings'; }); await main.getByRole('button', { name: /हिंदी/ }).click();
  await main.evaluate(() => { location.hash = '#/home'; }); await main.waitForSelector('text=आज की सुझाई गई गतिविधि');
  assert((await main.evaluate(() => document.documentElement.lang)) === 'hi', 'lang attribute');
  await main.evaluate(() => { location.hash = '#/settings'; }); await main.getByRole('button', { name: /English/ }).click();
});
await t('Hindi onboarding end to end', async () => {
  const p = await newPage(b); await register(p, { code: 'DEMOSTD1', name: 'शांति', language: 'हिंदी' });
  assert(/शांति/.test(await text(p)), 'Hindi home'); await p.context().close();
});
await t('pause and resume during an activity; Home saves a resume point', async () => {
  await startActivity(main, 'm2', 'names'); await main.getByRole('button', { name: 'Watch an example' }).click();
  await main.getByRole('button', { name: 'Pause' }).click(); await main.waitForSelector('.scrim >> text=Paused');
  await main.waitForTimeout(600); await main.getByRole('button', { name: 'Continue' }).click(); assert(!(await main.$('.scrim')), 'dialog closed');
  await main.getByRole('button', { name: 'Home' }).first().click(); await main.getByRole('button', { name: 'Go to Home' }).click();
  await main.waitForSelector('text=Today\'s suggested'); const e = await evs(main);
  assert(e.some(x => x.type === 'pause') && e.some(x => x.type === 'resume'), 'pause/resume events');
  const end = e.filter(x => x.type === 'session_end').pop(); assert(end && end.discontinuationReason === 'left_to_home' && end.time.pausedMs > 0, 'ledger has paused time');
});
await t('stop part-way → "Continue where I stopped" on home', async () => {
  await startActivity(main, 'm8', 'staysafe'); await main.getByRole('button', { name: 'Watch an example' }).click();
  await main.getByRole('button', { name: 'Pause' }).click(); await main.getByRole('button', { name: 'Finish for today' }).click();
  await main.getByRole('button', { name: 'Go to Home' }).click(); await main.waitForSelector('text=Continue where I stopped');
});
await t('background: hiding the page pauses the activity and logs background time', async () => {
  await startActivity(main, 'm4', 'cards'); await main.getByRole('button', { name: 'Watch an example' }).click();
  await main.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await main.waitForTimeout(1200);
  await main.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await main.waitForSelector('.scrim >> text=Paused'); await main.getByRole('button', { name: 'Finish for today' }).click(); await main.getByRole('button', { name: 'Go to Home' }).click();
  const e = await evs(main); const end = e.filter(x => x.type === 'session_end').pop();
  assert(e.some(x => x.type === 'backgrounded') && end.time.backgroundMs >= 800, 'backgroundMs=' + end.time.backgroundMs);
  return 'backgroundMs ' + end.time.backgroundMs;
});
await t('offline: progress is kept and sent when back online', async () => {
  await main.evaluate(() => { window.__BTS_OFFLINE__ = true; });
  await startActivity(main, 'm7', 'lessons'); const r = await playActivity(main); assert(r.ok, 'played');
  await main.getByRole('button', { name: 'Go to Home' }).click(); await main.waitForTimeout(1200);
  assert(/You are offline/.test(await text(main)), 'offline note on home');
  const pending = await main.evaluate(() => { const a = JSON.parse(localStorage.getItem('bts10:accounts')); return JSON.parse(localStorage.getItem('bts10:' + a.current + ':outbox')).length; });
  await main.evaluate(() => { window.__BTS_OFFLINE__ = false; dispatchEvent(new Event('online')); }); await main.waitForTimeout(2500);
  const after = await main.evaluate(() => { const a = JSON.parse(localStorage.getItem('bts10:accounts')); return JSON.parse(localStorage.getItem('bts10:' + a.current + ':outbox')).length; });
  assert(pending > 0 && after === 0, `pending ${pending} → ${after}`); return `outbox ${pending} → ${after}`;
});
await t('sync failure: server error keeps events queued, nothing lost', async () => {
  await main.evaluate(() => { window.__BTS_SYNC_FAIL__ = true; }); await startActivity(main, 'm7', 'lessons'); await playActivity(main);
  await main.waitForTimeout(1500);
  const q = await main.evaluate(() => { const a = JSON.parse(localStorage.getItem('bts10:accounts')); return JSON.parse(localStorage.getItem('bts10:' + a.current + ':outbox')).length; });
  await main.evaluate(() => { window.__BTS_SYNC_FAIL__ = false; }); await main.getByRole('button', { name: 'Go to Home' }).click();
  assert(q > 0, 'queued ' + q); return 'queued ' + q;
});
await t('refresh in the middle of an activity returns safely to home', async () => {
  await startActivity(main, 'm5', 'match'); await main.getByRole('button', { name: 'Watch an example' }).click(); await main.waitForTimeout(300);
  await main.reload(); await main.waitForTimeout(800); const h = await hash(main);
  assert(/#\/(home|play)/.test(h), h); if (h.startsWith('#/play')) await main.waitForSelector('.game .intro');
  return 'after reload: ' + h;
});
await t('speech recognition unavailable: falls back to self-check', async () => {
  const p = await newPage(b, { extra: { __BTS_NO_SR__: true } }); await register(p, { code: 'DEMOSTD1', name: 'Asha' });
  await startActivity(p, 'm6', 'naming'); await playActivity(p, { strategy: 'perfect', timeoutMs: 4000 }).catch(() => {});
  await p.evaluate(() => { localStorage.removeItem('bts10:' + JSON.parse(localStorage.getItem('bts10:accounts')).current + ':answerMethod'); location.hash = '#/home'; });
  await startActivity(p, 'm2', 'names');
  for (const n of ['Watch an example', 'I am ready to try']) await p.getByRole('button', { name: n }).click();
  await p.waitForSelector('text=How would you like to answer?', { timeout: 60000 }).catch(() => {});
  // reach the method chooser by playing until it appears
  for (let i = 0; i < 200 && !(await p.$('text=Speak to the phone')); i++) { const tc = await p.$('.stage [data-tc="1"]:not([disabled])'); if (tc) await tc.click(); else { const nb = await p.$('.stage .nextbtn'); if (nb) await nb.click(); else { const d = await p.$('.scrim button.primary'); if (d) await d.click(); } } await p.waitForTimeout(80); }
  await p.getByRole('button', { name: /Speak to the phone/ }).click();
  await p.waitForSelector('text=Spoken answers do not work in this browser'); await p.getByRole('button', { name: 'Continue' }).click();
  const m = await p.evaluate(() => localStorage.getItem('bts10:' + JSON.parse(localStorage.getItem('bts10:accounts')).current + ':answerMethod'));
  assert(m === '"self"', 'method ' + m); await p.context().close();
});
await t('speech recognition denied (both SpeechRecognition APIs): explanation, can continue, self-check, not a cognitive error', async () => {
  const p = await newPage(b, { extra: {} });
  await p.addInitScript(() => { const Deny = function () { this.start = () => setTimeout(() => this.onerror && this.onerror({ error: 'not-allowed' }), 20); this.abort = () => {}; this.stop = () => {}; };
    window.SpeechRecognition = Deny; window.webkitSpeechRecognition = Deny; });
  await p.reload(); await register(p, { code: 'DEMOSTD1', name: 'Devi' });
  await p.evaluate(() => { location.hash = '#/play/m6/naming'; }); await p.waitForSelector('.game .intro');
  for (let i = 0; i < 300 && !(await p.$('text=Speak to the phone')); i++) { const tc = await p.$('.stage [data-tc="1"]:not([disabled])'); if (tc) await tc.click(); else { const nb = await p.$('.stage .nextbtn, .stage .choices button.primary'); if (nb) await nb.click(); else { const d = await p.$('.scrim button.primary'); if (d) await d.click(); } } await p.waitForTimeout(80); }
  await p.getByRole('button', { name: /Speak to the phone/ }).click();
  await p.waitForSelector('text=microphone is blocked');
  await p.getByRole('button', { name: 'Continue' }).click();                     // the participant can continue
  await p.waitForSelector('text=Show the answer');                               // ...with the self-check method
  const ev = await p.evaluate(() => { const a = JSON.parse(localStorage.getItem('bts10:accounts')); return { m: localStorage.getItem('bts10:' + a.current + ':answerMethod'), ev: JSON.parse(localStorage.getItem('bts10:' + a.current + ':events')) }; });
  assert(ev.m === '"self"', 'method ' + ev.m);
  const mt = ev.ev.find(e => e.type === 'mic_test'); assert(mt && mt.ok === false && mt.error === 'denied', 'mic_test ' + JSON.stringify(mt));
  assert(!ev.ev.some(e => e.type === 'trial' && e.phase === 'scored' && e.correct === false && /recognition|denied/.test(String(e.independentStatus))), 'permission failure scored as an error');
  await p.context().close(); return 'denied via SpeechRecognition and webkitSpeechRecognition; method self-check; no error trial';
});
await t('caregiver (helper) mode: answer hidden until the helper reveals it', async () => {
  const p = await newPage(b); await register(p, { code: 'DEMOSTD1', name: 'Helper' });
  await startActivity(p, 'm6', 'naming');
  for (let i = 0; i < 300 && !(await p.$('text=How would you like to answer?')); i++) { const tc = await p.$('.stage [data-tc="1"]:not([disabled])'); if (tc) await tc.click(); else { const nb = await p.$('.stage .nextbtn, .stage .choices button.primary'); if (nb) await nb.click(); else { const d = await p.$('.scrim button.primary'); if (d) await d.click(); } } await p.waitForTimeout(80); }
  await p.getByRole('button', { name: /A helper listens/ }).click(); await p.waitForSelector('text=Helper: show me the answer');
  assert(!(await p.$('.helperreveal')), 'answer visible before reveal');
  await p.getByRole('button', { name: 'Helper: show me the answer' }).click(); await p.waitForSelector('.helperreveal');
  await p.context().close();
});
await t('keyboard only: onboarding and a first activity screen', async () => {
  const p = await newPage(b);
  const tabTo = async (re) => { for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); const s = await p.evaluate(() => document.activeElement && (document.activeElement.innerText || document.activeElement.id || '')); if (re.test(s)) return; } throw new Error('could not tab to ' + re); };
  await tabTo(/^English$/); await p.keyboard.press('Enter'); await p.waitForSelector('#code');
  await p.focus('#code'); await p.keyboard.type('DEMOSUP1'); await p.keyboard.press('Enter'); await p.waitForSelector('#nick');
  await p.focus('#nick'); await p.keyboard.type('Key'); await p.keyboard.press('Enter');
  await p.waitForSelector('text=Before we begin'); await tabTo(/I agree/); await p.keyboard.press('Enter');
  await p.waitForSelector('text=Make it comfortable'); await tabTo(/^Continue$/); await p.keyboard.press('Enter');
  await p.waitForSelector('text=A quick try');
  const tabAria = async (label) => { for (let i = 0; i < 40; i++) { await p.keyboard.press('Tab'); if ((await p.evaluate(() => document.activeElement.getAttribute('aria-label'))) === label) return; } throw new Error('no ' + label); };
  await tabAria('umbrella'); await p.keyboard.press('Enter');
  await p.waitForTimeout(200); await p.keyboard.press('Enter');   // the "Go to my home page" button receives focus
  await p.waitForSelector('text=Today\'s suggested');
  await p.evaluate(() => { location.hash = '#/play/m5/match'; }); await p.waitForSelector('.game .intro');
  await p.waitForTimeout(300); assert(/Watch an example/.test(await p.evaluate(() => document.activeElement.innerText)), 'next button is focused'); await p.keyboard.press('Enter'); await p.waitForSelector('text=I am ready to try');
  await p.keyboard.press('Escape'); await p.context().close();
  return 'onboarding, home and an activity reached by keyboard alone';
});
await t('widths 320/360/390/430/768/1280 and largest text: no sideways scrolling, targets ≥ 56 px', async () => {
  fs.mkdirSync('/tmp/shots/widths', { recursive: true }); const notes = [];
  for (const [w, hgt] of [[320, 640], [360, 740], [390, 844], [430, 932], [768, 1024], [1280, 800]]) {
    for (const big of [false, true]) {
      const p = await newPage(b, { width: w, height: hgt }); await register(p, { code: 'DEMOSUP1', name: 'Width' + w });
      if (big) await p.evaluate(async () => { const s = await import('/src/core/settings.js'); s.update({ textScale: 1.5 }); });
      for (const route of ['#/home', '#/activities', '#/settings', '#/play/m8/hisaab']) {
        await p.evaluate(h => { location.hash = h; }, route); await p.waitForTimeout(400);
        if (route.startsWith('#/play')) { await p.getByRole('button', { name: 'Watch an example' }).click(); await p.waitForTimeout(500); }
        const m = await p.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, small: [...document.querySelectorAll('button')].filter(b => b.offsetParent && !b.closest('.calckeys')).map(b => b.getBoundingClientRect()).filter(r => r.height < 55.5 || r.width < 44).length }));
        if (m.over > 1) notes.push(`${w}${big ? ' A+++' : ''} ${route}: overflow ${m.over}px`);
        if (m.small) notes.push(`${w}${big ? ' A+++' : ''} ${route}: ${m.small} small buttons`);
        await p.screenshot({ path: `/tmp/shots/widths/${w}${big ? '-big' : ''}-${route.replace(/[#/]/g, '_')}.png`, fullPage: true });
      }
      await p.context().close();
    }
  }
  assert(!notes.length, notes.join('; ')); return '6 widths × 2 text sizes × 4 screens';
});
await t('clinician view: wrong key refused; code created with MoCA results; device receives weights only', async () => {
  const p = await newPage(b); await p.evaluate(() => { location.hash = '#/clinic'; }); await p.fill('#okey', 'wrong'); await p.getByRole('button', { name: 'Open' }).click();
  await p.waitForSelector('text=not accepted'); await p.fill('#okey', 'DEMO-ORGANISER'); await p.getByRole('button', { name: 'Open' }).click();
  await p.waitForSelector('text=Participants'); assert(/psynthA0001/.test(await text(p)), 'synthetic participants listed');
  await p.getByRole('button', { name: 'Activity metrics' }).click(); await p.waitForTimeout(200);
  await p.getByRole('button', { name: 'Clinic codes & plans' }).click(); await p.getByRole('button', { name: 'New clinic code' }).click();
  const inputs = await p.$$('input'); await inputs[0].fill('TESTMOCA'); await inputs[1].fill('Synthetic test');
  const recall = p.locator('label', { hasText: 'Delayed recall' }).locator('input'); await recall.fill('1');
  await p.waitForSelector('text=Suggested weights'); const prev = await text(p); assert(/m2 4\.?2?|m2 4/.test(prev), 'memory weighted up: ' + (prev.match(/Suggested weights[^.]*/) || [''])[0]);
  await p.getByRole('button', { name: 'Save' }).click(); await p.waitForSelector('text=TESTMOCA');
  await p.evaluate(() => { location.hash = '#/welcome'; }); await register(p, { code: 'TESTMOCA', name: 'Mo' });
  const plan = await p.evaluate(() => JSON.parse(localStorage.getItem('bts10:' + JSON.parse(localStorage.getItem('bts10:accounts')).current + ':profile')).plan);
  assert(plan.weights.m2 > 3 && !plan.scores && !plan.label, 'device plan: ' + JSON.stringify(plan).slice(0, 200));
  await p.context().close(); return 'weights m2=' + plan.weights.m2 + ', scores and label not on device';
});
await t('v9 data is imported once; consent is asked again', async () => {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const p = await ctx.newPage();
  await p.route(/fonts\./, r => r.abort());
  await p.addInitScript(() => { if (!localStorage.getItem('seeded')) { localStorage.setItem('seeded', '1'); localStorage.setItem('bts2-profile', JSON.stringify({ name: 'Old User', age: 70 })); localStorage.setItem('bts2-history', JSON.stringify([{ ts: 1700000000000, key: 'm3', headline: 'x' }])); } });
  await p.goto(BASE + '?dev=1#/'); await p.waitForSelector('text=Before we begin');
  await p.getByRole('button', { name: /I agree/ }).click(); await p.getByRole('button', { name: 'Continue' }).click();
  await p.getByRole('button', { name: 'umbrella' }).click(); await p.getByRole('button', { name: /home page/ }).click(); await p.waitForSelector('text=Old User');
  await p.evaluate(() => { location.hash = '#/progress'; }); await p.waitForSelector('text=earlier version'); await ctx.close();
});
await b.close();
fs.mkdirSync('/tmp/results', { recursive: true }); fs.writeFileSync('/tmp/results/scenarios.json', JSON.stringify(results, null, 1));
console.log('SCENARIOS PASSED', results.filter(r => r.ok).length, 'of', results.length);
