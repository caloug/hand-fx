// One Euro filter (Casiez et al.): heavy smoothing when slow, light when fast.
const alpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff) / dt);

export class OneEuro {
  constructor(minCutoff = 1.0, beta = 0.02, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.x = null;
    this.dx = 0;
  }
  filter(value, dt) {
    if (this.x === null) { this.x = value; return value; }
    dt = Math.max(dt, 1e-3);
    const rawDx = (value - this.x) / dt;
    this.dx += alpha(this.dCutoff, dt) * (rawDx - this.dx);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    this.x += alpha(cutoff, dt) * (value - this.x);
    return this.x;
  }
}

// Smooths all 21 landmarks (x, y) of one hand in normalized space.
export class HandSmoother {
  constructor() {
    this.fx = Array.from({ length: 21 }, () => new OneEuro());
    this.fy = Array.from({ length: 21 }, () => new OneEuro());
  }
  apply(landmarks, dt) {
    return landmarks.map((p, i) => ({
      x: this.fx[i].filter(p.x, dt),
      y: this.fy[i].filter(p.y, dt),
    }));
  }
}
