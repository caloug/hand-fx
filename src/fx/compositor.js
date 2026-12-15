// Layered compositing: hand occlusion and light spill.
//
// Render order (main.js):  camera -> effects 'behind' -> hand cut-out from the camera -> effects 'front' -> light spill.
// The hand cut-out is the camera footage itself drawn through a hand mask, so fingers really do sit in front of
// anything drawn on the 'behind' layer.
//
// The mask is built from the hand landmarks (capsules along each finger plus the palm polygon), at quarter
// resolution so its edge is naturally soft, then smoothed over time. It is an approximation of the silhouette,
// not a segmentation: it ignores the forearm and can be off by a few pixels at fingertips and when fingers
// overlap. An optional person-segmentation mask can be multiplied in so the mask never extends past the body.
import { handShape, drawHandShape } from '../handFrame.js';
import { clamp } from '../util.js';

const K = 0.25;
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export class Compositor {
  constructor() { this.W = 0; this.H = 0; this.fade = 0; this.person = null; this.personT = -10; this.box = null; this.boxAge = 0; }

  clampBox(b) {
    const x = Math.max(0, Math.floor(b.x)), y = Math.max(0, Math.floor(b.y));
    return { x, y, w: Math.max(1, Math.min(this.W, Math.ceil(b.x + b.w)) - x), h: Math.max(1, Math.min(this.H, Math.ceil(b.y + b.h)) - y) };
  }
  union(a, b) { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; }
  intersect(a, b) { const x = Math.max(a.x, b.x), y = Math.max(a.y, b.y), w = Math.min(a.x + a.w, b.x + b.w) - x, h = Math.min(a.y + a.h, b.y + b.h) - y; return w > 0 && h > 0 ? { x, y, w, h } : null; }
  // drawImage of the quarter-resolution canvas `src` (mask / light) restricted to full-size box b
  sub(dst, src, b) { dst.drawImage(src, b.x * K, b.y * K, b.w * K, b.h * K, b.x, b.y, b.w, b.h); }

  resize(W, H) {
    if (this.W === W && this.H === H) return;
    this.W = W; this.H = H;
    const w = Math.max(8, Math.ceil(W * K)), h = Math.max(8, Math.ceil(H * K));
    this.shape = mk(w, h); this.sx = this.shape.getContext('2d');
    this.mask = [mk(w, h), mk(w, h)]; this.mx = this.mask.map((c) => c.getContext('2d'));
    this.cur = 0;
    this.light = mk(w, h); this.lx = this.light.getContext('2d');
    this.skin = mk(w, h); this.kx = this.skin.getContext('2d');
    this.fg = mk(W, H); this.fx = this.fg.getContext('2d');
  }

  get maskCanvas() { return this.mask[this.cur]; }
  get hasMask() { return this.fade > 0.02; }

  // Rebuild and temporally smooth the hand mask. hands = projected hands (canvas px) with .frame.
  update(hands, dt) {
    if (!this.shape) return;
    const sx = this.sx; sx.setTransform(1, 0, 0, 1, 0, 0); sx.clearRect(0, 0, this.shape.width, this.shape.height);
    sx.setTransform(K, 0, 0, K, 0, 0); sx.fillStyle = '#fff'; sx.strokeStyle = '#fff';
    let fast = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const h of hands) {
      drawHandShape(sx, handShape(h.img, h.frame.unit)); fast = Math.max(fast, h.speed || 0);
      const m = 0.5 * h.frame.unit; // landmarks plus a margin for finger width and the mask's soft edge
      for (const p of h.img) { x0 = Math.min(x0, p.x - m); y0 = Math.min(y0, p.y - m); x1 = Math.max(x1, p.x + m); y1 = Math.max(y1, p.y + m); }
    }
    // The cut-out and the skin light only touch the area the hands cover (plus where they were a moment ago).
    if (hands.length) { const nb = this.clampBox({ x: x0, y: y0, w: x1 - x0, h: y1 - y0 }); this.box = this.box && this.fade > 0.02 ? this.union(this.box, nb) : nb; this.boxAge = 0; } else if (++this.boxAge > 30) this.box = null;
    sx.setTransform(1, 0, 0, 1, 0, 0);
    // Blend with the previous mask: steadier edges when still, almost no lag when the hand moves fast.
    const a = clamp(0.6 + fast / (2.5 * this.W), 0.6, 0.95);
    const prev = this.cur, next = 1 - this.cur, nx = this.mx[next];
    nx.globalCompositeOperation = 'source-over'; nx.globalAlpha = 1;
    nx.clearRect(0, 0, this.shape.width, this.shape.height);
    nx.globalAlpha = 1 - a; nx.drawImage(this.mask[prev], 0, 0);
    nx.globalCompositeOperation = 'lighter'; nx.globalAlpha = a; nx.drawImage(this.shape, 0, 0);
    nx.globalAlpha = 1; nx.globalCompositeOperation = 'source-over';
    this.cur = next;
    this.fade = hands.length ? 1 : this.fade * Math.pow(0.02, dt * 3);
  }

  // Optional: a person-segmentation mask (canvas, white = person) that limits the hand mask to the body.
  setPerson(canvas, t) { this.person = canvas; this.personT = t; }

  // Draw the hand, cut out of the camera footage, on top of whatever is already on ctx.
  foreground(ctx, drawVideo, t = 0) {
    if (!this.hasMask || !this.box) return;
    const f = this.fx, b = this.box;
    f.save(); f.beginPath(); f.rect(b.x, b.y, b.w, b.h); f.clip();
    f.globalCompositeOperation = 'source-over'; f.clearRect(b.x, b.y, b.w, b.h);
    drawVideo(f);
    f.globalCompositeOperation = 'destination-in'; f.imageSmoothingEnabled = true; f.imageSmoothingQuality = 'high';
    this.sub(f, this.maskCanvas, b);
    if (this.person && t - this.personT < 0.5) f.drawImage(this.person, b.x, b.y, b.w, b.h, b.x, b.y, b.w, b.h); // person mask is full size
    f.restore();
    ctx.drawImage(this.fg, b.x, b.y, b.w, b.h, b.x, b.y, b.w, b.h);
  }

  // Emit the queued light requests: a faint ambient wash over the scene and a stronger one on skin only.
  spill(ctx, field) {
    const reqs = field.requests;
    if (!reqs.length || !this.light) return;
    const l = this.lx; l.setTransform(1, 0, 0, 1, 0, 0); l.globalCompositeOperation = 'source-over'; l.clearRect(0, 0, this.light.width, this.light.height);
    l.globalCompositeOperation = 'lighter'; l.setTransform(K, 0, 0, K, 0, 0);
    const ex = field.exposure;
    for (const r of reqs) {
      const g = l.createRadialGradient(r.x, r.y, 0, r.x, r.y, r.r), a = clamp(r.strength * ex, 0, 1);
      g.addColorStop(0, `hsla(${Math.round(r.hue) % 360},90%,52%,${(0.5 * a).toFixed(3)})`);
      g.addColorStop(0.45, `hsla(${Math.round(r.hue) % 360},90%,50%,${(0.2 * a).toFixed(3)})`);
      g.addColorStop(1, `hsla(${Math.round(r.hue) % 360},90%,50%,0)`);
      l.fillStyle = g; l.beginPath(); l.arc(r.x, r.y, r.r, 0, 6.2832); l.fill();
    }
    l.setTransform(1, 0, 0, 1, 0, 0);
    let rb = null;
    for (const r of reqs) rb = rb ? this.union(rb, this.clampBox({ x: r.x - r.r, y: r.y - r.r, w: r.r * 2, h: r.r * 2 })) : this.clampBox({ x: r.x - r.r, y: r.y - r.r, w: r.r * 2, h: r.r * 2 });
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = 0.35; this.sub(ctx, this.light, rb);
    const sb = this.hasMask && this.box ? this.intersect(rb, this.box) : null;
    if (sb) {
      const k = this.kx; k.globalCompositeOperation = 'source-over'; k.clearRect(0, 0, this.skin.width, this.skin.height);
      k.drawImage(this.light, 0, 0); k.globalCompositeOperation = 'destination-in'; k.drawImage(this.maskCanvas, 0, 0);
      k.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 0.9; this.sub(ctx, this.skin, sb);
    }
    ctx.restore();
  }

  // Development overlay: the hand mask in magenta.
  debugMask(ctx) {
    if (!this.hasMask) return;
    const k = this.kx; k.globalCompositeOperation = 'source-over'; k.clearRect(0, 0, this.skin.width, this.skin.height);
    k.fillStyle = '#ff2bd6'; k.fillRect(0, 0, this.skin.width, this.skin.height);
    k.globalCompositeOperation = 'destination-in'; k.drawImage(this.maskCanvas, 0, 0); k.globalCompositeOperation = 'source-over';
    ctx.save(); ctx.globalAlpha = 0.4; ctx.drawImage(this.skin, 0, 0, this.W, this.H); ctx.restore();
  }
}
