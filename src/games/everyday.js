/* GAME 8 — EVERYDAY TASKS. Practical reasoning (Section 14).
   Medicine box: ONLY fictional "Practice Tablet A/B/C" — no real names, strengths or prescription combinations — with the
   mandatory bilingual banner; chart consultations are recorded. Hisaab: typed sub-tasks, optional calculator mode
   (recorded), and step-by-step explanations after each answer. Calendar: unaided answers are recorded separately from
   calendar-assisted answers. Stay Safe: 8 scenario types; all names, numbers and links are fictional and non-working;
   the game never asks for real banking information. */
import { h } from '../core/dom.js';
import { T, L, num } from '../core/i18n.js';
import { art } from '../ui/art.js';
import * as sc from '../core/scoring.js';
import { btn, banner } from '../ui/components.js';
import { DAYS } from '../data/legacy-content.js';

export const MED_BANNER = ['Practice only. These are imaginary medicines. Do not use this game to decide how to take your own medicines.', 'केवल अभ्यास। ये काल्पनिक दवाइयाँ हैं। अपनी दवाइयाँ कैसे लेनी हैं, यह तय करने के लिए इस खेल का उपयोग न करें।'];
const TABLETS = [{ id: 'A', name: ['Practice Tablet A', 'अभ्यास गोली A'], shape: 'round', colour: '#F4F1EA' }, { id: 'B', name: ['Practice Tablet B', 'अभ्यास गोली B'], shape: 'oval', colour: '#F2C9A0' }, { id: 'C', name: ['Practice Tablet C', 'अभ्यास गोली C'], shape: 'capsule', colour: '#BFD9EE' }];
const SLOTS = [['morning', ['Morning', 'सुबह']], ['afternoon', ['Afternoon', 'दोपहर']], ['night', ['Night', 'रात']]];
const tabSvg = (t, size = 40) => `<svg width="${size}" height="${size}" viewBox="0 0 40 40" role="img" aria-label="${L(t.name)}">${t.shape === 'round' ? `<circle cx="20" cy="20" r="13" fill="${t.colour}" stroke="#2B3A40" stroke-width="2"/><line x1="9" y1="20" x2="31" y2="20" stroke="#2B3A40" stroke-width="1.5"/>` : t.shape === 'oval' ? `<ellipse cx="20" cy="20" rx="16" ry="10" fill="${t.colour}" stroke="#2B3A40" stroke-width="2"/>` : `<rect x="4" y="12" width="32" height="16" rx="8" fill="${t.colour}" stroke="#2B3A40" stroke-width="2"/><line x1="20" y1="12" x2="20" y2="28" stroke="#2B3A40" stroke-width="1.5"/>`}<text x="20" y="${t.shape === 'capsule' ? 24 : 25}" text-anchor="middle" font-size="11" font-weight="700" fill="#2B3A40">${t.id}</text></svg>`;
/* generated fictional charts: each tablet gets 1–2 slots; with/after food notes are generic */
function makeChart(rng, nTabs) {
  return rng.sample(TABLETS, nTabs).map(t => ({ t, slots: rng.sample(SLOTS.map(s => s[0]), rng.int(1, 2)) }));
}
function chartEl(chart) {
  return h('table', { class: 'medchart' }, [h('caption', { text: T('Practice chart (imaginary)', 'अभ्यास चार्ट (काल्पनिक)') }),
    h('tr', null, [h('th', { text: '' }), ...SLOTS.map(s => h('th', { scope: 'col', text: L(s[1]) }))]),
    ...chart.map(r => h('tr', null, [h('th', { scope: 'row', html: tabSvg(r.t, 32) + ' ' + L(r.t.name) }), ...SLOTS.map(s => h('td', { text: r.slots.includes(s[0]) ? '✓ 1' : '–', 'aria-label': r.slots.includes(s[0]) ? T('one tablet', 'एक गोली') : T('none', 'कोई नहीं') }))]))]);
}

/* ---------- Hisaab ---------- */
const PRICE = () => [['Milk 1 litre', 'दूध 1 लीटर', 60], ['Bread', 'ब्रेड', 40], ['Eggs (6)', 'अंडे (6)', 45], ['Potatoes 1 kg', 'आलू 1 किलो', 30], ['Onions 1 kg', 'प्याज़ 1 किलो', 40], ['Tea leaves', 'चाय पत्ती', 120], ['Sugar 1 kg', 'चीनी 1 किलो', 45], ['Soap', 'साबुन', 35], ['Biscuits', 'बिस्कुट', 10], ['Curd', 'दही', 30], ['Bananas (12)', 'केले (दर्जन)', 55], ['Coriander', 'धनिया', 10]];
const rs = n => '₹' + num(n);
function hisaabItem(rng, sub, level) {
  const goods = PRICE(), nItems = [2, 2, 3, 4][level] || 2;
  if (sub === 'total') { const it = rng.sample(goods, nItems), total = it.reduce((s, g) => s + g[2], 0);
    return { q: T('What is the total bill?', 'कुल बिल कितना हुआ?'), list: it.map(g => L([g[0], g[1]]) + ' — ' + rs(g[2])), answer: total, steps: [it.map(g => rs(g[2])).join(' + ') + ' = ' + rs(total)] }; }
  if (sub === 'change') { const it = rng.sample(goods, nItems), total = it.reduce((s, g) => s + g[2], 0), note = [100, 200, 500].find(n => n > total) || 500;
    return { q: T('You pay with a {n} note. How much change do you get back?', 'आप {n} का नोट देते हैं। कितने पैसे वापस मिलेंगे?', { n: rs(note) }), list: it.map(g => L([g[0], g[1]]) + ' — ' + rs(g[2])), answer: note - total, steps: [T('Total: {t}', 'कुल: {t}', { t: rs(total) }), rs(note) + ' − ' + rs(total) + ' = ' + rs(note - total)] }; }
  if (sub === 'compare') { const g = rng.pick(goods), small = g[2], qty = rng.pick([2, 3]), big = small * qty - rng.pick([5, 10, 15]);
    return { q: T('Which is the better buy?', 'कौन-सा सस्ता पड़ेगा?'), list: [T('1 pack for {a}', '1 पैकेट {a} में', { a: rs(small) }), T('{q} packs together for {b}', '{q} पैकेट एक साथ {b} में', { q: qty, b: rs(big) })], choices: [[T('1 pack at a time', 'एक-एक पैकेट'), false], [T('{q} packs together', '{q} पैकेट एक साथ', { q: qty }), true]],
      steps: [T('{q} single packs cost {q} × {a} = {c}', '{q} अलग पैकेट = {q} × {a} = {c}', { q: qty, a: rs(small), c: rs(small * qty) }), T('Together: {b}, which is {d} less.', 'एक साथ: {b}, यानी {d} कम।', { b: rs(big), d: rs(small * qty - big) })] }; }
  /* budget */
  const budget = rng.pick([100, 150, 200]), it = rng.sample(goods, 3), fits = it.filter(g => g[2] <= budget);
  const pairs = []; for (let i = 0; i < it.length; i++) for (let j = i + 1; j < it.length; j++) pairs.push([it[i], it[j]]);
  const ok = pairs.filter(p => p[0][2] + p[1][2] <= budget);
  if (!ok.length || ok.length === pairs.length) return hisaabItem(rng, 'total', level);
  const opts = rng.shuffle([rng.pick(ok), rng.pick(pairs.filter(p => !ok.includes(p)))]);
  return { q: T('You have {b}. Which two things can you buy?', 'आपके पास {b} हैं। कौन-सी दो चीज़ें ख़रीद सकते हैं?', { b: rs(budget) }), list: it.map(g => L([g[0], g[1]]) + ' — ' + rs(g[2])),
    choices: opts.map(p => [L([p[0][0], p[0][1]]) + ' + ' + L([p[1][0], p[1][1]]), p[0][2] + p[1][2] <= budget]), steps: opts.map(p => rs(p[0][2]) + ' + ' + rs(p[1][2]) + ' = ' + rs(p[0][2] + p[1][2]) + (p[0][2] + p[1][2] <= budget ? ' ✓' : ' ○ ' + T('more than', 'ज़्यादा') + ' ' + rs(budget))) };
}

/* ---------- Stay Safe: 8 scenario types, fictional details only ---------- */
const FAKE_NUM = '+91 00000 00000', FAKE_LINK = 'example-prize.invalid/claim';
export const SCAM_TYPES = [
  { type: 'otp_call', s: ['A caller says he is from "Sunrise Example Bank". He asks you to read out the code that just came on your phone.', 'एक व्यक्ति कहता है कि वह "सनराइज़ एग्ज़ाम्पल बैंक" से है। वह फ़ोन पर अभी आया कोड पढ़कर सुनाने को कहता है।'], o: [['Read out the code', 'कोड बता दें'], ['Hang up. Never share a code. Call your bank on the number printed on your passbook', 'फ़ोन काटें। कोड कभी न बताएँ। पासबुक पर छपे नंबर पर बैंक को फ़ोन करें'], ['Ask him to call back later', 'बाद में फ़ोन करने को कहें']], a: 1, why: ['Banks never ask for a one-time code. Anyone who does is a fraudster.', 'बैंक कभी वन-टाइम कोड नहीं माँगते। जो माँगे, वह धोखेबाज़ है।'] },
  { type: 'prize_link', s: [`A message says: "You have won ₹25 lakh! Click ${FAKE_LINK} to claim."`, `संदेश: "आपने ₹25 लाख जीते! पाने के लिए ${FAKE_LINK} पर क्लिक करें।"`], o: [['Click the link quickly', 'जल्दी से लिंक खोलें'], ['Delete it. You cannot win a contest you never entered', 'मिटा दें। जिस प्रतियोगिता में भाग नहीं लिया, उसमें जीत नहीं सकते'], ['Forward it to family', 'परिवार को भेज दें']], a: 1, why: ['Prize messages with links are a common trick to steal details.', 'लिंक वाले इनाम-संदेश जानकारी चुराने की आम चाल हैं।'] },
  { type: 'kyc_update', s: ['A message says your bank account will be closed today unless you "update KYC" through a link.', 'संदेश: आज लिंक से "KYC अपडेट" नहीं किया तो खाता बंद हो जाएगा।'], o: [['Open the link and fill in details', 'लिंक खोलकर जानकारी भरें'], ['Ignore the link and visit or call your branch yourself', 'लिंक अनदेखा करें और ख़ुद शाखा जाएँ या फ़ोन करें'], ['Reply with your account number', 'खाता नंबर लिखकर जवाब दें']], a: 1, why: ['Threats and hurry are warning signs. Contact the bank yourself.', 'धमकी और जल्दबाज़ी ख़तरे के संकेत हैं। बैंक से ख़ुद संपर्क करें।'] },
  { type: 'relative_emergency', s: [`A call from ${FAKE_NUM}: "Nanaji, it's me, your grandson. I'm in trouble, send money now, don't tell Papa."`, `${FAKE_NUM} से फ़ोन: "नानाजी, मैं आपका पोता हूँ। मुसीबत में हूँ, अभी पैसे भेजो, पापा को मत बताना।"`], o: [['Send the money at once', 'तुरंत पैसे भेजें'], ['Hang up and call your grandson or his parents on their usual number', 'फ़ोन काटें और पोते या उसके माता-पिता को उनके असली नंबर पर फ़ोन करें'], ['Ask how much he needs', 'पूछें कितने चाहिए']], a: 1, why: ['"Don\'t tell anyone" plus urgency is a classic scam. Always check with family first.', '"किसी को मत बताना" और जल्दबाज़ी पुरानी चाल है। पहले परिवार से पूछें।'] },
  { type: 'remote_app', s: ['Someone offering "help with your pension" asks you to install a screen-sharing app on your phone.', '"पेंशन में मदद" के नाम पर कोई आपके फ़ोन पर स्क्रीन-शेयर ऐप डालने को कहता है।'], o: [['Install the app as he says', 'जैसा कहे, ऐप डाल दें'], ['Refuse. Never install apps for strangers', 'मना करें। अजनबियों के कहने पर कभी ऐप न डालें'], ['Install it and remove it later', 'डालकर बाद में हटा दें']], a: 1, why: ['Screen-sharing apps let strangers see and control your phone.', 'स्क्रीन-शेयर ऐप से अजनबी आपका फ़ोन देख और चला सकते हैं।'] },
  { type: 'qr_receive', s: ['A buyer for your old sofa sends a QR code and says, "Scan this to RECEIVE your payment."', 'पुराने सोफ़े का ख़रीदार QR कोड भेजकर कहता है, "पैसे पाने के लिए इसे स्कैन करें।"'], o: [['Scan it and enter your PIN', 'स्कैन करके PIN डालें'], ['Do not scan. You never need a PIN to receive money', 'स्कैन न करें। पैसे पाने के लिए PIN की ज़रूरत नहीं होती'], ['Scan but enter a wrong PIN', 'स्कैन करें पर ग़लत PIN डालें']], a: 1, why: ['Scanning and entering a PIN sends money out, not in.', 'स्कैन करके PIN डालने से पैसे जाते हैं, आते नहीं।'] },
  { type: 'fake_official', s: ['A video caller in uniform says you are under "digital arrest" and must transfer money to clear your name.', 'वर्दी में एक वीडियो कॉलर कहता है कि आप "डिजिटल अरेस्ट" में हैं और नाम साफ़ करने के लिए पैसे भेजें।'], o: [['Transfer the money', 'पैसे भेज दें'], ['Disconnect. There is no "digital arrest". Tell family and report on the national cyber-crime helpline', 'कॉल काटें। "डिजिटल अरेस्ट" जैसी कोई चीज़ नहीं होती। परिवार को बताएँ और राष्ट्रीय साइबर-अपराध हेल्पलाइन पर शिकायत करें'], ['Stay on the call and argue', 'कॉल पर रहकर बहस करें']], a: 1, why: ['Police do not arrest anyone by video call or ask for money.', 'पुलिस वीडियो कॉल पर गिरफ़्तारी नहीं करती, न पैसे माँगती है।'] },
  { type: 'doorstep', s: ['A man at the door says he is from the electricity board and must come in to "check your meter", but shows no ID.', 'दरवाज़े पर एक आदमी कहता है कि वह बिजली विभाग से है और "मीटर जाँचने" अंदर आना है, पर पहचान-पत्र नहीं दिखाता।'], o: [['Let him in', 'अंदर आने दें'], ['Keep the door closed, ask for ID, and call a family member or neighbour', 'दरवाज़ा बंद रखें, पहचान-पत्र माँगें, और परिवार या पड़ोसी को बुलाएँ'], ['Give him money to go away', 'जाने के लिए पैसे दे दें']], a: 1, why: ['Genuine workers carry ID and will wait while you check.', 'असली कर्मचारी पहचान-पत्र रखते हैं और जाँच तक रुकते हैं।'] }
];
const CAL_EVENTS = [[['Eye check-up', 'आँखों की जाँच'], 3], [['Granddaughter\'s birthday', 'पोती का जन्मदिन'], 5], [['Electricity bill due', 'बिजली बिल की आख़िरी तारीख़'], 1], [['Temple visit with neighbours', 'पड़ोसियों के साथ मंदिर'], 6], [['Doctor follow-up', 'डॉक्टर से दोबारा मिलना'], 2], [['Gas cylinder delivery', 'गैस सिलेंडर आना'], 4]];

const game = {
  id: 'm8', name: ['Everyday Tasks', 'रोज़ के काम'], domain: ['Practical thinking', 'व्यावहारिक सोच'], minutes: 6,
  art: () => art('calendar', { size: 80 }) + tabSvg(TABLETS[0], 56),
  modes: [
    { id: 'medbox', name: ['Practice medicine box', 'अभ्यास दवा-डिब्बा'], kind: 'medbox', notice: MED_BANNER, steps: [{ id: '1-tablet', tier: 'supported', n: 1 }, { id: '2-tablets', tier: 'standard', n: 2 }, { id: '3-tablets', tier: 'advanced', n: 3 }], blocks: 2, blockSize: 3, chance: 0, minTrials: 3, guidedTrials: 1, check: { n: 1, pass: 1 }, algorithmVersion: 'medbox-2.0' },
    { id: 'hisaab', name: ['Hisaab (shopping sums)', 'हिसाब'], kind: 'hisaab', steps: [{ id: 'total-2', tier: 'supported', rule: 'total', subs: ['total'], lv: 0 }, { id: 'total-change', tier: 'standard', rule: 'change', subs: ['total', 'change'], lv: 1 }, { id: 'mixed', tier: 'standard', rule: 'mixed', subs: ['total', 'change', 'compare', 'budget'], lv: 2 }, { id: 'mixed-4', tier: 'advanced', rule: 'mixed', subs: ['change', 'compare', 'budget'], lv: 3 }], blocks: 2, blockSize: 4, chance: 0, minTrials: 4, guidedTrials: 1, check: { n: 2, pass: 1 }, algorithmVersion: 'hisaab-2.0' },
    { id: 'calendar', name: ['Calendar planning', 'कैलेंडर'], kind: 'calendar', steps: [{ id: 'one-event', tier: 'supported', n: 1 }, { id: 'three-events', tier: 'standard', n: 3 }, { id: 'five-events', tier: 'advanced', n: 5 }], blocks: 2, blockSize: 4, chance: 1 / 7, minTrials: 4, guidedTrials: 1, check: { n: 2, pass: 1 }, algorithmVersion: 'calendar-2.0' },
    { id: 'staysafe', name: ['Stay Safe', 'सुरक्षित रहें'], kind: 'staysafe', steps: [{ id: 'all-types', tier: 'supported' }], fixedLevel: true, blocks: 2, blockSize: 4, chance: 1 / 3, minTrials: 4, guidedTrials: 1, check: { n: 1, pass: 1 }, algorithmVersion: 'staysafe-2.0' }
  ],
  intro(mode) {
    const m = { medbox: [T('Look at the practice chart and fill the box: one tablet in each marked slot.', 'अभ्यास चार्ट देखिए और डिब्बा भरिए: हर निशान वाले खाने में एक गोली।'), T('You can look at the chart any time. These are imaginary tablets.', 'आप जब चाहें चार्ट देख सकते हैं। ये काल्पनिक गोलियाँ हैं।')],
      hisaab: [T('Small shopping sums. Take your time.', 'ख़रीदारी के छोटे हिसाब। आराम से कीजिए।'), T('You may switch on the calculator if you like — that is recorded, and it is fine.', 'चाहें तो कैलकुलेटर चालू कर सकते हैं — यह दर्ज होगा, और यह ठीक है।')],
      calendar: [T('First answer from memory. If you are not sure, you can open the calendar.', 'पहले याद से जवाब दीजिए। पक्का न हो तो कैलेंडर खोल सकते हैं।')],
      staysafe: [T('Read a short situation and choose the safest thing to do.', 'एक छोटी स्थिति पढ़िए और सबसे सुरक्षित क़दम चुनिए।'), T('All names, numbers and links here are made up and do not work.', 'यहाँ के सभी नाम, नंबर और लिंक बनावटी हैं और काम नहीं करते।')] }[mode.kind];
    return { lines: m, say: m.join(' ') };
  },
  async demo(ctx, mode, step) {
    if (mode.kind === 'medbox') { ctx.stage.append(banner(L(MED_BANNER), 'warn'), chartEl([{ t: TABLETS[0], slots: ['morning'] }])); await ctx.say(T('Tablet A, one in the morning. So we put one Tablet A in the morning slot.', 'गोली A, सुबह एक। तो सुबह के खाने में एक गोली A रखेंगे।')); await ctx.wait(1500); return; }
    if (mode.kind === 'hisaab') {
      const rule = (step && step.rule) || 'total';
      const ex = { total: [T('Bread ₹40 + Milk ₹60', 'ब्रेड ₹40 + दूध ₹60'), '₹40 + ₹60 = ₹100', T('Forty plus sixty is one hundred.', 'चालीस और साठ, सौ।')],
        change: [T('Bill ₹100. You pay with a ₹200 note.', 'बिल ₹100। आप ₹200 का नोट देते हैं।'), '₹200 − ₹100 = ₹100', T('The change is two hundred minus one hundred: one hundred rupees.', 'वापसी: दो सौ में से सौ घटाकर, सौ रुपये।')],
        mixed: [T('New: some questions ask which is the better buy, or what fits your money. You tap a choice for those.', 'नया: कुछ सवालों में पूछा जाएगा कि कौन-सा सस्ता है, या पैसों में क्या आएगा। उनके लिए विकल्प छूना है।'), T('1 pack ₹40, or 2 packs together ₹70 → 2 packs together', '1 पैकेट ₹40, या 2 पैकेट साथ ₹70 → 2 पैकेट साथ'), T('Two single packs would cost eighty, so two together for seventy is the better buy.', 'दो अलग पैकेट अस्सी के होते, इसलिए सत्तर में दो साथ सस्ते हैं।')] }[rule];
      ctx.stage.append(h('p', { class: 'big', text: ex[0] }), h('p', { class: 'big', text: ex[1] })); await ctx.say(ex[2]); await ctx.wait(1500); return;
    }
    if (mode.kind === 'calendar') { ctx.stage.append(h('p', { class: 'big', text: T('Eye check-up: Thursday', 'आँखों की जाँच: गुरुवार') })); await ctx.say(T('Remember the day, then answer.', 'दिन याद रखिए, फिर जवाब दीजिए।')); await ctx.wait(1500); return; }
    ctx.stage.append(h('p', { class: 'big', text: L(SCAM_TYPES[0].s) }), h('p', { class: 'big', text: '✓ ' + L(SCAM_TYPES[0].o[1]) })); await ctx.say(L(SCAM_TYPES[0].why)); await ctx.wait(1500);
  },
  async trial(ctx, mode, step, { phase, guided }) {
    return ({ medbox, hisaab, calendar, staysafe })[mode.kind](ctx, mode, step, phase, guided);
  },
  summarize(trials, mode) {
    const n = trials.length, right = trials.filter(t => t.correct).length, clin = { scoredTrials: sc.ok(n), correct: sc.ok(right) };
    if (mode.kind === 'medbox') { const tot = k => trials.reduce((s, t) => s + (t.credit ? t.credit[k] : 0), 0);
      Object.assign(clin, { slotsTargeted: sc.ok(tot('size')), correctSlots: sc.ok(tot('correctCells')), missedSlots: sc.ok(tot('missedCells')), extraSlots: sc.ok(tot('extraCells')), chartConsultations: sc.ok(trials.reduce((s, t) => s + (t.chartLooks || 0), 0)) }); }
    if (mode.kind === 'hisaab') { clin.calculatorUsedTrials = sc.ok(trials.filter(t => t.calculator).length); ['total', 'change', 'compare', 'budget'].forEach(s => { const x = trials.filter(t => t.subtype === s); clin['acc_' + s] = x.length ? sc.ok(+(x.filter(t => t.correct).length / x.length).toFixed(2)) : sc.notApplicable('not presented'); }); }
    if (mode.kind === 'calendar') { const un = trials.filter(t => !t.calendarUsed), as = trials.filter(t => t.calendarUsed);
      clin.unaidedCorrect = sc.ok(un.filter(t => t.correct).length); clin.unaidedTrials = sc.ok(un.length); clin.calendarAssistedCorrect = sc.ok(as.filter(t => t.correct).length); clin.calendarAssistedTrials = sc.ok(as.length); }
    if (mode.kind === 'staysafe') clin.scenarioTypes = sc.ok([...new Set(trials.map(t => t.stimulusId))].join(','));
    return { clinician: clin, patient: [T('You worked through {n} everyday tasks.', 'आपने {n} रोज़ के काम किए।', { n }), right ? T('{a} were fully right.', '{a} पूरे सही थे।', { a: right }) : T('These take practice — well done for trying.', 'इनमें अभ्यास लगता है — आपने कोशिश की, यह अच्छी बात है।')] };
  }
};
export default game;

async function medbox(ctx, mode, step, phase, guided) {
  const chart = makeChart(ctx.rng, phase === 'scored' ? step.n : 1), target = [];
  chart.forEach(r => r.slots.forEach(s => target.push(r.t.id + ':' + s)));
  ctx.stage.appendChild(banner(L(MED_BANNER), 'warn'));
  let looks = 0; const chartBox = h('div', { class: 'chartbox' });
  const showChart = () => { looks++; chartBox.innerHTML = ''; chartBox.appendChild(chartEl(chart)); ctx.rec.event('chart_consulted', { n: looks }); };
  ctx.stage.appendChild(chartBox); showChart(); looks = 0;   // the initial view is not a "consultation"
  ctx.status(T('Study the chart, then fill the box', 'चार्ट देखिए, फिर डिब्बा भरिए'));
  await ctx.next(T('Fill the box', 'डिब्बा भरें'));
  chartBox.innerHTML = '';
  const lookBtn = btn(T('Look at the chart', 'चार्ट देखें'), () => { if (chartBox.childNodes.length) chartBox.innerHTML = ''; else showChart(); }, { kind: 'secondary' });
  ctx.stage.append(lookBtn, chartBox);
  const chosen = new Set(), grid = h('table', { class: 'medbox' });
  grid.appendChild(h('tr', null, [h('th', { text: '' }), ...SLOTS.map(s => h('th', { scope: 'col', text: L(s[1]) }))]));
  chart.forEach(r => grid.appendChild(h('tr', null, [h('th', { scope: 'row', html: tabSvg(r.t, 32) }), ...SLOTS.map(s => { const key = r.t.id + ':' + s[0];
    const b = h('button', { type: 'button', class: 'tcell live', 'aria-pressed': 'false', 'aria-label': L(r.t.name) + ', ' + L(s[1]), 'data-tc': ctx.test && target.includes(key) ? '1' : null,
      onClick: () => { if (chosen.has(key)) chosen.delete(key); else chosen.add(key); b.classList.toggle('sel', chosen.has(key)); b.setAttribute('aria-pressed', String(chosen.has(key))); b.innerHTML = chosen.has(key) ? tabSvg(r.t, 28) : ''; } });
    return h('td', null, [b]); })])));
  ctx.stage.appendChild(grid);
  if (guided) ctx.stage.appendChild(h('p', { class: 'hint', text: T('Tap a box to put a tablet in. Tap again to take it out.', 'गोली रखने के लिए खाना छुएँ। निकालने के लिए फिर छुएँ।') }));
  const t0 = performance.now(); await ctx.next(T('Done', 'हो गया'));
  const credit = sc.patternCredit(target, [...chosen]);
  chartBox.innerHTML = ''; chartBox.appendChild(chartEl(chart));
  ctx.feedback(credit.exact ? 'good' : 'bad', credit.exact ? T('The box matches the chart.', 'डिब्बा चार्ट से मेल खाता है।') : T('{a} of {b} right. Compare your box with the chart above.', '{b} में से {a} सही। अपने डिब्बे को ऊपर के चार्ट से मिलाइए।', { a: credit.correctCells, b: credit.size }));
  ctx.rec.trial(phase, { stimulusId: 'chart:' + target.sort().join(','), credit, chartLooks: looks, correct: credit.exact, rtMs: Math.round(performance.now() - t0), responseCategory: credit.exact ? 'exact' : 'partial' });
  await ctx.next(T('Next', 'आगे'), 'secondary');
  return { correct: credit.exact };
}

async function hisaab(ctx, mode, step, phase, guided) {
  const sub = ctx.rng.pick(phase === 'scored' ? step.subs : ['total']), item = hisaabItem(ctx.rng, sub, phase === 'scored' ? step.lv : 0);
  ctx.status(item.q);
  ctx.stage.appendChild(h('ul', { class: 'billlist' }, item.list.map(x => h('li', { class: 'big', text: x }))));
  let calcUsed = false, r, correct;
  if (item.choices) {
    const opts = item.choices.map((c, i) => ({ value: i, label: c[0], correct: c[1] }));
    r = await ctx.choose(opts, { layout: 'col' }); ctx.mark(r, opts); correct = r.correct;
  } else {
    const inp = h('input', { type: 'text', inputmode: 'numeric', pattern: '[0-9]*', class: 'numin', 'aria-label': T('Your answer in rupees', 'रुपयों में आपका उत्तर'), autocomplete: 'off' });
    const calc = h('div', { class: 'calc', hidden: true });
    const calcBtn = btn(T('Use calculator', 'कैलकुलेटर'), () => { calcUsed = true; calc.hidden = !calc.hidden; ctx.rec.event('calculator_opened', {}); }, { kind: 'ghost' });
    buildCalc(calc, v => { inp.value = String(v); });
    ctx.stage.append(h('label', { class: 'numlabel' }, [h('span', { text: '₹ ' }), inp]), calcBtn, calc);
    if (ctx.test) inp.setAttribute('data-answer', String(item.answer));
    const t0 = performance.now(); inp.focus({ preventScroll: true });
    await ctx.next(T('Check my answer', 'उत्तर जाँचें'));
    const given = parseInt(String(inp.value).replace(/[^0-9]/g, ''), 10);
    correct = given === item.answer; r = { rtMs: Math.round(performance.now() - t0), value: isNaN(given) ? null : given };
    ctx.stage.appendChild(h('p', { class: 'big', text: (correct ? '✓ ' : '○ ') + T('Answer: {a}', 'उत्तर: {a}', { a: rs(item.answer) }) }));
  }
  ctx.stage.appendChild(h('div', { class: 'explain' }, [h('h3', { text: T('How to work it out', 'ऐसे निकालें') }), ...item.steps.map(s => h('p', { text: s }))]));
  ctx.feedback(correct ? 'good' : 'bad', correct ? T('Correct.', 'सही।') : T('Here are the steps.', 'ये रहे तरीक़े।'));
  ctx.rec.trial(phase, { chance: item.choices ? 1 / item.choices.length : 0, stimulusId: 'hisaab-' + sub, subtype: sub, calculator: calcUsed, correct, rtMs: r.rtMs, responseCategory: correct ? 'correct' : r.value == null ? 'no_answer' : 'error' });
  await ctx.next(T('Next', 'आगे'), 'secondary');
  return { correct, chance: item.choices ? 1 / item.choices.length : 0 };
}
function buildCalc(el, onResult) {
  let expr = ''; const disp = h('output', { class: 'calcdisp', text: '0' });
  const press = k => { if (k === 'C') expr = ''; else if (k === '=') { try { const v = Function('"use strict";return (' + expr.replace(/[^0-9+\-*/.]/g, '') + ')')(); expr = String(Math.round(v)); onResult(expr); } catch { expr = ''; } } else expr += k; disp.textContent = expr || '0'; };
  el.append(disp, h('div', { class: 'calckeys' }, ['7', '8', '9', '+', '4', '5', '6', '-', '1', '2', '3', '*', 'C', '0', '=', '/'].map(k => h('button', { type: 'button', class: 'btn calckey', text: k === '*' ? '×' : k === '/' ? '÷' : k, onClick: () => press(k) }))));
}

async function calendar(ctx, mode, step, phase, guided) {
  const n = phase === 'scored' ? step.n : 1, evs = ctx.rng.sample(CAL_EVENTS, n).map(e => ({ what: e[0], d: ctx.rng.int(0, 6) }));
  const ask = ctx.rng.pick(evs);
  ctx.status(T('Remember these plans for the coming week', 'आने वाले हफ़्ते की ये योजनाएँ याद रखिए'));
  ctx.stage.appendChild(h('ul', { class: 'billlist' }, evs.map(e => h('li', { class: 'big', text: L(e.what) + ' — ' + L(DAYS[e.d]) }))));
  await ctx.next(T('I have read them', 'पढ़ लिया'));
  ctx.clearStage();
  ctx.status(T('On which day is: {w}?', '{w} किस दिन है?', { w: L(ask.what) }));
  let calUsed = false; const calBox = h('div', { class: 'calbox' });
  ctx.stage.append(btn(T('Open the calendar', 'कैलेंडर खोलें'), () => { calUsed = true; calBox.innerHTML = ''; calBox.appendChild(h('table', { class: 'medchart' }, DAYS.map((d, i) => h('tr', null, [h('th', { scope: 'row', text: L(d) }), h('td', { text: evs.filter(e => e.d === i).map(e => L(e.what)).join(', ') || '–' })])))); ctx.rec.event('calendar_opened', {}); }, { kind: 'ghost' }), calBox);
  const opts = DAYS.map((d, i) => ({ value: i, label: L(d), correct: i === ask.d }));
  const r = await ctx.choose(opts, { layout: 'grid' }); ctx.mark(r, opts);
  ctx.feedback(r.correct ? 'good' : 'bad', r.correct ? T('Right.', 'सही।') : T('It was {d}.', 'वह {d} था।', { d: L(DAYS[ask.d]) }));
  ctx.rec.trial(phase, { stimulusId: 'cal-' + n, calendarUsed: calUsed, correct: r.correct, rtMs: r.rtMs, responseCategory: (calUsed ? 'assisted_' : 'unaided_') + (r.correct ? 'correct' : 'error') });
  await ctx.wait(r.correct ? 900 : 1800);
  return { correct: r.correct, chance: 1 / opts.length };
}

async function staysafe(ctx, mode, step, phase, guided) {
  ctx.seenScams = ctx.seenScams || [];
  const pool = SCAM_TYPES.filter(s => !ctx.seenScams.includes(s.type)); const s = ctx.rng.pick(pool.length ? pool : SCAM_TYPES); ctx.seenScams.push(s.type);
  ctx.status(T('What is the safest thing to do?', 'सबसे सुरक्षित क़दम क्या है?'));
  ctx.stage.appendChild(h('div', { class: 'scenario' }, [h('p', { class: 'big', text: L(s.s) }), h('p', { class: 'note', text: T('(Made-up example. The number and link do not work.)', '(बनावटी उदाहरण। नंबर और लिंक काम नहीं करते।)') })]));
  const opts = ctx.rng.shuffle(s.o.map((o, i) => ({ value: i, label: L(o), correct: i === s.a })));
  const r = await ctx.choose(opts, { layout: 'col' }); ctx.mark(r, opts);
  ctx.stage.appendChild(h('p', { class: 'explain big', text: L(s.why) }));
  ctx.feedback(r.correct ? 'good' : 'bad', r.correct ? T('That is the safe choice.', 'यही सुरक्षित क़दम है।') : T('The safe choice is ticked.', 'सुरक्षित क़दम पर निशान है।'));
  ctx.rec.trial(phase, { stimulusId: s.type, correct: r.correct, rtMs: r.rtMs, responseCategory: r.correct ? 'safe' : 'unsafe' });
  await ctx.next(T('Next', 'आगे'), 'secondary');
  return { correct: r.correct, chance: 1 / opts.length };
}
