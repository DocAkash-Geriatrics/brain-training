/* Versioned local storage with several participants per device (shared-device support).
   Layout (schema 10):
     bts10:accounts      -> { schema, current, list:[{id, nickname, createdAt}] }
     bts10:<id>:profile  -> participant profile (pseudonymous)
     bts10:<id>:events   -> append-only event log (see docs/DATA_DICTIONARY.md)
     bts10:<id>:levels   -> last comfortable difficulty step per game mode
     bts10:<id>:anchors  -> Daily Anchors goals and check-ins
     bts10:<id>:outbox   -> events not yet synchronised
   v9 data (bts2-*) is imported once as a legacy participant; originals are left untouched. */
import { DATA_SCHEMA } from './config.js';

const MEM = {};
let lsOK = true;
try { const k = '__bts_t'; localStorage.setItem(k, '1'); localStorage.removeItem(k); } catch (e) { lsOK = false; }

export function get(key, dflt) {
  try { if (lsOK) { const v = localStorage.getItem(key); if (v != null) return JSON.parse(v); } } catch (e) {}
  return key in MEM ? MEM[key] : dflt;
}
export function set(key, val) {
  MEM[key] = val;
  try { if (lsOK) localStorage.setItem(key, JSON.stringify(val)); } catch (e) { /* quota or private mode: kept in memory */ }
}
export function del(key) { delete MEM[key]; try { if (lsOK) localStorage.removeItem(key); } catch (e) {} }
export const storageAvailable = () => lsOK;

export function newId(prefix = 'p') { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

/* ---- accounts ---- */
function accounts() { return get('bts10:accounts', { schema: DATA_SCHEMA, current: null, list: [] }); }
export function listAccounts() { return accounts().list; }
export function currentId() { return accounts().current; }
export function setCurrent(id) { const a = accounts(); a.current = id; set('bts10:accounts', a); }
export function signOut() { setCurrent(null); }
export function addAccount(profile) {
  const a = accounts();
  a.list = a.list.filter(x => x.id !== profile.id).concat([{ id: profile.id, nickname: profile.nickname, createdAt: profile.createdAt }]);
  a.current = profile.id; set('bts10:accounts', a);
  set(k(profile.id, 'profile'), profile);
}
export function removeAccountFromDevice(id) {
  const a = accounts(); a.list = a.list.filter(x => x.id !== id); if (a.current === id) a.current = null; set('bts10:accounts', a);
  ['profile', 'events', 'levels', 'anchors', 'outbox', 'resume'].forEach(n => del(k(id, n)));
}
export const k = (id, name) => `bts10:${id}:${name}`;

/* ---- current participant helpers ---- */
export function profile(id = currentId()) { return id ? get(k(id, 'profile'), null) : null; }
export function saveProfile(p) { set(k(p.id, 'profile'), p); const a = accounts(); const e = a.list.find(x => x.id === p.id); if (e) { e.nickname = p.nickname; set('bts10:accounts', a); } }
export function events(id = currentId()) { return id ? get(k(id, 'events'), []) : []; }
export function appendEvents(list, id = currentId()) {
  if (!id || !list.length) return;
  const cur = events(id), have = new Set(cur.map(e => e.eid));
  list = list.filter(e => { if (have.has(e.eid)) return false; have.add(e.eid); return true; });   // deterministic ids (e.g. ledger days) are never stored twice
  if (!list.length) return;
  const all = cur.concat(list);
  set(k(id, 'events'), all.length > 20000 ? all.slice(-20000) : all);
  set(k(id, 'outbox'), get(k(id, 'outbox'), []).concat(list.map(e => e.eid)));
}
export function levels(id = currentId()) { return id ? get(k(id, 'levels'), {}) : {}; }
export function saveLevels(v, id = currentId()) { if (id) set(k(id, 'levels'), v); }

/* ---- one-time import of v9 data ---- */
export function migrateV9() {
  if (get('bts10:migratedV9', false)) return null;
  set('bts10:migratedV9', true);
  const p9 = get('bts2-profile', null);
  const h9 = get('bts2-history', []);
  if (!p9 || !p9.name) return null;
  const plan9 = get('bts2-plan', null);
  const id = 'p' + 'v9' + Math.random().toString(36).slice(2, 10);
  const profile = {
    schema: DATA_SCHEMA, id, nickname: String(p9.name).slice(0, 40), ageYears: p9.age || null,
    lang: get('bts2-lang', 'en') === 'hi' ? 'hi' : 'en', code: plan9 && plan9.code || null, plan: plan9 || null,
    consent: null, /* v10 consent text differs, so it is asked again */
    a11y: {}, createdAt: p9.consentAt || Date.now(), migratedFrom: 'v9'
  };
  addAccount(profile);
  /* keep v9 game records as read-only legacy events: summary level only, not comparable with v10 trial data */
  const evs = (Array.isArray(h9) ? h9 : []).filter(r => r && r.ts && r.key).map(r => ({
    schema: DATA_SCHEMA, eid: newId('e'), type: 'legacy_session_v9', pid: id, ts: r.ts, game: r.key, mode: r.modeId || null,
    legacy: { headline: r.headline || null, metric: r.m || null, practice: !!r.practice, lang: r.lang || null }
  }));
  if (evs.length) set(k(id, 'events'), evs);
  return profile;
}
