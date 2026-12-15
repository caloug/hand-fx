// All inputs are 21 points in canvas pixels (already mirrored + smoothed).
const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export const TIPS = [4, 8, 12, 16, 20];

export function handScale(p) { return d(p[0], p[9]) || 1; }

export function palmCenter(p) {
  const ids = [0, 5, 9, 13, 17];
  return {
    x: ids.reduce((s, i) => s + p[i].x, 0) / ids.length,
    y: ids.reduce((s, i) => s + p[i].y, 0) / ids.length,
  };
}

// Finger extended if its tip is farther from the wrist than its PIP joint.
export function fingers(p) {
  const f = (tip, pip) => d(p[0], p[tip]) > d(p[0], p[pip]) * 1.05;
  return { index: f(8, 6), middle: f(12, 10), ring: f(16, 14), pinky: f(20, 18) };
}

export function isFist(p) {
  const f = fingers(p);
  return !f.index && !f.middle && !f.ring && !f.pinky;
}

export function isOpenPalm(p) {
  const f = fingers(p);
  return f.index && f.middle && f.ring && f.pinky;
}

// Pinch with hysteresis: enter below 0.3, leave above 0.45 (relative to hand size).
export class PinchState {
  constructor() { this.down = false; }
  update(p) {
    const r = d(p[4], p[8]) / handScale(p);
    const was = this.down;
    if (!this.down && r < 0.3) this.down = true;
    else if (this.down && r > 0.45) this.down = false;
    return {
      down: this.down,
      started: this.down && !was,
      released: !this.down && was,
      point: { x: (p[4].x + p[8].x) / 2, y: (p[4].y + p[8].y) / 2 },
    };
  }
}
