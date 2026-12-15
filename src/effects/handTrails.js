import { Effect } from './base.js';
import { glow } from '../fx/draw.js';
import { hsl, clamp } from '../util.js';

export const def = {
  id: 'hand_trails', name: 'Hand Trails', category: 'Drawing', tags: [],
  description: 'Glowing light trails follow your fingertips. Pick the colour mode, style, width and fade time.',
  trigger: 'Always on while a hand is visible', triggers: ['hand_visible'], cooldown: 0, perf: 1, hue: 190, icon: 'trail',
  hint: 'Just move your hands.',
  options: [
    { key: 'style', label: 'Style', type: 'select', default: 'glow', values: [['glow', 'Glow'], ['ribbon', 'Ribbon'], ['dots', 'Dots']] },
    { key: 'colors', label: 'Colours', type: 'select', default: 'finger', values: [['finger', 'Per finger'], ['rainbow', 'Rainbow'], ['solid', 'Solid']] },
    { key: 'fingers', label: 'Fingers', type: 'select', default: 'all', values: [['all', 'All five'], ['index', 'Index only']] },
    { key: 'fade', label: 'Fade time', type: 'select', default: 0.7, values: [[0.4, 'Short'], [0.7, 'Medium'], [1.3, 'Long']] },
    { key: 'width', label: 'Width', type: 'select', default: 1, values: [[0.6, 'Thin'], [1, 'Normal'], [1.7, 'Thick']] },
  ],
};

const TIPS = [4, 8, 12, 16, 20];
const FINGER_HUES = [330, 190, 265, 48, 140];

export class HandTrails extends Effect {
  constructor(...a) { super(...a); this.lines = new Map(); this.visible = new Set(); this.t = 0; }

  onStart(ev) { this.visible.add(ev.handId); }
  onRelease(ev) { this.visible.delete(ev.handId); }
  onLost(ev) { this.visible.delete(ev.handId); }

  update(dt, frame) {
    this.t += dt;
    const fade = Number(this.s.fade);
    const tips = this.s.fingers === 'index' ? [8] : TIPS;
    for (const h of frame.hands) {
      if (!this.visible.has(h.id)) continue;
      for (const f of tips) {
        const key = h.id * 100 + f;
        let arr = this.lines.get(key);
        if (!arr) this.lines.set(key, arr = { f, pts: [] });
        const p = h.img[f], last = arr.pts[arr.pts.length - 1];
        if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1.5 * this.u) arr.pts.push({ x: p.x, y: p.y, t: this.t });
      }
    }
    for (const [k, l] of this.lines) {
      while (l.pts.length && this.t - l.pts[0].t > fade) l.pts.shift();
      if (!l.pts.length) this.lines.delete(k);
    }
  }

  colorFor(line, i, n) {
    const mode = this.s.colors;
    if (mode === 'rainbow') return (this.t * 90 + i * 4 + line.f * 20) % 360;
    if (mode === 'solid') return this.hue(0);
    return FINGER_HUES[TIPS.indexOf(line.f)];
  }

  draw(ctx) {
    const u = this.u, fade = Number(this.s.fade), wMul = Number(this.s.width), style = this.s.style;
    ctx.globalCompositeOperation = 'lighter'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const l of this.lines.values()) {
      const P = l.pts;
      for (let i = 1; i < P.length; i++) {
        const a = P[i - 1], b = P[i];
        const k = clamp(1 - (this.t - b.t) / fade, 0, 1);
        const hue = this.colorFor(l, i, P.length);
        if (style === 'dots') { glow(ctx, b.x, b.y, (4 + 11 * k) * u * wMul, hue, k); continue; }
        if (style === 'ribbon') {
          ctx.strokeStyle = hsl(hue, 100, 62, 0.9 * k); ctx.lineWidth = (3 + 17 * k) * u * wMul;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          continue;
        }
        ctx.strokeStyle = hsl(hue, 100, 58, 0.22 * k); ctx.lineWidth = (14 * k + 3) * u * wMul;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.strokeStyle = hsl(hue, 70, 92, k); ctx.lineWidth = (3.5 * k + 1) * u * wMul;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
      const head = P[P.length - 1];
      if (head && this.t - head.t < 0.05) glow(ctx, head.x, head.y, 14 * u * wMul, this.colorFor(l, P.length, P.length), 0.9);
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  reset() { this.lines.clear(); this.visible.clear(); }
}
