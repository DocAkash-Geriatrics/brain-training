/* 10.6 activity screenshots and layout measurements through the review environment (review.html).
   Usage: BTS_URL=http://localhost:8766/ OUT=/tmp/shots106 node e2e/review-capture.mjs [only=m2:names]
   For every mode: instructions, demonstration, easiest level, intermediate level, incorrect response, completion
   (English, Standard, 390 px). Representative Hindi + Supported + enlarged text for one mode per game. Layout
   measurements for all modes at 320 and 390 px, and for one mode per game at 320/360/390/430/768/1280 px with
   normal and enlarged text. Synthetic demonstration data only. */
import { launch } from './helpers.mjs';
import { GAMES_INDEX } from './review-index.mjs';
import { METRICS_FN } from './metrics.mjs';
import fs from 'node:fs'; import path from 'node:path';
const BASE = (process.env.BTS_URL || 'http://localhost:8765/').replace(/\/$/, '') + '/review.html';
const OUT = process.env.OUT || '/tmp/shots106'; const ONLY = process.argv[2] || process.env.ONLY || null;
fs.mkdirSync(OUT, { recursive: true });

const results = [], b = await launch();
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
async function open(page, q) {
  const u = BASE + '?' + new URLSearchParams(Object.assign({ lang: 'en', ui: 'standard', level: '0', helper: '0', text: '1', path: 'prescribed', seed: '2026', panel: '0', speed: '20' }, q)).toString();
  await page.goto(u); await page.waitForSelector('.game .intro', { timeout: 15000 });
}
const shot = (page, rel) => { const f = path.join(OUT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); return page.screenshot({ path: f }); };
const measure = async (page, extra) => { const m = await page.evaluate(METRICS_FN); results.push(Object.assign(extra, m)); return m; };
const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r('timeout'), ms))]);
const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(String(e)));
const MODES = process.env.MODES ? process.env.MODES.split(',') : null, TAG = process.env.TAG || '', REPS = process.env.REPS !== '0';
const modes = GAMES_INDEX.filter(m => (!ONLY || m.id === ONLY) && (!MODES || MODES.includes(m.id)));
const status = [];
for (const m of modes) {
  const i = GAMES_INDEX.findIndex(x => x.id === m.id);
  const dir = `activities/${String(i + 1).padStart(2, '0')}-${m.id.replace(':', '-')}`; const st = { id: m.id, steps: m.steps };
  try {
    await open(page, { mode: m.id, level: '0' }); await shot(page, `${dir}/1-instructions.png`); await measure(page, { mode: m.id, state: 'instructions', width: 390, text: 1, ui: 'standard', lang: 'en' });
    if (!m.simple) { await page.click('.nextbtn'); await page.waitForTimeout(450); await shot(page, `${dir}/2-demonstration.png`); st.demo = 'captured'; } else st.demo = 'none (simple activity: no demonstration)';
    const r1 = await withTimeout(page.evaluate(() => window.__review.toScored()), 60000);
    st.scored = r1 === true; await page.waitForTimeout(300); await shot(page, `${dir}/3-easiest-level.png`); await measure(page, { mode: m.id, state: 'easiest_level', width: 390, text: 1, ui: 'standard', lang: 'en' });
    const w = await withTimeout(page.evaluate(() => window.__review.wrongAnswer()), 60000); await page.waitForTimeout(700); await shot(page, `${dir}/5-incorrect-response.png`); st.incorrect = w || 'no answer possible at this moment';
    const r2 = await withTimeout(page.evaluate(() => window.__review.finish()), 150000); st.completed = r2 === true; await page.waitForTimeout(300); await shot(page, `${dir}/6-completion.png`);
    if (m.steps > 1) { const mid = Math.floor((m.steps - 1) / 2) || 1; await open(page, { mode: m.id, level: String(mid) }); await withTimeout(page.evaluate(() => window.__review.toScored()), 60000); await page.waitForTimeout(300); await shot(page, `${dir}/4-intermediate-level-${mid + 1}-of-${m.steps}.png`); st.intermediate = `level ${mid + 1} of ${m.steps}`; }
    else st.intermediate = 'only one level';
    /* 320 px measurements */
    await page.setViewportSize({ width: 320, height: 640 }); await open(page, { mode: m.id, level: '0' }); await measure(page, { mode: m.id, state: 'instructions', width: 320, text: 1, ui: 'standard', lang: 'en' });
    await withTimeout(page.evaluate(() => window.__review.toScored()), 60000); await page.waitForTimeout(250); await measure(page, { mode: m.id, state: 'easiest_level', width: 320, text: 1, ui: 'standard', lang: 'en' });
    await page.setViewportSize({ width: 390, height: 844 });
  } catch (e) { st.error = String(e.message || e).slice(0, 200); await page.setViewportSize({ width: 390, height: 844 }); }
  status.push(st); console.log(m.id, JSON.stringify(st));
}
/* representative Hindi + Supported + enlarged text, one mode per game; and the width/text-size grid */
const reps = REPS ? [...new Map(GAMES_INDEX.map(m => [m.id.split(':')[0], m])).values()] : [];
for (const m of reps) {
  try {
    await open(page, { mode: m.id, lang: 'hi', ui: 'supported', text: '1.5', helper: '1' }); await shot(page, `hindi-supported/${m.id.replace(':', '-')}-1-instructions.png`); await measure(page, { mode: m.id, state: 'instructions', width: 390, text: 1.5, ui: 'supported', lang: 'hi' });
    await withTimeout(page.evaluate(() => window.__review.toScored()), 60000); await page.waitForTimeout(300); await shot(page, `hindi-supported/${m.id.replace(':', '-')}-2-practice.png`); await measure(page, { mode: m.id, state: 'easiest_level', width: 390, text: 1.5, ui: 'supported', lang: 'hi' });
    for (const ui of ['simplified']) { await open(page, { mode: m.id, ui }); await shot(page, `simplified/${m.id.replace(':', '-')}-instructions.png`); }
    for (const width of [320, 360, 390, 430, 768, 1280]) for (const text of ['1', '1.5']) {
      await page.setViewportSize({ width, height: width >= 768 ? 1024 : (width === 320 ? 640 : 844) });
      await open(page, { mode: m.id, text }); await measure(page, { mode: m.id, state: 'instructions', width, text: +text, ui: 'standard', lang: 'en' });
      await withTimeout(page.evaluate(() => window.__review.toScored()), 60000); await page.waitForTimeout(250); await measure(page, { mode: m.id, state: 'easiest_level', width, text: +text, ui: 'standard', lang: 'en' });
      if (text === '1.5' && [320, 768, 1280].includes(width)) await shot(page, `widths/${m.id.replace(':', '-')}-${width}px-enlarged.png`);
    }
    await page.setViewportSize({ width: 390, height: 844 });
  } catch (e) { console.log('rep error', m.id, String(e.message || e).slice(0, 160)); await page.setViewportSize({ width: 390, height: 844 }); }
}
await b.close();
const cols = Object.keys(results[0] || {});
fs.writeFileSync(path.join(OUT, `activity-layout-metrics${TAG}.csv`), [cols.join(','), ...results.map(r => cols.map(c => JSON.stringify(r[c] ?? '')).join(','))].join('\n') + '\n');
fs.writeFileSync(path.join(OUT, `activity-capture-status${TAG}.json`), JSON.stringify({ status, pageErrors: errors }, null, 1));
console.log('CAPTURE DONE', status.length, 'modes;', status.filter(s => s.completed).length, 'completed;', status.filter(s => s.error).length, 'errors;', errors.length, 'page errors');
