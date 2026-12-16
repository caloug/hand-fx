import { Effect } from './base.js';
import { glow } from '../fx/draw.js';
import { hsl, clamp } from '../util.js';

export const def = {
  id: 'skeleton_hands', name: 'Skeleton Hands', category: 'Drawing', tags: ['Trending'],
  description: 'Draws the tracked hand skeleton over your hands: 21 joints and the bones between them, in neon, X-ray or minimal style. Joints nearer the camera are drawn bigger and brighter.',
  trigger: 'Any visible hand', triggers: ['hand_visible'], cooldown: 0, perf: 1, hue: 190, icon: 'hand',
  hint: 'Just show your hands. Turn on "Info" to see how far each palm is rolled and tilted.',
  layers: ['front'],
  options: [
    { key: 'style', label: 'Style', default: 'neon', values: [['neon', 'Neon'], ['xray', 'X-ray'], ['minimal', 'Minimal']] },
    { key: 'colors', label: 'Colours', default: 'finger', values: [['finger', 'Per finger'], ['solid', 'One colour']] },
    { key: 'joints', label: 'Joints', default: 1, values: [[0.7, 'Small'], [1, 'Normal'], [1.5, 'Large']] },
    { key: 'box', label: 'Hand box', default: 'off', values: [['off', 'Off'], ['on', 'On']] },
    { key: 'info', label: 'Info', default: 'off', values: [['off', 'Off'], ['on', 'Palm roll and tilt']] },
  ],
};

// MediaPipe hand model: 0 wrist, thumb 1-4, index 5-8, middle 9-12, ring 13-16, pinky 17-20.
const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const FINGER_OF = [0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4];   // joint -> finger (wrist counts as thumb)
const HUES = [330, 190, 265, 48, 140];
const TIPS = new Set([4, 8, 12, 16, 20]);

// Depth factor of one joint: bigger and brighter when nearer the camera than the wrist (world z is metres, negative = nearer).
export function depthFactor(world, i) { return world ? clamp(1 - (world[i].z - world[0].z) * 4, 0.65, 1.45) : 1; }

export class SkeletonHands extends Effect {
  constructor(...a) { super(...a); this.vis = new Map(); this.t = 0; }
  onStart(ev) { if (!this.vis.has(ev.handId)) this.vis.set(ev.handId, { a: 0, on: true, hand: ev.hand }); else this.vis.get(ev.handId).on = true; }
  onRelease(ev) { const v = this.vis.get(ev.handId); if (v) v.on = false; }
  onLost(ev) { this.onRelease(ev); }

  get active() { return this.vis.size > 0; }

  update(dt, frame) {
    this.t += dt;
    for (const [id, v] of this.vis) {
      const live = frame.hands.find((h) => h.id === id); if (live) v.hand = live; else v.on = false;
      v.a += ((v.on ? 1 : 0) - v.a) * Math.min(1, dt * 12);
      if (!v.on && v.a < 0.02) this.vis.delete(id);
    }
  }

  hueOf(j) { return this.s.colors === 'solid' ? this.hue(0) : HUES[FINGER_OF[j]]; }

  draw(ctx) {
    const u = this.u, style = this.s.style || 'neon', jm = Number(this.s.joints ?? 1);
    for (const v of this.vis.values()) {
      const h = v.hand; if (!h?.img || v.a < 0.02) continue;
      const P = h.img, Wd = h.world, unit = h.frame?.unit || 120 * u, a = v.a;
      const k = (i) => depthFactor(Wd, i);
      const order = BONES.map((b, n) => ({ b, z: (k(b[0]) + k(b[1])) / 2 })).sort((x, y) => x.z - y.z);   // far first
      ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      if (style === 'neon') {
        ctx.globalCompositeOperation = 'lighter';
        for (const { b: [i, j], z } of order) {
          const hue = this.hueOf(Math.max(i, j)), w = 3.2 * u * z;
          ctx.strokeStyle = hsl(hue, 100, 60, 0.22 * a); ctx.lineWidth = w * 4; line(ctx, P[i], P[j]);
          ctx.strokeStyle = hsl(hue, 100, 72, 0.95 * a * Math.min(1, z)); ctx.lineWidth = w; line(ctx, P[i], P[j]);
        }
        for (let i = 0; i < 21; i++) {
          const z = k(i), tip = TIPS.has(i), r = (tip ? 6.5 : i === 0 ? 8 : 4.2) * u * z * jm, hue = this.hueOf(i);
          glow(ctx, P[i].x, P[i].y, r * 3.2, hue, 0.75 * a);
          ctx.fillStyle = `rgba(255,255,255,${0.95 * a})`; ctx.beginPath(); ctx.arc(P[i].x, P[i].y, r * 0.62, 0, 6.2832); ctx.fill();
        }
      } else if (style === 'xray') {
        for (const { b: [i, j], z } of order) {
          const w = (i === 0 || j === 0 ? 11 : 8.5) * u * z * (unit / (120 * u)) * 0.55;
          ctx.strokeStyle = `rgba(210,235,255,${0.2 * a})`; ctx.lineWidth = w; line(ctx, P[i], P[j]);
          ctx.strokeStyle = `rgba(235,248,255,${0.8 * a})`; ctx.lineWidth = Math.max(1.5 * u, w * 0.22); line(ctx, P[i], P[j]);
        }
        for (let i = 0; i < 21; i++) {
          const z = k(i), r = (TIPS.has(i) ? 6.5 : 5) * u * z * jm;
          ctx.fillStyle = `rgba(10,20,34,${0.7 * a})`; ctx.strokeStyle = `rgba(240,250,255,${0.95 * a})`; ctx.lineWidth = 2 * u;
          ctx.beginPath(); ctx.arc(P[i].x, P[i].y, r, 0, 6.2832); ctx.fill(); ctx.stroke();
        }
      } else {
        ctx.strokeStyle = `rgba(255,255,255,${0.85 * a})`; ctx.lineWidth = 2 * u;
        for (const { b: [i, j] } of order) line(ctx, P[i], P[j]);
        ctx.fillStyle = `rgba(255,255,255,${a})`;
        for (let i = 0; i < 21; i++) { ctx.beginPath(); ctx.arc(P[i].x, P[i].y, 3 * u * jm, 0, 6.2832); ctx.fill(); }
      }
      ctx.restore();
      if (this.s.box === 'on') this.box(ctx, P, a, unit);
      if (this.s.info === 'on') this.info(ctx, h, a);
    }
  }

  box(ctx, P, a, unit) {
    const u = this.u; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const p of P) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
    const pad = 0.22 * unit; x0 -= pad; y0 -= pad; x1 += pad; y1 += pad;
    const L = Math.min(x1 - x0, y1 - y0) * 0.2; ctx.save(); ctx.strokeStyle = hsl(this.hue(0), 100, 75, 0.9 * a); ctx.lineWidth = 2.5 * u; ctx.lineCap = 'round';
    for (const [x, y, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x1, y1, -1, -1], [x0, y1, 1, -1]]) { ctx.beginPath(); ctx.moveTo(x + sx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + sy * L); ctx.stroke(); }
    ctx.restore();
  }

  info(ctx, h, a) {
    const f = h.frame; if (!f) return; const u = this.u, o = h.img[0];
    const roll = Math.round((f.roll * 180) / Math.PI), tilt = Math.round((f.tilt * 180) / Math.PI), txt = `Roll ${roll}°   Tilt ${tilt}°`;
    ctx.save(); ctx.font = `600 ${13 * u + 4}px "Geist Mono", ui-monospace, monospace`; const w = ctx.measureText(txt).width + 18 * u, hh = 24 * u + 4, x = o.x - w / 2, y = o.y + f.unit * 0.32;
    ctx.fillStyle = `rgba(8,12,22,${0.72 * a})`; ctx.beginPath(); ctx.roundRect(x, y, w, hh, 8 * u); ctx.fill();
    ctx.fillStyle = `rgba(235,245,255,${a})`; ctx.textBaseline = 'middle'; ctx.fillText(txt, x + 9 * u, y + hh / 2 + 1); ctx.restore();
  }

  reset() { this.vis.clear(); }
}

function line(ctx, a, b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
