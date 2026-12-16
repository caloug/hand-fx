// Floating-hologram interaction model. No DOM, no three.js: pure maths so it can be unit-tested.
//
// A hologram hangs in the air at a canvas position with a radius (px) and an orientation (quaternion, three space: x right,
// y up, z toward the viewer). Hands act on it only through pinches:
//   pinch on the model        -> move it (and twist the hand to roll it in the view plane); let go to fling it
//   pinch in empty air        -> spin it like a trackball (dx turns it about the vertical axis, dy tips it); inertia on release
//   two pinching hands        -> spread/close to scale, twist the pair to roll, move the pair to move it
// With nothing held it drifts to a stop and turns slowly by itself.
export const CFG = {
  pinchOn: 0.34, pinchOff: 0.52,   // thumb-index distance / palm length, with hysteresis
  reach: 1.35,                     // a pinch within reach * radius of the centre grabs the model itself
  spinGain: 1.15,                  // radians per radius of hand travel
  follow: 16,                      // 1/s, how fast a grabbed model catches up with the hand
  rMin: 0.05, rMax: 0.5,           // radius limits as a fraction of the stage height
  inertia: 1.5,                    // 1/s decay of spin after release
  drift: 3.2,                      // 1/s decay of the fling
};

// ---- small quaternion kit ({x,y,z,w})
export const QI = () => ({ x: 0, y: 0, z: 0, w: 1 });
export const qMul = (a, b) => ({
  w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
  y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
  z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
});
export const qNorm = (q) => { const l = Math.hypot(q.x, q.y, q.z, q.w) || 1; return { x: q.x / l, y: q.y / l, z: q.z / l, w: q.w / l }; };
// rotation of angle |w| (rad) about the axis w = (x, y, z)
export function qFromRotVec(x, y, z) {
  const a = Math.hypot(x, y, z); if (a < 1e-9) return QI();
  const s = Math.sin(a / 2) / a; return { x: x * s, y: y * s, z: z * s, w: Math.cos(a / 2) };
}
export const qRotate = (q, v) => { // rotate vector v by q
  const t = { x: 2 * (q.y * v.z - q.z * v.y), y: 2 * (q.z * v.x - q.x * v.z), z: 2 * (q.x * v.y - q.y * v.x) };
  return { x: v.x + q.w * t.x + (q.y * t.z - q.z * t.y), y: v.y + q.w * t.y + (q.z * t.x - q.x * t.z), z: v.z + q.w * t.z + (q.x * t.y - q.y * t.x) };
};
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

// Pinch of one hand: { down, x, y } with hysteresis kept in `prev` (the previous result for this hand, or undefined).
export function pinchOf(hand, prev) {
  const img = hand.img, u = hand.frame?.unit || Math.hypot(img[0].x - img[9].x, img[0].y - img[9].y) || 1;
  const d = Math.hypot(img[4].x - img[8].x, img[4].y - img[8].y) / u;
  const down = prev?.down ? d < CFG.pinchOff : d < CFG.pinchOn;
  return { down, x: (img[4].x + img[8].x) / 2, y: (img[4].y + img[8].y) / 2, roll: hand.frame?.roll ?? 0, d };
}

export class Hologram {
  constructor(slot, x, y, r, q) {
    this.slot = slot; this.x = x; this.y = y; this.r = r; this.q = q || QI();
    this.vx = 0; this.vy = 0; this.w = { x: 0, y: 0, z: 0 };   // fling (px/s) and angular velocity (rad/s, view space)
    this.appear = 0; this.dying = false; this.held = 0;          // held: 0 none, 1 move, 2 spin, 3 two hands (for drawing feedback)
    this.tx = x; this.ty = y; this.tr = r;                       // targets while held
  }
}

export class HoloWorld {
  constructor(W = 1280, H = 720) { this.W = W; this.H = H; this.holos = new Map(); this.grab = null; this.idle = 0.7; this.pin = new Map(); }

  resize(W, H) {
    if (W !== this.W || H !== this.H) { const sx = W / this.W, sy = H / this.H; for (const h of this.holos.values()) { h.x *= sx; h.y *= sy; h.r *= sy; h.tx *= sx; h.ty *= sy; h.tr *= sy; } if (this.grab) this.grab = null; }
    this.W = W; this.H = H;
  }

  spawn(slot, x, y, r) {
    if (this.holos.has(slot) && !this.holos.get(slot).dying) return null;
    r = clamp(r, CFG.rMin * this.H, CFG.rMax * this.H);
    x = clamp(x, r * 0.6, this.W - r * 0.6); y = clamp(y, r * 0.6, this.H - r * 0.6);
    const h = new Hologram(slot, x, y, r, qMul(qFromRotVec(-0.38, 0, 0), qFromRotVec(0, 0.5 + slot, 0)));
    this.holos.set(slot, h); return h;
  }
  dismiss(slot) { const h = this.holos.get(slot); if (h) { h.dying = true; if (this.grab?.slot === slot) this.grab = null; } }
  clear() { for (const s of this.holos.keys()) this.dismiss(s); }
  get count() { let n = 0; for (const h of this.holos.values()) if (!h.dying) n++; return n; }
  nearest(x, y) {
    let best = null, bd = 1e9;
    for (const h of this.holos.values()) { if (h.dying) continue; const d = Math.hypot(h.x - x, h.y - y); if (d < bd) { bd = d; best = h; } }
    return best ? { h: best, d: bd } : null;
  }

  // pinches: [{ id, x, y, roll }] for the hands that are pinching right now.
  update(dt, pinches) {
    dt = Math.min(dt, 0.1);
    const g = this.grab, ids = new Set(pinches.map((p) => p.id));
    // ---- decide / maintain the grab
    if (g) {
      g.ids = g.ids.filter((id) => ids.has(id));
      for (const p of pinches) if (g.ids.length < 2 && !g.ids.includes(p.id)) g.ids.push(p.id);
      if (!g.ids.length || !this.holos.has(g.slot) || this.holos.get(g.slot).dying) this.endGrab();
    }
    if (!this.grab && pinches.length) {
      const first = pinches[0], mid = pinches.length > 1 ? { x: (pinches[0].x + pinches[1].x) / 2, y: (pinches[0].y + pinches[1].y) / 2 } : first;
      const n = this.nearest(mid.x, mid.y);
      if (n) this.grab = { slot: n.h.slot, ids: pinches.slice(0, 2).map((p) => p.id), mode: null, sig: '', onModel: n.d <= CFG.reach * n.h.r };
    }
    const gr = this.grab;
    if (gr) {
      const h = this.holos.get(gr.slot), ps = gr.ids.map((id) => pinches.find((p) => p.id === id)).filter(Boolean);
      const mode = ps.length >= 2 ? 'two' : gr.onModel ? 'move' : 'spin', sig = mode + ps.map((p) => p.id).join(',');
      if (sig !== gr.sig) this.baseline(gr, h, ps, mode, sig);
      this.applyGrab(gr, h, ps, mode, dt);
      h.held = mode === 'two' ? 3 : mode === 'move' ? 1 : 2;
    }
    // ---- free motion of everything
    for (const [slot, h] of [...this.holos]) {
      const held = this.grab?.slot === slot;
      if (!held) {
        h.held = 0;
        h.x += h.vx * dt; h.y += h.vy * dt; const k = Math.exp(-CFG.drift * dt); h.vx *= k; h.vy *= k;
        const m = h.r * 0.6; h.x = clamp(h.x, m, this.W - m); h.y = clamp(h.y, m, this.H - m);
        const ki = Math.exp(-CFG.inertia * dt), idle = this.idle;
        h.w = { x: h.w.x * ki, y: idle + (h.w.y - idle) * ki, z: h.w.z * ki };
        h.q = qNorm(qMul(qFromRotVec(h.w.x * dt, h.w.y * dt, h.w.z * dt), h.q));
      }
      h.appear = h.dying ? h.appear - dt * 3 : Math.min(1, h.appear + dt * 3);
      if (h.dying && h.appear <= 0) this.holos.delete(slot);
    }
  }

  endGrab() {
    const g = this.grab; this.grab = null;
    const h = g && this.holos.get(g.slot); if (!h) return;
    if (g.mode === 'spin') { /* keep the angular velocity measured while dragging */ } else { h.w = { x: 0, y: this.idle, z: 0 }; }
    if (g.mode !== 'move') { h.vx = 0; h.vy = 0; }
  }

  baseline(gr, h, ps, mode, sig) {
    gr.sig = sig; gr.mode = mode;
    if (mode === 'move') { const p = ps[0]; gr.ox = h.x - p.x; gr.oy = h.y - p.y; gr.roll = p.roll; gr.px = h.x; gr.py = h.y; }
    else if (mode === 'spin') { const p = ps[0]; gr.lx = p.x; gr.ly = p.y; }
    else if (ps.length >= 2) {
      const [a, b] = ps, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      gr.d0 = Math.max(10, Math.hypot(a.x - b.x, a.y - b.y)); gr.r0 = h.tr; gr.ang = Math.atan2(b.y - a.y, b.x - a.x);
      gr.ox = h.x - mx; gr.oy = h.y - my; gr.scale0 = gr.d0;
    }
    h.tx = h.x; h.ty = h.y; h.tr = h.r;
  }

  applyGrab(gr, h, ps, mode, dt) {
    const f = 1 - Math.exp(-CFG.follow * dt);
    if (mode === 'move') {
      const p = ps[0];
      h.tx = p.x + gr.ox; h.ty = p.y + gr.oy;
      const px = h.x, py = h.y;
      h.x += (h.tx - h.x) * f; h.y += (h.ty - h.y) * f;
      const m = h.r * 0.6; h.x = clamp(h.x, m, this.W - m); h.y = clamp(h.y, m, this.H - m);
      const ivx = (h.x - px) / Math.max(dt, 1e-3), ivy = (h.y - py) / Math.max(dt, 1e-3);
      h.vx += (ivx - h.vx) * 0.35; h.vy += (ivy - h.vy) * 0.35;        // smoothed velocity, becomes the fling on release
      const dr = wrap(p.roll - gr.roll); gr.roll = p.roll;
      if (dr) h.q = qNorm(qMul(qFromRotVec(0, 0, -dr * 0.9), h.q));     // clockwise on screen = negative about +z
    } else if (mode === 'spin') {
      const p = ps[0], dx = p.x - gr.lx, dy = p.y - gr.ly; gr.lx = p.x; gr.ly = p.y;
      const k = CFG.spinGain / h.r, rx = dy * k, ry = dx * k;
      h.q = qNorm(qMul(qFromRotVec(rx, ry, 0), h.q));
      const inv = 1 / Math.max(dt, 1e-3), m = 0.3;                      // angular velocity for the inertia after release
      h.w = { x: h.w.x + (rx * inv - h.w.x) * m, y: h.w.y + (ry * inv - h.w.y) * m, z: 0 };
      h.vx = 0; h.vy = 0;
    } else {
      const [a, b] = ps, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, d = Math.hypot(a.x - b.x, a.y - b.y);
      h.tr = clamp(gr.r0 * d / gr.d0, CFG.rMin * this.H, CFG.rMax * this.H);
      h.r += (h.tr - h.r) * f;
      h.x += (mx + gr.ox - h.x) * f; h.y += (my + gr.oy - h.y) * f;
      const ang = Math.atan2(b.y - a.y, b.x - a.x), da = wrap(ang - gr.ang); gr.ang = ang;
      if (da) h.q = qNorm(qMul(qFromRotVec(0, 0, -da), h.q));
      h.vx = h.vy = 0;
    }
  }
}
