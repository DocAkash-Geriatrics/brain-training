
/* Cognitive Plan Builder engine: parsing, profiling, gating, prescription. Plain JS, no dependencies. */
(function (root) {
  'use strict';

  /* ---------- statistics ---------- */
  // Acklam inverse normal CDF approximation (abs error < 1.2e-9)
  function qnorm(p) {
    if (p <= 0) return -Infinity; if (p >= 1) return Infinity;
    var a = [-3.969683028665376e+01, 2.209460984245205e+02, -2.759285104469687e+02, 1.383577518672690e+02, -3.066479806614716e+01, 2.506628277459239e+00];
    var b = [-5.447609879822406e+01, 1.615858368580409e+02, -1.556989798598866e+02, 6.680131188771972e+01, -1.328068155288572e+01];
    var c = [-7.784894002430293e-03, -3.223964580411365e-01, -2.400758277161838e+00, -2.549732539343734e+00, 4.374664141464968e+00, 2.938163982698783e+00];
    var d = [7.784695709041462e-03, 3.224671290700398e-01, 2.445134137142996e+00, 3.754408661907416e+00];
    var pl = 0.02425, q, r;
    if (p < pl) { q = Math.sqrt(-2 * Math.log(p)); return (((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
    if (p > 1 - pl) { q = Math.sqrt(-2 * Math.log(1 - p)); return -(((((c[0]*q+c[1])*q+c[2])*q+c[3])*q+c[4])*q+c[5]) / ((((d[0]*q+d[1])*q+d[2])*q+d[3])*q+1); }
    q = p - 0.5; r = q * q;
    return (((((a[0]*r+a[1])*r+a[2])*r+a[3])*r+a[4])*r+a[5]) * q / (((((b[0]*r+b[1])*r+b[2])*r+b[3])*r+b[4])*r+1);
  }
  function pctToZ(pct) { var p = Math.min(99.5, Math.max(0.5, pct)) / 100; return qnorm(p); }

  /* ---------- CANTAB measures ---------- */
  var MEASURES = [
    { key: 'pal',       label: 'Episodic memory',    test: 'PAL',  domain: 'memory',   re: /Episodic\s+Memory/i,      unit: 'errors' },
    { key: 'swm_err',   label: 'Working memory',     test: 'SWM',  domain: 'executive',re: /Working\s+Memory(?!\s+test)/i, unit: 'between-errors' },
    { key: 'swm_strat', label: 'Executive strategy', test: 'SWM',  domain: 'executive',re: /Executive\s+Function/i,   unit: 'strategy' },
    { key: 'mts_speed', label: 'Processing speed',   test: 'MTS',  domain: 'speed',    re: /Processing\s+Speed/i,     unit: 'ms' },
    { key: 'mts_att',   label: 'Attention',          test: 'MTS',  domain: 'speed',    re: /\bAttention\b/i,          unit: 'ms' }
  ];
  var MONTHS = ['january','february','march','april','may','june','july','august','september','october','november','december'];

  function parseCantab(raw) {
    var text = String(raw || '').replace(/ /g, ' ');
    var flat = text.replace(/[ \t]+/g, ' ');
    var out = { demo: {}, measures: {}, found: 0 };

    var m = /Date\s+of\s+Birth:?\s*(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[\/.-]\s*(\d{4})/i.exec(flat);
    var dob = null;
    if (m) {
      var a = +m[1], b = +m[2], y = +m[3];
      var day = a, mon = b; if (b > 12 && a <= 12) { day = b; mon = a; }
      dob = new Date(Date.UTC(y, mon - 1, day));
    }
    var ad = null;
    m = /Assessment\s+Date:?\s*(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})/i.exec(flat);
    if (m) { var mi = MONTHS.indexOf(m[2].toLowerCase()); if (mi >= 0) ad = new Date(Date.UTC(+m[3], mi, +m[1])); }
    if (dob && ad) {
      var age = ad.getUTCFullYear() - dob.getUTCFullYear();
      var before = (ad.getUTCMonth() < dob.getUTCMonth()) || (ad.getUTCMonth() === dob.getUTCMonth() && ad.getUTCDate() < dob.getUTCDate());
      out.demo.age = before ? age - 1 : age;
    }
    if (ad) out.demo.assessDate = ad.toISOString().slice(0, 10);
    m = /Gender:?\s*([A-Za-z]+)/i.exec(flat); if (m) out.demo.sex = m[1].toLowerCase();
    m = /Level\s+of\s+Education:?\s*(.+?)(?=\s{2,}|\n|Cognitive\s+Assessment|$)/i.exec(text.replace(/[ \t]{2,}/g, '  '));
    if (m) out.demo.education = m[1].trim().slice(0, 60);

    // locate first occurrence of each label (the table row precedes the explanatory notes)
    var pos = MEASURES.map(function (ms) {
      var idx = flat.search(/Cognitive\s+Assessment/i); idx = idx < 0 ? 0 : idx;
      var r = ms.re.exec(flat.slice(idx)); return r ? idx + r.index : -1;
    });
    var order = pos.map(function (p, i) { return { p: p, i: i }; }).filter(function (o) { return o.p >= 0; }).sort(function (x, y) { return x.p - y.p; });
    order.forEach(function (o, n) {
      var end = n + 1 < order.length ? order[n + 1].p : Math.min(flat.length, o.p + 320);
      var seg = flat.slice(o.p, end);
      var pct, rawv, lo, hi, r, ok = false;
      function accept(p, rw, l, h) { if (p >= 1 && p <= 99 && p >= l && p <= h) { pct = p; rawv = rw; lo = l; hi = h; ok = true; } }
      // A: percentile, raw, range (pdftotext layout order)
      r = /(\d{1,3})\s+(-?\d+(?:\.\d+)?)\s+(\d{1,3})\s*-\s*(\d{1,3})/.exec(seg);
      if (r) accept(+r[1], +r[2], +r[3], +r[4]);
      // B: raw, range, (TEST), percentile (pdf.js order)
      if (!ok) { r = /(-?\d+(?:\.\d+)?)\s+(\d{1,3})\s*-\s*(\d{1,3})\s*(?:\(\w+\))?\s*(\d{1,3})(?!\d|\.)/.exec(seg); if (r) accept(+r[4], +r[1], +r[2], +r[3]); }
      // C: percentile extracted just before the label
      if (!ok) {
        var r2 = /(-?\d+(?:\.\d+)?)\s+(\d{1,3})\s*-\s*(\d{1,3})/.exec(seg);
        var pre = /(\d{1,3})\s*$/.exec(flat.slice(Math.max(0, o.p - 14), o.p));
        if (r2 && pre) accept(+pre[1], +r2[1], +r2[2], +r2[3]);
      }
      if (!ok) return;
      out.measures[MEASURES[o.i].key] = { pct: pct, raw: rawv, lo: lo, hi: hi };
      out.found++;
    });
    return out;
  }

  // pages: array of arrays of {str, x, y} (pdf.js text items). Groups into lines by y, orders by x.
  function itemsToText(pages) {
    return pages.map(function (items) {
      var its = items.filter(function (i) { return i.str && i.str.trim(); }).sort(function (a, b) { return b.y - a.y || a.x - b.x; });
      var lines = [], cur = null;
      its.forEach(function (i) {
        if (cur && Math.abs(cur.y - i.y) <= 6) cur.items.push(i); else { cur = { y: i.y, items: [i] }; lines.push(cur); }
      });
      return lines.map(function (l) { return l.items.sort(function (a, b) { return a.x - b.x; }).map(function (i) { return i.str.trim(); }).join('   '); }).join('\n');
    }).join('\n');
  }

  /* ---------- MoCA ---------- */
  var MOCA_DOMAINS = [
    { key: 'vse',         label: 'Visuospatial / executive', max: 5, domain: 'visuospatial', cut: [2, 3] },
    { key: 'naming',      label: 'Naming',                   max: 3, domain: 'language',     cut: [1, 2] },
    { key: 'attention',   label: 'Attention',                max: 6, domain: 'speed',        cut: [3, 4] },
    { key: 'language',    label: 'Language (repetition, fluency)', max: 3, domain: 'language', cut: [1, 2] },
    { key: 'abstraction', label: 'Abstraction',              max: 2, domain: 'executive',    cut: [0, 1] },
    { key: 'recall',      label: 'Delayed recall (free)',    max: 5, domain: 'memory',       cut: [2, 3] },
    { key: 'orientation', label: 'Orientation',              max: 6, domain: 'orientation',  cut: [3, 4] }
  ];
  function mocaMIS(mo) {
    if (mo.recall == null || mo.catCued == null || mo.mcCued == null) return null;
    return 3 * mo.recall + 2 * mo.catCued + 1 * mo.mcCued;
  }

  var DOMAINS = {
    speed:        { label: 'Processing speed and attention' },
    memory:       { label: 'Episodic memory' },
    executive:    { label: 'Executive function and working memory' },
    visuospatial: { label: 'Visuospatial' },
    language:     { label: 'Language' }
  };

  /* ---------- module library ---------- */
  var MODULES = {
    M1: { name: 'Speed and divided attention', domain: 'speed', order: 1,
      evidence: 'Best-supported single target: in ACTIVE (cognitively normal older adults) each speed-training session was associated with a lower dementia hazard (HR 0.90 per session; speed-training group HR 0.71, CI 0.50 to 0.998). Trial-level evidence, not MCI-specific.',
      tasks: ['Visual search under time pressure: find a named item on a busy shelf, supermarket aisle or timetable board, then repeat faster.', 'Dual-task walking: walk a familiar route while naming items from a category (animals, shops).', 'Card sorting or snap against the clock, raising speed only when accuracy stays above about 85 percent.'],
      app: 'Adaptive visual-attention and useful-field-of-view style games; difficulty tracks accuracy, display time shortens as the patient improves.' },
    M2: { name: 'Episodic memory (strategy-led)', domain: 'memory', order: 2,
      evidence: 'Verbal episodic memory shows moderate gains after training in MCI (SMD 0.55 in a 2023 npj Digit Med meta-analysis; 0.72 when supervised). Strategy teaching (chunking, visual imagery, association) outperforms rote repetition.',
      tasks: ['Face-name practice at the next social event: repeat the name, link it to a visual image or feature, use it three times in conversation.', 'Shopping list without paper: group items into 3 to 4 categories, rehearse, then check against a written list.', 'Evening recall: three specific events of the day told to a partner, with spaced re-test the next morning.'],
      app: 'Spaced-retrieval, face-name and object-location games with strategy prompts that fade as performance improves.' },
    M3: { name: 'Working memory (embedded)', domain: 'executive', order: 3,
      evidence: 'Delivered inside M2 and M4 rather than stand-alone: near-transfer to trained tasks is consistent but far transfer is weak.',
      tasks: ['Mental arithmetic of bills or change before looking at the total.', 'Repeat a phone number or directions back before writing them down.', 'Recipe step recall: read two steps, cook them, read the next two.'],
      app: 'N-back style and sequence-span tasks embedded in the memory and executive sessions.' },
    M4: { name: 'Executive function and planning', domain: 'executive', order: 4,
      evidence: 'Limited direct evidence for domain-specific executive training; rationale-based (Grade D). Goal-management style training has small-trial support.',
      tasks: ['Plan a three-course meal from scratch: list steps, order them, cost them, then cook it.', 'Weekly pill organiser set up by the patient, with a checklist and a self-audit on day 7.', 'Plan a journey with a change of transport using a timetable, stating a backup if it fails.'],
      app: 'Planning, task-switching and rule-learning games (route planning, sorting rules that change without warning).' },
    M5: { name: 'Visuospatial', domain: 'visuospatial', order: 5,
      evidence: 'Limited domain-specific evidence (Grade D); selected on MoCA performance because CANTAB visuospatial measures are not in this report.',
      tasks: ['Navigate to a new place using a paper map, then without it; sketch the route afterwards.', 'Jigsaw or tangram puzzles with a time-free target of finishing independently.', 'Clock drawing and floor-plan sketching of the home with furniture placed.'],
      app: 'Mental rotation, spatial navigation and pattern-construction tasks.' },
    M6: { name: 'Language and word finding', domain: 'language', order: 6,
      evidence: 'Limited domain-specific evidence (Grade D). Naming and fluency practice is low-risk and combines naturally with social activity.',
      tasks: ['Category fluency sprints: name as many items as possible in 60 seconds, then beat the number.', 'Picture or object naming around the home with a self-cue (first letter, use) before looking at the answer.', 'Daily reading aloud then summarising a paragraph in one sentence.'],
      app: 'Naming, semantic fluency and word-retrieval games with phonemic cueing.' },
    M7: { name: 'Compensatory toolkit (all patients)', domain: null, order: 7,
      evidence: 'Compensatory strategies and external aids are low-risk, patient-controlled and relevant at every severity; delivered alongside the training rather than instead of it.',
      tasks: ['One calendar and one notebook, always in the same place; check at fixed times.', 'Fixed home for keys, glasses, phone and wallet; a habit of announcing the placement aloud.', 'Phone reminders for medicines and appointments; a weekly 10-minute review with a family member.'],
      app: 'Reminder, routine and note-taking scaffold built into the app home screen.' }
  };

  var LIFESTYLE = [
    'Physical activity: regular aerobic exercise as medically safe, at least twice weekly (AAN 2018 practice guideline, Level B for MCI); the most strongly supported single intervention.',
    'Vascular risk: blood pressure, lipids and glucose reviewed against targets; smoking and alcohol addressed.',
    'Sensory: hearing and vision corrected before and during training.',
    'Sleep, mood and social engagement screened and treated; low mood and poor sleep can mimic or worsen cognitive deficits.',
    'Diet: Mediterranean-style pattern as part of the multidomain scaffold (FINGER, US POINTER).'
  ];

  /* ---------- analysis ---------- */
  function num(v) { return (v === '' || v == null || isNaN(+v)) ? null : +v; }

  function analyse(inp) {
    var trace = [];
    var cantab = inp.cantab || {};
    var moca = inp.moca || {};
    var clin = inp.clinical || {};
    var checks = clin.checks || {};
    var dx = clin.dx || 'unsure';

    // CANTAB per-measure
    var rows = [];
    MEASURES.forEach(function (ms) {
      var pct = num(cantab[ms.key]);
      if (pct == null) return;
      pct = Math.min(99, Math.max(1, Math.round(pct)));
      var z = pctToZ(pct);
      rows.push({ key: ms.key, label: ms.label, test: ms.test, domain: ms.domain, pct: pct, z: z, level: z <= -1.5 ? 2 : z <= -1.0 ? 1 : 0, raw: cantab[ms.key + '_raw'] });
    });
    var meanZ = rows.length ? rows.reduce(function (s, r) { return s + r.z; }, 0) / rows.length : null;
    rows.forEach(function (r) {
      r.relative = rows.length >= 3 && (meanZ - r.z) >= 1.0 && r.level < 2;
      if (r.relative && r.level === 0 && r.z < -0.5) r.level = 1;
      trace.push('CANTAB ' + r.label + ': percentile ' + r.pct + ' = z ' + r.z.toFixed(2) + (r.level === 2 ? ' (impaired, z <= -1.5)' : r.level === 1 ? ' (borderline, z -1.0 to -1.5' + (r.relative ? ' or relative weakness' : '') + ')' : ' (within expected range)') + (r.relative ? '; at least 1 SD below own mean (' + meanZ.toFixed(2) + ')' : ''));
    });

    // MoCA per-domain
    var mrows = [];
    MOCA_DOMAINS.forEach(function (md) {
      var v = num(moca[md.key]);
      if (v == null) return;
      v = Math.min(md.max, Math.max(0, v));
      var level = v <= md.cut[0] ? 2 : v <= md.cut[1] ? 1 : 0;
      mrows.push({ key: md.key, label: md.label, score: v, max: md.max, domain: md.domain, level: level });
      trace.push('MoCA ' + md.label + ': ' + v + '/' + md.max + (level === 2 ? ' (low, <= ' + md.cut[0] + ')' : level === 1 ? ' (borderline, <= ' + md.cut[1] + ')' : ' (acceptable)'));
    });
    var total = num(moca.total);
    var mis = mocaMIS({ recall: num(moca.recall), catCued: num(moca.catCued), mcCued: num(moca.mcCued) });
    if (mis != null) trace.push('MoCA Memory Index Score (MIS) = ' + mis + '/15 (3 x free + 2 x category-cued + 1 x multiple-choice-cued); indicative only, weakly replicated');
    var misLow = mis != null && mis <= 7; // heuristic

    // domain roll-up
    var dom = {};
    Object.keys(DOMAINS).forEach(function (k) { dom[k] = { key: k, label: DOMAINS[k].label, level: 0, sources: [] }; });
    rows.forEach(function (r) { var d = dom[r.domain]; d.sources.push('CANTAB ' + r.label + ' (' + r.pct + 'th pct)'); if (r.level > d.level) d.level = r.level; });
    mrows.forEach(function (r) { if (!dom[r.domain]) return; var d = dom[r.domain]; d.sources.push('MoCA ' + r.label + ' ' + r.score + '/' + r.max); if (r.level > d.level) d.level = r.level; });
    if (misLow && dom.memory.level < 2) { dom.memory.level = Math.max(dom.memory.level, 1); dom.memory.sources.push('MoCA MIS ' + mis + '/15'); }
    // discordance note for memory
    var palRow = rows.filter(function (r) { return r.key === 'pal'; })[0];
    var recallRow = mrows.filter(function (r) { return r.key === 'recall'; })[0];
    var discord = [];
    if (palRow && recallRow && ((palRow.level === 2 && recallRow.level === 0) || (palRow.level === 0 && recallRow.level === 2))) discord.push('CANTAB PAL and MoCA delayed recall disagree about memory; repeat or clinically correlate before targeting.');

    var domains = Object.keys(dom).map(function (k) { return dom[k]; });
    var any = domains.some(function (d) { return d.level > 0; });
    var impairedDomains = domains.filter(function (d) { return d.level === 2; });
    var flagged = domains.filter(function (d) { return d.level > 0; });

    // pattern
    var pattern;
    if (!any && (rows.length || mrows.length)) pattern = 'No domain flagged on the entered scores';
    else if (!rows.length && !mrows.length) pattern = 'No scores entered';
    else {
      var amn = dom.memory.level > 0;
      var nonMem = flagged.filter(function (d) { return d.key !== 'memory'; });
      pattern = (amn ? 'Amnestic' : 'Non-amnestic') + ', ' + (flagged.length > 1 ? 'multiple-domain' : 'single-domain') + (nonMem.length ? ' (' + nonMem.map(function (d) { return d.label.toLowerCase(); }).join(', ') + ')' : '');
    }

    // gate
    var holds = [], cautions = [];
    var floorN = rows.filter(function (r) { return r.level === 2; }).length;
    var floorExtreme = rows.filter(function (r) { return r.pct <= 5; }).length;
    if (total != null && total < 18) holds.push('MoCA total ' + total + ' is below 18, the range more usually seen in dementia. Confirm diagnosis and everyday function before using an MCI/SCI programme.');
    if (num(moca.orientation) != null && num(moca.orientation) <= 3) holds.push('MoCA orientation ' + num(moca.orientation) + '/6 is markedly low. Exclude delirium and dementia first.');
    if (rows.length >= 3 && floorN >= 3) holds.push(floorN + ' of ' + rows.length + ' CANTAB measures are in the impaired range (' + floorExtreme + ' at or below the 5th percentile). Pervasive floor-level results more often reflect dementia-range impairment, or a confound (effort, vision, motor control, touchscreen use, delirium, medication). Verify before interpreting domain by domain.');
    if (checks.function === false) holds.push('Everyday independence not confirmed. Functional impairment points away from MCI/SCI.');
    var unchecked = [];
    if (checks.sensory === false) unchecked.push('vision and hearing adequate');
    if (checks.motor === false) unchecked.push('motor ability adequate for touchscreen use');
    if (checks.mood === false) unchecked.push('mood and sleep screened');
    if (checks.reversible === false) unchecked.push('reversible contributors reviewed (B12, thyroid, medicines, alcohol)');
    if (unchecked.length) cautions.push('Not yet confirmed: ' + unchecked.join('; ') + '. Resolve before issuing the prescription.');
    if (checks.device === false) cautions.push('Low comfort with devices: start supervised in clinic or at home with a carer; do not rely on unsupervised use.');
    if (dx === 'SCI' && (flagged.length || (total != null && total < 26))) cautions.push('Labelled SCI but objective scores are below expectation. Consider reclassifying as MCI after clinical review.');
    if (dx === 'MCI' && rows.length + mrows.length > 0 && !any && (total == null || total >= 26)) cautions.push('Labelled MCI but entered scores are within the expected range. Re-check the diagnosis or whether the deficit is domain-specific and not captured here.');
    discord.forEach(function (d) { cautions.push(d); });
    if (rows.length && rows.length < 5) cautions.push('Only ' + rows.length + ' of 5 CANTAB measures entered; the profile is partial.');
    if (!mrows.length && total == null) cautions.push('No MoCA entered: visuospatial, language and orientation are not assessed in this plan.');

    var status = holds.length ? 'hold' : unchecked.length ? 'provisional' : 'proceed';
    holds.forEach(function (h) { trace.push('GATE HOLD: ' + h); });
    unchecked.forEach(function (u) { trace.push('GATE PROVISIONAL: ' + u + ' not confirmed'); });

    // module selection
    var cand = [];
    ['M1', 'M2', 'M4', 'M5', 'M6'].forEach(function (id) {
      var m = MODULES[id], d = dom[m.domain];
      if (d.level > 0) cand.push({ id: id, level: d.level, order: m.order, reason: d.label + ' ' + (d.level === 2 ? 'impaired' : 'borderline') + ' (' + d.sources.join('; ') + ')' });
    });
    cand.sort(function (a, b) { return b.level - a.level || a.order - b.order; });
    var core = cand.slice(0, 3), deferred = cand.slice(3);
    var wmFlag = rows.some(function (r) { return r.key === 'swm_err' && r.level > 0; });
    if (wmFlag && core.length < 3) core.push({ id: 'M3', level: 1, order: 3, reason: 'Working memory below expectation (CANTAB SWM)' });
    var generalAnchor = false;
    if (!core.length && (dx === 'MCI' || (total != null && total < 26))) {
      core = [{ id: 'M1', level: 0, order: 1, reason: 'No domain flagged; speed and divided attention offered as a general anchor module (best-supported target)' }];
      generalAnchor = true;
    }
    var stratRow = rows.filter(function (r) { return r.key === 'swm_strat'; })[0];
    var notes = [];
    if (wmFlag) notes.push('Working-memory weakness: M3 practice is added as its own module when there is room, and embedded in memory and executive sessions otherwise.');
    if (dom.memory.level === 2 && stratRow && stratRow.pct >= 50) notes.push('Memory impaired but search strategy preserved (strategy percentile ' + stratRow.pct + '): favourable for strategy-led encoding training in M2.');
    if (dom.memory.level === 2 && stratRow && stratRow.pct < 25) notes.push('Memory and strategy use both reduced: weight M7 external aids heavily and keep M2 sessions short and supervised.');
    if (dom.speed.level === 2) notes.push('Marked slowing: use generous response windows at the start and confirm the patient is not struggling with the touchscreen itself.');
    core.forEach(function (c) { trace.push('PRESCRIBE ' + c.id + ' ' + MODULES[c.id].name + ': ' + c.reason); });
    deferred.forEach(function (c) { trace.push('DEFER ' + c.id + ' (lower priority than the three core modules): ' + c.reason); });

    // dosing
    var supervisedFirst = status !== 'proceed' || checks.device === false || impairedDomains.length >= 3;
    var dose = {
      weeks: 12, perWeek: 3, minutes: '30 to 40',
      supervised: supervisedFirst ? 'At least 2 of 3 weekly sessions supervised (clinic, carer or tele-supervised)' : 'At least 1 of 3 weekly sessions supervised',
      note: 'Lampit 2014: gains were larger and more reliable with supervised sessions and no more than 3 sessions per week.'
    };
    trace.push('DOSE ' + dose.perWeek + ' x ' + dose.minutes + ' min per week for ' + dose.weeks + ' weeks; ' + dose.supervised.toLowerCase());

    // weekly template: split ~35 min into blocks across core modules, rotate emphasis
    var schedule = [];
    var names = core.map(function (c) { return c.id; });
    var nS = Math.max(1, names.length);
    var sess = ['Session A', 'Session B', 'Session C'];
    sess.forEach(function (s, i) {
      var blocks = [];
      if (names.length === 0) blocks = [{ id: 'M7', mins: 20 }];
      else if (names.length === 1) blocks = [{ id: names[0], mins: 30 }];
      else {
        var lead = names[i % nS], second = names[(i + 1) % nS];
        blocks = [{ id: lead, mins: 20 }, { id: second, mins: 12 }];
      }
      if (wmFlag && names.indexOf('M2') >= 0 || wmFlag && names.indexOf('M4') >= 0) { /* WM embedded; no separate block */ }
      schedule.push({ name: s, blocks: blocks });
    });

    return {
      rows: rows, mrows: mrows, total: total, mis: mis, meanZ: meanZ,
      domains: domains, pattern: pattern, status: status, holds: holds, cautions: cautions,
      core: core, deferred: deferred, generalAnchor: generalAnchor, notes: notes, dose: dose,
      schedule: schedule, trace: trace, dx: dx, nothingToTrain: !core.length,
      mocaBand: total == null ? null : total >= 26 ? 'within the usual normal range (26 or above)' : total >= 18 ? 'in the range commonly seen in MCI (18 to 25)' : 'below 18'
    };
  }

  var GAME_URL = 'https://claude.ai/artifact/14P3CKfgAi2hLRJoCWFfW7';
  function rxCode(res, startISO) {
    var mods = res.core.map(function (c) { return c.id; }).filter(function (id) { return /^M[1-6]$/.test(id); });
    if (!mods.length) return null;
    var d = (startISO || '').replace(/-/g, '');
    var code = 'RX-' + mods.join('-') + '-F' + res.dose.perWeek + '-W' + res.dose.weeks + (/^\d{8}$/.test(d) ? '-D' + d : '');
    return { code: code, url: GAME_URL + '#' + code.toLowerCase(), mods: mods };
  }

  /* ---------- plain-text export ---------- */
  function toText(res, label, rx) {
    var L = [];
    L.push('PERSONALISED COGNITIVE TRAINING PLAN' + (label ? ' - ' + label : ''));
    L.push('Draft decision support. Rules are unvalidated (Grade D). Clinician judgement overrides.');
    L.push('');
    L.push('STATUS: ' + (res.status === 'hold' ? 'HOLD - resolve before prescribing' : res.status === 'provisional' ? 'PROVISIONAL - confirm checks before issuing' : 'Ready for clinician review'));
    res.holds.forEach(function (h) { L.push('  HOLD: ' + h); });
    res.cautions.forEach(function (c) { L.push('  Note: ' + c); });
    L.push('');
    L.push('PROFILE: ' + res.pattern);
    res.domains.forEach(function (d) { if (d.sources.length) L.push('  ' + d.label + ': ' + ['within range', 'borderline', 'impaired'][d.level] + ' [' + d.sources.join('; ') + ']'); });
    if (res.total != null) L.push('  MoCA total ' + res.total + '/30, ' + res.mocaBand);
    L.push('');
    L.push('PRESCRIPTION: ' + res.dose.perWeek + ' sessions per week, ' + res.dose.minutes + ' min, ' + res.dose.weeks + ' weeks. ' + res.dose.supervised + '.');
    res.core.forEach(function (c) {
      var m = MODULES[c.id]; L.push(''); L.push(c.id + ' ' + m.name + ' - ' + c.reason);
      m.tasks.forEach(function (t) { L.push('  - ' + t); });
    });
    if (rx) { L.push(''); L.push('PATIENT GAME PRESCRIPTION: ' + rx.code + ' | ' + rx.url); }
    L.push(''); L.push('M7 ' + MODULES.M7.name);
    MODULES.M7.tasks.forEach(function (t) { L.push('  - ' + t); });
    res.notes.forEach(function (n) { L.push(''); L.push('Note: ' + n); });
    L.push(''); L.push('LIFESTYLE SCAFFOLD'); LIFESTYLE.forEach(function (t) { L.push('  - ' + t); });
    L.push(''); L.push('REVIEWS: week 6 (adherence, difficulty level, adverse effects); week 12 (repeat MoCA alternate version and CANTAB parallel forms; judge change against reliable-change thresholds, not raw percentile movement).');
    L.push(''); L.push('RULE TRACE'); res.trace.forEach(function (t) { L.push('  * ' + t); });
    return L.join('\n');
  }

  var API = { qnorm: qnorm, pctToZ: pctToZ, parseCantab: parseCantab, itemsToText: itemsToText, analyse: analyse, toText: toText, rxCode: rxCode, MODULES: MODULES, MEASURES: MEASURES, MOCA_DOMAINS: MOCA_DOMAINS, DOMAINS: DOMAINS, LIFESTYLE: LIFESTYLE, mocaMIS: mocaMIS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Engine = API;
})(typeof window !== 'undefined' ? window : this);

