/* 10.6: facts about every activity mode, extracted from the code (names, instructions in English and Hindi, domains,
   levels, demonstration and check settings, catalogue flags). Run: node tools/activity-inventory.mjs > docs/audit/activity-inventory.json */
import '../tests/unit/setup.mjs';
import { GAMES } from '../src/games/registry.js';
import { ACTIVITY, DOMAIN_LABEL } from '../src/clinical/catalogue.js';
import { setLang, L } from '../src/core/i18n.js';
const out = [];
for (const g of GAMES) for (const m of g.modes) {
  const id = g.id + ':' + m.id, c = ACTIVITY[id] || null, r = { id };
  for (const lg of ['en', 'hi']) { setLang(lg); const it = g.intro(m, m.steps[0]); r['name_' + lg] = L(g.name) + ' — ' + L(m.name); r['instructions_' + lg] = it.lines.join(' '); }
  setLang('en');
  const strip = s => Object.fromEntries(Object.entries(s).filter(([k, v]) => typeof v !== 'function'));
  Object.assign(r, { primary: c ? DOMAIN_LABEL[c.primary] : 'not scheduled (goal setting)', secondary: c ? c.secondary.map(d => DOMAIN_LABEL[d]).join('; ') : '', levels: m.steps.length, lowest: JSON.stringify(strip(m.steps[0])), highest: JSON.stringify(strip(m.steps[m.steps.length - 1])),
    simple: !!m.simple, guided: m.simple ? 0 : (m.guidedTrials ?? 2), check: m.simple ? 'none' : (m.check ? `${m.check.n} items, pass ${m.check.pass}` : '3 items, pass 2'), customBlock: !!m.runBlock,
    timed: c ? !!c.timed : false, reading: c ? !!c.reading : false, colour: c ? !!c.colour : false, modality: c ? c.modality : '', familiar: c ? !!c.familiar : false, supportedFlag: c ? !!c.supported : false, functional: c ? !!c.functional : false, notice: m.notice ? L(m.notice) : '' });
  out.push(r);
}
process.stdout.write(JSON.stringify(out, null, 1));
