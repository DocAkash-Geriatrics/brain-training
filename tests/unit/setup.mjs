/* minimal browser globals so core modules load under node:test */
const mem = {};
globalThis.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; }, key: i => Object.keys(mem)[i], get length() { return Object.keys(mem).length; }, _mem: mem };
globalThis.window = globalThis; globalThis.location = { search: '', hash: '' };
globalThis.document = { documentElement: { lang: 'en', style: { setProperty() {} }, classList: { toggle() {} } }, getElementById: () => null, createElement: () => ({ setAttribute() {}, appendChild() {}, style: {} }) };
globalThis.addEventListener = () => {};
export const clearStore = () => { Object.keys(mem).forEach(k => delete mem[k]); };
