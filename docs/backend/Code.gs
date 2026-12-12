/**
 * Brain Training Studio — Google Apps Script backend, version 10 (NOT DEPLOYED).
 * Review before use. Deploying this replaces nothing automatically: create a NEW deployment (or a new
 * Apps Script project bound to a NEW spreadsheet for testing) — never point development builds at the
 * production sheet. See docs/DEPLOYMENT.md.
 *
 * Secrets: the organiser key is read from Script Properties (Project settings → Script properties →
 * ORGANISER_KEY). It is never written in this file or in the public repository.
 *
 * Sheets (created on first use):
 *   Plans_v10   code | json | active | updated
 *   People_v10  pid | code | json | lastSync
 *   Events_v10  eid | pid | sid | ts | type | game | mode | phase | correct | rtMs | json
 * v9 sheets are left untouched; v9 clients keep working against the old deployment until switched.
 */
function orgKey_() { return PropertiesService.getScriptProperties().getProperty('ORGANISER_KEY') || ''; }
function sheet_(name, header) {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(header); sh.setFrozenRows(1); }
  return sh;
}
const PLANS = () => sheet_('Plans_v10', ['code', 'json', 'active', 'updated']);
const PEOPLE = () => sheet_('People_v10', ['pid', 'code', 'json', 'lastSync']);
const EVENTS = () => sheet_('Events_v10', ['eid', 'pid', 'sid', 'ts', 'type', 'game', 'mode', 'phase', 'correct', 'rtMs', 'json']);
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function rows_(sh) { const v = sh.getDataRange().getValues(); v.shift(); return v; }

function publicPlan_(p) { const c = JSON.parse(JSON.stringify(p)); delete c.label; delete c.scores; return c; }
function findPlan_(code) { const r = rows_(PLANS()).find(x => x[0] === code); return r ? JSON.parse(r[1]) : null; }

function doGet(e) {
  const q = e.parameter || {};
  if (q.plan) {
    const code = String(q.plan).toUpperCase().replace(/[^A-Z0-9]/g, '');
    const p = findPlan_(code);
    if (!p) return out_({ ok: false, error: 'unknown' });
    if (p.active === false) return out_({ ok: false, error: 'inactive' });
    return out_({ ok: true, plan: publicPlan_(p) });
  }
  if (q.key) {
    if (!orgKey_() || q.key !== orgKey_()) return out_({ ok: false, error: 'key' });
    const plans = rows_(PLANS()).map(r => JSON.parse(r[1]));
    const participants = rows_(PEOPLE()).map(r => JSON.parse(r[2]));
    const events = rows_(EVENTS()).slice(-20000).map(r => JSON.parse(r[10]));
    return out_({ ok: true, plans, participants, events });
  }
  return out_({ ok: false, error: 'bad_request' });
}

function doPost(e) {
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const body = JSON.parse(e.postData.contents || '{}');
    if (body.type === 'plan') {
      if (!orgKey_() || body.key !== orgKey_()) return out_({ ok: false, error: 'key' });
      const sh = PLANS(), all = sh.getDataRange().getValues();
      let code = String(body.plan.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (!code) code = 'K' + Utilities.getUuid().replace(/-/g, '').slice(0, 7).toUpperCase();
      const idx = all.findIndex((r, i) => i > 0 && r[0] === code);
      if (body.isNew && idx > 0) return out_({ ok: false, error: 'taken' });
      const plan = Object.assign({}, body.plan, { code: code, updated: Date.now() });
      const row = [code, JSON.stringify(plan), plan.active !== false, new Date()];
      if (idx > 0) sh.getRange(idx + 1, 1, 1, 4).setValues([row]); else sh.appendRow(row);
      return out_({ ok: true, code: code });
    }
    if (body.type === 'v10events') {
      if (!body.pid || !/^p[a-z0-9]+$/i.test(body.pid)) return out_({ ok: false, error: 'pid' });
      const prof = body.profile || {};
      if (prof.code && !findPlan_(prof.code)) return out_({ ok: false, error: 'unknown_code' });
      const ps = PEOPLE(), pr = ps.getDataRange().getValues(), pi = pr.findIndex((r, i) => i > 0 && r[0] === body.pid);
      const prow = [body.pid, prof.code || '', JSON.stringify(prof), new Date()];
      if (pi > 0) ps.getRange(pi + 1, 1, 1, 4).setValues([prow]); else ps.appendRow(prow);
      const es = EVENTS(), have = new Set(es.getRange(1, 1, Math.max(1, es.getLastRow()), 1).getValues().map(r => r[0]));
      const add = (body.events || []).slice(0, 300).filter(ev => ev && ev.eid && !have.has(ev.eid) && ev.pid === body.pid)
        .map(ev => [ev.eid, ev.pid, ev.sid || '', ev.ts || '', ev.type || '', ev.game || '', ev.mode || '', ev.phase || '', ev.correct == null ? '' : ev.correct, ev.rtMs == null ? '' : ev.rtMs, JSON.stringify(ev)]);
      if (add.length) es.getRange(es.getLastRow() + 1, 1, add.length, 11).setValues(add);
      return out_({ ok: true, stored: add.length });
    }
    return out_({ ok: false, error: 'bad_request' });
  } catch (err) { return out_({ ok: false, error: String(err) }); }
  finally { lock.releaseLock(); }
}
