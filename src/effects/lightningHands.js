import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { glow, lightning, drawLightning } from '../fx/draw.js';
import { rand, hsl, TAU, mulberry32 } from '../util.js';

export const def = {
  id: 'lightning_hands', name: 'Lightning Hands', category: 'Magic', tags: [],
  description: 'Move your hand fast and electric arcs crackle from your fingertips.',
  trigger: 'Fast hand movement', triggers: ['fast_move'], cooldown: 0, perf: 2, hue: 215, icon: 'bolt',
  sound: { start: 'zap', hold: 'crackle' },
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
    // Re-rolled at 30 Hz and held between rolls: the shape snaps like a real arc instead of wobbling.
    const roll = this.regen <= 0; if (roll) { this.regen = 1 / 30; this.seed++; }
    const u = this.u;
    for (const [id, x] of this.h) {
      x.a += ((x.off ? 0 : 1) - x.a) * Math.min(1, dt * 14);
      if (x.off && x.a < 0.03) { this.h.delete(id); continue; }
      if (roll) {
        const i = x.hand.img, S = x.hand.S, rnd = mulberry32(this.seed * 7919 + id * 131); x.bolts = [];
        TIPS.forEach((f, k) => {
          const a = rnd() * TAU, d = S * (1 + rnd() * 1.6);
          x.bolts.push({ tip: f, at: { x: i[f].x, y: i[f].y }, ...lightning(i[f], { x: i[f].x + Math.cos(a) * d, y: i[f].y + Math.sin(a) * d }, rnd, { sway: 0.2, levels: 5, branches: rnd() < 0.6 ? 2 : 1 }) });
        });
        // Arcs that jump between neighbouring fingertips, pinned to both, so the hand itself looks charged.
        for (let k = 0; k < TIPS.length - 1; k++) if (rnd() < 0.45) x.bolts.push({ tip: TIPS[k], at: { x: i[TIPS[k]].x, y: i[TIPS[k]].y }, ...lightning(i[TIPS[k]], i[TIPS[k + 1]], rnd, { sway: 0.28, levels: 4, branches: 0 }) });
        const o = TIPS[(Math.random() * 5) | 0];
        if (Math.random() < 0.7 * this.api.q) this.pool.spawn({ kind: K.SPARK, x: i[o].x, y: i[o].y, vx: rand(-300, 300) * u, vy: rand(-300, 300) * u, drag: 3, life: 0.3, size: 5 * u, hue: 210, col: hsl(210, 100, 85), trail: 0.04 });
      }
    }
  }
  draw(ctx) {
    ctx.globalCompositeOperation = 'lighter';
    for (const x of this.h.values()) {
      // Held shapes ride along with their fingertip between 30 Hz re-rolls, so they never detach from the hand.
      for (const b of x.bolts) { const c = x.hand.img[b.tip]; ctx.save(); ctx.translate(c.x - b.at.x, c.y - b.at.y); drawLightning(ctx, b, 2.6 * this.u, this.hue(0), x.a); ctx.restore(); }
      for (const f of TIPS) glow(ctx, x.hand.img[f].x, x.hand.img[f].y, 20 * this.u * x.a, this.hue(0), 0.85);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
  reset() { this.h.clear(); }
}
