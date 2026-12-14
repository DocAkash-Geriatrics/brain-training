/* 10.5: planned vs actual exposure metrics and completed-window engagement notifications. Reference dates are injected. */
import './setup.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayRecords, summarise } from '../../src/clinical/adherence.js';
import { reviewFlags, engagementWindows } from '../../src/clinical/flags.js';
import { addDays } from '../../src/clinical/programme.js';

let n = 0;
const rx = (d, sec, o = {}) => Object.assign({ eid: 'rx' + d, type: 'prescription', localDate: d, scheduled: sec > 0, plannedSeconds: sec }, o);
const end = (d, sec, o = {}) => Object.assign({ eid: 'e' + (++n), type: 'session_end', localDate: d, pathway: 'prescribed', completed: true, time: { activeMs: sec * 1000, guidedMs: 0 } }, o);
const REF = '2026-03-02';   // reference "today" (participant-local)
function twoWeeks(creditPerDay, planned = 1000, days = 7) {
  const evs = [];
  for (let i = 1; i <= 14; i++) { const d = addDays(REF, -i); const sch = (i - 1) % 7 < days; evs.push(rx(d, sch ? planned : 0)); if (sch && creditPerDay) evs.push(end(d, creditPerDay)); }
  return evs;
}
const flagged = evs => reviewFlags({ today: REF, programmeStart: '2026-01-05', days: dayRecords(evs), events: evs, approvals: [{ ts: Date.parse('2026-02-20') }] }).filter(f => f.code === 'engagement_low');

test('engagement boundary: 39.9 % flags, 40 % and 40.1 % do not (strict < 40)', () => {
  assert.equal(flagged(twoWeeks(399)).length, 1);
  assert.equal(flagged(twoWeeks(400)).length, 0);
  assert.equal(flagged(twoWeeks(401)).length, 0);
});
test('the window excludes the incomplete current day and stores its dates', () => {
  const evs = twoWeeks(300); evs.push(rx(REF, 1000)); evs.push(end(REF, 1000));   // today: full practice so far, must not count
  const f = flagged(evs)[0];
  assert.ok(f, 'flag raised from completed weeks'); assert.equal(f.windows[0].from, addDays(REF, -14)); assert.equal(f.windows[1].to, addDays(REF, -1));
  assert.deepEqual(f.windows.map(w => w.adherence), [30, 30]);
});
test('insufficient prescribed observations, onboarding and paused weeks are not evaluated', () => {
  assert.equal(flagged(twoWeeks(100, 1000, 3)).length, 0, 'only 3 training days per window');
  const evs = twoWeeks(100);
  assert.equal(reviewFlags({ today: REF, programmeStart: addDays(REF, -10), days: dayRecords(evs), events: evs, approvals: [{ ts: 0 }] }).filter(f => f.code === 'engagement_low').length, 0, 'onboarding');
  const paused = []; for (let i = 1; i <= 14; i++) { const d = addDays(REF, -i); paused.push(rx(d, 0, { paused: i <= 7, scheduled: i > 7 ? true : false, plannedSeconds: i > 7 ? 1000 : 0 })); }
  const w = engagementWindows(dayRecords(paused), REF, { programmeStart: '2026-01-05' });
  assert.equal(w[1].evaluable, false); assert.match(w[1].reason, /prescribed training day/);
});
test('reviewer scenario: completed windows 20 % and 30 % are flagged; the incomplete-window pair (12 %, 40 %) is not used', () => {
  const evs = []; for (let i = 1; i <= 14; i++) { const d = addDays(REF, -i); evs.push(rx(d, 1000)); evs.push(end(d, i <= 7 ? 300 : 200)); }
  const f = flagged(evs); assert.equal(f.length, 1); assert.deepEqual(f[0].windows.map(w => w.adherence), [20, 30]);
});
test('original vs revised-plan adherence use per-day caps; excess on one day never compensates for another', () => {
  const D1 = '2026-02-02', D2 = '2026-02-03';
  const evs = [rx(D1, 900), { eid: 'rv1', type: 'prescription_revised', localDate: D1, revisedSeconds: 300, source: 'participant' }, end(D1, 900), rx(D2, 900)];
  const s = summarise(dayRecords(evs), [D1, D2]);
  assert.equal(s.originalAdherence, 50);         // min(900,900) / 1800
  assert.equal(s.revisedAdherence, 25);          // min(900,300) / (300+900)
  assert.equal(s.rawPrescribedMinutes, 15);      // raw exposure kept even though credit is capped
  const over = summarise(dayRecords([rx(D1, 600), end(D1, 1800), rx(D2, 600)]), [D1, D2]);
  assert.equal(over.originalAdherence, 50, 'a long day cannot make up for a missed day');
  assert.ok(over.originalAdherence <= 100);
});
test('independent, caregiver-assisted, guided, optional and total engagement are separate raw measures', () => {
  const D = '2026-02-04';
  const evs = [rx(D, 900), end(D, 300), end(D, 240, { caregiverAssisted: true }), end(D, 0, { time: { activeMs: 0, guidedMs: 60000 } }), end(D, 600, { pathway: 'optional' }), end(D, 120, { pathway: 'free' })];
  const s = summarise(dayRecords(evs), [D]);
  assert.equal(s.independentMinutes, 6); assert.equal(s.assistedMinutes, 4); assert.equal(s.guidedMinutes, 1);
  assert.equal(s.optionalMinutes, 12); assert.equal(s.totalEngagementMinutes, 22); assert.equal(s.rawPrescribedMinutes, 10);
  assert.equal(s.originalAdherence, Math.round(1000 * 600 / 900) / 10);
});
test('unverified days (no device data at all) are distinguished from confirmed non-participation', () => {
  const A = '2026-02-05', B = '2026-02-06', Cd = '2026-02-07';
  const evs = [rx(A, 600, { backfilled: true }), rx(B, 600), { eid: 'r1', type: 'readiness', localDate: B, response: 'ready' }, rx(Cd, 600), end(Cd, 600)];
  const s = summarise(dayRecords(evs), [A, B, Cd]);
  assert.equal(s.unverifiedDays, 1); assert.equal(s.confirmedNonParticipationDays, 1);
  assert.equal(s.originalAdherence, Math.round(1000 / 3) / 10, 'the historical denominator is kept');
  assert.equal(s.verifiedDayAdherence, 50, 'adherence over days with device data is reported separately');
});
