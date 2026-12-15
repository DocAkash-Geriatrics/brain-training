/* Local activity review environment (10.6, development only). Opens any of the 41 activity modes directly with
   deterministic demonstration data, in English or Hindi, in the Standard, Simplified or Supported interface, at any
   difficulty level, independent or caregiver-assisted, with normal or enlarged text. It uses a synthetic review-only
   profile on this device; no clinic, no real patient data, no credentials. The settings are kept in the address
   (review.html?mode=m2:names&lang=hi&ui=supported&level=0&helper=1&text=1.5&path=prescribed&seed=2026) so that a view
   can be shared and reproduced exactly. */
import * as store from '../core/store.js';
import * as settings from '../core/settings.js';
import { setLang, L } from '../core/i18n.js';
import { GAMES, byId, modeOf } from '../games/registry.js';
import { runActivity } from '../flow/gameflow.js';
import { reviewStep } from './review-autoplay.js';

window.__BTS_TEST__ = true;      // enables the hidden answer markers used by the review buttons (never in the participant app)
window.__BTS_REVIEW__ = true;
const Q = new URLSearchParams(location.search);
if (Q.get('speed')) window.__BTS_SPEED__ = Math.max(1, Math.min(20, Number(Q.get('speed')) || 1));   // automated screenshots only
if (Q.get('panel') === '0') document.getElementById('rv-panel').style.display = 'none';
const opt = { mode: Q.get('mode') || 'm2:names', lang: Q.get('lang') === 'hi' ? 'hi' : 'en', ui: Q.get('ui') || 'standard', level: Q.get('level') ?? '0', helper: Q.get('helper') === '1', text: Number(Q.get('text') || 1), path: Q.get('path') || 'prescribed', width: Q.get('width') || 'wfull', seed: Q.get('seed') || '2026', voice: Q.get('voice') === '1' };
if (!Q.get('seed')) { Q.set('seed', opt.seed); history.replaceState(null, '', '?' + Q.toString()); }   // rng() reads ?seed=

/* review-only synthetic profile; the person's own account on this device is restored when the page closes */
const RID = 'review-demo';
const prev = store.listAccounts().length ? JSON.parse(localStorage.getItem('bts10:accounts') || '{}').current : null;
if (prev && prev !== RID) sessionStorage.setItem('bts-review-prev', prev);
if (!store.profile(RID)) store.addAccount({ id: RID, nickname: opt.lang === 'hi' ? 'सुशीला' : 'Sushila', createdAt: Date.now(), consent: { version: 'review', at: Date.now() }, onboarding: 'done', review: true, synthetic: true, plan: null });
store.setCurrent(RID);
store.saveLevels({});                       // every review opens at the chosen level, not a remembered one
window.addEventListener('pagehide', () => { const p = sessionStorage.getItem('bts-review-prev'); if (p) store.setCurrent(p); });
setLang(opt.lang);
settings.update({ ui: opt.ui, helper: opt.helper, textScale: opt.text, voice: opt.voice });

/* ---------- controls ---------- */
const $ = id => document.getElementById(id);
for (const g of GAMES) { const og = document.createElement('optgroup'); og.label = L(g.name); for (const m of g.modes) { const o = document.createElement('option'); o.value = g.id + ':' + m.id; o.textContent = `${g.id}:${m.id} — ${L(m.name)}`; og.appendChild(o); } $('rv-mode').appendChild(og); }
$('rv-mode').value = opt.mode; $('rv-lang').value = opt.lang; $('rv-ui').value = opt.ui; $('rv-helper').value = opt.helper ? '1' : '0'; $('rv-text').value = String(opt.text); $('rv-path').value = opt.path; $('rv-width').value = opt.width; $('rv-seed').value = opt.seed; $('rv-voice').value = opt.voice ? '1' : '0';
function fillLevels() {
  const [gid, mid] = $('rv-mode').value.split(':'), m = modeOf(byId(gid), mid);
  $('rv-level').innerHTML = m.steps.map((s, i) => `<option value="${i}">Level ${i + 1} of ${m.steps.length} — ${s.id} (${s.tier})</option>`).join('');
  $('rv-level').value = String(Math.min(Number(opt.level) || 0, m.steps.length - 1));
}
fillLevels(); $('rv-mode').addEventListener('change', () => { opt.level = '0'; fillLevels(); });
$('rv-frame').className = 'rv-frame ' + opt.width;
$('rv-width').addEventListener('change', e => { $('rv-frame').className = 'rv-frame ' + e.target.value; });
const params = () => new URLSearchParams({ mode: $('rv-mode').value, lang: $('rv-lang').value, ui: $('rv-ui').value, level: $('rv-level').value, helper: $('rv-helper').value, text: $('rv-text').value, path: $('rv-path').value, width: $('rv-width').value, seed: $('rv-seed').value, voice: $('rv-voice').value });
$('rv-open').addEventListener('click', () => { location.search = '?' + params().toString(); });
$('rv-link').addEventListener('click', async e => { e.preventDefault(); const url = location.origin + location.pathname + '?' + params().toString(); try { await navigator.clipboard.writeText(url); status('Link copied.'); } catch (x) { status(url); } });
$('rv-hide').addEventListener('click', () => { const c = $('rv-controls'), a = $('rv-actions'); const hide = !c.hidden; c.hidden = hide; a.hidden = hide; $('rv-hide').textContent = hide ? 'show controls' : 'hide controls'; });
const status = t => { $('rv-status').textContent = t; };

/* ---------- scripted review actions (correct, incorrect, repeated mistakes, hint, fatigue, early stop) ---------- */
const sleep = ms => new Promise(r => setTimeout(r, ms));
const dialogTitle = () => { const d = document.querySelector('.scrim .dialog h2'); return d ? d.innerText : null; };
const phase = () => (document.querySelector('.game') || {}).dataset?.phase || '';
async function loop(strategy, until, max = 1500) {
  for (let i = 0; i < max; i++) { if (until()) return true; const r = reviewStep(strategy); if (r === 'SUMMARY') return until(); await sleep(r ? 90 : 120); }
  return false;
}
let busy = false;
document.querySelectorAll('#rv-actions button').forEach(b => b.addEventListener('click', async () => {
  if (busy) return; busy = true; const act = b.dataset.act;
  try {
    if (act === 'right' || act === 'wrong') status('Did: ' + (reviewStep(act === 'right' ? 'perfect' : 'zero') || 'nothing to answer right now'));
    if (act === 'repeated') { const ok = await loop('scoredWrong', () => /easier|आसान|already the easiest|सबसे आसान/i.test(dialogTitle() || '')); if (!ok) await loop('zero', () => /easier|आसान/i.test(dialogTitle() || ''), 300); status(dialogTitle() ? 'Shown: ' + dialogTitle() : 'Repeated mistakes entered (scored practice must have started).'); }
    if (act === 'hint') { const h = [...document.querySelectorAll('.gctrl button')].find(x => /Help|मदद/.test(x.innerText)); if (h) h.click(); status('Opened Help.'); }
    if (act === 'toscored') { await loop('perfect', () => phase() === 'scored' && !document.querySelector('.scrim')); status('Now in scored practice.'); }
    if (act === 'toblockend') { await loop('perfect', () => phase() === 'scored' && !!document.querySelector('.scrim') && !/Shall we|आसान कर दें/.test(dialogTitle() || '')); status(dialogTitle() ? 'Shown: ' + dialogTitle() : 'End of block reached.'); }
    if (act === 'stop') { const p = [...document.querySelectorAll('.gctrl button')].find(x => /Pause|रोकें/.test(x.innerText)); if (p) { p.click(); await sleep(300); const f = [...document.querySelectorAll('.scrim button')].find(x => /Finish for today|आज के लिए बस/.test(x.innerText)); if (f) f.click(); } status('Stopped early.'); }
    if (act === 'finish') { await loop('perfect', () => !!document.querySelector('.summary'), 4000); status('Completed.'); }
  } finally { busy = false; }
}));

/* the same actions for automated screenshots (tests/e2e/review-capture.mjs) */
window.__review = {
  phase, dialogTitle,
  right: () => reviewStep('perfect'), wrong: () => reviewStep('zero'),
  /* advance through presentation screens until an answer is asked for, then give a wrong answer */
  wrongAnswer: async () => { for (let i = 0; i < 300; i++) { if (document.querySelector('.scrim')) { reviewStep('perfect'); await sleep(120); continue; } const st = document.querySelector('.stage'); const asks = st && [...st.querySelectorAll('[data-tc], .numin[data-answer]')].some(e => e.offsetParent !== null) && !st.querySelector('.nextbtn'); if (asks) return reviewStep('zero'); const r = reviewStep('perfect'); await sleep(r ? 90 : 120); } return null; },
  toScored: () => loop('perfect', () => phase() === 'scored' && !document.querySelector('.scrim')),
  toBlockEnd: () => loop('perfect', () => phase() === 'scored' && !!document.querySelector('.scrim') && !/Shall we|आसान कर दें/.test(dialogTitle() || '')),
  repeated: async () => { await loop('scoredWrong', () => /easier|आसान|already the easiest|सबसे आसान/i.test(dialogTitle() || ''), 600); return dialogTitle(); },
  finish: () => loop('perfect', () => !!document.querySelector('.summary'), 4000)
};
/* ---------- open the activity ---------- */
const [gid, mid] = opt.mode.split(':'), game = byId(gid), mode = modeOf(game, mid);
const level = Math.min(Number(opt.level) || 0, mode.steps.length - 1);
document.title = `Review ${opt.mode} · ${opt.lang} · ${opt.ui} · level ${level + 1}`;
runActivity({ app: $('app'), game, mode, startTier: 'supported', clinicianOverride: { [opt.mode]: level }, pathway: opt.path === 'prescribed' ? 'prescribed' : 'free',
  timeBudgetMs: opt.path === 'prescribed' ? 240000 : null, uiLevel: opt.ui, onExit: () => { status('The participant chose to leave. Press "Open activity" to review again.'); } })
  .catch(e => { console.error(e); status('Error: ' + e.message); });
