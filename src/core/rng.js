/* Seeded random numbers so that generated puzzles are reproducible in tests (mulberry32). */
export function makeRng(seed) {
  let a = (typeof seed === 'number' ? seed : hashSeed(String(seed))) >>> 0;
  const next = () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const rng = {
    next,
    int: (lo, hi) => lo + Math.floor(next() * (hi - lo + 1)),
    pick: arr => arr[Math.floor(next() * arr.length)],
    shuffle: arr => { const a2 = arr.slice(); for (let i = a2.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [a2[i], a2[j]] = [a2[j], a2[i]]; } return a2; },
    sample: (arr, n) => rng.shuffle(arr).slice(0, n)
  };
  return rng;
}
export function hashSeed(s) { let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); } return x >>> 0; }
/* Default RNG: deterministic when a test seed is present (?seed=123), otherwise time-seeded. */
let shared = null;
export function rng() {
  if (!shared) {
    let seed = Date.now();
    try { const m = /[?&]seed=(\d+)/.exec(location.search); if (m) seed = +m[1]; } catch (e) {}
    shared = makeRng(seed);
  }
  return shared;
}
export function reseed(seed) { shared = makeRng(seed); }
