import { Effect } from './base.js';
import { rand, clamp } from '../util.js';

export const def = {
  id: 'glitch', name: 'Glitch Transition', category: 'Funny', tags: [],
  description: 'Swipe your hand across or cover the camera and the picture tears, splits colours and glitches.',
  trigger: 'Swipe left/right or cover the camera', triggers: ['swipe_left', 'swipe_right', 'cover'], cooldown: 0.25, perf: 2, hue: 300, icon: 'glitch',
  hint: 'Swipe an open palm sideways, or cover the whole lens with your palm.',
};

export class Glitch extends Effect {
  constructor(...a) { super(...a); this.k = 0; this.hold = false; this.tmp = null; this.dir = 1; }
  get hasPost() { return this.k > 0.01 || this.hold; }
  onStart(ev) {
    this.dir = ev.gesture === 'swipe_left' ? -1 : 1;
    if (ev.gesture === 'cover') { this.hold = true; this.k = 1; } else { this.k = 1; }
    this.api.shake(8 * this.u);
  }
  onRelease() { this.hold = false; }
  onLost() { this.hold = false; }

  update(dt) {
    if (this.hold) this.k = Math.max(this.k, 0.85);
    else this.k = Math.max(0, this.k - dt * 2.4);
  }

  post(ctx) {
    const W = this.W, H = this.H, k = clamp(this.k, 0, 1);
    if (k <= 0.01) return;
    if (!this.tmp) this.tmp = document.createElement('canvas');
    const t = this.tmp;
    if (t.width !== W || t.height !== H) { t.width = W; t.height = H; }
    const tc = t.getContext('2d');
    tc.globalCompositeOperation = 'copy'; tc.drawImage(ctx.canvas, 0, 0); tc.globalCompositeOperation = 'source-over';
    const slices = Math.round((6 + 18 * k) * this.api.q) + 2;
    for (let i = 0; i < slices; i++) {
      const y = rand(0, H), h = rand(0.01, 0.09) * H, off = rand(-1, 1) * 0.12 * W * k + this.dir * 0.05 * W * k;
      ctx.drawImage(t, 0, y, W, h, off, y, W, h);
    }
    // colour split on a few bands
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < Math.ceil(4 * k); i++) {
      const y = rand(0, H), h = rand(0.02, 0.08) * H, o = rand(6, 26) * this.u * k;
      ctx.globalAlpha = 0.5;
      ctx.drawImage(t, 0, y, W, h, o, y, W, h);
      ctx.drawImage(t, 0, y, W, h, -o, y, W, h);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // scanlines + noise bars
    ctx.fillStyle = `rgba(255,0,200,${0.1 * k})`;
    for (let i = 0; i < 5; i++) ctx.fillRect(0, rand(0, H), W, rand(1, 4) * this.u);
    ctx.fillStyle = `rgba(0,255,255,${0.1 * k})`;
    for (let i = 0; i < 4; i++) ctx.fillRect(0, rand(0, H), W, rand(1, 3) * this.u);
  }
  reset() { this.k = 0; this.hold = false; }
}
