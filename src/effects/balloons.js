import { Effect } from './base.js';
import { K } from '../fx/particles.js';
import { rand, hsl, easeOutBack, TAU, pick } from '../util.js';

export const def = {
  id: 'balloons', name: 'Balloons', category: 'Reactions', tags: ['Trending'],
  description: 'Colourful balloons rise from your hand and float up with a gentle sway.',
  trigger: 'Peace sign', triggers: ['peace'], cooldown: 0, perf: 1, hue: 340, icon: 'balloon',
  hint: 'Show a peace sign and hold it.',
};

const HUES = [350, 210, 45, 130, 280, 18, 175];

export class Balloons extends Effect {
  constructor(...a) { super(...a); this.list = []; this.src = new Map(); this.t = 0; }

  onStart(ev) { this.src.set(ev.handId, { hand: ev.hand, next: 0 }); }
  onHeld(ev) { const s = this.src.get(ev.handId); if (s) s.hand = ev.hand; }
  onRelease(ev) { this.src.delete(ev.handId); }
  onLost(ev) { this.src.delete(ev.handId); }

  spawn(x, y) {
    if (this.list.length > this.n(26)) return;
    const u = this.u;
    this.list.push({ x, y, vy: -rand(150, 260) * u, ph: rand(TAU), sw: rand(18, 38) * u, r: rand(40, 62) * u, hue: this.s.hue ?? pick(HUES), age: 0, x0: x });
  }

  update(dt) {
    this.t += dt;
    for (const s of this.src.values()) {
      s.next -= dt;
      if (s.next <= 0) {
        s.next = rand(0.14, 0.28) / Math.max(0.3, this.s.intensity);
        const h = s.hand;
        this.spawn((h.img[8].x + h.img[12].x) / 2 + rand(-20, 20) * this.u, (h.img[8].y + h.img[12].y) / 2);
      }
    }
    for (const b of this.list) { b.age += dt; b.y += b.vy * dt; b.x = b.x0 + Math.sin(b.age * 1.7 + b.ph) * b.sw; b.vy *= 1 + 0.02 * dt; }
    const u = this.u;
    for (const b of this.list) if (b.y < -b.r * 4 && !b.popped) { b.popped = true; }
    this.list = this.list.filter((b) => b.y > -b.r * 4);
  }

  draw(ctx) {
    const u = this.u;
    for (const b of this.list) {
      const sc = easeOutBack(b.age / 0.35);
      const r = b.r * sc, rx = r * 0.82, ry = r;
      const tilt = Math.sin(b.age * 1.7 + b.ph) * 0.12;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(tilt);
      // string
      ctx.strokeStyle = 'rgba(255,255,255,0.65)'; ctx.lineWidth = 1.6 * u;
      ctx.beginPath(); ctx.moveTo(0, ry + 6 * u);
      ctx.bezierCurveTo(8 * u * Math.sin(b.age * 3 + b.ph), ry + 50 * u * sc, -8 * u * Math.cos(b.age * 2.4), ry + 90 * u * sc, 4 * u * Math.sin(b.age * 2), ry + 140 * u * sc);
      ctx.stroke();
      // body
      const g = ctx.createRadialGradient(-rx * 0.35, -ry * 0.4, ry * 0.08, 0, 0, ry * 1.1);
      g.addColorStop(0, hsl(b.hue, 95, 82)); g.addColorStop(0.5, hsl(b.hue, 85, 56)); g.addColorStop(1, hsl(b.hue, 80, 38));
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill();
      // knot
      ctx.fillStyle = hsl(b.hue, 80, 38);
      ctx.beginPath(); ctx.moveTo(0, ry - 2 * u); ctx.lineTo(-7 * u * sc, ry + 9 * u * sc); ctx.lineTo(7 * u * sc, ry + 9 * u * sc); ctx.closePath(); ctx.fill();
      // highlight
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath(); ctx.ellipse(-rx * 0.4, -ry * 0.45, rx * 0.16, ry * 0.26, -0.5, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }

  reset() { this.list = []; this.src.clear(); }
}
