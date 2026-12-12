/* Screenshots of every activity: introduction, example, and a scored trial (phone width 390). */
import { launch, newPage, register } from './helpers.mjs';
import { playActivity } from './autoplayer.mjs';
import fs from 'node:fs';
const dir = process.env.SHOTS || '/tmp/shots/activities'; fs.mkdirSync(dir, { recursive: true });
const language = process.argv[2] || 'English';
const b = await launch(); const p = await newPage(b, { speed: 20 }); await register(p, { code: 'DEMOSTD1', name: 'Screens', language });
const modes = await p.evaluate(async () => (await import('/src/games/registry.js')).GAMES.flatMap(g => g.modes.map(m => [g.id, m.id])));
const tag = language === 'English' ? 'en' : 'hi';
for (const [g, m] of modes) {
  await p.evaluate(h => { location.hash = h; }, `#/play/${g}/${m}`); await p.waitForSelector('.game .intro');
  await p.screenshot({ path: `${dir}/${tag}-${g}-${m}-1-intro.png` });
  await p.locator('.stage .nextbtn').click(); await p.waitForTimeout(900);
  await p.screenshot({ path: `${dir}/${tag}-${g}-${m}-2-example.png` });
  let shot = false;
  await playActivity(p, { strategy: 'mixed', timeoutMs: 200000, onStep: async () => {
    if (shot) return;
    const scored = await p.evaluate(() => { const s = document.querySelector('.stage .status'); const t = s ? s.innerText : ''; return document.querySelector('.pbar i') && !/Practice|अभ्यास|check|जाँच|Example|उदाहरण/.test(t) && !document.querySelector('.scrim') && document.querySelector('.stage button:not([disabled])'); });
    if (scored) { await p.waitForTimeout(150); await p.screenshot({ path: `${dir}/${tag}-${g}-${m}-3-activity.png` }); shot = true; }
  } });
  if (!shot) await p.screenshot({ path: `${dir}/${tag}-${g}-${m}-3-activity.png` });
  await p.screenshot({ path: `${dir}/${tag}-${g}-${m}-4-summary.png` });
  await p.evaluate(() => { location.hash = '#/home'; }); await p.waitForTimeout(300);
}
for (const r of ['#/home', '#/activities', '#/progress', '#/settings', '#/help']) { await p.evaluate(h => { location.hash = h; }, r); await p.waitForTimeout(400); await p.screenshot({ path: `${dir}/${tag}-page-${r.slice(2)}.png`, fullPage: true }); }
console.log('screens done', fs.readdirSync(dir).length); await b.close();
