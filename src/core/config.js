/* Central configuration. Everything clinical or numerical here is a PROVISIONAL engineering
   parameter for prototype testing; none of it is a validated cut-off (see docs/VALIDATION_ASSUMPTIONS.md). */

export const APP_VERSION = '10.6.0-dev';
export const DATA_SCHEMA = 10;

/* Backend: 'mock' keeps everything in this browser with synthetic data and never contacts Google.
   'appsscript' talks to the production Apps Script. The development branch ships with 'mock';
   switching is a deliberate deployment step (docs/DEPLOYMENT.md). A URL can force mock with ?dev=1. */
export const BACKEND = {
  mode: 'mock',
  appsScriptUrl: 'https://script.google.com/macros/s/AKfycbzfIFDkVgDvuwn6amTWD-WCa81-dnRQkLVTNTO9BHn7PirqNzZN2b0fN60tSNp-f5o/exec'
};
export function backendMode() {
  try { if (/[?&]dev=1\b/.test(location.search)) return 'mock'; } catch (e) {}
  return BACKEND.mode;
}

/* Adaptive difficulty (Section 6). Provisional. */
export const DIFFICULTY = {
  algorithmVersion: 'adapt-1.1',
  raiseAt: 0.80,          // adjusted accuracy at or above this over a block: consider one step up
  holdFrom: 0.60,         // 0.60–0.79: stay
  consecutiveMissOffer: 3,// three unsuccessful attempts in a row: offer demo, easier level or break
  minBlockTrials: 6       // default; each mode may set its own minimum
};

/* Activity-time accounting (Section 16). */
export const TIMING = {
  idleAfterMs: 45000,       // no interaction for this long during an exercise counts as idle...
  thinkingAllowanceMs: 60000// ...except while a trial is waiting for an answer (listening/remembering), allowed up to this
};

/* Default schedule shown everywhere unless a clinician sets another (Section 4). */
export const DEFAULT_SCHEDULE = { daysPerWeek: 5, minutesPerSession: 15 };

/* Session blocks (Section 16). */
export const SESSION = { blocksPerActivity: 2, checkInEveryBlock: true };

export const CONSENT_VERSION = 'v10-2026-12';
