/* GAME 1 — QUICK LOOK. Processing speed, selective and divided attention (Section 7).
   Six progressive levels; each changes one thing from the one before:
   L1 centre picture, no time limit → L2 star position only → L3 both, 3 s → L4 + simple distractors
   → L5 + adaptive display time → L6 + look-alike distractors. Display times are configurable below. */
import { h } from '../core/dom.js';
import { T, L } from '../core/i18n.js';
import { art } from '../ui/art.js';
import * as sc from '../core/scoring.js';
import { Aborted } from '../core/clock.js';

export const TIMES = { supportedMs: 3000, distractorMs: 2500, adaptiveStart: { gentle: 2000, standard: 1400, tricky: 1000 }, floor: { gentle: 250, standard: 120, tricky: 80 }, ceiling: 3000, responseTimeoutMs: 60000 };
const PAIRS = [['apple', 'mango', ['Apple', 'सेब'], ['Mango', 'आम']], ['cup', 'glass', ['Cup', 'कप'], ['Glass', 'गिलास']], ['car', 'bus', ['Car', 'कार'], ['Bus', 'बस']], ['sun', 'moon', ['Sun', 'सूरज'], ['Moon', 'चाँद']], ['key', 'watch', ['Key', 'चाबी'], ['Watch', 'घड़ी']]];
const STEPS = [
  { id: 'L1-centre', tier: 'supported', task: 'centre', rule: 'centre', ms: null },
  { id: 'L2-star', tier: 'supported', task: 'star', rule: 'star', ms: null },
  { id: 'L3-both', tier: 'supported', task: 'both', rule: 'both', ms: TIMES.supportedMs },
  { id: 'L4-distract', tier: 'standard', task: 'both', rule: 'distract', ms: TIMES.distractorMs, distract: 'simple' },
  { id: 'L5-adaptive', tier: 'standard', task: 'both', rule: 'adaptive', adaptive: true, distract: 'simple' },
  { id: 'L6-similar', tier: 'advanced', task: 'both', rule: 'similar', adaptive: true, distract: 'similar' }
];
/* guessing probability from the response options actually offered: a 2-picture choice, an 8-position choice,
   or both (independent guesses, so the product). Used per trial; never one constant for every level. */
export const CENTRE_OPTIONS = 2, POSITIONS = 8;
export const taskChance = step => (step.task !== 'star' ? 1 / CENTRE_OPTIONS : 1) * (step.task !== 'centre' ? 1 / POSITIONS : 1);
function modeOf(id, name, steps) {
  return { id, name, steps, blockSize: 10, blocks: 3, chance: null, minTrials: 8, guidedTrials: 2, check: { n: 3, pass: 2 }, algorithmVersion: 'quicklook-2.0' };
}
const game = {
  id: 'm1', name: ['Quick Look', 'झलक पहचानें'], domain: ['Processing speed and attention', 'सोचने की तेज़ी और ध्यान'], minutes: 6,
  art: () => art('sun', { size: 96 }),
  modes: [
    modeOf('gentle', ['Gentle', 'आराम से'], STEPS.slice(0, 5)),
    modeOf('standard', ['Standard', 'सामान्य'], STEPS),
    modeOf('tricky', ['Tricky', 'कठिन'], STEPS.slice(2))
  ],
  intro(mode, step) {
    const st = step || mode.steps[0];
    const L1 = { centre: [T('A picture will appear in the middle of the screen.', 'स्क्रीन के बीच में एक चित्र दिखेगा।'), T('Then choose which picture it was. There is no time limit.', 'फिर चुनिए कि वह कौन-सा चित्र था। कोई समय-सीमा नहीं है।')],
      star: [T('A star will appear somewhere around the edge. Nothing appears in the middle.', 'किनारे पर कहीं एक तारा दिखेगा। बीच में कुछ नहीं होगा।'), T('Then tap the place where the star was. There is no time limit.', 'फिर उस जगह को छुएँ जहाँ तारा था। कोई समय-सीमा नहीं है।')],
      both: [T('A picture appears in the middle and a star at the edge, together, for 3 seconds.', 'बीच में एक चित्र और किनारे पर एक तारा साथ-साथ 3 सेकंड के लिए दिखेंगे।'), T('Then choose the middle picture, and tap where the star was.', 'फिर बीच का चित्र चुनिए, और जहाँ तारा था वहाँ छुएँ।')],
      distract: [T('As before: a picture in the middle and a star at the edge.', 'पहले जैसा: बीच में चित्र और किनारे पर तारा।'), T('Now there are also triangles at the edge. Ignore them — only the star matters.', 'अब किनारे पर त्रिकोण भी होंगे। उन्हें अनदेखा करें — सिर्फ़ तारा मायने रखता है।')],
      adaptive: [T('As before, with triangles to ignore.', 'पहले जैसा, त्रिकोणों को अनदेखा करते हुए।'), T('Now the display time changes slowly: a little shorter after good answers, longer after misses.', 'अब दिखने का समय धीरे-धीरे बदलेगा: सही जवाबों के बाद थोड़ा कम, चूकने पर ज़्यादा।')],
      similar: [T('As before, but the shapes at the edge now look like stars (outlined).', 'पहले जैसा, पर किनारे की आकृतियाँ अब तारे जैसी (खोखली) दिखेंगी।'), T('Find the filled star ★ and ignore the outlined ones ✩.', 'भरा हुआ तारा ★ ढूँढिए और खोखले ✩ को अनदेखा कीजिए।')] }[st.rule || 'both'];
    const lines = [...L1, T('There is no rush. Difficulty changes only slowly, and only after several answers.', 'कोई जल्दी नहीं है। कठिनाई कई जवाबों के बाद ही, धीरे-धीरे बदलती है।')];
    return { lines, say: lines.join(' ') };
  },
  async demo(ctx, mode, step) {
    const st0 = step || mode.steps[0], rule = st0.rule || 'both', pair = PAIRS[0], st = ring(ctx);
    const doCentre = st0.task !== 'star', doStar = st0.task !== 'centre';
    ctx.status(T('Example — just watch', 'उदाहरण — बस देखें'));
    if (doCentre) st.center.innerHTML = art(pair[0], { size: 88 });
    if (doStar) st.slots[2].appendChild(star());
    if (st0.distract) [0, 4, 6].forEach(i => st.slots[i].appendChild(distractor(st0.distract)));
    const what = { centre: T('Here the picture in the middle is an apple.', 'यहाँ बीच में सेब है।'), star: T('Here the star is on the right.', 'यहाँ तारा दाईं ओर है।'),
      both: T('The middle picture is an apple, and the star is on the right.', 'बीच में सेब है, और तारा दाईं ओर है।'),
      distract: T('The middle picture is an apple. The star is on the right; the triangles do not matter.', 'बीच में सेब है। तारा दाईं ओर है; त्रिकोणों से कोई मतलब नहीं।'),
      adaptive: T('Same task. The time on screen will adjust slowly to suit you.', 'वही काम। स्क्रीन पर समय धीरे-धीरे आपके अनुसार बदलेगा।'),
      similar: T('The filled star is on the right. The outlined shapes are only look-alikes.', 'भरा तारा दाईं ओर है। खोखली आकृतियाँ सिर्फ़ मिलती-जुलती हैं।') }[rule];
    const say = ctx.say(what); await ctx.wait(3500); await say;
    st.center.textContent = '+'; st.slots.forEach(s => { s.textContent = ''; });
    const answer = doCentre && doStar ? T('Now we answer: "Apple", then tap the right side.', 'अब जवाब: "सेब", फिर दाईं ओर छुएँ।') : doCentre ? T('Now we answer: "Apple".', 'अब जवाब: "सेब"।') : T('Now we tap the right side.', 'अब दाईं ओर छूते हैं।');
    ctx.stage.appendChild(h('p', { class: 'big center', text: answer }));
    if (doStar) { st.slots[2].classList.add('demo-target'); st.slots[2].appendChild(h('span', { class: 'mk', text: '✓' })); }
    if (doCentre && !doStar) st.center.innerHTML = '<span class="mk">✓</span>' + art(pair[0], { size: 56 });
    await ctx.say(answer); await ctx.wait(1500);
  },
  async trial(ctx, mode, step, { phase, guided }) {
    const S = ctx.sess || (ctx.sess = { pair: ctx.rng.pick(PAIRS), dur: TIMES.adaptiveStart[mode.id] || 1400, streak: 0 });
    const pair = S.pair, ci = ctx.rng.int(0, 1), pos = ctx.rng.int(0, 7);
    const doCentre = step.task !== 'star', doStar = step.task !== 'centre';
    const adaptive = !!step.adaptive && phase === 'scored';
    const ms = guided || phase !== 'scored' ? (step.ms == null ? null : Math.max(step.ms, TIMES.supportedMs)) : step.adaptive ? S.dur : step.ms;
    const st = ring(ctx);
    ctx.status(guided ? T('Practice with help', 'मदद के साथ अभ्यास') : phase === 'comprehension' ? ctx.stage.querySelector('.status')?.textContent || '' : T('Look at the middle', 'बीच में देखिए'));
    await ctx.wait(900);
    const show = () => {
      if (doCentre) st.center.innerHTML = art(pair[ci], { size: 88 });
      st.slots.forEach((s, i) => { s.textContent = ''; if (doStar && i === pos) s.appendChild(star()); else if (step.distract) s.appendChild(distractor(step.distract)); });
    };
    const hide = () => { st.center.textContent = '+'; st.slots.forEach(s => { s.textContent = ''; }); };
    let timing = null;
    if (ms == null) show();                                   // no time pressure: stays until answered
    else { timing = await ctx.present(show, () => { st.slots.forEach(s => { s.textContent = '▒'; }); st.center.textContent = '▒'; }, ms); await ctx.wait(200); hide(); }
    let centralOK = null, starOK = null, rt = 0, missed = false;
    if (doCentre) {
      ctx.status(T('Which picture was in the middle?', 'बीच में कौन-सा चित्र था?'));
      const opts = [0, 1].map(i => ({ value: i, label: L(pair[2 + i]), html: art(pair[i], { size: 56 }), correct: i === ci }));
      const r = await ctx.choose(opts, { layout: 'row', timeoutMs: TIMES.responseTimeoutMs });
      ctx.mark(r, opts); centralOK = r.correct; rt += r.rtMs || 0; missed = missed || r.missed;
      st.wrap.querySelector('.choices')?.remove();
    }
    if (doStar) {
      ctx.status(T('Where was the star? Tap that side.', 'तारा कहाँ था? उस ओर छुएँ।'));
      const r = await pickSlot(ctx, st, pos);
      starOK = r.correct; rt += r.rtMs || 0; missed = missed || r.missed;
      st.slots[pos].appendChild(h('span', { class: 'mk', text: '★' }));
    }
    const correct = (centralOK !== false) && (starOK !== false) && !missed;
    const msg = missed ? T('No answer that time — that is fine.', 'इस बार जवाब नहीं आया — कोई बात नहीं।')
      : correct ? T('Yes, that is right.', 'हाँ, सही।')
      : [centralOK === false ? T('The middle picture was {x}.', 'बीच में {x} था।', { x: L(pair[2 + ci]) }) : '', starOK === false ? T('The star is marked now.', 'तारे की जगह अब दिखाई गई है।') : ''].join(' ');
    ctx.feedback(correct ? 'good' : 'bad', msg);
    if (adaptive && !missed && !(timing && timing.interrupted)) {           // 2-down / 1-up staircase, one dimension (time) only
      const lo = TIMES.floor[mode.id] || 120, hi = TIMES.ceiling;
      if (correct) { S.streak++; if (S.streak >= 2) { S.streak = 0; S.dur = Math.max(lo, Math.round(S.dur * 0.85)); } }
      else { S.streak = 0; S.dur = Math.min(hi, Math.round(S.dur * 1.3)); }
    }
    ctx.rec.trial(phase, {
      stimulusId: `${pair[ci]}@${pos}`, correctResponse: `${doCentre ? pair[ci] : '-'}|${doStar ? pos : '-'}`, responseCategory: missed ? 'omission' : correct ? 'correct' : 'error',
      correct: missed ? null : correct, omission: missed, rtMs: rt || null, chance: taskChance(step), excluded: !!(timing && timing.interrupted), exclusionReason: timing && timing.interrupted ? 'interrupted_presentation' : null,
      presentation: { intendedMs: ms, actualMs: timing ? timing.actualMs : null, interrupted: timing ? timing.interrupted : false, untimed: ms == null },
      task: step.task, centralCorrect: centralOK, peripheralCorrect: starOK, adaptive, intendedMs: ms, responded: !missed, timing
    });
    await ctx.wait(correct ? 900 : 1800);
    /* guessing probability from the actual response options: 2 pictures, 8 positions, both = product (independent guesses) */
    const chance = taskChance(step);
    const interrupted = !!(timing && timing.interrupted);
    return { correct: missed ? false : correct, omission: missed, chance, unusable: interrupted, excludeReason: interrupted ? 'interrupted_presentation' : null };
  },
  summarize(trials, mode) {
    const n = trials.length;
    const valid = trials.filter(t => !t.excluded);                 // interrupted displays are kept in the record but excluded here
    const cen = valid.filter(t => t.centralCorrect != null), per = valid.filter(t => t.peripheralCorrect != null);
    const both = valid.filter(t => t.task === 'both' && !t.omission);
    const rate = (a, f) => (a.length ? sc.ok(+(a.filter(f).length / a.length).toFixed(3), { n: a.length }) : sc.notApplicable('not presented at this level'));
    const thr = sc.staircaseThreshold(trials.map(t => ({ adaptive: t.adaptive, responded: t.responded, correct: t.correct, intendedMs: t.intendedMs, timing: t.timing })), { minMs: TIMES.floor[mode.id] || 120, maxMs: TIMES.ceiling });
    const rts = trials.filter(t => t.rtMs && !t.omission).map(t => t.rtMs);
    const clin = {
      scoredTrials: sc.ok(n), centralAccuracy: rate(cen, t => t.centralCorrect), peripheralAccuracy: rate(per, t => t.peripheralCorrect), combinedAccuracy: rate(both, t => t.correct),
      medianResponseMs: rts.length ? sc.ok(Math.round(sc.median(rts))) : sc.missing('no timed answers'),
      missedResponses: sc.ok(trials.filter(t => t.omission).length), timingInterruptions: sc.ok(trials.filter(t => t.presentation && t.presentation.interrupted).length),
      displayThresholdMs: thr, presentedDurationsMs: sc.ok(trials.map(t => t.presentation && t.presentation.actualMs).filter(Boolean)),
      caregiverAssistedTrials: sc.ok(trials.filter(t => t.caregiverAssist).length)
    };
    const cN = cen.filter(t => t.centralCorrect).length, pN = per.filter(t => t.peripheralCorrect).length;
    const patient = [];
    if (cen.length) patient.push(T('You named the middle picture {a} times out of {b}.', 'आपने बीच का चित्र {b} में से {a} बार पहचाना।', { a: cN, b: cen.length }));
    if (per.length) patient.push(T('You found the star {a} times out of {b}.', 'आपने तारा {b} में से {a} बार ढूँढा।', { a: pN, b: per.length }));
    patient.push(T('Each practice helps you get used to the activity.', 'हर अभ्यास से यह गतिविधि आसान लगने लगती है।'));
    return { patient, clinician: clin };
  }
};
export default game;

function ring(ctx) {
  const wrap = h('div', { class: 'qlwrap' }), stageEl = h('div', { class: 'qlring' }), center = h('div', { class: 'qlcenter', text: '+' }), slots = [];
  for (let i = 0; i < 8; i++) {
    const a = (i * 45 - 90) * Math.PI / 180;
    const s = h('div', { class: 'qlslot', style: { left: (50 + 40 * Math.cos(a)) + '%', top: (50 + 40 * Math.sin(a)) + '%' } });
    stageEl.appendChild(s); slots.push(s);
  }
  stageEl.appendChild(center); wrap.appendChild(stageEl); ctx.stage.appendChild(wrap);
  return { wrap, stage: stageEl, center, slots };
}
const star = () => h('span', { class: 'qlstar', text: '★', 'aria-hidden': 'true' });
const distractor = kind => h('span', { class: 'qldis' + (kind === 'similar' ? ' sim' : ''), text: kind === 'similar' ? '✩' : '▲', 'aria-hidden': 'true' });
const DIRS = [['top', 'ऊपर'], ['top right', 'ऊपर दाएँ'], ['right', 'दाएँ'], ['bottom right', 'नीचे दाएँ'], ['bottom', 'नीचे'], ['bottom left', 'नीचे बाएँ'], ['left', 'बाएँ'], ['top left', 'ऊपर बाएँ']];
/* eight large position buttons around the ring; generous targets, keyboard operable */
function pickSlot(ctx, st, pos) {
  return new Promise((res, rej) => {
    const t0 = performance.now(); ctx.clock.awaitResponse(true);
    let done = false;
    const fin = (i, missed) => { if (done) return; done = true; ctx.clock.awaitResponse(false); clearTimeout(to); btns.forEach(b => b.remove()); res({ value: i, correct: !missed && i === pos, rtMs: missed ? null : Math.round(performance.now() - t0), missed: !!missed }); };
    const btns = st.slots.map((s, i) => {
      const b = h('button', { type: 'button', class: 'qlpick', 'aria-label': T('Star was at the {d}', 'तारा {d} था', { d: L(DIRS[i]) }), 'data-tc': ctx.test && i === pos ? '1' : null, onClick: () => fin(i) });
      s.appendChild(b); return b;
    });
    const to = setTimeout(() => fin(null, true), TIMES.responseTimeoutMs / ((window.__BTS_SPEED__) || 1));
    const poll = setInterval(() => { if (ctx.clock.aborted) { clearInterval(poll); if (!done) { done = true; rej(new Aborted()); } } if (done) clearInterval(poll); }, 200);
    btns[0].focus({ preventScroll: true });
  });
}
