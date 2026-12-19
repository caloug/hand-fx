import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { glow } from '../fx/draw.js';
import { rand, hsl, TAU, easeOutBack } from '../util.js';

export const def = {
  id: 'portal', name: 'Portal', category: 'Magic', tags: [],
  description: 'A swirling portal opens between your thumb and index finger: a glowing wobbling rim, a vortex of spiral arms, a tunnel of rings and stars rushing inward.',
  trigger: 'L shape (thumb + index)', triggers: ['l_shape'], cooldown: 0, perf: 3, hue: 28, icon: 'portal',
  sound: { start: 'whoosh', hold: 'hum', release: 'whooshDown' },
  hint: 'Make an L with thumb and index finger, other fingers curled. Spread the fingers to make it bigger.',
  layers: ['behind', 'front'],
  options: [{ key: 'look', label: 'Colours', default: 'dual', values: [['dual', 'Orange and blue'], ['green', 'Green'], ['violet', 'Purple']] }],
};

const PAL = { dual: [28, 200], green: [118, 88], violet: [272, 322] };
const ARMS = 5, STARS = 26;
const hash = (i) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// Slightly wobbling circle so the edge looks alive rather than drawn with a compass.
function rimPath(ctx, c, R, t, amp) {
  const N = 72; ctx.beginPath();
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * TAU, w = Math.sin(3 * a + 1.7 * t) * 0.5 + Math.sin(5 * a - 2.3 * t) * 0.3 + Math.sin(2 * a + 0.9 * t) * 0.4;
    const r = R * (1 + amp * w), x = c.x + Math.cos(a) * r, y = c.y + Math.sin(a) * r;
    if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y);
  }
  ctx.closePath();
}

export class Portal extends Effect {
  constructor(...a) { super(...a); this.p = new Map(); this.t = 0; }
  onStart(ev) { this.p.set(ev.handId, { hand: ev.hand, a: 0, off: false, age: 0, R: 0, burst: false }); }
  onHeld(ev) { const p = this.p.get(ev.handId); if (p) { p.hand = ev.hand; p.off = false; } }
  onRelease(ev) { const p = this.p.get(ev.handId); if (p) p.off = true; }
  onLost(ev) { this.p.delete(ev.handId); }

  colours() {
    const h = this.s.hue;
    if (h != null) return [h, (h + 170) % 360];
    return PAL[this.s.look] || PAL.dual;
  }

  update(dt) {
    this.t += dt;
    const [h1, h2] = this.colours();
    for (const [id, p] of this.p) {
      p.age += dt; p.a += ((p.off ? 0 : 1) - p.a) * Math.min(1, dt * (p.off ? 7 : 10));
      if (p.off && p.a < 0.02) { this.p.delete(id); continue; }
      const i = p.hand.img, unit = p.hand.frame?.unit || 150 * this.u;
      const span = Math.hypot(i[4].x - i[8].x, i[4].y - i[8].y);
      const want = Math.max(0.5 * unit, Math.min(1.5 * unit, span * 0.8));   // much bigger than the old half-span circle
      p.R = p.R ? p.R + (want - p.R) * Math.min(1, dt * 8) : want;
      p.c = { x: (i[4].x + i[8].x) / 2, y: (i[4].y + i[8].y) / 2 };
      const R = p.R * easeOutBack(Math.min(1, p.age / 0.5));
      if (p.a > 0.3 && R > 12 * this.u) {
        if (!p.burst) { p.burst = true; for (let k = 0; k < this.n(46); k++) this.spark(p, R, rand(TAU), 1.6, h1, h2); }
        for (let k = 0; k < this.n(4); k++) this.spark(p, R, rand(TAU), 1, h1, h2);
      }
    }
  }

  spark(p, R, a, s, h1, h2) {
    const col = Math.random() < 0.5 ? h1 : h2, out = rand(40, 150) * s * this.u, tan = rand(120, 260) * this.u;
    this.pool.spawn({ kind: K.SPARK, x: p.c.x + Math.cos(a) * R, y: p.c.y + Math.sin(a) * R, vx: Math.cos(a) * out - Math.sin(a) * tan, vy: Math.sin(a) * out + Math.cos(a) * tan, from: p.hand && p.hand.vel, inherit: 0.1, life: rand(0.35, 0.9), size: rand(3, 6.5) * this.u, hue: col, col: hsl(col, 100, 72), trail: 0.05 });
  }

  get active() { return this.p.size > 0; }

  draw(ctx, frame, layer) {
    const [h1, h2] = this.colours();
    for (const p of this.p.values()) {
      if (!p.c || p.R < 6) continue;
      if (layer === 'front') { if (this.light) { this.light.spill(p.c.x - p.R * 0.4, p.c.y, p.R * 2.2, h1, 0.35 * p.a); this.light.spill(p.c.x + p.R * 0.4, p.c.y, p.R * 2.2, h2, 0.35 * p.a); } continue; }
      this.drawPortal(ctx, p, h1, h2);
    }
  }

  drawPortal(ctx, p, h1, h2) {
    const u = this.u, t = this.t, a = p.a, c = p.c, open = easeOutBack(Math.min(1, p.age / 0.5)), R = p.R * open * (0.6 + 0.4 * a), spinK = 1 + (1 - a) * 3;
    ctx.save();
    // outer glow in both colours
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, c.x - R * 0.35, c.y, R * 2.4, h1, 0.26 * a); glow(ctx, c.x + R * 0.35, c.y, R * 2.4, h2, 0.26 * a);

    // ---- inside: dark void, then everything additive and clipped to the rim
    ctx.save(); rimPath(ctx, c, R, t, 0.035); ctx.clip();
    ctx.globalCompositeOperation = 'source-over';
    const base = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, R);
    base.addColorStop(0, `rgba(2,1,8,${0.97 * a})`); base.addColorStop(0.6, `rgba(8,4,26,${0.93 * a})`); base.addColorStop(1, `rgba(14,8,40,${0.85 * a})`);
    ctx.fillStyle = base; ctx.fillRect(c.x - R * 1.2, c.y - R * 1.2, R * 2.4, R * 2.4);
    ctx.globalCompositeOperation = 'lighter';
    const vx = c.x + Math.sin(t * 0.7) * R * 0.07, vy = c.y + Math.cos(t * 0.9) * R * 0.07;   // the vanishing point drifts a little: sells the depth
    // tunnel: rings rushing toward the viewer from the vanishing point
    for (let i = 0; i < 8; i++) {
      const s = (t * 0.42 + i / 8) % 1, k = s * s, rr = R * (0.04 + 0.98 * k), ox = (c.x - vx) * k, oy = (c.y - vy) * k;
      ctx.strokeStyle = hsl(i % 2 ? h1 : h2, 100, 58 + 14 * s, Math.sin(Math.PI * s) * 0.55 * a); ctx.lineWidth = (1.2 + 5 * k) * u;
      ctx.beginPath(); ctx.arc(vx + ox, vy + oy, rr, 0, TAU); ctx.stroke();
    }
    // spiral arms, alternating colours, brighter toward the rim
    ctx.lineCap = 'round';
    for (let k = 0; k < ARMS; k++) {
      const col = k % 2 ? h1 : h2, dir = 1, a0 = t * 1.9 * dir * spinK + (k / ARMS) * TAU;
      const g = ctx.createRadialGradient(vx, vy, 0, vx, vy, R);
      g.addColorStop(0, hsl(col, 100, 85, 0)); g.addColorStop(0.35, hsl(col, 100, 62, 0.35 * a)); g.addColorStop(1, hsl(col, 100, 66, 0.85 * a));
      for (const [w, al] of [[13, 0.22], [5, 0.7]]) {
        ctx.strokeStyle = g; ctx.globalAlpha = al; ctx.lineWidth = (w * R) / (150 * u) * u * 0.55 + 1 * u;
        ctx.beginPath();
        for (let j = 0; j <= 26; j++) { const f = j / 26, ang = a0 + f * 3.6, rad = R * 1.05 * f, x = vx + Math.cos(ang) * rad, y = vy + Math.sin(ang) * rad; if (j) ctx.lineTo(x, y); else ctx.moveTo(x, y); }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    // stars streaming toward the viewer
    for (let i = 0; i < STARS; i++) {
      const s = (t * (0.18 + hash(i) * 0.25) + hash(i + 50)) % 1, ang = hash(i + 9) * TAU, rad = R * 1.02 * Math.pow(s, 1.5);
      ctx.fillStyle = hsl(hash(i + 3) < 0.5 ? h1 : h2, 70, 88, Math.sin(Math.PI * s) * 0.95 * a);
      ctx.beginPath(); ctx.arc(vx + Math.cos(ang) * rad, vy + Math.sin(ang) * rad, (0.6 + 2.8 * s) * u, 0, TAU); ctx.fill();
    }
    // bright core
    const core = ctx.createRadialGradient(vx, vy, 0, vx, vy, R * 0.45), pulse = 0.55 + 0.15 * Math.sin(t * 3);
    core.addColorStop(0, `rgba(255,255,255,${pulse * a})`); core.addColorStop(0.25, hsl(h2, 100, 70, 0.45 * a)); core.addColorStop(1, hsl(h2, 100, 50, 0));
    ctx.fillStyle = core; ctx.fillRect(c.x - R, c.y - R, R * 2, R * 2);
    ctx.restore();

    // ---- rim: wide soft glow, bright body, white-hot core; colour sweeps around it
    ctx.globalCompositeOperation = 'lighter';
    const mk = (l, al) => {
      if (ctx.createConicGradient) {
        const g = ctx.createConicGradient(t * 1.4, c.x, c.y);
        g.addColorStop(0, hsl(h1, 100, l, al * a)); g.addColorStop(0.5, hsl(h2, 100, l, al * a)); g.addColorStop(1, hsl(h1, 100, l, al * a)); return g;
      }
      return hsl(h1, 100, l, al * a);
    };
    for (const [w, l, al] of [[22, 55, 0.2], [10, 62, 0.65], [3.2, 92, 0.95]]) { ctx.strokeStyle = mk(l, al); ctx.lineWidth = w * u * Math.min(2.2, R / (130 * u) + 0.4); rimPath(ctx, c, R, t, 0.035); ctx.stroke(); }
    // opening shockwave
    if (p.age < 0.6) { const f = p.age / 0.6; ctx.strokeStyle = hsl(f < 0.5 ? h1 : h2, 100, 75, (1 - f) * 0.8); ctx.lineWidth = (10 - 7 * f) * u; ctx.beginPath(); ctx.arc(c.x, c.y, R * (1 + 0.9 * f), 0, TAU); ctx.stroke(); }
    ctx.restore();
  }
  reset() { this.p.clear(); }
}
