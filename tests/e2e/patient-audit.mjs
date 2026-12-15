/* 10.6 patient-screen audit: the same patient journey on two builds (BEFORE = frozen 10.5, AFTER = 10.6), with
   screenshots and layout / cognitive-load measurements. Synthetic data only.
   Usage: BEFORE=http://localhost:8772/ AFTER=http://localhost:8766/ OUT=/tmp/audit106 node e2e/patient-audit.mjs */
import { launch, newPage, register } from './helpers.mjs';
import { programme, TODAY, addPrescribed, fieldByLabel } from './programme-helpers.mjs';
import { METRICS_FN } from './metrics.mjs';
import fs from 'node:fs'; import path from 'node:path'; import url from 'node:url';
const OUT = process.env.OUT || '/tmp/audit106'; fs.mkdirSync(OUT, { recursive: true });
const STEP_SRC = fs.readFileSync(path.join(path.dirname(url.fileURLToPath(import.meta.url)), '..', '..', 'src', 'dev', 'review-autoplay.js'), 'utf8').replace('export function reviewStep', 'window.__reviewStep = function');
const STEP = '{' + STEP_SRC + '}';   // block-scoped so that injecting twice is harmless
const rows = [];
const shot = (p, rel) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); return p.screenshot({ path: f }); };
async function measure(p, extra) { const m = await p.evaluate(METRICS_FN); rows.push(Object.assign(extra, m)); return m; }
const setA11y = (p, a) => p.evaluate(a => { const acc = JSON.parse(localStorage.getItem('bts10:accounts') || '{}'); if (acc.current) { const k = 'bts10:' + acc.current + ':profile', pr = JSON.parse(localStorage.getItem(k)); pr.a11y = Object.assign({}, pr.a11y || {}, a); localStorage.setItem(k, JSON.stringify(pr)); } else localStorage.setItem('bts10:a11y', JSON.stringify(Object.assign(JSON.parse(localStorage.getItem('bts10:a11y') || '{}'), a))); }, a);
const goHash = async (p, h) => { await p.evaluate(h => { location.hash = h; }, h); await p.reload(); await p.waitForTimeout(450); };
const step = (p, s) => p.evaluate(s => window.__reviewStep(s), s);
async function loopUntil(p, strategy, cond, max = 1200) { for (let i = 0; i < max; i++) { if (await p.evaluate(cond)) return true; const r = await step(p, strategy); await p.waitForTimeout(r ? 70 : 110); } return false; }
const GRID = [[320, 640], [360, 760], [390, 844], [430, 932], [768, 1024], [1280, 900]];

async function journey(label, base) {
  const b = await launch(); const p = await newPage(b, { width: 390, height: 844 });
  await p.goto(base + '?dev=1&seed=7#/welcome'); await p.waitForTimeout(400);
  const code = await programme(p, 'SYN-AUD-' + label.toUpperCase());
  const uis = label === 'after' ? ['standard', 'simplified', 'supported'] : ['standard'];
  /* ---- onboarding, captured step by step (English, normal text, 390 px) ---- */
  await p.evaluate(() => { localStorage.removeItem('bts10:accounts'); location.hash = '#/welcome'; }); await p.reload(); await p.waitForTimeout(400);
  const ob = async name => { await shot(p, `${label}/onboarding/${name}.png`); await measure(p, { build: label, state: 'onboarding_' + name, width: 390, text: 1, ui: 'standard', lang: 'en' }); };
  await ob('1-language'); await p.getByRole('button', { name: 'English', exact: true }).click(); await p.waitForTimeout(300);
  await ob('2-code'); await p.fill('#code', 'WRONG1'); await p.getByRole('button', { name: /^Continue$/ }).click(); await p.waitForTimeout(500); await ob('2b-code-error');
  await p.fill('#code', code); await p.getByRole('button', { name: /^Continue$/ }).click(); await p.waitForTimeout(400);
  await ob('3-name'); await p.fill('#nick', 'Ramesh'); await p.getByRole('button', { name: /^Continue$/ }).click(); await p.waitForTimeout(300);
  await ob('4-consent'); await p.getByRole('button', { name: /I agree/ }).click(); await p.waitForTimeout(300);
  await ob('5-comfort'); await p.getByRole('button', { name: /^Continue$/ }).click(); await p.waitForTimeout(300);
  await ob('6-try'); await p.locator('[data-tc="1"]').first().click(); await p.waitForTimeout(300); await ob('7-ready');
  await p.getByRole('button', { name: /home page/ }).click(); await p.waitForTimeout(500);
  /* ---- home states across widths, text sizes and (after) interfaces ---- */
  async function grid(state, prepare) {
    for (const ui of uis) for (const text of [1, 1.5]) for (const [w, hgt] of GRID) {
      if (ui !== 'standard' && !(w === 390 || w === 320)) continue;
      await setA11y(p, { textScale: text, ui: label === 'after' ? ui : undefined }); await p.setViewportSize({ width: w, height: hgt });
      await prepare(); await measure(p, { build: label, state, width: w, text, ui, lang: 'en' });
      if (w === 390) await shot(p, `${label}/home/${state}-${ui}-text${text}.png`);
    }
    await setA11y(p, { textScale: 1, ui: label === 'after' ? 'standard' : undefined }); await p.setViewportSize({ width: 390, height: 844 });
  }
  await grid('home_readiness', () => goHash(p, '#/home'));
  await p.getByRole('button', { name: 'Ready to practise' }).click(); await p.waitForTimeout(300);
  await grid('home_plan_not_started', () => goHash(p, '#/home'));
  const first = await p.evaluate(() => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current; return JSON.parse(localStorage.getItem('bts10:' + id + ':events')).filter(e => e.type === 'prescription').pop().blocks; });
  /* returning after an absence: the last practice was 10 days ago */
  await p.evaluate(() => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current, k = 'bts10:' + id + ':events', evs = JSON.parse(localStorage.getItem(k)); evs.push({ eid: 'old1', type: 'session_end', localDate: '2000-01-01', ts: Date.now() - 10 * 864e5, pid: id, pathway: 'optional', completed: true, time: { activeMs: 60000 } }); localStorage.setItem(k, JSON.stringify(evs)); });
  await goHash(p, '#/home'); await shot(p, `${label}/home/home_returning_after_absence.png`); await measure(p, { build: label, state: 'home_returning_after_absence', width: 390, text: 1, ui: 'standard', lang: 'en' });
  await addPrescribed(p, first[0].ref, 300, { completed: true, discontinuationReason: null });
  await grid('home_in_progress', () => goHash(p, '#/home'));
  /* offline */
  await p.context().setOffline(true); await p.evaluate(() => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current, k = 'bts10:' + id + ':outbox'; const o = JSON.parse(localStorage.getItem(k) || '[]'); o.push({ eid: 'pending1', type: 'app_open', localDate: '2000-01-02', ts: Date.now() }); localStorage.setItem(k, JSON.stringify(o)); location.hash = '#/progress'; });
  await p.waitForTimeout(300); await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForTimeout(500);
  await shot(p, `${label}/home/home_offline.png`); await measure(p, { build: label, state: 'home_offline', width: 390, text: 1, ui: 'standard', lang: 'en', offlineNoteShown: await p.isVisible('text=/offline|No internet/') });
  await p.context().setOffline(false);
  /* other participant pages */
  for (const [hash, st] of [['#/progress', 'page_progress'], ['#/help', 'page_help'], ['#/settings', 'page_settings']]) { await goHash(p, hash); await shot(p, `${label}/pages/${st}.png`); await measure(p, { build: label, state: st, width: 390, text: 1, ui: 'standard', lang: 'en' }); }
  /* ---- an activity: instructions, practice, block-end check-in, completion (390 normal; 320 enlarged), per interface ---- */
  for (const ui of uis) for (const [w, hgt, text] of [[390, 844, 1], [320, 640, 1.5]]) {
    await setA11y(p, { textScale: text, ui: label === 'after' ? ui : undefined }); await p.setViewportSize({ width: w, height: hgt });
    /* each run starts from an unfinished day: today's completed prescribed blocks are cleared (synthetic data) */
    await p.evaluate(() => { const id = JSON.parse(localStorage.getItem('bts10:accounts')).current, k = 'bts10:' + id + ':events'; localStorage.setItem(k, JSON.stringify(JSON.parse(localStorage.getItem(k)).filter(e => !(e.type === 'session_end' && e.pathway === 'prescribed')))); });
    await goHash(p, '#/home'); await p.addScriptTag({ content: STEP });
    if (!(await p.$('#startmine'))) { const r = p.getByRole('button', { name: 'Ready to practise' }); if (await r.count()) await r.click(); await p.waitForTimeout(300); }
    if (!(await p.$('#startmine'))) { await shot(p, `${label}/debug-no-start-${ui}-${w}.png`); console.log('NO START', label, ui, w, (await p.locator('main').innerText()).slice(0, 300).replace(/\n/g, ' | ')); continue; }
    await p.click('#startmine'); await p.waitForSelector('.game .intro'); await p.addScriptTag({ content: STEP });
    const tag = `${ui}-${w}px-text${text}`, M = st => measure(p, { build: label, state: st, width: w, text, ui, lang: 'en' });
    await shot(p, `${label}/activity/1-instructions-${tag}.png`); await M('activity_instructions');
    await loopUntil(p, 'perfect', () => (document.querySelector('.game') || {}).dataset?.phase === 'scored' && !document.querySelector('.scrim'));
    await p.waitForTimeout(250); await shot(p, `${label}/activity/2-practice-${tag}.png`); await M('activity_scored');
    const gotDialog = await loopUntil(p, 'perfect', () => (document.querySelector('.game') || {}).dataset?.phase === 'scored' && !!document.querySelector('.scrim') || !!document.querySelector('.summary'));
    if (gotDialog && await p.$('.scrim')) { await shot(p, `${label}/activity/3-between-blocks-${tag}.png`); await M('activity_between_blocks'); }
    await loopUntil(p, 'perfect', () => !!document.querySelector('.summary'), 3000); await p.waitForTimeout(250);
    await shot(p, `${label}/activity/4-completion-${tag}.png`); await M('activity_completion');
  }
  /* Hindi (after: supported; before: standard), 390 px normal text */
  await p.setViewportSize({ width: 390, height: 844 }); await setA11y(p, { textScale: 1, ui: label === 'after' ? 'supported' : undefined });
  await p.evaluate(() => { localStorage.setItem('bts10:lang', '"hi"'); const acc = JSON.parse(localStorage.getItem('bts10:accounts')); const k = 'bts10:' + acc.current + ':profile', pr = JSON.parse(localStorage.getItem(k)); pr.lang = 'hi'; localStorage.setItem(k, JSON.stringify(pr)); });
  await goHash(p, '#/home'); await shot(p, `${label}/hindi/home.png`); await measure(p, { build: label, state: 'home_hindi', width: 390, text: 1, ui: label === 'after' ? 'supported' : 'standard', lang: 'hi' });
  await goHash(p, '#/settings'); await shot(p, `${label}/hindi/settings.png`);
  const errs = p.errors.slice(); await b.close(); return errs;
}
const before = process.env.BEFORE ? await journey('before', process.env.BEFORE.replace(/\/?$/, '/')) : [];
const after = process.env.AFTER ? await journey('after', process.env.AFTER.replace(/\/?$/, '/')) : [];
const cols = [...new Set(rows.flatMap(r => Object.keys(r)))];
fs.writeFileSync(path.join(OUT, 'patient-screen-metrics.csv'), [cols.join(','), ...rows.map(r => cols.map(c => JSON.stringify(r[c] ?? '')).join(','))].join('\n') + '\n');
fs.writeFileSync(path.join(OUT, 'page-errors.json'), JSON.stringify({ before, after }, null, 1));
console.log('AUDIT DONE rows', rows.length, 'page errors before', before.length, 'after', after.length);
