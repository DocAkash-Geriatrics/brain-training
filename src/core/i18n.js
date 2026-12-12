/* English / Hindi. Strings live next to the code that uses them as T('English', 'हिंदी') pairs, so each pair can be
   reviewed in place; `npm run strings` (tools/extract-strings.mjs) exports every pair to docs/translations.csv for
   review by a native Hindi-speaking clinician. All Hindi is FLAGGED FOR REVIEW. */
import * as store from './store.js';

let LANG = null;
export function lang() { return LANG || 'en'; }
export function hasLang() { return !!LANG; }
export function setLang(l) {
  LANG = l === 'hi' ? 'hi' : 'en';
  document.documentElement.lang = LANG;
  store.set('bts10:lang', LANG);
  const p = store.profile(); if (p && p.lang !== LANG) { p.lang = LANG; store.saveProfile(p); }
}
export function initLang() {
  const p = store.profile();
  const saved = (p && p.lang) || store.get('bts10:lang', null);
  if (saved) setLang(saved);
}
/* T(en, hi[, vars]) -> string in the current language. {name} placeholders are filled from vars. */
export function T(en, hi, vars) {
  let s = LANG === 'hi' && hi != null ? hi : en;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
  return s;
}
/* pick from a content pair ['English','हिंदी'] */
export const L = pair => (Array.isArray(pair) ? (LANG === 'hi' && pair[1] != null ? pair[1] : pair[0]) : pair);
export function num(n) { return Number(n).toLocaleString(LANG === 'hi' ? 'hi-IN' : 'en-IN'); }
export function dateLabel(ms, opts = { weekday: 'long', day: 'numeric', month: 'long' }) {
  return new Date(ms).toLocaleDateString(LANG === 'hi' ? 'hi-IN' : 'en-IN', opts);
}
export function greeting(now = new Date()) {
  const h = now.getHours();
  return h < 12 ? T('Good morning', 'सुप्रभात') : h < 17 ? T('Good afternoon', 'नमस्ते') : T('Good evening', 'शुभ संध्या');
}
