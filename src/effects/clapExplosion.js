import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { ring } from '../fx/draw.js';
import { rand, hsl, TAU, easeOutCubic } from '../util.js';

export const def = {
  id: 'clap_explosion', name: 'Clap Explosion', category: 'Energy', tags: ['Trending'],
  description: 'Clap your hands: a shockwave, a flash and a burst of sparks at the point of impact.',
  trigger: 'Clap', triggers: ['clap'], cooldown: 0.3, perf: 2, hue: 200, icon: 'clap',
  sound: { start: 'boom' },
  hint: 'Bring your open palms together quickly.',
};

export class ClapExplosion extends Effect {
  constructor(...a) { super(...a); this.rings = []; this.flashA = 0; }

  onStart(ev) {
    const { x, y } = ev.pos, u = this.u, pool = this.pool, hv = this.handVel(ev);
    this.rings.push({ x, y, age: 0, max: 520 * u, hue: this.hue(0), w: 22 }, { x, y, age: -0.07, max: 760 * u, hue: this.hue(60), w: 12 }, { x, y, age: -0.15, max: 1000 * u, hue: this.hue(-40), w: 7 });
    for (let i = 0; i < this.n(130); i++) {
      const a = rand(TAU), v = rand(350, 1500) * u, hh = this.hue(rand(-35, 55));
      pool.spawn({ kind: K.SPARK, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, from: hv, inherit: 0.15, drag: 2.2, life: rand(0.35, 0.9), size: rand(6, 10) * u, hue: hh, col: hsl(hh, 100, 72), trail: 0.05, fade: 1.2 });
    }
    pool.spawn({ kind: K.GLOW, x, y, life: 0.4, size: 220 * u, hue: this.hue(0), alpha: 1, fade: 1.6 });
    this.flashA = 1;
    this.api.shake(20 * u);
  }

  update(dt) {
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < 0.7);
    this.flashA = Math.max(0, this.flashA - dt * 5);
  }

  draw(ctx) {
    if (this.flashA > 0) { ctx.fillStyle = `rgba(255,255,255,${0.32 * this.flashA})`; ctx.fillRect(0, 0, this.W, this.H); }
    ctx.globalCompositeOperation = 'lighter';
    for (const r of this.rings) {
      if (r.age < 0) continue;
      const t = r.age / 0.7;
      ring(ctx, r.x, r.y, r.max * easeOutCubic(t) * 0.5, (1 - t) * r.w * this.u + 0.5, r.hue, (1 - t) * 0.9);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  reset() { this.rings = []; this.flashA = 0; }
}
