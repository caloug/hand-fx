import { Effect } from './base.js';
import { K, heartPath } from '../fx/particles.js';
import { glow, ring } from '../fx/draw.js';
import { clamp, easeOutBack, easeOutCubic, rand, hsl, TAU, dist2 } from '../util.js';

export const def = {
  id: 'heart_explosion', name: 'Heart Explosion', category: 'Reactions', tags: ['Trending'],
  description: 'A glowing heart grows between your hands, then bursts into hearts, gold sparks and confetti.',
  trigger: 'Heart hands', triggers: ['heart'], cooldown: 1.2, perf: 2, hue: 345, icon: 'heart',
  sound: { start: 'sparkle' },
  hint: 'Touch your thumb tips and index tips together to make a heart.',
};

export class HeartExplosion extends Effect {
  constructor(...a) { super(...a); this.h = null; this.rings = []; this.flashA = 0; }

  onStart(ev) {
    const d = ev.handB ? dist2(ev.hand.palm, ev.handB.palm) : 300 * this.u;
    this.h = { x: ev.pos.x, y: ev.pos.y, size: clamp(d * 1.0, 160 * this.u, 520 * this.u), age: 0, done: false, vel: this.handVel(ev) };
  }
  onHeld(ev) {
    const h = this.h; if (!h) return;
    h.x += (ev.pos.x - h.x) * 0.35; h.y += (ev.pos.y - h.y) * 0.35; h.vel = this.handVel(ev);
    if (ev.handB) h.size += (clamp(dist2(ev.hand.palm, ev.handB.palm), 160 * this.u, 520 * this.u) - h.size) * 0.1;
    if (h.age > 1.0) this.explode();
  }
  onRelease() { if (this.h && this.h.age > 0.25) this.explode(); else this.h = null; }
  onLost() { this.h = null; }

  explode() {
    const h = this.h; if (!h) return;
    this.h = null;
    const u = this.u, pool = this.pool, hv = h.vel || { x: 0, y: 0 };
    for (let i = 0; i < this.n(36); i++) {
      const a = rand(TAU), v = rand(250, 900) * u;
      pool.spawn({ kind: K.HEART, x: h.x, y: h.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 200 * u, from: hv, inherit: 0.15, ay: 650 * u, drag: 0.9, life: rand(1, 1.9), size: rand(9, 24) * u, grow: 1.25, col: hsl(rand(335, 360), 95, rand(55, 72)), alpha: 0.95 });
    }
    for (let i = 0; i < this.n(80); i++) {
      const a = rand(TAU), v = rand(400, 1300) * u;
      pool.spawn({ kind: K.SPARK, x: h.x, y: h.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, from: hv, inherit: 0.15, ay: 500 * u, drag: 1.6, life: rand(0.7, 1.5), size: rand(6, 11) * u, hue: rand(38, 52), col: hsl(rand(38, 52), 100, 68), trail: 0.05, fade: 1.3 });
    }
    const cols = ['#ff4d79', '#ffd34d', '#ffffff', '#ff9ab8', '#ffc266'];
    for (let i = 0; i < this.n(70); i++) {
      const a = rand(TAU), v = rand(300, 1000) * u;
      pool.spawn({ kind: K.CONFETTI, x: h.x, y: h.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 300 * u, from: hv, inherit: 0.15, ay: 900 * u, drag: 1.2, life: rand(1.4, 2.6), size: rand(4, 8) * u, rot: rand(TAU), vrot: rand(-9, 9), col: cols[(Math.random() * cols.length) | 0], fade: 0.6 });
    }
    pool.spawn({ kind: K.GLOW, x: h.x, y: h.y, life: 0.45, size: h.size * 1.4, hue: 345, alpha: 0.9, fade: 1.5 });
    this.rings.push({ x: h.x, y: h.y, age: 0, max: h.size * 2.6, hue: 345 }, { x: h.x, y: h.y, age: -0.12, max: h.size * 3.4, hue: 45 });
    this.flashA = 1;
    this.api.shake(12 * u);
  }

  update(dt) {
    if (this.h) this.h.age += dt;
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < 0.8);
    this.flashA = Math.max(0, this.flashA - dt * 3.5);
  }

  draw(ctx) {
    const u = this.u;
    if (this.flashA > 0) { ctx.fillStyle = `rgba(255,190,215,${0.28 * this.flashA})`; ctx.fillRect(0, 0, this.W, this.H); }
    ctx.globalCompositeOperation = 'lighter';
    for (const r of this.rings) {
      if (r.age < 0) continue;
      const t = r.age / 0.8, e = easeOutCubic(t);
      ring(ctx, r.x, r.y, r.max * e * 0.5, (1 - t) * 14 * u + 1, r.hue, (1 - t) * 0.8);
    }
    ctx.globalCompositeOperation = 'source-over';

    const h = this.h; if (!h) return;
    const grow = easeOutBack(h.age / 0.55);
    const pulse = 1 + 0.035 * Math.sin(h.age * 11) + 0.05 * clamp((h.age - 0.7) / 0.3, 0, 1); // swells before bursting
    const s = h.size * 0.42 * grow * pulse;
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, h.x, h.y, s * 3.2, 345, 0.75);
    glow(ctx, h.x, h.y, s * 1.9, 330, 0.7);
    ctx.globalCompositeOperation = 'source-over';
    const g = ctx.createRadialGradient(h.x - s * 0.3, h.y - s * 0.35, s * 0.1, h.x, h.y, s * 1.3);
    g.addColorStop(0, hsl(350, 100, 78)); g.addColorStop(0.55, hsl(345, 95, 55)); g.addColorStop(1, hsl(338, 90, 38));
    ctx.fillStyle = g; heartPath(ctx, h.x, h.y, s); ctx.fill();
    // glossy highlight
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath(); ctx.ellipse(h.x - s * 0.5, h.y - s * 0.38, s * 0.26, s * 0.14, -0.6, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = hsl(340, 100, 82, 0.8); ctx.lineWidth = 3.5 * u; heartPath(ctx, h.x, h.y, s); ctx.stroke();
    // orbiting sparkles
    for (let i = 0; i < 6; i++) {
      const a = h.age * 1.8 + (i * TAU) / 6, rr = s * (1.35 + 0.1 * Math.sin(h.age * 4 + i));
      glow(ctx, h.x + Math.cos(a) * rr, h.y + Math.sin(a) * rr * 0.85, 9 * u, 45, 0.9);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  reset() { this.h = null; this.rings = []; this.flashA = 0; }
}
