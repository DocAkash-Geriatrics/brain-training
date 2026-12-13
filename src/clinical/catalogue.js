/* Activity catalogue (spec §13, §14, §18). One unit = one game mode. Each has one PRIMARY domain (used for budget
   counting) and optional secondary domain tags, so a game that touches several domains is never counted twice.
   timed: response or display time limits are part of the task (excluded when time pressure is prohibited).
   Provisional engineering mapping for clinician review — not a validated mapping. */
export const CATALOGUE_VERSION = 'catalogue-1.0';
export const DOMAINS = [
  ['episodic_memory', 'Episodic memory'], ['working_memory', 'Working memory'], ['attention', 'Attention'], ['processing_speed', 'Processing speed'],
  ['executive_function', 'Executive function'], ['visuospatial', 'Visuospatial ability'], ['language', 'Language'], ['orientation', 'Orientation'],
  ['prospective_memory', 'Prospective memory'], ['functional_cognition', 'Functional cognition']
];
export const DOMAIN_LABEL = Object.fromEntries(DOMAINS);
const A = (game, mode, name, primary, secondary, o = {}) => Object.assign({ id: game + ':' + mode, game, mode, name, primary, secondary, timed: false, modality: 'picture', reading: false, colour: false, functional: false, familiar: false, supported: false, minutes: 4 }, o);
export const ACTIVITIES = [
  A('m1', 'gentle', 'Quick Look — gentle', 'processing_speed', ['attention'], { timed: true, modality: 'picture' }),
  A('m1', 'standard', 'Quick Look — standard', 'processing_speed', ['attention'], { timed: true }),
  A('m1', 'tricky', 'Quick Look — tricky', 'attention', ['processing_speed'], { timed: true }),
  A('m2', 'names', 'Remember It — names and jobs', 'episodic_memory', [], { modality: 'verbal', memory: true }),
  A('m2', 'places', 'Remember It — where things are', 'episodic_memory', ['visuospatial'], { memory: true, familiar: true, supported: true }),
  A('m2', 'shopping', 'Remember It — shopping list', 'episodic_memory', ['functional_cognition'], { modality: 'verbal', memory: true, familiar: true, supported: true }),
  A('m2', 'facename', 'Remember It — faces and names', 'episodic_memory', [], { memory: true }),
  A('m2', 'story', 'Remember It — short story', 'episodic_memory', ['language'], { modality: 'verbal', memory: true }),
  A('m2', 'message', 'Remember It — message', 'episodic_memory', ['functional_cognition'], { modality: 'verbal', memory: true, supported: true }),
  A('m2', 'spaced', 'Remember It — spaced retrieval', 'episodic_memory', [], { modality: 'verbal', memory: true, supported: true }),
  A('m2', 'prospective', 'Remember It — remember to act', 'prospective_memory', ['attention'], { supported: true }),
  A('m3', 'tiles', 'Sequence Keeper — tiles', 'working_memory', ['attention'], { modality: 'spatial' }),
  A('m3', 'numbers', 'Sequence Keeper — numbers', 'working_memory', ['attention'], { modality: 'numeric' }),
  A('m3', 'heard', 'Sequence Keeper — heard digits', 'working_memory', ['attention'], { modality: 'verbal' }),
  A('m3', 'back', 'Sequence Keeper — backwards', 'working_memory', ['executive_function'], { modality: 'numeric' }),
  A('m3', 'nback', 'Sequence Keeper — same as before', 'working_memory', ['attention'], { timed: true }),
  A('m3', 'follow', 'Sequence Keeper — remember and follow', 'working_memory', ['functional_cognition'], { supported: true }),
  A('m4', 'cards', 'Switch and Focus — card sort', 'executive_function', ['attention'], { colour: true }),
  A('m4', 'cardshard', 'Switch and Focus — find the rule', 'executive_function', []),
  A('m4', 'pictures', 'Switch and Focus — fruit or vegetable', 'executive_function', ['language'], { familiar: true }),
  A('m4', 'household', 'Switch and Focus — household sorting', 'executive_function', [], { familiar: true }),
  A('m4', 'kitchen', 'Switch and Focus — kitchen sorting', 'executive_function', ['functional_cognition'], { familiar: true, supported: true }),
  A('m4', 'numlet', 'Switch and Focus — numbers and letters', 'executive_function', [], { modality: 'numeric', reading: true }),
  A('m4', 'colour', 'Switch and Focus — colour clash', 'attention', ['executive_function'], { colour: true, reading: true }),
  A('m4', 'arrows', 'Switch and Focus — arrow clash', 'attention', ['executive_function'], { modality: 'spatial' }),
  A('m5', 'match', 'Shape Space — matching', 'visuospatial', ['processing_speed'], { familiar: true, supported: true }),
  A('m5', 'pattern', 'Shape Space — pattern copy', 'visuospatial', ['working_memory'], { modality: 'spatial' }),
  A('m5', 'rotate', 'Shape Space — turn it round', 'visuospatial', [], { modality: 'spatial' }),
  A('m5', 'odd', 'Shape Space — odd one out', 'visuospatial', ['executive_function'], { modality: 'spatial' }),
  A('m6', 'category', 'Word Finder — category words', 'language', ['executive_function'], { modality: 'verbal', timed: true }),
  A('m6', 'letter', 'Word Finder — starting sound', 'language', ['executive_function'], { modality: 'verbal', timed: true }),
  A('m6', 'naming', 'Word Finder — name the picture', 'language', [], { supported: true }),
  A('m6', 'gap', 'Word Finder — finish the sentence', 'language', [], { modality: 'verbal', reading: true }),
  A('m6', 'sort', 'Word Finder — picture sort', 'language', ['executive_function'], { familiar: true, supported: true }),
  A('m7', 'checkin', 'Daily Anchors — goals check-in', 'functional_cognition', ['prospective_memory', 'orientation'], { functional: true, familiar: true, supported: true, minutes: 2 }),
  A('m7', 'lessons', 'Daily Anchors — memory tips', 'functional_cognition', ['episodic_memory'], { functional: true, supported: true, minutes: 2 }),
  A('m8', 'medbox', 'Everyday Tasks — practice medicine box', 'functional_cognition', ['working_memory'], { functional: true, supported: true }),
  A('m8', 'hisaab', 'Everyday Tasks — Hisaab', 'functional_cognition', ['executive_function'], { functional: true, modality: 'numeric' }),
  A('m8', 'calendar', 'Everyday Tasks — calendar', 'orientation', ['functional_cognition', 'episodic_memory'], { functional: true, supported: true }),
  A('m8', 'staysafe', 'Everyday Tasks — Stay Safe', 'functional_cognition', ['executive_function'], { functional: true, modality: 'verbal', reading: true, supported: true })
];
export const ACTIVITY = Object.fromEntries(ACTIVITIES.map(a => [a.id, a]));
/* the candidate linkages written in the specification (§13 MoCA, §14 CANTAB), by evidence source */
export const MOCA_LINKS = {
  vse: { domains: ['visuospatial', 'executive_function'], activities: ['m5:match', 'm5:pattern', 'm5:rotate', 'm5:odd', 'm4:cards', 'm4:household'] },
  naming: { domains: ['language'], activities: ['m6:naming', 'm6:sort'] },
  attention: { domains: ['attention', 'working_memory'], activities: ['m3:tiles', 'm3:numbers', 'm3:heard', 'm1:gentle', 'm1:standard'] },
  language: { domains: ['language'], activities: ['m6:category', 'm6:gap', 'm6:naming'] },
  abstraction: { domains: ['executive_function'], activities: ['m4:cards', 'm4:pictures', 'm6:sort', 'm8:hisaab', 'm8:staysafe'] },
  recall: { domains: ['episodic_memory'], activities: ['m2:names', 'm2:places', 'm2:facename', 'm2:spaced', 'm7:checkin'] },
  orientation: { domains: ['orientation'], activities: ['m8:calendar', 'm7:checkin'] }
};
export const CANTAB_LINKS = {
  pal: { group: 'PAL', domains: ['episodic_memory'], activities: ['m2:facename', 'm2:names', 'm2:places', 'm2:spaced'] },
  swm_err: { group: 'SWM', domains: ['working_memory'], activities: ['m3:tiles', 'm3:numbers', 'm3:follow'] },
  swm_strat: { group: 'SWM', domains: ['executive_function'], activities: ['m4:cards', 'm4:kitchen', 'm6:sort', 'm8:hisaab'] },
  mts_speed: { group: 'MTS', domains: ['processing_speed'], activities: ['m1:gentle', 'm5:match'] },
  mts_att: { group: 'MTS', domains: ['attention'], activities: ['m1:gentle', 'm4:arrows'] }
};
/* activities that address each domain (primary domain first) — used for clinician-reported and functional concerns */
export const DOMAIN_ACTIVITIES = Object.fromEntries(DOMAINS.map(([d]) => [d, [...ACTIVITIES.filter(a => a.primary === d), ...ACTIVITIES.filter(a => a.secondary.includes(d))].map(a => a.id)]));
