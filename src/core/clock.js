/* Pausable timing for exercises, and the activity-time ledger (Section 16).
   Ledger categories: instructions, demo, guided, active, break, summary, paused, background, idle,
   plus caregiverAssisted (overlaps the others when a helper is marked as present). */
import { TIMING } from './config.js';

export class Aborted extends Error { constructor() { super('aborted'); this.name = 'Aborted'; } }

export class Clock {
  constructor() {
    this.paused = false; this.aborted = false; this.phase = 'instructions'; this.awaiting = false;
    this.ledger = { instructions: 0, demo: 0, guided: 0, active: 0, break: 0, summary: 0, paused: 0, background: 0, idle: 0, caregiverAssisted: 0 };
    this.lastTick = performance.now(); this.lastInput = performance.now(); this.awaitStart = 0; this.helper = false;
    this.timingFlags = 0;
    this._onInput = () => { this.lastInput = performance.now(); };
    this._onVis = () => { if (document.hidden) this.hiddenDuringFlash = true; };
    addEventListener('pointerdown', this._onInput, true); addEventListener('keydown', this._onInput, true);
    document.addEventListener('visibilitychange', this._onVis);
    this._iv = setInterval(() => this.tick(), 250);
  }
  tick() {
    const now = performance.now(), dt = Math.min(now - this.lastTick, 2000); this.lastTick = now;
    let cat;
    if (document.hidden) cat = 'background';
    else if (this.paused) cat = 'paused';
    else if (this.phase === 'active' || this.phase === 'guided') {
      const sinceInput = now - this.lastInput;
      const waitingTooLong = this.awaiting && now - this.awaitStart > TIMING.thinkingAllowanceMs;
      cat = (!this.awaiting && sinceInput > TIMING.idleAfterMs) || waitingTooLong ? 'idle' : this.phase;
    } else cat = this.phase;
    this.ledger[cat] += dt;
    if (this.helper && cat !== 'background' && cat !== 'paused') this.ledger.caregiverAssisted += dt;
  }
  setPhase(p) { this.tick(); this.phase = p; }
  /* while a trial waits for an answer, quiet thinking time counts as active (up to the allowance) */
  awaitResponse(on) { this.awaiting = on; if (on) this.awaitStart = performance.now(); }
  pause() { this.tick(); this.paused = true; }
  resume() { this.tick(); this.paused = false; this.lastInput = performance.now(); }
  abort() { this.aborted = true; this.stop(); }
  stop() { this.tick(); clearInterval(this._iv); removeEventListener('pointerdown', this._onInput, true); removeEventListener('keydown', this._onInput, true); document.removeEventListener('visibilitychange', this._onVis); }
  check() { if (this.aborted) throw new Aborted(); }
  /* resolves after ms of running (not paused, page visible) time */
  wait(ms) {
    const speed = (typeof window !== 'undefined' && window.__BTS_SPEED__) || 1;
    return new Promise((res, rej) => {
      let left = ms / speed, last = performance.now();
      const step = () => {
        if (this.aborted) { rej(new Aborted()); return; }
        const now = performance.now();
        if (!this.paused && !document.hidden) left -= now - last;
        last = now;
        if (left <= 0) res(); else setTimeout(step, Math.min(50, Math.max(5, left)));
      };
      step();
    });
  }
  /* wait until not paused */
  async whileUnpaused() { while (this.paused) { this.check(); await new Promise(r => setTimeout(r, 100)); } this.check(); }
  totals() { this.tick(); const o = {}; for (const kk in this.ledger) o[kk + 'Ms'] = Math.round(this.ledger[kk]); return o; }
}

/* Show something for a precise duration using animation frames, and report what really happened. */
export function presentFor(showFn, hideFn, ms) {
  const speed = (typeof window !== 'undefined' && window.__BTS_SPEED__) || 1;
  const want = ms / speed;
  return new Promise(res => {
    let hiddenDuring = document.hidden, shownAt = null, frames = 0;
    const onVis = () => { if (document.hidden) hiddenDuring = true; };
    document.addEventListener('visibilitychange', onVis);
    requestAnimationFrame(() => {
      showFn();
      requestAnimationFrame(t0 => {          // first frame after the stimulus was committed
        shownAt = t0;
        const loop = t => {
          frames++;
          if (t - shownAt >= want - 8) {     // hide on the frame closest to the intended duration
            hideFn();
            requestAnimationFrame(t2 => {
              document.removeEventListener('visibilitychange', onVis);
              const actual = (t2 - shownAt) * speed;
              const realGap = Math.abs((t2 - shownAt) - want);   // compared in real elapsed time (test speed-up does not distort it)
              const interrupted = hiddenDuring || realGap > Math.max(34, want * 0.15);
              res({ intendedMs: ms, actualMs: Math.round(actual), frames, interrupted, hidden: hiddenDuring });
            });
          } else requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
      });
    });
  });
}
