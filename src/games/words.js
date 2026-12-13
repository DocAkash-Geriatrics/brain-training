/* GAME 6 — WORD FINDER. Words and language (Section 12).
   Defects fixed from v9: no literal "null" on result screens; the helper's answer is hidden until the helper reveals it;
   verified category words (found in the reviewed lexicon) are counted separately from unverified words, which count
   only if a helper confirms them (explicit policy below); repeats are counted separately from unique answers;
   Hindi users get a starting-sound task in Devanagari instead of English letters.
   Speech recognition is never trusted blindly: heard words are shown for confirmation, and recognition failures are
   not scored as wrong answers. No audio or word lists are stored — only counts and lexicon ids. */
import { h, clear } from '../core/dom.js';
import { T, L, lang } from '../core/i18n.js';
import { art } from '../ui/art.js';
import * as sc from '../core/scoring.js';
import * as speech from '../core/speech.js';
import { btn, ICON } from '../ui/components.js';
import { catMatch, anyKnownWord, wordKey, phk, translit } from '../data/hindi-match.js';
import { chooseMethod, ladder } from '../flow/recall.js';
import { Aborted } from '../core/clock.js';

/* Validation policy (Section 12.4): a fluency word is
   - "verified"            if it matches the reviewed category lexicon (sound-alike matching for Hindi/Hinglish);
   - "helper-confirmed"    if it is not in the lexicon but a helper confirms it belongs;
   - "unverified"          otherwise (reported separately; never silently counted as correct or incorrect). */
const CAT_LABEL = { fruits: ['fruits', 'फल'], vegetables: ['vegetables', 'सब्ज़ियाँ'], animals: ['animals', 'जानवर'], birds: ['birds', 'पक्षी'], sweets: ['sweets (mithai)', 'मिठाइयाँ'], spices: ['spices (masale)', 'मसाले'], 'things in a kitchen': ['things in a kitchen', 'रसोई की चीज़ें'], 'items of clothing': ['items of clothing', 'कपड़े'], 'cities and towns': ['cities and towns', 'शहर और कस्बे'] };
const EASY_CATS = ['fruits', 'animals', 'vegetables'], HARD_CATS = ['things in a kitchen', 'items of clothing', 'cities and towns', 'sweets', 'spices', 'birds'];
const LETTERS_EN = ['P', 'S', 'M', 'B', 'K', 'T'];
const SOUNDS_HI = [['क', 'k'], ['स', 's'], ['म', 'm'], ['प', 'p'], ['ब', 'b'], ['र', 'r']];
/* picture naming: art name, English answers, Hindi display, accepted answers (Hindi, Hinglish), semantic hint */
const NAMEIT = [
  ['umbrella', ['umbrella'], 'छाता', ['chhata', 'chata', 'छाता', 'chhatri', 'छतरी'], ['You use it when it rains.', 'बारिश में इसका उपयोग करते हैं।']],
  ['spectacles', ['spectacles', 'glasses', 'specs'], 'चश्मा', ['chashma', 'chasma', 'चश्मा', 'ऐनक', 'ainak'], ['It helps you see clearly.', 'इससे साफ़ दिखता है।']],
  ['key', ['key', 'keys'], 'चाबी', ['chabi', 'chaabi', 'चाबी', 'चाभी'], ['It opens a lock.', 'इससे ताला खुलता है।']],
  ['kettle', ['kettle'], 'केतली', ['ketli', 'केतली'], ['Used to boil water for tea.', 'चाय के लिए पानी उबालने में।']],
  ['watch', ['watch', 'wristwatch'], 'घड़ी', ['ghadi', 'ghari', 'घड़ी'], ['It tells the time on your wrist.', 'कलाई पर समय बताती है।']],
  ['bucket', ['bucket'], 'बाल्टी', ['balti', 'बाल्टी'], ['It carries water.', 'इसमें पानी भरते हैं।']],
  ['comb', ['comb'], 'कंघी', ['kanghi', 'कंघी', 'kangha'], ['Used for hair.', 'बालों के लिए।']],
  ['broom', ['broom'], 'झाड़ू', ['jhadu', 'jharu', 'झाड़ू'], ['Used to sweep the floor.', 'फ़र्श साफ़ करने के लिए।']],
  ['diya', ['lamp', 'diya', 'oil lamp'], 'दीया', ['diya', 'deeya', 'दीया', 'दिया'], ['Lit during Diwali.', 'दिवाली पर जलाते हैं।']],
  ['scissors', ['scissors'], 'कैंची', ['kainchi', 'kenchi', 'कैंची'], ['Used for cutting cloth or paper.', 'कपड़ा या काग़ज़ काटने में।']],
  ['bell', ['bell'], 'घंटी', ['ghanti', 'घंटी'], ['It rings in a temple.', 'मंदिर में बजती है।']],
  ['envelope', ['envelope', 'letter'], 'लिफ़ाफ़ा', ['lifafa', 'लिफ़ाफ़ा', 'लिफाफा', 'chitthi'], ['A letter goes inside it.', 'इसमें चिट्ठी रखते हैं।']],
  ['cycle', ['cycle', 'bicycle', 'bike'], 'साइकिल', ['cycle', 'saikil', 'साइकिल'], ['You pedal it.', 'इसे पैडल से चलाते हैं।']],
  ['onion', ['onion'], 'प्याज़', ['pyaz', 'pyaj', 'kanda', 'प्याज़', 'प्याज'], ['It can make your eyes water when cut.', 'काटते समय आँखों में पानी आता है।']],
  ['chilli', ['chilli', 'chili', 'green chilli'], 'मिर्च', ['mirch', 'mirchi', 'मिर्च', 'मिर्ची'], ['It is hot and spicy.', 'यह तीखी होती है।']],
  ['slipper', ['slipper', 'slippers', 'chappal'], 'चप्पल', ['chappal', 'चप्पल'], ['Worn on the feet at home.', 'घर में पैरों में पहनते हैं।']]
];
const GAPS = [
  [['You brush your teeth with a ___.', 'दाँत ___ से साफ़ करते हैं।'], ['toothbrush', 'brush', 'ब्रश', 'टूथब्रश', 'manjan', 'मंजन', 'datun', 'दातुन'], ['toothbrush', 'ब्रश'], ['It has bristles.', 'इसमें बाल होते हैं।']],
  [['We use an ___ when it rains.', 'बारिश में हम ___ लेते हैं।'], ['umbrella', 'chhata', 'छाता', 'छतरी'], ['umbrella', 'छाता'], ['You hold it over your head.', 'इसे सिर के ऊपर पकड़ते हैं।']],
  [['Tea is made in a ___.', 'चाय ___ में बनती है।'], ['kettle', 'pan', 'patila', 'पतीला', 'भगोना', 'bhagona', 'केतली'], ['pan / kettle', 'पतीला'], ['It goes on the stove.', 'यह चूल्हे पर रखते हैं।']],
  [['At night we sleep on a ___.', 'रात को हम ___ पर सोते हैं।'], ['bed', 'cot', 'palang', 'पलंग', 'खाट', 'charpai', 'चारपाई', 'बिस्तर'], ['bed', 'पलंग'], ['It is in the bedroom.', 'यह सोने के कमरे में होता है।']],
  [['We open a lock with a ___.', 'ताला ___ से खुलता है।'], ['key', 'chabi', 'चाबी', 'चाभी'], ['key', 'चाबी'], ['It is small and made of metal.', 'छोटी और धातु की होती है।']],
  [['On Diwali we light a ___.', 'दिवाली पर हम ___ जलाते हैं।'], ['diya', 'lamp', 'दीया', 'दिया', 'candle', 'मोमबत्ती'], ['diya', 'दीया'], ['It holds oil and a wick.', 'इसमें तेल और बाती होती है।']]
];
const SORTS = { fruits: ['apple', 'banana', 'mango', 'orange', 'grapes', 'lemon'], vegetables: ['tomato', 'potato', 'onion', 'carrot', 'chilli', 'cucumber'], animals: ['cow', 'dog', 'cat', 'bird', 'fish'], home: ['chair', 'bed', 'clock', 'bucket', 'kettle', 'cup'] };
const SORT_LABEL = { fruits: ['fruits', 'फल'], vegetables: ['vegetables', 'सब्ज़ियाँ'], animals: ['animals', 'जानवर'], home: ['things in the home', 'घर की चीज़ें'] };

const game = {
  id: 'm6', name: ['Word Finder', 'शब्द खोजें'], domain: ['Words and language', 'शब्द और भाषा'], minutes: 6,
  art: () => '<svg width="96" height="96" viewBox="0 0 64 64" aria-hidden="true"><path d="M8 10h48a5 5 0 0 1 5 5v24a5 5 0 0 1-5 5H26l-12 10V44H8a5 5 0 0 1-5-5V15a5 5 0 0 1 5-5z" fill="#F7F3E8" stroke="#2B3A40" stroke-width="2.4" stroke-linejoin="round"/><g fill="#1F7A72"><circle cx="20" cy="27" r="4"/><circle cx="32" cy="27" r="4"/><circle cx="44" cy="27" r="4"/></g></svg>',
  modes: [
    { id: 'category', name: ['Category words', 'समूह के शब्द'], kind: 'fluency', steps: [{ id: 'easy-90s', tier: 'supported', secs: 90, cats: EASY_CATS }, { id: 'easy-60s', tier: 'standard', secs: 60, cats: EASY_CATS }, { id: 'harder-60s', tier: 'advanced', secs: 60, cats: HARD_CATS }], blocks: 2, chance: 0, minTrials: 1, guidedTrials: 0, check: { n: 1, pass: 1 }, algorithmVersion: 'fluency-2.0', runBlock: (ctx, step) => fluency(ctx, step, 'category') },
    { id: 'letter', name: lang() === 'hi' ? ['Starting sound', 'शुरुआती ध्वनि'] : ['Letter words', 'अक्षर से शब्द'], kind: 'fluency', steps: [{ id: 'start-90s', tier: 'supported', secs: 90 }, { id: 'start-60s', tier: 'standard', secs: 60 }], blocks: 2, chance: 0, minTrials: 1, guidedTrials: 0, check: { n: 1, pass: 1 }, algorithmVersion: 'fluency-2.0', runBlock: (ctx, step) => fluency(ctx, step, 'letter') },
    { id: 'naming', name: ['Name the picture', 'चित्र का नाम'], kind: 'naming', steps: [{ id: 'common-3', tier: 'supported', opts: 3 }, { id: 'common-4', tier: 'standard', opts: 4 }], blocks: 2, blockSize: 6, chance: 0, minTrials: 4, guidedTrials: 1, check: { n: 2, pass: 1 }, algorithmVersion: 'naming-2.0' },
    { id: 'gap', name: ['Finish the sentence', 'वाक्य पूरा करें'], kind: 'gap', steps: [{ id: 'gap-3', tier: 'supported', opts: 3 }, { id: 'gap-4', tier: 'standard', opts: 4 }], blocks: 2, blockSize: 5, chance: 0, minTrials: 4, guidedTrials: 1, check: { n: 2, pass: 1 }, algorithmVersion: 'gap-2.0' },
    { id: 'sort', name: ['Picture sort (tap only)', 'चित्र छाँटें (सिर्फ़ छूकर)'], kind: 'sort', steps: [{ id: 'six-pictures', tier: 'supported', n: 6 }, { id: 'eight-pictures', tier: 'standard', n: 8 }, { id: 'ten-pictures', tier: 'advanced', n: 10 }], blocks: 2, blockSize: 4, chance: 0, minTrials: 3, guidedTrials: 1, check: { n: 2, pass: 1 }, algorithmVersion: 'sort-2.0' }
  ],
  intro(mode) {
    const m = { fluency: mode.id === 'letter' ? (lang() === 'hi' ? ['आपको एक ध्वनि दी जाएगी, जैसे "क"।', 'उस ध्वनि से शुरू होने वाले जितने शब्द याद आएँ, बोलिए।'] : [T('You will be given a letter, like P.', ''), T('Say as many words as you can that start with that letter.', '')]) : [T('You will be given a group, like fruits.', 'आपको एक समूह दिया जाएगा, जैसे फल।'), T('Say as many things in that group as you can.', 'उस समूह की जितनी चीज़ें याद आएँ, बोलिए।')],
      naming: [T('A picture will appear. Say its name.', 'एक चित्र आएगा। उसका नाम बताइए।'), T('There is no time limit. If the word does not come, hints will help.', 'कोई समय-सीमा नहीं है। शब्द याद न आए तो संकेत मदद करेंगे।')],
      gap: [T('A sentence will have a missing word. Say the word that fits.', 'एक वाक्य में एक शब्द ख़ाली होगा। सही शब्द बताइए।')],
      sort: [T('Tap every picture that belongs to the group shown. Then press Done.', 'दिखाए गए समूह के सभी चित्र छुएँ। फिर "हो गया" दबाएँ।')] }[mode.kind];
    const lines = m.filter(Boolean); return { lines, say: lines.join(' ') };
  },
  async demo(ctx, mode) {
    if (mode.kind === 'sort') { ctx.status(T('Group: fruits', 'समूह: फल')); ctx.stage.appendChild(h('div', { class: 'choices grid' }, ['apple', 'cup', 'mango', 'key'].map(n => h('div', { class: 'btn choice pic' + (['apple', 'mango'].includes(n) ? ' sel' : ''), html: (['apple', 'mango'].includes(n) ? '<span class="mk">✓</span>' : '') + art(n, { size: 56 }) })))); await ctx.say(T('Apple and mango are fruits, so we tap them. Then we press Done.', 'सेब और आम फल हैं, इसलिए उन्हें छूते हैं। फिर "हो गया" दबाते हैं।')); await ctx.wait(1500); return; }
    if (mode.kind === 'naming') { ctx.stage.appendChild(h('div', { class: 'cuepic', html: art('umbrella', { size: 104 }) })); await ctx.say(T('This is an umbrella. You say: umbrella.', 'यह छाता है। आप कहेंगे: छाता।')); ctx.stage.appendChild(h('p', { class: 'big center', text: T('"Umbrella"', '"छाता"') })); await ctx.wait(1500); return; }
    if (mode.kind === 'gap') { ctx.stage.appendChild(h('p', { class: 'big', text: L(GAPS[1][0]) })); await ctx.say(T('The missing word is umbrella.', 'ख़ाली शब्द है छाता।')); ctx.stage.appendChild(h('p', { class: 'big center', text: '✓ ' + L(GAPS[1][2]) })); await ctx.wait(1500); return; }
    const ex = mode.id === 'letter' ? (lang() === 'hi' ? 'क: कमल, किताब, कपड़ा' : 'P: pen, potato, parrot') : T('Fruits: apple, banana, mango', 'फल: सेब, केला, आम');
    ctx.stage.appendChild(h('p', { class: 'big', text: ex })); await ctx.say(ex); await ctx.wait(1500);
  },
  async trial(ctx, mode, step, { phase, guided }) {
    if (mode.kind === 'fluency') {  /* guided/comprehension for fluency: one quick picture-choice warm-up */
      const cat = ctx.rng.pick(Object.keys(SORTS)), right = ctx.rng.pick(SORTS[cat]), other = ctx.rng.pick(SORTS[Object.keys(SORTS).find(c => c !== cat)]);
      ctx.status(T('Which one is in the group "{c}"?', 'समूह "{c}" में कौन-सा है?', { c: L(SORT_LABEL[cat]) }));
      const opts = ctx.rng.shuffle([right, other]).map(p => ({ value: p, html: art(p, { size: 64 }), aria: p, correct: p === right }));
      const r = await ctx.choose(opts, { layout: 'row' }); ctx.mark(r, opts);
      ctx.rec.trial(phase, { stimulusId: 'warmup-' + cat, correct: r.correct, rtMs: r.rtMs }); await ctx.wait(800); return { correct: r.correct };
    }
    if (mode.kind === 'sort') return sortTrial(ctx, step, phase, guided);
    const method = phase === 'scored' ? await chooseMethod(ctx) : 'self';
    let item;
    if (mode.kind === 'naming') {
      const it = ctx.rng.pick(NAMEIT), others = ctx.rng.sample(NAMEIT.filter(x => x !== it), (step.opts || 3) - 1);
      const disp = x => (lang() === 'hi' ? x[2] : x[1][0]);
      item = { id: 'name-' + it[0], prompt: T('What is this called?', 'इसे क्या कहते हैं?'), promptHtml: art(it[0], { size: 112 }), answers: [...it[1], ...it[3], it[2]], reveal: disp(it), cue: L(it[4]),
        firstSound: T('It starts with "{s}"', 'यह "{s}" से शुरू होता है', { s: disp(it).slice(0, lang() === 'hi' ? 2 : 1) }), studyHtml: art(it[0], { size: 96 }), relearn: T('This is a {x}. Say it with me: {x}.', 'यह {x} है। मेरे साथ बोलिए: {x}।', { x: disp(it) }),
        options: ctx.rng.shuffle([it, ...others]).map(x => ({ value: x[0], label: disp(x), correct: x === it })) };
    } else {
      const g = ctx.rng.pick(GAPS), others = ctx.rng.sample(GAPS.filter(x => x !== g), (step.opts || 3) - 1);
      item = { id: 'gap-' + GAPS.indexOf(g), prompt: L(g[0]), answers: g[1], reveal: L(g[2]), cue: L(g[3]), firstSound: T('It starts with "{s}"', 'यह "{s}" से शुरू होता है', { s: L(g[2]).slice(0, lang() === 'hi' ? 2 : 1) }),
        options: ctx.rng.shuffle([g, ...others]).map(x => ({ value: GAPS.indexOf(x), label: L(x[2]), correct: x === g })) };
    }
    if (phase !== 'scored') {        // guided and comprehension use the recognition step only, which needs no input method
      if (item.promptHtml) ctx.stage.appendChild(h('div', { class: 'cuepic', html: item.promptHtml }));
      ctx.status(item.prompt); if (guided) ctx.stage.appendChild(h('p', { class: 'hint', text: T('Hint: {x}', 'संकेत: {x}', { x: item.cue }) }));
      const r = await ctx.choose(item.options, { layout: 'col' }); ctx.mark(r, item.options);
      ctx.rec.trial(phase, { stimulusId: item.id, correct: r.correct, rtMs: r.rtMs, responseCategory: 'recognition' }); await ctx.wait(900); return { correct: r.correct };
    }
    const r = await ladder(ctx, item, { method, phase, allowCues: true, label: mode.kind });
    await ctx.wait(500);
    return { correct: r.level === 'independent', chance: 0, unusable: r.independentStatus === 'recognition_failed', excludeReason: r.independentStatus === 'recognition_failed' ? 'recognition_failed' : null, caregiver: r.source === 'caregiver' || undefined };
  },
  summarize(trials, mode) {
    const clin = {};
    if (mode.kind === 'fluency') {
      const f = trials.filter(t => t.fluency).map(t => t.fluency);
      const sum = k => f.reduce((s, x) => s + (x[k] || 0), 0);
      ['verifiedUnique', 'helperConfirmedUnique', 'unverified', 'repeats', 'totalResponses', 'recognitionFailures'].forEach(kk => { clin[kk] = f.length ? sc.ok(sum(kk)) : sc.missing('no fluency round completed'); });
      clin.inputMethods = sc.ok([...new Set(f.map(x => x.method))].join(','));
      clin.prompts = sc.ok(f.map(x => x.promptId).join(','), { note: 'compare only the same prompt type and language' });
      const v = sum('verifiedUnique') + sum('helperConfirmedUnique');
      return { clinician: clin, patient: [f.length ? T('You found {n} different words.', 'आपने {n} अलग-अलग शब्द बताए।', { n: v }) : T('We practised finding words.', 'हमने शब्द ढूँढने का अभ्यास किया।'), sum('unverified') ? T('Some words could not be checked automatically; they are listed for your clinician as "not checked".', 'कुछ शब्द अपने-आप जाँचे नहीं जा सके; वे आपके डॉक्टर के लिए "बिना जाँच" के रूप में दर्ज हैं।') : null].filter(Boolean) };
    }
    if (mode.kind === 'sort') {
      const tot = k => trials.reduce((s, t) => s + (t.credit ? t.credit[k] : 0), 0);
      Object.assign(clin, { targets: sc.ok(tot('size')), correctPicks: sc.ok(tot('correctCells')), missedPicks: sc.ok(tot('missedCells')), wrongPicks: sc.ok(tot('extraCells')), exactRounds: sc.ok(trials.filter(t => t.correct).length) });
      return { clinician: clin, patient: [T('You picked {a} of {b} pictures correctly.', 'आपने {b} में से {a} चित्र सही चुने।', { a: tot('correctCells'), b: tot('size') })] };
    }
    const lv = l => trials.filter(t => t.retrievalLevel === l).length;
    Object.assign(clin, { items: sc.ok(trials.length), independent: sc.ok(lv('independent')), afterSemanticHint: sc.ok(lv('semantic_cue')), afterFirstSound: sc.ok(lv('first_sound')), recognition: sc.ok(lv('recognition')), demonstrated: sc.ok(lv('not_retrieved')),
      speechRecognitionFailures: sc.ok(trials.filter(t => t.independentStatus === 'recognition_failed').length), helperScored: sc.ok(trials.filter(t => t.answerSource === 'caregiver').length), selfReported: sc.ok(trials.filter(t => t.answerSource === 'self_report').length) });
    const helped = lv('semantic_cue') + lv('first_sound') + lv('recognition');
    return { clinician: clin, patient: [T('You named {a} of {b} on your own.', 'आपने {b} में से {a} नाम अपने आप बताए।', { a: lv('independent'), b: trials.length }), helped ? T('With a hint, {a} more.', 'संकेत से {a} और।', { a: helped }) : null, lv('not_retrieved') ? T('We practised the others together.', 'बाक़ी हमने साथ में दोहराए।') : null].filter(Boolean) };
  }
};
export default game;

/* ---------- fluency round ---------- */
async function fluency(ctx, step, kind) {
  const method = await chooseMethod(ctx);
  const hi = lang() === 'hi';
  let prompt, promptId, check;
  if (kind === 'category') {
    const cats = (step.cats || EASY_CATS).filter(c => !hi || CAT_LABEL[c]);
    const cat = ctx.rng.pick(cats); promptId = 'cat:' + cat;
    prompt = T('Say as many {c} as you can.', 'जितने {c} याद आएँ, बोलिए।', { c: L(CAT_LABEL[cat] || [cat, cat]) });
    check = w => catMatch(cat, w);
  } else if (hi) {
    const s = ctx.rng.pick(SOUNDS_HI); promptId = 'sound:' + s[1];
    prompt = `"${s[0]}" से शुरू होने वाले जितने शब्द याद आएँ, बोलिए।`;
    check = w => { const k = wordKey(w); return k && k[0] === s[1] ? anyKnownWord(w) : null; };
  } else {
    const l = ctx.rng.pick(LETTERS_EN); promptId = 'letter:' + l;
    prompt = `Say as many words as you can that start with "${l}". Names of people and places do not count.`;
    check = w => { const t = String(w).trim().toLowerCase(); return t[0] === l.toLowerCase() ? anyKnownWord(t) || null : null; };
  }
  ctx.clearStage(); ctx.stage.appendChild(h('p', { class: 'big', text: prompt })); ctx.say(prompt);
  await ctx.next(T('Start', 'शुरू करें'));
  const words = [];            // in memory only, for this round
  let helperCount = { valid: 0, repeat: 0, unsure: 0 }, recogFail = 0;
  ctx.clearStage(); ctx.stage.appendChild(h('p', { class: 'big', text: prompt }));
  const timerEl = h('p', { class: 'timer', 'aria-live': 'off' }); ctx.stage.appendChild(timerEl);
  const listEl = h('p', { class: 'wordlist', 'aria-live': 'polite' }); ctx.stage.appendChild(listEl);
  const ctl = h('div', { class: 'choices col' }); ctx.stage.appendChild(ctl);
  let left = step.secs; const endAt = () => left <= 0;
  const tick = setInterval(() => { if (!ctx.clock.paused && !document.hidden) left -= 1 * ((window.__BTS_SPEED__) || 1); timerEl.textContent = T('{s} seconds left', '{s} सेकंड बाक़ी', { s: Math.max(0, Math.ceil(left)) }); }, 1000);
  ctx.clock.awaitResponse(true);
  try {
    if (method === 'helper' || method === 'self') {
      ctl.append(h('p', { class: 'note', text: method === 'helper' ? T('Helper: tap once for each new correct word.', 'सहायक: हर नए सही शब्द पर एक बार छुएँ।') : T('Tap once for each word you say.', 'हर बोले गए शब्द पर एक बार छुएँ।') }),
        btn(T('+1 new word', '+1 नया शब्द'), () => { helperCount.valid++; listEl.textContent = T('Words: {n}', 'शब्द: {n}', { n: helperCount.valid }); }, { kind: 'primary', big: true }),
        btn(T('Repeated a word', 'शब्द दोहराया'), () => { helperCount.repeat++; }, { kind: 'secondary' }),
        btn(T('Not sure it fits', 'पक्का नहीं'), () => { helperCount.unsure++; }, { kind: 'ghost' }),
        btn(T('Undo last +1', 'पिछला +1 हटाएँ'), () => { helperCount.valid = Math.max(0, helperCount.valid - 1); listEl.textContent = T('Words: {n}', 'शब्द: {n}', { n: helperCount.valid }); }, { kind: 'ghost', icon: ICON.undo }));
      await waitUntil(ctx, endAt);
    } else if (method === 'type') {
      const inp = h('input', { type: 'text', class: 'textin', 'aria-label': T('Type a word and press Enter', 'शब्द लिखकर Enter दबाएँ'), autocomplete: 'off' });
      inp.addEventListener('keydown', e => { if (e.key === 'Enter' && inp.value.trim()) { words.push(inp.value.trim()); listEl.textContent = words.join(', '); inp.value = ''; } });
      ctl.append(inp, btn(T('Add word', 'शब्द जोड़ें'), () => { if (inp.value.trim()) { words.push(inp.value.trim()); listEl.textContent = words.join(', '); inp.value = ''; inp.focus(); } }, { kind: 'secondary' })); inp.focus();
      await waitUntil(ctx, endAt);
    } else {
      const status = h('p', { class: 'note' }); ctl.append(status);
      while (!endAt()) {
        ctx.clock.check(); status.textContent = T('Listening… say a word', 'सुन रहा हूँ… एक शब्द बोलिए');
        const r = await speech.listenOnce({ timeoutMs: 6000 });
        if (r.ok) { words.push(r.alternatives[0]); listEl.textContent = words.join(', '); }
        else if (r.error === 'denied' || r.error === 'unsupported' || r.error === 'network') { recogFail++; status.textContent = speech.micErrorText(r.error); break; }
        else if (r.error !== 'no-speech') recogFail++;
      }
    }
  } finally { clearInterval(tick); ctx.clock.awaitResponse(false); }
  ctx.clearStage();
  /* confirm / correct heard or typed words (speech can mishear) */
  let kept = words;
  if (words.length) {
    ctx.stage.appendChild(h('h2', { text: T('Here is what was heard. Remove any that are wrong.', 'यह सुना गया। जो ग़लत हों, हटा दें।') }));
    const keepFlags = words.map(() => true), box = h('div', { class: 'choices grid' });
    words.forEach((w, i) => box.appendChild(h('button', { type: 'button', class: 'btn chip on', 'aria-pressed': 'true', text: w + ' ✓', onClick: e => { keepFlags[i] = !keepFlags[i]; e.currentTarget.classList.toggle('on', keepFlags[i]); e.currentTarget.textContent = w + (keepFlags[i] ? ' ✓' : ' ✕'); e.currentTarget.setAttribute('aria-pressed', String(keepFlags[i])); } })));
    ctx.stage.appendChild(box); await ctx.next(T('These are right', 'ये सही हैं'));
    kept = words.filter((_, i) => keepFlags[i]);
  }
  /* classify */
  const seen = new Set(); let verified = 0, repeats = 0, unver = [];
  kept.forEach(w => { const id = check(w) || null, k = id || 'u:' + wordKey(w); if (seen.has(k)) { repeats++; return; } seen.add(k); if (id) verified++; else unver.push(w); });
  let helperConfirmed = 0;
  if (unver.length) {
    ctx.clearStage(); ctx.stage.appendChild(h('p', { class: 'big', text: T('These words are not in our list. Helper: do they belong?', 'ये शब्द हमारी सूची में नहीं हैं। सहायक: क्या ये सही हैं?') }));
    for (const w of unver.slice(0, 10)) {
      const row = h('div', { class: 'confirmrow' }, [h('strong', { text: w })]); ctx.stage.appendChild(row);
      const r = await ctx.choose([{ value: 'yes', label: T('Belongs', 'सही है') }, { value: 'no', label: T('Does not', 'नहीं') }, { value: 'skip', label: T('Not sure', 'पता नहीं') }], { container: row, layout: 'row' });
      if (r.value === 'yes') helperConfirmed++;
    }
  }
  const fl = method === 'helper' || method === 'self'
    ? { method, promptId, verifiedUnique: 0, helperConfirmedUnique: method === 'helper' ? helperCount.valid : 0, unverified: method === 'self' ? helperCount.valid : helperCount.unsure, repeats: helperCount.repeat, totalResponses: helperCount.valid + helperCount.repeat + helperCount.unsure, recognitionFailures: 0 }
    : { method, promptId, verifiedUnique: verified, helperConfirmedUnique: helperConfirmed, unverified: unver.length - helperConfirmed, repeats, totalResponses: kept.length, recognitionFailures: recogFail };
  ctx.rec.trial('scored', { stimulusId: promptId, fluency: fl, correct: null, responseCategory: 'fluency_round', durationS: step.secs });
  ctx.feedback('good', T('Thank you. You found {n} words.', 'धन्यवाद। आपने {n} शब्द बताए।', { n: fl.verifiedUnique + fl.helperConfirmedUnique + (method === 'self' ? fl.unverified : 0) }));
  await ctx.wait(1200);
  /* difficulty: a round counts as "comfortable" when at least 8 unique valid words were found (provisional) */
  /* self-counted rounds have no verifiable outcome: they are recorded but never move the level (v10.1) */
  if (method === 'self') return [{ correct: null, unusable: true, excludeReason: 'unverified_self_report' }];
  return [{ correct: fl.verifiedUnique + fl.helperConfirmedUnique >= 8, chance: 0 }];
}
function waitUntil(ctx, cond) { return new Promise((res, rej) => { const iv = setInterval(() => { if (ctx.clock.aborted) { clearInterval(iv); rej(new Aborted()); } else if (cond()) { clearInterval(iv); res(); } }, 200); }); }

async function sortTrial(ctx, step, phase, guided) {
  const cats = Object.keys(SORTS), cat = ctx.rng.pick(cats), n = phase === 'scored' ? step.n : 4;
  const k = Math.max(2, Math.round(n / 2));
  const targets = ctx.rng.sample(SORTS[cat], Math.min(k, SORTS[cat].length)), others = ctx.rng.sample(cats.filter(c => c !== cat).flatMap(c => SORTS[c]), n - targets.length);
  const pics = ctx.rng.shuffle(targets.concat(others));
  ctx.status(T('Tap all the {c}', 'सभी {c} छुएँ', { c: L(SORT_LABEL[cat]) }));
  if (guided) ctx.stage.appendChild(h('p', { class: 'hint', text: T('There are {n} of them.', 'ये {n} हैं।', { n: targets.length }) }));
  const box = h('div', { class: 'choices grid' }), chosen = new Set();
  pics.forEach((p, i) => box.appendChild(h('button', { type: 'button', class: 'btn choice pic', 'aria-pressed': 'false', 'aria-label': p, 'data-tc': ctx.test && targets.includes(p) ? '1' : null, html: art(p, { size: 56 }), onClick: e => { if (chosen.has(i)) chosen.delete(i); else chosen.add(i); e.currentTarget.classList.toggle('sel', chosen.has(i)); e.currentTarget.setAttribute('aria-pressed', String(chosen.has(i))); } })));
  ctx.stage.appendChild(box); const t0 = performance.now();
  await ctx.next(T('Done', 'हो गया'));
  const credit = sc.patternCredit(targets, [...chosen].map(i => pics[i]));
  [...box.children].forEach((b, i) => { b.disabled = true; if (targets.includes(pics[i]) && !chosen.has(i)) { b.classList.add('is-right'); b.prepend(h('span', { class: 'mk', text: '✓' })); } if (!targets.includes(pics[i]) && chosen.has(i)) { b.classList.add('is-wrong'); b.prepend(h('span', { class: 'mk', text: '○' })); } });
  ctx.feedback(credit.exact ? 'good' : 'bad', credit.exact ? T('All correct.', 'सब सही।') : T('{a} of {b} found. The missed ones are ticked.', '{b} में से {a} मिले। छूटे हुए पर निशान है।', { a: credit.correctCells, b: credit.size }));
  ctx.rec.trial(phase, { stimulusId: 'sort-' + cat + '-' + n, credit, correct: credit.exact, rtMs: Math.round(performance.now() - t0), responseCategory: credit.exact ? 'exact' : 'partial' });
  await ctx.wait(credit.exact ? 900 : 2000);
  return { correct: credit.exact };
}
