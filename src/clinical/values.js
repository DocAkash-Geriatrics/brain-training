/* Clinical value handling (spec §10). A field is never a bare number: it carries a status so that zero, missing,
   not assessed, incomplete, unreliable, not applicable and pending verification are never confused.
   Empty input is MISSING, never 0. */
export const STATUS = {
  entered: 'entered',                     // a real value (may be 0)
  missing: 'missing',                     // should exist but was not provided
  not_assessed: 'not_assessed',           // the assessment did not include this item
  incomplete: 'incomplete',               // derived value cannot be computed from partial inputs
  unreliable: 'unreliable',               // clinician/report flagged as unreliable
  not_applicable: 'not_applicable',
  pending_verification: 'pending_verification'
};
export const LABEL = { entered: 'Entered', missing: 'Missing', not_assessed: 'Not assessed', incomplete: 'Incomplete', unreliable: 'Unreliable', not_applicable: 'Not applicable', pending_verification: 'Pending verification' };
export const v = (value, status = STATUS.entered, extra = {}) => Object.assign({ value: status === STATUS.entered || status === STATUS.pending_verification || status === STATUS.unreliable ? value : null, status }, extra);
export const missing = (reason) => ({ value: null, status: STATUS.missing, reason });
export const hasValue = f => f != null && typeof f === 'object' ? f.value != null && (f.status === STATUS.entered || f.status === STATUS.pending_verification || f.status === STATUS.unreliable) : f != null;
export const valOf = f => (f != null && typeof f === 'object' ? f.value : f);

/* parse user input. '' / null / undefined → missing (never 0). Returns {ok, value|null, error} */
export function parseNum(input, { integer = false, min = -Infinity, max = Infinity, allowNegative = true } = {}) {
  if (input === null || input === undefined) return { ok: true, value: null, empty: true };
  if (typeof input === 'number') { if (!Number.isFinite(input)) return { ok: false, value: null, error: 'malformed number' }; input = String(input); }
  const s = String(input).trim().replace(/,/g, '');
  if (s === '') return { ok: true, value: null, empty: true };
  if (!/^-?\d+(\.\d+)?$/.test(s)) return { ok: false, value: null, error: `"${input}" is not a number` };
  const n = Number(s);
  if (integer && !Number.isInteger(n)) return { ok: false, value: null, error: `${n} must be a whole number` };
  if (!allowNegative && n < 0) return { ok: false, value: null, error: `${n} cannot be negative` };
  if (n < min || n > max) return { ok: false, value: null, error: `${n} is outside ${min}–${max}` };
  return { ok: true, value: n };
}
