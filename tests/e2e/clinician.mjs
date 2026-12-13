/* Phase 2 clinician workflow browser tests (10.2+). Synthetic data only. Run with a server at BTS_URL (repo root). */
import { launch, newPage, register, BASE } from './helpers.mjs';
import fs from 'node:fs'; import path from 'node:path';
const FIX = path.join(path.dirname(new URL(import.meta.url).pathname), '..', 'fixtures');
const MAIN = import.meta.url === `file://${process.argv[1]}`;
const results = []; const b = MAIN ? await launch() : null;
const assert = (c, m) => { if (!c) throw new Error(m); };
async function t(name, fn) { if (!MAIN) return; if (process.env.ONLY && !name.includes(process.env.ONLY)) return; try { const n = await fn(); results.push({ name, ok: true, note: n || '' }); console.log('PASS', name, n || ''); } catch (e) { const at = (String(e.stack).match(/clinician.mjs:(\d+)/) || [])[1]; results.push({ name, ok: false, note: String(e.message || e).slice(0, 400) + ' @line ' + at }); console.log('FAIL', name, String(e.message || e).slice(0, 300), '@line', at); } }
export async function clinicLogin(p) { await p.evaluate(() => { location.hash = '#/clinic'; }); await p.fill('#okey', 'DEMO-ORGANISER'); await p.getByRole('button', { name: 'Open' }).click(); await p.waitForSelector('text=Overview'); }
const fieldByLabel = (p, label) => p.locator('.field', { has: p.locator('label', { hasText: label }) }).locator('input, select, textarea').first();
export async function step1(p, { pseudonym, category = 'mci', language = 'en', edu = '10', age = '72' }) {
  await p.getByRole('button', { name: 'New participant' }).first().click(); await p.waitForSelector('text=step 1 of 8');
  await fieldByLabel(p, 'Pseudonymous participant ID').fill(pseudonym); await fieldByLabel(p, 'Age at assessment').fill(age);
  await fieldByLabel(p, 'Years of formal education').fill(edu); await fieldByLabel(p, 'Preferred language').selectOption(language);
  await fieldByLabel(p, 'Clinical category').selectOption(category);
  await p.getByRole('button', { name: 'Save and continue' }).click(); await p.waitForSelector('text=step 2 of 8');
}
export async function pathway(p, k) { await p.locator(`input[name=pathway][value=${k}]`).check(); await p.getByRole('button', { name: 'Continue' }).click(); await p.waitForSelector('text=step 3 of 8'); }
export async function mocaSections(p, s) { for (const [k, v] of Object.entries(s)) await p.locator(`[data-sec=${k}]`).fill(String(v)); }
const errorsShown = p => p.$$eval('.err', es => es.map(e => e.textContent));
const clinicDb = p => p.evaluate(() => JSON.parse(localStorage.getItem('bts10:clinicdb') || '{}'));

await t('MoCA-only pathway: full 8-step workflow issues a code; the device registers with it and receives no scores', async () => {
  const p = await newPage(b); await clinicLogin(p);
  await step1(p, { pseudonym: 'SYN-A01' }); await pathway(p, 'A');
  await mocaSections(p, { vse: 4, naming: 3, attention: 5, language: 2, abstraction: 2, recall: 2, orientation: 6 });
  await p.fill('input[type=date]', '2026-11-02');
  assert(await p.isVisible('text=Unadjusted subtotal: 24'), 'subtotal shown');
  await p.getByRole('button', { name: 'Save results and continue' }).click(); await p.waitForSelector('text=step 4 of 8');
  await p.getByRole('button', { name: 'Save profile and continue' }).click(); await p.waitForSelector('text=step 5 of 8');
  await p.getByRole('button', { name: 'Continue', exact: true }).click(); await p.waitForSelector('text=step 6 of 8');
  await p.getByRole('button', { name: 'Continue to review' }).click(); await p.waitForSelector('text=step 7 of 8');
  await fieldByLabel(p, 'Approving clinician').fill('AJ'); await p.getByRole('button', { name: 'Record decision' }).click(); await p.waitForSelector('text=step 8 of 8');
  await p.getByRole('button', { name: 'Generate participant access code' }).click(); await p.waitForSelector('[data-code]');
  const code = await p.getAttribute('[data-code]', 'data-code');
  const plan = await p.evaluate(c => JSON.parse(localStorage.getItem('bts10:mockdb')).plans[c], code);
  assert(plan && plan.clinicalPid, 'device plan linked to the clinical record');
  await p.evaluate(() => { localStorage.removeItem('bts10:accounts'); location.hash = '#/welcome'; }); await p.reload();
  await register(p, { code, name: 'Asha' });
  const devPlan = await p.evaluate(() => JSON.parse(localStorage.getItem('bts10:' + JSON.parse(localStorage.getItem('bts10:accounts')).current + ':profile')).plan);
  assert(!devPlan.scores && !devPlan.label && !JSON.stringify(devPlan).includes('moca'), 'no assessment data on the device: ' + JSON.stringify(devPlan).slice(0, 200));
  const db = await clinicDb(p); const pr = Object.values(db.participants)[0];
  assert(pr.assessments.length === 1 && pr.assessments[0].data.result.unadjustedTotal.value === 24, 'MoCA stored');
  await p.context().close(); return 'code ' + code;
});
await t('Invalid MoCA values are rejected at the interface and the workflow does not continue', async () => {
  const p = await newPage(b); await clinicLogin(p); await step1(p, { pseudonym: 'SYN-BAD' }); await pathway(p, 'A');
  await mocaSections(p, { vse: 6, naming: 3 }); await p.fill('input[type=date]', '2026-11-02');
  const errs = await errorsShown(p); assert(errs.some(e => /outside 0–5/.test(e)), 'range error shown: ' + errs);
  assert(await p.isVisible('text=Partial assessment — total cannot be calculated.'), 'partial message');
  await p.getByRole('button', { name: 'Save results and continue' }).click(); await p.waitForTimeout(300);
  assert(await p.isVisible('text=step 3 of 8'), 'stayed on step 3'); await p.context().close();
});
await t('CANTAB PDF import: local extraction, identifiers discarded, verification required before activation', async () => {
  const p = await newPage(b); await clinicLogin(p); await step1(p, { pseudonym: 'SYN-E01' }); await pathway(p, 'B');
  await p.setInputFiles('input[type=file]', path.join(FIX, 'synthetic-cantab-patient-e.pdf'));
  await p.waitForSelector('text=Found 5 of 5 measures', { timeout: 20000 });
  const v = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-m]')].map(i => [i.dataset.m, i.value])));
  assert(v['pal.percentile'] === '3' && v['pal.lo'] === '2' && v['pal.hi'] === '4' && v['pal.raw'] === '38', 'PAL extracted ' + JSON.stringify(v).slice(0, 200));
  assert(v['mts_att.raw'] === '-40', 'negative latency difference kept');
  assert((await p.inputValue('input[type=date]')) === '2026-03-14', 'assessment date');
  const page = await p.content(); assert(!/Testy|01\/02\/1950|SYN-ZZ-999|Imaginary/.test(page), 'identifiers not shown');
  assert(await p.isVisible('text=not yet confirmed'), 'unconfirmed warning');
  await p.getByRole('button', { name: 'Save results and continue' }).click(); await p.waitForSelector('text=step 4 of 8');
  const store = await p.evaluate(() => JSON.stringify(localStorage)); assert(!/Testy|01\/02\/1950|SYN-ZZ-999|Imaginary/.test(store), 'identifiers not stored: ' + (store.match(/.{40}(Testy|01\/02\/1950|SYN-ZZ-999|Imaginary).{20}/) || [''])[0]);
  for (const s of ['Save profile and continue', 'Continue', 'Continue to review']) { await p.getByRole('button', { name: s, exact: true }).click(); await p.waitForTimeout(200); }
  assert(await p.isVisible('text=Activation is blocked'), 'blocked while unverified');
  await fieldByLabel(p, 'Approving clinician').fill('AJ'); await p.getByRole('button', { name: 'Record decision' }).click(); await p.waitForTimeout(300);
  assert(await p.isVisible('text=step 7 of 8'), 'cannot approve an active programme with unverified CANTAB');
  await p.context().close(); return 'PAL 3 (2–4), date 2026-03-14';
});
await t('A new PDF clears every previous CANTAB field (no mixing of reports)', async () => {
  const p = await newPage(b); await clinicLogin(p); await step1(p, { pseudonym: 'SYN-J01' }); await pathway(p, 'B');
  await p.setInputFiles('input[type=file]', path.join(FIX, 'synthetic-cantab-patient-e.pdf')); await p.waitForSelector('text=Found 5 of 5');
  await p.check('[data-confirm=pal]');
  await p.setInputFiles('input[type=file]', path.join(FIX, 'synthetic-cantab-patient-j.pdf')); await p.waitForSelector('text=Found 5 of 5');
  const v = await p.evaluate(() => ({ pal: document.querySelector('[data-m="pal.percentile"]').value, conf: document.querySelector('[data-confirm=pal]').checked, date: document.querySelector('input[type=date]').value }));
  assert(v.pal === '52' && v.conf === false && v.date === '2026-04-02', 'replaced and unconfirmed ' + JSON.stringify(v));
  await p.context().close();
});
await t('Confirmed CANTAB-only programme can be approved; follow-up adds a new dated record without overwriting baseline', async () => {
  const p = await newPage(b); await clinicLogin(p); await step1(p, { pseudonym: 'SYN-E02' }); await pathway(p, 'B');
  await p.setInputFiles('input[type=file]', path.join(FIX, 'synthetic-cantab-patient-e.pdf')); await p.waitForSelector('text=Found 5 of 5');
  for (const k of ['pal', 'swm_err', 'swm_strat', 'mts_speed', 'mts_att']) await p.check(`[data-confirm=${k}]`);
  await p.getByRole('button', { name: 'Save results and continue' }).click(); await p.waitForSelector('text=step 4 of 8');
  for (const s of ['Save profile and continue', 'Continue', 'Continue to review']) { await p.getByRole('button', { name: s, exact: true }).click(); await p.waitForTimeout(200); }
  assert(await p.isVisible('text=No blocking issues'), 'not blocked');
  await fieldByLabel(p, 'Approving clinician').fill('AJ'); await p.getByRole('button', { name: 'Record decision' }).click(); await p.waitForSelector('text=step 8 of 8');
  await p.getByRole('button', { name: 'Open participant record' }).click(); await p.getByRole('button', { name: 'Assessments' }).click();
  await p.getByRole('button', { name: 'Add MoCA result' }).click(); await mocaSections(p, { vse: 5, naming: 3, attention: 6, language: 3, abstraction: 2, recall: 3, orientation: 6 });
  await p.fill('input[type=date]', '2026-12-01'); await p.getByRole('button', { name: 'Save assessment' }).click(); await p.waitForTimeout(300);
  const db = await clinicDb(p); const pr = Object.values(db.participants).find(x => x.pseudonym === 'SYN-E02');
  assert(pr.assessments.length === 2 && pr.assessments[0].data.type === 'cantab' && pr.assessments[0].data.result.measures.pal.percentile.value === 3, 'baseline kept');
  assert(pr.assessments[0].provenance.source === 'pdf' && pr.assessments[0].provenance.reportFingerprint, 'provenance recorded');
  await p.context().close();
});
await t('10.3 MoCA-only: profile review shows a MoCA-supported recall concern; plan editor; approval; device follows the programme', async () => {
  const p = await newPage(b); await clinicLogin(p); await step1(p, { pseudonym: 'SYN-B01' }); await pathway(p, 'A');
  await mocaSections(p, { vse: 5, naming: 3, attention: 6, language: 3, abstraction: 2, recall: 1, orientation: 6 }); await p.fill('input[type=date]', '2026-11-02');
  await p.getByRole('button', { name: 'Save results and continue' }).click(); await p.waitForSelector('text=step 4 of 8');
  await p.getByRole('button', { name: 'Save profile and continue' }).click(); await p.waitForSelector('text=step 5 of 8');
  const row = await p.locator('tr', { has: p.locator('th', { hasText: 'Episodic memory' }) }).innerText(); assert(/MoCA-supported concern/.test(row) && /Delayed recall: 1\/5/.test(row), 'episodic row: ' + row);
  assert((await p.inputValue('[data-domain-priority=episodic_memory]')) === 'secondary', 'suggested secondary');
  await p.selectOption('[data-domain-priority=episodic_memory]', 'primary');
  await p.getByRole('button', { name: 'Continue', exact: true }).click(); await p.waitForSelector('text=step 6 of 8');
  assert(await p.isVisible('text=Week 1 preview'), 'schedule preview');
  const prim = await p.$$eval('[data-activity]', s => s.filter(x => x.value === 'primary').map(x => x.dataset.activity)); assert(prim.some(x => x.startsWith('m2:')), 'Remember It primary: ' + prim);
  await p.check('[data-exclude-game=m3]'); await p.waitForTimeout(200);
  await p.getByRole('button', { name: 'Continue to review' }).click(); await p.waitForSelector('text=step 7 of 8');
  await fieldByLabel(p, 'Approving clinician').fill('AJ'); await p.getByRole('button', { name: 'Record decision' }).click(); await p.waitForSelector('text=step 8 of 8');
  await p.getByRole('button', { name: 'Generate participant access code' }).click(); await p.waitForSelector('[data-code]'); const code = await p.getAttribute('[data-code]', 'data-code');
  const db = await clinicDb(p); const pr = Object.values(db.participants).find(x => x.pseudonym === 'SYN-B01');
  assert(pr.programmes.length === 2 && pr.programmes[1].data.state === 'approved' && pr.suggestions.length === 1 && pr.resolutions.length === 1, 'history kept');
  assert(pr.programmes[0].data.clinicianModifications.length > 0, 'clinician modifications recorded');
  await p.evaluate(() => { localStorage.removeItem('bts10:accounts'); location.hash = '#/welcome'; }); await p.reload(); await register(p, { code, name: 'Bina' });
  const plan = await p.evaluate(() => JSON.parse(localStorage.getItem('bts10:' + JSON.parse(localStorage.getItem('bts10:accounts')).current + ':profile')).plan);
  assert(plan.programme && plan.programme.activities.every(a => a.game !== 'm3'), 'device programme excludes m3');
  await p.evaluate(() => { location.hash = '#/activities'; }); await p.waitForTimeout(300); assert(!(await p.isVisible('text=Sequence Keeper')), 'excluded game not offered');
  await p.evaluate(() => { location.hash = '#/play/m3/tiles'; }); await p.waitForTimeout(400); assert(!(await p.$('.game')), 'excluded game cannot be opened directly');
  await p.context().close(); return 'code ' + code;
});
await t('10.3 NO_ELIGIBLE_ACTIVITY: excluding every game blocks activation with a clinician message', async () => {
  const p = await newPage(b); await clinicLogin(p); await step1(p, { pseudonym: 'SYN-O01' }); await pathway(p, 'D');
  await p.getByRole('button', { name: 'Save results and continue' }).click(); await p.waitForSelector('text=step 4 of 8');
  await p.getByRole('button', { name: 'Save profile and continue' }).click(); await p.getByRole('button', { name: 'Continue', exact: true }).click(); await p.waitForSelector('text=step 6 of 8');
  for (const g of ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8']) { await p.check(`[data-exclude-game=${g}]`); await p.waitForTimeout(80); }
  assert(await p.isVisible('text=NO_ELIGIBLE_ACTIVITY'), 'banner');
  await p.getByRole('button', { name: 'Continue to review' }).click(); await p.waitForSelector('text=step 7 of 8');
  assert(await p.isVisible('text=Activation is blocked') && await p.isVisible('text=NO_ELIGIBLE_ACTIVITY'), 'blocked');
  await fieldByLabel(p, 'Approving clinician').fill('AJ'); await p.getByRole('button', { name: 'Record decision' }).click(); await p.waitForTimeout(300);
  assert(await p.isVisible('text=step 7 of 8'), 'cannot activate'); await p.context().close();
});
await t('10.3 synthetic patients A–T load; discordance (H) is shown for review; plan revision needs re-approval', async () => {
  const p = await newPage(b); await clinicLogin(p); await p.getByRole('button', { name: 'Programme settings' }).first().click();
  await p.getByRole('button', { name: 'Load synthetic patients' }).click(); await p.waitForSelector('text=Loaded 20 synthetic patients');
  await p.getByRole('button', { name: 'Existing participants' }).first().click(); const n = await p.locator('table.data tr').count(); assert(n === 21, 'rows ' + n);
  await p.locator('tr', { hasText: 'SYN-H' }).getByRole('button', { name: 'Open' }).click(); await p.getByRole('button', { name: 'Cognitive profile' }).click();
  const row = await p.locator('tr', { has: p.locator('th', { hasText: 'Episodic memory' }) }).innerText(); assert(/Discordant/.test(row), row);
  assert(await p.isVisible('text=Discrepancies and timing'), 'flag card');
  await p.getByRole('button', { name: 'Suggested plan' }).click(); await p.getByRole('button', { name: /Save as a new draft version/ }).click(); await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Active programme' }).click(); assert(await p.isVisible('text=awaiting approval'), 'draft awaiting approval');
  await p.context().close();
});
if (MAIN) { await b.close();
fs.mkdirSync('/tmp/results', { recursive: true }); fs.writeFileSync('/tmp/results/clinician.json', JSON.stringify(results, null, 1));
console.log('CLINICIAN PASSED', results.filter(r => r.ok).length, 'of', results.length); }
