import { DV_V, DV_M, DV_C, DV_NUK } from "./legacy-content.js";
export function hasDev(s){ return /[ऀ-ॿ]/.test(s); }
export function translit(s, dAsD){
  s = String(s || ''); var ch = Array.from(s), units = [], out = '';
  function flush(){ if (!units.length) return; for (var k=units.length-1;k>0;k--){ var u = units[k]; if (!u.inh || !u.v) continue; var pv = units[k-1], nx = units[k+1]; if (pv && pv.v && nx && nx.c && nx.v) u.v = ''; } out += units.map(function(u){ return u.c + u.v + (u.n || ''); }).join(''); units = []; }
  for (var i=0;i<ch.length;i++){
    var c = ch[i];
    if (DV_C[c] != null){
      var base = DV_C[c], j = i+1;
      if (ch[j] === '़'){ base = DV_NUK[c] || base; j++; }
      if (dAsD && (c === 'ड़' || (c === 'ड' && ch[i+1] === '़'))) base = 'd';
      if (dAsD && (c === 'ढ़' || (c === 'ढ' && ch[i+1] === '़'))) base = 'dh';
      var nx = ch[j], u = {c:base, v:'', inh:false};
      if (nx === '्'){ units.push(u); i = j; continue; }
      if (DV_M[nx] != null){ u.v = DV_M[nx]; units.push(u); i = j; }
      else { var endWord = !nx || !/[\u0900-\u097F]/.test(nx); u.v = endWord ? '' : 'a'; u.inh = true; units.push(u); i = j - 1; }
      continue;
    }
    if (DV_V[c] != null){ units.push({c:'', v:DV_V[c], inh:false}); continue; }
    if (c === 'ं' || c === 'ँ'){ if (units.length){ var lu = units[units.length-1]; if (!lu.v) lu.v = 'a'; lu.n = 'n'; } else out += 'n'; continue; }
    if (c === 'ः'){ if (units.length) units[units.length-1].n = 'h'; continue; }
    if (c === '़' || c === '्') continue;
    flush(); out += c === '।' ? ' ' : c;
  }
  flush();
  return out;
}
export function phk(w){
  var s = String(w || ''); if (hasDev(s)) s = translit(s);
  s = s.toLowerCase().replace(/[^a-z]/g, '');
  if (!s) return '';
  s = s.replace(/ksh/g, 'ks').replace(/chh/g, 'C').replace(/ch/g, 'C').replace(/sh/g, 's').replace(/ph/g, 'f').replace(/th/g, 't').replace(/dh/g, 'd').replace(/bh/g, 'b').replace(/gh/g, 'g').replace(/kh/g, 'k').replace(/jh/g, 'j').replace(/rh/g, 'r');
  s = s.replace(/ck/g, 'k').replace(/c/g, 'k').replace(/C/g, 'c').replace(/q/g, 'k').replace(/z/g, 'j').replace(/w/g, 'v').replace(/x/g, 'ks');
  s = s.replace(/aa/g, 'a').replace(/ee/g, 'i').replace(/ii/g, 'i').replace(/oo/g, 'u').replace(/uu/g, 'u').replace(/y$/, 'i').replace(/h$/, '');
  s = s.replace(/(.)\1+/g, '$1');
  return s;
}
export function phkAll(w){ var s = String(w || ''), a = phk(s); if (/[ड़ढ़]|ड़|ढ़/.test(s)){ var b = phk(translit(s, true)); return b && b !== a ? [a, b] : [a]; } return [a]; }
export function lev2(a, b){ if (Math.abs(a.length - b.length) > 1) return 9; var m = [], i, j; for (i=0;i<=a.length;i++) m[i] = [i]; for (j=0;j<=b.length;j++) m[0][j] = j; for (i=1;i<=a.length;i++) for (j=1;j<=b.length;j++) m[i][j] = Math.min(m[i-1][j]+1, m[i][j-1]+1, m[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1)); return m[a.length][b.length]; }

/* ---- category lexicons (v9 lists + Hindi additions), indexed by sound-alike keys ---- */
import { CATS as _CATS, CAT_ADD } from './legacy-content.js';
export const CATS = Object.assign({}, _CATS);
Object.keys(CAT_ADD).forEach(k => { CATS[k] = (CATS[k] || '') + ' ' + CAT_ADD[k]; });
const PHSET = {};
Object.keys(CATS).forEach(k => {
  const set = {}, toks = CATS[k].split(/\s+/).filter(Boolean);
  for (let i = 0; i < toks.length; i++) {
    const a = phk(toks[i]); if (a) set[a] = set[a] || 1;
    if (i + 1 < toks.length) { const b = phk(toks[i] + toks[i + 1]); if (b && !set[b]) set[b] = 2; }
    if (i + 2 < toks.length) { const c = phk(toks[i] + toks[i + 1] + toks[i + 2]); if (c && !set[c]) set[c] = 3; }
  }
  PHSET[k] = set;
});
/* returns the matched lexicon key (a stable id for the word) or null when the word is not in the list (unverified) */
export function catMatch(cat, word) {
  const set = PHSET[cat], raw = String(word || '').trim(); if (!set || !raw) return null;
  const ks = phkAll(raw.replace(/\s+/g, '')), k0 = ks[0]; if (!k0) return null;
  for (const kk of ks) if (set[kk]) return kk;
  if (!hasDev(raw)) { const lw = raw.toLowerCase().replace(/[^a-z]/g, ''); for (const c of [lw.replace(/ies$/, 'y'), lw.replace(/es$/, ''), lw.replace(/s$/, '')]) { const p = phk(c); if (p && set[p]) return p; } }
  if (k0.length >= 5) for (const w in set) if (Math.abs(w.length - k0.length) <= 1 && lev2(w, k0) <= 1) return w;
  return null;
}
export function anyKnownWord(word) { for (const c of Object.keys(PHSET)) { const m = catMatch(c, word); if (m) return m; } return null; }
export const wordKey = w => phk(String(w || '').replace(/\s+/g, ''));
