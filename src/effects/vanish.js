import { Effect } from './base.js';
import { mulberry32, clamp } from '../util.js';

export const def = {
  id: 'vanish', name: 'Vanish', category: 'Magic', tags: ['Trending'],
  description: 'Make yourself disappear. Capture the empty background once, then show a peace sign and you dissolve away. Show it again to come back.',
  trigger: 'Peace sign (toggles)', triggers: ['peace'], cooldown: 1.2, perf: 2, hue: 190, icon: 'ghost',
  sound: { start: 'whoosh' },
  hint: 'Open the effect settings and press Capture background, step out of the picture until it is done, then step back in. Keep the camera still and the light steady.',
  layers: ['front'],
  panel: 'vanish',
  options: [
    { key: 'speed', label: 'Dissolve time', default: 1.4, values: [[0.7, '0.7 seconds'], [1.4, '1.4 seconds'], [3, '3 seconds']] },
    { key: 'sens', label: 'Sensitivity', default: 1, values: [[0.7, 'Low'], [1, 'Medium'], [1.4, 'High']] },
  ],
};

const SW = 192; // the mask is computed at this width; it is upscaled with smoothing when drawn

const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Separable box max / min filter (grow or shrink a mask by r pixels).
export function morph(src, w, h, r, grow) {
  const tmp = new Float32Array(src.length), out = new Float32Array(src.length);
  const pick = grow ? Math.max : Math.min;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = src[y * w + x]; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < w) v = pick(v, src[y * w + xx]); }
    tmp[y * w + x] = v;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let v = tmp[y * w + x]; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < h) v = pick(v, tmp[yy * w + x]); }
    out[y * w + x] = v;
  }
  return out;
}

// How different each pixel is from the stored background, 0..1. cur / plate are RGBA bytes of the same size.
// A global gain per channel (estimated from pixels that barely changed) absorbs the camera's auto-exposure.
export function differenceMask(cur, plate, sens = 1) {
  const n = cur.length / 4, sc = [0, 0, 0], sp = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const o = i * 4, dl = Math.abs((cur[o] + cur[o + 1] + cur[o + 2]) - (plate[o] + plate[o + 1] + plate[o + 2])) / 3;
    if (dl < 30) for (let c = 0; c < 3; c++) { sc[c] += cur[o + c]; sp[c] += plate[o + c]; }
  }
  const gain = [0, 1, 2].map((c) => (sp[c] > 1 ? clamp(sc[c] / sp[c], 0.6, 1.6) : 1));
  const T0 = 16 / sens, T1 = 40 / sens, m = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const d = Math.max(Math.abs(cur[o] - plate[o] * gain[0]), Math.abs(cur[o + 1] - plate[o + 1] * gain[1]), Math.abs(cur[o + 2] - plate[o + 2] * gain[2]));
    m[i] = sstep(T0, T1, d);
  }
  return m;
}

export class Vanish extends Effect {
  constructor(...a) {
    super(...a);
    this.plate = null; this.status = 'none'; this.target = 0; this.v = 0; this.frameNo = 0;
    this.prev = null; this.noise = null; this.sz = '';
  }

  get active() { return this.v > 0.005 || this.target > 0; }

  // ---- background capture (called from the effect settings)
  async capture() {
    if (this.status === 'capturing') return;
    const api = this.api;
    if (!api.video) { api.notify?.('Camera not ready.'); return; }
    this.status = 'capturing'; this.target = 0;
    const W = api.W, H = api.H;
    for (let s = 5; s >= 1; s--) { api.notify?.(`Step out of the picture. Capturing in ${s}`, 1100); await new Promise((r) => setTimeout(r, 1000)); }
    const plate = canvas(W, H), pc = plate.getContext('2d'), tmp = canvas(W, H), tc = tmp.getContext('2d'), K = 10;
    for (let k = 1; k <= K; k++) { tc.clearRect(0, 0, W, H); api.video(tc); pc.globalAlpha = 1 / k; pc.drawImage(tmp, 0, 0); await new Promise((r) => setTimeout(r, 90)); } // running mean of 10 frames (each frame is drawn on its own first, because the draw may reset globalAlpha)
    pc.globalAlpha = 1;
    if (api.W !== W || api.H !== H) { this.status = 'none'; api.notify?.('The picture size changed. Capture again.'); return; }
    const sh = Math.round((SW * H) / W), sc = canvas(SW, sh), sx = sc.getContext('2d', { willReadFrequently: true });
    sx.drawImage(plate, 0, 0, SW, sh);
    this.plate = { canvas: plate, small: sx.getImageData(0, 0, SW, sh).data, W, H, w: SW, h: sh };
    this.status = 'ready'; this.v = 0; this.prev = null;
    api.notify?.('Background captured. Step back in and show a peace sign.', 3500);
  }
  clearPlate() { this.plate = null; this.status = 'none'; this.target = 0; this.v = 0; }

  onStart() {
    if (!this.plate) { this.api.notify?.('Capture the background first: open Vanish in the effect library.', 4000); return; }
    if (this.plate.W !== this.api.W || this.plate.H !== this.api.H) { this.status = 'stale'; this.api.notify?.('The picture size changed. Capture the background again.', 4000); return; }
    this.target = this.target > 0.5 ? 0 : 1;
  }

  ensureBuffers() {
    const { w, h } = this.plate;
    if (this.sz === `${w}x${h}`) return;
    this.sz = `${w}x${h}`;
    this.cs = canvas(w, h); this.cx = this.cs.getContext('2d', { willReadFrequently: true });
    this.alphaC = canvas(w, h); this.alphaX = this.alphaC.getContext('2d');
    this.glowC = canvas(w, h); this.glowX = this.glowC.getContext('2d');
    this.full = canvas(this.plate.W, this.plate.H); this.fullX = this.full.getContext('2d');
    // dissolve field: smooth random blobs, biased so the picture empties from the bottom up
    const rnd = mulberry32(4242); let n = new Float32Array(w * h).map(() => rnd());
    n = morph(morph(n, w, h, 3, true), w, h, 3, false); // soften into blobs
    let lo = 1e9, hi = -1e9; for (const x of n) { lo = Math.min(lo, x); hi = Math.max(hi, x); }
    this.noise = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) this.noise[y * w + x] = 0.7 * ((n[y * w + x] - lo) / (hi - lo || 1)) + 0.3 * (1 - y / h);
    this.prev = null;
  }

  update(dt, frame) {
    const sp = Math.max(0.2, this.s.speed ?? 1.4);
    this.v += clamp(this.target - this.v, -dt / sp, dt / sp);
    if (!this.plate || this.v < 0.003 && this.target === 0) { this.v = Math.max(0, this.v); return; }
    if (this.plate.W !== this.api.W || this.plate.H !== this.api.H) { this.status = 'stale'; this.target = 0; return; }
    this.ensureBuffers();
    // The person moves, so the mask is refreshed every other frame.
    if ((this.frameNo++ & 1) === 0 || !this.prev) this.refresh();
    this.paint();
  }

  refresh() {
    const { w, h, small, W, H } = this.plate;
    this.cx.setTransform(w / W, 0, 0, h / H, 0, 0); this.api.video(this.cx); this.cx.setTransform(1, 0, 0, 1, 0, 0);
    const cur = this.cx.getImageData(0, 0, w, h).data;
    let m = differenceMask(cur, small, this.s.sens ?? 1);
    m = morph(morph(m, w, h, 1, false), w, h, 1, true);   // drop speckle
    m = morph(morph(m, w, h, 3, true), w, h, 3, false);   // close holes where clothes match the wall
    if (this.prev) for (let i = 0; i < m.length; i++) m[i] = 0.5 * this.prev[i] + 0.5 * m[i];
    this.prev = m;
  }

  paint() {
    const { w, h } = this.plate, m = this.prev, v = this.v, noise = this.noise;
    const a = this.alphaX.createImageData(w, h), g = this.glowX.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const t = v * 1.2 - noise[i], k = sstep(0, 0.18, t) * m[i], o = i * 4;
      a.data[o] = a.data[o + 1] = a.data[o + 2] = 255; a.data[o + 3] = Math.round(k * 255);
      const edge = Math.max(0, 1 - Math.abs(t - 0.09) / 0.09) * m[i]; // the dissolve front
      g.data[o] = 90; g.data[o + 1] = 215; g.data[o + 2] = 255; g.data[o + 3] = Math.round(edge * 200);
    }
    this.alphaX.putImageData(a, 0, 0); this.glowX.putImageData(g, 0, 0);
  }

  draw(ctx) {
    if (!this.plate || this.v < 0.005 || !this.alphaC) return;
    const { W, H } = this.plate, f = this.fullX;
    f.globalCompositeOperation = 'source-over'; f.clearRect(0, 0, W, H);
    f.drawImage(this.plate.canvas, 0, 0);
    f.globalCompositeOperation = 'destination-in'; f.imageSmoothingEnabled = true; f.imageSmoothingQuality = 'high';
    f.drawImage(this.alphaC, 0, 0, W, H);
    f.globalCompositeOperation = 'source-over';
    ctx.drawImage(this.full, 0, 0);
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.imageSmoothingEnabled = true; ctx.drawImage(this.glowC, 0, 0, W, H); ctx.restore();
  }

  reset() { this.target = 0; this.v = 0; this.prev = null; }
}
