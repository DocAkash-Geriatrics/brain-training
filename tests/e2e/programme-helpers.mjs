/* shared helpers for 10.5–10.6 browser scripts (copied from programme105.mjs, which keeps its own copy unchanged) */
import { register } from './helpers.mjs';
import { clinicLogin, step1, pathway, mocaSections } from './clinician.mjs';
import path from 'node:path'; import url from 'node:url';
const FIX = path.join(path.dirname(url.fileURLToPath(import.meta.url)), '..', 'fixtures');
export const fieldByLabel = (p, label) => p.locator('.field', { has: p.locator('label', { hasText: label }) }).locator('input, select, textarea').first();
export const acct = p => p.evaluate(() => JSON.parse(localStorage.getItem('bts10:accounts')).current);
export const devEvents = p => p.evaluate(() => JSON.parse(localStorage.getItem('bts10:' + JSON.parse(localStorage.getItem('bts10:accounts')).current + ':events') || '[]'));
export const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
export const addDays = (s, n) => { const [y, m, d] = s.split('-').map(Number); return iso(new Date(y, m - 1, d + n)); };
export const TODAY = iso(new Date());
export const at10 = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 10, 0, 0); };

/* clinician: MoCA-only (or C/D) workflow, then confirm a 7-day schedule from `start` with `minutes` and `sessions` */
export async function programme(p, pseudonym, { start = TODAY, minutes = 15, sessions = 1, path: pw = 'A', ui = null } = {}) {
  await clinicLogin(p); await step1(p, { pseudonym }); await pathway(p, pw);
  if (pw === 'A' || pw === 'C') { await mocaSections(p, { vse: 5, naming: 3, attention: 6, language: 3, abstraction: 2, recall: 1, orientation: 6 }); await p.locator('input[type=date]').first().fill('2026-11-02'); }
  if (pw === 'C') { await p.setInputFiles('input[type=file]', path.join(FIX, 'synthetic-cantab-patient-e.pdf')); await p.waitForSelector('text=Found 5 of 5'); for (const k of ['pal', 'swm_err', 'swm_strat', 'mts_speed', 'mts_att']) await p.check(`[data-confirm=${k}]`); }
  const next = await p.getByRole('button', { name: /Save results and continue|Continue/ }).first(); await next.click(); await p.waitForSelector('text=step 4 of 8');
  for (const s of ['Save profile and continue', 'Continue', 'Continue to review']) { if (s === 'Continue to review' && ui) await p.selectOption('[data-interface]', ui); await p.getByRole('button', { name: s, exact: true }).click(); await p.waitForTimeout(150); }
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
export async function device(p, code, name = 'Ramesh', language) { await p.evaluate(() => { localStorage.removeItem('bts10:accounts'); location.hash = '#/welcome'; }); await p.reload(); await register(p, Object.assign({ code, name }, language ? { language } : {})); }
export async function home(p) { await p.evaluate(() => { location.hash = '#/home'; }); await p.reload(); await p.waitForTimeout(300); }
/* add prescribed seconds as the device itself would record them for a block (session_end) */
export const addPrescribed = (p, ref, seconds, extra = {}) => p.evaluate(([ref, seconds, extra, td]) => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current, k = 'bts10:' + id + ':events', evs = JSON.parse(localStorage.getItem(k));
  evs.push(Object.assign({ eid: 'inj' + Math.random().toString(36).slice(2), type: 'session_end', localDate: td, ts: Date.now(), pid: id, pathway: 'prescribed', blockRef: ref, completed: false, discontinuationReason: 'left_to_home', time: { activeMs: seconds * 1000 } }, extra)); localStorage.setItem(k, JSON.stringify(evs)); }, [ref, seconds, extra, TODAY]);

