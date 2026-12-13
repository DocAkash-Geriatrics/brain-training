/* GAME 3 — SEQUENCE KEEPER. Working memory (Section 9).
   Modes: tiles, numbers (seen), numbers (heard only), backwards numbers, same-as-before (n-back), Remember and Follow.
   Sequence length rises only after two correct in a row at a length and falls after two misses at a length.
   An undo button corrects accidental taps. Replays are allowed in practice and at supported levels and are recorded. */
import { h, clear } from '../core/dom.js';
import { T, L } from '../core/i18n.js';
import { art } from '../ui/art.js';
import * as sc from '../core/scoring.js';
import { btn, ICON } from '../ui/components.js';
import * as speech from '../core/speech.js';
import { Aborted } from '../core/clock.js';

const NUMW = [['zero', 'शून्य'], ['one', 'एक'], ['two', 'दो'], ['three', 'तीन'], ['four', 'चार'], ['five', 'पाँच'], ['six', 'छह'], ['seven', 'सात'], ['eight', 'आठ'], ['nine', 'नौ']];
const ACTIONS = [['key', ['Pick up the keys', 'चाबी उठाइए']], ['bag', ['Put them in the bag', 'उसे थैले में रखिए']], ['door', ['Close the door', 'दरवाज़ा बंद कीजिए']], ['spectacles', ['Put on your spectacles', 'चश्मा पहनिए']], ['phone', ['Take the phone', 'फ़ोन लीजिए']], ['umbrella', ['Take the umbrella', 'छाता लीजिए']], ['diya', ['Switch off the lamp', 'दीया बुझाइए']], ['cup', ['Wash the cup', 'कप धोइए']]];
const spanSteps = (starts) => starts.map((s, i) => ({ id: 'start-' + s, tier: i === 0 ? 'supported' : i === 1 ? 'standard' : 'advanced', start: s, replay: i === 0 }));

function spanMode(id, name, kind, starts, max) {
  return { id, name, kind, max, steps: spanSteps(starts), blocks: 2, blockSize: 8, chance: 0, minTrials: 6, guidedTrials: 1, check: { n: 2, pass: 1 }, algorithmVersion: 'span-2.0' };
}
const game = {
  id: 'm3', name: ['Sequence Keeper', 'क्रम याद रखिए'], domain: ['Working memory', 'कार्यशील स्मृति'], minutes: 7,
  art: () => '<svg width="96" height="96" viewBox="0 0 64 64" aria-hidden="true"><g fill="#D5E2DF"><rect x="4" y="4" width="16" height="16" rx="3"/><rect x="24" y="4" width="16" height="16" rx="3"/><rect x="44" y="24" width="16" height="16" rx="3"/><rect x="4" y="44" width="16" height="16" rx="3"/><rect x="44" y="44" width="16" height="16" rx="3"/></g><rect x="44" y="4" width="16" height="16" rx="3" fill="#1F7A72"/><rect x="24" y="24" width="16" height="16" rx="3" fill="#D98A1F"/><rect x="24" y="44" width="16" height="16" rx="3" fill="#6E5BA8"/><rect x="4" y="24" width="16" height="16" rx="3" fill="#D5E2DF"/></svg>',
  modes: [
    spanMode('tiles', ['Tile sequence', 'खानों का क्रम'], 'tiles', [1, 3, 4], 9),
    spanMode('numbers', ['Number sequence (see)', 'अंकों का क्रम (देखकर)'], 'numbers', [2, 3, 4], 9),
    spanMode('heard', ['Number sequence (listen)', 'अंकों का क्रम (सुनकर)'], 'heard', [2, 3, 4], 9),
    spanMode('back', ['Backwards numbers', 'उल्टा क्रम'], 'back', [1, 2, 3], 8),
    { id: 'nback', name: ['Same as before?', 'पहले जैसा?'], kind: 'nback', steps: [{ id: '1back-slow', tier: 'supported', rule: '1back', n: 1, ms: 2500 }, { id: '1back', tier: 'standard', rule: '1back', n: 1, ms: 1800 }, { id: '2back-slow', tier: 'advanced', rule: '2back', n: 2, ms: 2500 }, { id: '2back', tier: 'advanced', rule: '2back', n: 2, ms: 1800 }],
      blocks: 3, blockSize: 14, chance: 0.5, minTrials: 10, guidedTrials: 1, check: { n: 4, pass: 3 }, algorithmVersion: 'nback-2.0' },
    { id: 'follow', name: ['Remember and Follow', 'याद रखें और करें'], kind: 'follow', steps: [{ id: 'actions-2', tier: 'supported', n: 2 }, { id: 'actions-3', tier: 'standard', n: 3 }, { id: 'actions-4', tier: 'advanced', n: 4 }, { id: 'actions-5', tier: 'advanced', n: 5 }],
      blocks: 2, blockSize: 5, chance: 0, minTrials: 4, guidedTrials: 1, check: { n: 2, pass: 1 }, algorithmVersion: 'follow-1.0' }
  ],
  intro(mode, step) {
    step = step || mode.steps[0];
    const m = {
      tiles: [T('Squares will light up one at a time.', 'खाने एक-एक करके चमकेंगे।'), T('Then tap them in the same order. If you tap the wrong one, use Undo.', 'फिर उसी क्रम में छुएँ। ग़लत छू जाए तो "वापस" दबाएँ।')],
      numbers: [T('Numbers will appear one at a time.', 'अंक एक-एक करके दिखेंगे।'), T('Then enter them in the same order.', 'फिर उन्हें उसी क्रम में दबाएँ।')],
      heard: [T('You will hear numbers, one at a time. Nothing is shown.', 'आप एक-एक करके अंक सुनेंगे। कुछ दिखाया नहीं जाएगा।'), T('Then enter them in the same order.', 'फिर उन्हें उसी क्रम में दबाएँ।')],
      back: [T('Numbers will appear one at a time.', 'अंक एक-एक करके दिखेंगे।'), T('Then enter them in REVERSE order — last one first.', 'फिर उन्हें उल्टे क्रम में दबाएँ — आख़िरी वाला पहले।')],
      nback: [T('Pictures will appear one after another.', 'चित्र एक के बाद एक आएँगे।'), T('For each one, say whether it is the SAME as the one just before.', 'हर चित्र के लिए बताइए कि क्या यह ठीक पिछले वाले जैसा है।')],
      follow: [T('You will hear a few everyday steps, like "Pick up the keys, then close the door".', 'आप कुछ रोज़ के काम सुनेंगे, जैसे "चाबी उठाइए, फिर दरवाज़ा बंद कीजिए"।'), T('Then tap the pictures of the steps in the same order.', 'फिर उन कामों के चित्र उसी क्रम में छुएँ।')]
    }[mode.kind];
    if (mode.kind === 'nback' && step && step.n === 2) { m.length = 0; m.push(T('Pictures will appear one after another.', 'चित्र एक के बाद एक आएँगे।'), T('Now compare each picture with the one TWO before it, not the one just before.', 'अब हर चित्र को ठीक पिछले से नहीं, बल्कि उससे पहले वाले (दो पहले) चित्र से मिलाइए।')); }
    return { lines: m, say: m.join(' ') };
  },
  async demo(ctx, mode, step) {
    if (mode.kind === 'nback') return (step && step.n === 2) ? demoNback2(ctx) : demoNback(ctx);
    if (mode.kind === 'follow') { const seq = [ACTIONS[0], ACTIONS[2]]; ctx.stage.appendChild(h('p', { class: 'big', text: seq.map(a => L(a[1])).join(', ') + '.' })); await ctx.say(seq.map(a => L(a[1])).join('. ')); const g = cardGrid(ctx, [ACTIONS[0], ACTIONS[1], ACTIONS[2], ACTIONS[3]]); for (const a of seq) { await ctx.wait(900); g.cards[ACTIONS.indexOf(a) <= 3 ? [ACTIONS[0], ACTIONS[1], ACTIONS[2], ACTIONS[3]].indexOf(a) : 0].classList.add('sel'); } await ctx.say(T('We tapped the keys first, then the door.', 'हमने पहले चाबी, फिर दरवाज़ा छुआ।')); await ctx.wait(1200); return; }
    const seq = mode.kind === 'tiles' ? [2, 6] : [4, 7], back = mode.kind === 'back';
    if (mode.kind === 'tiles') { const g = tileGrid(ctx, 3); for (const i of seq) { g.cells[i].classList.add('lit'); await ctx.wait(800); g.cells[i].classList.remove('lit'); await ctx.wait(300); } ctx.status(T('Then we tap the same squares in the same order:', 'फिर वही खाने उसी क्रम में छूते हैं:')); for (const [n, i] of seq.entries()) { await ctx.wait(700); g.cells[i].classList.add('sel'); g.cells[i].textContent = String(n + 1); } }
    else { const big = h('div', { class: 'flashnum' }); ctx.stage.appendChild(big); for (const d of seq) { big.textContent = String(d); if (mode.kind === 'heard') { big.innerHTML = ICON.speaker.replace(/width="24" height="24"/, 'width="64" height="64" role="img" aria-label="' + T('listen', 'सुनिए') + '"'); await ctx.say(L(NUMW[d])); } await ctx.wait(900); big.textContent = ''; await ctx.wait(300); }
      ctx.stage.appendChild(h('p', { class: 'big', text: back ? T('Backwards, we enter: {a}, then {b}.', 'उल्टे क्रम में: {a}, फिर {b}।', { a: seq[1], b: seq[0] }) : T('We enter: {a}, then {b}.', 'हम दबाते हैं: {a}, फिर {b}।', { a: seq[0], b: seq[1] }) })); }
    await ctx.say(mode.kind === 'back' ? T('Backwards means the last number first.', 'उल्टे क्रम का मतलब आख़िरी अंक पहले।') : T('Same order as shown.', 'जैसा दिखा, उसी क्रम में।'));
    await ctx.wait(1500);
  },
  async trial(ctx, mode, step, { phase, guided }) {
    if (mode.kind === 'nback') return nbackTrial(ctx, mode, step, phase, guided);
    const S = ctx.span || (ctx.span = {});
    if (phase !== 'scored') S.len = mode.kind === 'follow' ? 2 : Math.min(2, step.start || 2);
    else if (S.len == null || S.stepId !== step.id) { S.len = mode.kind === 'follow' ? step.n : step.start; S.stepId = step.id; S.okRun = 0; S.badRun = 0; }
    const len = S.len;
    const r = mode.kind === 'follow' ? await followTrial(ctx, len, phase, guided) : await spanTrial(ctx, mode, step, len, phase, guided);
    if (phase === 'scored' && mode.kind !== 'follow') {
      if (r.correct) { S.okRun++; S.badRun = 0; if (S.okRun >= 2) { S.len = Math.min(mode.max, len + 1); S.okRun = 0; } }
      else { S.badRun++; S.okRun = 0; if (S.badRun >= 2) { S.len = Math.max(1, len - 1); S.badRun = 0; } }
    }
    ctx.rec.trial(phase, { stimulusId: mode.kind + '-' + len, length: len, correct: r.correct, rtMs: r.rtMs, replays: r.replays || 0, undos: r.undos || 0, responseCategory: r.correct ? 'correct' : 'error', correctResponse: (r.target || []).join(','), positionsCorrect: r.positionsCorrect });
    const msg = r.correct ? T('Yes, that is right.', 'हाँ, सही।') : len > 1 ? T('Not quite. The right order is shown. The next one will be similar.', 'पूरा सही नहीं। सही क्रम दिखाया गया है। अगला ऐसा ही होगा।') : T('Not quite. The right answer is shown.', 'पूरा सही नहीं। सही उत्तर दिखाया गया है।');
    ctx.feedback(r.correct ? 'good' : 'bad', msg);
    await ctx.wait(r.correct ? 1000 : 2200);
    return { correct: r.correct };
  },
  summarize(trials, mode) {
    const clin = {};
    if (mode.kind === 'nback') {
      const by = {}; trials.forEach(t => { (by[t.nLevel] = by[t.nLevel] || []).push(t); });
      Object.keys(by).forEach(n => { const s = sc.signalDetection(by[n].map(t => ({ isTarget: t.isTarget, responded: t.saidSame }))); clin[`n${n}_hits`] = sc.ok(s.hits); clin[`n${n}_misses`] = sc.ok(s.misses); clin[`n${n}_falseAlarms`] = sc.ok(s.falseAlarms); clin[`n${n}_correctRejections`] = sc.ok(s.correctRejections); clin[`n${n}_dPrime`] = s.dPrime; });
      clin.highestNReached = trials.length ? sc.ok(Math.max(...trials.map(t => t.nLevel))) : sc.missing('no scored trials');
      const right = trials.filter(t => t.correct).length;
      return { clinician: clin, patient: [T('You answered {a} of {b} pictures correctly.', 'आपने {b} में से {a} चित्रों का सही जवाब दिया।', { a: right, b: trials.length }), Math.max(0, ...trials.map(t => t.nLevel)) >= 2 ? T('You practised with the picture two steps back.', 'आपने दो पहले वाले चित्र के साथ अभ्यास किया।') : T('You practised comparing with the picture just before.', 'आपने ठीक पिछले चित्र से मिलाने का अभ्यास किया।')] };
    }
    const sp = sc.span(trials.map(t => ({ length: t.length, correct: t.correct })));
    clin.span = sp; clin.scoredTrials = sc.ok(trials.length); clin.correctTrials = sc.ok(trials.filter(t => t.correct).length);
    clin.replaysUsed = sc.ok(trials.reduce((s, t) => s + (t.replays || 0), 0)); clin.undosUsed = sc.ok(trials.reduce((s, t) => s + (t.undos || 0), 0));
    clin.longestLengthAttempted = trials.length ? sc.ok(Math.max(...trials.map(t => t.length))) : sc.missing('no scored trials');
    const patient = sp.status === 'ok'
      ? [T('You kept {n} items in order today.', 'आज आपने {n} चीज़ें क्रम में याद रखीं।', { n: sp.value })]
      : [T('Let\'s keep practising with shorter sequences together.', 'आइए छोटे क्रमों के साथ अभ्यास जारी रखें।')];
    patient.push(T('You completed {a} of {b} sequences.', 'आपने {b} में से {a} क्रम पूरे किए।', { a: trials.filter(t => t.correct).length, b: trials.length }));
    return { clinician: clin, patient };   /* no population norms or "span 0" messages on the participant screen */
  }
};
export default game;

/* ---------- span trials ---------- */
function tileGrid(ctx, n) {
  const g = h('div', { class: 'tgrid', style: { gridTemplateColumns: `repeat(${n}, minmax(0,1fr))` } }), cells = [];
  for (let i = 0; i < n * n; i++) { const c = h('button', { type: 'button', class: 'tcell', disabled: true, 'aria-label': T('Square {i}', 'खाना {i}', { i: i + 1 }) }); g.appendChild(c); cells.push(c); }
  ctx.stage.appendChild(g); return { g, cells };
}
async function showSeq(ctx, mode, seq, grid) {
  if (mode.kind === 'tiles') { await ctx.wait(700); for (const i of seq) { grid.cells[i].classList.add('lit'); await ctx.wait(750); grid.cells[i].classList.remove('lit'); await ctx.wait(300); } return; }
  const big = h('div', { class: 'flashnum', 'aria-live': 'off' }); ctx.stage.appendChild(big); await ctx.wait(600);
  for (const d of seq) {
    if (mode.kind === 'heard') { big.innerHTML = ICON.speaker.replace(/width="24" height="24"/, 'width="64" height="64" role="img" aria-label="' + T('listen', 'सुनिए') + '"'); const spoke = await ctx.say(L(NUMW[d])); if (!spoke) { big.textContent = String(d); await ctx.wait(800); } else await ctx.wait(400); }   // falls back to showing if no voice
    else { big.textContent = String(d); await ctx.wait(900); }
    big.textContent = ''; await ctx.wait(250);
  }
  big.remove();
}
async function spanTrial(ctx, mode, step, len, phase, guided) {
  const tiles = mode.kind === 'tiles', N = tiles ? (len >= 6 ? 4 : 3) : 0;
  let seq;
  if (tiles) seq = ctx.rng.sample(Array.from({ length: N * N }, (_, i) => i), Math.min(len, N * N));
  else { seq = []; while (seq.length < len) { const d = ctx.rng.int(0, 9); if (seq[seq.length - 1] !== d) seq.push(d); } }
  const target = mode.kind === 'back' ? seq.slice().reverse() : seq;
  ctx.status(T('Watch… ({n} {u})', 'देखिए… ({n} {u})', { n: len, u: tiles ? T('squares', 'खाने') : T('numbers', 'अंक') }));
  const grid = tiles ? tileGrid(ctx, N) : null;
  await showSeq(ctx, mode, seq, grid);
  const canReplay = phase !== 'scored' || step.replay || guided;
  let replays = 0, undos = 0; const picks = []; const t0 = performance.now();
  ctx.status(mode.kind === 'back' ? T('Now enter them BACKWARDS', 'अब उल्टे क्रम में दबाएँ') : T('Now enter them in the same order', 'अब उसी क्रम में दबाएँ'));
  const entry = h('p', { class: 'entry', 'aria-live': 'polite', text: '·' }); if (!tiles) ctx.stage.appendChild(entry);
  const pad = h('div', { class: 'keypad' }); const ctl = h('div', { class: 'choices row' });
  await ctx.clock.whileUnpaused(); ctx.clock.awaitResponse(true);
  const answer = await new Promise((res, rej) => {
    const show = () => { entry.textContent = picks.length ? picks.join(' ') : '·'; if (tiles) grid.cells.forEach((c, i) => { const k = picks.indexOf(i); c.classList.toggle('sel', k >= 0); c.textContent = k >= 0 ? String(k + 1) : ''; }); };
    const add = v => { if (picks.length >= target.length) return; picks.push(v); show(); if (picks.length === target.length) setTimeout(() => res(picks.slice()), 300); };
    if (tiles) grid.cells.forEach((c, i) => { c.disabled = false; c.classList.add('live'); if (ctx.test) c.setAttribute('data-tc', String(target.indexOf(i) + 1 || '')); c.onclick = () => { if (!picks.includes(i)) add(i); }; });
    else { [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].forEach(d => pad.appendChild(h('button', { type: 'button', class: 'btn key', text: String(d), 'aria-label': L(NUMW[d]), 'data-tc': ctx.test ? target.map((x, k) => x === d ? k + 1 : null).filter(Boolean).join(',') || null : null, onClick: () => add(d) }))); ctx.stage.appendChild(pad); }
    ctl.append(btn(T('Undo', 'वापस'), () => { if (picks.length) { picks.pop(); undos++; show(); } }, { kind: 'ghost', icon: ICON.undo }));
    if (canReplay) ctl.append(btn(T('Show again', 'फिर दिखाएँ'), async () => { replays++; picks.length = 0; show(); if (tiles) grid.cells.forEach(c => { c.disabled = true; }); await showSeq(ctx, mode, seq, grid); if (tiles) grid.cells.forEach(c => { c.disabled = false; }); }, { kind: 'ghost', icon: ICON.repeat }));
    ctx.stage.appendChild(ctl);
    const poll = setInterval(() => { if (ctx.clock.aborted) { clearInterval(poll); rej(new Aborted()); } }, 200);
  });
  ctx.clock.awaitResponse(false); ctl.remove();
  if (tiles) grid.cells.forEach(c => { c.disabled = true; c.classList.remove('live'); });
  const correct = answer.join(',') === target.join(',');
  const positionsCorrect = answer.filter((v, i) => v === target[i]).length;
  if (!correct) { if (tiles) target.forEach((s, i) => { grid.cells[s].classList.add('right'); grid.cells[s].textContent = String(i + 1); }); else entry.textContent = T('It was: {x}', 'सही था: {x}', { x: target.join(' ') }); }
  return { correct, rtMs: Math.round(performance.now() - t0), replays, undos, target, positionsCorrect };
}

/* ---------- Remember and Follow ---------- */
function cardGrid(ctx, acts) {
  const g = h('div', { class: 'cards' }), cards = acts.map(a => { const c = h('button', { type: 'button', class: 'btn pcard', 'aria-label': L(a[1]) }, [h('span', { class: 'picw', html: art(a[0], { size: 56 }) }), h('span', { class: 'clabel', text: L(a[1]) })]); g.appendChild(c); return c; });
  ctx.stage.appendChild(g); return { g, cards };
}
async function followTrial(ctx, n, phase, guided) {
  const seq = ctx.rng.sample(ACTIONS, n), pool = ctx.rng.shuffle(seq.concat(ctx.rng.sample(ACTIONS.filter(a => !seq.includes(a)), Math.min(2, ACTIONS.length - n))));
  const text = seq.map(a => L(a[1])).join(', ') + '.';
  ctx.status(T('Listen and remember the steps', 'काम सुनिए और याद रखिए'));
  const p = h('p', { class: 'big passage', text }); ctx.stage.appendChild(p); ctx.say(text);
  await ctx.wait(1500 + n * 1200); p.remove();
  ctx.status(T('Tap the steps in order', 'काम क्रम से छुएँ'));
  const g = cardGrid(ctx, pool); const picks = []; let undos = 0; const t0 = performance.now();
  const ctl = h('div', { class: 'choices row' }); ctx.stage.appendChild(ctl);
  await ctx.clock.whileUnpaused(); ctx.clock.awaitResponse(true);
  const ans = await new Promise((res, rej) => {
    const show = () => g.cards.forEach((c, i) => { const k = picks.indexOf(i); c.classList.toggle('sel', k >= 0); c.querySelector('.ord')?.remove(); if (k >= 0) c.prepend(h('span', { class: 'ord', text: String(k + 1) })); });
    g.cards.forEach((c, i) => { if (ctx.test) c.setAttribute('data-tc', String(seq.indexOf(pool[i]) + 1 || '')); c.onclick = () => { if (picks.includes(i) || picks.length >= n) return; picks.push(i); show(); if (picks.length === n) setTimeout(() => res(picks.map(x => pool[x])), 300); }; });
    ctl.append(btn(T('Undo', 'वापस'), () => { if (picks.length) { picks.pop(); undos++; show(); } }, { kind: 'ghost', icon: ICON.undo }));
    const poll = setInterval(() => { if (ctx.clock.aborted) { clearInterval(poll); rej(new Aborted()); } }, 200);
  });
  ctx.clock.awaitResponse(false); ctl.remove();
  const correct = ans.every((a, i) => a === seq[i]);
  if (!correct) ctx.stage.appendChild(h('p', { class: 'big', text: T('The steps were: {x}', 'काम थे: {x}', { x: text }) }));
  return { correct, rtMs: Math.round(performance.now() - t0), undos, target: seq.map(a => a[0]), positionsCorrect: ans.filter((a, i) => a === seq[i]).length };
}

/* ---------- n-back with explicit Same / Different answers ---------- */
const NB_PICS = ['apple', 'cup', 'key', 'bell', 'tree', 'fish'];
async function demoNback(ctx) {
  const seq = ['apple', 'cup', 'cup', 'key'];
  const row = h('div', { class: 'nbrow' }); ctx.stage.appendChild(row);
  for (let i = 0; i < seq.length; i++) {
    row.appendChild(h('div', { class: 'nbitem', html: art(seq[i], { size: 56 }) }));
    const txt = i === 0 ? T('First picture: nothing to compare yet.', 'पहला चित्र: अभी मिलाने को कुछ नहीं।') : seq[i] === seq[i - 1] ? T('Cup, and before it a cup: SAME.', 'कप, और उससे पहले भी कप: वैसा ही।') : T('Different from the one before.', 'पिछले वाले से अलग।');
    ctx.status(txt); await ctx.say(txt); await ctx.wait(900);
  }
}
async function demoNback2(ctx) {
  const seq = ['apple', 'cup', 'apple', 'key'];
  const row = h('div', { class: 'nbrow' }); ctx.stage.appendChild(row);
  const say = [T('First picture: apple.', 'पहला चित्र: सेब।'), T('Cup: there is nothing two back yet.', 'कप: अभी दो पहले कुछ नहीं।'), T('Apple — two pictures back was also an apple: SAME.', 'सेब — दो चित्र पहले भी सेब था: वैसा ही।'), T('Key — two back was a cup: DIFFERENT.', 'चाबी — दो पहले कप था: अलग।')];
  for (let i = 0; i < seq.length; i++) { row.appendChild(h('div', { class: 'nbitem', html: art(seq[i], { size: 56 }) })); ctx.status(say[i]); await ctx.say(say[i]); await ctx.wait(900); }
}
async function nbackTrial(ctx, mode, step, phase, guided) {
  const S = ctx.nb || (ctx.nb = { hist: [] });
  const n = step.n;
  const wantTarget = S.hist.length >= n && ctx.rng.next() < 0.33;
  let pic = wantTarget ? S.hist[S.hist.length - n] : ctx.rng.pick(NB_PICS.filter(p => S.hist.length < n || p !== S.hist[S.hist.length - n]));
  S.hist.push(pic);
  const isTarget = S.hist.length > n && S.hist[S.hist.length - 1 - n] === pic;
  ctx.status(n === 1 ? T('Same as the one just before?', 'क्या ठीक पिछले वाले जैसा है?') : T('Same as the one TWO before?', 'क्या दो पहले वाले जैसा है?'));
  if (guided && S.hist.length > n) ctx.stage.appendChild(h('div', { class: 'nbhint' }, [h('span', { text: T('Compare with:', 'इससे मिलाइए:') }), h('span', { html: art(S.hist[S.hist.length - 1 - n], { size: 40 }) })]));
  const pv = h('div', { class: 'cuepic', html: art(pic, { size: 104 }) }); ctx.stage.appendChild(pv);
  if (S.hist.length <= n) { await ctx.wait(step.ms); ctx.rec.trial(phase === 'scored' ? 'warmup' : phase, { stimulusId: pic, nLevel: n, responseCategory: 'no_comparison' }); return { correct: null, unusable: true }; }
  const opts = [{ value: 'same', label: T('Same', 'वैसा ही'), correct: isTarget }, { value: 'diff', label: T('Different', 'अलग'), correct: !isTarget }];
  const r = await ctx.choose(opts, { layout: 'row', timeoutMs: Math.max(step.ms * 3, 8000) });
  ctx.mark(r, opts);
  const correct = !r.missed && r.correct;
  ctx.feedback(correct ? 'good' : 'bad', r.missed ? T('No answer — that is fine.', 'जवाब नहीं — कोई बात नहीं।') : correct ? T('Right.', 'सही।') : isTarget ? T('It was the same.', 'यह वैसा ही था।') : T('It was different.', 'यह अलग था।'));
  ctx.rec.trial(phase, { stimulusId: pic, nLevel: n, isTarget, saidSame: r.value === 'same', omission: r.missed, correct: r.missed ? null : correct, rtMs: r.rtMs,
    responseCategory: r.missed ? 'omission' : isTarget ? (r.value === 'same' ? 'hit' : 'miss') : (r.value === 'same' ? 'false_alarm' : 'correct_rejection') });
  await ctx.wait(700);
  return { correct: r.missed ? null : correct };
}
