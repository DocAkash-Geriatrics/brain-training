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

const TEST = () => typeof window !== 'undefined' && !!window.__BTS_TEST__;

export async function runActivity({ app, game, mode, onExit, clinicianOverride, startTier }) {
  const steps = mode.steps;
  let stepIdx = difficulty.startingStep(game.id, mode.id, steps, { tier: startTier || 'supported', clinicianOverride });
  const clock = new Clock();
  const rec = new SessionRecorder({ game: game.id, mode: mode.id, algorithmVersion: (mode.algorithmVersion || 'game-1.0') + '/' + DIFFICULTY.algorithmVersion, level: steps[stepIdx].id, tier: steps[stepIdx].tier });
  let helpRequested = null, finished = false;

  /* ---------- screen ---------- */
  clear(app);
  const title = h('h1', { class: 'gtitle', text: L(game.name) });
  const sub = h('p', { class: 'gsub', text: L(mode.name) });
  const ctrl = h('div', { class: 'gctrl', role: 'toolbar', 'aria-label': T('Activity controls', 'गतिविधि के बटन') });
  const stage = h('div', { class: 'stage', id: 'stage' });
  const bar = h('div', { class: 'gbar' });
  const fbEl = h('p', { class: 'fb', 'aria-live': 'polite' });
  const shell = h('main', { class: 'game', id: 'main' }, [h('header', { class: 'ghead' }, [h('div', { class: 'gtt' }, [title, sub]), ctrl]), bar, stage, fbEl]);
  app.appendChild(shell);
  const intro = () => game.intro(mode, steps[stepIdx]);
  const ctlBtn = (label, icon, fn) => btn(label, fn, { kind: 'ghost', icon, aria: label });
  ctrl.append(
    ctlBtn(T('Home', 'होम'), ICON.home, () => leave()),
    ctlBtn(T('Pause', 'रोकें'), ICON.pause, () => pauseOverlay()),
    ctlBtn(T('Help', 'मदद'), ICON.help, () => helpOverlay()),
    ctlBtn(T('Repeat instructions', 'निर्देश दोबारा'), ICON.repeat, () => repeatOverlay())
  );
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

  /* ---------- run ---------- */
  let summary = null, completed = false;
  try {
    /* 1. What you will do */
    clock.setPhase('instructions');
    const it = intro();
    ctx.clearStage(); ctx.progress(0, '');
    stage.append(h('div', { class: 'intro' }, [h('div', { class: 'introart', html: game.art() }), h('h2', { text: T('What you will do', 'आप क्या करेंगे') }), ...it.lines.map(x => h('p', { class: 'big', text: x }))]));
    if (mode.notice) stage.appendChild(banner(L(mode.notice), 'warn'));
    ctx.say(it.say);
    await ctx.next(mode.simple ? T('Start', 'शुरू करें') : T('Watch an example', 'उदाहरण देखें'));
    /* 2. Watch an example (simple, non-scored activities such as goal setting skip steps 2–4) */
    if (!mode.simple) await demo();
    /* 3. Try with guidance */
    clock.setPhase('guided');
    for (let g = 0; g < (mode.simple ? 0 : (mode.guidedTrials ?? 2)); g++) { ctx.clearStage(); ctx.status(T('Practice with help — this does not count', 'मदद के साथ अभ्यास — यह गिना नहीं जाएगा')); await game.trial(ctx, mode, steps[stepIdx], { phase: 'guided', guided: true, index: g }); await ctx.wait(400); }
    /* 4. Show you understand */
    const understood = await comprehension();
    if (understood === 'skip') { stopReason = 'skipped_after_instructions'; throw new Aborted(); }
    /* 5–7. Blocks, feedback, breaks */
    clock.setPhase('active');
    const blocks = mode.blocks || SESSION.blocksPerActivity;
    let comfortable = stepIdx;
    for (let b = 0; b < blocks; b++) {
      rec.setLevel(steps[stepIdx].id, steps[stepIdx].tier);
      rec.event('block_start', { block: b + 1, step: stepIdx });
      const res = await block(b, blocks);
      const scoredN = res.filter(r => r.correct != null && !r.unusable).length, right = res.filter(r => r.correct).length;
      const d = difficulty.decide({ correct: right, n: scoredN, chance: mode.chance || 0, minTrials: mode.minTrials || Math.min(DIFFICULTY.minBlockTrials, mode.blockSize || 6) });
      if (d.adjusted != null && d.adjusted >= DIFFICULTY.holdFrom) comfortable = stepIdx; else if (d.decision === 'down') comfortable = Math.max(0, stepIdx - 1);
      const nextIdx = (mode.fixedLevel || mode.noDifficulty) ? stepIdx : difficulty.next(stepIdx, d.decision, steps);
      rec.event('block_end', { block: b + 1, step: stepIdx, scoredTrials: scoredN, correct: right, adjustedAccuracy: d.adjusted, decision: d.decision, decisionReason: d.reason, nextStep: nextIdx });
      if (b < blocks - 1 && !mode.noDifficulty) {
        const choice = await breakDialog(nextIdx - stepIdx);
        if (choice === 'stop') { stopReason = 'participant_finished'; break; }
        if (nextIdx !== stepIdx) rec.event('level_change', { from: steps[stepIdx].id, to: steps[nextIdx].id, reason: d.reason });
        stepIdx = nextIdx;
      }
    }
    difficulty.saveComfortable(game.id, mode.id, comfortable, { stepId: steps[comfortable].id });
    completed = !stopReason;
  } catch (e) {
    if (!(e instanceof Aborted)) { console.error(e); stopReason = stopReason || 'error: ' + (e && e.message); }
  }
  /* 8. Summary */
  try { summary = game.summarize(rec.trials, mode, steps); } catch (e) { summary = { patient: [], clinician: { error: String(e) } }; }
  document.removeEventListener('visibilitychange', onVis);
  const time = clock.totals(); clock.stop();
  rec.finish({ completed, reason: stopReason, ledger: time, summary: summary.clinician });
  if (stopReason && stopReason !== 'left_to_home') store.set(store.k(store.currentId(), 'resume'), { game: game.id, mode: mode.id, at: Date.now() });
  else store.del(store.k(store.currentId(), 'resume'));
  finished = true;
  if (stopReason === 'left_to_home') { onExit('home'); return; }
  showSummary(summary, completed, time);

  /* ---------- helpers ---------- */
  async function demo(again = false) {
    clock.setPhase('demo'); ctx.clearStage(); ctx.status(again ? T('Here is the example again — just watch', 'यह उदाहरण फिर से — बस देखें') : T('Example — just watch', 'उदाहरण — बस देखें'));
    rec.event('demo', { again });
    await game.demo(ctx, mode, steps[stepIdx]);
    const r = await (async () => { const box = h('div', { class: 'choices row' }); stage.appendChild(box);
      return new Promise(res => { box.append(btn(T('I am ready to try', 'मैं तैयार हूँ'), () => res('go'), { kind: 'primary', big: true }), btn(T('Show me again', 'फिर से दिखाएँ'), () => res('again'), { kind: 'secondary' })); }); })();
    if (r === 'again') return demo(true);
  }
  async function comprehension() {
    clock.setPhase('guided');
    const n = mode.check ? mode.check.n : 3, need = mode.check ? mode.check.pass : 2;
    if (mode.simple || n === 0) return 'ok';
    for (let attempt = 1; attempt <= 3; attempt++) {
      let right = 0;
      for (let i = 0; i < n; i++) {
        ctx.clearStage(); ctx.status(T('Your turn — check {i} of {n}', 'आपकी बारी — जाँच {i} / {n}', { i: i + 1, n }));
        const r = await game.trial(ctx, mode, steps[stepIdx], { phase: 'comprehension', guided: false, index: i, attempt });
        if (r && r.correct) right++;
        await ctx.wait(300);
      }
      rec.event('comprehension_check', { attempt, correct: right, of: n, passed: right >= need });
      if (right >= need) { ctx.clearStage(); stage.appendChild(h('p', { class: 'big center', text: T('Good. You have got the idea. Now the activity begins.', 'बढ़िया। आप समझ गए। अब गतिविधि शुरू होती है।') })); await ctx.next(T('Begin', 'शुरू करें')); return 'ok'; }
      if (attempt === 1) { ctx.clearStage(); stage.appendChild(h('p', { class: 'big center', text: T('Let us look at the example once more.', 'आइए उदाहरण एक बार और देखें।') })); await ctx.next(T('Watch again', 'फिर देखें')); await demo(true); }
      else if (attempt === 2) {
        if (stepIdx > 0) { stepIdx = 0; rec.event('simplified', { to: steps[0].id }); }
        ctx.clearStage(); stage.appendChild(h('p', { class: 'big center', text: T('Let us try a simpler version.', 'आइए आसान रूप आज़माएँ।') })); await ctx.next(T('Try', 'आज़माएँ'));
      } else {
        const v = await dialog({ title: T('This one is new — that is alright', 'यह नया है — कोई बात नहीं'), body: T('Many people need a few goes to learn a new activity.', 'नई गतिविधि सीखने में कई लोगों को कुछ बार लगते हैं।'), options: [
          { label: T('A family member will help me', 'परिवार का कोई सदस्य मदद करेगा'), value: 'helper', kind: 'primary' }, { label: T('Try anyway', 'फिर भी आज़माएँ'), value: 'go' }, { label: T('Skip this activity today', 'आज यह गतिविधि छोड़ें'), value: 'skip' }] });
        rec.event('comprehension_outcome', { choice: v });
        if (v === 'helper') { settings.update({ helper: true }); clock.helper = true; }
        return v === 'skip' ? 'skip' : 'ok';
      }
    }
    return 'ok';
  }
  async function block(b, blocks) {
    const out = [], streak = new difficulty.MissStreak();
    if (mode.runBlock) return mode.runBlock(ctx, steps[stepIdx], { block: b, blocks });
    const N = mode.blockSize || 8;
    for (let i = 0; i < N; i++) {
      ctx.clearStage(); ctx.progress((b * N + i) / (blocks * N), T('Progress', 'प्रगति'));
      if (helpRequested) { const hr = helpRequested; helpRequested = null; if (hr === 'demo') await demo(true); if (hr === 'easier' && stepIdx > 0) { rec.event('level_change', { from: steps[stepIdx].id, to: steps[stepIdx - 1].id, reason: 'participant asked for easier' }); stepIdx--; rec.setLevel(steps[stepIdx].id, steps[stepIdx].tier); } ctx.clearStage(); }
      const r = await game.trial(ctx, mode, steps[stepIdx], { phase: 'scored', guided: false, index: i, block: b });
      out.push(r || {});
      if (streak.record(!!(r && r.correct))) {
        streak.reset();
        const v = await dialog({ title: T('Shall we make this easier?', 'क्या इसे आसान कर दें?'), body: T('Some of these were hard. That happens to everyone.', 'इनमें से कुछ कठिन थे। ऐसा सबके साथ होता है।'), options: [
          { label: T('Watch the example again', 'उदाहरण फिर देखें'), value: 'demo', kind: 'primary' }, { label: T('Make it easier', 'आसान करें'), value: 'easier' }, { label: T('Take a break', 'थोड़ा आराम करें'), value: 'break' }, { label: T('Keep going', 'जारी रखें'), value: 'go' }] });
        rec.event('struggle_offer', { choice: v });
        if (v === 'demo') await demo(true);
        if (v === 'easier' && stepIdx > 0) { rec.event('level_change', { from: steps[stepIdx].id, to: steps[stepIdx - 1].id, reason: 'three consecutive misses; participant chose easier' }); stepIdx--; rec.setLevel(steps[stepIdx].id, steps[stepIdx].tier); }
        if (v === 'break') await takeBreak();
      }
      await ctx.wait(250);
    }
    return out;
  }
  async function takeBreak() {
    clock.setPhase('break'); rec.event('break_start', {});
    ctx.clearStage(); stage.appendChild(h('div', { class: 'restbox' }, [h('div', { class: 'breath', 'aria-hidden': 'true' }), h('p', { class: 'big center', text: T('Rest your eyes. Breathe slowly. Continue when you are ready.', 'आँखों को आराम दें। धीरे साँस लें। तैयार हों तो आगे बढ़ें।') })]));
    await ctx.next(T('I am ready', 'मैं तैयार हूँ')); rec.event('break_end', {}); clock.setPhase('active');
  }
  async function breakDialog(dir) {
    clock.setPhase('break');
    const note = dir > 0 ? T('The next set will be a little more challenging.', 'अगला सेट थोड़ा कठिन होगा।') : dir < 0 ? T('The next set will be a little easier.', 'अगला सेट थोड़ा आसान होगा।') : T('The next set stays at the same level.', 'अगला सेट इसी स्तर पर रहेगा।');
    const v = await dialog({ title: T('Would you like to continue or take a break?', 'जारी रखना चाहेंगे या थोड़ा आराम?'), body: note, options: [
      { label: T('Continue', 'जारी रखें'), value: 'go', kind: 'primary', icon: ICON.play }, { label: T('Take a short break', 'थोड़ा आराम'), value: 'break' }, { label: T('Finish for today', 'आज के लिए बस'), value: 'stop' }, { label: T('Ask for help', 'मदद लें'), value: 'help' }] });
    rec.event('block_choice', { choice: v });
    if (v === 'break') await takeBreak();
    if (v === 'help') await helpOverlay();
    if (SESSION.checkInEveryBlock && v !== 'stop') {
      const c = await dialog({ title: T('How are you feeling?', 'आप कैसा महसूस कर रहे हैं?'), body: T('This is optional.', 'यह वैकल्पिक है।'), options: [
        { label: T('Comfortable', 'ठीक हूँ'), value: 'comfortable', kind: 'primary' }, { label: T('A little tired', 'थोड़ा थका हूँ'), value: 'tired' }, { label: T('Too difficult', 'बहुत कठिन है'), value: 'too_difficult' }, { label: T('Prefer to stop', 'रुकना चाहूँगा'), value: 'stop' }, { label: T('Skip', 'छोड़ें'), value: 'skip' }], dismissValue: 'skip' });
      rec.event('check_in', { response: c });
      if (c === 'stop') { clock.setPhase('active'); return 'stop'; }
      if (c === 'too_difficult' && stepIdx > 0) { stepIdx--; rec.event('level_change', { from: steps[stepIdx + 1].id, to: steps[stepIdx].id, reason: 'participant reported too difficult' }); }
    }
    clock.setPhase('active');
    return v === 'stop' ? 'stop' : 'go';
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
      h('div', { class: 'choices col' }, [btn(T('Go to Home', 'होम पर जाएँ'), () => onExit('home'), { kind: 'primary', big: true, icon: ICON.home }), btn(T('Choose another activity', 'दूसरी गतिविधि चुनें'), () => onExit('activities'), { kind: 'secondary' })])
    ]));
    ctx.say(lines.join(' '));
    focusMain();
  }
}
