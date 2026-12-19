import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { glow } from '../fx/draw.js';
import { rand, hsl, TAU, pick } from '../util.js';

export const def = {
  id: 'fireworks', name: 'Fireworks', category: 'Reactions', tags: ['Trending'],
  description: 'Rockets launch from the bottom and burst above you in rings, peonies and golden willows.',
  trigger: 'Two thumbs up', triggers: ['double_thumbs_up'], cooldown: 0.5, perf: 2, hue: 40, icon: 'fireworks',
  sound: { start: ['boom', 'sparkle'] },
  hint: 'Raise both thumbs. Keep them up for more rockets.',
};

export class Fireworks extends Effect {
  constructor(...a) { super(...a); this.rockets = []; this.later = []; this.on = false; this.next = 0; this.heldFor = 0; }

  onStart() { this.on = true; this.next = 0; this.heldFor = 0; for (let i = 0; i < 3; i++) this.launch(i * 0.18); }
  onHeld(ev) { this.heldFor = ev.held; }
  onRelease() { this.on = false; }
  onLost() { this.on = false; }

  launch(delay = 0) {
    const W = this.W, H = this.H, u = this.u;
    const x = rand(0.18, 0.82) * W, ty = rand(0.14, 0.42) * H;
    const g = 700 * u;
    const vy0 = -Math.sqrt(2 * g * (H - ty));
    this.rockets.push({ x, y: H + 10 * u, vx: rand(-60, 60) * u, vy: vy0, g, delay, hue: pick([0, 20, 45, 120, 190, 260, 300, 330]), kind: pick(['peony', 'peony', 'ring', 'willow']) });
  }

  burst(x, y, hue, kind) {
    const u = this.u, pool = this.pool;
    const N = this.n(kind === 'ring' ? 70 : 95);
    const V = rand(420, 700) * u;
    for (let i = 0; i < N; i++) {
      const a = kind === 'ring' ? (i / N) * TAU : rand(TAU);
      const v = kind === 'ring' ? V : V * rand(0.25, 1);
      const willow = kind === 'willow';
      const hh = willow ? rand(36, 48) : hue + rand(-14, 14);
      pool.spawn({ kind: K.SPARK, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, from: this.api.wind, inherit: 0.15, windK: willow ? 0.25 : 0.1, ay: (willow ? 320 : 220) * u, drag: willow ? 1.5 : 1.25, life: willow ? rand(1.6, 2.4) : rand(1.0, 1.7), size: 7.5 * u, hue: hh, col: hsl(hh, 100, willow ? 72 : 66), trail: willow ? 0.09 : 0.055, fade: 1.4 });
    }
    pool.spawn({ kind: K.GLOW, x, y, life: 0.35, size: 130 * u, hue, alpha: 0.9, fade: 1.5 });
    this.later.push({ at: 0.45, x, y, hue });
  }

  update(dt) {
    const u = this.u;
    if (this.on) {
      this.next -= dt;
      if (this.next <= 0) { this.launch(); this.next = rand(0.28, 0.6) / Math.min(1.8, 1 + this.heldFor * 0.12); }
    }
    for (const r of this.rockets) {
      if (r.delay > 0) { r.delay -= dt; continue; }
      r.vy += r.g * dt; r.x += r.vx * dt; r.y += r.vy * dt;
      // spark trail
      this.pool.spawn({ kind: K.SPARK, x: r.x, y: r.y, vx: rand(-30, 30) * u, vy: rand(40, 120) * u, life: rand(0.3, 0.6), size: 5 * u, hue: 40, col: hsl(40, 100, 75), trail: 0.03, fade: 1.2 });
      if (r.vy > -60 * u) { r.dead = true; this.burst(r.x, r.y, r.hue, r.kind); }
    }
    this.rockets = this.rockets.filter((r) => !r.dead && r.y < this.H + 60 * u);
    for (const l of this.later) l.at -= dt;
    for (const l of this.later) if (l.at <= 0) {
      l.done = true;
      for (let i = 0; i < this.n(16); i++) { // late twinkle
        const a = rand(TAU), d = rand(40, 220) * u;
        this.pool.spawn({ kind: K.STAR, x: l.x + Math.cos(a) * d, y: l.y + Math.sin(a) * d, vy: 30 * u, life: rand(0.5, 1.1), size: rand(7, 13) * u, hue: l.hue, tw: rand(6), fade: 1 });
      }
    }
    this.later = this.later.filter((l) => !l.done);
  }

  draw(ctx) {
    ctx.globalCompositeOperation = 'lighter';
    for (const r of this.rockets) if (r.delay <= 0) glow(ctx, r.x, r.y, 14 * this.u, 45, 1);
    ctx.globalCompositeOperation = 'source-over';
  }

  reset() { this.rockets = []; this.later = []; this.on = false; }
}
