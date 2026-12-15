/* Accessibility settings (Section 2 and onboarding step 5). These are comfort adjustments only;
   they are never used to infer sensory or cognitive impairment. */
import * as store from './store.js';

export const DEFAULTS = {
  textScale: 1,        // 1, 1.15, 1.3, 1.5
  voice: true,         // spoken guidance
  slowSpeech: false,
  largeTargets: false, // targets grow from 56px to 72px
  helper: false,       // a family member is helping (recorded as caregiver assistance)
  reduceMotion: null,  // null = follow the device
  pictureSize: 1,      // 1 or 1.25 if pictures are hard to see
  ui: null             // 10.6 interface option chosen on this device: 'standard' | 'simplified' | 'supported' (null = the clinic's choice)
};
/* 10.6 patient interface options. Chosen by the clinician from support needs (never from MoCA, CANTAB or a diagnosis)
   and adjustable on the device by the participant or caregiver. */
export const UI_LEVELS = ['standard', 'simplified', 'supported'];
export function uiLevel() {
  const s = current(), p = store.profile();
  if (UI_LEVELS.includes(s.ui)) return s.ui;                    // the participant's or caregiver's choice on this device
  const c = p && p.plan && (p.plan.interface || (p.plan.programme && p.plan.programme.prefs && p.plan.programme.prefs.interface));
  return UI_LEVELS.includes(c) ? c : 'standard';                 // the clinic's choice, else Standard
}
export function current() {
  const p = store.profile();
  const dev = store.get('bts10:a11y', {});
  return Object.assign({}, DEFAULTS, dev, p && p.a11y || {});
}
export function update(patch) {
  const p = store.profile();
  if (p) { p.a11y = Object.assign({}, p.a11y || {}, patch); store.saveProfile(p); }
  else store.set('bts10:a11y', Object.assign({}, store.get('bts10:a11y', {}), patch));
  apply();
}
export function reducedMotion() {
  const s = current();
  if (s.reduceMotion != null) return !!s.reduceMotion;
  try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; }
}
export function apply() {
  const s = current(), r = document.documentElement;
  r.style.setProperty('--text-scale', s.textScale);
  r.style.setProperty('--target', s.largeTargets || uiLevel() === 'supported' ? '72px' : '56px');
  r.style.setProperty('--pic-scale', s.pictureSize);
  r.classList.toggle('reduce-motion', reducedMotion());
  const ui = uiLevel(); for (const l of UI_LEVELS) r.classList.toggle('ui-' + l, l === ui);
}
