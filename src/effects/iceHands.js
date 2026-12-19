import { Effect } from './base.js';
import { K, jit } from '../fx/particles.js';
import { glow } from '../fx/draw.js';
import { rand, hsl, TAU } from '../util.js';

export const def = {
  id: 'ice_hands', name: 'Ice Hands', category: 'Magic', tags: [],
  description: 'An open palm radiates frost: icy glow, drifting snow and crystal shards.',
  trigger: 'Open palm', triggers: ['open_palm'], cooldown: 0, perf: 2, hue: 195, icon: 'snow',
  sound: { start: 'softChime' },
  hint: 'Show an open palm.',
};

export class IceHands extends Effect {
  constructor(...a) { super(...a); this.h = new Map(); this.t = 0; }
  onStart(ev) { this.h.set(ev.handId, { hand: ev.hand, a: 0, off: false, acc: 0 }); }
  onHeld(ev) { const x = this.h.get(ev.handId); if (x) { x.hand = ev.hand; x.off = false; } }
  onRelease(ev) { const x = this.h.get(ev.handId); if (x) x.off = true; }
  onLost(ev) { this.h.delete(ev.handId); }

  update(dt) {
    this.t += dt; const u = this.u;
    for (const [id, x] of this.h) {
      x.a += ((x.off ? 0 : 1) - x.a) * Math.min(1, dt * 8);
      if (x.off && x.a < 0.03) { this.h.delete(id); continue; }
      if (x.off) continue;
      const c = x.hand.palm, S = x.hand.S;
      x.acc += this.n(70) * dt;
      while (x.acc >= 1) {
        x.acc -= 1; const a = rand(TAU), d = rand(0.2, 1.3) * S;
        this.pool.spawn({ kind: K.STAR, x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d, vx: Math.cos(a) * 40 * u, vy: rand(-30, 60) * u, from: x.hand.vel, inherit: 0.2, windK: 1.2, drag: jit(0.5, 0.4), jl: 0.2, life: rand(0.7, 1.5), size: rand(6, 13) * u, hue: rand(185, 205), tw: rand(6) });
      }
      if (Math.random() < dt * 9 * this.api.q) {
        const a = rand(TAU);
        this.pool.spawn({ kind: K.SHARD, x: c.x + Math.cos(a) * S * 0.8, y: c.y + Math.sin(a) * S * 0.8, vx: Math.cos(a) * 150 * u, vy: Math.sin(a) * 150 * u, from: x.hand.vel, inherit: 0.2, drag: jit(1.5, 0.3), life: rand(0.6, 1.1), size: rand(8, 16) * u, rot: rand(TAU), vrot: rand(-4, 4), hue: 195, col: hsl(195, 90, 80) });
      }
    }
  }
  draw(ctx) {
    ctx.globalCompositeOperation = 'lighter';
    for (const x of this.h.values()) {
      const c = x.hand.palm, S = x.hand.S;
      glow(ctx, c.x, c.y, S * 2.6 * x.a, this.hue(0), 0.4 * x.a);
      glow(ctx, c.x, c.y, S * 1.2 * x.a, this.hue(15), 0.3 * x.a);
      ctx.strokeStyle = hsl(this.hue(10), 90, 85, 0.5 * x.a); ctx.lineWidth = 2 * this.u;
      for (let k = 0; k < 6; k++) { const a = this.t * 0.6 + k * Math.PI / 3; ctx.beginPath(); ctx.moveTo(c.x, c.y); ctx.lineTo(c.x + Math.cos(a) * S * 1.5 * x.a, c.y + Math.sin(a) * S * 1.5 * x.a); ctx.stroke(); }
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  reset() { this.h.clear(); }
}
