import { chromium } from 'playwright';
export const BASE = process.env.BTS_URL || 'http://localhost:8765/';
export async function launch() {
  return chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox'] });
}
export async function newPage(browser, { width = 390, height = 844, testHooks = true, seed = 7, speed = 20, extra = {} } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  const page = await ctx.newPage();
  page.errors = [];
  page.on('pageerror', e => page.errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_|net::/.test(m.text())) page.errors.push(m.text()); });
  await page.addInitScript(({ testHooks, speed, extra }) => { if (testHooks) window.__BTS_TEST__ = true; window.__BTS_SPEED__ = speed; Object.assign(window, extra); try { speechSynthesis.speak = u => setTimeout(() => u.onend && u.onend(), 5); speechSynthesis.cancel = () => {}; } catch (e) {} }, { testHooks, speed, extra });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
  await page.goto(BASE + '?dev=1&seed=' + seed + '#/welcome');
  return page;
}
export async function register(page, { code = 'DEMOSUP1', name = 'Kamla', language = 'English' } = {}) {
  await page.getByRole('button', { name: language, exact: true }).click();
  await page.fill('#code', code); await page.getByRole('button', { name: /^Continue$|^आगे$/ }).click();
  await page.fill('#nick', name); await page.getByRole('button', { name: /^Continue$|^आगे$/ }).click();
  await page.getByRole('button', { name: /I agree|सहमत/ }).click();
  await page.getByRole('button', { name: /^Continue$|^आगे$/ }).click();
  await page.locator('[data-tc="1"]').first().click();
  await page.getByRole('button', { name: /home page|होम पेज/ }).click();
  await page.waitForSelector('text=/Today|आज की|How are you feeling|आज आप कैसा|rest day|आराम का दिन|programme starts|कार्यक्रम .* से शुरू/');
}
