import { Effect } from './base.js';
import { K, jit } from '../fx/particles.js';
import { glow } from '../fx/draw.js';
import { rand, hsl } from '../util.js';

export const def = {
  id: 'fire_hands', name: 'Fire Hands', category: 'Magic', tags: [],
  description: 'Close your fist and it bursts into flames with rising embers and heat glow.',
  trigger: 'Fist', triggers: ['fist'], cooldown: 0, perf: 2, hue: 20, icon: 'flame',
  sound: { hold: 'crackle' },
  hint: 'Make a fist.',
};

export class FireHands extends Effect {
  constructor(...a) { super(...a); this.h = new Map(); this.acc = 0; }
  onStart(ev) { this.h.set(ev.handId, { hand: ev.hand, a: 0, off: false }); }
  onHeld(ev) { const x = this.h.get(ev.handId); if (x) { x.hand = ev.hand; x.off = false; } }
  onRelease(ev) { const x = this.h.get(ev.handId); if (x) x.off = true; }
  onLost(ev) { this.h.delete(ev.handId); }

  update(dt) {
    const u = this.u;
    for (const [id, x] of this.h) {
      x.a += ((x.off ? 0 : 1) - x.a) * Math.min(1, dt * 9);
      if (x.off && x.a < 0.03) { this.h.delete(id); continue; }
      if (x.off) continue;
      const c = x.hand.palm, S = x.hand.S;
      const cnt = this.n(170) * dt; x.acc = (x.acc || 0) + cnt;
      while (x.acc >= 1) {
        x.acc -= 1;
        const hh = this.hue(rand(-12, 25));
        this.pool.spawn({ kind: K.GLOW, x: c.x + rand(-0.7, 0.7) * S, y: c.y + rand(-0.5, 0.4) * S, vx: rand(-40, 40) * u, vy: -rand(120, 360) * u, from: x.hand.vel, inherit: 0.35, buoy: 90 * u, drag: jit(0.4, 0.4), jl: 0.2, life: rand(0.35, 0.8), size: jit(rand(0.28, 0.6) * S, 0.2), hue: hh, grow: -0.6, alpha: 0.42, fade: 0.9 });
      }
      if (Math.random() < dt * 22 * this.api.q) this.pool.spawn({ kind: K.SPARK, x: c.x + rand(-S, S), y: c.y - S * 0.3, vx: rand(-60, 60) * u, vy: -rand(150, 420) * u, from: x.hand.vel, inherit: 0.35, buoy: 60 * u, windK: 0.6, drag: jit(0.3, 0.4), jl: 0.25, life: rand(0.8, 1.6), size: rand(3, 6) * u, hue: 30, col: hsl(30, 100, 65), trail: 0.03, fade: 1 });
    }
  }
  draw(ctx) {
    ctx.globalCompositeOperation = 'lighter';
    for (const x of this.h.values()) glow(ctx, x.hand.palm.x, x.hand.palm.y, x.hand.S * 2.4 * x.a, this.hue(5), 0.3 * x.a);
    ctx.globalCompositeOperation = 'source-over';
  }
  reset() { this.h.clear(); }
}
