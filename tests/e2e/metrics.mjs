/* layout and cognitive-load measurements for patient screens (10.6 audit) */
export const METRICS_FN = `(() => {
  const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && !e.closest('[hidden],#rv-panel,details:not([open]) > :not(summary)'); };
  const inter = [...document.querySelectorAll('button, a[href], input, select, textarea, summary')].filter(vis);
  const scrim = document.querySelector('.scrim .dialog');
  const pool = scrim ? [...scrim.querySelectorAll('button')].filter(vis) : inter;
  const primary = (scrim && scrim.querySelector('.btn.primary')) || document.querySelector('#startmine') || [...document.querySelectorAll('.nextbtn, main .btn.primary, .choices button')].find(vis) || null;
  const pr = primary ? primary.getBoundingClientRect() : null;
  const small = [...document.querySelectorAll('main *, .scrim *')].filter(e => vis(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim().length > 1) && parseFloat(getComputedStyle(e).fontSize) < 16).length;
  const minT = pool.length ? Math.round(Math.min(...pool.map(e => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); }))) : null;
  const text = ((scrim || document.querySelector('main')) || document.body).innerText || '';
  return { overflowX: document.documentElement.scrollWidth - innerWidth, pageHeightRatio: +(document.documentElement.scrollHeight / innerHeight).toFixed(2),
    primaryLabel: primary ? (primary.innerText || primary.getAttribute('aria-label') || '').trim().slice(0, 40) : null, primaryVisible: pr ? (pr.top >= 0 && pr.bottom <= innerHeight) : null, primaryBottom: pr ? Math.round(pr.bottom) : null,
    minTargetPx: minT, smallTextElements: small, choicesOnScreen: pool.length, words: text.split(/\\s+/).filter(Boolean).length };
})()`;
