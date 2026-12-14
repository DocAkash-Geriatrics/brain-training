/* Simulated clinic server for development. Data lives in this browser only (key bts10:mockdb).
   It mirrors the production Apps Script API so the app code is identical in both modes.
   Synthetic accounts and records only; nothing here is real patient data. */
import * as store from '../core/store.js';

export const DEMO_ORG_KEY = 'DEMO-ORGANISER';   // development only; the production key is never in this repository
const W = (o) => Object.assign({ m1: 1, m2: 1, m3: 1, m4: 1, m5: 1, m6: 1, m8: 1 }, o);
const SEED_PLANS = [
  { code: 'DEMOSUP1', label: 'Synthetic A (supported start)', type: 'patient', startTier: 'supported', weights: W({ m2: 4, m8: 3 }), focus: ['memory', 'daily'], schedule: { daysPerWeek: 5, minutesPerSession: 10 }, active: true },
  { code: 'DEMOSTD1', label: 'Synthetic B (standard start)', type: 'patient', startTier: 'standard', weights: W({ m3: 3, m4: 3 }), focus: ['working', 'executive'], schedule: { daysPerWeek: 5, minutesPerSession: 15 }, active: true },
  { code: 'FRIENDS', label: 'Friends test group (no assessment)', type: 'general', startTier: 'standard', weights: W({}), focus: [], schedule: { daysPerWeek: 3, minutesPerSession: 15 }, active: true },
  { code: 'OLDKEY99', label: 'Switched-off key', type: 'patient', startTier: 'standard', weights: W({}), focus: [], active: false }
];
function db() {
  let d = store.get('bts10:mockdb', null);
  if (!d) { d = { plans: {}, participants: {}, events: [] }; SEED_PLANS.forEach(p => { d.plans[p.code] = Object.assign({ created: Date.now(), updated: Date.now() }, p); }); seedSynthetic(d); store.set('bts10:mockdb', d); }
  return d;
}
const save = d => store.set('bts10:mockdb', d);
const delay = () => new Promise(r => setTimeout(r, 60));
function failing() { return typeof window !== 'undefined' && window.__BTS_SYNC_FAIL__; }

export async function lookupCode(code) {
  await delay();
  const p = db().plans[code];
  if (!p) return { ok: false, error: 'unknown' };
  if (p.active === false) return { ok: false, error: 'inactive' };
  const { label, scores, ...pub } = p;   // label and test scores never go to the device
  /* 10.5: earlier programme decisions recorded by any device using this code, so a new device (or one whose storage was
     cleared) reconstructs the same history. A production server must provide the same (see BACKEND_CONTRACT.md). */
  if (pub.programme) {
    const ids = new Set(Object.values(db().participants).filter(x => x.code === code).map(x => x.id));
    const evs = db().events.filter(e => ids.has(e.pid));
    const durations = evs.filter(e => e.type === 'duration_review' && e.applied && e.effectiveFrom).map(e => ({ from: e.effectiveFrom, minutes: e.to, scheduleVersion: e.scheduleVersion, source: 'participant' }));
    const history = evs.filter(e => e.type === 'duration_review').map(e => ({ week: e.week, action: e.action, applied: !!e.applied }));
    const reviewedWeek = history.reduce((m, h) => Math.max(m, h.week || 0), 0);
    pub.deviceState = { durations, history, reviewedWeek };
  }
  return { ok: true, plan: pub };
}
export async function receive(body) {
  await delay();
  if (failing()) throw new Error('simulated server failure');
  const d = db();
  if (body.type === 'plan') {
    if (body.key !== DEMO_ORG_KEY) return { ok: false, error: 'key' };
    const pl = body.plan; let code = String(pl.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (body.isNew && code && d.plans[code]) return { ok: false, error: 'taken' };
    if (!code) code = 'K' + Math.random().toString(36).slice(2, 9).toUpperCase();
    d.plans[code] = Object.assign({}, d.plans[code] || { created: Date.now() }, pl, { code, updated: Date.now() }); save(d);
    return { ok: true, code };
  }
  if (body.type === 'v10events') {
    d.participants[body.pid] = Object.assign({}, d.participants[body.pid] || {}, body.profile, { lastSync: Date.now() });
    const have = new Set(d.events.map(e => e.eid));
    body.events.forEach(e => { if (!have.has(e.eid)) d.events.push(e); });
    if (d.events.length > 40000) d.events = d.events.slice(-40000);
    save(d); return { ok: true };
  }
  return { ok: false, error: 'bad_request' };
}
export async function clinicLoad(key) {
  await delay();
  if (key !== DEMO_ORG_KEY) return { ok: false, error: 'key' };
  const d = db(); return { ok: true, plans: Object.values(d.plans), participants: Object.values(d.participants), events: d.events };
}
export function reset() { store.del('bts10:mockdb'); }

/* ---- synthetic participants with plausible records (for the clinician dashboard in development) ---- */
function seedSynthetic(d) {
  const now = Date.now(), DAY = 864e5;
  const people = [{ id: 'psynthA0001', code: 'DEMOSUP1', ageYears: 74 }, { id: 'psynthB0002', code: 'DEMOSTD1', ageYears: 68 }, { id: 'psynthC0003', code: 'FRIENDS', ageYears: 61 }];
  let n = 0;
  people.forEach((p, pi) => {
    d.participants[p.id] = { id: p.id, code: p.code, ageYears: p.ageYears, lang: pi === 0 ? 'hi' : 'en', consent: { version: 'synthetic', at: now - 20 * DAY }, createdAt: now - 20 * DAY, synthetic: true };
    for (let day = 18; day >= 0; day--) {
      if ((day + pi) % 3 === 1) continue;
      const ts = now - day * DAY + 10 * 3600e3, sid = 'ssyn' + (n++), game = ['m2', 'm3', 'm8', 'm1'][day % 4];
      const acc = Math.min(0.95, 0.55 + (18 - day) * 0.015 + pi * 0.05);
      const ev = (type, x) => d.events.push(Object.assign({ schema: 10, eid: 'esyn' + (n++), type, ts, pid: p.id, sid, game, mode: 'default', appVersion: 'synthetic', lang: 'en', synthetic: true }, x));
      ev('session_start', {});
      ev('session_end', { completed: true, time: { activeMs: (8 + (day % 5)) * 60000, idleMs: 30000, pausedMs: 0 } });
      ev('session_summary', { derived: { accuracy: { value: +acc.toFixed(2), status: 'ok' } }, scoredTrials: 16 });
    }
  });
}
