import { Effect } from './base.js';
import { glow, neonStroke, boltPoints } from '../fx/draw.js';
import { clamp, easeOutBack, hsl, TAU, mulberry32, dist2 } from '../util.js';

export const def = {
  id: 'kamehameha', name: 'Kamehameha', category: 'Energy', tags: ['Trending'],
  description: 'A plasma sphere charges between your palms. Move your hands apart to grow it. When you let go it fades out slowly.',
  trigger: 'Two open palms', triggers: ['double_palm'], cooldown: 0, perf: 2, hue: 195, icon: 'orb',
  hint: 'Hold both hands open, palms facing the camera.',
  layers: ['behind', 'front'],
  options: [{ key: 'fade', label: 'Fade out', default: 2.5, values: [[1, '1 second'], [2.5, '2.5 seconds'], [5, '5 seconds']] }],
};

export class Kamehameha extends Effect {
  constructor(...a) {
    super(...a);
    this.on = false; this.a = 0; this.A = null; this.B = null; this.t = 0; this.regen = 0;
    this.bolts = []; this.seed = 1; this.hold = 0;
  }

  onStart(ev) { this.on = true; this.A = ev.hand; this.B = ev.handB; }
  onHeld(ev) { this.A = ev.hand; this.B = ev.handB; this.on = true; }
  // Letting go does not switch it off: the sphere lingers for a moment, then fades over `fade` seconds.
  onRelease() { this.on = false; this.hold = 0.35; }
  onLost() { this.on = false; this.hold = 0.35; }

  update(dt, frame) {
    this.t += dt;
    if (this.on) this.a += (1 - this.a) * Math.min(1, dt * 9);
    else if (this.hold > 0) this.hold -= dt;
    else this.a = Math.max(0, this.a - dt / Math.max(0.3, this.s.fade ?? 2.5));
    if (this.a < 0.01) { this.a = 0; return; }
    // follow the current positions of the same hands
    for (const k of ['A', 'B']) { const h = this[k] && frame.hands.find((x) => x.id === this[k].id); if (h) this[k] = h; }
    if (!this.A || !this.B) return;
    // Lightning is re-rolled at a fixed 18 Hz and kept between rolls, so it crackles without flickering.
    this.regen -= dt;
    if (this.regen <= 0) {
      this.regen = 1 / 18; this.seed++;
      const c = this.centre(), r = this.radius(), rnd = mulberry32(this.seed * 7919);
      this.bolts = [
        { from: c, to: this.A.palm, w: 2.6 }, { from: c, to: this.B.palm, w: 2.6 },
        ...Array.from({ length: 4 }, () => {
          const a = rnd() * TAU, d = r * (1.6 + rnd() * 1.1);
          return { from: { x: c.x + Math.cos(a) * r * 0.7, y: c.y + Math.sin(a) * r * 0.7 }, to: { x: c.x + Math.cos(a) * d, y: c.y + Math.sin(a) * d }, w: 1.8 };
        }),
      ].map((b, i) => ({ ...b, pts: boltPoints(b.from, b.to, 9, (i < 2 ? 0.16 : 0.35) * dist2(b.from, b.to) + 4 * this.u, this.seed * 31 + i) }));
    }
  }

  // While fading the sphere drifts upward and loosens, like energy dispersing.
  centre() { return { x: (this.A.palm.x + this.B.palm.x) / 2, y: (this.A.palm.y + this.B.palm.y) / 2 - (this.on ? 0 : (1 - this.a) * 60 * this.u) }; }
  radius() { return clamp(dist2(this.A.palm, this.B.palm) * 0.27, 36 * this.u, 210 * this.u); }

  get active() { return this.a >= 0.01; }

  draw(ctx, frame, layer) {
    if (this.a < 0.01 || !this.A || !this.B) return;
    const u = this.u, c = this.centre(), grow = this.on || this.a > 0.98 ? easeOutBack(this.a) : 0.5 + 0.5 * this.a, r = this.radius() * grow * (1 + 0.05 * Math.sin(this.t * 13));
    const h0 = this.hue(0), ex = this.light ? this.light.exposure : 1;
    if (layer === 'behind') {
      // The sphere body sits behind the fingers: the compositor draws the hand over it.
      ctx.globalCompositeOperation = 'lighter';
      glow(ctx, c.x, c.y, r * 3.3, h0, 0.5 * this.a * ex);
      glow(ctx, c.x, c.y, r * 1.9, h0 + 15, 0.8 * this.a * ex);
      const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, hsl(h0, 100, 78, 0.95)); g.addColorStop(0.8, hsl(h0 + 20, 100, 55, 0.55)); g.addColorStop(1, hsl(h0 + 30, 100, 50, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(c.x, c.y, r, 0, TAU); ctx.fill();
      ctx.lineCap = 'round';
      for (let i = 0; i < 8; i++) {
        const sp = (i % 2 ? -1 : 1) * (1.2 + i * 0.35), a0 = this.t * sp + i * 1.7, rr = r * (0.45 + (i % 4) * 0.17);
        ctx.strokeStyle = hsl(h0 + 25 * (i % 3) - 10, 100, 78, 0.55 * this.a); ctx.lineWidth = (2 + (i % 3)) * u;
        ctx.beginPath(); ctx.arc(c.x, c.y, rr, a0, a0 + 0.9 + (i % 3) * 0.5); ctx.stroke();
      }
      for (const b of this.bolts) neonStroke(ctx, b.pts, b.w * u, h0 + 10, this.a);
      ctx.globalCompositeOperation = 'source-over';
      return;
    }
    // Front layer: orbiting motes, and the light the sphere casts on the hands and the room.
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 10; i++) {
      const a = this.t * (0.9 + (i % 3) * 0.4) + (i * TAU) / 10, rr = r * (1.25 + 0.15 * Math.sin(this.t * 3 + i));
      glow(ctx, c.x + Math.cos(a) * rr, c.y + Math.sin(a) * rr, 7 * u, h0 + 30, 0.9 * this.a);
    }
    ctx.globalCompositeOperation = 'source-over';
    if (this.light) {
      this.light.spill(c.x, c.y, r * 3.2, h0, 0.55 * this.a);
      for (const h of [this.A, this.B]) {
        const d = Math.max(0, 1 - dist2(h.palm, c) / (r * 3.6)); // closer palms catch more light
        this.light.spill(h.palm.x, h.palm.y, h.S * 1.5, h0, 0.7 * this.a * d);
      }
    }
  }

  reset() { this.on = false; this.a = 0; this.bolts = []; }
}
