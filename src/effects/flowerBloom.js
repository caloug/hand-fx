import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { glow } from '../fx/draw.js';
import { rand, hsl, TAU, clamp, easeOutBack, easeOutCubic } from '../util.js';

export const def = {
  id: 'flower_bloom', name: 'Flower bloom', category: 'Magic', tags: [],
  description: 'Show your open palm and light gathers above it, then a flower blooms in your hand: petals unfold ring by ring, it sways with your hand, and loose petals drift away.',
  trigger: 'Open palm (facing the camera, or flat and facing up)', triggers: ['open_palm', 'flat_palm'], cooldown: 0, perf: 2, hue: 336, icon: 'flower',
  sound: { start: 'softChime' },
  hint: 'Hold your hand open with the palm toward the camera (or flat, palm up). Keep still for a moment and the flower blooms. Close your hand and it falls apart.',
  layers: ['front'],
  options: [
    { key: 'look', label: 'Flower', default: 'peony', values: [['peony', 'Pink peony'], ['rose', 'Red rose'], ['lotus', 'White lotus']] },
    { key: 'size', label: 'Size', default: 'm', values: [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']] },
  ],
};

// Petal colour stops (hue, saturation, lightness) from the dark base to the pale edge.
const LOOKS = {
  peony: { base: [338, 62, 30], mid: [336, 72, 60], tip: [340, 85, 84], core: 46 },
  rose: { base: [352, 85, 16], mid: [352, 78, 33], tip: [350, 72, 50], core: 44 },
  lotus: { base: [330, 35, 62], mid: [335, 55, 84], tip: [200, 40, 97], core: 48 },
};
const SIZES = { s: 0.6, m: 0.8, l: 1.0 };
// Rings from the outside in: petal count, length (fraction of the flower radius), how late the ring opens.
const RINGS = [[8, 1, 0], [8, 0.88, 0.1], [7, 0.75, 0.2], [6, 0.62, 0.3], [5, 0.48, 0.4], [4, 0.34, 0.5]];
const GOLD = 2.399963;
const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

export class FlowerBloom extends Effect {
  constructor(...a) { super(...a); this.p = new Map(); this.t = 0; }
  onStart(ev) {
    const old = this.p.get(ev.handId);
    if (old) { old.hand = ev.hand; old.off = false; return; }   // open palm <-> flat palm switch keeps the same flower
    this.p.set(ev.handId, { hand: ev.hand, a: 0, off: false, age: 0, c: null, roll: 0, f: 1, acc: 0, shed: 0, fell: false, R: 0 });
  }
  onHeld(ev) { const p = this.p.get(ev.handId); if (p) { p.hand = ev.hand; p.off = false; } }
  onRelease(ev) { const p = this.p.get(ev.handId); if (p && !p.off) { p.off = true; this.fall(p, 16); } }
  onLost(ev) { this.p.delete(ev.handId); }

  look() { return LOOKS[this.s.look] || LOOKS.peony; }
  tint(h) { return this.s.hue != null ? this.s.hue - h : 0; }

  update(dt) {
    this.t += dt;
    for (const [id, p] of this.p) {
      p.age += dt; p.a += ((p.off ? 0 : 1) - p.a) * Math.min(1, dt * (p.off ? 6 : 9));
      if (p.off && p.a < 0.02) { this.p.delete(id); continue; }
      const h = p.hand, unit = h.frame?.unit || (h.S || 100) * 1.4;
      const c = h.palm;
      p.c = p.c ? { x: p.c.x + (c.x - p.c.x) * Math.min(1, dt * 18), y: p.c.y + (c.y - p.c.y) * Math.min(1, dt * 18) } : { x: c.x, y: c.y };
      p.roll = h.frame ? h.frame.roll : 0;
      p.f = h.frame ? clamp(0.6 + 0.4 * Math.abs(h.frame.faceOn), 0.6, 1) : 1;
      p.R = unit * (SIZES[this.s.size] || SIZES.m);
      if (p.off) continue;
      // light gathering toward the palm from the dark, just before the bud appears
      if (p.age < 0.8) {
        p.acc += this.n(110) * dt;
        while (p.acc >= 1) {
          p.acc -= 1;
          const an = rand(TAU), d = p.R * rand(1.6, 2.7), life = rand(0.45, 0.7);
          this.pool.spawn({ kind: K.GLOW, x: p.c.x + Math.cos(an) * d, y: p.c.y + Math.sin(an) * d, vx: -Math.cos(an) * d / life, vy: -Math.sin(an) * d / life, life, size: rand(3, 6) * this.u, hue: 336 + rand(-20, 24) + this.tint(336), alpha: 0.9, fade: 0.6 });
        }
      } else {
        // once open, now and then a petal lets go and drifts down
        p.shed -= dt;
        if (p.shed <= 0 && p.age > 2.2) { p.shed = rand(0.9, 2.2); this.fall(p, 1); }
      }
    }
  }

  // Loose petals: flat, slowly turning, falling with a little air drag and wind.
  fall(p, count) {
    if (!p.c) return;
    const L = this.look(), n = this.n(count);
    for (let k = 0; k < n; k++) {
      const an = rand(TAU), r = p.R * rand(0.2, 0.9);
      this.pool.spawn({
        kind: K.CONFETTI, x: p.c.x + Math.cos(an) * r, y: p.c.y + Math.sin(an) * r, vx: Math.cos(an) * rand(10, 90) * this.u, vy: rand(-80, 10) * this.u, ay: 140 * this.u,
        drag: 0.9, jd: 0.4, windK: 0.7, rot: rand(TAU), vrot: rand(-3, 3), life: rand(1.3, 2.4), size: rand(3.5, 6) * this.u, tw: rand(TAU),
        col: hsl(L.mid[0] + this.tint(L.mid[0]) + rand(-6, 6), L.mid[1], rand(L.mid[2] - 12, L.tip[2]) ), fade: 0.5,
      });
    }
  }

  get active() { return this.p.size > 0; }

  draw(ctx, frame, layer) {
    if (layer !== 'front') return;
    for (const p of this.p.values()) if (p.c && p.R > 6) this.drawFlower(ctx, p);
  }

  drawFlower(ctx, p) {
    const u = this.u, L = this.look(), a = p.a, R = p.R, c = p.c, t = this.t;
    const grow = easeOutBack(clamp((p.age - 0.4) / 0.9, 0, 1)), bloom = easeOutCubic(clamp((p.age - 0.6) / 1.9, 0, 1));
    if (grow <= 0.01) return;
    const sc = (0.3 + 0.7 * grow) * (p.off ? 0.6 + 0.4 * a : 1) * (1 + 0.015 * Math.sin(t * 2));
    const dh = this.tint(L.mid[0]);
    ctx.save();
    // contact shadow on the palm, so the flower sits on the hand instead of floating
    ctx.globalAlpha = a * 0.4 * Math.min(1, grow);
    const sh = ctx.createRadialGradient(c.x, c.y + R * 0.1, 0, c.x, c.y + R * 0.1, R * 0.95 * sc);
    sh.addColorStop(0, 'rgba(10,3,5,0.75)'); sh.addColorStop(1, 'rgba(10,3,5,0)');
    ctx.fillStyle = sh; ctx.fillRect(c.x - R * 1.2, c.y - R * 1.1, R * 2.4, R * 2.4);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, c.x, c.y, R * 1.7 * sc, L.mid[0] + dh, 0.11 * a * bloom);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = a;
    ctx.translate(c.x, c.y); ctx.rotate(p.roll + Math.sin(t * 1.3) * 0.045); ctx.scale(1, p.f);
    const b0 = hsl(L.base[0] + dh, L.base[1], L.base[2]), b1 = hsl(L.mid[0] + dh, L.mid[1], L.mid[2]), b2 = hsl(L.tip[0] + dh, L.tip[1], L.tip[2]);
    RINGS.forEach(([cnt, len, delay], k) => {
      const open = easeOutCubic(clamp((bloom - delay * 0.9) / 0.55, 0, 1)), Lp = R * len * sc, lf = 0.28 + 0.72 * open, wf = 0.75 + 0.25 * open, w = Lp * 0.44;
      const g = ctx.createLinearGradient(0, 0, 0, -Lp); g.addColorStop(0, b0); g.addColorStop(0.45, b1); g.addColorStop(1, b2);
      for (let i = 0; i < cnt; i++) {
        const j = hash(k * 31 + i * 7), ang = (i / cnt) * TAU + k * GOLD + (j - 0.5) * 0.28 + Math.sin(t * 1.1 + k + i) * 0.012 * open;
        ctx.save(); ctx.rotate(ang); ctx.scale(wf * (0.92 + 0.16 * j), lf * (0.94 + 0.12 * hash(i + k * 3)));
        ctx.beginPath();
        ctx.moveTo(0, 0); ctx.bezierCurveTo(-w * 0.95, -Lp * 0.22, -w * 1.08, -Lp * 0.78, 0, -Lp); ctx.bezierCurveTo(w * 1.08, -Lp * 0.78, w * 0.95, -Lp * 0.22, 0, 0);
        ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = hsl(L.base[0] + dh, L.base[1], L.base[2] + 4, 0.4); ctx.lineWidth = 0.9 * u; ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.13)'; ctx.lineWidth = 1.2 * u; ctx.beginPath(); ctx.moveTo(0, -Lp * 0.12); ctx.lineTo(0, -Lp * 0.72); ctx.stroke();
        ctx.restore();
      }
    });
    // centre: a tight ring of golden stamens
    for (let i = 0; i < 16; i++) {
      const an = i * GOLD, r = R * sc * 0.07 * Math.sqrt(i / 16 + 0.15) * (0.5 + 0.5 * bloom);
      ctx.fillStyle = hsl(L.core, 90, 62 + 18 * hash(i), 0.95); ctx.beginPath(); ctx.arc(Math.cos(an) * r, Math.sin(an) * r, (1 + 0.9 * hash(i + 5)) * u, 0, TAU); ctx.fill();
    }
    ctx.restore();
    if (this.light) this.light.spill(c.x, c.y, R * 1.8, L.mid[0] + dh, 0.22 * a * bloom);
  }
  reset() { this.p.clear(); }
}
