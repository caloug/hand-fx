import { Effect } from './base.js';
import { hsl } from '../util.js';
import { models } from '../model/library.js';
import { HoloWorld, pinchOf } from '../model/holo.js';

export const def = {
  id: 'model_viewer', name: '3D hologram', category: 'Magic', tags: ['Trending'],
  description: 'Point and a 3D model appears in the air and stays there. Pinch it to move it, pinch the empty air to spin it, use two hands to resize and twist it. Upload your own (STL, STEP, OBJ, GLB, PLY) in the effect settings.',
  trigger: 'Point (index finger)', triggers: ['point', 'fist'], cooldown: 0, perf: 2, hue: 190, icon: 'cube',
  hint: 'Point to summon it, one on each side of the screen at most. Pinch (thumb and index) on the model to move it. Pinch empty air and drag to spin it, let go to keep it spinning. Pinch with both hands: spread to resize, twist to roll. Hold a fist next to it to dismiss it.',
  layers: ['front'],
  panel: 'models',
  options: [
    { key: 'style', label: 'Look', default: 'holo', values: [['holo', 'Hologram'], ['solid', 'Solid']] },
    { key: 'size', label: 'Size', default: 0.62, values: [[0.45, 'Small'], [0.62, 'Medium'], [0.9, 'Large']] },
    { key: 'spin', label: 'Idle turn', default: 0.7, values: [[0, 'Off'], [0.7, 'Slow'], [1.6, 'Fast']] },
  ],
};

const FIST_HOLD = 0.8;   // seconds of fist next to a hologram that dismiss it

export class ModelViewer extends Effect {
  constructor(...a) {
    super(...a);
    this.world = new HoloWorld(this.api.W, this.api.H);
    this.pin = new Map(); this.pinches = []; this.fistDone = new Set();
    this.stage = null; this.loading = false; this.fallback = [null, null]; this.t = 0; this.dtLast = 1 / 60;
    models.onChange(() => {});
    models.restore();
  }

  get active() { return this.world.holos.size > 0; }

  async ensureStage() {
    if (this.stage || this.loading) return;
    this.loading = true;
    try {
      const [{ ModelStage }, { builtinModel }] = await Promise.all([import('../model/stage3d.js'), import('../model/loadModel.js')]);
      this.stage = new ModelStage(this.api.W, this.api.H);
      this.fallback = [await builtinModel(0), await builtinModel(1)];
    } catch (e) { this.error = e; this.api.notify?.('3D is not available in this browser.'); }
    this.loading = false;
  }

  // The model for a slot: its own upload, else the other slot's, else a built-in shape.
  modelFor(slot) { const s = models.slots; return s[slot].obj || s[1 - slot].obj || this.fallback[slot]; }

  baseRadius() { return 0.17 * this.api.H * ((this.s.size ?? 0.62) / 0.62); }

  onStart(ev) {
    if (ev.gesture === 'fist') return;
    this.ensureStage();
    const tip = ev.pos || ev.hand?.palm; if (!tip) return;
    const w = this.world, want = tip.x < this.api.W / 2 ? 0 : 1, taken = (s) => w.holos.has(s) && !w.holos.get(s).dying;
    const slot = !taken(want) ? want : !taken(1 - want) ? 1 - want : -1;
    if (slot < 0) { if (!this.toldFull) { this.toldFull = true; this.api.notify?.('Two models are already in the air. Hold a fist next to one to dismiss it.', 3500); } return; }
    const r = this.baseRadius();
    w.spawn(slot, tip.x, tip.y - r * 0.75, r);
  }

  onHeld(ev) {
    if (ev.gesture !== 'fist' || ev.held < FIST_HOLD || this.fistDone.has(ev.handId)) return;
    const p = ev.hand?.palm; if (!p) return;
    const n = this.world.nearest(p.x, p.y);
    if (n && n.d < n.h.r * 2.6 && !this.pin.get(ev.handId)?.down) { this.world.dismiss(n.h.slot); this.fistDone.add(ev.handId); }
  }
  onRelease(ev) { this.fistDone.delete(ev.handId); }

  update(dt, frame) {
    this.t += dt; this.dtLast = dt;
    const w = this.world; w.resize(this.api.W, this.api.H);
    if (this.stage && (this.stage.W !== this.api.W || this.stage.H !== this.api.H)) this.stage.resize(this.api.W, this.api.H);
    const pins = [], alive = new Set();
    for (const h of frame.hands) {
      alive.add(h.id); if (!h.frame || !h.img) continue;
      const p = pinchOf(h, this.pin.get(h.id)); this.pin.set(h.id, p);
      if (p.down) pins.push({ id: h.id, x: p.x, y: p.y, roll: p.roll });
    }
    for (const id of this.pin.keys()) if (!alive.has(id)) this.pin.delete(id);
    this.pinches = pins;
    w.idle = this.s.spin ?? 0.7;
    if (w.count === 0) this.toldFull = false;
    w.update(dt, pins);
  }

  draw(ctx) {
    const w = this.world; if (!w.holos.size) return;
    const u = this.u, hue = this.hue(0), style = this.s.style ?? 'holo', items = [];
    for (const h of w.holos.values()) {
      const e = Math.max(0, Math.min(1, h.appear)), bob = Math.sin(this.t * 1.5 + h.slot * 2) * h.r * 0.035 * (h.held ? 0 : 1);
      const x = h.x, y = h.y + bob, r = h.r;
      // glow behind, and a projector ring below the model, so it reads as something hanging in the air
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.9); g.addColorStop(0, hsl(hue, 100, 60, 0.16 * e)); g.addColorStop(1, hsl(hue, 100, 60, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 1.9, 0, 6.2832); ctx.fill();
      const by = y + r * 1.18 + bob * 0.4;
      for (let k = 0; k < 2; k++) {
        ctx.strokeStyle = hsl(hue, 100, 70, (k ? 0.22 : 0.55) * e); ctx.lineWidth = (k ? 1.5 : 2.5) * u;
        ctx.beginPath(); ctx.ellipse(x, by, r * (1.05 + k * 0.2), r * (0.2 + k * 0.05), 0, 0, 6.2832); ctx.stroke();
      }
      const ph = this.t * 1.1 + h.slot; ctx.fillStyle = hsl(hue, 100, 80, 0.9 * e);
      ctx.beginPath(); ctx.arc(x + Math.cos(ph) * r * 1.05, by + Math.sin(ph) * r * 0.2, 3 * u, 0, 6.2832); ctx.fill();
      ctx.restore();
      if (this.light) this.light.spill(x, y, r * 2.2, hue, 0.3 * e);
      const src = this.modelFor(h.slot);
      if (src) items.push({ key: h.slot, src, x, y, radius: r, quat: h.q, appear: e, style, hue, t: this.t });
    }
    if (this.stage && items.length) this.stage.render(ctx, items);
    // feedback while something is held: corner brackets around the model, and a line between two pinching hands
    for (const h of w.holos.values()) {
      if (!h.held) continue;
      const e = Math.max(0, Math.min(1, h.appear)), R = h.r * 1.22, L = R * 0.28; ctx.save();
      ctx.strokeStyle = hsl(hue, 100, 78, 0.9 * e); ctx.lineWidth = 2.5 * u; ctx.lineCap = 'round';
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const cx = h.x + sx * R, cy = h.y + sy * R; ctx.beginPath(); ctx.moveTo(cx - sx * L, cy); ctx.lineTo(cx, cy); ctx.lineTo(cx, cy - sy * L); ctx.stroke();
      }
      ctx.restore();
    }
    if (w.grab && w.grab.mode === 'two' && this.pinches.length >= 2) {
      const [a, b] = this.pinches; ctx.save(); ctx.strokeStyle = hsl(hue, 100, 75, 0.6); ctx.setLineDash([8 * u, 6 * u]); ctx.lineWidth = 2 * u;
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); ctx.restore();
    }
  }

  clear() { this.world.clear(); }
  reset() { this.world.holos.clear(); this.world.grab = null; this.pin.clear(); this.pinches = []; this.fistDone.clear(); }
}
