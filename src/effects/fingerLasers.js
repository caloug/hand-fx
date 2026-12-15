import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { glow } from '../fx/draw.js';
import { rayToEdge, norm, hsl, rand, TAU } from '../util.js';

export const def = {
  id: 'finger_lasers', name: 'Finger Lasers', category: 'Drawing', tags: [],
  description: 'Thin, precise laser beams shoot from your pointing fingertip.',
  trigger: 'Point (index finger)', triggers: ['point'], cooldown: 0, perf: 1, hue: 355, icon: 'finger',
  hint: 'Point at the screen. The beam follows the direction of your finger.',
};

export class FingerLasers extends Effect {
  constructor(...a) { super(...a); this.beams = new Map(); this.t = 0; }

  onStart(ev) { this.beams.set(ev.handId, { hand: ev.hand, a: 0, off: false, slot: this.beams.size % 2 }); }
  onHeld(ev) { const b = this.beams.get(ev.handId); if (b) { b.hand = ev.hand; b.off = false; } }
  onRelease(ev) { const b = this.beams.get(ev.handId); if (b) b.off = true; }
  onLost(ev) { this.beams.delete(ev.handId); }

  update(dt) {
    this.t += dt;
    for (const [id, b] of this.beams) {
      b.a += ((b.off ? 0 : 1) - b.a) * Math.min(1, dt * 16);
      if (b.off && b.a < 0.03) { this.beams.delete(id); continue; }
      const i = b.hand.img;
      b.p = { x: i[8].x, y: i[8].y };
      b.d = norm({ x: i[8].x - i[5].x, y: i[8].y - i[5].y });
      b.hit = rayToEdge(b.p, b.d, this.W, this.H);
      if (b.a > 0.6 && Math.random() < 0.6 * this.api.q) {
        const a = Math.atan2(-b.d.y, -b.d.x) + rand(-1.1, 1.1), v = rand(120, 500) * this.u;
        const hh = this.hue(b.slot * 190);
        this.pool.spawn({ kind: K.SPARK, x: b.hit.x, y: b.hit.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 3, life: rand(0.15, 0.4), size: 5 * this.u, hue: hh, col: hsl(hh, 100, 75), trail: 0.04 });
      }
    }
  }

  draw(ctx) {
    const u = this.u;
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round';
    for (const b of this.beams.values()) {
      if (!b.p) continue;
      const hue = this.hue(b.slot * 190), flick = 1 + 0.08 * Math.sin(this.t * 55);
      const w = 5 * u * flick * b.a;
      ctx.strokeStyle = hsl(hue, 100, 55, 0.2 * b.a); ctx.lineWidth = w * 4;
      ctx.beginPath(); ctx.moveTo(b.p.x, b.p.y); ctx.lineTo(b.hit.x, b.hit.y); ctx.stroke();
      ctx.strokeStyle = hsl(hue, 100, 65, 0.7 * b.a); ctx.lineWidth = w * 1.6;
      ctx.beginPath(); ctx.moveTo(b.p.x, b.p.y); ctx.lineTo(b.hit.x, b.hit.y); ctx.stroke();
      ctx.strokeStyle = `rgba(255,255,255,${0.95 * b.a})`; ctx.lineWidth = Math.max(1, w * 0.5);
      ctx.beginPath(); ctx.moveTo(b.p.x, b.p.y); ctx.lineTo(b.hit.x, b.hit.y); ctx.stroke();
      glow(ctx, b.p.x, b.p.y, 30 * u * b.a, hue, 0.9);
      glow(ctx, b.hit.x, b.hit.y, 22 * u * b.a, hue, 0.8);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  reset() { this.beams.clear(); }
}
