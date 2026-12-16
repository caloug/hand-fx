import { Effect } from './base.js';
import { hsl, clamp } from '../util.js';
import { models } from '../model/library.js';

export const def = {
  id: 'model_viewer', name: '3D viewer', category: 'Magic', tags: ['Trending'],
  description: 'Shows a 3D model floating above your hand. Upload your own (STL, STEP, OBJ, GLB, PLY) in the effect settings, one for each side of the screen.',
  trigger: 'Flat palm, facing up', triggers: ['flat_palm'], cooldown: 0, perf: 2, hue: 200, icon: 'cube',
  hint: 'Hold your hand flat and level with the palm up. Use a hand on each side of the screen to show two different models.',
  layers: ['front'],
  panel: 'models',
  options: [
    { key: 'size', label: 'Size', default: 0.62, values: [[0.45, 'Small'], [0.62, 'Medium'], [0.9, 'Large']] },
    { key: 'spin', label: 'Spin', default: 0.7, values: [[0, 'Off'], [0.7, 'Slow'], [1.6, 'Fast']] },
  ],
};

const conv = (v) => ({ x: v.x, y: -v.y, z: v.z });     // canvas/viewer space (y down) -> three space (y up)
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const norm = (a, fb) => { const l = Math.hypot(a.x, a.y, a.z); return l < 1e-6 ? fb : { x: a.x / l, y: a.y / l, z: a.z / l }; };

// Orientation of a model standing on the palm: up is the palm normal (the side that points up on screen),
// forward is the finger direction flattened into the palm plane.
export function palmBasis(frame) {
  let up = norm(conv(frame.n), { x: 0, y: 1, z: 0 });
  if (up.y < 0) up = { x: -up.x, y: -up.y, z: -up.z };
  const f = conv(frame.up), d = dot(f, up);
  const fwd = norm({ x: f.x - up.x * d, y: f.y - up.y * d, z: f.z - up.z * d }, { x: 0, y: 0, z: -1 });
  return { x: cross(up, fwd), y: up, z: fwd };
}

export class ModelViewer extends Effect {
  constructor(...a) {
    super(...a);
    this.h = new Map();            // hand id -> { slot, appear, on, hand, t }
    this.stage = null; this.loading = false; this.fallback = [null, null];
    this.t = 0;
    this.unsub = models.onChange(() => {});
    models.restore();
  }

  get active() { return this.h.size > 0; }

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

  // Which model a hand shows: the one uploaded for its side of the screen, else the other side's, else a built-in shape.
  modelFor(slot) {
    const s = models.slots;
    return (s[slot].obj) || (s[1 - slot].obj) || this.fallback[slot];
  }

  slotFor(hand) {
    const want = hand.palm.x < this.api.W / 2 ? 0 : 1;
    const taken = new Set([...this.h.values()].filter((v) => v.on).map((v) => v.slot));
    return taken.has(want) ? 1 - want : want;
  }

  onStart(ev) {
    this.ensureStage();
    const hand = ev.hand, cur = this.h.get(hand.id);
    if (cur) { cur.on = true; cur.hand = hand; return; }
    this.h.set(hand.id, { slot: this.slotFor(hand), appear: 0, on: true, hand });
  }
  onHeld(ev) { const c = this.h.get(ev.hand.id); if (c) c.hand = ev.hand; else this.onStart(ev); }
  onRelease(ev) { const c = this.h.get(ev.hand.id); if (c) c.on = false; }
  onLost(ev) { const c = this.h.get(ev.hand.id); if (c) c.on = false; }

  update(dt, frame) {
    this.t += dt; this.dtLast = dt;
    if (this.stage && (this.stage.W !== this.api.W || this.stage.H !== this.api.H)) this.stage.resize(this.api.W, this.api.H);
    for (const [id, c] of this.h) {
      const live = frame.hands.find((x) => x.id === id); if (live) c.hand = live;
      c.appear = c.on ? Math.min(1, c.appear + dt * 4) : c.appear - dt * 3.5;
      if (c.appear <= 0) this.h.delete(id);
    }
  }

  draw(ctx) {
    if (!this.h.size) return;
    const u = this.u, items = [], size = this.s.size ?? 0.62, hue = this.hue(0);
    for (const [id, c] of this.h) {
      const f = c.hand.frame, e = c.appear; if (!f) continue;
      const R = size * f.unit, basis = palmBasis(f);
      // contact shadow and a thin ring on the palm plane (affine map of the unit circle onto the palm)
      const o = f.attach(0, 0, 0), ax = f.attach(1, 0, 0), ay = f.attach(0, 1, 0);
      ctx.save(); ctx.transform(ax.x - o.x, ax.y - o.y, ay.x - o.x, ay.y - o.y, o.x, o.y);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.1);
      g.addColorStop(0, `rgba(0,0,0,${0.35 * e})`); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, size * 1.1, 0, 6.2832); ctx.fill();
      ctx.globalCompositeOperation = 'lighter'; ctx.strokeStyle = hsl(hue, 100, 70, 0.6 * e); ctx.lineWidth = (3 * u) / f.unit;
      ctx.beginPath(); ctx.arc(0, 0, size * 0.95, 0, 6.2832); ctx.stroke();
      ctx.restore();
      if (this.light) this.light.spill(o.x, o.y, R * 2.4, hue, 0.32 * e);
      const src = this.modelFor(c.slot); if (!src) continue;
      items.push({ key: id, src, x: o.x, y: o.y, radius: R * (1 + 0.02 * Math.sin(this.t * 2 + id)), lift: R * 1.15 + R * 0.05 * Math.sin(this.t * 1.7 + id), basis, appear: e, spin: this.s.spin ?? 0.7 });
    }
    if (this.stage && items.length) this.stage.render(ctx, items, this.dtLast || 1 / 60);
  }

  reset() { this.h.clear(); if (this.stage) { this.stage.render({ drawImage() {} }, [], 0); } }
}
