import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { glow } from '../fx/draw.js';
import { rand, hsl, TAU, easeOutBack } from '../util.js';

export const def = {
  id: 'portal', name: 'Portal', category: 'Magic', tags: [],
  description: 'A sling-ring portal opens between your thumb and index finger: a spinning ring of fine hot sparks, with your own camera picture twisted and darkened inside, and embers that fly off and fall.',
  trigger: 'L shape (thumb + index)', triggers: ['l_shape'], cooldown: 0, perf: 3, hue: 26, icon: 'portal',
  sound: { start: 'whoosh', hold: 'hum', release: 'whooshDown' },
  hint: 'Make an L with thumb and index finger, other fingers curled. Spread the fingers to make it bigger.',
  layers: ['behind', 'front'],
  options: [{ key: 'look', label: 'Sparks', default: 'fire', values: [['fire', 'Fire (orange)'], ['blue', 'Cold blue'], ['green', 'Green'], ['violet', 'Purple']] }],
};

// 'dual' is the old default from saved settings: it now means fire.
const HUES = { fire: 26, dual: 26, blue: 205, green: 118, violet: 275 };
const RING = 320, SLICES = 12;
const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
// Spark colour by temperature: white-hot core, bright mid, deep edge.
const hot = (h, k) => (k > 0.88 ? hsl(h + 8, 25, 96) : k > 0.55 ? hsl(h + 12, 100, 74) : k > 0.25 ? hsl(h + 4, 100, 58) : hsl(h - 8, 100, 42));

export class Portal extends Effect {
  constructor(...a) { super(...a); this.p = new Map(); this.t = 0; this.buf = null; }
  onStart(ev) { this.p.set(ev.handId, { hand: ev.hand, a: 0, off: false, age: 0, R: 0, burst: false, acc: 0 }); }
  onHeld(ev) { const p = this.p.get(ev.handId); if (p) { p.hand = ev.hand; p.off = false; } }
  onRelease(ev) { const p = this.p.get(ev.handId); if (p) p.off = true; }
  onLost(ev) { this.p.delete(ev.handId); }

  hueNow() { return this.s.hue != null ? this.s.hue : (HUES[this.s.look] ?? HUES.fire); }

  update(dt) {
    this.t += dt;
    const h = this.hueNow();
    for (const [id, p] of this.p) {
      p.age += dt; p.a += ((p.off ? 0 : 1) - p.a) * Math.min(1, dt * (p.off ? 7 : 10));
      if (p.off && p.a < 0.02) { this.p.delete(id); continue; }
      const i = p.hand.img, unit = p.hand.frame?.unit || 150 * this.u;
      const span = Math.hypot(i[4].x - i[8].x, i[4].y - i[8].y);
      const want = Math.max(0.5 * unit, Math.min(1.5 * unit, span * 0.8));
      p.R = p.R ? p.R + (want - p.R) * Math.min(1, dt * 8) : want;
      p.c = { x: (i[4].x + i[8].x) / 2, y: (i[4].y + i[8].y) / 2 };
      const R = p.R * easeOutBack(Math.min(1, p.age / 0.5));
      if (p.a > 0.3 && R > 12 * this.u) {
        if (!p.burst) { p.burst = true; for (let k = 0; k < this.n(110); k++) this.spark(p, R, rand(TAU), 1.8, h); }
        p.acc += this.n(95) * dt;
        while (p.acc >= 1) { p.acc -= 1; this.spark(p, R, rand(TAU), 1, h); }
      }
    }
  }

  // Embers leave the ring along its tangent (the ring spins), fall under gravity, cool from white to red and die.
  spark(p, R, a, s, h) {
    const k = Math.random(), out = rand(30, 170) * s * this.u, tan = rand(80, 240) * s * this.u;
    this.pool.spawn({
      kind: K.SPARK, x: p.c.x + Math.cos(a) * R, y: p.c.y + Math.sin(a) * R,
      vx: Math.cos(a) * out - Math.sin(a) * tan, vy: Math.sin(a) * out + Math.cos(a) * tan, ay: 300 * this.u,
      from: p.hand && p.hand.vel, inherit: 0.3, drag: 0.9, jd: 0.3, jl: 0.45, windK: 0.4,
      life: rand(0.5, 1.4), size: (1.4 + 2.4 * k * k) * this.u, hue: h + rand(-8, 14), col: hot(h, 0.3 + k * 0.7), trail: 0.03,
    });
  }

  get active() { return this.p.size > 0; }

  draw(ctx, frame, layer) {
    const h = this.hueNow();
    for (const p of this.p.values()) {
      if (!p.c || p.R < 6) continue;
      if (layer === 'front') { if (this.light) this.light.spill(p.c.x, p.c.y, p.R * 2.6, h, 0.5 * p.a * (0.88 + 0.12 * Math.sin(this.t * 13 + p.c.x))); continue; }
      this.drawPortal(ctx, p, h);
    }
  }

  // Copy the camera picture around the portal into a small buffer once, so the twist below only touches a small image.
  grab(ctx, c, R) {
    const S = 288, side = R * 2.24;
    if (!this.buf) { this.buf = document.createElement('canvas'); this.buf.width = this.buf.height = S; this.bc = this.buf.getContext('2d'); }
    const W = ctx.canvas.width, H = ctx.canvas.height;
    let sx = c.x - side / 2, sy = c.y - side / 2, sw = side, sh = side, dx = 0, dy = 0, dw = S, dh = S;
    // keep the source rectangle inside the canvas: scale the matching part of the buffer
    if (sx < 0) { const k = -sx / sw; dx = k * S; dw -= dx; sw += sx; sx = 0; }
    if (sy < 0) { const k = -sy / sh; dy = k * S; dh -= dy; sh += sy; sy = 0; }
    if (sx + sw > W) { const k = (sx + sw - W) / sw; dw -= k * S; sw = W - sx; }
    if (sy + sh > H) { const k = (sy + sh - H) / sh; dh -= k * S; sh = H - sy; }
    this.bc.clearRect(0, 0, S, S);
    if (sw > 2 && sh > 2 && dw > 2 && dh > 2) this.bc.drawImage(ctx.canvas, sx, sy, sw, sh, dx, dy, dw, dh);
    return side;
  }

  drawPortal(ctx, p, h) {
    const u = this.u, t = this.t, a = p.a, c = p.c, open = easeOutBack(Math.min(1, p.age / 0.5)), R = p.R * open * (0.6 + 0.4 * a);
    if (R < 4) return;
    const flick = 0.9 + 0.1 * Math.sin(t * 17) * Math.sin(t * 5.3);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, c.x, c.y, R * 1.9, h, 0.2 * a * flick);

    // ---- inside: the camera picture, twisted more toward the centre and magnified, like looking through a lens
    const side = this.grab(ctx, c, R);
    ctx.globalCompositeOperation = 'source-over';
    for (let k = SLICES - 1; k >= 0; k--) {
      const rm = (k + 0.5) / SLICES, inv = 1 - rm, ang = 2.6 * Math.pow(inv, 1.5) + t * 0.22 * inv, zoom = 1 + 0.6 * Math.pow(inv, 1.3);
      ctx.save(); ctx.beginPath(); ctx.arc(c.x, c.y, R * (k + 1) / SLICES, 0, TAU); ctx.clip();
      ctx.translate(c.x, c.y); ctx.rotate(ang); ctx.globalAlpha = a;
      const S = side * zoom; ctx.drawImage(this.buf, -S / 2, -S / 2, S, S);
      ctx.restore();
    }
    // darker than the room (it is somewhere else), warm light bleeding in from the ring
    const dark = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, R);
    dark.addColorStop(0, `rgba(4,2,2,${0.55 * a})`); dark.addColorStop(1, `rgba(8,4,3,${0.25 * a})`);
    ctx.fillStyle = dark; ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, TAU); ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    const rimLight = ctx.createRadialGradient(c.x, c.y, R * 0.68, c.x, c.y, R);
    rimLight.addColorStop(0, hsl(h, 100, 50, 0)); rimLight.addColorStop(1, hsl(h, 100, 55, 0.34 * a * flick));
    ctx.fillStyle = rimLight; ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, TAU); ctx.fill();

    // ---- ring: hundreds of short hot streaks, re-rolled 24 times a second, on a ring that slowly spins
    const frameId = Math.floor(t * 24), buckets = [[], [], [], []], sc = Math.min(1.7, Math.max(0.6, R / (130 * u)));
    for (let i = 0; i < RING; i++) {
      const f = hash(i * 13.37 + frameId * 0.731);
      if (f < 0.12) continue;
      const ang = (i / RING) * TAU + t * 0.5, wob = 1 + 0.018 * Math.sin(3 * ang + 1.7 * t) + 0.01 * Math.sin(7 * ang - 2.3 * t) + 0.012 * (hash(i + frameId) - 0.5);
      const x = c.x + Math.cos(ang) * R * wob, y = c.y + Math.sin(ang) * R * wob, len = (2 + 11 * f * f) * u * sc, ta = ang + Math.PI / 2 + (hash(i * 7 + frameId) - 0.5) * 0.9;
      buckets[f > 0.93 ? 0 : f > 0.7 ? 1 : f > 0.4 ? 2 : 3].push(x, y, x + Math.cos(ta) * len, y + Math.sin(ta) * len);
    }
    ctx.lineCap = 'round';
    const styles = [[hsl(h + 8, 25, 97, 0.95 * a), 2.2], [hsl(h + 12, 100, 76, 0.85 * a), 1.7], [hsl(h + 4, 100, 58, 0.75 * a), 1.3], [hsl(h - 8, 100, 44, 0.65 * a), 1.1]];
    buckets.forEach((b, k) => {
      ctx.strokeStyle = styles[k][0]; ctx.lineWidth = styles[k][1] * u * sc; ctx.beginPath();
      for (let j = 0; j < b.length; j += 4) { ctx.moveTo(b[j], b[j + 1]); ctx.lineTo(b[j + 2], b[j + 3]); }
      ctx.stroke();
    });
    // a faint continuous ring ties the streaks together, plus a soft glow band
    ctx.strokeStyle = hsl(h, 100, 60, 0.3 * a); ctx.lineWidth = 1.1 * u; ctx.beginPath(); ctx.arc(c.x, c.y, R, 0, TAU); ctx.stroke();
    ctx.strokeStyle = hsl(h, 100, 50, 0.1 * a * flick); ctx.lineWidth = R * 0.11; ctx.beginPath(); ctx.arc(c.x, c.y, R * 1.02, 0, TAU); ctx.stroke();
    // the odd hot flare on the ring
    for (let k = 0; k < 5; k++) {
      const f = hash(k * 91 + frameId * 1.7); if (f < 0.55) continue;
      const ang = hash(k * 17 + frameId) * TAU; glow(ctx, c.x + Math.cos(ang) * R, c.y + Math.sin(ang) * R, (9 + 14 * f) * u * sc, h, 0.6 * a);
    }
    // opening shockwave: one thin ring
    if (p.age < 0.5) { const f = p.age / 0.5; ctx.strokeStyle = hsl(h + 10, 60, 85, (1 - f) * 0.6); ctx.lineWidth = (3 - 2 * f) * u; ctx.beginPath(); ctx.arc(c.x, c.y, R * (1 + 0.7 * f), 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
  reset() { this.p.clear(); }
}
