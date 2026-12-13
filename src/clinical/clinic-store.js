/* Clinic-side repository (spec §33): clinical records are kept apart from participant device data.
   Development/mock implementation in this browser (key bts10:clinicdb). The same async interface is what a secure
   backend must implement later (see docs/phase2/BACKEND_CONTRACT.md). Every list is append-only: nothing is edited
   or deleted; a change adds a new record that supersedes an earlier one. */
import * as store from '../core/store.js';
import { makeRecord } from './records.js';

const KEY = 'bts10:clinicdb';
const LISTS = ['profiles', 'status', 'assessments', 'cognitiveProfiles', 'suggestions', 'approvals', 'programmes', 'reviews', 'flags', 'durationTransitions', 'goals', 'resolutions', 'codes', 'discontinuations', 'schedules', 'pauses'];
export function db() { return store.get(KEY, null) || { schema: 'clinicdb-1', participants: {}, settings: {} }; }
const save = d => store.set(KEY, d);
export function reset() { store.del(KEY); }
function part(d, pid) { const p = d.participants[pid]; if (!p) throw new Error('unknown participant ' + pid); LISTS.forEach(l => { p[l] = p[l] || []; }); return p; }

export function newPid(d = db()) { let pid; do { pid = 'P' + Math.random().toString(36).slice(2, 8).toUpperCase(); } while (d.participants[pid]); return pid; }
export function createParticipant({ pseudonym, synthetic = false, now = Date.now() }) {
  const d = db(), pid = newPid(d);
  if (Object.values(d.participants).some(p => p.pseudonym === pseudonym)) throw new Error('That pseudonymous ID is already used');
  d.participants[pid] = { pid, pseudonym, createdAt: now, synthetic };
  LISTS.forEach(l => { d.participants[pid][l] = []; });
  save(d); return pid;
}
/* append any record kind to its list; returns the frozen record */
export function append(pid, list, kind, data, opts = {}) {
  if (!LISTS.includes(list)) throw new Error('unknown list ' + list);
  const d = db(), p = part(d, pid);
  const prev = opts.supersedes ? p[list].find(r => r.id === opts.supersedes) : null;
  const rec = makeRecord(kind, pid, data, Object.assign({}, opts, { version: prev ? prev.version + 1 : (opts.version || 1) }));
  p[list].push(rec); save(d); return rec;
}
export const list = (pid, l) => (db().participants[pid] || {})[l] || [];
export const latest = (pid, l, pred = () => true) => { const a = list(pid, l).filter(pred); return a.length ? a[a.length - 1] : null; };
export const participants = () => Object.values(db().participants);
export const participant = pid => db().participants[pid] || null;
export function setSetting(k, v) { const d = db(); d.settings[k] = v; save(d); }
export const setting = (k, dflt) => (db().settings[k] ?? dflt);
