import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { neonStroke, boltPoints } from '../fx/draw.js';
import { rand, clamp, mulberry32, hsl } from '../util.js';

export const def = {
  id: 'rainstorm', name: 'Rainstorm', category: 'Reactions', tags: ['Trending'],
  description: 'A dark cloud gathers above you, rain pours down and lightning cracks now and then.',
  trigger: 'Two thumbs down', triggers: ['double_thumbs_down'], cooldown: 0.5, perf: 2, hue: 215, icon: 'rain',
  hint: 'Point both thumbs down.',
};

export class Rainstorm extends Effect {
  constructor(...a) {
    super(...a);
    this.on = false; this.cloud = 0; this.acc = 0; this.nextBolt = 2; this.bolt = null; this.flash = 0; this.t = 0; this.face = null;
    const r = mulberry32(11);
    this.blobs = Array.from({ length: 11 }, (_, i) => ({ ox: (i / 10 - 0.5) * 1.15 + (r() - 0.5) * 0.08, oy: (r() - 0.5) * 0.5, r: 0.12 + r() * 0.1, ph: r() * 6 }));
  }

  onStart() { this.on = true; this.nextBolt = rand(0.9, 1.6); }
  onRelease() { this.on = false; }
  onLost() { this.on = false; }

  update(dt, frame) {
    this.t += dt;
    this.face = frame.face;
    this.cloud += ((this.on ? 1 : 0) - this.cloud) * Math.min(1, dt * (this.on ? 2.2 : 1.5));
    if (this.cloud < 0.02 && !this.on) { this.cloud = 0; return; }
    const W = this.W, H = this.H, u = this.u;
    this.flash = Math.max(0, this.flash - dt * 4);
    this.cx = this.face ? this.face.cx : W / 2;
    // rain
    if (this.cloud > 0.25) {
      this.acc += this.n(430) * dt * this.cloud;
      while (this.acc >= 1) {
        this.acc -= 1;
        const far = Math.random() < 0.35, v = (far ? rand(1000, 1400) : rand(1700, 2400)) * u;
        const x = this.cx + rand(-0.62, 0.62) * W, y = H * 0.1 + rand(0, 0.08) * H;
        this.pool.spawn({ kind: K.RAIN, x, y, vx: -160 * u * (far ? 0.6 : 1), vy: v, life: (H - y) / v, size: (far ? 1.2 : 2) * u, col: far ? 'rgba(170,195,235,0.35)' : 'rgba(205,225,255,0.7)', fade: 0.01 });
      }
    }
    // lightning
    if (this.on && this.cloud > 0.7) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.nextBolt = rand(2.2, 5);
        const x = this.cx + rand(-0.3, 0.3) * W;
        const a = { x, y: H * 0.14 }, b = { x: x + rand(-0.12, 0.12) * W, y: H * rand(0.62, 0.95) };
        this.bolt = { pts: boltPoints(a, b, 14, 70 * u, (Math.random() * 1e9) | 0), age: 0 };
        this.flash = 1;
        this.api.shake(5 * u);
      }
    }
    if (this.bolt) { this.bolt.age += dt; if (this.bolt.age > 0.35) this.bolt = null; }
  }

  draw(ctx) {
    if (this.cloud <= 0.01) return;
    const W = this.W, H = this.H, u = this.u, c = this.cloud;
    ctx.fillStyle = `rgba(4,10,28,${0.34 * c})`; ctx.fillRect(0, 0, W, H);

    const cx = this.cx ?? W / 2, cy = H * 0.1, span = W * 0.62;
    for (const b of this.blobs) {
      const x = cx + b.ox * span, y = cy + b.oy * 0.4 * H * 0.5 + Math.sin(this.t * 0.6 + b.ph) * 6 * u;
      const r = b.r * H * (0.55 + 0.45 * c);
      const g = ctx.createRadialGradient(x, y - r * 0.2, r * 0.1, x, y, r);
      g.addColorStop(0, `rgba(78,88,112,${0.95 * c})`); g.addColorStop(0.6, `rgba(42,50,72,${0.8 * c})`); g.addColorStop(1, 'rgba(30,36,56,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    // mist near the ground
    const m = ctx.createLinearGradient(0, H * 0.78, 0, H);
    m.addColorStop(0, 'rgba(120,150,200,0)'); m.addColorStop(1, `rgba(120,150,200,${0.16 * c})`);
    ctx.fillStyle = m; ctx.fillRect(0, H * 0.78, W, H * 0.22);

    if (this.bolt) {
      ctx.globalCompositeOperation = 'lighter';
      neonStroke(ctx, this.bolt.pts, 4 * u, 220, 1 - this.bolt.age / 0.35);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (this.flash > 0) { ctx.fillStyle = `rgba(210,225,255,${0.38 * this.flash})`; ctx.fillRect(0, 0, W, H); }
  }

  reset() { this.on = false; this.cloud = 0; this.bolt = null; this.flash = 0; }
}
