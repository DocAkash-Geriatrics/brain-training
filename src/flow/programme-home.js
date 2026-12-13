/* Participant home for a clinician-approved programme (spec §24, §26, §27, §29). Extremely simple: one main action.
   No scores, percentiles, diagnostic labels, red crosses or streaks. English and Hindi. */
import { h } from '../core/dom.js';
import { T, L, lang, greeting, dateLabel } from '../core/i18n.js';
import * as speech from '../core/speech.js';
import { btn, card, ICON } from '../ui/components.js';
import { byId } from '../games/registry.js';
import { READINESS } from '../clinical/daily.js';
import * as PD from './programme-device.js';

const navRow = go => h('nav', { class: 'nav', 'aria-label': T('More', 'और') }, [
  btn(T('Other activities', 'दूसरी गतिविधियाँ'), () => go('#/activities'), { kind: 'secondary', icon: ICON.grid }),
  btn(T('My progress', 'मेरी प्रगति'), () => go('#/progress'), { kind: 'secondary', icon: ICON.chart }),
  btn(T('Help', 'मदद'), () => go('#/help'), { kind: 'secondary', icon: ICON.help }),
  btn(T('Settings', 'सेटिंग'), () => go('#/settings'), { kind: 'secondary', icon: ICON.gear })]);
const weekLabel = t => t.prescription.maintenance ? T('Your maintenance programme', 'आपका नियमित अभ्यास कार्यक्रम') : T('Week {n} of your programme', 'आपके कार्यक्रम का सप्ताह {n}', { n: t.week });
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
  const head = [hello, h('p', { class: 'note', text: dateLabel(Date.now()) })];
  if (t.notStarted) { screen([...head, card([h('p', { class: 'big', text: T('Your programme starts on {d}. You can try an activity before then if you like.', 'आपका कार्यक्रम {d} से शुरू होगा। चाहें तो उससे पहले कोई गतिविधि आज़मा सकते हैं।', { d: dateLabel(new Date(t.startDate + 'T12:00:00').getTime()) }) })], 'hero'), navRow(go)]); return; }
  head.push(h('p', { class: 'weeklabel', text: weekLabel(t) }));
  /* weekly duration question (needs the participant's agreement) */
  if (t.question) {
    const q = t.question, up = q.action === 'increase';
    screen([...head, card([h('h2', { text: up ? T('You have been practising well this week', 'इस सप्ताह आपने अच्छा अभ्यास किया') : T('A shorter daily plan?', 'रोज़ का छोटा अभ्यास?') }),
      h('p', { class: 'big', text: up ? T('Would you like to try about {n} minutes a day from now on? You can say no.', 'क्या आप अब से रोज़ लगभग {n} मिनट आज़माना चाहेंगे? आप मना भी कर सकते हैं।', { n: q.proposedMinutes }) : T('You asked for shorter sessions. Would you like your daily plan to be about {n} minutes?', 'आपने छोटे सत्र माँगे थे। क्या आपका रोज़ का अभ्यास लगभग {n} मिनट का हो?', { n: q.proposedMinutes }) }),
      h('div', { class: 'choices col' }, [btn(T('Yes, let us try', 'हाँ, आज़माते हैं'), () => { PD.answerQuestion(me, true); rerender(); }, { kind: 'primary', big: true }), btn(up ? T('No, keep it as it is', 'नहीं, जैसा है वैसा रखें') : T('No, keep my current plan', 'नहीं, अभी जैसा है वही रखें'), () => { PD.answerQuestion(me, false); rerender(); }, { kind: 'secondary', big: true })])], 'hero')]);
    return;
  }
  if (p.paused) { screen([...head, card([h('h2', { text: T('Your programme is paused', 'आपका कार्यक्रम अभी रुका हुआ है') }), h('p', { class: 'big', text: T('Your clinic has paused your planned activities for now. You can still do an optional activity if you feel like it.', 'आपके क्लिनिक ने अभी नियोजित गतिविधियाँ रोकी हैं। मन हो तो आप कोई वैकल्पिक गतिविधि कर सकते हैं।') })], 'hero'), navRow(go)]); return; }
  if (!p.scheduled) {
    screen([...head, card([h('h2', { text: T('Today is a planned rest day', 'आज आराम का दिन है') }), h('p', { class: 'big', text: p.dayType === 'optional_light' ? T('Rest is part of the programme. If you like, you can do a short, light activity.', 'आराम भी कार्यक्रम का हिस्सा है। चाहें तो कोई छोटी, हल्की गतिविधि कर सकते हैं।') : T('Rest is part of the programme. If you like, you can do an optional activity.', 'आराम भी कार्यक्रम का हिस्सा है। चाहें तो कोई वैकल्पिक गतिविधि कर सकते हैं।') })], 'hero'),
      card([weekView(t)]), h('nav', { class: 'nav' }, [btn(T('Optional activities', 'वैकल्पिक गतिविधियाँ'), () => go('#/activities'), { kind: 'secondary', icon: ICON.grid }), btn(T('My progress', 'मेरी प्रगति'), () => go('#/progress'), { kind: 'secondary', icon: ICON.chart }), btn(T('Help', 'मदद'), () => go('#/help'), { kind: 'secondary', icon: ICON.help }), btn(T('Settings', 'सेटिंग'), () => go('#/settings'), { kind: 'secondary', icon: ICON.gear })])]);
    return;
  }
  if (p.status && p.status !== 'OK') { screen([...head, card([h('p', { class: 'big', text: T('Your clinic is preparing your activity plan. Please check with your clinic.', 'आपका क्लिनिक आपकी गतिविधि योजना तैयार कर रहा है। कृपया अपने क्लिनिक से बात करें।') })]), navRow(go)]); return; }
  /* daily readiness check */
  if (!t.readiness) {
    screen([...head, card([h('h2', { id: 'readyq', text: T('How are you feeling today?', 'आज आप कैसा महसूस कर रहे हैं?') }),
      h('div', { class: 'choices col', role: 'group', 'aria-labelledby': 'readyq' }, READINESS.map(([v, lab], i) => btn(lang() === 'hi' ? lab[1] : lab[0], () => { PD.setReadiness(me, v); rerender(); }, { kind: i === 0 ? 'primary' : 'secondary', big: true })))], 'hero'), navRow(go)]);
    speech.say(greeting() + ', ' + me.nickname + '. ' + T('How are you feeling today?', 'आज आप कैसा महसूस कर रहे हैं?'));
    return;
  }
  if (t.readiness === 'rest' || p.revisedMinutes === 0) {
    screen([...head, card([h('h2', { text: T('Resting today is fine', 'आज आराम करना ठीक है') }), h('p', { class: 'big', text: T('Rest well. Your activities will be here whenever you are ready.', 'अच्छे से आराम कीजिए। जब आप तैयार हों, आपकी गतिविधियाँ यहीं मिलेंगी।') }),
      btn(T('I feel ready after all', 'अब मैं तैयार हूँ'), () => { PD.setReadiness(me, 'ready'); rerender(); }, { kind: 'ghost' })], 'hero'), card([weekView(t)]), navRow(go)]);
    return;
  }
  /* completed */
  if (t.allDone) {
    screen([...head, card([h('h2', { text: T('You have completed today\'s planned activities.', 'आपने आज की नियोजित गतिविधियाँ पूरी कर ली हैं।') }), h('p', { class: 'big', text: T('Well done. What would you like to do now?', 'शाबाश। अब आप क्या करना चाहेंगे?') }),
      h('div', { class: 'choices col' }, [btn(T('Finish for today', 'आज के लिए बस'), () => { screen([hello, card([h('p', { class: 'big', text: T('Thank you. See you next time!', 'धन्यवाद। फिर मिलेंगे!') })], 'hero'), btn(T('Back to home', 'होम पर वापस'), () => rerender(), { kind: 'ghost' })]); }, { kind: 'primary', big: true }),
        btn(T('Optional enjoyable practice', 'वैकल्पिक मज़ेदार अभ्यास'), () => go('#/activities'), { kind: 'secondary', big: true }),
        btn(T('Review my routine', 'मेरी दिनचर्या देखें'), () => go('#/routine'), { kind: 'secondary', big: true })])], 'hero'),
      t.optionalMinutesToday >= 30 ? h('p', { class: 'note', text: T('You have practised a lot today. Remember to take breaks and rest your eyes.', 'आज आपने काफ़ी अभ्यास किया है। बीच-बीच में आराम करना और आँखों को आराम देना याद रखें।') }) : null,
      card([weekView(t)])]);
    speech.say(T('You have completed today\'s planned activities.', 'आपने आज की नियोजित गतिविधियाँ पूरी कर ली हैं।'));
    return;
  }
  const b = t.next, g = byId(b.game), remaining = Math.max(1, Math.round((p.blocks || []).filter(x => !t.done.includes(x.ref)).reduce((a, x) => a + x.minutes, 0)));
  const part = b.part === 'retrieve' ? T('Now let us see what you remember from earlier.', 'अब देखते हैं कि पहले का क्या याद है।') : T('Let us practise: {d}.', 'आइए अभ्यास करें: {d}।', { d: L(g.domain).toLowerCase() });
  const start = () => { PD.startBlock(me, Object.assign({ game: b.game, mode: b.mode }, b), t.iso); go(`#/play/${b.game}/${b.mode}` + (b.part ? '/' + b.part : '')); };
  const shorter = () => { const opts = [5, 10].filter(m => m < p.revisedMinutes); if (!opts.length) opts.push(Math.max(3, Math.floor(p.revisedMinutes / 2)));
    screen([...head, card([h('h2', { text: T('How long would you like to practise today?', 'आज आप कितनी देर अभ्यास करना चाहेंगे?') }), h('div', { class: 'choices col' }, [...opts.map(m => btn(T('About {n} minutes', 'लगभग {n} मिनट', { n: m }), () => { PD.setShorter(me, m); rerender(); }, { kind: 'primary', big: true })), btn(T('Back', 'पीछे'), () => rerender(), { kind: 'ghost' })])], 'hero')]); };
  screen([...head, card([h('h2', { text: t.done.length ? T('Next activity', 'अगली गतिविधि') : T('Today\'s suggested activity', 'आज की सुझाई गई गतिविधि') }),
    h('div', { class: 'actrow', style: { border: 'none', padding: 0, background: 'transparent', cursor: 'default' } }, [h('div', { class: 'art', html: g.art() }), h('div', null, [h('strong', { class: 'actname', text: L(g.name).toUpperCase() }), h('span', { text: part })])]),
    h('p', { class: 'big', text: T('About {n} minutes today.', 'आज लगभग {n} मिनट।', { n: remaining }) }),
    btn(T('START MY ACTIVITY', 'मेरी गतिविधि शुरू करें'), start, { kind: 'primary', big: true, icon: ICON.play, id: 'startmine' }),
    p.revisedMinutes > 5 ? btn(T('I would like a shorter session', 'मुझे छोटा सत्र चाहिए'), shorter, { kind: 'secondary', id: 'shorter' }) : null,
    t.done.length ? h('p', { class: 'note', text: T('{a} of {b} parts done today. You can stop and come back later today.', 'आज {b} में से {a} हिस्से पूरे। चाहें तो रुककर आज बाद में फिर आ सकते हैं।', { a: t.done.length, b: p.blocks.length }) }) : null], 'hero'),
    card([weekView(t)]), navRow(go)]);
  speech.say(greeting() + ', ' + me.nickname + '. ' + weekLabel(t) + '. ' + T('Today\'s suggested activity is {g}.', 'आज की सुझाई गई गतिविधि है {g}।', { g: L(g.name) }));
}
/* "Review my routine": the plan in plain words */
export function routinePage({ me, screen, go }) {
  const P = me.plan.programme, c = P.config, names = [T('Monday', 'सोमवार'), T('Tuesday', 'मंगलवार'), T('Wednesday', 'बुधवार'), T('Thursday', 'गुरुवार'), T('Friday', 'शुक्रवार'), T('Saturday', 'शनिवार'), T('Sunday', 'रविवार')];
  const mins = PD.currentMinutes(me), games = [...new Set(P.activities.map(a => a.game))].map(byId).filter(Boolean);
  screen([h('h1', { text: T('My routine', 'मेरी दिनचर्या') }),
    card([h('p', { class: 'big', text: T('About {m} minutes a day, on these days:', 'रोज़ लगभग {m} मिनट, इन दिनों:', { m: mins }) }), h('ul', { class: 'big' }, c.preferredDays.map(d => h('li', { text: names[d] }))),
      c.sessionsPerDay > 1 ? h('p', { text: T('You can split the time into {n} short sessions during the day.', 'आप यह समय दिन में {n} छोटे हिस्सों में बाँट सकते हैं।', { n: c.sessionsPerDay }) }) : h('p', { text: T('You can stop and come back later the same day.', 'आप रुककर उसी दिन बाद में फिर आ सकते हैं।') })]),
    card([h('h2', { text: T('Your activities', 'आपकी गतिविधियाँ') }), h('ul', null, games.map(g => h('li', { text: L(g.name) + ' — ' + L(g.domain) })))]),
    h('p', { class: 'note', text: T('Your clinic chose these with you. Please talk to your clinic if you would like changes.', 'आपके क्लिनिक ने ये आपके साथ चुनी हैं। बदलाव चाहें तो क्लिनिक से बात करें।') }),
    btn(T('Back to home', 'होम पर वापस'), () => go('#/home'), { kind: 'primary', big: true })]);
}
