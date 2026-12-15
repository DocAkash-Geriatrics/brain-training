/* The universal activity structure (Section 5):
   1 What you will do · 2 Watch an example · 3 Try with guidance · 4 Show you understand (comprehension check)
   5 The exercise, in short blocks · 6 Supportive feedback · 7 Break or continue · 8 Simple completion summary.
   Instruction attempts (demo, guided, comprehension) are logged as their own phases and are never scored. */
import { h, clear, focusMain } from '../core/dom.js';
import { T, L, lang } from '../core/i18n.js';
import * as speech from '../core/speech.js';
import * as settings from '../core/settings.js';
import * as store from '../core/store.js';
import * as difficulty from '../core/difficulty.js';
import { Clock, Aborted, presentFor } from '../core/clock.js';
import { SessionRecorder } from '../core/events.js';
import { DIFFICULTY, SESSION } from '../core/config.js';
import { rng } from '../core/rng.js';
import { btn, dialog, feedback, ICON, banner, progressBar } from '../ui/components.js';
import { eligibility, recommend, decideTransition, comprehensionStatus, INTERPRETABLE } from '../core/transition.js';

const TEST = () => typeof window !== 'undefined' && !!window.__BTS_TEST__;

export async function runActivity({ app, game, mode, onExit, clinicianOverride, startTier, pathway = 'free', part = null, blockRef = null, timeBudgetMs = null, uiLevel = null }) {
  const UI = uiLevel || settings.uiLevel();   // 10.6 interface option: presentation only; scoring and difficulty rules are identical
  if (part) mode = Object.assign({}, mode, { blocks: 1, simple: part === 'retrieve', noDifficulty: true, part });   // coordinated learn / retrieve parts (spec §23)
  const steps = mode.steps;
  let stepIdx = difficulty.startingStep(game.id, mode.id, steps, { tier: startTier || 'supported', clinicianOverride });
  { const bd = clinicianOverride && clinicianOverride.bounds && clinicianOverride.bounds[game.id + ':' + mode.id]; if (bd) stepIdx = Math.max(bd.min ?? 0, Math.min(bd.max ?? steps.length - 1, stepIdx)); }
  const clock = new Clock();
  const rec = new SessionRecorder({ game: game.id, mode: mode.id, algorithmVersion: (mode.algorithmVersion || 'game-1.0') + '/' + DIFFICULTY.algorithmVersion, level: steps[stepIdx].id, tier: steps[stepIdx].tier, pathway, part, blockRef });
  let helpRequested = null, finished = false, guidedScoring = false, participantAskedEasier = false, nextStart = null, budgetStop = false;

  /* ---------- screen ---------- */
  clear(app);
  const title = h('h1', { class: 'gtitle', text: L(game.name) });
  const sub = h('p', { class: 'gsub', text: L(mode.name) });
  const lvlEl = h('p', { class: 'glevel', 'aria-live': 'polite' });
  const durEl = timeBudgetMs ? h('p', { class: 'gdur', id: 'gdur', text: T('This activity: about {n} minutes', 'यह गतिविधि: लगभग {n} मिनट', { n: Math.max(1, Math.round(timeBudgetMs / 60000)) }) }) : null;
  const ctrl = h('div', { class: 'gctrl', role: 'toolbar', 'aria-label': T('Activity controls', 'गतिविधि के बटन') });
  const stage = h('div', { class: 'stage', id: 'stage' });
  const bar = h('div', { class: 'gbar' });
  const fbEl = h('p', { class: 'fb', 'aria-live': 'polite' });
  const shell = h('main', { class: 'game', id: 'main' }, [h('header', { class: 'ghead' }, [h('div', { class: 'gtt' }, [title, sub, durEl, lvlEl]), ctrl]), bar, stage, fbEl]);
  app.appendChild(shell);
  const intro = () => game.intro(mode, steps[stepIdx]);
  const ctlBtn = (label, icon, fn) => btn(label, fn, { kind: 'ghost', icon, aria: label });
  /* Standard: Home, Pause, Help, Repeat. Simplified: Pause, Help, Repeat (leaving is in Pause). Supported: Pause and Help only. */
  ctrl.append(...[
    UI === 'standard' ? ctlBtn(T('Home', 'होम'), ICON.home, () => leave()) : null,
    ctlBtn(T('Pause', 'रोकें'), ICON.pause, () => pauseOverlay()),
    ctlBtn(T('Help', 'मदद'), ICON.help, () => helpOverlay()),
    UI !== 'supported' ? ctlBtn(T('Repeat instructions', 'निर्देश दोबारा'), ICON.repeat, () => repeatOverlay()) : null
  ].filter(Boolean));
  shell.dataset.ui = UI;
  async function overlay(fn) { clock.pause(); speech.stop(); try { await fn(); } finally { if (!clock.aborted) clock.resume(); } }
  function pauseOverlay() { return overlay(async () => {
    rec.event('pause', {});
    const v = await dialog({ title: T('Paused', 'रुका हुआ है'), body: T('Take your time. Nothing is lost.', 'आराम से। कुछ भी नहीं खोया।'), options: [
      { label: T('Continue', 'जारी रखें'), value: 'go', kind: 'primary', icon: ICON.play }, { label: T('Finish for today', 'आज के लिए बस'), value: 'stop' }], dismissValue: 'go' });
    rec.event('resume', {}); if (v === 'stop') stopEarly('participant_finished');
  }); }
  function helpOverlay() { return overlay(async () => {
    rec.event('help_opened', {});
    const it = intro();
    const v = await dialog({ title: T('Help', 'मदद'), body: h('div', null, it.lines.map(x => h('p', { text: x }))), options: [
      { label: T('Back to the activity', 'गतिविधि पर लौटें'), value: 'go', kind: 'primary' },
      { label: T('Watch the example again', 'उदाहरण फिर देखें'), value: 'demo' },
      { label: settings.current().helper ? T('A helper is with me ✓', 'मेरे साथ सहायक हैं ✓') : T('A family member will help me', 'परिवार का कोई सदस्य मदद करेगा'), value: 'helper' },
      { label: T('Try an easier level', 'आसान स्तर आज़माएँ'), value: 'easier' }], dismissValue: 'go' });
    if (v === 'demo' || v === 'easier') helpRequested = v;
    if (v === 'helper') { settings.update({ helper: !settings.current().helper }); clock.helper = settings.current().helper; rec.event('caregiver_toggle', { on: clock.helper }); }
  }); }
  function repeatOverlay() { return overlay(async () => {
    const it = intro(); rec.event('instructions_replayed', {});
    speech.say(it.say, { force: true });
    await dialog({ title: T('What to do', 'क्या करना है'), body: h('div', null, it.lines.map(x => h('p', { text: x }))), options: [{ label: T('OK, continue', 'ठीक है, आगे'), value: 1, kind: 'primary' }], dismissValue: 1 });
  }); }
  async function leave() {
    const v = await (async () => { clock.pause(); const r = await dialog({ title: T('Leave this activity?', 'यह गतिविधि छोड़ें?'), body: T('What you have done so far is saved. You can come back later.', 'अब तक का काम सहेज लिया गया है। आप बाद में लौट सकते हैं।'), options: [
      { label: T('Stay here', 'यहीं रहें'), value: 'stay', kind: 'primary' }, { label: T('Go to Home', 'होम पर जाएँ'), value: 'home' }], dismissValue: 'stay' }); if (r === 'stay') clock.resume(); return r; })();
    if (v === 'home') stopEarly('left_to_home');
  }
  let stopReason = null;
  /* leaving the app mid-activity (phone call, switching apps) pauses it; the time is logged as background */
  const onVis = () => { if (document.hidden && !clock.paused && !finished && !clock.aborted) { rec.event('backgrounded', {}); pauseOverlay(); } };
  document.addEventListener('visibilitychange', onVis);
  function stopEarly(reason) { stopReason = reason; clock.abort(); }

  /* ---------- the context handed to the game ---------- */
  const ctx = {
    part,
    stage, rng: rng(), clock, rec, lang: lang(), get helper() { return settings.current().helper; }, get step() { return steps[stepIdx]; },
    test: TEST(),
    wait: ms => clock.wait(ms),
    say: text => (settings.current().voice ? speech.say(text) : Promise.resolve(false)),
    status(text) { let s = stage.querySelector('.status'); if (!s) { s = h('p', { class: 'status' }); stage.prepend(s); } s.textContent = text; },
    feedback: (kind, text) => feedback(fbEl, kind, text),
    clearStage() { clear(stage); feedback(fbEl, '', ''); },
    progress(frac, label) { clear(bar); bar.appendChild(progressBar(frac, label || '')); },
    present: (show, hide, ms) => presentFor(show, hide, ms),
    /* Ask with buttons. options: [{value,label,correct,icon,html}] -> {value, rtMs, correct} */
    async choose(options, { container = stage, layout = 'grid', label = null, timeoutMs = null } = {}) {
      await clock.whileUnpaused();
      const t0 = performance.now(); clock.awaitResponse(true);
      return new Promise((res, rej) => {
        const box = h('div', { class: 'choices ' + layout, role: 'group', 'aria-label': label });
        let done = false, to = null;
        const fin = (o, missed) => { if (done) return; done = true; clearTimeout(to); clock.awaitResponse(false); box.querySelectorAll('button').forEach(b => { b.disabled = true; }); res({ value: o ? o.value : null, rtMs: missed ? null : Math.round(performance.now() - t0), correct: o ? !!o.correct : false, missed: !!missed, el: o && o._el }); };
        options.forEach(o => {
          const b = h('button', { type: 'button', class: 'btn choice' + (o.html ? ' pic' : ''), 'aria-label': o.aria || o.label, 'data-tc': TEST() && o.correct ? '1' : null, onClick: () => fin(o) },
            [o.html ? h('span', { class: 'picw', html: o.html }) : null, o.label ? h('span', { class: 'clabel', text: o.label }) : null]);
          o._el = b; box.appendChild(b);
        });
        container.appendChild(box);
        if (timeoutMs) to = setTimeout(() => fin(null, true), timeoutMs / ((window.__BTS_SPEED__) || 1));
        const poll = setInterval(() => { if (clock.aborted) { clearInterval(poll); if (!done) { done = true; rej(new Aborted()); } } if (done) clearInterval(poll); }, 200);
      });
    },
    /* mark choice buttons after an answer: ✓ on the right one, ○ on a wrong pick (symbols and words, not colour alone) */
    mark(result, options) {
      options.forEach(o => { if (!o._el) return; if (o.correct) { o._el.classList.add('is-right'); o._el.insertBefore(h('span', { class: 'mk', 'aria-hidden': 'true', text: '✓' }), o._el.firstChild); o._el.setAttribute('aria-label', (o.aria || o.label || '') + ' — ' + T('correct answer', 'सही उत्तर')); }
        else if (result && o.value === result.value) { o._el.classList.add('is-wrong'); o._el.insertBefore(h('span', { class: 'mk', 'aria-hidden': 'true', text: '○' }), o._el.firstChild); } });
    },
    async next(label = T('Next', 'आगे'), kind = 'primary') {
      await clock.whileUnpaused();
      return new Promise((res, rej) => { const b = btn(label, () => { b.remove(); res(); }, { kind, big: true }); b.classList.add('nextbtn'); stage.appendChild(b); b.focus({ preventScroll: true });
        const poll = setInterval(() => { if (clock.aborted) { clearInterval(poll); b.remove(); rej(new Aborted()); } if (!b.isConnected) clearInterval(poll); }, 200); });
    }
  };
  clock.helper = settings.current().helper;

  /* ---------- the ONLY place the level changes (audit 10.1, finding 1) ---------- */
  const shownRules = new Set();
  let pendingRuleDemo = false;
  const ruleOf = i => steps[i].rule || steps[i].task || null;
  function showLevel() {
    lvlEl.textContent = steps.length > 1 ? T('Level {a} of {b}', 'स्तर {a} / {b}', { a: stepIdx + 1, b: steps.length }) : '';
    lvlEl.dataset.level = steps[stepIdx].id; lvlEl.dataset.step = String(stepIdx);
  }
  /* apply the result of decideTransition: one level_change event per actual change, with all decision fields */
  function applyTransition(t, context) {
    if (t.feedback === 'too_difficult' || t.feedback === 'tired' || t.request === 'easier' || t.choice === 'break') participantAskedEasier = true;
    rec.event('difficulty_transition', { context, fromIndex: t.from, finalIndex: t.final, recommendedIndex: t.recommended, from: steps[t.from].id, recommended: steps[t.recommended].id, participantFeedback: t.feedback || null, participantChoice: t.choice || null, request: t.request || null, final: steps[t.final].id, changed: t.changed, reason: t.reason, comprehension: rec.comprehension });
    if (t.changed) rec.event('level_change', { from: steps[t.from].id, recommended: steps[t.recommended].id, participantFeedback: t.feedback || t.request || null, to: steps[t.final].id, reason: t.reason });
    stepIdx = t.final;
    rec.setLevel(steps[stepIdx].id, steps[stepIdx].tier);
    showLevel();
    if (ruleOf(stepIdx) && !shownRules.has(ruleOf(stepIdx))) pendingRuleDemo = true;
    return t;
  }
  const transition = (o, context) => applyTransition(decideTransition(Object.assign({ current: stepIdx, nSteps: steps.length, bounds: clinicianBounds, fixed: !!(mode.fixedLevel || mode.noDifficulty), comprehension: rec.comprehension || 'demonstrated' }, o)), context);
  const clinicianBounds = clinicianOverride && clinicianOverride.bounds ? clinicianOverride.bounds[game.id + ':' + mode.id] || null : null;
  showLevel();
  rec.displayProbe = () => lvlEl.dataset.level;   // each trial records the level shown on screen when it was recorded

  /* ---------- run ---------- */
  let summary = null, completed = false;
  try {
    /* 1. What you will do */
    clock.setPhase('instructions');
    const it = intro();
    ctx.clearStage(); ctx.progress(0, '');
    stage.append(h('div', { class: 'intro' }, [h('div', { class: 'introart', html: game.art() }), h('h2', { text: T('What you will do', 'आप क्या करेंगे') }), ...it.lines.map(x => h('p', { class: 'big', text: x }))]));
    if (mode.notice) stage.appendChild(banner(L(mode.notice), 'warn'));
    if (UI === 'supported') stage.appendChild(h('p', { class: 'helpertip', text: T('For the helper: read this aloud, then watch the example together. Let them choose the answers.', 'सहायक के लिए: यह पढ़कर सुनाइए, फिर उदाहरण साथ में देखिए। जवाब उन्हें ही चुनने दीजिए।') }));
    ctx.say(it.say);
    await ctx.next(mode.simple ? T('Start', 'शुरू करें') : T('Watch an example', 'उदाहरण देखें'));
    /* 2. Watch an example (simple, non-scored activities such as goal setting skip steps 2–4) */
    if (!mode.simple) await demo();
    /* 3. Try with guidance */
    clock.setPhase('guided');
    for (let g = 0; g < (mode.simple ? 0 : (mode.guidedTrials ?? 2) + (UI === 'supported' ? 1 : 0)); g++) { ctx.clearStage(); ctx.status(T('Practice with help — this does not count', 'मदद के साथ अभ्यास — यह गिना नहीं जाएगा')); await game.trial(ctx, mode, steps[stepIdx], { phase: 'guided', guided: true, index: g }); await ctx.wait(400); }
    /* 4. Show you understand */
    const understood = await comprehension();
    if (understood === 'skip') { stopReason = 'skipped_after_instructions'; throw new Aborted(); }
    /* 5–7. Blocks, feedback, breaks */
    clock.setPhase('active');
    const blocks = mode.blocks || SESSION.blocksPerActivity;
    let extra = 0;
    for (let b = 0; b < blocks + extra; b++) {
      if (pendingRuleDemo) await newRuleDemo();
      rec.event('block_start', { block: b + 1, step: stepIdx, level: steps[stepIdx].id });
      const blk = await block(b, blocks + extra);
      const elig = eligibility(blk.results, { fallbackChance: mode.chance || 0 });
      const rcm = (mode.fixedLevel || mode.noDifficulty) ? null : recommend(elig, { minTrials: mode.minTrials || Math.min(DIFFICULTY.minBlockTrials, mode.blockSize || 6) });
      rec.event('block_end', { block: b + 1, step: stepIdx, level: steps[stepIdx].id, eligibleTrials: elig.n, scoredTrials: elig.n, correct: elig.right, accuracy: elig.accuracy, meanChance: elig.meanChance, adjustedAccuracy: rcm ? rcm.adjusted : null, decision: rcm ? rcm.decision : 'fixed', decisionReason: rcm ? rcm.reason : 'fixed-level activity', excluded: elig.excluded.map(x => ({ trial: x.trialNo, reason: x.reason })), endedEarly: blk.endedEarly || null, totalTrials: blk.results.length });
      if (blk.endedEarly === 'easier') {                       // finding 5: a mid-block change ends the block; a fresh block follows
        const t = transition({ recommendation: null, request: 'easier' }, 'mid_block_request');
        if (t.offerAlternatives && await alternatives()) break;
        if (extra < 2) extra++;
        continue;
      }
      /* time budget (spec §23): only checked here, between blocks — never mid-response */
      if (timeBudgetMs && b < blocks + extra - 1) { const tt = clock.totals(); if ((tt.activeMs || 0) + (tt.guidedMs || 0) >= timeBudgetMs) { rec.event('time_budget_reached', { activeMs: tt.activeMs, budgetMs: timeBudgetMs }); const t = decideTransition({ current: stepIdx, nSteps: steps.length, recommendation: rcm, bounds: clinicianBounds, fixed: !!(mode.fixedLevel || mode.noDifficulty), comprehension: rec.comprehension || 'demonstrated', feedback: participantAskedEasier ? 'tired' : null }); nextStart = t.final; budgetStop = true; break; } }
      const last = b >= blocks + extra - 1;
      if (last || mode.noDifficulty) {
        /* after the last block: decide where the NEXT session starts. Not a level change in this session.
           If the participant asked for easier, said tired, or took a break this session, it is never higher. */
        const t = decideTransition({ current: stepIdx, nSteps: steps.length, recommendation: rcm, bounds: clinicianBounds, fixed: !!(mode.fixedLevel || mode.noDifficulty), comprehension: rec.comprehension || 'demonstrated', feedback: participantAskedEasier ? 'tired' : null });
        nextStart = t.final;
        rec.event('next_start_level', { from: steps[stepIdx].id, recommended: steps[t.recommended].id, final: steps[t.final].id, reason: participantAskedEasier ? 'participant asked for easier or rest this session; no increase. ' + t.reason : t.reason });
        continue;
      }
      const preview = decideTransition({ current: stepIdx, nSteps: steps.length, recommendation: rcm, bounds: clinicianBounds, fixed: !!mode.fixedLevel, comprehension: rec.comprehension });
      const fb = await breakDialog(preview.final - stepIdx);
      const t = transition({ recommendation: rcm, feedback: fb.feedback, choice: fb.choice }, 'between_blocks');
      if (t.stop) { stopReason = stopReason || 'participant_finished'; break; }
      if (t.offerAlternatives && await alternatives()) break;
      announceNext(t);
    }
    const saveAt = nextStart != null ? nextStart : stepIdx;
    difficulty.saveComfortable(game.id, mode.id, saveAt, { stepId: steps[saveAt].id, comprehension: rec.comprehension });
    completed = !stopReason;
  } catch (e) {
    if (!(e instanceof Aborted)) { console.error(e); stopReason = stopReason || 'error: ' + (e && e.message); }
  }
  /* 8. Summary */
  try { summary = game.summarize(rec.trials, mode, steps); } catch (e) { summary = { patient: [], clinician: { error: String(e) } }; }
  summary.clinician = Object.assign({ comprehensionStatus: { value: rec.comprehension || 'not_recorded', status: 'ok' }, interpretation: { value: INTERPRETABLE(rec.comprehension) || rec.comprehension === 'not_applicable' ? 'independent_scored_practice' : 'practice_only', status: 'ok', note: INTERPRETABLE(rec.comprehension) || rec.comprehension === 'not_applicable' ? undefined : 'comprehension was not independently demonstrated; do not interpret as independent performance' } }, summary.clinician);
  document.removeEventListener('visibilitychange', onVis);
  const time = clock.totals(); clock.stop();
  rec.finish({ completed, reason: stopReason || (budgetStop ? 'time_budget_reached' : null), ledger: time, summary: summary.clinician });
  if (stopReason && stopReason !== 'left_to_home' && stopReason !== 'chose_other_activity') store.set(store.k(store.currentId(), 'resume'), { game: game.id, mode: mode.id, at: Date.now() });
  else store.del(store.k(store.currentId(), 'resume'));
  finished = true;
  if (stopReason === 'left_to_home') { onExit('home'); return; }
  if (stopReason === 'chose_other_activity') { onExit('activities'); return; }
  showSummary(summary, completed, time);

  /* ---------- helpers ---------- */
  async function demo(again = false) {
    const prevPhase = shell.dataset.phase; shell.dataset.phase = 'demo';
    clock.setPhase('demo'); ctx.clearStage(); ctx.status(again ? T('Here is the example again — just watch', 'यह उदाहरण फिर से — बस देखें') : T('Example — just watch', 'उदाहरण — बस देखें'));
    rec.event('demo', { again, level: steps[stepIdx].id, rule: ruleOf(stepIdx) });
    await game.demo(ctx, mode, steps[stepIdx]);
    if (ruleOf(stepIdx)) shownRules.add(ruleOf(stepIdx));
    pendingRuleDemo = false;
    const r = await (async () => { const box = h('div', { class: 'choices row' }); stage.appendChild(box);
      return new Promise(res => { box.append(btn(T('I am ready to try', 'मैं तैयार हूँ'), () => res('go'), { kind: 'primary', big: true }), btn(T('Show me again', 'फिर से दिखाएँ'), () => res('again'), { kind: 'secondary' })); }); })();
    shell.dataset.phase = prevPhase || '';
    if (r === 'again') return demo(true);
  }
  /* finding 4: a level that introduces a new rule or response format gets a short example first */
  async function newRuleDemo() {
    const phase = clock.phase; clock.setPhase('demo');
    ctx.clearStage(); stage.appendChild(h('p', { class: 'big', text: T('Something new in this part. Here is a short example.', 'इस हिस्से में कुछ नया है। यह एक छोटा उदाहरण है।') }));
    const it = intro(); it.lines.slice(0, 2).forEach(x => stage.appendChild(h('p', { text: x })));
    await ctx.next(T('Show me', 'दिखाइए'));
    await demo(false);
    clock.setPhase(phase);
  }
  async function comprehension() {
    clock.setPhase('guided'); shell.dataset.phase = 'check';
    const n = mode.check ? mode.check.n : 3, need = mode.check ? mode.check.pass : 2;
    const helperOn = () => settings.current().helper;
    if (mode.simple || n === 0) { rec.comprehension = comprehensionStatus({ noCheck: true }); rec.event('comprehension_status', { status: rec.comprehension }); return 'ok'; }
    for (let attempt = 1; attempt <= 3; attempt++) {
      let right = 0;
      for (let i = 0; i < n; i++) {
        ctx.clearStage(); ctx.status(T('Your turn — check {i} of {n}', 'आपकी बारी — जाँच {i} / {n}', { i: i + 1, n }));
        const r = await game.trial(ctx, mode, steps[stepIdx], { phase: 'comprehension', guided: false, index: i, attempt });
        if (r && r.correct) right++;
        await ctx.wait(300);
      }
      rec.event('comprehension_check', { attempt, correct: right, of: n, passed: right >= need, level: steps[stepIdx].id });
      if (right >= need) {
        rec.comprehension = comprehensionStatus({ passedOnAttempt: attempt, helperOn: helperOn() });
        rec.event('comprehension_status', { status: rec.comprehension, attempt });
        ctx.clearStage(); stage.appendChild(h('p', { class: 'big center', text: T('Good. You have got the idea. Now the activity begins.', 'बढ़िया। आप समझ गए। अब गतिविधि शुरू होती है।') })); await ctx.next(T('Begin', 'शुरू करें')); return 'ok';
      }
      if (attempt === 1) { ctx.clearStage(); stage.appendChild(h('p', { class: 'big center', text: T('Let us look at the example once more.', 'आइए उदाहरण एक बार और देखें।') })); await ctx.next(T('Watch again', 'फिर देखें')); await demo(true); }
      else if (attempt === 2) {
        transition({ request: 'simplest' }, 'comprehension_simplified');
        if (pendingRuleDemo) await newRuleDemo();
        ctx.clearStage(); stage.appendChild(h('p', { class: 'big center', text: T('Let us try a simpler version.', 'आइए आसान रूप आज़माएँ।') })); await ctx.next(T('Try', 'आज़माएँ'));
      } else {
        const v = await dialog({ title: T('This one is new — that is alright', 'यह नया है — कोई बात नहीं'), body: T('Many people need a few goes to learn a new activity. You can still practise.', 'नई गतिविधि सीखने में कई लोगों को कुछ बार लगते हैं। आप फिर भी अभ्यास कर सकते हैं।'), options: [
          { label: T('Practise with hints on the screen', 'स्क्रीन पर संकेतों के साथ अभ्यास'), value: 'guided', kind: 'primary' },
          { label: T('A family member will help me', 'परिवार का कोई सदस्य मदद करेगा'), value: 'helper' },
          { label: T('Just practise', 'बस अभ्यास करें'), value: 'go' }, { label: T('Skip this activity today', 'आज यह गतिविधि छोड़ें'), value: 'skip' }] });
        rec.event('comprehension_outcome', { choice: v });
        if (v === 'helper') { settings.update({ helper: true }); clock.helper = true; }
        if (v === 'guided') { guidedScoring = true; rec.guidedScoring = true; }
        rec.comprehension = comprehensionStatus({ outcome: v });
        rec.event('comprehension_status', { status: rec.comprehension, attempt: 3 });
        return v === 'skip' ? 'skip' : 'ok';
      }
    }
    return 'ok';
  }
  async function block(b, blocks) {
    shell.dataset.phase = 'scored';
    const out = [], streak = new difficulty.MissStreak();
    if (mode.runBlock) {
      const rs = await mode.runBlock(ctx, steps[stepIdx], { block: b, blocks });
      const helperNow = settings.current().helper;
      return { results: (rs || []).map(r => Object.assign({ level: steps[stepIdx].id }, r, { caregiver: helperNow || !!(r && r.caregiver) })), endedEarly: null };
    }
    const N = mode.blockSize || 8;
    for (let i = 0; i < N; i++) {
      ctx.clearStage(); ctx.progress((b * N + i) / (blocks * N), T('Progress', 'प्रगति'));
      if (helpRequested) { const hr = helpRequested; helpRequested = null; if (hr === 'demo') await demo(true); if (hr === 'easier') { rec.event('help_easier_requested', {}); if (stepIdx > (clinicianBounds && clinicianBounds.min || 0)) return { results: out, endedEarly: 'easier' }; if (await alternatives()) throw new Aborted(); } ctx.clearStage(); }
      const caregiver = settings.current().helper, levelAtStart = steps[stepIdx].id;
      const r = await game.trial(ctx, mode, steps[stepIdx], { phase: 'scored', guided: guidedScoring, index: i, block: b });
      out.push(Object.assign({ level: levelAtStart, trialNo: rec.trialNo }, r || {}, { caregiver: caregiver || !!(r && r.caregiver), guided: guidedScoring }));
      if (streak.record(!!(r && r.correct))) {
        streak.reset();
        const v = await dialog({ title: T('Shall we make this easier?', 'क्या इसे आसान कर दें?'), body: T('Some of these were hard. That happens to everyone.', 'इनमें से कुछ कठिन थे। ऐसा सबके साथ होता है।'), options: [
          { label: T('Watch the example again', 'उदाहरण फिर देखें'), value: 'demo', kind: 'primary' }, stepIdx > 0 ? { label: T('Make it easier', 'आसान करें'), value: 'easier' } : null, { label: T('Take a break', 'थोड़ा आराम करें'), value: 'break' }, { label: T('Keep going', 'जारी रखें'), value: 'go' }].filter(Boolean) });
        rec.event('struggle_offer', { choice: v });
        if (v === 'demo') await demo(true);
        if (v === 'easier') return { results: out, endedEarly: 'easier' };
        if (v === 'break') await takeBreak();
      }
      await ctx.wait(250);
    }
    return { results: out, endedEarly: null };
  }
  async function takeBreak() {
    const phase = clock.phase; clock.setPhase('break'); rec.event('break_start', {});
    ctx.clearStage(); stage.appendChild(h('div', { class: 'restbox' }, [h('div', { class: 'breath', 'aria-hidden': 'true' }), h('p', { class: 'big center', text: T('Rest your eyes. Breathe slowly. Continue when you are ready.', 'आँखों को आराम दें। धीरे साँस लें। तैयार हों तो आगे बढ़ें।') })]));
    await ctx.next(T('I am ready', 'मैं तैयार हूँ')); rec.event('break_end', {}); clock.setPhase(phase === 'break' ? 'active' : phase);
  }
  /* returns {choice, feedback} — it never changes the level itself */
  async function breakDialog(dir) {
    clock.setPhase('break');
    if (UI !== 'standard') return simpleBreakDialog();
    const note = dir > 0 ? T('Your answers suggest the next set could be a little more challenging.', 'आपके जवाबों के हिसाब से अगला सेट थोड़ा कठिन हो सकता है।') : dir < 0 ? T('The next set will be a little easier.', 'अगला सेट थोड़ा आसान होगा।') : T('The next set stays at the same level.', 'अगला सेट इसी स्तर पर रहेगा।');
    const choice = await dialog({ title: T('Would you like to continue or take a break?', 'जारी रखना चाहेंगे या थोड़ा आराम?'), body: note, options: [
      { label: T('Continue', 'जारी रखें'), value: 'go', kind: 'primary', icon: ICON.play }, { label: T('Take a short break', 'थोड़ा आराम'), value: 'break' }, { label: T('Make it easier', 'आसान करें'), value: 'easier' }, { label: T('Finish for today', 'आज के लिए बस'), value: 'stop' }, { label: T('Ask for help', 'मदद लें'), value: 'help' }, { label: T('I do not feel well', 'मेरी तबीयत ठीक नहीं'), value: 'unwell' }] });
    rec.event('block_choice', { choice });
    if (choice === 'unwell') { clock.setPhase('active'); stopReason = 'participant_unwell'; return { choice: 'stop', feedback: null }; }   // immediate discontinuation; no interpretation
    if (choice === 'easier') { clock.setPhase('active'); participantAskedEasier = true; return { choice: null, feedback: 'too_difficult' }; }
    if (choice === 'stop') { clock.setPhase('active'); return { choice, feedback: null }; }
    if (choice === 'break') await takeBreak();
    if (choice === 'help') await helpOverlay();
    let feedback = null;
    if (SESSION.checkInEveryBlock) {
      const c = await dialog({ title: T('How are you feeling?', 'आप कैसा महसूस कर रहे हैं?'), body: T('This is optional.', 'चाहें तो जवाब दें।'), options: [
        { label: T('Comfortable', 'ठीक हूँ'), value: 'comfortable', kind: 'primary' }, { label: T('A little tired', 'थोड़ा थका हूँ'), value: 'tired' }, { label: T('Too difficult', 'बहुत कठिन है'), value: 'too_difficult' }, { label: T('Prefer to stop', 'रुकना चाहूँगा'), value: 'stop' }, { label: T('Skip', 'छोड़ें'), value: 'skip' }], dismissValue: 'skip' });
      rec.event('check_in', { response: c });
      feedback = c === 'skip' ? null : c;
    }
    clock.setPhase('active');
    if (helpRequested === 'easier') { helpRequested = null; feedback = feedback === 'stop' ? 'stop' : 'too_difficult'; }
    return { choice: choice === 'go' ? null : choice, feedback };
  }
  /* 10.6 Simplified and Supported: one check-in instead of two consecutive dialogs. The values passed on are the same
     as the Standard path (tired → break + 'tired'; too hard → 'too_difficult'; finish → 'stop'; unwell → immediate stop). */
  async function simpleBreakDialog() {
    const opts = [{ label: T('Continue', 'जारी रखें'), value: 'go', kind: 'primary', icon: ICON.play }, { label: T('I am a little tired — short rest', 'थोड़ा थक गया हूँ — थोड़ा आराम'), value: 'tired' },
      UI === 'simplified' ? { label: T('This is too hard', 'यह बहुत कठिन है'), value: 'hard' } : null, { label: T('Finish for today', 'आज के लिए बस'), value: 'stop' }, { label: T('I do not feel well', 'मेरी तबीयत ठीक नहीं'), value: 'unwell' }].filter(Boolean);
    const choice = await dialog({ title: T('How is it going?', 'कैसा चल रहा है?'), body: T('Choose what suits you now.', 'जो अभी ठीक लगे, वह चुनिए।'), options: opts, dismissValue: 'go' });
    rec.event('block_choice', { choice, merged: true });
    if (choice === 'unwell') { clock.setPhase('active'); stopReason = 'participant_unwell'; return { choice: 'stop', feedback: null }; }
    if (choice === 'stop') { clock.setPhase('active'); return { choice: 'stop', feedback: null }; }
    if (choice === 'tired') { rec.event('check_in', { response: 'tired', merged: true }); await takeBreak(); clock.setPhase('active'); return { choice: 'break', feedback: 'tired' }; }
    if (choice === 'hard') { rec.event('check_in', { response: 'too_difficult', merged: true }); clock.setPhase('active'); participantAskedEasier = true; return { choice: null, feedback: 'too_difficult' }; }
    clock.setPhase('active'); return { choice: null, feedback: null };
  }
  function announceNext(t) {
    const msg = t.final < t.from ? T('Next set: a little easier.', 'अगला सेट: थोड़ा आसान।') : t.final > t.from ? T('Next set: a little more challenging.', 'अगला सेट: थोड़ा कठिन।') : T('Next set: same level.', 'अगला सेट: वही स्तर।');
    ctx.feedback('', msg);
  }
  /* at the easiest level and still too hard: offer support instead of a lower level. Returns true to end the activity. */
  async function alternatives() {
    const v = await dialog({ title: T('This is already the easiest level', 'यह पहले से सबसे आसान स्तर है'), body: T('What would help most?', 'किससे सबसे ज़्यादा मदद होगी?'), options: [
      { label: T('Watch a guided example', 'मदद वाला उदाहरण देखें'), value: 'demo', kind: 'primary' }, { label: T('A family member will help me', 'परिवार का कोई सदस्य मदद करेगा'), value: 'helper' },
      { label: T('Try a different activity', 'कोई दूसरी गतिविधि'), value: 'other' }, { label: T('Take a break', 'थोड़ा आराम करें'), value: 'break' }, { label: T('Finish for today', 'आज के लिए बस'), value: 'stop' }] });
    rec.event('easiest_level_alternatives', { choice: v });
    if (v === 'demo') { await demo(true); guidedScoring = true; rec.guidedScoring = true; }
    if (v === 'helper') { settings.update({ helper: true }); clock.helper = true; }
    if (v === 'break') await takeBreak();
    if (v === 'other') { stopReason = 'chose_other_activity'; return true; }
    if (v === 'stop') { stopReason = 'participant_finished'; return true; }
    return false;
  }
  function showSummary(s, done, time) {
    clock.setPhase && null;
    clear(stage); clear(bar); feedback(fbEl, '', '');
    clear(ctrl);
    const lines = (s.patient && s.patient.length ? s.patient : [T('You practised today.', 'आज आपने अभ्यास किया।')]);
    stage.appendChild(h('div', { class: 'summary' }, [
      h('h2', { text: done ? T('Activity complete', 'गतिविधि पूरी हुई') : T('Saved for today', 'आज के लिए सहेजा गया') }),
      ...lines.map(x => h('p', { class: 'big', text: x })),
      !done ? h('p', { text: T('You can continue another time.', 'आप फिर कभी आगे जारी रख सकते हैं।') }) : null,
      h('div', { class: 'choices col' }, pathway === 'prescribed' || UI === 'supported' ? [btn(pathway === 'prescribed' ? T('Back to today\'s plan', 'आज की योजना पर लौटें') : T('Go to Home', 'होम पर जाएँ'), () => onExit('home'), { kind: 'primary', big: true, icon: ICON.home })] : [btn(T('Go to Home', 'होम पर जाएँ'), () => onExit('home'), { kind: 'primary', big: true, icon: ICON.home }), btn(T('Choose another activity', 'दूसरी गतिविधि चुनें'), () => onExit('activities'), { kind: 'secondary' })])
    ]));
    ctx.say(lines.join(' '));
    focusMain();
  }
}
