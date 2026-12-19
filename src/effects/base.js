// Base class for effects. An effect never looks at landmarks to recognise gestures:
// it reacts to gesture events from the GestureManager and uses `frame` only for positions.
//
//   frame = { W, H, u, t, dt, hands: [hand], face: {cx, top, w, h}|null, faceMesh, mirror }
//   `u` is one "design pixel": min(W, H) / 1000. Use it so effects look the same at any resolution.
import { clamp } from '../util.js';

export class Effect {
  constructor(api, def, settings) {
    this.api = api;       // { pool, W, H, u, q, shake(amount), flash(...), size... } shared with the engine
    this.def = def;
    this.s = settings;    // live settings object: intensity, hue, plus the effect's own options
  }
  get u() { return this.api.u; }
  get W() { return this.api.W; }
  get H() { return this.api.H; }
  get pool() { return this.api.pool; }

  // Particle/ring count scaled by quality and the user's intensity slider.
  n(x) { return Math.max(0, Math.round(x * this.api.q * clamp(this.s.intensity ?? 1, 0.1, 3) * (this.api.gain ?? 1))); }
  // Base hue: user colour override or the effect's default.
  hue(offset = 0) { return (((this.s.hue ?? this.def.hue ?? 200) + offset) % 360 + 360) % 360; }

  // Mean velocity (canvas px/s) of the hand(s) in a gesture event, for particles that inherit motion. Zero object if unknown.
  handVel(ev) {
    const a = ev && ev.hand && ev.hand.vel, b = ev && ev.handB && ev.handB.vel;
    if (a && b) return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    return a || b || { x: 0, y: 0 };
  }

  onEvent(ev) {
    switch (ev.type) {
      case 'gestureStarted': this.onStart(ev); break;
      case 'gestureHeld': this.onHeld(ev); break;
      case 'gestureReleased': this.onRelease(ev); break;
      case 'gestureLost': this.onLost(ev); break;
    }
  }
  onStart() {}
  onHeld() {}
  onRelease() {}
  onLost(ev) { this.onRelease(ev); }

  update() {}
  draw() {}
  post() {}          // optional full-canvas pass after everything is drawn
  clear() {}         // user pressed "clear"
  reset() {}         // effect deselected or camera stopped: drop all state
  get hasPost() { return false; }
  // Depth layers this effect draws into: 'behind' (under the hands: fingers occlude it) and/or 'front'.
  // draw(ctx, frame, layer) is called once per declared layer. Effects without a declaration draw in 'front'.
  get layers() { return this.def.layers || ['front']; }
  // False when the effect has nothing on screen: lets the compositor skip the hand cut-out pass.
  get active() { return true; }
  get light() { return this.api.light; }
}
