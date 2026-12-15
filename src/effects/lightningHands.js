import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { glow, neonStroke, boltPoints } from '../fx/draw.js';
import { rand, hsl, TAU } from '../util.js';

export const def = {
  id: 'lightning_hands', name: 'Lightning Hands', category: 'Magic', tags: [],
  description: 'Move your hand fast and electric arcs crackle from your fingertips.',
  trigger: 'Fast hand movement', triggers: ['fast_move'], cooldown: 0, perf: 2, hue: 215, icon: 'bolt',
  hint: 'Wave a hand quickly.',
};
const TIPS = [4, 8, 12, 16, 20];

export class LightningHands extends Effect {
  constructor(...a) { super(...a); this.h = new Map(); this.regen = 0; this.seed = 1; this.t = 0; }
  onStart(ev) { this.h.set(ev.handId, { hand: ev.hand, a: 0, off: false, bolts: [] }); }
  onHeld(ev) { const x = this.h.get(ev.handId); if (x) { x.hand = ev.hand; x.off = false; } }
  onRelease(ev) { const x = this.h.get(ev.handId); if (x) x.off = true; }
  onLost(ev) { this.h.delete(ev.handId); }

  update(dt) {
    this.t += dt; this.regen -= dt;
    const roll = this.regen <= 0; if (roll) { this.regen = 1 / 20; this.seed++; }
    const u = this.u;
    for (const [id, x] of this.h) {
      x.a += ((x.off ? 0 : 1) - x.a) * Math.min(1, dt * 14);
      if (x.off && x.a < 0.03) { this.h.delete(id); continue; }
      if (roll) {
        const i = x.hand.img, S = x.hand.S; x.bolts = [];
        TIPS.forEach((f, k) => {
          const a = Math.random() * TAU, d = S * rand(1, 2.6);
          const to = { x: i[f].x + Math.cos(a) * d, y: i[f].y + Math.sin(a) * d };
          x.bolts.push(boltPoints(i[f], to, 7, d * 0.28, this.seed * 17 + k));
        });
        const o = TIPS[(Math.random() * 5) | 0];
        if (Math.random() < 0.7 * this.api.q) this.pool.spawn({ kind: K.SPARK, x: i[o].x, y: i[o].y, vx: rand(-300, 300) * u, vy: rand(-300, 300) * u, drag: 3, life: 0.3, size: 5 * u, hue: 210, col: hsl(210, 100, 85), trail: 0.04 });
      }
    }
  }
  draw(ctx) {
    ctx.globalCompositeOperation = 'lighter';
    for (const x of this.h.values()) {
      for (const b of x.bolts) neonStroke(ctx, b, 3 * this.u, this.hue(0), x.a);
      for (const f of TIPS) glow(ctx, x.hand.img[f].x, x.hand.img[f].y, 20 * this.u * x.a, this.hue(0), 0.85);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  reset() { this.h.clear(); }
}
