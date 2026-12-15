// Owns the particle pool, the active effect instances, and the event -> effect dispatch.
import { ParticlePool } from './fx/particles.js';
import { EFFECTS, EFFECT_BY_ID } from './effectRegistry.js';
import { LightField } from './fx/light.js';

export const QUALITY = { low: 0.4, medium: 0.7, high: 1.0 };

export class EffectEngine {
  constructor() {
    this.pool = new ParticlePool(3200);
    this.instances = new Map();      // id -> effect instance (enabled effects only)
    this.settings = {};              // id -> live settings object
    this.cool = new Map();           // effect id -> time before it may trigger again
    this.suppressed = new Set();     // "effectId|handId|gesture" started during cooldown: ignore its held/release
    this.shakeAmt = 0;
    this.flashes = [];
    this.api = {
      pool: this.pool, light: new LightField(), W: 1280, H: 720, u: 0.72, q: QUALITY.medium, gain: 1,
      shake: (a) => { this.shakeAmt = Math.max(this.shakeAmt, a); },
    };
  }

  setSize(W, H) { this.api.W = W; this.api.H = H; this.api.u = Math.min(W, H) / 1000; }
  setQuality(name) { this.api.q = QUALITY[name] ?? QUALITY.medium; }

  settingsFor(id) {
    let s = this.settings[id];
    if (!s) {
      const def = EFFECT_BY_ID[id];
      s = { intensity: 1, hue: null, trigger: null };
      for (const o of def.options || []) s[o.key] = o.default;
      this.settings[id] = s;
    }
    return s;
  }

  // Replace stored settings (e.g. loaded from localStorage) without losing defaults.
  loadSettings(saved) {
    for (const [id, v] of Object.entries(saved || {})) if (EFFECT_BY_ID[id]) Object.assign(this.settingsFor(id), v);
  }

  setEnabled(ids) {
    const want = new Set(ids.filter((id) => EFFECT_BY_ID[id]));
    for (const [id, inst] of this.instances) if (!want.has(id)) { inst.reset(); this.instances.delete(id); }
    for (const id of want) {
      if (this.instances.has(id)) continue;
      const def = EFFECT_BY_ID[id];
      this.instances.set(id, def.create(this.api, def, this.settingsFor(id)));
    }
    // keep draw order stable: registry order
    this.order = EFFECTS.filter((d) => this.instances.has(d.id)).map((d) => d.id);
  }

  get enabled() { return [...this.instances.keys()]; }

  triggersOf(id) {
    const s = this.settings[id];
    return s && s.trigger ? [s.trigger] : EFFECT_BY_ID[id].triggers;
  }

  dispatch(events, now) {
    for (const ev of events) {
      for (const [id, inst] of this.instances) {
        if (!this.triggersOf(id).includes(ev.gesture)) continue;
        const key = `${id}|${ev.handId}|${ev.gesture}`;
        if (ev.type === 'gestureStarted') {
          if (now < (this.cool.get(id) ?? 0)) { this.suppressed.add(key); continue; }
          this.suppressed.delete(key);
          const cd = EFFECT_BY_ID[id].cooldown ?? 0;
          if (cd) this.cool.set(id, now + cd);
        } else if (this.suppressed.has(key)) {
          if (ev.type === 'gestureReleased' || ev.type === 'gestureLost') this.suppressed.delete(key);
          continue;
        }
        inst.onEvent(ev);
      }
    }
  }

  update(dt, frame) {
    this.pool.update(dt);
    this.api.light.begin();
    for (const id of this.order || []) this.instances.get(id).update(dt, frame);
    this.shakeAmt *= Math.pow(0.001, dt); // decays to ~0 within a second
    if (this.shakeAmt < 0.3) this.shakeAmt = 0;
  }

  // True when something is drawn on the 'behind' layer, so the hand cut-out has to be composited this frame.
  get needsForeground() {
    for (const i of this.instances.values()) if (i.layers.includes('behind') && i.active) return true;
    return false;
  }

  // Effects first (in registry order), shared particles last so they sit on top. layer: 'behind' | 'front'.
  draw(ctx, frame, layer = 'front') {
    for (const id of this.order || []) { const i = this.instances.get(id); if (i.layers.includes(layer)) i.draw(ctx, frame, layer); }
    if (layer === 'front') this.pool.draw(ctx);
  }

  post(ctx, frame) {
    for (const id of this.order || []) { const i = this.instances.get(id); if (i.hasPost) i.post(ctx, frame); }
  }

  shakeOffset() {
    if (!this.shakeAmt) return null;
    const a = this.shakeAmt;
    return { x: (Math.random() - 0.5) * a, y: (Math.random() - 0.5) * a };
  }

  clearAll() { for (const i of this.instances.values()) i.clear(); }
  resetAll() { for (const i of this.instances.values()) i.reset(); this.pool.clear(); this.suppressed.clear(); this.shakeAmt = 0; }
}
