import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { neonStroke, glow } from '../fx/draw.js';
import { rand, hsl, mulberry32, clamp, TAU } from '../util.js';

export const def = {
  id: 'magic_drawing', name: 'Magic Drawing', category: 'Drawing', tags: [],
  description: 'Point with one finger and draw glowing lines in the air. Choose neon, fire, lightning, rainbow or galaxy.',
  trigger: 'Point (index finger)', triggers: ['point'], cooldown: 0, perf: 2, hue: 190, icon: 'pen',
  hint: 'Point with your index finger and move. Lower your finger to stop; the Clear button wipes the canvas.',
  options: [
    { key: 'style', label: 'Style', type: 'select', default: 'neon', values: [['neon', 'Neon'], ['fire', 'Fire'], ['lightning', 'Lightning'], ['rainbow', 'Rainbow'], ['galaxy', 'Galaxy']] },
    { key: 'life', label: 'Lines fade after', type: 'select', default: 8, values: [[4, '4 s'], [8, '8 s'], [16, '16 s'], [0, 'Never']] },
  ],
};

export class MagicDrawing extends Effect {
  constructor(...a) { super(...a); this.strokes = []; this.cur = new Map(); this.t = 0; this.jitSeed = 1; this.jitT = 0; }

  onStart(ev) {
    const s = { pts: [], style: this.s.style, hue: this.hue(0), seed: (Math.random() * 1e6) | 0 };
    this.strokes.push(s); this.cur.set(ev.handId, s);
    this.addPoint(s, ev.hand);
  }
  onHeld(ev) { const s = this.cur.get(ev.handId); if (s) this.addPoint(s, ev.hand); }
  onRelease(ev) { this.cur.delete(ev.handId); }
  onLost(ev) { this.cur.delete(ev.handId); }

  addPoint(s, hand) {
    const tip = hand.img[8], last = s.pts[s.pts.length - 1];
    let x = tip.x, y = tip.y;
    if (last) { x = last.x + (x - last.x) * 0.65; y = last.y + (y - last.y) * 0.65; if (Math.hypot(x - last.x, y - last.y) < 2.5 * this.u) return; }
    s.pts.push({ x, y, t: this.t });
    if (s.pts.length > 900) s.pts.shift();
  }

  update(dt) {
    this.t += dt;
    this.jitT -= dt; if (this.jitT <= 0) { this.jitT = 0.07; this.jitSeed++; }
    const life = Number(this.s.life);
    if (life > 0) this.strokes = this.strokes.filter((s) => s.pts.length && this.t - s.pts[s.pts.length - 1].t < life + 0.2 || this.cur.has(s.id));
    this.strokes = this.strokes.filter((s) => s.pts.length > 0);
    // particles that sell the style at the live fingertip
    for (const s of this.cur.values()) {
      const p = s.pts[s.pts.length - 1]; if (!p) continue;
      const u = this.u;
      if (s.style === 'fire') for (let i = 0; i < this.n(3); i++) this.pool.spawn({ kind: K.GLOW, x: p.x + rand(-6, 6) * u, y: p.y, vx: rand(-30, 30) * u, vy: -rand(60, 200) * u, life: rand(0.3, 0.7), size: rand(10, 20) * u, hue: rand(8, 40), grow: 0.2, alpha: 0.8, fade: 0.8 });
      else if (s.style === 'galaxy') for (let i = 0; i < this.n(2); i++) this.pool.spawn({ kind: K.STAR, x: p.x + rand(-30, 30) * u, y: p.y + rand(-30, 30) * u, vy: rand(-20, 20) * u, life: rand(0.5, 1.2), size: rand(6, 12) * u, hue: rand(240, 320), tw: rand(6) });
      else if (s.style === 'lightning') if (Math.random() < 0.5) this.pool.spawn({ kind: K.SPARK, x: p.x, y: p.y, vx: rand(-400, 400) * u, vy: rand(-400, 400) * u, drag: 4, life: 0.25, size: 5 * u, hue: 210, col: hsl(210, 100, 85), trail: 0.04 });
    }
  }

  fadeAt(p) {
    const life = Number(this.s.life);
    if (!life) return 1;
    return clamp((life - (this.t - p.t)) / 1.5, 0, 1);
  }

  draw(ctx) {
    const u = this.u, w = 9 * u;
    ctx.globalCompositeOperation = 'lighter';
    for (const s of this.strokes) {
      const P = s.pts;
      if (P.length < 2) continue;
      if (s.style === 'lightning') { this.drawLightning(ctx, s, w); continue; }
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i], al = this.fadeAt(b);
        if (al <= 0.01) continue;
        const seg = [a, b];
        if (s.style === 'neon') neonStroke(ctx, seg, w, s.hue, al);
        else if (s.style === 'rainbow') neonStroke(ctx, seg, w, (i * 5 + this.t * 60) % 360, al);
        else if (s.style === 'fire') {
          const k = i / P.length;
          neonStroke(ctx, seg, w * (0.7 + 0.5 * k), 12 + 22 * (1 - k), al);
        } else if (s.style === 'galaxy') {
          neonStroke(ctx, seg, w * 0.8, 255 + 55 * Math.sin(i * 0.05 + this.t), al);
        }
      }
      const tip = P[P.length - 1];
      if (this.cur.size && [...this.cur.values()].includes(s)) glow(ctx, tip.x, tip.y, 26 * u, s.style === 'fire' ? 25 : s.style === 'rainbow' ? (this.t * 120) % 360 : s.hue, 0.95);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  drawLightning(ctx, s, w) {
    const P = s.pts, rnd = mulberry32(this.jitSeed * 131 + s.seed);
    const J = P.map((p, i) => ({ x: p.x + (rnd() - 0.5) * 16 * this.u, y: p.y + (rnd() - 0.5) * 16 * this.u, t: p.t }));
    let start = 0;
    for (let i = 1; i < J.length; i++) {
      if (this.fadeAt(J[i]) < 0.99 || i === J.length - 1) {
        const al = this.fadeAt(J[i]);
        if (al > 0.01) neonStroke(ctx, J.slice(start, i + 1), w * 0.6, 215, al);
        start = i;
      }
    }
  }

  clear() { this.strokes = []; this.cur.clear(); }
  reset() { this.clear(); }
}
