// Procedural sound effects (Web Audio synthesis, no audio files). Off by default.
// Nothing is created until sound is enabled AND the user has made a gesture (unlock()).
// Pitch convention: `pitch` is a multiplier around 1; pitchForSize() makes bigger things lower.
export const MAX_VOICES = 12;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// size01 0..1 -> pitch multiplier 1.7 (small) .. 0.55 (big)
export const pitchForSize = (size01) => 1.7 - 1.15 * clamp(size01 ?? 0.5, 0, 1);

export class Sfx {
  // createContext: injectable for tests. Defaults to the browser AudioContext.
  constructor({ createContext } = {}) {
    this._factory = createContext || (() => {
      const C = typeof globalThis !== 'undefined' && (globalThis.AudioContext || globalThis.webkitAudioContext);
      return C ? new C({ latencyHint: 'interactive' }) : null;
    });
    this.enabled = false; this.volume = 0.6; this.unlocked = false;
    this.ctx = null; this.master = null; this.limiter = null; this.noise = null;
    this.voices = new Set(); this.crackles = new Set();
    this.maxVoices = MAX_VOICES; this.maxTicks = 10; this.liveTicks = 0;
  }

  get voiceCount() { return this.voices.size; }
  get active() { return !!(this.enabled && this.ctx); }

  // Call from a user gesture (toggle click, first pointerdown). Creates/resumes the context only when enabled.
  unlock() {
    this.unlocked = true;
    if (!this.enabled) return;
    this._ensure();
    if (this.ctx && this.ctx.state === 'suspended') { try { const p = this.ctx.resume(); p && p.catch && p.catch(() => {}); } catch {} }
  }

  setEnabled(on) {
    on = !!on;
    if (on === this.enabled) { if (on) this.unlock(); return; }
    this.enabled = on;
    if (on) { if (this.unlocked) this.unlock(); this._applyVolume(); }
    else {
      this.stopAll();
      if (this.ctx) { this._applyVolume(); try { this.ctx.suspend && this.ctx.suspend(); } catch {} }
    }
  }

  setVolume(v) { this.volume = clamp(+v || 0, 0, 1); this._applyVolume(); }
  _applyVolume() {
    if (!this.master) return;
    const g = this.enabled ? this.volume * this.volume * 0.9 : 0;
    this.master.gain.setTargetAtTime(g, this.ctx.currentTime, 0.02);
  }

  _ensure() {
    if (this.ctx) return true;
    let ctx = null; try { ctx = this._factory(); } catch { ctx = null; }
    if (!ctx) return false;
    this.ctx = ctx;
    this.master = ctx.createGain(); this.master.gain.value = 0;
    // soft limiter so stacked effects never clip
    this.limiter = ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -14; this.limiter.knee.value = 12; this.limiter.ratio.value = 10;
    this.limiter.attack.value = 0.003; this.limiter.release.value = 0.2;
    this.master.connect(this.limiter); this.limiter.connect(ctx.destination);
    const len = Math.floor(ctx.sampleRate || 44100); // one second of white noise, shared by every voice
    const buf = ctx.createBuffer(1, len, ctx.sampleRate || 44100), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;
    this._applyVolume();
    return true;
  }

  // ---- recording: a tap of the master output (plus the microphone when given) for MediaRecorder.
  // Returns { stream, dispose } or null when sound is off. The mic goes through a plain gain, no sfx processing.
  recordingTap(micStream = null) {
    if (!this.active || !this.ctx.createMediaStreamDestination) return null;
    const ctx = this.ctx, dest = ctx.createMediaStreamDestination(), nodes = [dest];
    this.limiter.connect(dest);
    if (micStream && ctx.createMediaStreamSource) { const src = ctx.createMediaStreamSource(micStream); src.connect(dest); nodes.push(src); }
    return { stream: dest.stream, dispose: () => { try { this.limiter.disconnect(dest); } catch {} for (const n of nodes) try { n.disconnect(); } catch {} } };
  }

  // ---- voice bookkeeping
  _claim() { return this.active && this.voices.size < this.maxVoices; }
  _make(nodes, sources) {
    const v = { nodes, sources, done: false };
    this.voices.add(v);
    let left = sources.length;
    for (const s of sources) s.onended = () => { if (--left <= 0) this._free(v); };
    return v;
  }
  _free(v) {
    if (v.done) return; v.done = true; this.voices.delete(v);
    for (const n of v.nodes) try { n.disconnect(); } catch {}
  }
  _env(g, t, peak, attack, dur) { // percussive envelope: ramp up, exponential-ish decay to silence
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  _noiseSrc(loop = false) {
    const s = this.ctx.createBufferSource(); s.buffer = this.noise; s.loop = loop; return s;
  }
  _start(src, t, dur, loop = false) {
    if (loop) src.start(t); else src.start(t, Math.random() * 0.5);
    if (dur != null) src.stop(t + dur);
  }

  // ---- one-shot voices (all return a voice or null)
  whoosh({ pitch = 1, dur = 0.7, gain = 0.5, up = true } = {}) {
    if (!this._claim()) return null;
    const c = this.ctx, t = c.currentTime, src = this._noiseSrc(), bp = c.createBiquadFilter(), g = c.createGain();
    bp.type = 'bandpass'; bp.Q.value = 1.6;
    const a = 250 * pitch, b = 3200 * pitch;
    bp.frequency.setValueAtTime(up ? a : b, t); bp.frequency.exponentialRampToValueAtTime(up ? b : a, t + dur);
    this._env(g, t, gain, dur * 0.3, dur);
    src.connect(bp); bp.connect(g); g.connect(this.master);
    this._start(src, t, dur + 0.05);
    return this._make([src, bp, g], [src]);
  }

  zap({ pitch = 1, gain = 0.4 } = {}) {
    if (!this._claim()) return null;
    const c = this.ctx, t = c.currentTime, n = this._noiseSrc(), bp = c.createBiquadFilter(), ng = c.createGain();
    const o = c.createOscillator(), og = c.createGain();
    bp.type = 'bandpass'; bp.Q.value = 4; bp.frequency.value = 2600 * pitch;
    this._env(ng, t, gain, 0.003, 0.09);
    n.connect(bp); bp.connect(ng); ng.connect(this.master);
    o.type = 'sawtooth'; o.frequency.setValueAtTime(1800 * pitch, t); o.frequency.exponentialRampToValueAtTime(180 * pitch, t + 0.14);
    this._env(og, t, gain * 0.5, 0.004, 0.14);
    o.connect(og); og.connect(this.master);
    this._start(n, t, 0.12); o.start(t); o.stop(t + 0.16);
    return this._make([n, bp, ng, o, og], [n, o]);
  }

  // size01 0..1: bigger is lower and longer.
  boom({ size = 0.5, gain = 0.8 } = {}) {
    if (!this._claim()) return null;
    const c = this.ctx, t = c.currentTime, p = pitchForSize(size), dur = 0.45 + 0.5 * size;
    const o = c.createOscillator(), og = c.createGain(), n = this._noiseSrc(), lp = c.createBiquadFilter(), ng = c.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150 * p, t); o.frequency.exponentialRampToValueAtTime(32, t + dur);
    this._env(og, t, gain, 0.006, dur);
    lp.type = 'lowpass'; lp.frequency.setValueAtTime(1400 * p, t); lp.frequency.exponentialRampToValueAtTime(120, t + dur * 0.7);
    this._env(ng, t, gain * 0.7, 0.004, dur * 0.7);
    o.connect(og); og.connect(this.master); n.connect(lp); lp.connect(ng); ng.connect(this.master);
    o.start(t); o.stop(t + dur + 0.05); this._start(n, t, dur * 0.7 + 0.05);
    return this._make([o, og, n, lp, ng], [o, n]);
  }

  // Bell-like partials. notes: semitone offsets from a base of 880 Hz * pitch.
  chime({ pitch = 1, notes = [0], gap = 0.0, gain = 0.25, dur = 0.9 } = {}) {
    if (!this._claim()) return null;
    const c = this.ctx, t0 = c.currentTime, nodes = [], sources = [];
    notes.forEach((semi, i) => {
      const t = t0 + i * gap, f = 880 * pitch * Math.pow(2, semi / 12);
      for (const [mul, amp] of [[1, 1], [2.76, 0.3]]) {
        const o = c.createOscillator(), g = c.createGain();
        o.type = 'sine'; o.frequency.value = f * mul; this._env(g, t, gain * amp / Math.sqrt(notes.length), 0.004, dur / mul ** 0.5);
        o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
        nodes.push(o, g); sources.push(o);
      }
    });
    return this._make(nodes, sources);
  }
  sparkle({ pitch = 1, gain = 0.22 } = {}) {
    const semis = [0, 4, 7, 12, 16].map((s) => s + Math.round(Math.random() * 2));
    return this.chime({ pitch, notes: semis, gap: 0.045, gain, dur: 0.6 });
  }

  // ---- continuous voices: handle with set()/stop(). Counted against the voice cap.
  hum({ pitch = 1, level = 0.5 } = {}) {
    if (!this._claim()) return null;
    const c = this.ctx, t = c.currentTime, g = c.createGain(), lp = c.createBiquadFilter();
    const lfo = c.createOscillator(), lfoG = c.createGain(), oscs = [];
    lp.type = 'lowpass'; lp.Q.value = 3; g.gain.value = 0;
    for (const cents of [-9, 0, 9]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.detune.value = cents; o.connect(lp); oscs.push(o); }
    lp.connect(g); g.connect(this.master);
    lfo.frequency.value = 5.5; lfoG.gain.value = 0; lfo.connect(lfoG); lfoG.connect(g.gain);
    const handle = { done: false };
    handle.set = (lv, p) => {
      if (handle.done) return;
      lv = clamp(lv, 0, 1); const now = c.currentTime;
      oscs.forEach((o) => o.frequency.setTargetAtTime(95 * (p ?? pitch), now, 0.05));
      lp.frequency.setTargetAtTime(300 + 1500 * lv, now, 0.05);
      g.gain.setTargetAtTime(0.05 + 0.2 * lv, now, 0.05);
      lfoG.gain.setTargetAtTime(0.02 + 0.05 * lv, now, 0.05);
    };
    handle.stop = () => {
      if (handle.done) return; handle.done = true;
      const now = c.currentTime; g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0, now, 0.05);
      for (const o of [...oscs, lfo]) o.stop(now + 0.25);
    };
    for (const o of [...oscs, lfo]) o.start(t);
    handle.voice = this._make([...oscs, lfo, lfoG, lp, g], [...oscs, lfo]);
    handle.set(level, pitch);
    return handle;
  }

  // Poisson-timed ticks while active. update(dt) must be called regularly (EffectEngine does).
  crackle({ level = 0.5, gain = 0.3 } = {}) {
    if (!this._claim()) return null;
    const h = { done: false, level: clamp(level, 0, 1), gain, next: 0 };
    h.set = (lv) => { h.level = clamp(lv, 0, 1); };
    h.stop = () => { h.done = true; this.crackles.delete(h); this.voices.delete(h.voice); };
    h.voice = { nodes: [], sources: [], done: false }; this.voices.add(h.voice);
    h.next = this.ctx.currentTime; this.crackles.add(h);
    return h;
  }
  _tick(gain) {
    if (this.liveTicks >= this.maxTicks) return;
    const c = this.ctx, t = Math.max(c.currentTime, this._tickT || 0), d = 0.002 + Math.random() * 0.006;
    const s = this._noiseSrc(), hp = c.createBiquadFilter(), g = c.createGain();
    hp.type = 'highpass'; hp.frequency.value = 2500 + Math.random() * 3000;
    g.gain.setValueAtTime(gain * (0.4 + Math.random() * 0.6), t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(hp); hp.connect(g); g.connect(this.master);
    this.liveTicks++;
    s.onended = () => { this.liveTicks--; for (const n of [s, hp, g]) try { n.disconnect(); } catch {} };
    s.start(t, Math.random() * 0.5); s.stop(t + d + 0.002);
  }
  update() {
    if (!this.active) return;
    const now = this.ctx.currentTime;
    for (const h of this.crackles) {
      const rate = h.level * 70;
      if (rate < 1) { h.next = now; continue; }
      let guard = 0;
      while (h.next < now + 0.04 && guard++ < 8) {
        this._tickT = Math.max(h.next, now); this._tick(h.gain * (0.5 + h.level));
        h.next += -Math.log(1 - Math.random()) / rate;
      }
      if (h.next < now) h.next = now;
    }
  }

  stopAll() {
    for (const h of [...this.crackles]) h.stop();
    for (const v of [...this.voices]) {
      for (const s of v.sources) try { s.stop(); } catch {}
      this._free(v);
    }
  }
}

export const sfx = new Sfx();
