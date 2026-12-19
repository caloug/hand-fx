// Maps effect events to sfx voices. An effect declares `sound: { start, hold, release }` in its def.
// Each slot is a voice name (or an array of names). `hold` must be a continuous voice: 'hum' or 'crackle'.
// One-shot names: whoosh, whooshDown, zap, boom, chime, sparkle, softChime.
import { pitchForSize } from './sfx.js';
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const list = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);

export class SoundBoard {
  constructor(sfx, api) { this.sfx = sfx; this.api = api; this.loops = new Map(); this.stale = 0.6; }

  // Size 0..1 of what the gesture is making (distance between two hands, or one hand's span).
  size(ev) {
    const m = Math.min(this.api.W, this.api.H) || 720;
    if (ev.hand && ev.handB) return clamp(Math.hypot(ev.hand.palm.x - ev.handB.palm.x, ev.hand.palm.y - ev.handB.palm.y) / (0.9 * m), 0, 1);
    return clamp((ev.hand?.S ?? 0.25 * m) / (0.6 * m), 0, 1);
  }
  speed(ev) {
    const m = Math.min(this.api.W, this.api.H) || 720;
    return clamp(Math.max(ev.hand?.speed ?? 0, ev.handB?.speed ?? 0) / (1.6 * m), 0, 1);
  }

  handle(id, def, ev) {
    const snd = def.sound; if (!snd || !this.sfx.active) return;
    const key = `${id}|${ev.handId}`;
    if (ev.type === 'gestureStarted') {
      for (const n of list(snd.start)) this.shot(n, ev);
      if (snd.hold && !ev.instant && !this.loops.has(key)) {
        const h = snd.hold === 'crackle' ? this.sfx.crackle({ level: 0.3 }) : this.sfx.hum({ level: 0.3 });
        if (h) this.loops.set(key, { h, kind: snd.hold, age: 0, size: this.size(ev) });
      }
    } else if (ev.type === 'gestureHeld') {
      const l = this.loops.get(key); if (!l) return;
      l.age = 0; l.size = this.size(ev);
      if (l.kind === 'hum') l.h.set(0.3 + 0.7 * l.size, 0.75 + 0.4 * clamp(ev.held / 1.4, 0, 1) + 0.5 * l.size);
      else l.h.set(Math.max(0.2, this.speed(ev)));
    } else if (ev.type === 'gestureReleased' || ev.type === 'gestureLost') {
      const l = this.loops.get(key), size = l ? l.size : this.size(ev);
      this.end(key);
      if (ev.type === 'gestureReleased' && !ev.instant) for (const n of list(snd.release)) this.shot(n, ev, size);
    }
  }

  shot(name, ev, size = this.size(ev)) {
    const s = this.sfx, p = pitchForSize(size);
    switch (name) {
      case 'whoosh': return s.whoosh({ pitch: p });
      case 'whooshDown': return s.whoosh({ pitch: p, up: false });
      case 'zap': return s.zap({ pitch: 0.8 + 0.4 * this.speed(ev) });
      case 'boom': return s.boom({ size });
      case 'chime': return s.chime({ pitch: p * 0.8, notes: [0, 7, 12], gap: 0.07 });
      case 'softChime': return s.chime({ pitch: p, notes: [0, 7], gap: 0.09, gain: 0.12, dur: 1.1 });
      case 'sparkle': return s.sparkle({ pitch: p });
    }
    return null;
  }

  end(key) { const l = this.loops.get(key); if (l) { l.h.stop(); this.loops.delete(key); } }
  stopEffect(id) { for (const k of [...this.loops.keys()]) if (k.startsWith(id + '|')) this.end(k); }
  stopAll() { for (const k of [...this.loops.keys()]) this.end(k); }

  // Called every frame: drives crackle ticks and drops loops whose hold events stopped arriving.
  update(dt) {
    if (!this.sfx.active) { if (this.loops.size) this.stopAll(); return; }
    for (const [k, l] of this.loops) if ((l.age += dt) > this.stale) this.end(k);
    this.sfx.update(dt);
  }
}
