/* Shared UI components. Large targets (≥56px, 72px with "large targets"), text plus symbols for every
   state (never colour alone), screen-reader labels, keyboard operable. */
import { h, clear, announce } from '../core/dom.js';
import { T } from '../core/i18n.js';
import * as speech from '../core/speech.js';

export function btn(label, onClick, { kind = 'primary', icon = null, aria = null, big = false, id = null, disabled = false } = {}) {
  return h('button', { type: 'button', class: `btn ${kind}${big ? ' big' : ''}`, 'aria-label': aria, id, disabled, onClick },
    [icon ? h('span', { class: 'ico', 'aria-hidden': 'true', html: icon }) : null, h('span', { text: label })]);
}
/* Wait for one of several buttons; resolves with the chosen value */
export function choose(container, options, { layout = 'col', label = null } = {}) {
  return new Promise(res => {
    const box = h('div', { class: 'choices ' + layout, role: 'group', 'aria-label': label });
    options.forEach(o => box.appendChild(btn(o.label, () => { res(o.value); }, { kind: o.kind || 'secondary', icon: o.icon, aria: o.aria })));
    container.appendChild(box);
    const first = box.querySelector('button'); if (first) first.focus({ preventScroll: true });
  });
}
export function card(kids, cls = '') { return h('section', { class: 'card ' + cls }, kids); }
export function banner(text, kind = 'info', icon = null) {
  return h('div', { class: 'banner ' + kind, role: kind === 'warn' ? 'note' : null }, [h('span', { class: 'bico', 'aria-hidden': 'true', text: icon || (kind === 'warn' ? '!' : 'i') }), h('p', { text })]);
}
export function listenBtn(getText) {
  return btn(T('Listen', 'सुनें'), () => speech.say(typeof getText === 'function' ? getText() : getText, { force: true }), { kind: 'ghost', icon: ICON.speaker, aria: T('Listen to the instructions', 'निर्देश सुनें') });
}
/* feedback line: symbol + words (never colour alone) */
export function feedback(el, kind, text) {
  el.className = 'fb ' + (kind || '');
  clear(el);
  if (!text) return;
  el.appendChild(h('span', { class: 'fbi', 'aria-hidden': 'true', text: kind === 'good' ? '✓' : kind === 'bad' ? '○' : '·' }));
  el.appendChild(h('span', { text }));
  announce(text);
}
/* modal dialog that returns a value; focus is trapped inside */
export function dialog({ title, body = null, options, dismissValue = null }) {
  return new Promise(res => {
    const prev = document.activeElement;
    const close = v => { wrap.remove(); try { prev && prev.focus(); } catch (e) {} res(v); };
    const box = h('div', { class: 'dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'dlg-title' }, [
      h('h2', { id: 'dlg-title', text: title }), body ? (typeof body === 'string' ? h('p', { text: body }) : body) : null,
      h('div', { class: 'choices col' }, options.map(o => btn(o.label, () => close(o.value), { kind: o.kind || 'secondary', icon: o.icon })))
    ]);
    const wrap = h('div', { class: 'scrim' }, [box]);
    wrap.addEventListener('keydown', e => {
      if (e.key === 'Escape' && dismissValue != null) close(dismissValue);
      if (e.key === 'Tab') { const f = box.querySelectorAll('button'); if (!f.length) return; const a = f[0], z = f[f.length - 1]; if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); } }
    });
    document.body.appendChild(wrap);
    (box.querySelector('button.primary') || box.querySelector('button')).focus();
  });
}
export function steps(current, total) {
  return h('div', { class: 'steps', 'aria-label': T('Step {a} of {b}', 'चरण {a} / {b}', { a: current, b: total }) },
    Array.from({ length: total }, (_, i) => h('i', { class: i < current ? 'on' : '' })));
}
export function progressBar(frac, label) {
  return h('div', { class: 'pbar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(frac * 100)), 'aria-label': label }, [h('i', { style: { width: Math.round(frac * 100) + '%' } })]);
}
export const ICON = {
  home: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/></svg>',
  pause: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>',
  play: '<svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg>',
  help: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.5V14"/><circle cx="12" cy="17.5" r=".6" fill="currentColor"/></svg>',
  repeat: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12a8 8 0 0 1 14-5.3L20 9"/><path d="M20 4v5h-5"/><path d="M20 12a8 8 0 0 1-14 5.3L4 15"/><path d="M4 20v-5h5"/></svg>',
  speaker: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z"/><path d="M16 9c1.5 1.5 1.5 4.5 0 6M18.5 6.5c3 3 3 8 0 11"/></svg>',
  mic: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
  undo: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
  person: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/></svg>',
  chart: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 20h16M7 16v-5M12 16V7M17 16v-8"/></svg>',
  grid: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/></svg>',
  gear: '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>'
};
