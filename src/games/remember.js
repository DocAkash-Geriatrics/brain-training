/* GAME 2 — REMEMBER IT. Flagship memory-training module (Section 8).
   Learning sequence for every list mode: present meaningful items → explain a strategy → immediate retrieval
   → corrective learning → short in-between activity (never arithmetic) → delayed retrieval with semantic cue,
   then recognition → re-present the correct information. Recognition is never counted as independent recall. */
import { h } from '../core/dom.js';
import { makeRng } from '../core/rng.js';
import * as store from '../core/store.js';
import { localDateOf } from '../core/events.js';
import { T, L } from '../core/i18n.js';
import { art, face } from '../ui/art.js';
import * as sc from '../core/scoring.js';
import { chooseMethod, ladder, filler, freeAnswer } from '../flow/recall.js';

/* ---------------- content (fictional people and situations) ---------------- */
const PEOPLE = [['Meena', 'मीना'], ['Ravi', 'रवि'], ['Sunita', 'सुनीता'], ['Iqbal', 'इक़बाल'], ['Joseph', 'जोसफ़'], ['Kamla', 'कमला'], ['Harpreet', 'हरप्रीत'], ['Lakshmi', 'लक्ष्मी'], ['Arjun', 'अर्जुन'], ['Fatima', 'फ़ातिमा'], ['Suresh', 'सुरेश'], ['Anita', 'अनीता']];
const JOBS = [[['vegetable seller', 'सब्ज़ीवाला'], 'carrot', ['sells vegetables', 'सब्ज़ी बेचते हैं']], [['milkman', 'दूधवाला'], 'milk', ['brings milk', 'दूध लाते हैं']], [['tailor', 'दर्ज़ी'], 'scissors', ['stitches clothes', 'कपड़े सिलते हैं']], [['postman', 'डाकिया'], 'envelope', ['brings letters', 'चिट्ठी लाते हैं']], [['teacher', 'शिक्षक'], 'book', ['teaches children', 'बच्चों को पढ़ाते हैं']], [['driver', 'ड्राइवर'], 'car', ['drives a car', 'गाड़ी चलाते हैं']], [['shopkeeper', 'दुकानदार'], 'rice', ['runs a ration shop', 'राशन की दुकान चलाते हैं']], [['gardener', 'माली'], 'flower', ['looks after plants', 'पौधों की देखभाल करते हैं']]];
const OBJECTS = [['key', ['keys', 'चाबी']], ['spectacles', ['spectacles', 'चश्मा']], ['phone', ['phone', 'फ़ोन']], ['purse', ['purse', 'बटुआ']], ['watch', ['watch', 'घड़ी']], ['umbrella', ['umbrella', 'छाता']], ['pillbox', ['medicine box', 'दवा का डिब्बा']], ['book', ['diary', 'डायरी']]];
const PLACES = [['almirah', ['in the almirah', 'अलमारी में'], ['bedroom', 'सोने का कमरा']], ['puja', ['on the puja shelf', 'पूजा की जगह पर'], ['hall', 'बैठक']], ['fridge', ['on top of the fridge', 'फ़्रिज के ऊपर'], ['kitchen', 'रसोई']], ['tv', ['on the TV table', 'टीवी की मेज़ पर'], ['hall', 'बैठक']], ['shoes', ['on the shoe rack', 'जूतों के रैक पर'], ['entrance', 'दरवाज़ा']], ['bed', ['under the pillow', 'तकिए के नीचे'], ['bedroom', 'सोने का कमरा']], ['dining', ['on the dining table', 'खाने की मेज़ पर'], ['kitchen', 'रसोई']], ['window', ['on the window sill', 'खिड़की पर'], ['hall', 'बैठक']]];
const SHOP = [['tomato', ['tomatoes', 'टमाटर'], 'veg'], ['potato', ['potatoes', 'आलू'], 'veg'], ['onion', ['onions', 'प्याज़'], 'veg'], ['carrot', ['carrots', 'गाजर'], 'veg'], ['chilli', ['green chillies', 'हरी मिर्च'], 'veg'], ['banana', ['bananas', 'केले'], 'fruit'], ['apple', ['apples', 'सेब'], 'fruit'], ['mango', ['mangoes', 'आम'], 'fruit'], ['lemon', ['lemons', 'नींबू'], 'fruit'], ['milk', ['milk', 'दूध'], 'dairy'], ['bread', ['bread', 'ब्रेड'], 'dairy'], ['rice', ['rice', 'चावल'], 'ration']];
const SHOP_GROUP = { veg: ['vegetables', 'सब्ज़ियाँ'], fruit: ['fruit', 'फल'], dairy: ['milk and bread', 'दूध-ब्रेड'], ration: ['ration', 'राशन'] };
const STORIES = [
  { id: 'st1', text: ['On Sunday morning, Kamla went to the vegetable market with her grandson Arjun. She bought ten bananas and a big pumpkin. On the way home it started raining, so they waited at the tea stall.', 'रविवार सुबह कमला अपने पोते अर्जुन के साथ सब्ज़ी मंडी गईं। उन्होंने दस केले और एक बड़ा कद्दू ख़रीदा। लौटते समय बारिश शुरू हो गई, तो वे चाय की दुकान पर रुक गए।'],
    units: [{ q: ['Who went to the market with Kamla?', 'कमला के साथ मंडी कौन गया?'], a: ['Arjun', 'अर्जुन'], alt: ['arjun', 'अर्जुन', 'grandson', 'पोता'], d: [['Ravi', 'रवि'], ['Suresh', 'सुरेश']], cue: ['Her grandson', 'उनका पोता'] },
      { q: ['What did she buy besides bananas?', 'केलों के अलावा उन्होंने क्या ख़रीदा?'], a: ['a pumpkin', 'कद्दू'], alt: ['pumpkin', 'kaddu', 'कद्दू'], d: [['potatoes', 'आलू'], ['a melon', 'तरबूज़']], cue: ['A big vegetable', 'एक बड़ी सब्ज़ी'] },
      { q: ['Why did they stop on the way home?', 'लौटते समय वे क्यों रुके?'], a: ['it started raining', 'बारिश शुरू हो गई'], alt: ['rain', 'raining', 'barish', 'बारिश'], d: [['the bus was late', 'बस देर से थी'], ['she was tired', 'वे थक गई थीं']], cue: ['Think of the weather', 'मौसम के बारे में सोचिए'] },
      { q: ['Where did they wait?', 'वे कहाँ रुके?'], a: ['at the tea stall', 'चाय की दुकान पर'], alt: ['tea', 'chai', 'चाय', 'tea stall'], d: [['at the temple', 'मंदिर में'], ['at the bus stop', 'बस स्टॉप पर']], cue: ['A place to drink something hot', 'कुछ गर्म पीने की जगह'] }] },
  { id: 'st2', text: ['Mr Joseph\'s neighbour Fatima called on Tuesday. Her daughter is getting married in March in Lucknow. She asked him to bring his old photo album.', 'मंगलवार को जोसफ़ जी की पड़ोसन फ़ातिमा का फ़ोन आया। उनकी बेटी की शादी मार्च में लखनऊ में है। उन्होंने जोसफ़ जी से अपना पुराना फ़ोटो एल्बम लाने को कहा।'],
    units: [{ q: ['Who called?', 'किसका फ़ोन आया?'], a: ['Fatima', 'फ़ातिमा'], alt: ['fatima', 'फ़ातिमा', 'neighbour'], d: [['Meena', 'मीना'], ['Lakshmi', 'लक्ष्मी']], cue: ['His neighbour', 'उनकी पड़ोसन'] },
      { q: ['Whose wedding is it?', 'किसकी शादी है?'], a: ['her daughter\'s', 'उनकी बेटी की'], alt: ['daughter', 'beti', 'बेटी'], d: [['her son\'s', 'उनके बेटे की'], ['her niece\'s', 'उनकी भतीजी की']], cue: ['A girl in her family', 'उनके परिवार की लड़की'] },
      { q: ['In which city?', 'किस शहर में?'], a: ['Lucknow', 'लखनऊ'], alt: ['lucknow', 'लखनऊ'], d: [['Jaipur', 'जयपुर'], ['Patna', 'पटना']], cue: ['A city in Uttar Pradesh', 'उत्तर प्रदेश का एक शहर'] },
      { q: ['What should he bring?', 'उन्हें क्या लाना है?'], a: ['his photo album', 'फ़ोटो एल्बम'], alt: ['album', 'photo', 'फ़ोटो', 'एल्बम'], d: [['sweets', 'मिठाई'], ['a gift', 'तोहफ़ा']], cue: ['Old pictures', 'पुरानी तस्वीरें'] }] }
];
const MESSAGES = [
  { id: 'ms1', text: ['Message from Sunita: "The doctor\'s appointment has moved to Thursday at 11 o\'clock. Please bring your old reports."', 'सुनीता का संदेश: "डॉक्टर से मिलने का समय गुरुवार 11 बजे हो गया है। अपनी पुरानी रिपोर्टें लेकर आइए।"'],
    units: [{ q: ['Who sent the message?', 'संदेश किसने भेजा?'], a: ['Sunita', 'सुनीता'], alt: ['sunita', 'सुनीता'], d: [['Meena', 'मीना'], ['Anita', 'अनीता']], cue: ['Her name starts like "Su…"', 'नाम "सु…" से शुरू होता है'] },
      { q: ['Which day is the appointment?', 'मिलने का दिन कौन-सा है?'], a: ['Thursday', 'गुरुवार'], alt: ['thursday', 'guruvar', 'गुरुवार', 'brihaspativar'], d: [['Monday', 'सोमवार'], ['Saturday', 'शनिवार']], cue: ['After Wednesday', 'बुधवार के बाद'] },
      { q: ['At what time?', 'किस समय?'], a: ['11 o\'clock', '11 बजे'], alt: ['11', 'eleven', 'gyarah', 'ग्यारह'], d: [['9 o\'clock', '9 बजे'], ['4 o\'clock', '4 बजे']], cue: ['In the late morning', 'देर सुबह'] },
      { q: ['What should you bring?', 'क्या लेकर जाना है?'], a: ['old reports', 'पुरानी रिपोर्टें'], alt: ['report', 'reports', 'रिपोर्ट'], d: [['medicines', 'दवाइयाँ'], ['an umbrella', 'छाता']], cue: ['Papers from earlier tests', 'पहले की जाँच के कागज़'] }] }
];
const SPACED_FACTS = [{ id: 'sf1', q: ['Where do your spectacles go?', 'आपका चश्मा कहाँ रखा जाता है?'], a: ['on the TV table', 'टीवी की मेज़ पर'], alt: ['tv', 'टीवी', 'table', 'मेज़'], pic: 'spectacles', d: [['in the kitchen', 'रसोई में'], ['in the almirah', 'अलमारी में']] },
  { id: 'sf2', q: ['When is the eye check-up?', 'आँखों की जाँच कब है?'], a: ['Friday morning', 'शुक्रवार सुबह'], alt: ['friday', 'shukravar', 'शुक्रवार'], pic: 'calendar', d: [['Monday evening', 'सोमवार शाम'], ['Sunday', 'रविवार']] }];
export const SPACED_INTERVALS_S = [15, 30, 60, 120, 300];   // prototype parameters, not prescribed clinical intervals

const STRAT = {
  names: ['Strategy: link the name to the job. For example, "Ravi rides to the market with vegetables."', 'तरीक़ा: नाम को काम से जोड़िए। जैसे, "रवि सब्ज़ी लेकर मंडी जाते हैं।"'],
  facename: ['Strategy: notice one thing about the face — glasses, hair, a smile — and link it to the name.', 'तरीक़ा: चेहरे की एक बात देखिए — चश्मा, बाल, मुस्कान — और उसे नाम से जोड़िए।'],
  places: ['Strategy: picture the object in its place, as clearly as a photo.', 'तरीक़ा: चीज़ को उसकी जगह पर, फ़ोटो की तरह साफ़, मन में देखिए।'],
  shopping: ['Strategy: group the items — vegetables together, fruit together.', 'तरीक़ा: चीज़ों को समूह में बाँटिए — सब्ज़ियाँ साथ, फल साथ।'],
  story: ['Strategy: picture the story like a short film: who, where, what happened.', 'तरीक़ा: कहानी को छोटी फ़िल्म की तरह सोचिए: कौन, कहाँ, क्या हुआ।'],
  message: ['Strategy: repeat the key parts aloud: who, which day, what time, what to bring.', 'तरीक़ा: मुख्य बातें ज़ोर से दोहराइए: कौन, कौन-सा दिन, क्या समय, क्या लाना है।']
};
const itemSteps = counts => counts.map((n, i) => ({ id: 'items-' + n, tier: i < 2 ? 'supported' : i < 4 ? 'standard' : 'advanced', items: n }));

/* ---------------- item builders ---------------- */
function buildItems(mode, n, rng) {
  if (mode === 'names' || mode === 'facename') {
    const ppl = rng.sample(PEOPLE, n), jobs = rng.sample(JOBS, n);
    return ppl.map((p, i) => {
      const seed = 1000 + PEOPLE.indexOf(p) * 37, fhtml = face(seed, { size: 120, label: T('Face of a person', 'एक व्यक्ति का चेहरा') });
      const others = rng.sample(PEOPLE.filter(x => x !== p), 2);
      const base = { id: 'face-' + p[0], studyHtml: fhtml, promptHtml: fhtml };
      if (mode === 'facename') return Object.assign(base, { show: L(p), prompt: T('What is this person\'s name?', 'इनका नाम क्या है?'), answers: p, reveal: L(p), cue: T('The name starts with "{x}"', 'नाम "{x}" से शुरू होता है', { x: L(p).slice(0, 2) }), firstSound: null,
        options: rng.shuffle([p, ...others]).map(x => ({ value: x[0], label: L(x), correct: x === p })) });
      const job = jobs[i]; const otherJobs = rng.sample(JOBS.filter(j => j !== job), 2);
      return Object.assign(base, { id: 'job-' + p[0], studyHtml: fhtml + art(job[1], { size: 72 }), show: T('{n} — the {j}', '{n} — {j}', { n: L(p), j: L(job[0]) }), prompt: T('What does {n} do?', '{n} क्या काम करते हैं?', { n: L(p) }),
        answers: job[0], reveal: L(job[0]), cue: L(job[2]), relearn: T('{n} is the {j}.', '{n} {j} हैं।', { n: L(p), j: L(job[0]) }),
        options: rng.shuffle([job, ...otherJobs]).map(x => ({ value: x[0][0], label: L(x[0]), html: art(x[1], { size: 48 }), correct: x === job })) });
    });
  }
  if (mode === 'places') {
    const objs = rng.sample(OBJECTS, n), pls = rng.sample(PLACES, n);
    return objs.map((o, i) => {
      const pl = pls[i], others = rng.sample(PLACES.filter(x => x !== pl), 2);
      return { id: 'place-' + o[0], studyHtml: art(o[0], { size: 96 }), promptHtml: art(o[0], { size: 96 }), show: T('The {o} are {p}.', '{o} {p} है।', { o: L(o[1]), p: L(pl[1]) }),
        prompt: T('Where are the {o}?', '{o} कहाँ है?', { o: L(o[1]) }), answers: pl[1], reveal: L(pl[1]), cue: T('It is in the {r}.', 'यह {r} में है।', { r: L(pl[2]) }),
        options: rng.shuffle([pl, ...others]).map(x => ({ value: x[0], label: L(x[1]), correct: x === pl })) };
    });
  }
  if (mode === 'shopping') {
    const list = rng.sample(SHOP, n);
    return list.map(it => {
      const others = rng.sample(SHOP.filter(x => !list.includes(x)), 2);
      return { id: 'shop-' + it[0], studyHtml: art(it[0], { size: 80 }), show: L(it[1]), group: it[2], prompt: T('Name one thing on the list from the {g} group.', 'सूची में से {g} वाली एक चीज़ बताइए।', { g: L(SHOP_GROUP[it[2]]) }),
        answers: it[1], reveal: L(it[1]), cue: T('It is a {g} item.', 'यह {g} में से है।', { g: L(SHOP_GROUP[it[2]]) }),
        options: rng.shuffle([it, ...others]).map(x => ({ value: x[0], label: L(x[1]), html: art(x[0], { size: 48 }), correct: x === it })) };
    });
  }
  if (mode === 'story' || mode === 'message') {
    const src = rng.pick(mode === 'story' ? STORIES : MESSAGES);
    return src.units.slice(0, n).map((u, i) => ({ id: src.id + '-u' + i, passage: L(src.text), prompt: L(u.q), answers: [...u.alt, ...u.a], reveal: L(u.a), cue: L(u.cue),
      options: rng.shuffle([u.a, ...u.d]).map(x => ({ value: x[0], label: L(x), correct: x === u.a })) }));
  }
  return [];
}

/* ---------------- the learning cycle (one block) ---------------- */
async function learningCycle(ctx, modeId, step) {
  if (ctx.part === 'retrieve') return coordinatedRetrieve(ctx, modeId);
  const method = await chooseMethod(ctx);
  /* coordinated sessions (spec §23): the learn part stores a seed so the later retrieve part rebuilds the same items */
  const seed = ctx.part === 'learn' ? Math.floor(ctx.rng.next() * 2147483647) : null;
  const items = buildItems(modeId, step.items, seed != null ? makeRng(seed) : ctx.rng);
  const results = [];
  /* 1. present */
  ctx.clock.setPhase('active');
  if (modeId === 'story' || modeId === 'message') {
    ctx.clearStage(); ctx.status(modeId === 'story' ? T('Listen to the story', 'कहानी सुनिए') : T('Read or listen to the message', 'संदेश पढ़िए या सुनिए'));
    ctx.stage.appendChild(h('p', { class: 'passage', text: items[0].passage })); ctx.say(items[0].passage);
    await ctx.wait(4000); await ctx.next(T('I have read it', 'मैंने पढ़ लिया'));
  } else {
    for (let i = 0; i < items.length; i++) {
      ctx.clearStage(); ctx.status(T('Remember this — {i} of {n}', 'यह याद रखिए — {i} / {n}', { i: i + 1, n: items.length }));
      ctx.stage.appendChild(h('div', { class: 'study' }, [h('div', { class: 'cuepic', html: items[i].studyHtml || '' }), h('p', { class: 'big', text: items[i].show })]));
      ctx.say(items[i].show); await ctx.wait(2500); await ctx.next(T('Next', 'आगे'));
    }
  }
  /* 2. strategy */
  ctx.clearStage(); ctx.stage.appendChild(h('p', { class: 'big tip', text: L(STRAT[modeId]) })); ctx.say(L(STRAT[modeId])); await ctx.next(T('OK', 'ठीक है'));
  /* 3–4. immediate retrieval with corrective learning */
  for (const it of items) results.push(Object.assign({ when: 'immediate' }, await ladder(ctx, it, { method, phase: 'scored', allowCues: false, label: 'immediate' })));
  if (ctx.part === 'learn') {
    const pk = store.k(store.currentId(), 'pendingRecall');
    store.set(pk, { mode: modeId, seed, n: step.items, learnedAt: Date.now(), localDate: localDateOf(Date.now()), method, sid: ctx.rec.sid });
    ctx.rec.event('learning_stored', { mode: modeId, items: step.items });
    ctx.clearStage(); ctx.stage.appendChild(h('p', { class: 'big', text: T('Well done. We will come back to these later today, after another activity.', 'बहुत बढ़िया। किसी दूसरी गतिविधि के बाद आज हम इन पर लौटेंगे।') })); await ctx.next(T('OK', 'ठीक है'));
    return results.map(r => ({ correct: r.level === 'independent', chance: 0, unusable: r.independentStatus === 'recognition_failed', excludeReason: r.independentStatus === 'recognition_failed' ? 'recognition_failed' : null, caregiver: r.source === 'caregiver' || undefined }));
  }
  /* 5. in-between activity */
  ctx.clearStage(); ctx.stage.appendChild(h('p', { class: 'big', text: T('Now a short picture activity. Then we will come back to what you learned.', 'अब एक छोटी चित्र गतिविधि। फिर हम सीखी हुई बातों पर लौटेंगे।') })); await ctx.next(T('Start', 'शुरू करें'));
  await filler(ctx, step.items <= 2 ? 30 : 45);
  /* 6–9. delayed retrieval: independent → semantic cue → recognition → re-present */
  ctx.clearStage(); ctx.stage.appendChild(h('p', { class: 'big', text: T('What do you remember from before?', 'पहले वाली बातें आपको क्या याद हैं?') })); await ctx.next(T('Start', 'शुरू करें'));
  for (const it of items) results.push(Object.assign({ when: 'delayed' }, await ladder(ctx, it, { method, phase: 'scored', allowCues: true, label: 'delayed' })));
  /* return per-item results to the difficulty engine: independent delayed recall drives level changes */
  return results.filter(r => r.when === 'delayed').map(r => ({ correct: r.level === 'independent', chance: 0, unusable: r.independentStatus === 'recognition_failed', excludeReason: r.independentStatus === 'recognition_failed' ? 'recognition_failed' : null, caregiver: r.source === 'caregiver' || undefined }));
}


/* delayed retrieval in a later block of the session (or later in the day). The actual interval is always recorded and
   classified, so incomparable intervals are never pooled as the same observation (spec §26). */
export const INTERVALS = [[30 * 60e3, 'within_session'], [4 * 3600e3, 'same_day_short'], [24 * 3600e3, 'same_day_long']];
export const intervalCategory = (ms, sameDay) => { for (const [lim, c] of INTERVALS) if (ms <= lim && (sameDay || c === 'within_session')) return c; return sameDay ? 'same_day_long' : 'next_day_or_later'; };
async function coordinatedRetrieve(ctx, modeId) {
  const pk = store.k(store.currentId(), 'pendingRecall'), pend = store.get(pk, null);
  if (!pend || pend.mode !== modeId) { ctx.clearStage(); ctx.stage.appendChild(h('p', { class: 'big', text: T('There is nothing waiting to be recalled right now.', 'अभी याद करने के लिए कुछ बाक़ी नहीं है।') })); ctx.rec.event('delayed_retrieval_skipped', { reason: 'nothing_pending' }); await ctx.next(T('OK', 'ठीक है')); return []; }
  const intervalMs = Date.now() - pend.learnedAt, sameDay = pend.localDate === localDateOf(Date.now()), cat = intervalCategory(intervalMs, sameDay);
  ctx.rec.event('delayed_retrieval_interval', { mode: modeId, intervalMs, intervalCategory: cat, learnedSid: pend.sid });
  const items = buildItems(modeId, pend.n, makeRng(pend.seed));
  ctx.clearStage(); ctx.stage.appendChild(h('p', { class: 'big', text: T('Earlier you learned some things. What do you remember?', 'पहले आपने कुछ बातें सीखी थीं। आपको क्या याद है?') })); await ctx.next(T('Start', 'शुरू करें'));
  const results = [];
  for (const it of items) results.push(Object.assign({ when: 'delayed' }, await ladder(ctx, it, { method: pend.method || await chooseMethod(ctx), phase: 'scored', allowCues: true, label: 'delayed_' + cat })));
  store.del(pk);
  return results.map(r => ({ correct: r.level === 'independent', chance: 0, intervalCategory: cat, unusable: r.independentStatus === 'recognition_failed', excludeReason: r.independentStatus === 'recognition_failed' ? 'recognition_failed' : null }));
}

/* ---------------- spaced retrieval (one block) ---------------- */
async function spacedRetrieval(ctx, step) {
  const method = await chooseMethod(ctx);
  const fact = ctx.rng.pick(SPACED_FACTS), intervals = SPACED_INTERVALS_S.slice(0, step.maxInterval);
  const teach = async () => { ctx.clearStage(); ctx.stage.appendChild(h('div', { class: 'study' }, [h('div', { class: 'cuepic', html: art(fact.pic, { size: 96 }) }), h('p', { class: 'big', text: L(fact.q) + ' — ' + L(fact.a) })])); ctx.say(L(fact.q) + ' ' + L(fact.a)); await ctx.next(T('I will remember', 'मैं याद रखूँगा')); };
  await teach();
  let k = 0, longest = 0, attempts = 0; const out = [];
  while (k < intervals.length && attempts < intervals.length + 4) {
    attempts++;
    ctx.clearStage(); ctx.stage.appendChild(h('p', { class: 'note', text: T('Next question in a little while. Meanwhile, some pictures.', 'अगला सवाल थोड़ी देर में। तब तक कुछ चित्र।') }));
    await filler(ctx, intervals[k]);
    const r = await ladder(ctx, { id: fact.id + '@' + intervals[k], prompt: L(fact.q), promptHtml: art(fact.pic, { size: 80 }), answers: [...fact.alt, ...fact.a], reveal: L(fact.a),
      options: ctx.rng.shuffle([fact.a, ...fact.d]).map(x => ({ value: x[0], label: L(x), correct: x === fact.a })) }, { method, phase: 'scored', allowCues: false, label: 'spaced_' + intervals[k] + 's' });
    const okk = r.level === 'independent'; out.push({ correct: okk, interval: intervals[k] });
    ctx.rec.event('spaced_probe', { intervalS: intervals[k], level: r.level });
    if (okk) { longest = intervals[k]; k++; } else { k = Math.max(0, k - 1); }      // step back one interval after a miss
  }
  ctx.rec.event('spaced_result', { longestSuccessfulIntervalS: longest, attempts });
  return out;
}

/* ---------------- prospective memory (one block) ---------------- */
async function prospective(ctx, step) {
  const targets = step.targets === 2 ? ['umbrella', 'bell'] : ['umbrella'];
  ctx.clearStage();
  const tnames = targets.map(t => t === 'umbrella' ? T('an umbrella', 'छाता') : T('a bell', 'घंटी')).join(T(' or ', ' या '));
  ctx.stage.appendChild(h('div', { class: 'study' }, [h('div', { class: 'cuepic', html: targets.map(t => art(t, { size: 88 })).join('') }), h('p', { class: 'big', text: T('In the next activity, whenever you see {t}, tap the "I remember!" button.', 'अगली गतिविधि में जब भी {t} दिखे, "मुझे याद है!" बटन छुएँ।', { t: tnames }) })]));
  ctx.say(T('Whenever you see {t}, tap I remember.', 'जब भी {t} दिखे, मुझे याद है बटन छुएँ।', { t: tnames }));
  await ctx.next(T('Start', 'शुरू करें'));
  let current = null, hits = 0, misses = 0, fa = 0, targetShown = 0, pressed = false;
  const onItem = pic => { if (current && targets.includes(current) && !pressed) misses++; current = pic; pressed = false; if (pic && targets.includes(pic)) targetShown++; };
  const extra = () => {
    const b = h('button', { type: 'button', class: 'btn remember', text: T('I remember!', 'मुझे याद है!'), 'data-tc': ctx.test && targets.includes(current) ? '1' : null,
      onClick: () => { if (pressed) return; pressed = true; if (targets.includes(current)) { hits++; ctx.feedback('good', T('Yes — well remembered.', 'हाँ — याद रहा।')); } else { fa++; ctx.feedback('', T('Not this time — keep watching.', 'इस बार नहीं — देखते रहिए।')); } b.disabled = true; } });
    const wrap = h('div', { class: 'pmrow' }, [b]); if (step.reminder) wrap.appendChild(h('p', { class: 'note', text: T('Remember: {t}', 'याद रखें: {t}', { t: tnames }) })); return wrap;
  };
  /* make sure targets appear: patch the picture stream so a target comes about every 4th item */
  const origPick = ctx.rng.sample; let count = 0;
  ctx.rng.sample = (arr, n) => { const s = origPick(arr, n); count++; if (count % 4 === 0) { const t = targets[(count / 4) % targets.length | 0] || targets[0]; const j = s.indexOf(t); if (j > 0) s[j] = s[0]; s[0] = t; } return s; };
  try { await filler(ctx, step.seconds, { onItem, extraButton: extra }); } finally { ctx.rng.sample = origPick; }
  if (current && targets.includes(current) && !pressed) misses++;
  const res = { hits, misses, falseAlarms: fa, targetsShown: targetShown };
  ctx.rec.trial('scored', { stimulusId: 'pm-' + targets.join('+'), responseCategory: 'prospective_summary', correct: targetShown ? hits / targetShown >= 0.5 : null, prospective: res });
  return [{ correct: targetShown ? hits >= targetShown * 0.8 && fa <= 1 : null }];
}

/* ---------------- game ---------------- */
function listMode(id, name, counts, extra) {
  return Object.assign({ id, name, steps: itemSteps(counts), blocks: 2, chance: 0, minTrials: 2, guidedTrials: 1, check: { n: 2, pass: 1 }, algorithmVersion: 'remember-2.0',
    runBlock: (ctx, step) => learningCycle(ctx, id, step) }, extra || {});
}
const game = {
  id: 'm2', name: ['Remember It', 'याद रखिए'], domain: ['Everyday memory', 'रोज़ की याददाश्त'], minutes: 8,
  art: () => art('notebook', { size: 96 }),
  modes: [
    listMode('names', ['Names and jobs', 'नाम और काम'], [2, 3, 4, 5, 6]),
    listMode('places', ['Things in places', 'चीज़ें कहाँ रखीं'], [2, 3, 4, 5, 6]),
    listMode('shopping', ['Shopping list', 'ख़रीदारी की सूची'], [3, 4, 5, 6, 8]),
    listMode('facename', ['Face and name', 'चेहरा और नाम'], [2, 3, 4, 5, 6]),
    listMode('story', ['Short story', 'छोटी कहानी'], [2, 3, 4]),
    listMode('message', ['Everyday message', 'रोज़ का संदेश'], [2, 3, 4]),
    { id: 'spaced', name: ['Spaced recall', 'अंतराल पर याद'], steps: [{ id: 'up-to-60s', tier: 'supported', maxInterval: 3 }, { id: 'up-to-2min', tier: 'standard', maxInterval: 4 }, { id: 'up-to-5min', tier: 'advanced', maxInterval: 5 }],
      blocks: 1, fixedLevel: true, chance: 0, minTrials: 2, guidedTrials: 1, check: { n: 2, pass: 1 }, algorithmVersion: 'spaced-1.0', runBlock: (ctx, step) => spacedRetrieval(ctx, step) },
    { id: 'prospective', name: ['Remember to do it', 'करना याद रखें'], steps: [{ id: 'one-target-reminder', tier: 'supported', targets: 1, reminder: true, seconds: 60 }, { id: 'one-target', tier: 'standard', targets: 1, reminder: false, seconds: 75 }, { id: 'two-targets', tier: 'advanced', targets: 2, reminder: false, seconds: 90 }],
      blocks: 2, chance: 0, minTrials: 1, guidedTrials: 1, check: { n: 2, pass: 1 }, algorithmVersion: 'prospective-1.0', runBlock: (ctx, step) => prospective(ctx, step) }
  ],
  intro(mode) {
    const lines = mode.id === 'spaced' ? [T('You will learn one useful fact.', 'आप एक ज़रूरी बात सीखेंगे।'), T('Between short picture activities, you will be asked about it again, a little later each time.', 'छोटी चित्र गतिविधियों के बीच, हर बार थोड़ी देर बाद, वही बात फिर पूछी जाएगी।')]
      : mode.id === 'prospective' ? [T('You will be given something to remember to do later.', 'आपको बाद में कुछ करना याद रखना है।'), T('While you do a picture activity, watch for the special picture.', 'चित्र गतिविधि के दौरान ख़ास चित्र पर नज़र रखिए।')]
      : [T('You will see a few things to remember.', 'आप याद रखने के लिए कुछ चीज़ें देखेंगे।'), T('We will learn a simple way to remember them.', 'हम उन्हें याद रखने का एक आसान तरीक़ा सीखेंगे।'), T('Then you will be asked about them now, and again a little later. Hints are given if needed.', 'फिर अभी और थोड़ी देर बाद उनके बारे में पूछा जाएगा। ज़रूरत हो तो संकेत मिलेंगे।')];
    return { lines, say: lines.join(' ') };
  },
  async demo(ctx, mode) {
    ctx.stage.appendChild(h('div', { class: 'study' }, [h('div', { class: 'cuepic', html: art('key', { size: 88 }) }), h('p', { class: 'big', text: T('Example: "The keys are on the TV table."', 'उदाहरण: "चाबी टीवी की मेज़ पर है।"') })]));
    await ctx.say(T('Example. The keys are on the TV table. Picture the keys there.', 'उदाहरण। चाबी टीवी की मेज़ पर है। चाबी को वहाँ रखी हुई सोचिए।'));
    await ctx.wait(2500);
    ctx.stage.appendChild(h('p', { class: 'big', text: T('Later we ask: "Where are the keys?" You answer: "On the TV table."', 'बाद में पूछेंगे: "चाबी कहाँ है?" आप कहेंगे: "टीवी की मेज़ पर।"') }));
    await ctx.say(T('Later we ask, where are the keys? You answer, on the TV table. If you are not sure, you will get a hint.', 'बाद में पूछेंगे, चाबी कहाँ है? आप कहेंगे, टीवी की मेज़ पर। पक्का न हो तो संकेत मिलेगा।'));
    await ctx.wait(1500);
  },
  /* guided practice and comprehension: one short item with immediate recognition */
  async trial(ctx, mode, step, { phase, guided }) {
    const item = { o: ctx.rng.pick(OBJECTS), p: ctx.rng.pick(PLACES) };
    ctx.stage.appendChild(h('div', { class: 'study' }, [h('div', { class: 'cuepic', html: art(item.o[0], { size: 80 }) }), h('p', { class: 'big', text: T('The {o} are {p}.', '{o} {p} है।', { o: L(item.o[1]), p: L(item.p[1]) }) })]));
    await ctx.wait(guided ? 2500 : 2000); await ctx.next(T('Next', 'आगे'));
    ctx.clearStage(); ctx.status(T('Where are the {o}?', '{o} कहाँ है?', { o: L(item.o[1]) }));
    if (guided) ctx.stage.appendChild(h('p', { class: 'hint', text: T('Hint: you just saw it.', 'संकेत: आपने अभी देखा।') }));
    const others = ctx.rng.sample(PLACES.filter(x => x !== item.p), 2);
    const opts = ctx.rng.shuffle([item.p, ...others]).map(x => ({ value: x[0], label: L(x[1]), correct: x === item.p }));
    const r = await ctx.choose(opts, { layout: 'col' }); ctx.mark(r, opts);
    ctx.feedback(r.correct ? 'good' : 'bad', r.correct ? T('Yes.', 'हाँ।') : T('It was {p}.', 'यह {p} था।', { p: L(item.p[1]) }));
    ctx.rec.trial(phase, { stimulusId: 'practice-place', correct: r.correct, rtMs: r.rtMs, responseCategory: 'recognition' });
    await ctx.wait(1000);
    return { correct: r.correct };
  },
  summarize(trials, mode) {
    const of = w => trials.filter(t => t.retrieval === w);
    const imm = of('immediate'), del = of('delayed');
    const cnt = (a, lv) => a.filter(t => t.retrievalLevel === lv).length;
    const clin = {};
    if (mode.id === 'spaced') {
      const pr = trials.filter(t => /^spaced_/.test(t.retrieval || ''));
      const okInts = pr.filter(t => t.retrievalLevel === 'independent').map(t => +t.retrieval.replace(/\D/g, ''));
      clin.longestSuccessfulIntervalS = okInts.length ? sc.ok(Math.max(...okInts)) : sc.missing('no interval was recalled independently');
      clin.probes = sc.ok(pr.length); clin.independentProbes = sc.ok(okInts.length);
      return { clinician: clin, patient: [okInts.length ? T('You remembered the fact after {s} seconds.', 'आपको {s} सेकंड बाद भी बात याद रही।', { s: Math.max(...okInts) }) : T('We practised remembering one fact. Repeating it is how it sticks.', 'हमने एक बात याद रखने का अभ्यास किया। दोहराने से ही बात पक्की होती है।')] };
    }
    if (mode.id === 'prospective') {
      const pm = trials.map(t => t.prospective).filter(Boolean);
      const s = pm.reduce((a, x) => ({ hits: a.hits + x.hits, misses: a.misses + x.misses, falseAlarms: a.falseAlarms + x.falseAlarms, targetsShown: a.targetsShown + x.targetsShown }), { hits: 0, misses: 0, falseAlarms: 0, targetsShown: 0 });
      Object.keys(s).forEach(kk => { clin[kk] = sc.ok(s[kk]); });
      return { clinician: clin, patient: [T('You remembered to tap {a} times out of {b}.', 'आपने {b} में से {a} बार याद रखकर बटन छुआ।', { a: s.hits, b: s.targetsShown })] };
    }
    const items = new Set(trials.map(t => t.stimulusId)).size;
    clin.itemsPresented = sc.ok(items);
    clin.immediateIndependent = imm.length ? sc.ok(cnt(imm, 'independent')) : sc.notApplicable('no immediate retrieval');
    clin.delayedIndependent = del.length ? sc.ok(cnt(del, 'independent')) : sc.missing('delayed retrieval not reached');
    clin.delayedCued = del.length ? sc.ok(cnt(del, 'semantic_cue') + cnt(del, 'first_sound')) : sc.missing('delayed retrieval not reached');
    clin.delayedRecognition = del.length ? sc.ok(cnt(del, 'recognition')) : sc.missing('delayed retrieval not reached');
    clin.notRetrieved = sc.ok(cnt(del, 'not_retrieved'));
    clin.learningAttempts = sc.ok(imm.length + del.length);
    clin.selfReportedAnswers = sc.ok(trials.filter(t => t.answerSource === 'self_report').length);
    clin.caregiverScoredAnswers = sc.ok(trials.filter(t => t.answerSource === 'caregiver').length);
    clin.speechRecognitionFailures = sc.ok(trials.filter(t => t.independentStatus === 'recognition_failed').length);
    clin.intrusions = sc.notApplicable('free-response content is not stored, so intrusions cannot be classified in this version');
    const dI = cnt(del, 'independent'), dHelp = cnt(del, 'semantic_cue') + cnt(del, 'first_sound') + cnt(del, 'recognition');
    const patient = [T('You remembered {a} of {b} things on your own.', 'आपको {b} में से {a} बातें अपने आप याद रहीं।', { a: dI, b: del.length || items })];
    if (dHelp) patient.push(T('With a hint, you remembered {a} more.', 'संकेत से {a} और याद आईं।', { a: dHelp }));
    if (del.length - dI - dHelp > 0) patient.push(T('We went over the others together.', 'बाक़ी हमने साथ में दोहराईं।'));
    return { clinician: clin, patient };
  }
};
export default game;
