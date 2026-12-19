// Turns raw MediaPipe results into stable hands: persistent ids, smoothing, canvas-pixel projection.
import { OneEuro } from './smooth.js';
import { dist2 } from './util.js';
import { computeHandFrame } from './handFrame.js';

// Landmarks arrive at ~30 Hz plus inference delay while we draw at display rate. Pushing every point along the wrist
// velocity by the time since the last detection (plus a small fixed lead) hides that trail. Capped, so a jump never overshoots.
const LEAD = 0.03, MAX_LEAD = 0.06;
const VISIBLE_FOR = 0.14; // seconds a hand stays "visible" after its last detection (covers one missed frame)

class Track {
  constructor(id, t) {
    this.id = id;
    this.fx = Array.from({ length: 21 }, () => new OneEuro(1.5, 8));
    this.fy = Array.from({ length: 21 }, () => new OneEuro(1.5, 8));
    this.wx = Array.from({ length: 21 }, () => new OneEuro(2.0, 20));
    this.wy = Array.from({ length: 21 }, () => new OneEuro(2.0, 20));
    this.wz = Array.from({ length: 21 }, () => new OneEuro(2.0, 20));
    this.lm = null;
    this.wl = null;
    this.vel = { x: 0, y: 0 };
    this.t = t;
    this.seen = t;
  }
}

export class HandPipeline {
  constructor() {
    this.tracks = [];
    this.nextId = 1;
  }

  reset() { this.tracks = []; }

  // result: MediaPipe HandLandmarkerResult. aspect = video width / height. t in seconds.
  ingest(result, t, aspect) {
    const dets = (result && result.landmarks) || [];
    const worlds = (result && result.worldLandmarks) || [];
    const used = new Set();
    const pairs = [];
    dets.forEach((lm, di) => {
      this.tracks.forEach((tr, ti) => {
        if (!tr.lm) return;
        const dt = Math.max(t - tr.t, 0);
        const px = tr.lm[0].x + tr.vel.x * dt, py = tr.lm[0].y + tr.vel.y * dt;
        const d = Math.hypot((lm[0].x - px) * aspect, lm[0].y - py);
        pairs.push({ di, ti, d });
      });
    });
    pairs.sort((a, b) => a.d - b.d);
    const detToTrack = new Map(), trackUsed = new Set();
    for (const p of pairs) {
      if (p.d > 0.35 || detToTrack.has(p.di) || trackUsed.has(p.ti)) continue; // max jump: 35% of frame height
      detToTrack.set(p.di, this.tracks[p.ti]);
      trackUsed.add(p.ti);
    }
    dets.forEach((lm, di) => {
      let tr = detToTrack.get(di);
      if (!tr) { tr = new Track(this.nextId++, t); this.tracks.push(tr); }
      const dt = Math.max(t - tr.t, 1e-3);
      const wl = worlds[di];
      const sl = lm.map((p, i) => ({ x: tr.fx[i].filter(p.x, dt), y: tr.fy[i].filter(p.y, dt) }));
      const sw = wl ? wl.map((p, i) => ({ x: tr.wx[i].filter(p.x, dt), y: tr.wy[i].filter(p.y, dt), z: tr.wz[i].filter(p.z, dt) })) : tr.wl;
      if (tr.lm) {
        const vx = (sl[0].x - tr.lm[0].x) / dt, vy = (sl[0].y - tr.lm[0].y) / dt;
        tr.vel = { x: tr.vel.x * 0.6 + vx * 0.4, y: tr.vel.y * 0.6 + vy * 0.4 };
      }
      tr.lm = sl; tr.wl = sw; tr.t = t; tr.seen = t;
      used.add(tr);
    });
    this.tracks = this.tracks.filter((tr) => t - tr.seen < 0.6);
  }

  // m = mapper from main.js: { pt(p) -> canvas px, dw, dh, mirror }
  project(m, now) {
    const out = [];
    for (const tr of this.tracks) {
      if (!tr.lm || now - tr.seen > VISIBLE_FOR) continue;
      const lead = Math.min(MAX_LEAD, Math.max(0, now - tr.seen) + LEAD * (this.predict === false ? 0 : 1));
      const k = this.predict === false ? 0 : lead;
      const img = tr.lm.map((p) => m.pt(k ? { x: p.x + tr.vel.x * k, y: p.y + tr.vel.y * k } : p));
      const S = dist2(img[0], img[9]) || 1;
      let dx = img[9].x - img[0].x, dy = img[9].y - img[0].y;
      const dl = Math.hypot(dx, dy) || 1;
      const ids = [0, 5, 9, 13, 17];
      let px = 0, py = 0;
      for (const i of ids) { px += img[i].x; py += img[i].y; }
      const sgn = m.mirror ? -1 : 1;
      const vel = { x: tr.vel.x * m.dw * sgn, y: tr.vel.y * m.dh };
      out.push({
        id: tr.id, img, world: tr.wl, S, frame: computeHandFrame(img, tr.wl, sgn),
        palm: { x: px / ids.length, y: py / ids.length },
        dir: { x: dx / dl, y: dy / dl },
        vel, speed: Math.hypot(vel.x, vel.y),
      });
    }
    return out;
  }
}
