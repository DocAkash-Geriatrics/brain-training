/* Versioned event model (Section 17). Every event carries the fields in docs/DATA_DICTIONARY.md.
   Raw trial events are stored separately from derived summaries (type 'session_summary').
   No names, contact details, speech transcripts or free text are written into events. */
import { APP_VERSION, DATA_SCHEMA } from './config.js';
import { lang } from './i18n.js';
import * as store from './store.js';
import * as settings from './settings.js';
import * as sync from './sync.js';

export function base(type, extra) {
  const p = store.profile();
  return Object.assign({
    schema: DATA_SCHEMA, eid: store.newId('e'), type, ts: Date.now(),
    pid: p ? p.id : null, appVersion: APP_VERSION, lang: lang()
  }, extra || {});
}
export function record(evs) {
  const list = Array.isArray(evs) ? evs : [evs];
  store.appendEvents(list);
  sync.flushSoon();
  return list;
}

/* A recorder for one run of one activity. */
export class SessionRecorder {
  constructor({ game, mode, algorithmVersion, level, tier }) {
    this.sid = store.newId('s'); this.game = game; this.mode = mode; this.algo = algorithmVersion; this.level = level; this.tier = tier;
    this.trialNo = 0; this.trials = [];
    const a = settings.current();
    record(base('session_start', this.common({ accessibility: { textScale: a.textScale, voice: a.voice, slowSpeech: a.slowSpeech, largeTargets: a.largeTargets, helper: a.helper, pictureSize: a.pictureSize } })));
  }
  common(extra) { return Object.assign({ sid: this.sid, game: this.game, mode: this.mode, algorithmVersion: this.algo, level: this.level, tier: this.tier, comprehension: this.comprehension || null, guidedScoring: !!this.guidedScoring }, extra || {}); }
  setLevel(level, tier) { this.level = level; this.tier = tier; }
  /* phase: 'demo' | 'guided' | 'comprehension' | 'scored' */
  trial(phase, data) {
    const ev = base('trial', this.common(Object.assign({
      phase, trial: phase === 'scored' ? ++this.trialNo : null, scored: phase === 'scored',
      stimulusId: null, presentation: null, correctResponse: null, responseCategory: null, correct: null,
      rtMs: null, omission: false, repetition: false, hints: 0, replays: 0, caregiverAssist: settings.current().helper, displayedLevel: this.displayProbe ? this.displayProbe() : null
    }, data)));
    if (phase === 'scored') this.trials.push(ev);
    record(ev); return ev;
  }
  event(type, data) { return record(base(type, this.common(data)))[0]; }
  finish({ completed, reason, ledger, summary }) {
    this.event('session_end', { completed, discontinuationReason: completed ? null : (reason || 'unspecified'), time: ledger });
    if (summary) this.event('session_summary', { derived: summary, scoredTrials: this.trials.length });
  }
}
