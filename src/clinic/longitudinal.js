/* Longitudinal programme parts of the clinician dashboard. 10.3: synthetic-patient loader; 10.4 adds adherence,
   duration, follow-up, review flags and reports. */
import { h } from '../core/dom.js';
import { btn, card } from '../ui/components.js';
import { seedSynthetic } from '../dev/seed-clinic.js';
import { backendMode } from '../core/config.js';
const soon = (body, what) => body.append(h('p', { class: 'note', text: `${what}: available from version 10.4.` }));
export const adherenceTab = b => soon(b, 'Adherence and tolerance');
export const followupTab = b => soon(b, 'Follow-up schedule');
export const reportsTab = b => soon(b, 'Progress report');
export const allOpenFlags = () => [];
export function settingsExtra(box) {
  if (backendMode() !== 'mock') return;
  const out = h('p', { role: 'status' });
  box.append(card([h('h3', { text: 'Development: synthetic patients A–T' }), h('p', { class: 'small note', text: 'Loads 20 invented patients through the same pipeline (profile, suggestion, approval). Never use with real data.' }),
    btn('Load synthetic patients', () => { const m = seedSynthetic(); out.textContent = `Loaded ${m.length} synthetic patients.`; }, { kind: 'secondary' }), out]));
}
