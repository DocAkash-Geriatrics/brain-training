/* Brain Training Studio — version 10 application shell.
   Hash routes: #/welcome · #/start/<1-6> (onboarding) · #/home · #/activities · #/play/<game>/<mode> · #/progress ·
   #/help · #/settings · #/who (switch person) · #/clinic.
   Registration bug fix (v9 #welcome loop): onboarding ends with history.replaceState to #/home, and the router never
   shows #/welcome or #/start while a person is signed in, so Back and Refresh cannot return to registration. */
import { h, clear, focusMain, announce } from './core/dom.js';
import { T, L, lang, setLang, initLang, hasLang, greeting, dateLabel, num } from './core/i18n.js';
import * as store from './core/store.js';
import * as settings from './core/settings.js';
import * as speech from './core/speech.js';
import * as sync from './core/sync.js';
import { record, base } from './core/events.js';
import { APP_VERSION, DATA_SCHEMA, CONSENT_VERSION, DEFAULT_SCHEDULE, backendMode } from './core/config.js';
import { btn, card, banner, dialog, steps as stepDots, ICON } from './ui/components.js';
import { art } from './ui/art.js';
import { GAMES, byId, modeOf } from './games/registry.js';
import { runActivity } from './flow/gameflow.js';
import { suggestion, DOMS, ALLOCATION_VERSION } from './clinic/allocation.js';
import { weekSchedule } from './clinical/scheduler.js';
import { renderClinician } from './clinic/clinician.js';
import * as PD from './flow/programme-device.js';
import { programmeHome, routinePage, navRow } from './flow/programme-home.js';
import * as mock from './dev/mock-backend.js';

const app = document.getElementById('app');
const DAY = 864e5;
const isoDay = ms => { const d = new Date(ms); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const DEV = backendMode() === 'mock';
let playing = false;

/* ---------- schedule: ONE source used everywhere (plan from clinic code, else default) ---------- */
export function schedule(p = store.profile()) {
  const s = (p && p.plan && p.plan.schedule) || (p && p.schedule) || DEFAULT_SCHEDULE;
  return { daysPerWeek: s.daysPerWeek || DEFAULT_SCHEDULE.daysPerWeek, minutesPerSession: s.minutesPerSession || DEFAULT_SCHEDULE.minutesPerSession };
}
/* practice minutes = active + guided time (instructions, breaks, pauses, background and idle time are excluded) */
export function practiceMsByDay(evs = store.events()) {
  const m = {};
  evs.forEach(e => { if (e.type === 'session_end' && e.time) { const d = isoDay(e.ts); m[d] = (m[d] || 0) + (e.time.activeMs || 0) + (e.time.guidedMs || 0); } });
  return m;
}

/* ---------- boot ---------- */
function boot() {
  try { const th = store.get('bts10:theme', 'light'); document.documentElement.dataset.theme = th; } catch (e) {}
  store.migrateV9();
  initLang(); settings.apply();
  document.addEventListener('visibilitychange', () => { if (document.hidden) speech.stop(); });
  window.addEventListener('hashchange', route);
  route();
  sync.flushSoon();
  refreshPlan();
}
function go(hash, replace = false) {
  if (replace) { history.replaceState(null, '', hash); route(); } else if (location.hash === hash) route(); else location.hash = hash;
}

/* ---------- router ---------- */
async function route() {
  settings.apply();   // 10.6: the interface option can arrive with the plan
  if (playing) return;
  const parts = (location.hash || '#/').slice(2).split('/');
  const r = parts[0] || '', me = store.profile();
  document.body.classList.toggle('wide', r === 'clinic');
  if (r === 'clinic') return renderClinician(app, { go, dev: DEV });
  if (!me || !me.consent) {
    if (r === 'start') return onboarding(parseInt(parts[1], 10) || 1);
    if (r === 'who' || (!me && store.listAccounts().length && r !== 'welcome-new')) return whoIsUsing();
    if (me && !me.consent) return onboarding(4);           // migrated v9 person: consent is asked again
    return welcome();
  }
  if (r === 'start' && me.onboarding === 'in_progress') return onboarding(Math.max(5, parseInt(parts[1], 10) || 5));
  if (r === 'welcome' || r === 'start' || r === '' || r === 'welcome-new') { history.replaceState(null, '', '#/home'); return home(); }
  if (r === 'home') return home();
  if (r === 'activities') return activities();
  if (r === 'progress') return progress();
  if (r === 'help') return help();
  if (r === 'settings') return settingsPage();
  if (r === 'who') return whoIsUsing();
  if (r === 'routine' && PD.hasProgramme(me)) return routinePage({ me, screen, go });
  if (r === 'play') return play(parts[1], parts[2], parts[3]);
  history.replaceState(null, '', '#/home'); return home();
}
function screen(kids, { nav = true } = {}) {
  clear(app); speech.stop();
  const main = h('main', { id: 'main' }, kids);
  app.append(topbar(nav), main);
  focusMain();
  return main;
}
function topbar(nav) {
  const me = store.profile();
  return h('header', { class: 'topbar' }, [
    h('div', { class: 'brand' }, [h('span', { html: logo(36) }), h('span', { text: T('Brain Training Studio', 'ब्रेन ट्रेनिंग स्टूडियो') }), DEV ? h('span', { class: 'devtag', text: T('Development preview', 'डेवलपमेंट प्रीव्यू') }) : null]),
    nav && me && me.consent ? h('div', { class: 'opt' }, [btn(T('Home', 'होम'), () => go('#/home'), { kind: 'ghost', icon: ICON.home }), btn(me.nickname, () => go('#/who'), { kind: 'ghost', icon: ICON.person, aria: T('Signed in as {n}. Switch person', '{n} के रूप में। व्यक्ति बदलें', { n: me.nickname }) })]) : null
  ]);
}
export function logo(size = 40) {
  const cells = [[2, 0], [3, 0], [4, 0], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [0, 3], [1, 3], [2, 3], [3, 3], [4, 3], [5, 3], [1, 4], [2, 4], [3, 4], [4, 4], [3, 5]];
  const tint = (x, y) => (y < 2 ? '#2E8C82' : x < 2 ? '#3F9E7E' : x > 3 ? '#D27A45' : '#1F6F68');
  return `<svg class="logo" width="${size}" height="${size}" viewBox="0 0 62 62" aria-hidden="true">${cells.map(([x, y], i) => `<rect class="t" style="animation-delay:${(i % 7) * 0.35}s" x="${2 + x * 10}" y="${2 + y * 10}" width="8.6" height="8.6" rx="2" fill="${tint(x, y)}"/>`).join('')}</svg>`;
}

/* ---------- welcome / onboarding (7 steps: language → code → nickname → consent → comfort → demo → dashboard) ---------- */
const draft = () => store.get('bts10:draft', {});
const saveDraft = d => store.set('bts10:draft', Object.assign(draft(), d));
function welcome() {
  screen([h('section', { class: 'welcome' }, [
    h('div', { html: logo(132) }),
    h('h1', { text: 'Brain Training Studio · ब्रेन ट्रेनिंग स्टूडियो' }),
    h('p', { class: 'big', text: 'Gentle daily exercises for memory and thinking. · याददाश्त और सोच के लिए रोज़ के सरल अभ्यास।' }),
    h('h2', { text: 'Choose your language · अपनी भाषा चुनें' }),
    h('div', { class: 'choices col' }, [
      btn('English', () => { setLang('en'); saveDraft({ lang: 'en' }); go('#/start/2'); }, { kind: 'primary', big: true }),
      btn('हिंदी', () => { setLang('hi'); saveDraft({ lang: 'hi' }); go('#/start/2'); }, { kind: 'primary', big: true })
    ]),
    store.listAccounts().length ? btn('Someone else on this device? · इस डिवाइस पर कोई और?', () => go('#/who'), { kind: 'ghost' }) : null,
    h('p', { class: 'note', text: 'Clinicians: ' }, [h('a', { href: '#/clinic', text: 'clinician view' })])
  ])], { nav: false });
}
async function onboarding(step) {
  if (step === 1) return welcome();
  if (!hasLang()) { setLang(draft().lang || 'en'); }
  const head = (n, title) => [stepDots(n, 7), h('h1', { text: title })];
  if (step === 2) {
    const inp = h('input', { type: 'text', id: 'code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', inputmode: 'text', 'aria-describedby': 'codehelp codeerr', value: draft().code || '' });
    const err = h('p', { id: 'codeerr', class: 'hint', role: 'alert' });
    const submit = async () => {
      err.textContent = T('Checking…', 'जाँच हो रही है…');
      const r = await sync.lookupCode(inp.value);
      if (r.ok) { saveDraft({ code: r.plan.code, plan: r.plan }); go('#/start/3'); return; }
      err.textContent = r.error === 'inactive' ? T('This code is no longer active. Please ask your clinic for a new one.', 'यह कोड अब चालू नहीं है। कृपया क्लिनिक से नया कोड लें।')
        : r.error === 'network' ? T('We could not reach the clinic. Check the internet connection and try again.', 'क्लिनिक से संपर्क नहीं हो सका। इंटरनेट जाँचकर फिर कोशिश करें।')
        : T('We did not recognise this code. Check the letters and numbers, or ask your clinic.', 'यह कोड पहचाना नहीं गया। अक्षर और अंक जाँचें, या क्लिनिक से पूछें।');
      inp.focus();
    };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    screen([...head(2, T('Your clinic code', 'आपका क्लिनिक कोड')),
      h('p', { id: 'codehelp', class: 'big', text: T('Type the code your clinic gave you. It is usually on a small card.', 'क्लिनिक से मिला कोड लिखिए। यह आमतौर पर एक छोटे कार्ड पर होता है।') }),
      h('div', { class: 'field' }, [h('label', { for: 'code', text: T('Clinic code', 'क्लिनिक कोड') }), inp]), err,
      btn(T('Continue', 'आगे'), submit, { kind: 'primary', big: true }),
      btn(T('Back', 'पीछे'), () => go('#/start/1'), { kind: 'ghost' }),
      DEV ? banner(T('Development preview: try DEMOSUP1, DEMOSTD1, FRIENDS, or OLDKEY99 (switched off).', 'डेवलपमेंट: DEMOSUP1, DEMOSTD1, FRIENDS, या OLDKEY99 (बंद) आज़माएँ।')) : null
    ], { nav: false });
    return;
  }
  if (step === 3) {
    if (!draft().code) return go('#/start/2', true);
    const inp = h('input', { type: 'text', id: 'nick', maxlength: '24', autocomplete: 'off', value: draft().nickname || '' });
    const err = h('p', { class: 'hint', role: 'alert' });
    const submit = () => { const v = inp.value.trim(); if (v.length < 2) { err.textContent = T('Please type at least two letters.', 'कम से कम दो अक्षर लिखिए।'); inp.focus(); return; } saveDraft({ nickname: v }); go('#/start/4'); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
    screen([...head(3, T('What should we call you?', 'हम आपको किस नाम से बुलाएँ?')),
      h('p', { class: 'big', text: T('A first name or nickname is enough. Please do not type your full name or phone number.', 'पहला नाम या उपनाम काफ़ी है। कृपया पूरा नाम या फ़ोन नंबर न लिखें।') }),
      h('div', { class: 'field' }, [h('label', { for: 'nick', text: T('Name to show', 'दिखाने वाला नाम') }), inp]), err,
      btn(T('Continue', 'आगे'), submit, { kind: 'primary', big: true }), btn(T('Back', 'पीछे'), () => go('#/start/2'), { kind: 'ghost' })], { nav: false });
    return;
  }
  if (step === 4) {
    const me = store.profile();
    const items = [
      [T('What is saved', 'क्या सहेजा जाता है'), T('Your chosen name, clinic code, language, comfort settings, and how each activity went (answers right or wrong, times, levels). No phone number, address, voice recordings or typed words are stored.', 'आपका चुना हुआ नाम, क्लिनिक कोड, भाषा, सुविधा-सेटिंग, और हर गतिविधि कैसी रही (सही-ग़लत, समय, स्तर)। फ़ोन नंबर, पता, आवाज़ की रिकॉर्डिंग या लिखे शब्द नहीं रखे जाते।')],
      [T('Where', 'कहाँ'), T('On this device, and a copy is sent to your clinic\'s secure records using a code number instead of your name.', 'इस डिवाइस पर, और एक कॉपी आपके क्लिनिक के सुरक्षित रिकॉर्ड में — नाम के बजाय एक कोड नंबर से।')],
      [T('Who can see it', 'कौन देख सकता है'), T('You, anyone using this device, and the clinic team that gave you the code.', 'आप, इस डिवाइस का उपयोग करने वाले, और कोड देने वाली क्लिनिक टीम।')],
      [T('What it is — and is not', 'यह क्या है — और क्या नहीं'), T('These are practice exercises. They are not a medical test and do not give a diagnosis.', 'ये अभ्यास हैं। यह कोई मेडिकल जाँच नहीं है और इससे कोई निदान नहीं होता।')],
      [T('Your choice', 'आपकी मर्ज़ी'), T('You can stop at any time. To have your records deleted, tell your clinic, or remove them from this device in Settings.', 'आप कभी भी रुक सकते हैं। रिकॉर्ड हटवाने के लिए क्लिनिक को बताएँ, या सेटिंग में जाकर इस डिवाइस से हटाएँ।')]
    ];
    screen([...head(4, T('Before we begin: your information', 'शुरू करने से पहले: आपकी जानकारी')),
      ...items.map(([a, b]) => card([h('h3', { text: a }), h('p', { text: b })])),
      h('div', { class: 'choices col' }, [
        btn(T('I agree — continue', 'मैं सहमत हूँ — आगे'), () => {
          const consent = { version: CONSENT_VERSION, at: Date.now(), lang: lang() };
          if (me && !me.consent) { me.consent = consent; me.onboarding = 'in_progress'; store.saveProfile(me); record(base('consent', { consentVersion: CONSENT_VERSION, migrated: true })); go('#/start/5'); return; }
          saveDraft({ consent }); go('#/start/5');
        }, { kind: 'primary', big: true }),
        btn(T('Listen to this page', 'यह पेज सुनें'), () => speech.say(items.map(x => x[0] + '. ' + x[1]).join(' '), { force: true }), { kind: 'secondary', icon: ICON.speaker }),
        btn(T('Not now', 'अभी नहीं'), () => { store.del('bts10:draft'); if (me && !me.consent) store.signOut(); go('#/welcome', true); }, { kind: 'ghost' })
      ])], { nav: false });
    return;
  }
  if (step === 5) {
    if (!store.profile()) {   // create the participant now (after consent)
      const d = draft(); if (!d.code || !d.consent) return go('#/start/2', true);
      const p = { schema: DATA_SCHEMA, id: store.newId('p'), nickname: d.nickname || T('Friend', 'मित्र'), lang: lang(), code: d.code, plan: d.plan, consent: d.consent, a11y: {}, createdAt: Date.now(), onboarding: 'in_progress' };
      store.addAccount(p); store.del('bts10:draft');
      record(base('registration', { code: p.code, consentVersion: CONSENT_VERSION }));
    }
    const s = settings.current();
    const sample = h('p', { class: 'big', text: T('Is this text easy to read?', 'क्या यह लिखावट पढ़ने में आसान है?') });
    const sizeBtns = [[1, 'A'], [1.15, 'A+'], [1.3, 'A++'], [1.5, 'A+++']].map(([v, l]) => btn(l, () => { settings.update({ textScale: v }); onboarding(5); }, { kind: s.textScale === v ? 'primary' : 'secondary', aria: T('Text size {l}', 'अक्षर का आकार {l}', { l }) }));
    const tog = (key, on, off) => btn((s[key] ? '✓ ' : '○ ') + (s[key] ? on : off), () => { settings.update({ [key]: !s[key] }); onboarding(5); }, { kind: 'secondary' });
    const vs = speech.status();
    screen([...head(5, T('Make it comfortable', 'इसे आरामदायक बनाइए')),
      h('h2', { text: T('Text size', 'अक्षर का आकार') }), sample, h('div', { class: 'choices row' }, sizeBtns),
      h('h2', { text: T('Spoken instructions', 'बोलकर निर्देश') }),
      btn(T('Play a test sentence', 'एक वाक्य सुनें'), () => speech.say(T('Hello. This is how the instructions will sound.', 'नमस्ते। निर्देश ऐसे सुनाई देंगे।'), { force: true }), { kind: 'secondary', icon: ICON.speaker }),
      vs === 'unsupported' ? banner(T('Spoken instructions are not available on this device. Everything is also shown as text.', 'इस डिवाइस पर बोलकर निर्देश उपलब्ध नहीं हैं। सब कुछ लिखा हुआ भी दिखेगा।')) : null,
      vs === 'no-voice' ? banner(T('No English voice was found on this device; instructions will be shown as text.', 'इस डिवाइस पर हिंदी आवाज़ नहीं मिली; निर्देश लिखे हुए दिखेंगे।')) : null,
      h('div', { class: 'choices col' }, [tog('voice', T('Read instructions aloud: on', 'निर्देश बोलकर: चालू'), T('Read instructions aloud: off', 'निर्देश बोलकर: बंद')), tog('slowSpeech', T('Slower speech: on', 'धीमी आवाज़: चालू'), T('Slower speech: off', 'धीमी आवाज़: बंद')),
        tog('largeTargets', T('Extra-large buttons: on', 'बहुत बड़े बटन: चालू'), T('Extra-large buttons: off', 'बहुत बड़े बटन: बंद')), tog('helper', T('A family member helps me: yes', 'परिवार का कोई मदद करता है: हाँ'), T('A family member helps me: no', 'परिवार का कोई मदद करता है: नहीं'))]),
      h('p', { class: 'note', text: T('You can change these any time in Settings.', 'इन्हें कभी भी सेटिंग में बदल सकते हैं।') }),
      btn(T('Continue', 'आगे'), () => go('#/start/6'), { kind: 'primary', big: true })], { nav: false });
    return;
  }
  if (step === 6) {
    const area = h('div');
    const main = screen([...head(6, T('A quick try', 'एक छोटा अभ्यास')), h('p', { class: 'big', text: T('In the activities you answer by tapping big buttons like these. Tap the picture of the umbrella.', 'गतिविधियों में आप ऐसे बड़े बटन छूकर जवाब देते हैं। छाते का चित्र छुएँ।') }), area], { nav: false });
    speech.say(T('Tap the picture of the umbrella.', 'छाते का चित्र छुएँ।'));
    const fb = h('p', { class: 'fb', 'aria-live': 'polite' });
    const box = h('div', { class: 'choices row' }, ['cup', 'umbrella', 'key'].map(n => h('button', { type: 'button', class: 'btn choice pic', 'aria-label': n === 'umbrella' ? T('umbrella', 'छाता') : n === 'cup' ? T('cup', 'कप') : T('key', 'चाबी'), 'data-tc': n === 'umbrella' ? '1' : null, html: art(n, { size: 64 }),
      onClick: e => { if (n === 'umbrella') { e.currentTarget.classList.add('is-right'); fb.className = 'fb good'; fb.textContent = '✓ ' + T('That is right. You are ready.', 'सही। आप तैयार हैं।'); finish.hidden = false; finish.focus(); } else { fb.className = 'fb bad'; fb.textContent = '○ ' + T('That is not the umbrella. Try again — there is no hurry.', 'यह छाता नहीं है। फिर कोशिश करें — कोई जल्दी नहीं।'); } } })));
    const finish = btn(T('Go to my home page', 'मेरे होम पेज पर जाएँ'), () => { const p = store.profile(); p.onboarding = 'complete'; store.saveProfile(p); record(base('onboarding_complete', {})); history.replaceState(null, '', '#/home'); route(); }, { kind: 'primary', big: true });
    finish.hidden = true;
    area.append(box, fb, finish);
    return;
  }
  return go('#/home', true);
}

/* ---------- who is using this device (shared devices) ---------- */
function whoIsUsing() {
  const list = store.listAccounts(), cur = store.currentId();
  screen([h('h1', { text: T('Who is using the app?', 'ऐप कौन इस्तेमाल कर रहा है?') }),
    h('div', { class: 'choices col' }, [
      ...list.map(a => btn((a.id === cur ? '✓ ' : '') + a.nickname, () => { store.setCurrent(a.id); initLang(); settings.apply(); record(base('account_switch', {})); go('#/home', true); }, { kind: a.id === cur ? 'primary' : 'secondary', big: true, icon: ICON.person })),
      btn(T('Add a new person', 'नया व्यक्ति जोड़ें'), () => { store.signOut(); store.del('bts10:draft'); go('#/welcome-new', true); }, { kind: 'ghost' }),
      cur ? btn(T('Back', 'पीछे'), () => go('#/home'), { kind: 'ghost' }) : null
    ]),
    h('p', { class: 'note', text: T('Each person\'s progress is kept separately on this device.', 'इस डिवाइस पर हर व्यक्ति की प्रगति अलग रखी जाती है।') })
  ], { nav: false });
}

/* ---------- home: single main action ---------- */
function todayInfo() {
  const me = store.profile(), sch = schedule(me), byDay = practiceMsByDay();
  const todayMin = Math.floor((byDay[isoDay(Date.now())] || 0) / 60000);
  let game = null, mode = null, minutesToday = null, restDay = false;
  if (me.plan && me.plan.programme) {               // Phase 2 clinical programme: today's blocks from the approved weekly schedule
    const t = programmeToday(me);
    if (t.block) { game = byId(t.block.game); mode = t.block.mode; minutesToday = t.minutes; }
    else if (t.status === 'OK') restDay = true;
  } else {
    const sug = suggestion(me.plan, me.id);
    game = sug.status === 'NO_ELIGIBLE_ACTIVITY' ? null : byId(sug.game);   // no hidden fallback activity
  }
  const weekStart = (() => { const d = new Date(); d.setHours(0, 0, 0, 0); const dow = (d.getDay() + 6) % 7; return d.getTime() - dow * DAY; })();
  const week = Array.from({ length: 7 }, (_, i) => { const ms = weekStart + i * DAY; return { ms, done: (byDay[isoDay(ms)] || 0) >= sch.minutesPerSession * 60000, today: isoDay(ms) === isoDay(Date.now()) }; });
  return { me, sch, todayMin, game, mode, minutesToday, restDay, week, daysDone: week.filter(w => w.done).length };
}
/* local Monday-first day index and programme week (weeks since approval, local calendar) */
export function localDayIndex(ms = Date.now()) { return (new Date(ms).getDay() + 6) % 7; }
export function programmeWeek(approvedAt, ms = Date.now()) { const a = new Date(approvedAt); a.setHours(0, 0, 0, 0); const mon = a.getTime() - localDayIndex(a.getTime()) * DAY; return Math.max(0, Math.floor((new Date(ms).setHours(0, 0, 0, 0) - mon) / (7 * DAY) + 1e-9)); }
export function programmeToday(me, ms = Date.now()) {
  const P = me.plan.programme, wk = programmeWeek(P.approvedAt, ms);
  const sched = weekSchedule({ activities: P.activities, prefs: P.prefs }, { pid: me.plan.clinicalPid, weekIndex: wk, dayMinutes: P.dayMinutes, programmeVersion: P.version });
  if (sched.status !== 'OK') return { week: wk, blocks: [], block: null, minutes: 0, status: sched.status };
  const day = sched.days[localDayIndex(ms)], done = new Set(store.events().filter(e => e.type === 'session_end' && isoDay(e.ts) === isoDay(ms) && e.completed).map(e => e.game + ':' + e.mode));
  const next = day.blocks.find(b => !done.has(b.activity)) || null;
  return { week: wk, blocks: day.blocks, block: next || day.blocks[0] || null, minutes: day.minutes, status: 'OK', allDone: day.blocks.length > 0 && !next };
}
function ring(min, target) {
  const f = Math.min(1, min / target), R = 44, C = 2 * Math.PI * R, arc = f > 0;
  return `<svg width="110" height="110" viewBox="0 0 110 110" role="img" aria-label="${T('{a} of {b} minutes today', 'आज {b} में से {a} मिनट', { a: min, b: target })}"><circle cx="55" cy="55" r="${R}" fill="none" stroke="var(--surface2)" stroke-width="12"/>${arc ? `<circle cx="55" cy="55" r="${R}" fill="none" stroke="var(--accent)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${C * f} ${C}" transform="rotate(-90 55 55)"/>` : ""}<text x="55" y="62" text-anchor="middle" font-size="24" font-weight="800" fill="var(--ink)">${min}/${target}</text></svg>`;
}
function home() {
  if (PD.hasProgramme(store.profile())) return programmeHome({ me: store.profile(), screen, go, rerender: home });
  const t = todayInfo(), resume = store.get(store.k(t.me.id, 'resume'), null);
  const rg = byId(resume && resume.game);
  const g = t.game, m = g ? (t.mode ? g.modes.find(x => x.id === t.mode) || g.modes[0] : g.modes[0]) : null;
  if (!g && t.restDay) { screen([h('h1', { text: greeting() + ', ' + t.me.nickname }), card([h('h2', { text: T('Today is a planned rest day', 'आज आराम का दिन है') }), h('p', { class: 'big', text: T('Rest is part of the programme. If you like, you can do an optional activity.', 'आराम भी कार्यक्रम का हिस्सा है। मन हो तो अपनी पसंद की कोई गतिविधि कर सकते हैं।') })], 'hero'),
    h('nav', { class: 'nav' }, [btn(T('Optional activities', 'अपनी पसंद की गतिविधियाँ'), () => go('#/activities'), { kind: 'secondary', icon: ICON.grid }), btn(T('My progress', 'मेरी प्रगति'), () => go('#/progress'), { kind: 'secondary', icon: ICON.chart }), btn(T('Help', 'मदद'), () => go('#/help'), { kind: 'secondary', icon: ICON.help }), btn(T('Settings', 'सेटिंग'), () => go('#/settings'), { kind: 'secondary', icon: ICON.gear })])]); return; }
  if (!g) { screen([h('h1', { text: greeting() + ', ' + t.me.nickname }), card([h('p', { class: 'big', text: T('Your clinic is preparing your activity plan. Please check with your clinic.', 'आपका क्लिनिक आपकी गतिविधि योजना तैयार कर रहा है। कृपया अपने क्लिनिक से बात करें।') })]), btn(T('Help', 'मदद'), () => go('#/help'), { kind: 'secondary', icon: ICON.help })]); return; }
  screen([
    h('h1', { text: greeting() + ', ' + t.me.nickname }),
    h('p', { class: 'note', text: dateLabel(Date.now()) }),
    card([h('h2', { text: T('Today\'s suggested activity', 'आज की सुझाई गई गतिविधि') }),
      h('div', { class: 'actrow', style: { border: 'none', padding: 0, background: 'transparent', cursor: 'default' } }, [h('div', { class: 'art', html: g.art() }), h('div', null, [h('strong', { text: L(g.name) }), h('span', { text: L(g.domain) + ' · ' + T('about {n} minutes', 'लगभग {n} मिनट', { n: g.minutes }) })])]),
      btn(T('Start', 'शुरू करें'), () => go(`#/play/${g.id}/${m.id}`), { kind: 'primary', big: true, icon: ICON.play })], 'hero'),
    rg ? btn(T('Continue where I stopped: {g}', 'जहाँ रुका था वहीं से: {g}', { g: L(rg.name) }), () => go(`#/play/${rg.id}/${resume.mode}`), { kind: 'secondary', big: true }) : null,
    card([h('div', { class: 'ring' }, [h('span', { html: ring(t.todayMin, t.sch.minutesPerSession) }), h('div', null, [
      h('p', { class: 'big', text: t.todayMin >= t.sch.minutesPerSession ? T('Today\'s practice is done. Well done!', 'आज का अभ्यास पूरा हुआ। बहुत बढ़िया!') : T('Aim: about {m} minutes a day, {d} days a week.', 'लक्ष्य: दिन में लगभग {m} मिनट, हफ़्ते में {d} दिन।', { m: t.sch.minutesPerSession, d: t.sch.daysPerWeek }) }),
      h('p', { class: 'note', text: T('This week: {a} of {b} days. Missed days are fine — just carry on.', 'इस हफ़्ते: {b} में से {a} दिन। कोई दिन छूटे तो कोई बात नहीं — बस जारी रखें।', { a: t.daysDone, b: t.sch.daysPerWeek }) })])]),
      h('div', { class: 'week', 'aria-label': T('This week', 'यह हफ़्ता') }, t.week.map(w => h('div', { class: (w.done ? 'done' : '') + (w.today ? ' today' : ''), text: new Date(w.ms).toLocaleDateString(lang() === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'narrow' }) + (w.done ? ' ✓' : '') })))]),
    navRow(go),
    syncNote()
  ]);
  speech.say(greeting() + ', ' + t.me.nickname + '. ' + T('Today\'s suggested activity is {g}.', 'आज की सुझाई गई गतिविधि है {g}।', { g: L(g.name) }));
}
function syncNote() {
  const s = sync.status();
  if (!s.pending) return null;
  return h('p', { class: 'note', text: sync.isOffline() ? T('You are offline. Your progress is saved on this device and will be sent later.', 'आप ऑफ़लाइन हैं। प्रगति इस डिवाइस पर सहेजी है और बाद में भेजी जाएगी।') : T('Saving to the clinic… ({n} waiting)', 'क्लिनिक को भेजा जा रहा है… ({n} बाक़ी)', { n: s.pending }) });
}

/* ---------- activities ---------- */
function activities() {
  const me = store.profile(), focus = new Set((me.plan && me.plan.focus) || []);
  screen([h('h1', { text: PD.hasProgramme(me) ? T('Optional practice', 'अपनी पसंद से अभ्यास') : T('All activities', 'सभी गतिविधियाँ') }), h('p', { class: 'note', text: PD.hasProgramme(me) ? T('These are optional and just for enjoyment. Your planned activities are on the home page.', 'ये आपकी पसंद पर हैं, बस आनंद के लिए। आज की योजना वाली गतिविधियाँ होम पेज पर हैं।') : T('You can play any activity, any time.', 'आप कोई भी गतिविधि, कभी भी खेल सकते हैं।') }),
    h('div', { class: 'actlist' }, GAMES.filter(g => !(me.plan && me.plan.programme) || me.plan.programme.activities.some(a => a.game === g.id)).flatMap(g => [
      h('h2', { class: 'acthead' }, [h('span', { text: L(g.name) }), (me.plan && me.plan.weights && me.plan.weights[g.id] >= 3) ? h('span', { class: 'tag', text: T('suggested for you', 'आपके लिए सुझाई') }) : null]),
      h('p', { class: 'note', text: L(g.domain) }),
      h('div', { class: 'modes' }, g.modes.filter(m => !(me.plan && me.plan.programme) || me.plan.programme.activities.some(a => a.id === g.id + ':' + m.id)).map(m => btn(L(m.name), () => go(`#/play/${g.id}/${m.id}`), { kind: 'secondary' })))
    ]))]);
}
async function play(gid, mid, partIn) {
  const g = byId(gid); if (!g) return go('#/home', true);
  const m = modeOf(g, mid), me = store.profile();
  /* prescribed training (a block started from home, with its time budget) versus optional free practice (§27) */
  let pathway = 'free', part = null, blockRef = null, timeBudgetMs = null;
  if (PD.hasProgramme(me)) {
    const b = PD.takeActiveBlock(me, g.id, m.id, partIn || null);
    if (b) { pathway = 'prescribed'; part = b.part; blockRef = b.ref; timeBudgetMs = (b.seconds ?? b.minutes * 60) * 1000; } else pathway = 'optional';
  }
  if (me.plan && me.plan.programme && !me.plan.programme.activities.some(a => a.id === g.id + ':' + m.id)) return go('#/activities', true);   // clinician exclusions are always respected
  playing = true; clear(app);
  try {
    await runActivity({ app, game: g, mode: m, startTier: (me.plan && me.plan.startTier) || 'supported', clinicianOverride: me.plan ? Object.assign({}, me.plan.levelOverride || {}, { bounds: me.plan.levelBounds || null }) : null,
      pathway, part, blockRef, timeBudgetMs,
      onExit: where => { playing = false; go(where === 'activities' ? '#/activities' : '#/home', true); } });
    playing = false;   // the summary stays on screen; navigation works again
  } catch (e) { console.error(e); playing = false; go('#/home', true); }
}

/* ---------- progress (participant view: practice, not scores) ---------- */
function progress() {
  const evs = store.events(), byDay = practiceMsByDay(evs), sch = schedule();
  const days = Array.from({ length: 14 }, (_, i) => Date.now() - (13 - i) * DAY);
  const max = Math.max(sch.minutesPerSession, ...days.map(d => (byDay[isoDay(d)] || 0) / 60000));
  const bars = days.map((d, i) => { const v = (byDay[isoDay(d)] || 0) / 60000, hgt = Math.round(120 * v / max); return `<g><rect x="${8 + i * 24}" y="${140 - hgt}" width="18" height="${hgt}" rx="3" fill="var(--accent)"/><text x="${17 + i * 24}" y="161" font-size="16" text-anchor="middle" fill="var(--ink2)">${new Date(d).getDate()}</text></g>`; }).join('');
  const tline = 140 - Math.round(120 * sch.minutesPerSession / max);
  const sessions = evs.filter(e => e.type === 'session_end').slice(-12).reverse();
  const legacy = evs.filter(e => e.type === 'legacy_session_v9').length;
  screen([h('h1', { text: T('My progress', 'मेरी प्रगति') }),
    card([h('h2', { text: T('Practice minutes — last 14 days', 'अभ्यास के मिनट — पिछले 14 दिन') }),
      h('div', { class: 'tablewrap', html: `<svg width="352" height="168" viewBox="0 0 352 168" role="img" aria-label="${T('Bar chart of practice minutes per day', 'हर दिन के अभ्यास मिनटों का चार्ट')}">${bars}<line x1="4" x2="348" y1="${tline}" y2="${tline}" stroke="var(--warm)" stroke-dasharray="5 4" stroke-width="2"/></svg>` }),
      h('p', { class: 'note', text: T('Dashed line: your daily aim of {m} minutes.', 'डैश वाली रेखा: आपका रोज़ का लक्ष्य {m} मिनट।', { m: sch.minutesPerSession }) })]),
    card([h('h2', { text: T('Recent activities', 'हाल की गतिविधियाँ') }), sessions.length ? h('ul', null, sessions.map(s => { const g = byId(s.game); return h('li', { text: dateLabel(s.ts, { day: 'numeric', month: 'short' }) + ' — ' + (g ? L(g.name) : s.game) + (s.completed ? ' ✓' : ' (' + T('saved part-way', 'बीच में सहेजा') + ')') }); })) : h('p', { text: T('No activities yet. Start with today\'s suggestion!', 'अभी कोई गतिविधि नहीं। आज के सुझाव से शुरू कीजिए!') }),
      legacy ? h('p', { class: 'note', text: T('{n} activities from the earlier version are kept in your records.', 'पिछले संस्करण की {n} गतिविधियाँ आपके रिकॉर्ड में रखी हैं।', { n: legacy }) }) : null]),
    h('p', { class: 'note', text: T('Your clinic team reviews the detailed results with you. These pages show practice, not test scores.', 'विस्तृत परिणाम आपकी क्लिनिक टीम आपके साथ देखेगी। ये पेज अभ्यास दिखाते हैं, जाँच के अंक नहीं।') })]);
}

/* ---------- help ---------- */
function help() {
  const qa = [[T('How long should I practise?', 'कितनी देर अभ्यास करें?'), T('About {m} minutes a day, {d} days a week, as your clinic suggested. Short breaks are fine.', 'क्लिनिक की सलाह अनुसार दिन में लगभग {m} मिनट, हफ़्ते में {d} दिन। बीच में आराम ठीक है।', { m: schedule().minutesPerSession, d: schedule().daysPerWeek })],
    [T('What if an activity feels too hard?', 'गतिविधि बहुत कठिन लगे तो?'), T('Press Help, then "Try an easier level". The app also makes things easier by itself when needed.', '"मदद" दबाएँ, फिर "आसान स्तर आज़माएँ"। ज़रूरत पड़ने पर ऐप ख़ुद भी आसान कर देता है।')],
    [T('Can a family member help?', 'क्या परिवार का कोई मदद कर सकता है?'), T('Yes. Turn on "A family member helps me" in Settings so the clinic knows.', 'हाँ। सेटिंग में "परिवार का कोई मदद करता है" चालू करें ताकि क्लिनिक को पता रहे।')],
    [T('Is this a test?', 'क्या यह जाँच है?'), T('No. These are practice exercises and do not give a diagnosis.', 'नहीं। ये अभ्यास हैं, इनसे कोई निदान नहीं होता।')],
    [T('I am feeling unwell or very confused.', 'मेरी तबीयत ठीक नहीं है या बहुत उलझन है।'), T('Stop the activity and talk to your family or your doctor. In an emergency call 112.', 'गतिविधि रोकें और परिवार या डॉक्टर से बात करें। आपात स्थिति में 112 पर फ़ोन करें।')]];
  screen([h('h1', { text: T('Help', 'मदद') }), ...qa.map(([q, a]) => card([h('h2', { text: q }), h('p', { text: a })])),
    h('p', { class: 'note', text: 'Brain Training Studio ' + APP_VERSION })]);
}

/* ---------- settings ---------- */
function settingsPage() {
  const s = settings.current(), me = store.profile();
  const row = (title, opts) => h('div', { class: 'field' }, [h('label', { text: title }), h('div', { class: 'opt' }, opts)]);
  const choice = (key, val, label) => btn((s[key] === val ? '✓ ' : '') + label, () => { settings.update({ [key]: val }); settingsPage(); }, { kind: s[key] === val ? 'primary' : 'secondary' });
  const theme = store.get('bts10:theme', 'light');
  screen([h('h1', { text: T('Settings', 'सेटिंग') }),
    row(T('Language', 'भाषा'), [btn((lang() === 'en' ? '✓ ' : '') + 'English', () => { setLang('en'); settingsPage(); }, { kind: lang() === 'en' ? 'primary' : 'secondary' }), btn((lang() === 'hi' ? '✓ ' : '') + 'हिंदी', () => { setLang('hi'); settingsPage(); }, { kind: lang() === 'hi' ? 'primary' : 'secondary' })]),
    /* 10.6 interface option (the clinic's choice is the default; the participant or caregiver may change it here) */
    row(T('How the screens look', 'स्क्रीन कैसी दिखे'), settings.UI_LEVELS.map(v => { const on = settings.uiLevel() === v, label = { standard: T('Standard', 'सामान्य'), simplified: T('Simpler', 'सरल'), supported: T('Step by step, with a helper', 'एक-एक कदम, सहायक के साथ') }[v];
      return btn((on ? '✓ ' : '') + label, () => { const from = settings.uiLevel(); settings.update({ ui: v }); record(base('interface_changed', { from, to: v, by: 'device' })); settingsPage(); }, { kind: on ? 'primary' : 'secondary', id: 'ui-' + v }); })),
    row(T('Text size', 'अक्षर का आकार'), [[1, 'A'], [1.15, 'A+'], [1.3, 'A++'], [1.5, 'A+++']].map(([v, l]) => choice('textScale', v, l))),
    row(T('Spoken instructions', 'बोलकर निर्देश'), [choice('voice', true, T('On', 'चालू')), choice('voice', false, T('Off', 'बंद'))]),
    row(T('Speech speed', 'आवाज़ की गति'), [choice('slowSpeech', false, T('Normal', 'सामान्य')), choice('slowSpeech', true, T('Slower', 'धीमी'))]),
    row(T('Button size', 'बटन का आकार'), [choice('largeTargets', false, T('Large', 'बड़े')), choice('largeTargets', true, T('Extra large', 'बहुत बड़े'))]),
    row(T('Picture size', 'चित्र का आकार'), [choice('pictureSize', 1, T('Normal', 'सामान्य')), choice('pictureSize', 1.25, T('Bigger', 'बड़े'))]),
    row(T('Movement on screen', 'स्क्रीन पर हलचल'), [choice('reduceMotion', null, T('Follow device', 'डिवाइस जैसा')), choice('reduceMotion', true, T('Less movement', 'कम हलचल'))]),
    row(T('A family member helps me', 'परिवार का कोई मदद करता है'), [choice('helper', false, T('No', 'नहीं')), choice('helper', true, T('Yes', 'हाँ'))]),
    row(T('Screen colours', 'स्क्रीन के रंग'), [btn((theme === 'light' ? '✓ ' : '') + T('Light', 'हल्का'), () => { store.set('bts10:theme', 'light'); document.documentElement.dataset.theme = 'light'; settingsPage(); }, { kind: theme === 'light' ? 'primary' : 'secondary' }), btn((theme === 'dark' ? '✓ ' : '') + T('Dark', 'गहरा'), () => { store.set('bts10:theme', 'dark'); document.documentElement.dataset.theme = 'dark'; settingsPage(); }, { kind: theme === 'dark' ? 'primary' : 'secondary' })]),
    card([h('h2', { text: T('Person and data', 'व्यक्ति और डेटा') }), h('p', { text: T('Signed in as {n} · clinic code {c}', '{n} के रूप में · क्लिनिक कोड {c}', { n: me.nickname, c: me.code || '—' }) }),
      h('div', { class: 'choices col' }, [
        btn(T('Switch person', 'व्यक्ति बदलें'), () => go('#/who'), { kind: 'secondary', icon: ICON.person }),
        btn(T('Sign out on this device', 'इस डिवाइस से साइन आउट'), () => { store.signOut(); go('#/who', true); }, { kind: 'secondary' }),
        btn(T('Remove my data from this device', 'मेरा डेटा इस डिवाइस से हटाएँ'), async () => {
          const v = await dialog({ title: T('Remove {n} from this device?', '{n} को इस डिवाइस से हटाएँ?', { n: me.nickname }), body: T('Progress stored on this device will be deleted. Records already sent to the clinic stay there; ask your clinic to delete those.', 'इस डिवाइस पर रखी प्रगति मिट जाएगी। क्लिनिक को भेजे गए रिकॉर्ड वहीं रहेंगे; उन्हें मिटाने के लिए क्लिनिक से कहें।'), options: [{ label: T('Keep my data', 'डेटा रखें'), value: 'no', kind: 'primary' }, { label: T('Yes, remove from this device', 'हाँ, इस डिवाइस से हटाएँ'), value: 'yes' }], dismissValue: 'no' });
          if (v === 'yes') { await sync.flush(); store.removeAccountFromDevice(me.id); go('#/who', true); }
        }, { kind: 'ghost' })
      ])]),
    DEV ? card([h('h2', { text: 'Development tools' }), h('p', { class: 'note', text: 'Mock backend; synthetic data only. Not shown in production.' }), h('div', { class: 'choices col' }, [
      btn('Reset mock clinic server', () => { mock.reset(); announce('Mock reset'); }, { kind: 'secondary' }),
      btn('Clear ALL local v10 data', () => { Object.keys(localStorage).filter(k => k.startsWith('bts10:')).forEach(k => localStorage.removeItem(k)); location.hash = '#/welcome'; location.reload(); }, { kind: 'ghost' })])]) : null
  ]);
}

/* ---------- refresh the plan from the clinic (weights, schedule) ---------- */
async function refreshPlan() {
  const me = store.profile(); if (!me || !me.code) return;
  const r = await sync.lookupCode(me.code);
  if (r.ok) { me.plan = r.plan; me.planInactive = false; store.saveProfile(me); }
  else if (r.error === 'inactive' || r.error === 'unknown') { me.planInactive = true; store.saveProfile(me); }
}

boot();
