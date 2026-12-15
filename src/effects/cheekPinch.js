import { Effect } from './base.js';
import { clamp, TAU } from '../util.js';

// EXPERIMENTAL. Stretches the cheek skin toward a pinching hand by re-drawing a feathered
// patch of the live picture. It needs the optional face-landmark model and is only a cartoon-style
// approximation, not a physically correct face deformation.
export const def = {
  id: 'cheek_pinch', name: 'Cheek Pinch', category: 'Experimental', tags: ['Experimental'],
  description: 'Pinch near your cheek and pull: the skin stretches toward your fingers. Experimental, needs face landmarks.',
  trigger: 'Pinch near the cheek', triggers: ['pinch'], cooldown: 0, perf: 3, hue: 20, icon: 'cheek',
  needs: ['faceLandmarks'], experimental: true,
  hint: 'Pinch your thumb and index finger on your cheek, then pull sideways. Needs the face model to load.',
};

// Cheek landmark indices of the 478-point face mesh. 205 / 425 are the commonly used cheek centres;
// they could not be confirmed in the official docs, so this effect is flagged experimental.
const CHEEKS = [205, 425];

export class CheekPinch extends Effect {
  constructor(...a) { super(...a); this.p = new Map(); this.mesh = null; this.snap = null; this.patch = null; }
  get hasPost() { return this.p.size > 0; }
  onStart(ev) { this.p.set(ev.handId, { pos: ev.pos, grab: null, amt: 0 }); }
  onHeld(ev) { const p = this.p.get(ev.handId); if (p) p.pos = ev.pos; }
  onRelease(ev) { const p = this.p.get(ev.handId); if (p) p.rel = true; }
  onLost(ev) { this.p.delete(ev.handId); }

  update(dt, frame) {
    this.mesh = frame.faceMesh || null; this.face = frame.face;
    if (!this.mesh) return;
    for (const [id, p] of this.p) {
      if (p.rel) { p.amt -= dt * 6; if (p.amt <= 0) { this.p.delete(id); continue; } }
      if (!p.grab && !p.rel) {
        let best = null, bd = 1e9;
        for (const i of CHEEKS) { const c = this.mesh[i]; if (!c) continue; const d = Math.hypot(c.x - p.pos.x, c.y - p.pos.y); if (d < bd) { bd = d; best = i; } }
        const fw = this.face ? this.face.w : 300 * this.u;
        if (best != null && bd < fw * 0.28) p.grab = best; // pinch started close enough to a cheek
      }
      if (p.grab != null && !p.rel) p.amt += (1 - p.amt) * Math.min(1, dt * 10);
    }
  }

  post(ctx) {
    if (!this.mesh) return;
    for (const p of this.p.values()) {
      if (p.grab == null || p.amt <= 0.02) continue;
      const c = this.mesh[p.grab]; if (!c) continue;
      const fw = this.face ? this.face.w : 300 * this.u, R = fw * 0.2;
      const tx = c.x + clamp(p.pos.x - c.x, -fw * 0.45, fw * 0.45) * p.amt, ty = c.y + clamp(p.pos.y - c.y, -fw * 0.45, fw * 0.45) * p.amt;
      const size = Math.ceil(R * 2);
      if (!this.snap) { this.snap = document.createElement('canvas'); this.patch = document.createElement('canvas'); }
      this.snap.width = this.patch.width = size; this.snap.height = this.patch.height = size;
      const sc = this.snap.getContext('2d'), pc = this.patch.getContext('2d');
      sc.drawImage(ctx.canvas, c.x - R, c.y - R, size, size, 0, 0, size, size);
      pc.clearRect(0, 0, size, size); pc.globalCompositeOperation = 'source-over'; pc.drawImage(this.snap, 0, 0);
      const g = pc.createRadialGradient(R, R, R * 0.4, R, R, R); // feathered edge
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      pc.globalCompositeOperation = 'destination-in'; pc.fillStyle = g; pc.fillRect(0, 0, size, size);
      pc.globalCompositeOperation = 'source-over';
      const pull = Math.hypot(tx - c.x, ty - c.y), stretch = 1 + pull / (R * 1.4), ang = Math.atan2(ty - c.y, tx - c.x);
      ctx.save(); ctx.translate(tx, ty); ctx.rotate(ang); ctx.scale(stretch, 1 / Math.sqrt(stretch)); ctx.rotate(-ang);
      ctx.drawImage(this.patch, -R, -R); ctx.restore();
    }
  }
  reset() { this.p.clear(); }
}
