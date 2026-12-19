import { Effect } from './base.js';
import { glow, lightning, drawLightning, plasmaTinted } from '../fx/draw.js';
import { clamp, easeOutBack, hsl, TAU, mulberry32, dist2 } from '../util.js';

export const def = {
  id: 'kamehameha', name: 'Kamehameha', category: 'Energy', tags: ['Trending'],
  description: 'A plasma sphere charges between your palms. Move your hands apart to grow it. When you let go it fades out slowly.',
  trigger: 'Two open palms', triggers: ['double_palm'], cooldown: 0, perf: 2, hue: 195, icon: 'orb',
  sound: { hold: 'hum', release: 'boom' },
  hint: 'Hold both hands open, palms facing the camera.',
  layers: ['behind', 'front'],
  options: [{ key: 'fade', label: 'Fade out', default: 2.5, values: [[1, '1 second'], [2.5, '2.5 seconds'], [5, '5 seconds']] }],
};

export class Kamehameha extends Effect {
  constructor(...a) {
    super(...a);
    this.on = false; this.a = 0; this.A = null; this.B = null; this.t = 0; this.regen = 0;
    this.bolts = []; this.seed = 1; this.hold = 0; this.pop = 9; this.charge = 0;
  }

  onStart(ev) { this.on = true; this.A = ev.hand; this.B = ev.handB; }
  onHeld(ev) { this.A = ev.hand; this.B = ev.handB; this.on = true; }
  // Letting go does not switch it off: the sphere lingers for a moment, then fades over `fade` seconds.
  onRelease() { this.on = false; this.hold = 0.35; this.pop = 0; this.api.shake && this.api.shake(7 * this.u); }
  onLost() { this.on = false; this.hold = 0.35; }

  update(dt, frame) {
    this.t += dt; this.pop += dt; this.charge = this.on ? Math.min(1, this.charge + dt / 1.4) : this.charge;
    if (this.on) this.a += (1 - this.a) * Math.min(1, dt * 9);
    else if (this.hold > 0) this.hold -= dt;
    else this.a = Math.max(0, this.a - dt / Math.max(0.3, this.s.fade ?? 2.5));
    if (this.a < 0.01) { this.a = 0; return; }
    // follow the current positions of the same hands
    for (const k of ['A', 'B']) { const h = this[k] && frame.hands.find((x) => x.id === this[k].id); if (h) this[k] = h; }
    if (!this.A || !this.B) return;
    // Lightning is re-rolled at 30 Hz and held between rolls, so it snaps like a real arc instead of wobbling.
    this.regen -= dt;
    if (this.regen <= 0) {
      this.regen = 1 / 30; this.seed++;
      const c = this.centre(), r = this.radius(), rnd = mulberry32(this.seed * 7919);
      this.bolts = [
        lightning(c, this.A.palm, rnd, { sway: 0.14, levels: 5, branches: 1 }),
        lightning(c, this.B.palm, rnd, { sway: 0.14, levels: 5, branches: 1 }),
        ...Array.from({ length: 4 }, () => { const an = rnd() * TAU, d = r * (1.6 + rnd() * 1.1); return lightning({ x: c.x + Math.cos(an) * r * 0.7, y: c.y + Math.sin(an) * r * 0.7 }, { x: c.x + Math.cos(an) * d, y: c.y + Math.sin(an) * d }, rnd, { sway: 0.3, levels: 4, branches: 1 }); }),
      ];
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
      // Nested layers (as in the 80.lv breakdown): dim body, then three plasma textures turning at different speeds,
      // then a white-hot core. Charging makes it breathe, the first second grows it past 100% and settles.
      const breathe = 1 + (1 - this.charge) * 0.18 * Math.sin(this.t * 7);
      const body = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r * breathe);
      body.addColorStop(0, hsl(h0, 100, 70, 0.9)); body.addColorStop(0.7, hsl(h0 + 10, 100, 50, 0.5)); body.addColorStop(1, hsl(h0 + 20, 100, 45, 0));
      ctx.fillStyle = body; ctx.beginPath(); ctx.arc(c.x, c.y, r * breathe, 0, TAU); ctx.fill();
      const layers = [[1.25, 0.8, h0 + 12, 0.8], [0.95, -1.3, h0 - 10, 0.85], [0.6, 2.1, h0 + 30, 0.95]];
      layers.forEach(([sc, sp, hh, al], k) => {
        const tex = plasmaTinted(hh), rr = r * sc * breathe;
        ctx.save(); ctx.translate(c.x, c.y); ctx.rotate(this.t * sp + k * 2.1); ctx.globalAlpha = al * this.a;
        ctx.drawImage(tex, -rr, -rr, rr * 2, rr * 2); ctx.restore();
      });
      const core = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, r * 0.55);
      core.addColorStop(0, 'rgba(255,255,255,1)'); core.addColorStop(0.5, hsl(h0, 70, 88, 0.7)); core.addColorStop(1, hsl(h0, 100, 70, 0));
      ctx.globalAlpha = this.a; ctx.fillStyle = core; ctx.beginPath(); ctx.arc(c.x, c.y, r * 0.55, 0, TAU); ctx.fill(); ctx.globalAlpha = 1;
      // Energy streaming inward while it is held.
      if (this.on) {
        ctx.lineCap = 'round';
        for (let i = 0; i < 16; i++) {
          const ph = (this.t * 0.85 + i / 16) % 1, an = i * 2.399 + Math.floor(this.t * 0.85 + i / 16) * 1.3, r1 = r * (2.6 - ph * 1.6), r0 = r1 + r * 0.35 * (1 - ph);
          ctx.strokeStyle = hsl(h0 + 20, 100, 80, 0.7 * Math.sin(ph * Math.PI) * this.a); ctx.lineWidth = (1.5 + 1.5 * ph) * u;
          ctx.beginPath(); ctx.moveTo(c.x + Math.cos(an) * r0, c.y + Math.sin(an) * r0); ctx.lineTo(c.x + Math.cos(an) * r1, c.y + Math.sin(an) * r1); ctx.stroke();
        }
      }
      // Release pop: a fast shock ring and a flash that die in ~0.5 s, before the slow fade takes over.
      if (this.pop < 0.5) {
        const k = this.pop / 0.5; glow(ctx, c.x, c.y, r * (2.2 + 2 * k), h0, 0.6 * (1 - k));
        ctx.strokeStyle = hsl(h0 + 10, 100, 85, 0.8 * (1 - k)); ctx.lineWidth = (6 - 5 * k) * u; ctx.beginPath(); ctx.arc(c.x, c.y, r * (1.1 + 2.2 * k), 0, TAU); ctx.stroke();
      }
      for (const b of this.bolts) drawLightning(ctx, b, 2.2 * u, h0 + 10, this.a);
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

  reset() { this.on = false; this.a = 0; this.bolts = []; this.charge = 0; this.pop = 9; }
}
