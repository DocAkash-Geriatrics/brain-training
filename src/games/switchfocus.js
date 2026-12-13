/* GAME 4 — SWITCH AND FOCUS. Flexibility and inhibition (Section 10).
   Rule-switching modes keep the current rule visible at all times. At supported levels a rule change pauses the
   activity, shows and reads the new rule, gives one guided example, and continues when the participant is ready.
   Switch cost is computed only with enough correct switch and repeat trials (scoring.switchCost) and is shown only
   to clinicians. Different language/task variants are recorded separately and never compared directly. */
import { h } from '../core/dom.js';
import { T, L, lang } from '../core/i18n.js';
import { art } from '../ui/art.js';
import * as sc from '../core/scoring.js';

/* ---- stimulus sets: each item has two attributes; each rule reads one attribute ---- */
const COL = { blue: ['#2F6FB0', ['Blue', 'नीला']], orange: ['#E07B24', ['Orange', 'नारंगी']] };
const SETS = {
  cards: { rules: [{ id: 'colour', name: ['Sort by COLOUR', 'रंग से छाँटिए'], answers: [['blue', ['Blue', 'नीला']], ['orange', ['Orange', 'नारंगी']]] }, { id: 'shape', name: ['Sort by SHAPE', 'आकार से छाँटिए'], answers: [['circle', ['Circle', 'गोला']], ['square', ['Square', 'चौकोर']]] }],
    items: () => { const out = []; ['blue', 'orange'].forEach(c => ['circle', 'square'].forEach(s => out.push({ id: c + '-' + s, a: { colour: c, shape: s }, html: cardSvg(c, s) }))); return out; } },
  pictures: { rules: [{ id: 'kind', name: ['Fruit or vegetable?', 'फल या सब्ज़ी?'], answers: [['fruit', ['Fruit', 'फल']], ['veg', ['Vegetable', 'सब्ज़ी']]] }, { id: 'size', name: ['Big or small?', 'बड़ा या छोटा?'], answers: [['big', ['Big', 'बड़ा']], ['small', ['Small', 'छोटा']]] }],
    items: () => { const f = ['apple', 'banana', 'mango', 'orange', 'lemon', 'grapes'], v = ['tomato', 'potato', 'onion', 'carrot', 'chilli', 'cucumber']; const out = []; f.concat(v).forEach(p => ['big', 'small'].forEach(z => out.push({ id: p + '-' + z, a: { kind: f.includes(p) ? 'fruit' : 'veg', size: z }, html: art(p, { size: z === 'big' ? 112 : 48 }) }))); return out; } },
  household: { rules: [{ id: 'kind', name: ['Animal or household thing?', 'जानवर या घर की चीज़?'], answers: [['animal', ['Animal', 'जानवर']], ['thing', ['Household thing', 'घर की चीज़']]] }, { id: 'place', name: ['Indoors or outdoors?', 'घर के अंदर या बाहर?'], answers: [['in', ['Indoors', 'अंदर']], ['out', ['Outdoors', 'बाहर']]] }],
    items: () => [['cow', 'animal', 'out'], ['bird', 'animal', 'out'], ['fish', 'animal', 'out'], ['cat', 'animal', 'in'], ['dog', 'animal', 'in'], ['chair', 'thing', 'in'], ['bed', 'thing', 'in'], ['clock', 'thing', 'in'], ['bucket', 'thing', 'out'], ['cycle', 'thing', 'out'], ['umbrella', 'thing', 'out']].map(x => ({ id: x[0], a: { kind: x[1], place: x[2] }, html: art(x[0], { size: 96 }) })) },
  kitchen: { rules: [{ id: 'what', name: ['Food or utensil?', 'खाना या बर्तन?'], answers: [['food', ['Food', 'खाना']], ['utensil', ['Utensil', 'बर्तन']]] }, { id: 'where', name: ['Fridge or shelf?', 'फ़्रिज या शेल्फ़?'], answers: [['fridge', ['Fridge', 'फ़्रिज']], ['shelf', ['Shelf', 'शेल्फ़']]] }],
    items: () => [['milk', 'food', 'fridge'], ['tomato', 'food', 'fridge'], ['lemon', 'food', 'fridge'], ['rice', 'food', 'shelf'], ['potato', 'food', 'shelf'], ['onion', 'food', 'shelf'], ['cup', 'utensil', 'shelf'], ['plate', 'utensil', 'shelf'], ['spoon', 'utensil', 'shelf'], ['kettle', 'utensil', 'shelf'], ['glass', 'utensil', 'fridge']].map(x => ({ id: x[0], a: { what: x[1], where: x[2] }, html: art(x[0], { size: 96 }) })) },
  numlet: { englishLetters: true, rules: [{ id: 'letter', name: ['LETTER: vowel or not?', 'अक्षर: स्वर है या नहीं?'], answers: [['vowel', ['Vowel (A E I O U)', 'स्वर (A E I O U)']], ['cons', ['Not a vowel', 'स्वर नहीं']]] }, { id: 'number', name: ['NUMBER: even or odd?', 'अंक: सम या विषम?'], answers: [['even', ['Even', 'सम']], ['odd', ['Odd', 'विषम']]] }],
    items: () => { const out = []; 'AEIUKMRS'.split('').forEach(l => [2, 3, 4, 5, 7, 8].forEach(n => out.push({ id: l + n, a: { letter: 'AEIOU'.includes(l) ? 'vowel' : 'cons', number: n % 2 ? 'odd' : 'even' }, html: `<span class="numlet">${l}${n}</span>` }))); return out; } }
};
function cardSvg(c, s) {
  const fill = COL[c][0], pat = c === 'orange' ? `<defs><pattern id="st" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="8" height="8" fill="${fill}"/><rect width="3" height="8" fill="#fff" opacity=".45"/></pattern></defs>` : '';
  const shape = s === 'circle' ? `<circle cx="40" cy="40" r="28" fill="${c === 'orange' ? 'url(#st)' : fill}" stroke="#2B3A40" stroke-width="3"/>` : `<rect x="12" y="12" width="56" height="56" rx="4" fill="${c === 'orange' ? 'url(#st)' : fill}" stroke="#2B3A40" stroke-width="3"/>`;
  return `<svg width="104" height="104" viewBox="0 0 80 80" role="img" aria-label="${L(COL[c][1])} ${s === 'circle' ? T('circle', 'गोला') : T('square', 'चौकोर')}">${pat}${shape}</svg>`;
}
/* steps: one dimension at a time — single rule → switch with a pause and guided example → announced switches → frequent switches */
const SWITCH_STEPS = [
  { id: 'single-rule', tier: 'supported', rule: 'single', switchEvery: 0, pauseOnSwitch: true },
  { id: 'switch-paused', tier: 'supported', rule: 'switch', switchEvery: 6, pauseOnSwitch: true },
  { id: 'switch-announced', tier: 'standard', rule: 'switch', switchEvery: 5, pauseOnSwitch: false },
  { id: 'switch-frequent', tier: 'advanced', rule: 'switch', switchEvery: 3, pauseOnSwitch: false }
];
const switchMode = (id, name, set, extra) => Object.assign({ id, name, set, kind: 'switch', steps: SWITCH_STEPS, blocks: 2, blockSize: 12, chance: 0.5, minTrials: 8, guidedTrials: 2, check: { n: 3, pass: 2 }, algorithmVersion: 'switch-2.0' }, extra || {});

/* colour clash and arrows (interference) */
const STROOP_COLS = [['#C8303F', ['RED', 'लाल']], ['#2F6FB0', ['BLUE', 'नीला']], ['#2E8B47', ['GREEN', 'हरा']], ['#C9A000', ['YELLOW', 'पीला']]];
const INTERF_STEPS = [{ id: 'no-conflict', tier: 'supported', rule: 'no-conflict', conflict: 0 }, { id: 'some-conflict', rule: 'conflict', tier: 'standard', conflict: 0.33 }, { id: 'half-conflict', rule: 'conflict', tier: 'standard', conflict: 0.5 }, { id: 'mostly-conflict', rule: 'conflict', tier: 'advanced', conflict: 0.7 }];

const game = {
  id: 'm4', name: ['Switch and Focus', 'बदलें और ध्यान दें'], domain: ['Flexibility and self-control', 'लचीलापन और संयम'], minutes: 6,
  art: () => cardSvg('blue', 'circle') + cardSvg('orange', 'square'),
  modes: [
    switchMode('cards', ['Card sort', 'कार्ड छाँटें'], 'cards'),
    switchMode('cardshard', ['Card sort — find the rule', 'कार्ड छाँटें — नियम ढूँढें'], 'cards', { hidden: true, steps: [{ id: 'find-rule', tier: 'standard', rule: 'hidden', switchAfterCorrect: 6 }, { id: 'find-rule-faster', tier: 'advanced', rule: 'hidden', switchAfterCorrect: 4 }], check: { n: 3, pass: 2 } }),
    switchMode('pictures', ['Fruit or vegetable, big or small', 'फल या सब्ज़ी, बड़ा या छोटा'], 'pictures'),
    switchMode('household', ['Animal or thing, inside or outside', 'जानवर या चीज़, अंदर या बाहर'], 'household'),
    switchMode('kitchen', ['Kitchen sorting', 'रसोई की छँटाई'], 'kitchen'),
    switchMode('numlet', ['Numbers and letters (English letters)', 'अंक और अक्षर (अंग्रेज़ी अक्षर)'], 'numlet', { englishOnly: true }),
    { id: 'colour', name: ['Colour clash', 'रंगों की उलझन'], kind: 'stroop', steps: INTERF_STEPS, blocks: 2, blockSize: 12, chance: 0.25, minTrials: 8, guidedTrials: 2, check: { n: 3, pass: 2 }, algorithmVersion: 'stroop-2.0', colourCheck: true },
    { id: 'arrows', name: ['Arrow clash (no colours)', 'तीरों की उलझन (बिना रंग)'], kind: 'arrows', steps: INTERF_STEPS, blocks: 2, blockSize: 12, chance: 0.5, minTrials: 8, guidedTrials: 2, check: { n: 3, pass: 2 }, algorithmVersion: 'arrows-1.0' }
  ],
  intro(mode, step) {
    step = step || mode.steps[0];
    let lines;
    if (mode.kind === 'stroop' && step.rule === 'no-conflict') lines = [T('A coloured patch will appear.', 'एक रंगीन टुकड़ा दिखेगा।'), T('Tap the button for its colour.', 'उसके रंग वाला बटन छुएँ।'), T('First we check that the colours are easy for you to tell apart.', 'पहले हम जाँचेंगे कि रंग आपको आसानी से अलग दिखते हैं।')];
    else if (mode.kind === 'stroop') lines = [T('A colour word will appear, written in a colour.', 'एक रंग का नाम किसी रंग में लिखा दिखेगा।'), T('Tap the colour of the INK, not the word.', 'शब्द नहीं, स्याही का रंग छुएँ।'), T('First we check that the colours are easy for you to tell apart.', 'पहले हम जाँचेंगे कि रंग आपको आसानी से अलग दिखते हैं।')];
    else if (mode.kind === 'arrows') lines = [T('An arrow will appear on the left or the right.', 'बाएँ या दाएँ एक तीर दिखेगा।'), T('Tap the way the arrow POINTS, wherever it is.', 'तीर जिस ओर इशारा करे, वह छुएँ — वह कहीं भी हो।')];
    else if (mode.hidden) lines = [T('Sort each card. The rule is not told — find it from the feedback.', 'हर कार्ड छाँटिए। नियम बताया नहीं जाएगा — जवाबों से पता कीजिए।'), T('Now and then the rule changes. When answers stop being right, try the other rule.', 'बीच-बीच में नियम बदलेगा। जवाब सही होना बंद हों तो दूसरा नियम आज़माइए।')];
    else if (step && step.rule === 'single') { const r = SETS[mode.set].rules; lines = [T('Sort each picture by one rule: {a}', 'हर चित्र को एक नियम से छाँटिए: {a}', { a: L(r[0].name) }), T('The rule is always shown at the top.', 'नियम हमेशा ऊपर दिखेगा।')]; }
    else { const r = SETS[mode.set].rules; lines = [T('Each picture can be sorted in two ways: {a}, or {b}', 'हर चित्र दो तरह से छाँटा जा सकता है: {a}, या {b}', { a: L(r[0].name), b: L(r[1].name) }), step && step.pauseOnSwitch === false ? T('The rule in use is shown at the top. When it changes, a short message appears — keep going with the new rule.', 'चल रहा नियम ऊपर दिखेगा। बदलने पर एक छोटा संदेश आएगा — नए नियम से जारी रखिए।') : T('The rule in use is always shown at the top. When it changes, we will stop and tell you.', 'चल रहा नियम हमेशा ऊपर दिखेगा। बदलने पर हम रुककर बताएँगे।')]; }
    if (mode.englishOnly && lang() === 'hi') lines.push(T('', 'ध्यान दें: इस खेल में अंग्रेज़ी अक्षर हैं। बिना अक्षर वाला विकल्प "फल या सब्ज़ी" है।'));
    return { lines: lines.filter(Boolean), say: lines.join(' ') };
  },
  async demo(ctx, mode, step) {
    if (mode.kind === 'stroop' && step && step.rule === 'no-conflict') { ctx.stage.appendChild(h('div', { class: 'stroop patch', style: { background: STROOP_COLS[1][0] } })); await ctx.say(T('This patch is blue, so we tap Blue.', 'यह टुकड़ा नीला है, इसलिए नीला छूते हैं।')); ctx.stage.appendChild(h('p', { class: 'big center', text: '✓ ' + L(STROOP_COLS[1][1]) })); await ctx.wait(2200); return; }
    if (mode.kind === 'stroop') { ctx.stage.appendChild(h('div', { class: 'stroop', style: { color: STROOP_COLS[1][0] }, text: L(STROOP_COLS[0][1]) })); await ctx.say(T('The word says red, but the ink is blue. So the answer is blue.', 'शब्द लाल लिखा है, पर स्याही नीली है। तो उत्तर नीला है।')); await ctx.wait(2500); return; }
    if (mode.kind === 'arrows') { ctx.stage.appendChild(h('div', { class: 'arrowrow' }, [h('span', { class: 'arrow', text: '←' }), h('span', {}), h('span', {})])); await ctx.say(T('The arrow is on the left and points left. Answer: left. If it were on the right but pointing left, the answer is still left.', 'तीर बाईं ओर है और बाएँ इशारा करता है। उत्तर: बाएँ। अगर दाईं ओर हो पर बाएँ इशारा करे, तब भी उत्तर बाएँ।')); await ctx.wait(2000); return; }
    const set = SETS[mode.set], it = set.items()[0], rule = set.rules[0];
    ctx.stage.appendChild(ruleBanner(rule));
    ctx.stage.appendChild(h('div', { class: 'cuepic', html: it.html }));
    const ans = rule.answers.find(a => a[0] === it.a[rule.id]);
    await ctx.say(T('The rule is: {r}. This one is {a}.', 'नियम है: {r}। यह {a} है।', { r: L(rule.name), a: L(ans[1]) }));
    ctx.stage.appendChild(h('p', { class: 'big center', text: '✓ ' + L(ans[1]) })); await ctx.wait(2200);
    if (step && (step.rule === 'switch' || step.rule === 'hidden')) {           /* show what a rule change looks like */
      const r2 = set.rules[1], it2 = set.items().find(x => x.a[r2.id] !== undefined) || it, a2 = r2.answers.find(a => a[0] === it2.a[r2.id]);
      ctx.clearStage(); ctx.stage.append(h('p', { class: 'big', text: step.rule === 'hidden' ? T('Later the rule changes without warning. When your answers stop being right, try the other rule:', 'बाद में नियम बिना बताए बदलेगा। जवाब सही होना बंद हो तो दूसरा नियम आज़माइए:') : T('Now the rule changes:', 'अब नियम बदलता है:') }), ruleBanner(r2), h('div', { class: 'cuepic', html: it2.html }), h('p', { class: 'big center', text: '✓ ' + L(a2[1]) }));
      await ctx.say(T('New rule: {r}. This one is {a}.', 'नया नियम: {r}। यह {a} है।', { r: L(r2.name), a: L(a2[1]) })); await ctx.wait(2200);
    }
  },
  async trial(ctx, mode, step, opts) {
    if (mode.kind === 'stroop') return stroopTrial(ctx, mode, step, opts);
    if (mode.kind === 'arrows') return arrowTrial(ctx, mode, step, opts);
    return switchTrial(ctx, mode, step, opts);
  },
  summarize(trials, mode) {
    const clin = {}, n = trials.filter(t => t.correct != null).length, right = trials.filter(t => t.correct).length;
    clin.usableTrials = sc.ok(n); clin.accuracy = n ? sc.ok(+(right / n).toFixed(3)) : sc.missing('no usable trials');
    clin.variant = sc.ok(mode.id + ':' + (trials[0] && trials[0].lang || ''), { note: 'compare only within the same variant and language' });
    if (mode.kind === 'switch') {
      clin.ruleRepeats = sc.ok(trials.filter(t => t.trialType === 'repeat').length); clin.ruleSwitches = sc.ok(trials.filter(t => t.trialType === 'switch').length);
      clin.perseverativeErrors = sc.ok(trials.filter(t => t.perseverative).length);
      const cs = sc.switchCost(trials); clin.switchCostMs = cs;
      if (cs.status === 'ok') { clin.correctSwitchMedianMs = sc.ok(cs.switchMedianMs); clin.correctRepeatMedianMs = sc.ok(cs.repeatMedianMs); }
      return { clinician: clin, patient: [T('You practised changing between two rules.', 'आपने दो नियमों के बीच बदलने का अभ्यास किया।'), T('You sorted {a} of {b} correctly.', 'आपने {b} में से {a} सही छाँटे।', { a: right, b: n })] };
    }
    const con = trials.filter(t => t.conflict === false && t.correct && t.rtMs), inc = trials.filter(t => t.conflict === true && t.correct && t.rtMs);
    clin.conflictAccuracy = trials.some(t => t.conflict) ? sc.ok(+(trials.filter(t => t.conflict && t.correct).length / trials.filter(t => t.conflict).length).toFixed(3)) : sc.notApplicable('no conflict trials at this level');
    clin.interferenceMs = con.length >= 5 && inc.length >= 5 ? sc.ok(Math.round(sc.median(inc.map(t => t.rtMs)) - sc.median(con.map(t => t.rtMs)))) : sc.missing('needs at least 5 correct trials of each kind');
    return { clinician: clin, patient: [T('You practised focusing on one thing and ignoring another.', 'आपने एक चीज़ पर ध्यान देने और दूसरी को अनदेखा करने का अभ्यास किया।'), T('You answered {a} of {b} correctly.', 'आपने {b} में से {a} सही जवाब दिए।', { a: right, b: n })] };
  }
};
export default game;

function ruleBanner(rule) { return h('div', { class: 'rulebanner', role: 'status' }, [h('span', { class: 'rlabel', text: T('Rule', 'नियम') }), h('strong', { text: L(rule.name) })]); }

async function switchTrial(ctx, mode, step, { phase, guided }) {
  const set = SETS[mode.set];
  const S = ctx.sw || (ctx.sw = { ruleIdx: 0, sinceSwitch: 0, prevRule: null, correctRun: 0 });
  if (phase !== 'scored') { S.ruleIdx = guided ? 0 : (S.ruleIdx || 0); }
  /* decide rule changes */
  let trialType = S.started ? 'repeat' : 'first';
  if (phase === 'scored') {
    if (mode.hidden) { if (S.correctRun >= step.switchAfterCorrect) { S.prevRule = S.ruleIdx; S.ruleIdx = 1 - S.ruleIdx; S.correctRun = 0; trialType = 'switch'; ctx.rec.event('rule_change', { hidden: true }); } }
    else if (step.switchEvery && S.sinceSwitch >= step.switchEvery) {
      S.prevRule = S.ruleIdx; S.ruleIdx = 1 - S.ruleIdx; S.sinceSwitch = 0; trialType = 'switch';
      const newRule = set.rules[S.ruleIdx];
      ctx.rec.event('rule_change', { to: newRule.id, paused: step.pauseOnSwitch });
      if (step.pauseOnSwitch) {
        ctx.clock.setPhase('guided');
        ctx.stage.appendChild(h('div', { class: 'rulechange' }, [h('p', { class: 'big', text: T('The rule is changing.', 'नियम बदल रहा है।') }), ruleBanner(newRule)]));
        await ctx.say(T('New rule: {r}', 'नया नियम: {r}', { r: L(newRule.name) }));
        await ctx.next(T('Show me one example', 'एक उदाहरण दिखाएँ'));
        ctx.clearStage();
        const ex = ctx.rng.pick(set.items()), ans = newRule.answers.find(a => a[0] === ex.a[newRule.id]);
        ctx.stage.append(ruleBanner(newRule), h('div', { class: 'cuepic', html: ex.html }), h('p', { class: 'big center', text: '✓ ' + L(ans[1]) }));
        ctx.say(L(ans[1])); await ctx.next(T('I am ready', 'मैं तैयार हूँ')); ctx.clearStage(); ctx.clock.setPhase('active');
      } else ctx.feedback('', T('New rule: {r}', 'नया नियम: {r}', { r: L(newRule.name) }));
    }
    S.sinceSwitch++;
  }
  const rule = set.rules[S.ruleIdx], other = set.rules[1 - S.ruleIdx];
  if (!mode.hidden || phase !== 'scored') ctx.stage.appendChild(ruleBanner(rule)); else ctx.stage.appendChild(h('div', { class: 'rulebanner' }, [h('strong', { text: T('Find the rule', 'नियम ढूँढिए') })]));
  const item = ctx.rng.pick(set.items());
  ctx.stage.appendChild(h('div', { class: 'cuepic', html: item.html }));
  if (guided) ctx.stage.appendChild(h('p', { class: 'hint', text: T('Look only at: {r}', 'सिर्फ़ यह देखिए: {r}', { r: L(rule.name) }) }));
  /* answers: for hidden-rule mode, all four labels are offered so either rule can be applied */
  const answerSet = mode.hidden && phase === 'scored' ? [...rule.answers, ...other.answers] : rule.answers;
  const opts = answerSet.map(a => ({ value: a[0], label: L(a[1]), correct: a[0] === item.a[rule.id] }));
  const r = await ctx.choose(opts, { layout: opts.length > 2 ? 'grid' : 'row', label: L(rule.name) });
  ctx.mark(r, opts);
  const perseverative = !r.correct && S.prevRule != null && r.value === item.a[set.rules[S.prevRule].id] && item.a[set.rules[S.prevRule].id] !== item.a[rule.id];
  if (phase === 'scored') S.correctRun = r.correct ? S.correctRun + 1 : 0;
  ctx.feedback(r.correct ? 'good' : 'bad', r.correct ? T('Right.', 'सही।') : mode.hidden ? T('Not this time. Try thinking about the other way to sort.', 'इस बार नहीं। छाँटने का दूसरा तरीक़ा सोचिए।') : T('The rule now is: {r}.', 'अभी का नियम: {r}।', { r: L(rule.name) }));
  ctx.rec.trial(phase, { chance: 1 / opts.length, stimulusId: item.id, rule: rule.id, trialType, correctResponse: item.a[rule.id], responseCategory: r.correct ? 'correct' : perseverative ? 'perseverative_error' : 'error', correct: r.correct, rtMs: r.rtMs, perseverative, variant: mode.id });
  if (phase === 'scored') S.started = true;
  await ctx.wait(r.correct ? 600 : 1400);
  return { correct: r.correct, chance: 1 / opts.length };
}

async function colourCheck(ctx) {
  if (ctx.colourChecked != null) return ctx.colourChecked;
  ctx.clearStage(); ctx.status(T('Colour check: tap the colour that matches the word.', 'रंग जाँच: शब्द से मिलता रंग छुएँ।'));
  let ok = 0;
  for (const c of ctx.rng.sample(STROOP_COLS, 3)) {
    ctx.clearStage(); ctx.stage.appendChild(h('p', { class: 'big center', text: L(c[1]) }));
    const opts = STROOP_COLS.map(x => ({ value: x[0], html: `<span class="swatch" style="background:${x[0]}"></span>`, aria: L(x[1]), correct: x === c }));
    const r = await ctx.choose(opts, { layout: 'grid' }); if (r.correct) ok++;
  }
  ctx.rec.event('colour_check', { correct: ok, of: 3 });
  ctx.colourChecked = ok >= 3;
  if (!ctx.colourChecked) { ctx.clearStage(); ctx.stage.appendChild(h('p', { class: 'big', text: T('Colours can be hard to tell apart on some screens. "Arrow clash" works without colours — you can choose it from Other activities. We will continue with names shown on the buttons.', 'कुछ स्क्रीन पर रंग पहचानना मुश्किल होता है। "तीरों की उलझन" बिना रंगों के है — इसे दूसरी गतिविधियों से चुन सकते हैं। हम बटनों पर रंगों के नाम दिखाकर आगे बढ़ेंगे।') })); await ctx.next(T('Continue', 'आगे')); ctx.clearStage(); }
  return ctx.colourChecked;
}
async function stroopTrial(ctx, mode, step, { phase, guided }) {
  await colourCheck(ctx);
  const ink = ctx.rng.pick(STROOP_COLS), conflict = ctx.rng.next() < (phase === 'scored' ? step.conflict : guided ? 0.5 : step.conflict);
  const word = conflict ? ctx.rng.pick(STROOP_COLS.filter(c => c !== ink)) : ink;
  ctx.status(T('Tap the colour of the INK', 'स्याही का रंग छुएँ'));
  ctx.stage.appendChild(step.conflict === 0 && phase === 'scored' && !conflict ? h('div', { class: 'stroop patch', style: { background: ink[0] }, role: 'img', 'aria-label': T('colour patch', 'रंग का टुकड़ा') }) : h('div', { class: 'stroop', style: { color: ink[0] }, text: L(word[1]) }));
  if (guided) ctx.stage.appendChild(h('p', { class: 'hint', text: T('Ignore what the word says.', 'शब्द क्या कहता है, उसे अनदेखा करें।') }));
  const opts = STROOP_COLS.map(x => ({ value: x[0], label: L(x[1]), html: `<span class="swatch" style="background:${x[0]}"></span>`, correct: x === ink }));
  const r = await ctx.choose(opts, { layout: 'grid' }); ctx.mark(r, opts);
  ctx.feedback(r.correct ? 'good' : 'bad', r.correct ? T('Right.', 'सही।') : T('The ink was {c}.', 'स्याही {c} थी।', { c: L(ink[1]) }));
  ctx.rec.trial(phase, { stimulusId: L(word[1]) + '/' + ink[0], conflict, correct: r.correct, rtMs: r.rtMs, responseCategory: r.correct ? 'correct' : 'error' });
  await ctx.wait(r.correct ? 500 : 1300); return { correct: r.correct, chance: 1 / opts.length };
}
async function arrowTrial(ctx, mode, step, { phase, guided }) {
  const dir = ctx.rng.pick(['left', 'right']), conflict = ctx.rng.next() < (phase === 'scored' ? step.conflict : 0.5);
  const side = conflict ? (dir === 'left' ? 'right' : 'left') : dir;
  ctx.status(T('Which way does the arrow POINT?', 'तीर किस ओर इशारा करता है?'));
  ctx.stage.appendChild(h('div', { class: 'arrowrow', 'aria-label': T('An arrow', 'एक तीर') }, [h('span', { class: 'arrow', text: side === 'left' ? (dir === 'left' ? '←' : '→') : '' }), h('span', {}), h('span', { class: 'arrow', text: side === 'right' ? (dir === 'left' ? '←' : '→') : '' })]));
  if (guided) ctx.stage.appendChild(h('p', { class: 'hint', text: T('Ignore where it is. Look where it points.', 'वह कहाँ है, अनदेखा करें। वह किधर इशारा करता है, देखें।') }));
  const opts = [{ value: 'left', label: T('← Left', '← बाएँ'), correct: dir === 'left' }, { value: 'right', label: T('Right →', 'दाएँ →'), correct: dir === 'right' }];
  const r = await ctx.choose(opts, { layout: 'row' }); ctx.mark(r, opts);
  ctx.feedback(r.correct ? 'good' : 'bad', r.correct ? T('Right.', 'सही।') : dir === 'left' ? T('It pointed left.', 'यह बाएँ इशारा कर रहा था।') : T('It pointed right.', 'यह दाएँ इशारा कर रहा था।'));
  ctx.rec.trial(phase, { stimulusId: dir + '@' + side, conflict, correct: r.correct, rtMs: r.rtMs, responseCategory: r.correct ? 'correct' : 'error' });
  await ctx.wait(r.correct ? 500 : 1200); return { correct: r.correct, chance: 1 / opts.length };
}
