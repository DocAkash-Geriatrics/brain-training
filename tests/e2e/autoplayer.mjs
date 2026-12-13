/* Drives one activity to its summary. strategy: 'perfect' | 'zero' | 'mixed'.
   Uses the test-only data-tc markers (present only when window.__BTS_TEST__ is set). */
const SKIP = /Undo|वापस|Show again|फिर दिखाएँ|Show me again|फिर से दिखाएँ|Watch the example|उदाहरण फिर|calculator|कैलकुलेटर|Look at the chart|चार्ट देखें|Open the calendar|कैलेंडर खोलें|\+1|Repeated|दोहराया|Not sure it fits|पक्का नहीं|Listen|सुनें|Play a test/;
const DIALOG_PREF = /^(Continue|जारी रखें|Comfortable|ठीक हूँ|Keep going|OK, continue|ठीक है, आगे|Back to the activity|गतिविधि पर लौटें|Try anyway|फिर भी आज़माएँ|Stay here|यहीं रहें)$/;

export async function playActivity(page, { strategy = 'perfect', timeoutMs = 180000, onStep = null, checkIn = null, breakChoice = null, dialogs = [] } = {}) {
  const t0 = Date.now(); let idle = 0, n = 0;
  while (Date.now() - t0 < timeoutMs) {
    n++;
    if (onStep) await onStep(n);
    const did = await page.evaluate(([strategy, checkIn, breakChoice, dialogs]) => {
      const vis = el => el && el.offsetParent !== null && !el.disabled;
      const click = el => { el.setAttribute('data-clicked', '1'); el.click(); return true; };
      const txt = el => (el.innerText || el.getAttribute('aria-label') || '').trim();
      const scoredPhase = (document.querySelector('.game') || {}).dataset?.phase === 'scored' && !document.querySelector('.scrim');
      const wrong = strategy === 'zero' || (strategy === 'mixed' && Math.random() < 0.4) || (strategy === 'scoredWrong' && scoredPhase);
      const scrim = document.querySelector('.scrim .dialog');
      if (scrim) { const bs = [...scrim.querySelectorAll('button')]; const title = (scrim.querySelector('h2') || {}).innerText || '';
        for (const [re, label] of dialogs) if (new RegExp(re).test(title)) { const want = bs.find(x => txt(x).includes(label)); if (want) return click(want) && 'dialog-rule:' + label; }
        if (checkIn && /How are you feeling|आप कैसा महसूस/.test(title)) { const want = bs.find(x => txt(x) === checkIn); if (want) return click(want) && 'checkin:' + checkIn; }
        if (breakChoice && /continue or take a break|जारी रखना चाहेंगे/.test(title)) { const want = bs.find(x => txt(x).includes(breakChoice)); if (want) return click(want) && 'break:' + breakChoice; } const b = bs.find(x => /[✓]?\s*/.test('') && new RegExp(String.raw`^(Continue|जारी रखें|Comfortable|ठीक हूँ|Keep going|OK, continue|ठीक है, आगे|Back to the activity|गतिविधि पर लौटें|Try anyway|फिर भी आज़माएँ|Stay here|यहीं रहें)$`).test(txt(x))) || bs[0]; return click(b) && 'dialog:' + txt(b); }
      if (document.querySelector('.summary')) return 'SUMMARY';
      const stage = document.querySelector('.stage'); if (!stage) return 'nostage';
      const num = stage.querySelector('.numin[data-answer]:not([data-filled])');
      if (num && vis(num)) { num.value = wrong ? '0' : num.getAttribute('data-answer'); num.setAttribute('data-filled', '1'); return 'num'; }
      const tcs = [...stage.querySelectorAll('[data-tc]')].filter(e => vis(e) && e.getAttribute('data-tc') !== '' && e.getAttribute('data-tc') !== 'null' && !e.hasAttribute('data-clicked'));
      if (tcs.length) {
        const ordered = tcs.some(e => /,|^[2-9]/.test(e.getAttribute('data-tc')));
        const seqUI = stage.querySelector('.keypad, .cards') || (stage.querySelector('.tgrid .tcell.live[data-tc]') && [...stage.querySelectorAll('.tgrid .tcell.live')].some(c => c.getAttribute('data-tc') === '') && tcs.filter(e => e.getAttribute('data-tc') === '1').length === 1);
        if (ordered || seqUI) {
          /* sequence entry: click positions in order (each element may hold several positions "1,3") */
          const all = [...stage.querySelectorAll('[data-tc]')].filter(e => vis(e) && /^\d+(,\d+)*$/.test(e.getAttribute('data-tc') || ''));
          const pos = []; all.forEach(e => e.getAttribute('data-tc').split(',').forEach(p => { pos[+p] = e; }));
          const seq = pos.filter(Boolean); if (wrong) seq.reverse();
          if (wrong && seq.length === 1) { const other = [...stage.querySelectorAll('.tgrid .tcell.live, .keypad button, .cards button')].find(x => !x.getAttribute('data-tc')); if (other) { seq.length = 0; seq.push(other); } }
          seq.forEach(e => e.click()); seq.forEach(e => e.setAttribute('data-clicked', '1')); all.forEach(e => e.setAttribute('data-clicked', '1'));
          return 'sequence';
        }
        const group = tcs[0].closest('.choices, .tgrid, table, .pmrow');
        if (wrong) {
          if (group && group.matches('.choices')) { const w = [...group.querySelectorAll('button')].find(b => vis(b) && !b.getAttribute('data-tc')); if (w) { tcs.forEach(e => e.setAttribute('data-clicked', '1')); return click(w) && 'wrong-choice'; } }
          tcs.forEach(e => e.setAttribute('data-clicked', '1')); return 'skip-toggles';
        }
        if (tcs[0].closest('.pmrow')) return click(tcs[0]) && 'remember';
        tcs.forEach(e => click(e)); return 'tc x' + tcs.length;
      }
      const next = [...stage.querySelectorAll('.nextbtn, [data-done]')].filter(vis).pop();
      if (next) return click(next) && 'next:' + txt(next);
      const any = [...stage.querySelectorAll('.choices button, .confirmrow button')].filter(b => vis(b) && !b.hasAttribute('data-clicked') && !new RegExp(String.raw`Undo|वापस|Show again|फिर दिखाएँ|Show me again|फिर से दिखाएँ|Watch the example|calculator|कैलकुलेटर|Look at the chart|चार्ट देखें|Open the calendar|कैलेंडर खोलें|\+1|Repeated|दोहराया|Not sure it fits|पक्का नहीं|Listen|सुनें`).test(txt(b)));
      if (any.length) { const b = wrong && any.length > 1 ? any[any.length - 1] : any[0]; return click(b) && 'choice:' + txt(b).slice(0, 30); }
      return null;
    }, [strategy, checkIn, breakChoice, dialogs]);
    if (did === 'SUMMARY') return { ok: true, steps: n, ms: Date.now() - t0 };
    if (!did) { idle++; if (idle > 400) return { ok: false, reason: 'stuck', steps: n }; await page.waitForTimeout(100); }
    else { idle = 0; await page.waitForTimeout(60); }
  }
  return { ok: false, reason: 'timeout', steps: n };
}
