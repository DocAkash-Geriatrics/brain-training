/* Participant home for a clinician-approved programme (spec §24, §26, §27, §29). Extremely simple: one main action.
   No scores, percentiles, diagnostic labels, red crosses or streaks. English and Hindi. */
import { h } from '../core/dom.js';
import { T, L, lang, greeting, dateLabel } from '../core/i18n.js';
import * as speech from '../core/speech.js';
import { btn, card, ICON } from '../ui/components.js';
import { byId } from '../games/registry.js';
import { READINESS } from '../clinical/daily.js';
import * as PD from './programme-device.js';
import { plannedDay } from '../clinical/ledger.js';
import * as settings from '../core/settings.js';
import * as store from '../core/store.js';
import * as sync from '../core/sync.js';

/* 10.6 navigation by interface option: Standard shows all four; Simplified shows Help and folds the rest under
   "More options"; Supported shows only Help, with the rest under "More options (for the helper)". */
const navItems = go => [
  ['activities', btn(T('Other activities', 'दूसरी गतिविधियाँ'), () => go('#/activities'), { kind: 'secondary', icon: ICON.grid })],
  ['progress', btn(T('My progress', 'मेरी प्रगति'), () => go('#/progress'), { kind: 'secondary', icon: ICON.chart })],
  ['help', btn(T('Help', 'मदद'), () => go('#/help'), { kind: 'secondary', icon: ICON.help })],
  ['settings', btn(T('Settings', 'सेटिंग'), () => go('#/settings'), { kind: 'secondary', icon: ICON.gear })]];
export function navRow(go, level = settings.uiLevel()) {
  const items = navItems(go);
  if (level === 'standard') return h('nav', { class: 'nav', 'aria-label': T('More', 'और') }, items.map(x => x[1]));
  const help = items.find(x => x[0] === 'help')[1], rest = items.filter(x => x[0] !== 'help').map(x => x[1]);
  return h('nav', { class: 'nav navlite', 'aria-label': T('More', 'और') }, [help,
    h('details', { class: 'moreopts' }, [h('summary', { text: level === 'supported' ? T('More options (for the helper)', 'और विकल्प (सहायक के लिए)') : T('More options', 'और विकल्प') }), h('div', { class: 'nav' }, rest)])]);
}
const weekLabel = t => t.prescription.maintenance ? T('Your maintenance programme', 'आपका नियमित अभ्यास कार्यक्रम') : T('Week {n} of your programme', 'आपके कार्यक्रम का सप्ताह {n}', { n: t.week });
/* the participant has not practised for at least a week: a warm welcome back, never a mention of missed days */
function welcomeBack(me) {
  const ends = store.events(me.id).filter(e => e.type === 'session_end');
  if (!ends.length) return null;
  const last = Math.max(...ends.map(e => e.ts || 0));
  if (Date.now() - last < 7 * 864e5) return null;
  return h('p', { class: 'welcomeback', id: 'welcomeback', text: T('Welcome back, {n}. It is good to see you. We will start gently with today\'s plan.', 'फिर से स्वागत है, {n}। आपको देखकर अच्छा लगा। आज की योजना से आराम से शुरू करते हैं।', { n: me.nickname }) });
}
/* calm offline note; nothing technical */
function offlineNote() {
  const st = sync.status();
  if (!st.pending || !sync.isOffline()) return null;
  return h('p', { class: 'note', id: 'offlinenote', text: T('No internet at the moment. Your practice is saved on this device and will be sent later.', 'अभी इंटरनेट नहीं है। आपका अभ्यास इसी डिवाइस पर सहेजा गया है और बाद में भेज दिया जाएगा।') });
}
/* weekly view: practised days get a tick; nothing is marked as failed */
function weekView(t) {
  return h('div', null, [h('div', { class: 'week', 'aria-label': T('This programme week', 'इस सप्ताह') }, t.days.map(d => h('div', {
    class: (d.practised ? 'done' : '') + (d.today ? ' today' : '') + (!d.scheduled ? ' rest' : ''),
    text: new Date(d.date + 'T12:00:00').toLocaleDateString(lang() === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'narrow' }) + (d.practised ? ' ✓' : !d.scheduled ? ' ·' : ''),
    'aria-label': new Date(d.date + 'T12:00:00').toLocaleDateString(lang() === 'hi' ? 'hi-IN' : 'en-IN', { weekday: 'long' }) + ': ' + (d.practised ? T('practised', 'अभ्यास किया') : !d.scheduled ? T('rest day', 'आराम का दिन') : d.future ? T('coming up', 'आने वाला') : T('open', 'खुला'))
  }))), h('p', { class: 'note', text: T('A day without practice is fine — just carry on when you can.', 'कोई दिन अभ्यास न हो तो कोई बात नहीं — जब हो सके, फिर से शुरू करें।') })]);
}
export function programmeHome({ me, screen, go, rerender }) {
  const t = PD.today(me), p = t.prescription, hello = h('h1', { text: greeting() + ', ' + me.nickname });
  const level = settings.uiLevel();
  const head = [hello];
  if (t.notStarted) { screen([...head, card([h('p', { class: 'big', text: T('Your programme starts on {d}. You can try an activity before then if you like.', 'आपका कार्यक्रम {d} से शुरू होगा। चाहें तो उससे पहले कोई गतिविधि आज़मा सकते हैं।', { d: dateLabel(new Date(t.startDate + 'T12:00:00').getTime()) }) })], 'hero'), navRow(go)]); return; }
  head.push(h('p', { class: 'weeklabel' }, [level === 'standard' ? h('span', { class: 'datelabel', text: dateLabel(Date.now()) + ' · ' }) : null, h('span', { text: weekLabel(t) })]), welcomeBack(me));
  /* weekly duration question (needs the participant's agreement) */
  if (t.question) {
    const q = t.question, up = q.action === 'increase';
    screen([...head, card([h('h2', { text: up ? T('You have been practising well this week', 'इस सप्ताह आपने अच्छा अभ्यास किया') : T('A shorter daily plan?', 'रोज़ का छोटा अभ्यास?') }),
      h('p', { class: 'big', text: up ? T('Would you like to try about {n} minutes a day from now on? You can say no.', 'क्या आप अब से रोज़ लगभग {n} मिनट आज़माना चाहेंगे? आप मना भी कर सकते हैं।', { n: q.proposedMinutes }) : T('You asked for shorter sessions. Would you like your daily plan to be about {n} minutes?', 'आपने कम समय के लिए कहा था। क्या आपका रोज़ का अभ्यास लगभग {n} मिनट का हो?', { n: q.proposedMinutes }) }),
      h('div', { class: 'choices col' }, [btn(T('Yes, let us try', 'हाँ, आज़माते हैं'), () => { PD.answerQuestion(me, true); rerender(); }, { kind: 'primary', big: true }), btn(up ? T('No, keep it as it is', 'नहीं, जैसा है वैसा रखें') : T('No, keep my current plan', 'नहीं, अभी जैसा है वही रखें'), () => { PD.answerQuestion(me, false); rerender(); }, { kind: 'secondary', big: true })])], 'hero')]);
    return;
  }
  if (p.paused) { screen([...head, card([h('h2', { text: T('Your programme is paused', 'आपका कार्यक्रम अभी रुका हुआ है') }), h('p', { class: 'big', text: T('Your clinic has paused your planned activities for now. You can still do an optional activity if you feel like it.', 'आपके क्लिनिक ने अभी नियोजित गतिविधियाँ रोकी हैं। मन हो तो आप अपनी पसंद की कोई गतिविधि कर सकते हैं।') })], 'hero'), navRow(go)]); return; }
  if (!p.scheduled) {
    screen([...head, card([h('h2', { text: T('Today is a planned rest day', 'आज आराम का दिन है') }), h('p', { class: 'big', text: p.dayType === 'optional_light' ? T('Rest is part of the programme. If you like, you can do a short, light activity.', 'आराम भी कार्यक्रम का हिस्सा है। चाहें तो कोई छोटी, हल्की गतिविधि कर सकते हैं।') : T('Rest is part of the programme. If you like, you can do an optional activity.', 'आराम भी कार्यक्रम का हिस्सा है। मन हो तो अपनी पसंद की कोई गतिविधि कर सकते हैं।') })], 'hero'),
      level === 'standard' ? card([weekView(t)]) : null, level === 'standard' ? h('nav', { class: 'nav' }, [btn(T('Optional activities', 'अपनी पसंद की गतिविधियाँ'), () => go('#/activities'), { kind: 'secondary', icon: ICON.grid }), btn(T('My progress', 'मेरी प्रगति'), () => go('#/progress'), { kind: 'secondary', icon: ICON.chart }), btn(T('Help', 'मदद'), () => go('#/help'), { kind: 'secondary', icon: ICON.help }), btn(T('Settings', 'सेटिंग'), () => go('#/settings'), { kind: 'secondary', icon: ICON.gear })]) : navRow(go)]);
    return;
  }
  if (p.status && p.status !== 'OK') { screen([...head, card([h('p', { class: 'big', text: T('Your clinic is preparing your activity plan. Please check with your clinic.', 'आपका क्लिनिक आपकी गतिविधि योजना तैयार कर रहा है। कृपया अपने क्लिनिक से बात करें।') })]), navRow(go)]); return; }
  /* daily readiness check */
  if (!t.readiness) {
    screen([...head, card([h('h2', { id: 'readyq', text: T('How are you feeling today?', 'आज आप कैसा महसूस कर रहे हैं?') }),
      h('div', { class: 'choices col', role: 'group', 'aria-labelledby': 'readyq' }, READINESS.filter(([v]) => level === 'standard' || v !== 'easier').map(([v, lab], i) => btn(lang() === 'hi' ? lab[1] : lab[0], () => { PD.setReadiness(me, v); rerender(); }, { kind: i === 0 ? 'primary' : 'secondary', big: true }))),
      level === 'supported' ? helperTip(me) : null], 'hero'), offlineNote(), navRow(go)]);
    speech.say(greeting() + ', ' + me.nickname + '. ' + T('How are you feeling today?', 'आज आप कैसा महसूस कर रहे हैं?'));
    return;
  }
  if (t.readiness === 'rest' || p.revisedMinutes === 0) {
    screen([...head, card([h('h2', { text: T('Resting today is fine', 'आज आराम करना ठीक है') }), h('p', { class: 'big', text: T('Rest well. Your activities will be here whenever you are ready.', 'अच्छे से आराम कीजिए। जब आप तैयार हों, आपकी गतिविधियाँ यहीं मिलेंगी।') }),
      btn(T('I feel ready after all', 'अब मैं तैयार हूँ'), () => { PD.setReadiness(me, 'ready'); rerender(); }, { kind: 'ghost' })], 'hero'), level === 'standard' ? card([weekView(t)]) : null, navRow(go)]);
    return;
  }
  /* completed */
  if (t.allDone) {
    screen([...head, card([h('h2', { text: T('You have completed today\'s planned activities.', 'आपने आज की नियोजित गतिविधियाँ पूरी कर ली हैं।') }), h('p', { class: 'big', text: T('Well done. What would you like to do now?', 'बहुत बढ़िया। अब आप क्या करना चाहेंगे?') }),
      h('div', { class: 'choices col' }, [btn(T('Finish for today', 'आज के लिए बस'), () => { screen([hello, card([h('p', { class: 'big', text: T('Thank you. See you next time!', 'धन्यवाद। फिर मिलेंगे!') })], 'hero'), btn(T('Back to home', 'होम पर वापस'), () => rerender(), { kind: 'ghost' })]); }, { kind: 'primary', big: true }),
        level !== 'supported' ? btn(T('Optional enjoyable practice', 'अपनी पसंद का मज़ेदार अभ्यास'), () => go('#/activities'), { kind: 'secondary', big: true }) : null,
        level === 'standard' ? btn(T('Review my routine', 'मेरी दिनचर्या देखें'), () => go('#/routine'), { kind: 'secondary', big: true }) : null])], 'hero'),
      card([progressLine(t.progress, true), level === 'standard' ? dayLists(t) : null]), optionalLine(t.progress),
      t.optionalMinutesToday >= 30 ? h('p', { class: 'note', text: T('You have practised a lot today. Remember to take breaks and rest your eyes.', 'आज आपने काफ़ी अभ्यास किया है। बीच-बीच में आराम करना और आँखों को आराम देना याद रखें।') }) : null,
      level === 'standard' ? card([weekView(t)]) : null, offlineNote(), level === 'standard' ? null : navRow(go)]);
    speech.say(T('You have completed today\'s planned activities.', 'आपने आज की नियोजित गतिविधियाँ पूरी कर ली हैं।'));
    return;
  }
  const b = t.next, g = byId(b.game), pr = t.progress;
  const part = b.part === 'retrieve' ? T('Now let us see what you remember from earlier.', 'अब देखते हैं कि पहले का क्या याद है।') : T('Let us practise: {d}.', 'आइए अभ्यास करें: {d}।', { d: L(g.domain).toLowerCase() });
  const start = () => { PD.startBlock(me, Object.assign({ game: b.game, mode: b.mode }, b), t.iso); go(`#/play/${b.game}/${b.mode}` + (b.part ? '/' + b.part : '')); };
  const shorter = () => { const opts = [5, 10].filter(m => m * 60 < p.revisedSeconds); if (!opts.length) opts.push(Math.max(3, Math.floor(p.revisedSeconds / 120)));
    screen([...head, card([h('h2', { text: T('How long would you like to practise today?', 'आज आप कितनी देर अभ्यास करना चाहेंगे?') }), h('div', { class: 'choices col' }, [...opts.map(m => btn(T('About {n} minutes', 'लगभग {n} मिनट', { n: m }), () => { PD.setShorter(me, m); rerender(); }, { kind: 'primary', big: true })), btn(T('Back', 'पीछे'), () => rerender(), { kind: 'ghost' })])], 'hero')]); };
  const started = t.done.length > 0 || pr.rawPrescribedSeconds >= 30;
  /* split sessions: which short part of the day the next activity belongs to */
  const sess = p.sessions && p.sessions.length > 1 ? p.sessions.findIndex(sx => sx.includes(b.ref)) + 1 : 0;
  const later = () => screen([hello, card([h('h2', { text: T('See you later today', 'आज बाद में मिलते हैं') }), progressLine(pr),
    h('p', { class: 'big', text: T('Your progress is saved. When you come back, you will continue from the next activity.', 'आपकी प्रगति सहेज ली गई है। लौटने पर आप अगली गतिविधि से आगे बढ़ेंगे।') }),
    btn(T('Back to home', 'होम पर वापस'), () => rerender(), { kind: 'ghost' })], 'hero')]);
  /* 10.6 layout: the primary action first; this activity's length is labelled separately from the day's remaining total */
  const thisMin = Math.max(1, Math.round(b.seconds / 60));
  const hero = card([h('h2', { text: started ? T('Next activity', 'अगली गतिविधि') : T('Today\'s suggested activity', 'आज की सुझाई गई गतिविधि') }),
    sess ? h('p', { class: 'weeklabel', text: T('Part {a} of {b} for today', 'आज का भाग {a} / {b}', { a: sess, b: p.sessions.length }) }) : null,
    h('div', { class: 'actrow', style: { border: 'none', padding: 0, background: 'transparent', cursor: 'default' } }, [h('div', { class: 'art', html: g.art() }), h('div', null, [h('strong', { class: 'actname', text: L(g.name).toUpperCase() }), h('span', { text: part })])]),
    h('p', { class: 'thisact', id: 'thisactivity', text: T('This activity: about {n} minutes', 'यह गतिविधि: लगभग {n} मिनट', { n: thisMin }) }),
    btn(started ? T('CONTINUE MY ACTIVITIES', 'मेरी गतिविधियाँ जारी रखें') : T('START MY ACTIVITY', 'मेरी गतिविधि शुरू करें'), start, { kind: 'primary', big: true, icon: ICON.play, id: 'startmine' }),
    started ? btn(T('Come back later', 'बाद में आऊँगा'), later, { kind: 'secondary', id: 'later' }) : null,
    level === 'supported' ? helperTip(me) : null], 'hero');
  const plan = started
    ? card([progressLine(pr)], 'progresscard')
    : card([h('p', { class: 'plantitle', text: T('Today\'s whole plan', 'आज की पूरी योजना') }), h('p', { class: 'big', id: 'todaymins', text: T('About {n} minutes today.', 'आज लगभग {n} मिनट।', { n: Math.max(1, Math.round(pr.targetSeconds / 60)) }) }),
        level !== 'supported' && p.revisedSeconds > 300 ? btn(T('I would like a shorter session', 'आज थोड़ा कम समय चाहिए'), shorter, { kind: 'secondary', id: 'shorter' }) : null], 'plancard');
  const lists = level === 'standard' ? card([dayLists(t)]) : level === 'simplified' ? h('details', { class: 'card moreopts' }, [h('summary', { text: T('See today\'s activities', 'आज की गतिविधियाँ देखें') }), dayLists(t)]) : null;
  screen([...head, hero, plan, lists, optionalLine(pr), level === 'standard' ? card([weekView(t)]) : null, offlineNote(), navRow(go)]);
  speech.say(greeting() + ', ' + me.nickname + '. ' + (started ? progressText(pr) : weekLabel(t) + '. ' + T('Today\'s suggested activity is {g}.', 'आज की सुझाई गई गतिविधि है {g}।', { g: L(g.name) })));
}
/* "5 of 15 minutes completed today." / "10 minutes remaining." */
const mins = s => Math.floor(s / 60);
function progressText(pr, allDone = false) {
  const done = Math.min(mins(pr.creditedSeconds), mins(pr.targetSeconds)), total = Math.round(pr.targetSeconds / 60), left = Math.max(0, total - done);
  /* 10.6: when every planned activity is finished (sometimes faster than planned) no "minutes remaining" is shown */
  if (allDone) return T('All of today\'s activities are done. You practised for about {a} minutes.', 'आज की सारी गतिविधियाँ पूरी हो गईं। आपने लगभग {a} मिनट अभ्यास किया।', { a: Math.max(1, mins(pr.rawPrescribedSeconds)) });
  return T('{a} of {b} minutes completed today.', 'आज {b} में से {a} मिनट पूरे हुए।', { a: done, b: total }) + ' ' + (left ? T('{n} minutes remaining.', '{n} मिनट बाकी हैं।', { n: left }) : '');
}
function progressLine(pr, allDone = false) {
  const total = Math.max(1, pr.targetSeconds), frac = allDone ? 1 : Math.min(1, pr.creditedSeconds / total);
  return h('div', { class: 'dayprogress' }, [h('p', { class: 'big', id: 'progresstext', text: progressText(pr, allDone) }),
    h('div', { class: 'pbar', role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': Math.round(total / 60), 'aria-valuenow': Math.min(mins(pr.creditedSeconds), Math.round(total / 60)), 'aria-label': T('Minutes completed today', 'आज पूरे हुए मिनट') }, [h('i', { style: { width: Math.round(frac * 100) + '%' } })])]);
}
function optionalLine(pr) {
  if (pr.optionalSeconds < 60) return null;
  return h('p', { class: 'note', id: 'optionaltoday', text: T('Optional practice today: {n} minutes (extra, not part of your plan).', 'आज अपनी पसंद से किया अभ्यास: {n} मिनट (योजना से अलग, अतिरिक्त)।', { n: mins(pr.optionalSeconds) }) });
}
const blockName = b => { const g = byId(b.game), m = g && g.modes.find(x => x.id === b.mode); return (g ? L(g.name) : b.game) + (m ? ' — ' + L(m.name) : '') + (b.part === 'learn' ? T(' (learning)', ' (सीखना)') : b.part === 'retrieve' ? T(' (remembering later)', ' (बाद में याद करना)') : ''); };
function dayLists(t) {
  const p = t.prescription, done = p.blocks.filter(b => t.done.includes(b.ref)), left = p.blocks.filter(b => !t.done.includes(b.ref));
  return h('div', { class: 'daylists' }, [
    h('h3', { text: T('Today\'s activities', 'आज की गतिविधियाँ') }),
    done.length ? h('ul', { class: 'donelist', 'aria-label': T('Completed', 'पूरी हुईं') }, done.map(b => h('li', { text: '✓ ' + blockName(b) }))) : null,
    left.length ? h('ul', { class: 'leftlist', 'aria-label': T('Still to do', 'अभी बाकी') }, left.map(b => h('li', { text: '○ ' + blockName(b) + ' · ' + T('about {n} min', 'लगभग {n} मिनट', { n: Math.max(1, Math.round(b.seconds / 60)) }) }))) : null]);
}
/* "Review my routine": the plan in plain words */
export function routinePage({ me, screen, go }) {
  const P = me.plan.programme, c = P.config, names = [T('Monday', 'सोमवार'), T('Tuesday', 'मंगलवार'), T('Wednesday', 'बुधवार'), T('Thursday', 'गुरुवार'), T('Friday', 'शुक्रवार'), T('Saturday', 'शनिवार'), T('Sunday', 'रविवार')];
  const mins = PD.currentMinutes(me), games = [...new Set(P.activities.map(a => a.game))].map(byId).filter(Boolean);
  screen([h('h1', { text: T('My routine', 'मेरी दिनचर्या') }),
    card([h('p', { class: 'big', text: T('About {m} minutes a day, on these days:', 'रोज़ लगभग {m} मिनट, इन दिनों:', { m: mins }) }), h('ul', { class: 'big' }, c.preferredDays.map(d => h('li', { text: names[d] }))),
      c.sessionsPerDay > 1 ? h('p', { text: T('You can split the time into {n} short sessions during the day.', 'आप यह समय दिन में {n} छोटे हिस्सों में बाँट सकते हैं।', { n: c.sessionsPerDay }) }) : h('p', { text: T('You can stop and come back later the same day.', 'आप रुककर उसी दिन बाद में फिर आ सकते हैं।') })]),
    weekPlanCard(me),
    card([h('h2', { text: T('Your activities', 'आपकी गतिविधियाँ') }), h('ul', null, games.map(g => h('li', { text: L(g.name) + ' — ' + L(g.domain) })))]),
    h('p', { class: 'note', text: T('Your clinic chose these with you. Please talk to your clinic if you would like changes.', 'आपके क्लिनिक ने ये आपके साथ चुनी हैं। बदलाव चाहें तो क्लिनिक से बात करें।') }),
    btn(T('Back to home', 'होम पर वापस'), () => go('#/home'), { kind: 'primary', big: true })]);
}
/* this programme week, day by day (the same weekly plan the home screen uses) */
function weekPlanCard(me) {
  const t = PD.today(me), tl = PD.timeline(me), loc = lang() === 'hi' ? 'hi-IN' : 'en-IN';
  return card([h('h2', { text: T('This week', 'इस सप्ताह') }), h('ul', { class: 'weekplan', id: 'weekplan' }, t.days.map(d => {
    const q = plannedDay(tl, d.date), label = new Date(d.date + 'T12:00:00').toLocaleDateString(loc, { weekday: 'long', day: 'numeric', month: 'short' });
    const what = !q.scheduled ? (q.paused ? T('paused', 'रुका हुआ') : T('rest day', 'आराम का दिन')) : T('about {n} minutes', 'लगभग {n} मिनट', { n: Math.round(q.plannedSeconds / 60) }) + ': ' + [...new Set(q.blocks.map(b => { const g = byId(b.game), m = g && g.modes.find(x => x.id === b.mode); return m ? L(m.name) : b.activity; }))].join(', ');
    return h('li', { class: d.today ? 'today' : '' }, [h('strong', { text: label + (d.today ? ' — ' + T('today', 'आज') : '') }), h('span', { text: ' · ' + what })]);
  }))]);
}
/* Supported interface: plain guidance for the person helping (no clinical terms) */
function helperTip(me) {
  return h('p', { class: 'helpertip', id: 'helpertip', text: T('For the helper: please sit with {n}. Read the instructions aloud and let {n} choose the answers. Tap the green button when you are both ready.', 'सहायक के लिए: कृपया {n} के साथ बैठिए। निर्देश पढ़कर सुनाइए और जवाब {n} को ही चुनने दीजिए। दोनों तैयार हों तो हरा बटन दबाइए।', { n: me.nickname }) });
}
