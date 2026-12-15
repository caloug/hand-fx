export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (x, a, b) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const dist2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const dist3 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0));
export const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
export const easeInCubic = (t) => { t = clamp(t, 0, 1); return t * t * t; };
export const easeOutBack = (t) => { t = clamp(t, 0, 1); const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };

// Small deterministic RNG so animated shapes (lightning) can stay stable between regenerations.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const hsl = (h, s = 100, l = 60, a = 1) => `hsla(${Math.round(h) % 360},${s}%,${l}%,${a})`;

// Ray from p along unit direction d to the edge of a W x H rectangle.
export function rayToEdge(p, d, W, H) {
  let t = Infinity;
  if (d.x > 1e-6) t = Math.min(t, (W - p.x) / d.x); else if (d.x < -1e-6) t = Math.min(t, -p.x / d.x);
  if (d.y > 1e-6) t = Math.min(t, (H - p.y) / d.y); else if (d.y < -1e-6) t = Math.min(t, -p.y / d.y);
  if (!isFinite(t) || t < 0) t = 0;
  return { x: p.x + d.x * t, y: p.y + d.y * t, t };
}

export function norm(v) {
  const l = Math.hypot(v.x, v.y) || 1;
  return { x: v.x / l, y: v.y / l };
}
