// Camera-aware lighting. Effects describe light they emit (spill requests); the LightField also reads the
// footage so effects can adapt to the room: how bright the scene is, its average colour, local brightness.
// Nothing here changes the camera image globally: spill is an additive local light, strongest where requested.
import { clamp } from '../util.js';

const GW = 32, GH = 18; // probe grid: the frame is averaged down to 32 x 18 cells

export class LightField {
  constructor() {
    this.requests = [];
    this.lum = 0.4; this.contrast = 0.2; this.rgb = [110, 110, 110];
    this.grid = null; this.W = 1; this.H = 1;
    this.cv = null; this.cx = null; this.tick = 0;
  }

  // Scene exposure factor for emissive effects: bright rooms need less glow to stay visible, dark rooms need less to avoid blowing out.
  get exposure() { return clamp(1.25 - 0.8 * this.lum, 0.45, 1.2); }

  begin() { this.requests.length = 0; }

  // Emit light at canvas position (x, y) with radius r (canvas px), colour hue, strength ~0..1.
  spill(x, y, r, hue, strength = 1) { if (strength > 0.01 && r > 1) this.requests.push({ x, y, r, hue, strength }); }

  // Read the frame (any canvas). Called every few frames: the 32x18 readback is tiny.
  probe(src, W, H, every = 4) {
    if ((this.tick++ % every) !== 0 || typeof document === 'undefined') return;
    if (!this.cv) { this.cv = document.createElement('canvas'); this.cv.width = GW; this.cv.height = GH; this.cx = this.cv.getContext('2d', { willReadFrequently: true }); }
    this.cx.drawImage(src, 0, 0, GW, GH);
    this.ingest(this.cx.getImageData(0, 0, GW, GH).data, W, H);
  }

  // Exposed for tests: RGBA bytes of the GW x GH grid.
  ingest(data, W, H) {
    this.W = W; this.H = H;
    const g = this.grid && this.grid.length === GW * GH * 3 ? this.grid : (this.grid = new Float32Array(GW * GH * 3));
    let sr = 0, sg = 0, sb = 0, sl = 0, sl2 = 0;
    for (let i = 0; i < GW * GH; i++) {
      const r = data[i * 4], gg = data[i * 4 + 1], b = data[i * 4 + 2], l = (0.2126 * r + 0.7152 * gg + 0.0722 * b) / 255;
      g[i * 3] = r; g[i * 3 + 1] = gg; g[i * 3 + 2] = b;
      sr += r; sg += gg; sb += b; sl += l; sl2 += l * l;
    }
    const n = GW * GH, m = sl / n;
    const k = 0.35; // temporal smoothing so exposure never pumps
    this.lum += (m - this.lum) * k;
    this.contrast += (Math.sqrt(Math.max(0, sl2 / n - m * m)) - this.contrast) * k;
    this.rgb = [sr / n, sg / n, sb / n];
  }

  // Average colour and brightness of the footage around a canvas position.
  at(x, y, r = 40) {
    if (!this.grid) return { lum: this.lum, r: this.rgb[0], g: this.rgb[1], b: this.rgb[2] };
    const cw = this.W / GW, ch = this.H / GH;
    const x0 = clamp(Math.floor((x - r) / cw), 0, GW - 1), x1 = clamp(Math.floor((x + r) / cw), 0, GW - 1);
    const y0 = clamp(Math.floor((y - r) / ch), 0, GH - 1), y1 = clamp(Math.floor((y + r) / ch), 0, GH - 1);
    let sr = 0, sg = 0, sb = 0, n = 0;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const o = (j * GW + i) * 3; sr += this.grid[o]; sg += this.grid[o + 1]; sb += this.grid[o + 2]; n++; }
    n ||= 1; sr /= n; sg /= n; sb /= n;
    return { lum: (0.2126 * sr + 0.7152 * sg + 0.0722 * sb) / 255, r: sr, g: sg, b: sb };
  }
}
