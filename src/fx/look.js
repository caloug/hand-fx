// Shared "camera look" pass: a cheap half/quarter-resolution bloom added on top of the finished frame,
// plus a frame-time governor that sheds quality (smaller bloom, then no bloom) when the device struggles.
// No shaders: downscale chain + additive blend, so it works on any Canvas 2D.
const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };

export class Look {
  constructor() {
    this.enabled = true;
    this.level = 0;            // 0 = 1/4 res, 1 = 1/8 res, 2 = off
    this.ema = 1 / 60; this.slow = 0; this.fast = 0; this.lock = 0;
    this.a = null; this.b = null; this.w = 0; this.h = 0;
    this.hasFilter = false;
  }
  // dt: frame time in seconds, measured while the bloom is on, so its own cost is counted.
  govern(dt) {
    this.ema += (dt - this.ema) * 0.08;
    if (this.lock > 0) this.lock -= dt;
    if (this.ema > 1 / 38) { this.slow += dt; this.fast = 0; } else if (this.ema < 1 / 52) { this.fast += dt; this.slow = 0; } else { this.slow = this.fast = 0; }
    if (this.slow > 1.5 && this.level < 2 && this.lock <= 0) { this.level++; this.slow = 0; this.lock = 4; }
    else if (this.fast > 8 && this.level > 0 && this.lock <= 0) { this.level--; this.fast = 0; this.lock = 10; }
  }
  size(W, H) {
    const d = this.level === 0 ? 4 : 8;
    const w = Math.max(8, Math.round(W / d)), h = Math.max(8, Math.round(H / d));
    if (w !== this.w || h !== this.h || !this.a) {
      this.w = w; this.h = h; this.a = mk(w, h); this.b = mk(Math.max(4, w >> 1), Math.max(4, h >> 1));
      this.ac = this.a.getContext('2d'); this.bc = this.b.getContext('2d');
      this.hasFilter = 'filter' in this.ac;
    }
  }
  // strength 0..1. Draws onto ctx (the stage) using 'lighter'.
  apply(ctx, W, H, strength = 1) {
    if (!this.enabled || this.level >= 2 || strength <= 0.01) return;
    this.size(W, H);
    const { ac, bc } = this;
    // 1) keep the bright parts only (when the browser can filter), at low resolution
    ac.globalCompositeOperation = 'copy';
    ac.filter = this.hasFilter ? 'brightness(0.55) contrast(2.4) saturate(1.2)' : 'none';
    ac.imageSmoothingEnabled = true;
    ac.drawImage(ctx.canvas, 0, 0, this.w, this.h);
    ac.filter = 'none';
    // 2) blur by going down once more and back up with smoothing
    bc.globalCompositeOperation = 'copy';
    bc.filter = this.hasFilter ? 'blur(2px)' : 'none';
    bc.drawImage(this.a, 0, 0, this.b.width, this.b.height);
    bc.filter = 'none';
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'lighter';
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = 0.26 * strength;
    ctx.drawImage(this.b, 0, 0, W, H);
    ctx.globalAlpha = 0.1 * strength;
    ctx.drawImage(this.a, 0, 0, W, H);
    ctx.restore();
  }
}
