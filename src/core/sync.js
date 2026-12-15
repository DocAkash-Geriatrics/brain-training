/* Data synchronisation. Events queue locally (outbox) and are sent when a connection is available.
   Backends:
   - mock:       a simulated clinic server inside this browser (src/dev/mock-backend.js). Never contacts Google.
   - appsscript: the production Google Apps Script (needs the v10 Code.gs in docs/backend/; NOT used on this branch). */
import { backendMode, BACKEND } from './config.js';
import * as store from './store.js';
import * as mock from '../dev/mock-backend.js';

let timer = null; let lastStatus = { ok: true, at: null, pending: 0 };
export function status() { return Object.assign({}, lastStatus, { pending: pendingCount() }); }
function pendingCount() { const id = store.currentId(); return id ? store.get(store.k(id, 'outbox'), []).length : 0; }
export function flushSoon() { clearTimeout(timer); timer = setTimeout(flush, 800); }
export const isOffline = () => offline();
const offline = () => (typeof navigator !== 'undefined' && navigator.onLine === false) || (typeof window !== 'undefined' && window.__BTS_OFFLINE__);

export async function flush() {
  { const pr = store.profile(); if (pr && pr.review) return (lastStatus = { ok: true, at: Date.now(), pending: 0, review: true }); }   // 10.6: the review environment's synthetic profile never sends anything
  const id = store.currentId(); if (!id) return lastStatus;
  const ids = store.get(store.k(id, 'outbox'), []); if (!ids.length) return (lastStatus = { ok: true, at: Date.now(), pending: 0 });
  if (offline()) return (lastStatus = { ok: false, at: Date.now(), pending: ids.length, error: 'offline' });
  const want = new Set(ids), evs = store.events(id).filter(e => want.has(e.eid)).slice(0, 300);
  try {
    await send({ type: 'v10events', pid: id, events: evs, profile: publicProfile(store.profile(id)) });
    const sent = new Set(evs.map(e => e.eid));
    store.set(store.k(id, 'outbox'), store.get(store.k(id, 'outbox'), []).filter(x => !sent.has(x)));
    lastStatus = { ok: true, at: Date.now(), pending: pendingCount() };
    if (lastStatus.pending) flushSoon();
  } catch (e) { lastStatus = { ok: false, at: Date.now(), pending: ids.length, error: String(e.message || e) }; setTimeout(flushSoon, 30000); }
  return lastStatus;
}
/* only pseudonymous fields leave the device */
function publicProfile(p) { return p ? { id: p.id, code: p.code, ageYears: p.ageYears || null, lang: p.lang, consent: p.consent, schedule: p.schedule || null, createdAt: p.createdAt } : null; }

async function send(body) {
  if (backendMode() === 'mock') return mock.receive(body);
  const r = await fetch(BACKEND.appsScriptUrl, { method: 'POST', body: JSON.stringify(body) });
  const j = await r.json(); if (!j.ok) throw new Error(j.error || 'server'); return j;
}
/* clinic code lookup: {ok, plan} or {ok:false, error:'unknown'|'inactive'|'network'} */
export async function lookupCode(code) {
  const c = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z0-9]{4,16}$/.test(c)) return { ok: false, error: 'unknown' };
  if (offline()) return { ok: false, error: 'network' };
  if (backendMode() === 'mock') return mock.lookupCode(c);
  try { const r = await fetch(BACKEND.appsScriptUrl + '?plan=' + encodeURIComponent(c)); return await r.json(); }
  catch (e) { return { ok: false, error: 'network' }; }
}
/* clinician */
export async function clinicLoad(orgKey) { if (backendMode() === 'mock') return mock.clinicLoad(orgKey); const r = await fetch(BACKEND.appsScriptUrl + '?key=' + encodeURIComponent(orgKey)); return r.json(); }
export async function clinicSavePlan(orgKey, plan, isNew) { const body = { type: 'plan', key: orgKey, plan, isNew }; return backendMode() === 'mock' ? mock.receive(body) : (await fetch(BACKEND.appsScriptUrl, { method: 'POST', body: JSON.stringify(body) })).json(); }
if (typeof window !== 'undefined') addEventListener('online', flushSoon);
