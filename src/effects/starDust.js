import { Effect } from './base.js';
import { K, jit } from '../fx/particles.js';
import { rand } from '../util.js';

export const def = {
  id: 'star_dust', name: 'Star Dust', category: 'Magic', tags: [],
  description: 'A shimmering trail of stars and cosmic dust follows your hands.',
  trigger: 'Any visible hand', triggers: ['hand_visible'], cooldown: 0, perf: 1, hue: 270, icon: 'stars',
  hint: 'Just move your hands.',
};

export class StarDust extends Effect {
  constructor(...a) { super(...a); this.v = new Set(); this.acc = 0; }
  onStart(ev) { this.v.add(ev.handId); }
  onRelease(ev) { this.v.delete(ev.handId); }
  onLost(ev) { this.v.delete(ev.handId); }
  update(dt, frame) {
    this.acc += this.n(110) * dt; const u = this.u;
    for (const h of frame.hands) {
      if (!this.v.has(h.id)) continue;
      const k = Math.min(1, h.speed / (900 * u * 1.0) + 0.25);
      for (let i = 0; i < Math.floor(this.acc * k); i++) {
        const f = [4, 8, 12, 16, 20][(Math.random() * 5) | 0], p = h.img[f];
        this.pool.spawn({ kind: K.STAR, x: p.x + rand(-8, 8) * u, y: p.y + rand(-8, 8) * u, vx: rand(-40, 40) * u, vy: rand(10, 80) * u, from: h.vel, inherit: 0.3, windK: 1, drag: jit(0.6, 0.4), jl: 0.2, life: rand(0.6, 1.4), size: rand(9, 20) * u, hue: this.hue(rand(-40, 60)), tw: rand(6) });
      }
    }
    this.acc -= Math.floor(this.acc);
  }
  reset() { this.v.clear(); }
}
