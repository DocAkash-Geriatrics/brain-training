/* GAME 7 — DAILY ANCHORS. Everyday routines and goals (Section 13).
   Individual goals are set by the participant or clinician. Each planned task receives one of six outcomes; the
   source of each outcome (self-report or helper-confirmed) is kept separately. Results are tasks completed relative
   to tasks planned — missed days are never penalised and there is no streak loss. Lessons are short strategy cards. */
import { h } from '../core/dom.js';
import { T, L } from '../core/i18n.js';
import { art } from '../ui/art.js';
import * as sc from '../core/scoring.js';
import * as store from '../core/store.js';
import { btn } from '../ui/components.js';

export const OUTCOMES = [
  ['done_independent', ['Done on my own', 'अपने आप किया'], '✓'],
  ['done_reminder', ['Done after a reminder', 'याद दिलाने पर किया'], '✓'],
  ['done_help', ['Done with help', 'मदद से किया'], '✓'],
  ['partly', ['Partly done', 'थोड़ा किया'], '◐'],
  ['not_done', ['Not done', 'नहीं किया'], '○'],
  ['not_applicable', ['Not needed today', 'आज ज़रूरी नहीं था'], '–']
];
const DONE = ['done_independent', 'done_reminder', 'done_help'];
export const GOAL_BANK = [
  { id: 'walk', name: ['Walk for 20 minutes', '20 मिनट टहलना'], art: 'shoe' },
  { id: 'water', name: ['Drink water through the day', 'दिनभर पानी पीना'], art: 'glass' },
  { id: 'call', name: ['Call a friend or relative', 'किसी दोस्त या रिश्तेदार को फ़ोन करना'], art: 'phone' },
  { id: 'read', name: ['Read or listen to something new', 'कुछ नया पढ़ना या सुनना'], art: 'notebook' },
  { id: 'keys', name: ['Keep keys and glasses in their fixed place', 'चाबी और चश्मा तय जगह रखना'], art: 'key' },
  { id: 'calendar', name: ['Check the calendar in the morning', 'सुबह कैलेंडर देखना'], art: 'calendar' },
  { id: 'diary', name: ['Write three lines in a diary', 'डायरी में तीन लाइनें लिखना'], art: 'notebook' },
  { id: 'sleep', name: ['Go to bed at the planned time', 'तय समय पर सोना'], art: 'bed' },
  { id: 'hobby', name: ['Spend time on a hobby', 'किसी शौक़ पर समय देना'], art: 'diya' },
  { id: 'medbox', name: ['Use the weekly pill organiser as advised by your doctor', 'डॉक्टर की सलाह के अनुसार साप्ताहिक दवा-डिब्बा इस्तेमाल करना'], art: 'tablet_a' }
];
const LESSONS = [
  { id: 'fixed-place', title: ['A fixed place for everything', 'हर चीज़ की तय जगह'], body: [['Choose one bowl or tray near the door for keys, glasses and purse.', 'दरवाज़े के पास एक कटोरी या ट्रे चुनिए — चाबी, चश्मा और पर्स के लिए।'], ['Put things there every time you come in, even when in a hurry.', 'घर आते ही हर बार वहीं रखिए, जल्दी में भी।'], ['After two weeks it becomes a habit and saves searching.', 'दो हफ़्ते में यह आदत बन जाती है और ढूँढना बचता है।']] },
  { id: 'say-it', title: ['Say it, see it, link it', 'बोलिए, देखिए, जोड़िए'], body: [['When you put something down, say aloud where it is.', 'कोई चीज़ रखते समय ज़ोर से बोलिए कि कहाँ रखी।'], ['Look at the place for two seconds.', 'उस जगह को दो सेकंड देखिए।'], ['Link it to something: "Glasses next to the Ganesh photo."', 'किसी चीज़ से जोड़िए: "चश्मा गणेश जी की फ़ोटो के पास।"']] },
  { id: 'one-list', title: ['One list, one place', 'एक सूची, एक जगह'], body: [['Keep one notebook or one phone note for tasks — not many scraps.', 'काम के लिए एक ही नोटबुक या फ़ोन नोट रखिए — कई पर्चियाँ नहीं।'], ['Tick tasks when done.', 'काम होने पर टिक लगाइए।'], ['Look at it at the same times each day, for example after breakfast and after dinner.', 'रोज़ एक ही समय देखिए, जैसे नाश्ते और रात के खाने के बाद।']] },
  { id: 'chunk', title: ['Break big jobs into small steps', 'बड़े काम को छोटे क़दमों में बाँटिए'], body: [['Write the first small step only.', 'सिर्फ़ पहला छोटा क़दम लिखिए।'], ['Finish it, then write the next.', 'उसे पूरा कीजिए, फिर अगला लिखिए।'], ['Rest between steps if you feel tired.', 'थकान लगे तो क़दमों के बीच आराम कीजिए।']] }
];
const goalsKey = 'anchorGoals', logKey = 'anchorLog';
const today = () => new Date().toISOString().slice(0, 10);
export function goals() { const p = store.profile() || {}; return p[goalsKey] || ['walk', 'call', 'keys']; }
function setGoals(ids) { const p = store.profile() || {}; p[goalsKey] = ids; store.saveProfile(p); }

const game = {
  id: 'm7', name: ['Daily Anchors', 'रोज़ के सहारे'], domain: ['Everyday routines', 'रोज़ की दिनचर्या'], minutes: 4,
  art: () => art('calendar', { size: 96 }),
  modes: [
    { id: 'checkin', name: ['Today\'s goals check-in', 'आज के लक्ष्य'], kind: 'checkin', steps: [{ id: 'checkin', tier: 'supported' }], blocks: 1, chance: 0, minTrials: 1, guidedTrials: 0, check: { n: 0, pass: 0 }, noDifficulty: true, algorithmVersion: 'anchors-2.0', runBlock: checkin },
    { id: 'goals', name: ['Choose my goals', 'मेरे लक्ष्य चुनें'], kind: 'goals', steps: [{ id: 'goals', tier: 'supported' }], blocks: 1, chance: 0, minTrials: 1, guidedTrials: 0, check: { n: 0, pass: 0 }, noDifficulty: true, simple: true, algorithmVersion: 'anchors-2.0', runBlock: chooseGoals },
    { id: 'lessons', name: ['Memory tips', 'याद रखने के उपाय'], kind: 'lessons', steps: [{ id: 'lesson', tier: 'supported' }], blocks: 1, chance: 0, minTrials: 1, guidedTrials: 0, check: { n: 0, pass: 0 }, noDifficulty: true, simple: true, algorithmVersion: 'anchors-2.0', runBlock: lesson }
  ],
  intro(mode) {
    const m = { checkin: [T('For each of your goals, tell us how it went today.', 'अपने हर लक्ष्य के बारे में बताइए कि आज कैसा रहा।'), T('There is no wrong answer. Missed days are fine — just carry on.', 'कोई जवाब ग़लत नहीं है। कोई दिन छूट जाए तो कोई बात नहीं — बस जारी रखिए।')],
      goals: [T('Pick up to five small, everyday goals that matter to you.', 'अपने लिए पाँच तक छोटे, रोज़ के लक्ष्य चुनिए।')],
      lessons: [T('A short, practical tip for daily memory.', 'रोज़ की याददाश्त के लिए एक छोटा, काम का उपाय।')] }[mode.kind];
    return { lines: m, say: m.join(' ') };
  },
  async demo(ctx, mode) {
    if (mode.kind !== 'checkin') return;
    ctx.stage.appendChild(h('p', { class: 'big', text: T('Example: "Walk for 20 minutes" — you walked after your son reminded you, so choose "Done after a reminder".', 'उदाहरण: "20 मिनट टहलना" — बेटे के याद दिलाने पर टहले, तो "याद दिलाने पर किया" चुनिए।') }));
    await ctx.say(T('Choose what really happened.', 'जो सच में हुआ, वह चुनिए।')); await ctx.wait(1500);
  },
  async trial(ctx, mode, step, { phase }) {   // only used for comprehension where check.n > 0 — not used here
    ctx.rec.trial(phase, { stimulusId: 'none', correct: true }); return { correct: true };
  },
  summarize(trials, mode) {
    const t = trials.filter(x => x.outcome);
    if (mode.kind !== 'checkin') return { clinician: { completed: sc.ok(true) }, patient: [T('Thank you.', 'धन्यवाद।')] };
    const planned = t.filter(x => x.outcome !== 'not_applicable').length, done = t.filter(x => DONE.includes(x.outcome)).length;
    const clin = { tasksPlanned: sc.ok(planned), tasksCompleted: sc.ok(done), completedRelativeToPlanned: planned ? sc.ok(+(done / planned).toFixed(2)) : sc.notApplicable('no tasks planned today'),
      partly: sc.ok(t.filter(x => x.outcome === 'partly').length), helperConfirmed: sc.ok(t.filter(x => x.source === 'caregiver').length), selfReported: sc.ok(t.filter(x => x.source === 'self_report').length) };
    OUTCOMES.forEach(o => { clin['n_' + o[0]] = sc.ok(t.filter(x => x.outcome === o[0]).length); });
    return { clinician: clin, patient: [planned ? T('You did {a} of the {b} things you planned today.', 'आज आपने तय किए {b} में से {a} काम किए।', { a: done, b: planned }) : T('Nothing was planned for today — that is fine.', 'आज कुछ तय नहीं था — कोई बात नहीं।'), T('Every day is a fresh start.', 'हर दिन एक नई शुरुआत है।')] };
  }
};
export default game;

async function checkin(ctx) {
  const ids = goals(), helper = ctx.helper;
  const source = helper ? 'caregiver' : 'self_report';
  const results = [];
  for (const id of ids) {
    const g = GOAL_BANK.find(x => x.id === id); if (!g) continue;
    ctx.clearStage();
    ctx.stage.append(h('div', { class: 'goalcard' }, [h('div', { html: art(g.art, { size: 72 }) }), h('p', { class: 'big', text: L(g.name) })]));
    ctx.status(helper ? T('Helper: how did this go today?', 'सहायक: आज यह कैसा रहा?') : T('How did this go today?', 'आज यह कैसा रहा?'));
    const opts = OUTCOMES.map(o => ({ value: o[0], label: o[2] + '  ' + L(o[1]) }));
    const r = await ctx.choose(opts, { layout: 'col', timeoutMs: 0 });
    ctx.rec.trial('scored', { stimulusId: 'goal:' + id, outcome: r.value, source, correct: null, responseCategory: r.value });
    results.push({ correct: DONE.includes(r.value) });
  }
  const log = store.get(store.k(store.currentId(), logKey)) || {}; log[today()] = (log[today()] || 0) + 1; store.set(store.k(store.currentId(), logKey), log);
  ctx.feedback('good', T('Thank you for checking in.', 'जानकारी देने के लिए धन्यवाद।'));
  await ctx.wait(800);
  return results;
}
async function chooseGoals(ctx) {
  const sel = new Set(goals());
  ctx.clearStage(); ctx.status(T('Tap to choose up to five goals', 'पाँच तक लक्ष्य चुनने के लिए छुएँ'));
  const box = h('div', { class: 'choices col' });
  GOAL_BANK.forEach(g => { const b = h('button', { type: 'button', class: 'btn choice goal' + (sel.has(g.id) ? ' sel' : ''), 'aria-pressed': String(sel.has(g.id)), html: art(g.art, { size: 40 }) + `<span>${(sel.has(g.id) ? '✓ ' : '') + L(g.name)}</span>`,
    onClick: () => { if (sel.has(g.id)) sel.delete(g.id); else if (sel.size < 5) sel.add(g.id); b.classList.toggle('sel', sel.has(g.id)); b.setAttribute('aria-pressed', String(sel.has(g.id))); b.querySelector('span').textContent = (sel.has(g.id) ? '✓ ' : '') + L(g.name); } }); box.appendChild(b); });
  ctx.stage.appendChild(box);
  await ctx.next(T('Save my goals', 'मेरे लक्ष्य सहेजें'));
  setGoals([...sel]); ctx.rec.event('goals_set', { goals: [...sel] });
  ctx.rec.trial('scored', { stimulusId: 'goals', correct: null, goalsCount: sel.size });
  return [{ correct: true }];
}
async function lesson(ctx) {
  const seen = store.get(store.k(store.currentId(), 'lessonsSeen')) || [];
  const l = LESSONS.find(x => !seen.includes(x.id)) || LESSONS[ctx.rng.int(0, LESSONS.length - 1)];
  ctx.clearStage(); ctx.stage.append(h('h2', { text: L(l.title) }), ...l.body.map((p, i) => h('p', { class: 'big', text: (i + 1) + '. ' + L(p) })));
  ctx.say(L(l.title) + '. ' + l.body.map(L).join(' '));
  await ctx.next(T('I have read this', 'मैंने पढ़ लिया'));
  store.set(store.k(store.currentId(), 'lessonsSeen'), [...new Set([...seen, l.id])]);
  ctx.rec.trial('scored', { stimulusId: 'lesson:' + l.id, correct: null });
  return [{ correct: true }];
}
