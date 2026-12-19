import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { glow } from '../fx/draw.js';
import { rayToEdge, hsl, rand, TAU, clamp } from '../util.js';

export const def = {
  id: 'laser_burst', name: 'Laser Burst', category: 'Reactions', tags: ['Trending'],
  description: 'Powerful beams fire from each rock-on hand, with bright cores, glow and travelling energy.',
  trigger: 'Rock-on (horns)', triggers: ['rock'], cooldown: 0, perf: 2, hue: 320, icon: 'laser',
  sound: { start: 'zap' },
  hint: 'Make the rock-on sign with one or both hands.',
};

const HUES = [320, 185];

export class LaserBurst extends Effect {
  constructor(...a) { super(...a); this.beams = new Map(); this.t = 0; this.order = 0; }

  onStart(ev) { this.beams.set(ev.handId, { hand: ev.hand, age: 0, off: false, a: 0, slot: this.beams.size % 2 }); }
  onHeld(ev) { const b = this.beams.get(ev.handId); if (b) { b.hand = ev.hand; b.off = false; } }
  onRelease(ev) { const b = this.beams.get(ev.handId); if (b) b.off = true; }
  onLost(ev) { this.beams.delete(ev.handId); }

  update(dt) {
    this.t += dt;
    const u = this.u;
    for (const [id, b] of this.beams) {
      b.age += dt;
      b.a += ((b.off ? 0 : 1) - b.a) * Math.min(1, dt * (b.off ? 14 : 20));
      if (b.off && b.a < 0.02) { this.beams.delete(id); continue; }
      const o = this.origin(b), hit = rayToEdge(o.p, o.d, this.W, this.H);
      b.o = o; b.hit = hit;
      if (b.a > 0.5) {
        for (let i = 0; i < this.n(2); i++) {
          const a = Math.atan2(-o.d.y, -o.d.x) + rand(-1.3, 1.3), v = rand(200, 800) * u;
          this.pool.spawn({ kind: K.SPARK, x: hit.x, y: hit.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2, life: rand(0.2, 0.5), size: 6 * u, hue: this.s.hue ?? HUES[b.slot], col: hsl(this.s.hue ?? HUES[b.slot], 100, 75), trail: 0.04 });
        }
      }
    }
  }

  origin(b) {
    const h = b.hand;
    const d = h.dir;
    return { p: { x: h.palm.x + d.x * h.S * 0.9, y: h.palm.y + d.y * h.S * 0.9 }, d };
  }

  draw(ctx) {
    const u = this.u;
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (const b of this.beams.values()) {
      if (!b.o) continue;
      const { p } = b.o, hit = b.hit, hue = this.s.hue ?? HUES[b.slot];
      const grow = clamp(b.age / 0.14, 0, 1);
      const ex = p.x + (hit.x - p.x) * grow, ey = p.y + (hit.y - p.y) * grow;
      const pulse = 1 + 0.12 * Math.sin(this.t * 38 + b.slot) + 0.05 * Math.sin(this.t * 91);
      const w = 26 * u * pulse * b.a;
      ctx.strokeStyle = hsl(hue, 100, 55, 0.14 * b.a); ctx.lineWidth = w * 3.2;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = hsl(hue, 100, 62, 0.5 * b.a); ctx.lineWidth = w;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = hsl(hue, 40, 96, 0.95 * b.a); ctx.lineWidth = w * 0.3;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ex, ey); ctx.stroke();
      // energy packets travelling along the beam
      ctx.setLineDash([46 * u, 190 * u]); ctx.lineDashOffset = -this.t * 1700 * u;
      ctx.strokeStyle = `rgba(255,255,255,${0.7 * b.a})`; ctx.lineWidth = w * 0.55;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.setLineDash([]);
      glow(ctx, p.x, p.y, 70 * u * b.a * pulse, hue, 0.95);
      if (grow >= 1) glow(ctx, hit.x, hit.y, 55 * u * b.a, hue, 0.9);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  reset() { this.beams.clear(); }
}
