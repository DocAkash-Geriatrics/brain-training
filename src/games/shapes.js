/* GAME 5 — SHAPE SPACE. Visuospatial skills (Section 11).
   Progression: match identical familiar objects → same object turned → missing part → copy 2 squares → bigger
   patterns → rotate abstract shapes → tell mirrored from rotated. Generated abstract puzzles are checked so that
   exactly one option is correct (chiral shapes with no rotational symmetry; see verifyRotationPuzzle). */
import { h } from '../core/dom.js';
import { T, L } from '../core/i18n.js';
import { art } from '../ui/art.js';
import * as sc from '../core/scoring.js';
import { btn } from '../ui/components.js';
import { Aborted } from '../core/clock.js';

/* ---------- polyomino geometry (exported for tests) ---------- */
export const norm = cells => { const mx = Math.min(...cells.map(c => c[0])), my = Math.min(...cells.map(c => c[1])); return cells.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[0] - b[0] || a[1] - b[1]); };
export const key = cells => norm(cells).map(c => c.join(',')).join(';');
export const rot = cells => cells.map(([x, y]) => [-y, x]);
export const mirror = cells => cells.map(([x, y]) => [-x, y]);
export const rotations = cells => { const out = [cells]; for (let i = 0; i < 3; i++) out.push(rot(out[out.length - 1])); return out; };
export function isChiralAsymmetric(cells) {
  const rk = rotations(cells).map(key);
  if (new Set(rk).size !== 4) return false;                         // has rotational symmetry
  const mk = rotations(mirror(cells)).map(key);
  return !mk.some(k => rk.includes(k));                             // mirror image is not a rotation
}
export function randomShape(rng, n = 5) {
  for (let tries = 0; tries < 500; tries++) {
    const cells = [[0, 0]];
    while (cells.length < n) { const [x, y] = rng.pick(cells), d = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]), c = [x + d[0], y + d[1]]; if (!cells.some(q => q[0] === c[0] && q[1] === c[1])) cells.push(c); }
    if (isChiralAsymmetric(cells)) return norm(cells);
  }
  throw new Error('no chiral shape found');
}
/* options for "which one is the same shape turned round?" */
export function rotationPuzzle(rng, nOptions = 3, n = 5) {
  const shape = randomShape(rng, n);
  const right = rng.pick(rotations(shape).slice(1));
  const mir = rotations(mirror(shape));
  const wrong = rng.sample(mir, nOptions - 1);
  const options = rng.shuffle([{ cells: right, correct: true }, ...wrong.map(c => ({ cells: c, correct: false }))]);
  return { shape, options };
}
export function verifyRotationPuzzle(p) {
  const tk = new Set(rotations(p.shape).map(key));
  const good = p.options.filter(o => tk.has(key(o.cells)));
  const shown = new Set(p.options.map(o => key(o.cells)));           // no two options may look identical
  return good.length === 1 && good[0].correct && shown.size === p.options.length;
}
export function oddPuzzle(rng, n = 5, count = 4) {
  const shape = randomShape(rng, n);
  const same = rng.sample(rotations(shape), count - 1), odd = rng.pick(rotations(mirror(shape)));
  return { shape, options: rng.shuffle([...same.map(c => ({ cells: c, correct: false })), { cells: odd, correct: true }]) };
}
export function verifyOddPuzzle(p) {
  const tk = new Set(rotations(p.shape).map(key));
  const odd = p.options.filter(o => !tk.has(key(o.cells)));
  return odd.length === 1 && odd[0].correct;
}
function shapeSvg(cells, { size = 96, colour = '#1F7A72', label = null, cls = '' } = {}) {
  const c = norm(cells), w = Math.max(...c.map(q => q[0])) + 1, hgt = Math.max(...c.map(q => q[1])) + 1, d = Math.max(w, hgt), u = 20;
  const ox = (d - w) * u / 2, oy = (d - hgt) * u / 2;
  return `<svg class="${cls}" width="${size}" height="${size}" viewBox="-4 -4 ${d * u + 8} ${d * u + 8}" ${label ? `role="img" aria-label="${label}"` : 'aria-hidden="true"'}>${c.map(([x, y]) => `<rect x="${ox + x * u}" y="${oy + y * u}" width="${u}" height="${u}" fill="${colour}" stroke="#2B3A40" stroke-width="1.5"/>`).join('')}</svg>`;
}
const OBJS = ['key', 'umbrella', 'kettle', 'car', 'bird', 'fish', 'scissors', 'cycle', 'cup', 'bus', 'shoe', 'broom'];
const turnPic = (name, deg, size = 80) => `<span class="turned" style="transform:rotate(${deg}deg)">${art(name, { size })}</span>`;
const quad = (name, q, size = 64) => { const x = (q % 2) * 32, y = (q >> 1) * 32; return art(name, { size: 64 }).replace('viewBox="0 0 64 64"', `viewBox="${x} ${y} 32 32"`).replace(/width="64" height="64"/, `width="${size}" height="${size}"`); };

const game = {
  id: 'm5', name: ['Shape Space', 'आकार की दुनिया'], domain: ['Shapes and space', 'आकार और दिशा'], minutes: 6,
  art: () => shapeSvg([[0, 0], [1, 0], [1, 1], [2, 1], [1, 2]], { size: 96 }),
  modes: [
    { id: 'match', name: ['Matching pictures', 'चित्र मिलाइए'], kind: 'match', steps: [{ id: 'identical', tier: 'supported', task: 'identical' }, { id: 'turned', tier: 'standard', task: 'turned' }, { id: 'missing-part', tier: 'advanced', task: 'missing' }], blocks: 2, blockSize: 8, chance: 1 / 3, minTrials: 6, guidedTrials: 2, check: { n: 3, pass: 2 }, algorithmVersion: 'match-1.0' },
    { id: 'pattern', name: ['Pattern copy', 'नक़्शा बनाइए'], kind: 'pattern', steps: [{ id: '2-cells', tier: 'supported', cells: 2, grid: 3 }, { id: '3-cells', tier: 'supported', cells: 3, grid: 3 }, { id: '4-cells', tier: 'standard', cells: 4, grid: 4 }, { id: '5-cells', tier: 'standard', cells: 5, grid: 4 }, { id: '6-cells', tier: 'advanced', cells: 6, grid: 4 }, { id: '7-cells', tier: 'advanced', cells: 7, grid: 5 }], blocks: 2, blockSize: 6, chance: 0, minTrials: 5, guidedTrials: 1, check: { n: 2, pass: 1 }, algorithmVersion: 'pattern-2.0' },
    { id: 'rotate', name: ['Turn it round', 'घुमाकर देखिए'], kind: 'rotate', steps: [{ id: 'watch-turn', tier: 'supported', animate: true, opts: 2, n: 4 }, { id: 'two-choices', tier: 'standard', animate: false, opts: 2, n: 4 }, { id: 'three-choices', tier: 'standard', animate: false, opts: 3, n: 5 }, { id: 'four-choices', tier: 'advanced', animate: false, opts: 4, n: 5 }], blocks: 2, blockSize: 8, chance: 1 / 3, minTrials: 6, guidedTrials: 2, check: { n: 3, pass: 2 }, algorithmVersion: 'rotate-2.0' },
    { id: 'odd', name: ['Odd one out (mirror)', 'अलग कौन? (दर्पण)'], kind: 'odd', steps: [{ id: 'three-shapes', tier: 'standard', count: 3, n: 4 }, { id: 'four-shapes', tier: 'advanced', count: 4, n: 5 }], blocks: 2, blockSize: 8, chance: 1 / 3, minTrials: 6, guidedTrials: 2, check: { n: 3, pass: 2 }, algorithmVersion: 'odd-2.0' }
  ],
  intro(mode, step) {
    const tk = step && step.task;
    const m = { match: tk === 'missing' ? [T('A picture has a piece missing.', 'एक चित्र का एक टुकड़ा ग़ायब है।'), T('Choose the piece that fills the gap.', 'वह टुकड़ा चुनिए जो ख़ाली जगह भरे।')] : tk === 'turned' ? [T('Find the same picture. The choices are turned round.', 'वही चित्र ढूँढिए। विकल्प घूमे हुए हैं।')] : [T('Find the picture that matches.', 'मिलता हुआ चित्र ढूँढिए।')],
      pattern: [T('Some squares will light up for a few seconds.', 'कुछ खाने कुछ सेकंड के लिए चमकेंगे।'), T('Then tap the same squares. Tap a square again to un-select it. Press Done when finished.', 'फिर वही खाने छुएँ। दोबारा छूने से हट जाएगा। पूरा हो तो "हो गया" दबाएँ।')],
      rotate: [T('You will see a shape. Find the same shape turned round.', 'आप एक आकार देखेंगे। वही आकार घूमा हुआ ढूँढिए।'), T('A flipped (mirror) shape is NOT the same — like a left and a right shoe.', 'उल्टा (दर्पण वाला) आकार वैसा नहीं होता — जैसे बायाँ और दायाँ जूता।')],
      odd: [T('Most shapes are the same shape turned round. One is flipped like in a mirror.', 'ज़्यादातर आकार एक ही आकार के घूमे हुए रूप हैं। एक दर्पण की तरह उल्टा है।'), T('Find the flipped one.', 'उल्टा वाला ढूँढिए।')] }[mode.kind];
    return { lines: m, say: m.join(' ') };
  },
  async demo(ctx, mode, step) {
    if (mode.kind === 'rotate' || mode.kind === 'odd') {
      const s = [[0, 0], [1, 0], [1, 1], [2, 1], [1, 2]];
      const row = h('div', { class: 'demorow' }, [h('div', { html: shapeSvg(s, { size: 96 }) }), h('div', { class: 'spin', html: shapeSvg(s, { size: 96 }) }), h('div', { html: shapeSvg(mirror(s), { size: 96, colour: '#C9763C' }) })]);
      ctx.stage.appendChild(row);
      await ctx.say(T('The middle one is the same shape, turning round. The orange one is flipped, like a mirror. It is different.', 'बीच वाला वही आकार है, घूमता हुआ। नारंगी वाला दर्पण की तरह उल्टा है। वह अलग है।'));
      row.appendChild(h('p', { class: 'big center', text: T('Turned = same ✓   Flipped = different ○', 'घूमा = वही ✓   उल्टा = अलग ○') })); await ctx.wait(2500); return;
    }
    if (mode.kind === 'pattern') { const g = gridEl(ctx, 3); [1, 5].forEach(i => g.cells[i].classList.add('lit')); await ctx.say(T('Remember these two squares. Then tap the same two, and press Done.', 'ये दो खाने याद रखिए। फिर वही दो छूकर "हो गया" दबाइए।')); await ctx.wait(2000); return; }
    const task = (step && step.task) || 'identical';
    if (task === 'missing') {
      ctx.stage.appendChild(h('div', { class: 'cuepic', html: art('kettle', { size: 112 }).replace('</svg>', '<rect x="32" y="32" width="32" height="32" fill="#E9E4D8" stroke="#2B3A40" stroke-dasharray="3 3"/></svg>') }));
      ctx.stage.appendChild(h('div', { class: 'choices row' }, [3, 0].map(q => h('div', { class: 'btn choice pic' + (q === 3 ? ' is-right' : ''), html: (q === 3 ? '<span class="mk">✓</span>' : '') + quad('kettle', q) }))));
      await ctx.say(T('A piece of the kettle is missing. The ticked piece fills the gap.', 'केतली का एक टुकड़ा ग़ायब है। निशान वाला टुकड़ा ख़ाली जगह भरता है।')); await ctx.wait(1500); return;
    }
    const turned = task === 'turned';
    ctx.stage.appendChild(h('div', { class: 'cuepic', html: art('kettle', { size: 88 }) }));
    ctx.stage.appendChild(h('div', { class: 'choices row' }, ['cup', 'kettle', 'bucket'].map(n => h('div', { class: 'btn choice pic' + (n === 'kettle' ? ' is-right' : ''), html: (n === 'kettle' ? '<span class="mk">✓</span>' : '') + (turned ? turnPic(n, 90, 56) : art(n, { size: 56 })) }))));
    await ctx.say(turned ? T('The pictures below are turned round. The turned kettle still matches the kettle.', 'नीचे के चित्र घूमे हुए हैं। घूमी हुई केतली फिर भी केतली से मिलती है।') : T('The kettle matches the kettle.', 'केतली, केतली से मिलती है।')); await ctx.wait(1500);
  },
  async trial(ctx, mode, step, { phase, guided }) {
    if (mode.kind === 'pattern') return patternTrial(ctx, mode, step, phase, guided);
    let prompt, opts, sid;
    if (mode.kind === 'match') {
      const names = ctx.rng.sample(OBJS, 3), target = names[0];
      if (step.task === 'missing') {
        const q = ctx.rng.int(0, 3), others = ctx.rng.sample([0, 1, 2, 3].filter(x => x !== q), 2);
        const pic = art(target, { size: 128 }).replace('</svg>', `<rect x="${(q % 2) * 32}" y="${(q >> 1) * 32}" width="32" height="32" fill="#E9E4D8" stroke="#2B3A40" stroke-dasharray="3 3"/></svg>`);
        ctx.stage.appendChild(h('div', { class: 'cuepic', html: pic })); prompt = T('Which piece is missing?', 'कौन-सा टुकड़ा ग़ायब है?');
        opts = ctx.rng.shuffle([q, ...others]).map(x => ({ value: x, html: quad(target, x), aria: T('Piece {i}', 'टुकड़ा {i}', { i: x + 1 }), correct: x === q })); sid = target + '-missing' + q;
      } else {
        const deg = step.task === 'turned' ? ctx.rng.pick([90, 180, 270]) : 0;
        ctx.stage.appendChild(h('div', { class: 'cuepic', html: art(target, { size: 104 }) }));
        prompt = deg ? T('Which is the same thing, turned round?', 'इनमें से वही चीज़ कौन-सी है, घूमी हुई?') : T('Which picture is the same?', 'कौन-सा चित्र वैसा ही है?');
        opts = ctx.rng.shuffle(names).map(n => ({ value: n, html: deg ? turnPic(n, deg, 64) : art(n, { size: 64 }), aria: n, correct: n === target })); sid = target + '@' + deg;
      }
    } else if (mode.kind === 'rotate') {
      let p; do { p = rotationPuzzle(ctx.rng, step.opts, step.n); } while (!verifyRotationPuzzle(p));
      ctx.stage.appendChild(h('div', { class: 'cuepic', html: shapeSvg(p.shape, { size: 112, label: T('Target shape', 'मूल आकार') }) }));
      if (step.animate || guided) { const ghost = p.options.find(o => o.correct); ctx.stage.appendChild(h('div', { class: 'cuepic spinonce', html: shapeSvg(p.shape, { size: 80, colour: '#9DCFC9' }) })); }
      prompt = T('Which is the same shape turned round? (Not flipped.)', 'कौन-सा वही आकार घूमा हुआ है? (उल्टा नहीं।)');
      opts = p.options.map((o, i) => ({ value: i, html: shapeSvg(o.cells, { size: 84 }), aria: T('Shape {i}', 'आकार {i}', { i: i + 1 }), correct: o.correct })); sid = key(p.shape);
    } else {
      let p; do { p = oddPuzzle(ctx.rng, step.n, step.count); } while (!verifyOddPuzzle(p));
      prompt = T('Which one is flipped (mirror image)?', 'कौन-सा उल्टा (दर्पण वाला) है?');
      opts = p.options.map((o, i) => ({ value: i, html: shapeSvg(o.cells, { size: 84 }), aria: T('Shape {i}', 'आकार {i}', { i: i + 1 }), correct: o.correct })); sid = key(p.shape);
    }
    ctx.status(prompt);
    if (guided) ctx.stage.appendChild(h('p', { class: 'hint', text: mode.kind === 'match' ? T('Look at the outline of each picture.', 'हर चित्र की बाहरी रेखा देखिए।') : T('Imagine turning the shape on the table without lifting it.', 'सोचिए कि आकार को मेज़ पर बिना उठाए घुमा रहे हैं।') }));
    const r = await ctx.choose(opts, { layout: 'grid' }); ctx.mark(r, opts);
    const why = mode.kind === 'rotate' ? T('The ticked shape is the same one turned round; the others are flipped.', 'सही निशान वाला वही आकार घूमा हुआ है; बाक़ी उल्टे हैं।') : mode.kind === 'odd' ? T('The ticked shape is the flipped one.', 'सही निशान वाला उल्टा आकार है।') : T('The right answer is ticked.', 'सही उत्तर पर निशान लगा है।');
    ctx.feedback(r.correct ? 'good' : 'bad', r.correct ? T('Yes, that is right.', 'हाँ, सही।') : why);
    ctx.rec.trial(phase, { chance: 1 / opts.length, stimulusId: sid, task: step.task || mode.kind, options: opts.length, correct: r.correct, rtMs: r.rtMs, responseCategory: r.correct ? 'correct' : 'error' });
    await ctx.wait(r.correct ? 900 : 2200);
    return { correct: r.correct, chance: 1 / opts.length };
  },
  summarize(trials, mode) {
    const n = trials.length, right = trials.filter(t => t.correct).length, clin = { scoredTrials: sc.ok(n), exactCorrect: sc.ok(right) };
    if (mode.kind === 'pattern') {
      const tot = k => trials.reduce((s, t) => s + (t.credit ? t.credit[k] : 0), 0);
      Object.assign(clin, { cellsTargeted: sc.ok(tot('size')), correctCells: sc.ok(tot('correctCells')), missedCells: sc.ok(tot('missedCells')), extraCells: sc.ok(tot('extraCells')),
        largestExactPattern: trials.some(t => t.credit && t.credit.exact) ? sc.ok(Math.max(...trials.filter(t => t.credit && t.credit.exact).map(t => t.credit.size))) : sc.missing('no pattern copied exactly'),
        medianCompletionMs: n ? sc.ok(Math.round(sc.median(trials.map(t => t.rtMs).filter(Boolean)))) : sc.missing('no trials') });
      return { clinician: clin, patient: [T('You copied {a} of {b} squares correctly.', 'आपने {b} में से {a} खाने सही बनाए।', { a: tot('correctCells'), b: tot('size') }), T('{a} patterns were exactly right.', '{a} नक़्शे बिल्कुल सही थे।', { a: right })] };
    }
    clin.accuracy = n ? sc.ok(+(right / n).toFixed(3)) : sc.missing('no trials');
    return { clinician: clin, patient: [T('You answered {a} of {b} correctly.', 'आपने {b} में से {a} सही जवाब दिए।', { a: right, b: n })] };
  }
};
export default game;

function gridEl(ctx, n) {
  const g = h('div', { class: 'tgrid', style: { gridTemplateColumns: `repeat(${n}, minmax(0,1fr))` } }), cells = [];
  for (let i = 0; i < n * n; i++) { const c = h('button', { type: 'button', class: 'tcell', disabled: true, 'aria-pressed': 'false', 'aria-label': T('Square {i}', 'खाना {i}', { i: i + 1 }) }); g.appendChild(c); cells.push(c); }
  ctx.stage.appendChild(g); return { g, cells };
}
async function patternTrial(ctx, mode, step, phase, guided) {
  const n = phase === 'scored' ? step.grid : 3, k = phase === 'scored' ? step.cells : 2;
  const target = ctx.rng.sample(Array.from({ length: n * n }, (_, i) => i), k);
  ctx.status(T('Remember the lit squares', 'चमकते खाने याद रखिए'));
  const g = gridEl(ctx, n);
  target.forEach(i => { g.cells[i].classList.add('lit'); });
  await ctx.wait(guided ? 3500 : 1500 + k * 500);
  target.forEach(i => { g.cells[i].classList.remove('lit'); });
  ctx.status(T('Tap the same squares, then press Done', 'वही खाने छुएँ, फिर "हो गया" दबाएँ'));
  const chosen = new Set(); const t0 = performance.now();
  await ctx.clock.whileUnpaused(); ctx.clock.awaitResponse(true);
  await new Promise((res, rej) => {
    g.cells.forEach((c, i) => { c.disabled = false; c.classList.add('live'); if (ctx.test && target.includes(i)) c.setAttribute('data-tc', '1'); c.onclick = () => { if (chosen.has(i)) chosen.delete(i); else chosen.add(i); c.classList.toggle('sel', chosen.has(i)); c.setAttribute('aria-pressed', String(chosen.has(i))); c.textContent = chosen.has(i) ? '●' : ''; }; });
    const done = btn(T('Done', 'हो गया'), () => { done.remove(); res(); }, { kind: 'primary', big: true }); done.setAttribute('data-done', '1'); ctx.stage.appendChild(done);
    const poll = setInterval(() => { if (ctx.clock.aborted) { clearInterval(poll); rej(new Aborted()); } if (!done.isConnected) clearInterval(poll); }, 200);
  });
  ctx.clock.awaitResponse(false);
  g.cells.forEach(c => { c.disabled = true; c.classList.remove('live'); });
  const credit = sc.patternCredit(target, [...chosen]);
  target.forEach(i => { if (!chosen.has(i)) { g.cells[i].classList.add('right'); g.cells[i].textContent = '✓'; } });
  [...chosen].forEach(i => { if (!target.includes(i)) { g.cells[i].classList.add('extra'); g.cells[i].textContent = '○'; } });
  ctx.feedback(credit.exact ? 'good' : 'bad', credit.exact ? T('Exactly right.', 'बिल्कुल सही।') : T('{a} of {b} squares right. The missing ones are ticked.', '{b} में से {a} खाने सही। छूटे हुए पर निशान है।', { a: credit.correctCells, b: credit.size }));
  ctx.rec.trial(phase, { stimulusId: 'grid' + n + ':' + target.sort((a, b) => a - b).join(','), patternSize: k, credit, correct: credit.exact, rtMs: Math.round(performance.now() - t0), responseCategory: credit.exact ? 'exact' : credit.correctCells ? 'partial' : 'none' });
  await ctx.wait(credit.exact ? 900 : 2200);
  return { correct: credit.exact };
}
