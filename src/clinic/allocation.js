/* Activity allocation — the single interface between clinician-entered assessment results and the app.
   ALGORITHM 'alloc-v9-legacy': carried over UNCHANGED from version 9 (MoCA sub-score and CANTAB percentile mappings,
   weights 1–5, focus at deficit ≥ 0.35). It is a prioritisation heuristic for choosing practice activities only.
   It is NOT clinically validated, it is not a diagnosis, and it makes no treatment recommendation.
   The cut-offs below were chosen in v9 for weighting only; they are documented in docs/VALIDATION_ASSUMPTIONS.md
   and are expected to be reviewed by the clinical team before Phase 2. No new thresholds were introduced in v10.
   Raw scores stay on the clinic side; devices receive only weights, focus domains and schedule. */
export const ALLOCATION_VERSION = 'alloc-v9-legacy';   // kept for reproducibility of pre-Phase-2 codes; not used for new programmes
export const DOMS = [
  ['memory', ['Memory', 'याददाश्त']], ['attention', ['Attention', 'ध्यान']], ['speed', ['Processing speed', 'सोचने की तेज़ी']],
  ['working', ['Working memory', 'कार्यशील स्मृति']], ['executive', ['Planning and flexibility', 'योजना और लचीलापन']],
  ['visuospatial', ['Shapes and space', 'आकार और दिशा']], ['language', ['Words and language', 'शब्द और भाषा']], ['daily', ['Orientation and daily tasks', 'समय-स्थान और रोज़ के काम']]
];
export const GAME_DOMS = { m1: [['speed', 1], ['attention', 0.8]], m2: [['memory', 1]], m3: [['working', 1], ['attention', 0.5]], m4: [['executive', 1], ['attention', 0.5]], m5: [['visuospatial', 1], ['executive', 0.3]], m6: [['language', 1]], m8: [['daily', 1], ['executive', 0.5], ['memory', 0.5]] };
export const GAME_KEYS = Object.keys(GAME_DOMS);
/* MoCA sub-section names and maximum points only — no test items are reproduced. */
export const MOCA_MAP = [
  ['vse', 'Visuospatial / executive', 5, [['visuospatial', 1], ['executive', 0.6]]], ['naming', 'Naming', 3, [['language', 1]]],
  ['attention', 'Attention', 6, [['attention', 1], ['working', 0.8]]], ['language', 'Language', 3, [['language', 1]]],
  ['abstraction', 'Abstraction', 2, [['executive', 1]]], ['recall', 'Delayed recall', 5, [['memory', 1]]], ['orientation', 'Orientation', 6, [['daily', 1]]]
];
export const CAN_MAP = [['pal', 'Episodic memory (PAL)', 'memory'], ['swm_err', 'Working memory (SWM)', 'working'], ['swm_strat', 'Executive function (SWM strategy)', 'executive'], ['mts_speed', 'Processing speed (MTS)', 'speed'], ['mts_att', 'Attention (MTS)', 'attention']];
const pctDeficit = p => (p <= 5 ? 1 : p <= 16 ? 0.75 : p <= 25 ? 0.5 : p <= 50 ? 0.2 : 0);

export function domainDeficits(moca, cantab) {
  const def = {}, src = {}; DOMS.forEach(d => { def[d[0]] = null; src[d[0]] = []; });
  const add = (dom, v, why) => { if (def[dom] == null || v > def[dom]) def[dom] = v; src[dom].push(why); };
  MOCA_MAP.forEach(m => { const s = moca && moca[m[0]]; if (s == null || s === '' || isNaN(s)) return; const d = Math.max(0, Math.min(1, 1 - s / m[2])); m[3].forEach(c => add(c[0], d * c[1], `MoCA ${m[1]} ${s}/${m[2]}`)); });
  CAN_MAP.forEach(c => { const p = cantab && cantab[c[0]]; if (p == null || p === '' || isNaN(p)) return; add(c[2], pctDeficit(+p), `CANTAB ${c[1]} ${p}th percentile`); });
  return { def, src };
}
export function autoWeights(def) {
  const w = {}; GAME_KEYS.forEach(k => { let s = 0; GAME_DOMS[k].forEach(c => { const d = def[c[0]]; if (d != null) s = Math.max(s, d * c[1]); }); w[k] = Math.round((1 + 4 * s) * 2) / 2; }); return w;
}
export const focusOf = def => DOMS.map(d => d[0]).filter(k => def[k] != null && def[k] >= 0.35).sort((a, b) => def[b] - def[a]);

/* deterministic daily suggestion: weighted by the plan, stable for the whole day, never the same game two days running */
function hashStr(s) { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } x ^= x >>> 16; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16; return (x >>> 0) / 4294967296; }
const isoDay = ms => new Date(ms).toISOString().slice(0, 10);
function rawTask(seed, day, weights, exclude) {
  /* v10.3 fix: zero weights are always respected. If every game is zero there is NO fallback (previously all games were
     silently re-enabled). Only when the single remaining game was yesterday's may it repeat. */
  const positive = GAME_KEYS.filter(k => (weights[k] ?? 1) > 0);
  if (!positive.length) return null;
  let keys = positive.filter(k => k !== exclude); if (!keys.length) keys = positive;
  const tot = keys.reduce((s, k) => s + (weights[k] ?? 1), 0); let r = hashStr(seed + '|' + day) * tot;
  for (const k of keys) { r -= (weights[k] ?? 1); if (r < 0) return k; } return keys[keys.length - 1];
}
export function suggestion(plan, pid, ms = Date.now()) {
  const w = (plan && plan.weights) || {}, seed = plan && plan.code ? plan.code : pid; let prev = null;
  for (let i = 21; i >= 0; i--) prev = rawTask(seed, isoDay(ms - i * 864e5), w, prev);
  if (prev == null) return { game: null, status: 'NO_ELIGIBLE_ACTIVITY', algorithmVersion: ALLOCATION_VERSION, validated: false };
  return { game: prev, status: 'OK', algorithmVersion: ALLOCATION_VERSION, validated: false };
}
