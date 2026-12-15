import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { glow } from '../fx/draw.js';
import { rand, hsl, TAU, easeOutBack } from '../util.js';

export const def = {
  id: 'portal', name: 'Portal', category: 'Magic', tags: [],
  description: 'An orange-and-blue swirling portal opens between your thumb and index finger.',
  trigger: 'L shape (thumb + index)', triggers: ['l_shape'], cooldown: 0, perf: 2, hue: 25, icon: 'portal',
  hint: 'Make an L with thumb and index finger, other fingers curled.',
  layers: ['behind', 'front'],
};

export class Portal extends Effect {
  constructor(...a) { super(...a); this.p = new Map(); this.t = 0; }
  onStart(ev) { this.p.set(ev.handId, { hand: ev.hand, a: 0, off: false, age: 0 }); }
  onHeld(ev) { const p = this.p.get(ev.handId); if (p) { p.hand = ev.hand; p.off = false; } }
  onRelease(ev) { const p = this.p.get(ev.handId); if (p) p.off = true; }
  onLost(ev) { this.p.delete(ev.handId); }

  update(dt) {
    this.t += dt;
    for (const [id, p] of this.p) {
      p.age += dt; p.a += ((p.off ? 0 : 1) - p.a) * Math.min(1, dt * 10);
      if (p.off && p.a < 0.02) { this.p.delete(id); continue; }
      const i = p.hand.img;
      p.c = { x: (i[4].x + i[8].x) / 2, y: (i[4].y + i[8].y) / 2 };
      p.r = Math.hypot(i[4].x - i[8].x, i[4].y - i[8].y) * 0.5;
      if (p.a > 0.5 && p.r > 12 * this.u) for (let k = 0; k < this.n(2); k++) {
        const a = rand(TAU), orange = Math.random() < 0.5;
        this.pool.spawn({ kind: K.SPARK, x: p.c.x + Math.cos(a) * p.r, y: p.c.y + Math.sin(a) * p.r, vx: -Math.sin(a) * 160 * this.u, vy: Math.cos(a) * 160 * this.u, life: rand(0.3, 0.7), size: 5 * this.u, hue: orange ? 28 : 200, col: hsl(orange ? 28 : 200, 100, 70), trail: 0.05 });
      }
    }
  }

  get active() { return this.p.size > 0; }

  draw(ctx, frame, layer) {
    for (const p of this.p.values()) {
      if (!p.c || p.r < 6) continue;
      if (layer === 'front') { if (this.light) { this.light.spill(p.c.x - p.r * 0.4, p.c.y, p.r * 2.4, 25, 0.35 * p.a); this.light.spill(p.c.x + p.r * 0.4, p.c.y, p.r * 2.4, 205, 0.35 * p.a); } continue; }
      const r = p.r * easeOutBack(Math.min(1, p.age / 0.4)) * p.a, c = p.c;
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, c.x - r * 0.3, c.y, r * 2.2, 25, 0.22 * p.a); glow(ctx, c.x + r * 0.3, c.y, r * 2.2, 205, 0.22 * p.a);
      ctx.globalCompositeOperation = 'source-over';
      const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
      g.addColorStop(0, 'rgba(5,0,15,0.95)'); g.addColorStop(0.7, 'rgba(15,5,40,0.8)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
      for (let k = 0; k < 14; k++) {
        const orange = k % 2 === 0, dir = orange ? 1 : -1, a0 = this.t * 2.4 * dir + k * 0.9, rr = r * (0.55 + (k % 7) * 0.07);
        ctx.strokeStyle = hsl(orange ? 28 : 200, 100, 62, 0.6 * p.a); ctx.lineWidth = (3 + (k % 3)) * this.u;
        ctx.beginPath(); ctx.arc(c.x, c.y, rr, a0, a0 + 1 + (k % 3) * 0.4); ctx.stroke();
      }
      ctx.strokeStyle = hsl(28, 100, 65, 0.95 * p.a); ctx.lineWidth = 7 * this.u;
      ctx.beginPath(); ctx.arc(c.x, c.y, r, this.t, this.t + Math.PI); ctx.stroke();
      ctx.strokeStyle = hsl(200, 100, 65, 0.95 * p.a);
      ctx.beginPath(); ctx.arc(c.x, c.y, r, this.t + Math.PI, this.t + TAU); ctx.stroke();
      ctx.globalCompositeOperation = 'source-over';
    }
  }
  reset() { this.p.clear(); }
}
