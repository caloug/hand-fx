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

// Midpoint-displacement lightning (krazydad / Tuts+ style). The offset halves every level, an envelope pins both
// ends, and a few shorter branches fork off at about +-30 degrees. Returns { main, branches[] } as point lists.
// Re-roll it with a new seed ~30 times a second and hold it between rolls: tweening looks like a wriggling wire.
export function lightning(a, b, rnd, { sway = 0.16, levels = 5, branches = 3, branchLen = 0.6, spread = 0.52 } = {}) {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const build = (p, q, amp, lv) => {
    let pts = [p, q];
    for (let l = 0; l < lv; l++) {
      const next = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const u = pts[i], v = pts[i + 1], dx = v.x - u.x, dy = v.y - u.y, d = Math.hypot(dx, dy) || 1;
        const off = (rnd() - 0.5) * 2 * amp * Math.pow(0.58, l);
        next.push({ x: (u.x + v.x) / 2 - (dy / d) * off, y: (u.y + v.y) / 2 + (dx / d) * off }, v);
      }
      pts = next;
    }
    return pts;
  };
  const main = build(a, b, len * sway, levels);
  const out = [];
  for (let k = 0; k < branches; k++) {
    const i = 2 + Math.floor(rnd() * (main.length - 6));
    const s = main[i], e = main[Math.min(main.length - 1, i + 2)];
    const ang = Math.atan2(e.y - s.y, e.x - s.x) + (rnd() < 0.5 ? -1 : 1) * spread * (0.6 + rnd() * 0.6);
    const bl = len * branchLen * (0.2 + rnd() * 0.3);
    out.push(build(s, { x: s.x + Math.cos(ang) * bl, y: s.y + Math.sin(ang) * bl }, bl * sway * 1.4, Math.max(2, levels - 2)));
  }
  return { main, branches: out };
}

// Draws a lightning() result: branches thinner and dimmer, the main stroke as a three-layer neon line.
export function drawLightning(ctx, bolt, width, hue, alpha = 1) {
  for (const br of bolt.branches) neonStroke(ctx, br, width * 0.5, hue, alpha * 0.7);
  neonStroke(ctx, bolt.main, width, hue, alpha);
}

// Seamless tileable-ish plasma texture, generated once: layered value noise, white-hot in the middle.
// Drawn rotated at different speeds and additively it reads as a roiling energy surface without any per-frame noise maths.
const _plasmaBase = new Map(), _plasmaTint = new Map();
export function plasmaTexture(size = 128) {
  if (_plasmaBase.has(size)) return _plasmaBase.get(size);
  const c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'), img = x.createImageData(size, size), rnd = mulberry32(90210);
  const G = 8, grid = Array.from({ length: G * G }, () => rnd());
  const at = (i, j) => grid[((j % G) + G) % G * G + (((i % G) + G) % G)];
  const noise = (u, v) => {
    const i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, su = fu * fu * (3 - 2 * fu), sv = fv * fv * (3 - 2 * fv);
    return at(i, j) * (1 - su) * (1 - sv) + at(i + 1, j) * su * (1 - sv) + at(i, j + 1) * (1 - su) * sv + at(i + 1, j + 1) * su * sv;
  };
  for (let py = 0; py < size; py++) for (let px = 0; px < size; px++) {
    const u = (px / size) * G, v = (py / size) * G;
    let n = 0, amp = 0.5, f = 1;
    for (let o = 0; o < 3; o++) { n += amp * noise(u * f, v * f); amp /= 2; f *= 2; }
    const r = Math.hypot(px / size - 0.5, py / size - 0.5) * 2, fall = Math.max(0, 1 - r * r);
    const w = Math.pow(Math.max(0, 1 - Math.abs(n - 0.5) * 3.2), 2.2) * fall; // bright veins where noise crosses 0.5
    const i = (py * size + px) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = Math.min(255, w * 255);
  }
  x.putImageData(img, 0, 0); _plasmaBase.set(size, c); return c;
}
// The same texture coloured to a hue (cached per 12 degrees): a pale tint, so additive layers still go white-hot where they stack.
export function plasmaTinted(hue, size = 128) {
  const key = Math.round((((hue % 360) + 360) % 360) / 12) * 12 + ':' + size;
  let c = _plasmaTint.get(key); if (c) return c;
  c = document.createElement('canvas'); c.width = c.height = size;
  const x = c.getContext('2d'); x.drawImage(plasmaTexture(size), 0, 0);
  x.globalCompositeOperation = 'source-in'; x.fillStyle = hsl(hue, 100, 72); x.fillRect(0, 0, size, size);
  _plasmaTint.set(key, c); return c;
}
