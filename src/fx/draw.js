// Shared drawing helpers for effects. All draw in canvas pixels; callers choose the composite mode.
import { hsl, mulberry32, TAU } from '../util.js';
import { sprite } from './particles.js';

export function glow(ctx, x, y, r, hue, alpha = 1) {
  ctx.globalAlpha = alpha;
  ctx.drawImage(sprite('glow', hue), x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

// Jagged bolt between two points. Returns a point list; seeded so it stays stable until reseeded.
export function boltPoints(a, b, segs, jitter, seed) {
  const rnd = mulberry32(seed);
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const pts = [{ x: a.x, y: a.y }];
  for (let i = 1; i < segs; i++) {
    const t = i / segs;
    const env = Math.sin(t * Math.PI); // taper at both ends
    const off = (rnd() - 0.5) * 2 * jitter * env;
    pts.push({ x: a.x + dx * t + nx * off, y: a.y + dy * t + ny * off });
  }
  pts.push({ x: b.x, y: b.y });
  return pts;
}

export function strokePath(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.stroke();
}

// Layered neon stroke: wide faint halo, mid body, thin white core (additive).
export function neonStroke(ctx, pts, width, hue, alpha = 1) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.strokeStyle = hsl(hue, 100, 55, 0.18 * alpha); ctx.lineWidth = width * 3.2; strokePath(ctx, pts);
  ctx.strokeStyle = hsl(hue, 100, 62, 0.55 * alpha); ctx.lineWidth = width * 1.5; strokePath(ctx, pts);
  ctx.strokeStyle = hsl(hue, 60, 94, 0.95 * alpha); ctx.lineWidth = Math.max(1, width * 0.5); strokePath(ctx, pts);
}

export function ring(ctx, x, y, r, width, hue, alpha) {
  ctx.strokeStyle = hsl(hue, 100, 70, alpha); ctx.lineWidth = width;
  ctx.beginPath(); ctx.arc(x, y, Math.max(0.1, r), 0, TAU); ctx.stroke();
}

export function palette(hue, n = 5, spread = 60) {
  return Array.from({ length: n }, (_, i) => (hue + (i / n - 0.5) * spread + 360) % 360);
}
