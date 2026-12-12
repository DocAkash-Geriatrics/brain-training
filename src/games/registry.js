/* All activities in display order. Each game module exports { id, name, domain, minutes, art, modes, intro, demo, trial, summarize }. */
import quicklook from './quicklook.js';
import remember from './remember.js';
import sequence from './sequence.js';
import switchfocus from './switchfocus.js';
import shapes from './shapes.js';
import words from './words.js';
import anchors from './anchors.js';
import everyday from './everyday.js';
export const GAMES = [quicklook, remember, sequence, switchfocus, shapes, words, anchors, everyday];
export const byId = id => GAMES.find(g => g.id === id);
export const modeOf = (g, id) => g.modes.find(m => m.id === id) || g.modes[0];
