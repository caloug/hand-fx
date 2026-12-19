import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { glow, ring } from '../fx/draw.js';
import { rand, hsl, TAU, clamp, easeOutCubic } from '../util.js';

export const def = {
  id: 'black_hole', name: 'Black Hole', category: 'Magic', tags: [],
  description: 'Pinch and hold to open a swirling black hole that pulls sparks in. Release to make it explode.',
  trigger: 'Pinch and hold', triggers: ['pinch'], cooldown: 0.3, perf: 3, hue: 275, icon: 'hole',
  hint: 'Touch thumb and index finger together and hold. Open your fingers to release the blast.',
};

export class BlackHole extends Effect {
  constructor(...a) { super(...a); this.holes = new Map(); this.waves = []; this.t = 0; }

  onStart(ev) { this.holes.set(ev.handId, { x: ev.pos.x, y: ev.pos.y, age: 0, r: 0, off: false, vel: this.handVel(ev) }); }
  onHeld(ev) { const h = this.holes.get(ev.handId); if (h) { h.x += (ev.pos.x - h.x) * 0.4; h.y += (ev.pos.y - h.y) * 0.4; h.vel = this.handVel(ev); } }
  onRelease(ev) {
    const h = this.holes.get(ev.handId); if (!h) return;
    this.holes.delete(ev.handId);
    if (h.age < 0.35) return;
    const k = clamp(h.age / 1.8, 0.35, 1), u = this.u;
    this.waves.push({ x: h.x, y: h.y, age: 0, max: (380 + 520 * k) * u, hue: this.hue(0) });
    for (let i = 0; i < this.n(100 * k + 30); i++) {
      const a = rand(TAU), v = rand(300, 1400) * k * u, hh = this.hue(rand(-30, 60));
      this.pool.spawn({ kind: K.SPARK, x: h.x, y: h.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, from: this.handVel(ev), inherit: 0.15, drag: 1.8, life: rand(0.5, 1.3), size: rand(6, 11) * u, hue: hh, col: hsl(hh, 100, 72), trail: 0.05, fade: 1.2 });
    }
    this.api.shake(18 * k * u);
  }
  onLost(ev) { this.holes.delete(ev.handId); }

  update(dt) {
    this.t += dt; const u = this.u;
    for (const h of this.holes.values()) {
      h.age += dt; h.r += ((Math.min(1, h.age / 0.5) * (70 + 60 * Math.min(1, h.age / 2.5)) * u) - h.r) * Math.min(1, dt * 10);
      for (let i = 0; i < this.n(3); i++) { // infalling sparks
        const a = rand(TAU), d = rand(1.6, 3.4) * h.r * 1.6;
        const x = h.x + Math.cos(a) * d, y = h.y + Math.sin(a) * d, sp = 420 * u;
        this.pool.spawn({ kind: K.SPARK, x, y, vx: (-Math.cos(a) * 0.5 - Math.sin(a) * 0.9) * sp, vy: (-Math.sin(a) * 0.5 + Math.cos(a) * 0.9) * sp, from: h.vel, inherit: 0.1, life: d / sp * 1.2, size: 5 * u, hue: this.hue(rand(-20, 40)), col: hsl(this.hue(rand(-20, 40)), 100, 75), trail: 0.05, fade: 0.8 });
      }
    }
    for (const w of this.waves) w.age += dt;
    this.waves = this.waves.filter((w) => w.age < 0.7);
  }

  draw(ctx) {
    const u = this.u;
    for (const h of this.holes.values()) {
      const r = h.r; if (r < 2) continue;
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, h.x, h.y, r * 3.6, this.hue(0), 0.55);
      ctx.save(); ctx.translate(h.x, h.y); ctx.scale(1, 0.38); ctx.rotate(this.t * 0.8);
      for (let i = 0; i < 3; i++) {
        ctx.strokeStyle = hsl(this.hue(i * 25), 100, 65, 0.55 - i * 0.12); ctx.lineWidth = (7 - i * 2) * u;
        ctx.beginPath(); ctx.arc(0, 0, r * (1.55 + i * 0.35), this.t * (i + 1), this.t * (i + 1) + 4.2); ctx.stroke();
      }
      ctx.restore();
      ctx.globalCompositeOperation = 'source-over';
      const g = ctx.createRadialGradient(h.x, h.y, r * 0.2, h.x, h.y, r * 1.15);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.8, 'rgba(0,0,0,0.96)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(h.x, h.y, r * 1.15, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      ring(ctx, h.x, h.y, r * 1.02, 3 * u, this.hue(30), 0.9);
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const w of this.waves) { const t = w.age / 0.7; ring(ctx, w.x, w.y, w.max * easeOutCubic(t) * 0.5, (1 - t) * 20 * u + 1, w.hue, (1 - t) * 0.9); }
    ctx.globalCompositeOperation = 'source-over';
  }

  reset() { this.holes.clear(); this.waves = []; }
}
