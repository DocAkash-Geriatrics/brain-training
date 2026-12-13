/* Shared retrieval tools.
   - chooseMethod(): how the participant gives free answers: speak, helper checks, check myself, or type.
   - freeAnswer(): one independent answer by the chosen method → {status:'correct'|'incorrect'|'unsure'|'no_answer'|'recognition_failed', source}
     Speech results are confirmed or corrected by the participant; a recognition failure is NEVER scored as a wrong answer.
     Nothing typed or spoken is stored: only the outcome category.
   - ladder(): independent → semantic cue → first sound → recognition → re-present (graded cueing, Sections 8 and 12).
   - filler(): short non-verbal in-between activities (picture match, colour match, find the object, sorting). */
import { h, clear } from '../core/dom.js';
import { T, L, lang } from '../core/i18n.js';
import * as speech from '../core/speech.js';
import * as store from '../core/store.js';
import { phkAll, lev2 } from '../data/hindi-match.js';
import { art } from '../ui/art.js';
import { btn, dialog, ICON } from '../ui/components.js';

export function matches(text, answers) {
  const norm = s => String(s || '').toLowerCase().replace(/\s+/g, '');
  const ks = phkAll(norm(text)); if (!ks[0]) return false;
  return answers.some(a => phkAll(norm(a)).some(b => ks.some(kk => b && (b === kk || (b.length >= 4 && lev2(b, kk) <= 1)))));
}
export async function chooseMethod(ctx, { force = null } = {}) {
  if (force) return force;
  const saved = store.get(store.k(store.currentId(), 'answerMethod'), null);
  if (ctx.answerMethod) return ctx.answerMethod;
  ctx.clearStage();
  ctx.stage.appendChild(h('h2', { text: T('How would you like to answer?', 'आप कैसे जवाब देना चाहेंगे?') }));
  ctx.stage.appendChild(h('p', { text: T('You can change this any time.', 'आप इसे कभी भी बदल सकते हैं।') }));
  const opts = [
    { value: 'self', label: T('Say it aloud, then check it myself', 'ज़ोर से बोलूँ, फिर ख़ुद जाँचूँ'), correct: true },
    { value: 'helper', label: T('A helper listens and marks it', 'सहायक सुनकर निशान लगाए') },
    { value: 'speak', label: T('Speak to the phone (microphone)', 'फ़ोन से बोलकर (माइक्रोफ़ोन)'), icon: ICON.mic },
    { value: 'type', label: T('Type the answer', 'जवाब टाइप करूँ') }];
  /* v10.3: only the response methods the clinician allowed are offered (self-check is always kept as a safe fallback) */
  const plan = (store.profile() || {}).plan, allowed = plan && plan.programme && plan.programme.prefs && plan.programme.prefs.responseMethods;
  if (allowed && allowed.length) { for (let i = opts.length - 1; i >= 0; i--) if (!allowed.includes(opts[i].value) && opts[i].value !== 'self') opts.splice(i, 1); }
  if (saved) opts.sort((a, b) => (b.value === saved) - (a.value === saved));
  if (opts.length === 1) { ctx.answerMethod = 'self'; return 'self'; }
  const r = await ctx.choose(opts, { layout: 'col' });
  let m = r.value;
  if (m === 'speak') m = await micTest(ctx) ? 'speak' : 'self';
  store.set(store.k(store.currentId(), 'answerMethod'), m);
  ctx.answerMethod = m; ctx.rec.event('answer_method', { method: m });
  return m;
}
async function micTest(ctx) {
  ctx.clearStage();
  ctx.stage.appendChild(h('p', { class: 'big', text: T('Microphone check: please say "namaste".', 'माइक्रोफ़ोन जाँच: कृपया "नमस्ते" बोलिए।') }));
  if (!speech.recognitionSupported()) { await infoNext(ctx, speech.micErrorText('unsupported')); ctx.rec.event('mic_test', { ok: false, error: 'unsupported' }); return false; }
  const r = await speech.listenOnce({ timeoutMs: 8000 });
  ctx.rec.event('mic_test', { ok: r.ok, error: r.error });
  if (r.ok) { await infoNext(ctx, T('The microphone works.', 'माइक्रोफ़ोन काम कर रहा है।')); return true; }
  await infoNext(ctx, speech.micErrorText(r.error) + ' ' + T('We will use "say it aloud, then check it myself".', 'हम "ज़ोर से बोलूँ, फिर ख़ुद जाँचूँ" का उपयोग करेंगे।'));
  return false;
}
async function infoNext(ctx, text) { ctx.stage.appendChild(h('p', { class: 'note', text })); await ctx.next(T('Continue', 'आगे')); }

/* One independent answer. answers: accepted strings (both languages, spellings). reveal: the correct answer to show. */
export async function freeAnswer(ctx, { prompt, answers, reveal, method }) {
  const box = h('div', { class: 'freeans' }); ctx.stage.appendChild(box);
  if (prompt) box.appendChild(h('p', { class: 'big', text: prompt }));
  if (method === 'speak') {
    for (let tries = 0; tries < 2; tries++) {
      const b = btn(T('Tap and speak', 'छूकर बोलिए'), null, { kind: 'primary', big: true, icon: ICON.mic }); box.appendChild(b);
      await new Promise(r => b.addEventListener('click', r, { once: true })); b.remove();
      const st = h('p', { class: 'note', text: T('Listening…', 'सुन रहा हूँ…') }); box.appendChild(st);
      ctx.clock.awaitResponse(true); const r = await speech.listenOnce(); ctx.clock.awaitResponse(false); st.remove();
      if (!r.ok) { box.appendChild(h('p', { class: 'note', text: speech.micErrorText(r.error) })); if (r.error === 'denied' || r.error === 'unsupported' || r.error === 'network') { ctx.answerMethod = 'self'; return freeAnswer(ctx, { prompt: null, answers, reveal, method: 'self' }); } continue; }
      const heard = r.alternatives[0];
      const hit = r.alternatives.some(a => matches(a, answers));
      /* confirm or correct what was heard; the words themselves are not stored */
      const v = await confirmHeard(ctx, box, heard);
      if (v === 'yes') return { status: hit ? 'correct' : 'incorrect', source: 'speech' };
      if (v === 'retry') continue;
      if (v === 'self') return freeAnswer(ctx, { prompt: null, answers, reveal, method: 'self' });
    }
    return { status: 'recognition_failed', source: 'speech' };
  }
  if (method === 'type') {
    const inp = h('input', { type: 'text', class: 'textin', 'aria-label': T('Your answer', 'आपका उत्तर'), autocomplete: 'off', spellcheck: 'false' });
    box.appendChild(inp); inp.focus();
    await ctx.next(T('Check', 'जाँचें'));
    const val = inp.value; inp.disabled = true;
    if (!val.trim()) return { status: 'no_answer', source: 'typed' };
    return { status: matches(val, answers) ? 'correct' : 'incorrect', source: 'typed' };
  }
  if (method === 'helper') {
    box.appendChild(h('p', { text: T('Say your answer aloud. Your helper will then look at the answer.', 'अपना उत्तर ज़ोर से बोलिए। फिर सहायक उत्तर देखेंगे।') }));
    await ctx.next(T('Helper: show me the answer', 'सहायक: उत्तर दिखाएँ'), 'secondary');
    box.appendChild(h('p', { class: 'helperreveal', text: T('Answer: {x}', 'उत्तर: {x}', { x: reveal }) }));
    const r = await ctx.choose([{ value: 'correct', label: T('Said it correctly', 'सही बोला'), correct: true }, { value: 'unsure', label: T('Partly / not sure', 'आधा / पक्का नहीं') }, { value: 'incorrect', label: T('Did not say it', 'नहीं बोल पाए') }], { container: box, layout: 'col', label: T('Helper marks the answer', 'सहायक निशान लगाएँ') });
    return { status: r.value, source: 'caregiver' };
  }
  /* self-check */
  box.appendChild(h('p', { text: T('Say your answer aloud (or in your mind). Then look.', 'अपना उत्तर ज़ोर से (या मन में) बोलिए। फिर देखिए।') }));
  await ctx.next(T('Show the answer', 'उत्तर दिखाएँ'), 'secondary');
  box.appendChild(h('p', { class: 'helperreveal', text: T('Answer: {x}', 'उत्तर: {x}', { x: reveal }) }));
  const r = await ctx.choose([{ value: 'correct', label: T('I remembered it', 'मुझे याद था'), correct: true }, { value: 'unsure', label: T('Partly', 'थोड़ा-बहुत') }, { value: 'incorrect', label: T('I did not remember', 'याद नहीं था') }], { container: box, layout: 'col' });
  return { status: r.value, source: 'self_report' };
}
function confirmHeard(ctx, box, heard) {
  return new Promise(res => {
    box.appendChild(h('p', { class: 'big', text: T('I heard: "{x}". Is that what you said?', 'मैंने सुना: "{x}"। क्या आपने यही कहा?', { x: heard }) }));
    const row = h('div', { class: 'choices col' });
    row.append(btn(T('Yes', 'हाँ'), () => res('yes'), { kind: 'primary' }), btn(T('No, let me say it again', 'नहीं, फिर से बोलता हूँ'), () => res('retry'), { kind: 'secondary' }), btn(T('Check it myself instead', 'ख़ुद जाँचूँगा'), () => res('self'), { kind: 'ghost' }));
    box.appendChild(row);
  });
}

/* Graded retrieval for one item. item: {prompt, promptHtml, answers, reveal, cue, firstSound, options:[{value,label,html,correct}], studyHtml}
   Returns {level:'independent'|'semantic_cue'|'first_sound'|'recognition'|'not_retrieved', independentStatus, source} */
export async function ladder(ctx, item, { method, phase, allowCues = true, label = 'retrieval' }) {
  ctx.clearStage();
  if (item.promptHtml) ctx.stage.appendChild(h('div', { class: 'cuepic', html: item.promptHtml }));
  let a = await freeAnswer(ctx, { prompt: item.prompt, answers: item.answers, reveal: item.reveal, method });
  let level = a.status === 'correct' ? 'independent' : null;
  const cueSteps = allowCues ? [['semantic_cue', item.cue], ['first_sound', item.firstSound]].filter(x => x[1]) : [];
  for (const [lv, text] of cueSteps) {
    if (level) break;
    if (a.status === 'recognition_failed') break;               // a microphone problem is not a memory failure
    ctx.clearStage(); if (item.promptHtml) ctx.stage.appendChild(h('div', { class: 'cuepic', html: item.promptHtml }));
    ctx.stage.appendChild(h('p', { class: 'hint', text: T('Hint: {x}', 'संकेत: {x}', { x: text }) }));
    const b = await freeAnswer(ctx, { prompt: item.prompt, answers: item.answers, reveal: item.reveal, method });
    if (b.status === 'correct') level = lv;
  }
  if (!level && item.options) {
    ctx.clearStage(); if (item.promptHtml) ctx.stage.appendChild(h('div', { class: 'cuepic', html: item.promptHtml }));
    ctx.status(T('Which one is it?', 'इनमें से कौन-सा है?'));
    const r = await ctx.choose(item.options, { layout: item.options.some(o => o.html) ? 'grid' : 'col' }); ctx.mark(r, item.options);
    if (r.correct) level = 'recognition';
    await ctx.wait(900);
  }
  level = level || 'not_retrieved';
  /* corrective learning: always re-present when not retrieved independently */
  if (level !== 'independent') {
    ctx.clearStage();
    ctx.stage.appendChild(h('div', { class: 'study' }, [item.studyHtml ? h('div', { class: 'cuepic', html: item.studyHtml }) : null, h('p', { class: 'big', text: item.relearn || T('Remember: {x}', 'याद रखिए: {x}', { x: item.reveal }) })]));
    ctx.say(item.relearn || item.reveal);
    await ctx.next(T('Got it', 'समझ गया'));
  } else ctx.feedback('good', T('Yes — you remembered that.', 'हाँ — आपको यह याद रहा।'));
  ctx.rec.trial(phase, { stimulusId: item.id, retrieval: label, retrievalLevel: level, independentStatus: a.status, answerSource: a.source, responseCategory: level, correct: level === 'independent', hints: level === 'semantic_cue' ? 1 : level === 'first_sound' ? 2 : level === 'recognition' ? 3 : 0 });
  return { level, independentStatus: a.status, source: a.source };
}

/* ---- in-between activities (no arithmetic) ---- */
const FILL_PICS = ['apple', 'cup', 'key', 'umbrella', 'book', 'bell', 'tree', 'house', 'fish', 'flower', 'clock', 'bag'];
const COLOURS = [['#C8303F', ['red', 'लाल']], ['#2F7FB5', ['blue', 'नीला']], ['#3E9A4A', ['green', 'हरा']], ['#F2B33D', ['yellow', 'पीला']]];
/* runs short items for about `seconds`; onItem(pic) lets prospective memory watch the stream */
export async function filler(ctx, seconds, { onItem = null, extraButton = null } = {}) {
  const end = performance.now() + seconds * 1000 / ((window.__BTS_SPEED__) || 1); let n = 0;
  while (performance.now() < end) {
    ctx.clearStage(); n++;
    const kind = ['match', 'colour', 'find', 'sort'][n % 4];
    /* v10.1: every item updates the watcher BEFORE the "I remember" button is built, so a press is always judged
       against what is on screen now (colour items show no picture, so they are never targets). */
    const pics = kind === 'colour' ? null : ctx.rng.sample(FILL_PICS, kind === 'find' ? 6 : 3);
    if (onItem) onItem(pics ? pics[0] : null);
    if (extraButton) ctx.stage.appendChild(extraButton());
    if (kind === 'colour') {
      const c = ctx.rng.pick(COLOURS); ctx.status(T('Tap the same colour', 'वही रंग छुएँ'));
      ctx.stage.appendChild(h('div', { class: 'swatch big', style: { background: c[0] }, role: 'img', 'aria-label': L(c[1]) }));
      const opts = ctx.rng.shuffle(COLOURS).map(x => ({ value: x[0], label: L(x[1]), html: `<span class="swatch" style="background:${x[0]}"></span>`, correct: x[0] === c[0] }));
      const r = await ctx.choose(opts, { layout: 'grid' }); ctx.mark(r, opts);
    } else {
      const target = pics[0];
      ctx.status(kind === 'find' ? T('Find this picture', 'यह चित्र ढूँढिए') : kind === 'sort' ? T('Which is the same?', 'कौन-सा वैसा ही है?') : T('Tap the same picture', 'वही चित्र छुएँ'));
      ctx.stage.appendChild(h('div', { class: 'cuepic', html: art(target, { size: 80 }) }));
      const opts = ctx.rng.shuffle(pics).map(p => ({ value: p, html: art(p, { size: 56 }), aria: p, correct: p === target }));
      const r = await ctx.choose(opts, { layout: 'grid' }); ctx.mark(r, opts);
    }
    ctx.rec.trial('filler', { stimulusId: 'filler-' + kind, scored: false });
    await ctx.wait(450);
  }
}
