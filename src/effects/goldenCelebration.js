import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { rand, hsl, TAU, pick, mulberry32 } from '../util.js';

export const def = {
  id: 'golden_celebration', name: 'Golden Celebration', category: 'Reactions', tags: ['Trending'],
  description: 'A luxurious shower of gold confetti, ribbons and sparkles with a warm flash.',
  trigger: 'Two peace signs', triggers: ['double_peace'], cooldown: 1.5, perf: 2, hue: 45, icon: 'confetti',
  sound: { start: ['chime', 'sparkle'] },
  hint: 'Show a peace sign with both hands. The trigger can be changed in the effect settings.',
  triggerChoices: [['double_peace', 'Two peace signs'], ['heart', 'Heart hands'], ['clap', 'Clap'], ['hands_apart', 'Hands apart'], ['double_thumbs_up', 'Two thumbs up']],
  options: [],
};

const GOLD = ['hsl(45,100%,55%)', 'hsl(42,100%,62%)', 'hsl(50,100%,72%)', 'hsl(38,95%,48%)', '#ffffff', 'hsl(350,90%,70%)'];

export class GoldenCelebration extends Effect {
  constructor(...a) { super(...a); this.time = 0; this.acc = 0; this.ribbons = []; this.flashA = 0; this.t = 0; }

  onStart() {
    this.time = 3.2; this.flashA = 1;
    const W = this.W, H = this.H, u = this.u;
    for (let i = 0; i < this.n(110); i++) this.confetti(rand(0, W), rand(-0.1, 0.25) * H, true);
    this.ribbons = [];
    for (let i = 0; i < Math.max(4, this.n(9)); i++) this.ribbons.push({ x: rand(0.05, 0.95) * W, y: rand(-0.4, -0.05) * H, vy: rand(130, 230) * u, len: rand(180, 320) * u, ph: rand(TAU), amp: rand(14, 30) * u, w: rand(5, 9) * u, hue: rand(38, 52) });
    this.api.shake(6 * u);
  }

  confetti(x, y, burst = false) {
    const u = this.u;
    this.pool.spawn({
      kind: K.CONFETTI, x, y, vx: rand(-90, 90) * u, from: this.api.wind, inherit: 0.15, windK: 0.4, vy: (burst ? rand(100, 700) : rand(250, 520)) * u, ay: 120 * u, drag: 0.5,
      life: rand(2.2, 4), size: rand(4, 8.5) * u, rot: rand(TAU), vrot: rand(-8, 8), tw: rand(TAU), col: pick(GOLD), fade: 0.5,
    });
  }

  update(dt) {
    this.t += dt;
    this.flashA = Math.max(0, this.flashA - dt * 3);
    if (this.time > 0) {
      this.time -= dt;
      this.acc += this.n(150) * dt;
      while (this.acc >= 1) { this.acc -= 1; this.confetti(rand(0, this.W), -10 * this.u); }
      if (Math.random() < dt * 30 * this.api.q) {
        this.pool.spawn({ kind: K.STAR, x: rand(this.W), y: rand(this.H * 0.8), life: rand(0.5, 1.2), size: rand(8, 16) * this.u, hue: 45, tw: rand(6), vy: 20 * this.u });
      }
    }
    for (const r of this.ribbons) { r.y += r.vy * dt; r.ph += dt * 2.4; }
    this.ribbons = this.ribbons.filter((r) => r.y - r.len < this.H + 20);
  }

  draw(ctx) {
    if (this.flashA > 0) { ctx.fillStyle = `rgba(255,214,120,${0.3 * this.flashA})`; ctx.fillRect(0, 0, this.W, this.H); }
    ctx.lineCap = 'round';
    for (const r of this.ribbons) {
      const seg = 16;
      for (let i = 0; i < seg; i++) {
        const t0 = i / seg, t1 = (i + 1) / seg;
        const x0 = r.x + Math.sin(r.ph + t0 * 5) * r.amp, y0 = r.y - t0 * r.len;
        const x1 = r.x + Math.sin(r.ph + t1 * 5) * r.amp, y1 = r.y - t1 * r.len;
        ctx.strokeStyle = hsl(r.hue, 100, 52 + 18 * Math.sin(r.ph * 2 + i * 0.7), 1 - t0 * 0.7);
        ctx.lineWidth = r.w * (0.6 + 0.4 * Math.abs(Math.cos(r.ph + i * 0.5)));
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
      }
    }
  }

  reset() { this.time = 0; this.ribbons = []; this.flashA = 0; }
}
