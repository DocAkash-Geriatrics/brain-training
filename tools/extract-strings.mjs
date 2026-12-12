/* Exports every English/Hindi pair in src/ to docs/translations.csv for native-speaker review.
   Finds T('en','hi') calls and ['en','हिंदी'] literal pairs. Usage: node tools/extract-strings.mjs */
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const files = []; (function walk(d) { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (p.endsWith('.js') && !p.includes('legacy-content') && !p.includes('legacy-plan-engine')) files.push(p); } })(path.join(root, 'src'));
const str = String.raw`'((?:[^'\\]|\\.)*)'`;
const reT = new RegExp(String.raw`\bT\(\s*` + str + String.raw`\s*,\s*` + str, 'g');
const reP = new RegExp(String.raw`\[\s*` + str + String.raw`\s*,\s*` + str + String.raw`\s*\]`, 'g');
const rows = new Map();
const hasDev = s => /[ऀ-ॿ]/.test(s);
for (const f of files) {
  const src = fs.readFileSync(f, 'utf8'), rel = path.relative(root, f);
  for (const re of [reT, reP]) for (const m of src.matchAll(re)) {
    const en = m[1].replace(/\\'/g, "'"), hi = m[2].replace(/\\'/g, "'");
    if (!hasDev(hi) && hi !== '') continue;
    const line = src.slice(0, m.index).split('\n').length, key = en + '\u0000' + hi;
    if (!rows.has(key)) rows.set(key, { en, hi, where: [] }); rows.get(key).where.push(rel + ':' + line);
  }
}
const esc = s => '"' + String(s).replace(/"/g, '""') + '"';
const out = ['id,english,hindi,status,reviewer_notes,locations', ...[...rows.values()].map((r, i) => [i + 1, esc(r.en), esc(r.hi), r.hi ? 'NEEDS NATIVE REVIEW' : 'MISSING HINDI', '', esc(r.where.slice(0, 4).join(' '))].join(','))];
fs.writeFileSync(path.join(root, 'docs/translations.csv'), '﻿' + out.join('\n'));
console.log(rows.size + ' string pairs written to docs/translations.csv');
