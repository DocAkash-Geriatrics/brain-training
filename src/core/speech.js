/* Spoken guidance (speech synthesis) and optional spoken answers (speech recognition).
   No audio is recorded or stored by this app. Recognised text is used only in the moment to match an answer;
   only the matched answer id / category is stored (Section 17). */
import { lang, T } from './i18n.js';
import * as settings from './settings.js';

const TTS = typeof window !== 'undefined' ? window.speechSynthesis : null;
let voices = [];
function loadVoices() { try { voices = TTS ? TTS.getVoices() : []; } catch (e) { voices = []; } }
if (TTS) { loadVoices(); try { TTS.addEventListener('voiceschanged', loadVoices); } catch (e) {} }

export function pickVoice() {
  const want = lang() === 'hi' ? 'hi' : 'en';
  let vs = voices.filter(v => (v.lang || '').toLowerCase().startsWith(want));
  if (!vs.length) return null;
  const inV = vs.filter(v => /IN/i.test(v.lang)); if (inV.length) vs = inV;
  return vs.find(v => /google|natural|neural/i.test(v.name)) || vs[0];
}
/* 'ok' | 'off' | 'no-voice' | 'unsupported' */
export function status() {
  if (!TTS) return 'unsupported';
  if (!settings.current().voice) return 'off';
  if (!voices.length) loadVoices();
  if (voices.length && !pickVoice()) return 'no-voice';
  return 'ok';
}
export function stop() { try { TTS && TTS.cancel(); } catch (e) {} }
export function say(text, { force = false } = {}) {
  return new Promise(res => {
    if (!text || !TTS || (!settings.current().voice && !force) || (voices.length && !pickVoice())) { res(false); return; }
    stop();
    const clean = String(text).replace(/[★✓✗→·•]/g, ' ').replace(/\s+/g, ' ').trim();
    const u = new SpeechSynthesisUtterance(clean), v = pickVoice();
    u.lang = lang() === 'hi' ? 'hi-IN' : 'en-IN'; if (v) u.voice = v;
    u.rate = settings.current().slowSpeech ? 0.72 : 0.88;
    let done = false; const fin = ok => { if (!done) { done = true; res(ok); } };
    u.onend = () => fin(true); u.onerror = () => fin(false);
    setTimeout(() => fin(true), Math.min(40000, 2000 + clean.length * 120));
    try { TTS.speak(u); } catch (e) { fin(false); }
  });
}

/* ---- speech recognition ---- */
const SR = typeof window !== 'undefined' ? (window.SpeechRecognition || window.webkitSpeechRecognition) : null;
export const recognitionSupported = () => !!SR && !window.__BTS_NO_SR__;
/* listen once; resolves {ok, alternatives[], error}. error: 'unsupported'|'denied'|'no-speech'|'network'|'aborted' */
export function listenOnce({ timeoutMs = 9000 } = {}) {
  return new Promise(res => {
    if (!recognitionSupported()) { res({ ok: false, error: 'unsupported', alternatives: [] }); return; }
    let r; try { r = new SR(); } catch (e) { res({ ok: false, error: 'unsupported', alternatives: [] }); return; }
    r.lang = lang() === 'hi' ? 'hi-IN' : 'en-IN'; r.interimResults = false; r.maxAlternatives = 3; r.continuous = false;
    let settled = false; const fin = v => { if (!settled) { settled = true; try { r.abort(); } catch (e) {} res(v); } };
    r.onresult = e => { const alts = []; for (let i = 0; i < e.results.length; i++) for (let j = 0; j < e.results[i].length; j++) alts.push(e.results[i][j].transcript.trim()); fin({ ok: alts.length > 0, alternatives: alts, error: alts.length ? null : 'no-speech' }); };
    r.onerror = e => fin({ ok: false, alternatives: [], error: e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : e.error === 'no-speech' ? 'no-speech' : e.error === 'network' ? 'network' : 'aborted' });
    r.onend = () => fin({ ok: false, alternatives: [], error: 'no-speech' });
    setTimeout(() => fin({ ok: false, alternatives: [], error: 'no-speech' }), timeoutMs);
    try { r.start(); } catch (e) { fin({ ok: false, alternatives: [], error: 'aborted' }); }
  });
}
export function micErrorText(err) {
  return err === 'denied' ? T('The microphone is blocked on this device. You can answer another way.', 'इस डिवाइस पर माइक्रोफ़ोन बंद है। आप दूसरे तरीक़े से जवाब दे सकते हैं।')
    : err === 'unsupported' ? T('Spoken answers do not work in this browser. You can answer another way.', 'इस ब्राउज़र में बोलकर जवाब नहीं दिए जा सकते। आप दूसरे तरीक़े से जवाब दे सकते हैं।')
    : err === 'network' ? T('Speech needs the internet. Please check the connection, or answer another way.', 'बोलकर जवाब के लिए इंटरनेट चाहिए। कनेक्शन देखें या दूसरे तरीक़े से जवाब दें।')
    : T('I did not catch that. Please try again, or answer another way.', 'मैं सुन नहीं पाया। फिर से बोलें, या दूसरे तरीक़े से जवाब दें।');
}
