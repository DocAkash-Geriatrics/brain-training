/* 10.5 schedule ledger, long absences, revisions, pauses, storage loss / device migration (simulated backend).
   Expected values are computed independently from the calendar (weekday, pause and segment rules), not with the ledger. */
import { clearStore } from './setup.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as store from '../../src/core/store.js';
import * as PD from '../../src/flow/programme-device.js';
import * as mock from '../../src/dev/mock-backend.js';
import { dedupe } from '../../src/clinical/adherence.js';
import { defaultConfig, addDays } from '../../src/clinical/programme.js';
import { plannedDay } from '../../src/clinical/ledger.js';

const START = '2026-01-05';   // a Monday
const at = (iso, h = 10) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, h, 0).getTime(); };
const ACTS = [['m2:names', 'primary'], ['m2:shopping', 'primary'], ['m3:digits', 'secondary'], ['m4:pictures', 'secondary'], ['m5:match', 'maintenance'], ['m8:medbox', 'functional'], ['m8:calendar', 'functional']]
  .map(([id, category]) => ({ id, game: id.split(':')[0], mode: id.split(':')[1], category, domains: [], eligible: true }));
function seg(from, v, cfgOver = {}, minutes = 15) {
  const config = Object.assign(defaultConfig({ startDate: START, template: 'mci', daysPerWeek: 6, minutes }), cfgOver);
  return { from, programmeVersion: v, scheduleVersion: v, config, activities: ACTS, allocation: { primary: 40, secondary: 25, maintenance: 15, functional: 20 }, minutes: config.minutes };
}
function device(id, timeline) {
  const me = { id, nickname: 'Syn', createdAt: 0, plan: { type: 'patient', clinicalPid: 'P-LEDGER', code: 'SYNCODE', programme: { version: 1, config: timeline.segments[0].config, timeline, activities: ACTS, prefs: { budget: timeline.segments[0].allocation } } } };
  store.addAccount(me); return me;
}
const rx = me => store.events(me.id).filter(e => e.type === 'prescription');
/* independent expectation: weekday in the segment's preferred days, not paused → minutes × 60 seconds */
function expected(timeline, iso) {
  let s = timeline.segments[0]; for (const x of timeline.segments) if (x.from <= iso) s = x;
  const [y, m, d] = iso.split('-').map(Number), wd = (new Date(y, m - 1, d).getDay() + 6) % 7;
  const paused = (timeline.pauses || []).some(p => iso >= p.from && iso <= p.to);
  const week = Math.floor((Date.UTC(y, m - 1, d) - Date.UTC(2026, 0, 5)) / 864e5 / 7) + 1, maint = week > s.config.plannedWeeks;
  const days = maint ? s.config.preferredDays.slice(0, s.config.maintenance.daysPerWeek) : s.config.preferredDays;
  const sched = days.includes(wd) && !paused;
  return sched ? (maint && s.config.maintenance.minutes ? s.config.maintenance.minutes : s.config.minutes) * 60 : 0;
}
const tl1 = () => ({ pid: 'P-LEDGER', startDate: START, segments: [seg(START, 1)], durations: [], pauses: [] });

for (const absence of [7, 30, 60, 61, 90, 120, 168, 365]) test(`absence of ${absence} days: every scheduled day is in the ledger exactly once, with its original plan`, () => {
  clearStore(); const tl = tl1(), me = device('d' + absence, tl);
  PD.today(me, at(addDays(START, 2)));                     // used the app on day 2
  PD.today(me, at(addDays(START, 2 + absence)));            // returns after the absence
  PD.today(me, at(addDays(START, 2 + absence), 18));        // opens again the same day: nothing new
  const ev = rx(me), dates = ev.map(e => e.localDate);
  assert.equal(new Set(dates).size, dates.length, 'no duplicate dates');
  assert.equal(ev.length, 3 + absence, 'one record per day from the start to today');
  for (const e of ev) assert.equal(e.plannedSeconds, expected(tl, e.localDate), e.localDate);
  for (const e of ev) assert.equal(e.eid, `rx|P-LEDGER|${e.localDate}`);
  assert.ok(ev.filter(e => e.backfilled).length >= absence - 1, 'absent days flagged as back-filled');
  /* blocks sum exactly to the planned seconds */
  for (const e of ev) assert.equal(e.blocks.reduce((a, b) => a + b.seconds, 0), e.plannedSeconds, e.localDate);
});
test('return after an authorised pause: paused days are recorded as paused, not missed', () => {
  clearStore(); const tl = tl1(); tl.pauses = [{ from: addDays(START, 10), to: addDays(START, 40), reason: 'synthetic admission', recordedAt: addDays(START, 9) }];
  const me = device('dp', tl); PD.today(me, at(addDays(START, 5))); PD.today(me, at(addDays(START, 50)));
  const ev = rx(me);
  for (const e of ev) { assert.equal(e.plannedSeconds, expected(tl, e.localDate)); if (e.localDate >= addDays(START, 10) && e.localDate <= addDays(START, 40)) assert.ok(!e.scheduled); }
  assert.ok(ev.some(e => e.paused), 'paused days present');
});
test('return after a programme revision: days before the revision keep the original schedule', () => {
  clearStore(); const tl = tl1(); tl.segments.push(seg(addDays(START, 30), 2, { daysPerWeek: 4, preferredDays: [0, 2, 4, 5], minutes: 10 }, 10));
  const me = device('dr', tl); PD.today(me, at(addDays(START, 5))); PD.today(me, at(addDays(START, 60)));
  const ev = rx(me);
  for (const e of ev) { assert.equal(e.plannedSeconds, expected(tl, e.localDate), e.localDate); assert.equal(e.scheduleVersion, e.localDate < addDays(START, 30) ? 1 : 2); }
  /* a later revision does not change earlier ledger days */
  const before = plannedDay(tl, addDays(START, 12)); tl.segments.push(seg(addDays(START, 70), 3, { minutes: 20 }, 20));
  assert.deepEqual(plannedDay(tl, addDays(START, 12)), before);
});
test('storage loss and device migration (simulated backend): history is reconstructed identically, without duplicates', async () => {
  clearStore(); const tl = tl1();
  const a = device('dA', tl); PD.today(a, at(addDays(START, 20)));
  const evA = store.events('dA');
  await mock.receive({ type: 'v10events', pid: 'dA', events: evA, profile: { id: 'dA', code: 'SYNCODE' } });
  /* an agreed duration change recorded by device A */
  await mock.receive({ type: 'v10events', pid: 'dA', events: [{ eid: 'dur1', type: 'duration_review', pid: 'dA', week: 3, action: 'increase', applied: true, to: 20, effectiveFrom: addDays(START, 21), scheduleVersion: 1, localDate: addDays(START, 21) }], profile: { id: 'dA', code: 'SYNCODE' } });
  /* device A's storage is lost; the participant registers on device B with the same code */
  for (const k of Object.keys(localStorage._mem)) if (k.startsWith('bts10:dA')) localStorage.removeItem(k);
  const d = mock;   // the simulated server keeps the plan under its code
  const db = store.get('bts10:mockdb'); db.plans.SYNCODE = { code: 'SYNCODE', type: 'patient', programme: { config: tl.segments[0].config, timeline: tl } }; store.set('bts10:mockdb', db);
  const look = await d.lookupCode('SYNCODE');
  assert.deepEqual(look.plan.deviceState.durations, [{ from: addDays(START, 21), minutes: 20, scheduleVersion: 1, source: 'participant' }]);
  const b = { id: 'dB', nickname: 'Syn', createdAt: 0, plan: Object.assign({ clinicalPid: 'P-LEDGER' }, look.plan, { programme: Object.assign({ version: 1, activities: ACTS, prefs: { budget: tl.segments[0].allocation } }, look.plan.programme) }) };
  store.addAccount(b); PD.today(b, at(addDays(START, 30)));
  const evB = store.events('dB');
  await mock.receive({ type: 'v10events', pid: 'dB', events: evB, profile: { id: 'dB', code: 'SYNCODE' } });
  const server = (await mock.clinicLoad('DEMO-ORGANISER')).events.filter(e => e.type === 'prescription');
  const dates = server.map(e => e.localDate);
  assert.equal(new Set(dates).size, dates.length, 'server has each date once');
  assert.equal(dates.length, 31);
  const byDate = Object.fromEntries(server.map(e => [e.localDate, e]));
  for (const e of evA.filter(x => x.type === 'prescription')) assert.equal(byDate[e.localDate].plannedSeconds, e.plannedSeconds, 'identical reconstruction ' + e.localDate);
  /* after the agreed change, device B plans 20 minutes on scheduled days */
  assert.equal(byDate[addDays(START, 22)].plannedSeconds, expected(tl, addDays(START, 22)) ? 1200 : 0);
  assert.equal(PD.currentMinutes(b, at(addDays(START, 30))), 20);
  assert.equal(dedupe([...evA, ...evB]).filter(e => e.type === 'prescription').length, 31);
});
test('refreshing the page does not duplicate the ledger or credit a block twice', () => {
  clearStore(); const tl = tl1(), me = device('dz', tl);
  const t = PD.today(me, at(START)); for (let i = 0; i < 3; i++) PD.today(me, at(START, 12 + i));
  assert.equal(rx(me).length, 1);
  const b = t.prescription.blocks[0]; PD.startBlock(me, b, START);
  store.appendEvents([{ eid: 'se1', type: 'session_end', pathway: 'prescribed', blockRef: b.ref, completed: true, localDate: START, time: { activeMs: b.seconds * 1000 } }], me.id);
  PD.startBlock(me, b, START);
  assert.equal(PD.takeActiveBlock(me, b.game, b.mode, b.part, at(START, 13)), null, 'a completed block is not run again for credit');
  const t2 = PD.today(me, at(START, 14));
  assert.equal(t2.progress.creditedSeconds, b.seconds); assert.ok(t2.next && t2.next.ref !== b.ref);
});
