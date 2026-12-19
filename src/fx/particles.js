// One pooled particle system shared by all effects: no allocation per frame, hard cap, oldest recycled.
import { TAU } from '../util.js';

export const K = { GLOW: 0, SPARK: 1, CONFETTI: 2, HEART: 3, STAR: 4, SHARD: 5, RAIN: 6 };
const ADDITIVE = new Set([K.GLOW, K.SPARK, K.STAR, K.SHARD]);

const spriteCache = new Map();
function makeSprite(kind, hue) {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  if (kind === 'glow') {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'hsla(0,0%,100%,1)');
    grad.addColorStop(0.18, `hsla(${hue},100%,82%,0.95)`);
    grad.addColorStop(0.5, `hsla(${hue},100%,58%,0.35)`);
    grad.addColorStop(1, `hsla(${hue},100%,50%,0)`);
    g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  } else { // 4-point star
    g.translate(32, 32);
    const grad = g.createRadialGradient(0, 0, 0, 0, 0, 30);
    grad.addColorStop(0, 'hsla(0,0%,100%,1)');
    grad.addColorStop(0.3, `hsla(${hue},100%,80%,0.9)`);
    grad.addColorStop(1, `hsla(${hue},100%,60%,0)`);
    g.fillStyle = grad;
    g.beginPath();
    for (let i = 0; i < 8; i++) { const r = i % 2 ? 4 : 30; const a = (i * Math.PI) / 4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fill();
  }
  return c;
}
export function sprite(kind, hue) {
  const key = kind + Math.round((((hue % 360) + 360) % 360) / 8);
  let s = spriteCache.get(key);
  if (!s) { s = makeSprite(kind, Math.round(hue / 8) * 8); spriteCache.set(key, s); }
  return s;
}

export function heartPath(ctx, x, y, s) {
  // s = half-width. Classic two-lobe heart.
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.95);
  ctx.bezierCurveTo(x - s * 1.25, y + s * 0.2, x - s * 1.1, y - s * 0.85, x, y - s * 0.38);
  ctx.bezierCurveTo(x + s * 1.1, y - s * 0.85, x + s * 1.25, y + s * 0.2, x, y + s * 0.95);
  ctx.closePath();
}

// Physics helpers. All take an optional rng (default Math.random) so tests can seed them.
// jit(v, 0.3): v scaled by a random factor in [0.7, 1.3]. gauss(): standard normal (Box-Muller). spread(sd): gauss * sd.
export function jit(v, amount = 0.3, rng = Math.random) { return v * (1 + (rng() * 2 - 1) * amount); }
export function gauss(rng = Math.random) {
  let a = rng(); if (a < 1e-9) a = 1e-9;
  return Math.sqrt(-2 * Math.log(a)) * Math.cos(6.283185307179586 * rng());
}
export function spread(sd = 1, rng = Math.random) { return gauss(rng) * sd; }

function blank() {
  return { windK: 0, buoy: 0, on: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, ax: 0, ay: 0, drag: 0, life: 0, max: 1, size: 8, grow: 0, rot: 0, vrot: 0, hue: 0, alpha: 1, col: '#fff', tw: 0, fade: 1, trail: 0 };
}

export class ParticlePool {
  constructor(size = 3000) {
    this.p = Array.from({ length: size }, blank);
    this.i = 0;
    this.limit = size;
    this.alive = 0;
    this.wind = { x: 0, y: 0 };   // shared air velocity (px/s); engine sets it from smoothed hand motion. Only particles with windK feel it.
  }

  // Optional physics fields on spawn(o), all backwards compatible:
  //   from: {x,y} emitter velocity (px/s) + inherit: fraction of it added to vx/vy
  //   buoy: upward acceleration (px/s^2); windK: how strongly the shared wind pushes it (accel = wind * windK)
  //   jl / jd: +-fraction random variation applied to life / drag at spawn
  spawn(o) {
    const q = this.p[this.i];
    this.i = (this.i + 1) % this.limit;
    q.on = true;
    q.kind = o.kind ?? K.GLOW;
    q.x = o.x; q.y = o.y;
    q.vx = o.vx ?? 0; q.vy = o.vy ?? 0;
    q.ax = o.ax ?? 0; q.ay = o.ay ?? 0;
    q.drag = o.drag ?? 0;
    if (o.inherit && o.from) { q.vx += o.from.x * o.inherit; q.vy += o.from.y * o.inherit; }
    q.buoy = o.buoy ?? 0; q.windK = o.windK ?? 0;
    if (o.jd && q.drag) q.drag = jit(q.drag, o.jd);
    q.life = q.max = o.jl ? jit(o.life ?? 1, o.jl) : (o.life ?? 1);
    q.size = o.size ?? 10;
    q.grow = o.grow ?? 0;         // size multiplier reached at end of life (0 = keep size)
    q.rot = o.rot ?? 0; q.vrot = o.vrot ?? 0;
    q.hue = o.hue ?? 0;
    q.alpha = o.alpha ?? 1;
    q.col = o.col ?? '#fff';
    q.tw = o.tw ?? 0;
    q.fade = o.fade ?? 1;         // alpha curve exponent
    q.trail = o.trail ?? 0;       // spark trail length factor
    return q;
  }

  clear() { for (const q of this.p) q.on = false; this.alive = 0; }

  update(dt) {
    let alive = 0; const wind = this.wind;
    for (const q of this.p) {
      if (!q.on) continue;
      q.life -= dt;
      if (q.life <= 0) { q.on = false; continue; }
      alive++;
      q.vx += q.ax * dt; q.vy += q.ay * dt;
      if (q.buoy) q.vy -= q.buoy * dt;
      if (q.windK) { q.vx += wind.x * q.windK * dt; q.vy += wind.y * q.windK * dt; }
      if (q.drag) { const d = Math.max(0, 1 - q.drag * dt); q.vx *= d; q.vy *= d; }
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.rot += q.vrot * dt;
      q.tw += dt * 9;
    }
    this.alive = alive;
  }

  // Draw non-additive particles (confetti, hearts, rain) then additive glows.
  draw(ctx) {
    ctx.globalCompositeOperation = 'source-over';
    for (const q of this.p) {
      if (!q.on || ADDITIVE.has(q.kind)) continue;
      const t = q.life / q.max;
      ctx.globalAlpha = q.alpha * Math.min(1, Math.pow(t, q.fade) * 3);
      if (q.kind === K.CONFETTI) {
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
        ctx.scale(1, Math.cos(q.tw));
        ctx.fillStyle = q.col; ctx.fillRect(-q.size, -q.size * 0.55, q.size * 2, q.size * 1.1);
        ctx.restore();
      } else if (q.kind === K.HEART) {
        const s = q.size * (1 + (q.grow ? (q.grow - 1) * (1 - t) : 0));
        ctx.fillStyle = q.col; heartPath(ctx, q.x, q.y, s); ctx.fill();
      } else if (q.kind === K.RAIN) {
        ctx.strokeStyle = q.col; ctx.lineWidth = q.size;
        const l = 0.022;
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * l, q.y - q.vy * l); ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const q of this.p) {
      if (!q.on || !ADDITIVE.has(q.kind)) continue;
      const t = q.life / q.max;
      const a = q.alpha * Math.pow(t, q.fade);
      if (a <= 0.01) continue;
      ctx.globalAlpha = Math.min(1, a);
      const s = q.size * (q.grow ? 1 + (q.grow - 1) * (1 - t) : 1);
      if (q.kind === K.GLOW) {
        ctx.drawImage(sprite('glow', q.hue), q.x - s, q.y - s, s * 2, s * 2);
      } else if (q.kind === K.STAR) {
        const tw = 0.6 + 0.4 * Math.sin(q.tw);
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
        ctx.drawImage(sprite('star', q.hue), -s * tw, -s * tw, s * 2 * tw, s * 2 * tw);
        ctx.restore();
      } else if (q.kind === K.SPARK) {
        const l = q.trail || 0.05;
        ctx.strokeStyle = q.col; ctx.lineWidth = Math.max(1, s * 0.25); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - q.vx * l, q.y - q.vy * l); ctx.stroke();
        ctx.drawImage(sprite('glow', q.hue), q.x - s * 0.7, q.y - s * 0.7, s * 1.4, s * 1.4);
      } else if (q.kind === K.SHARD) {
        ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.rot);
        ctx.fillStyle = q.col;
        ctx.beginPath(); ctx.moveTo(0, -s); ctx.lineTo(s * 0.35, 0); ctx.lineTo(0, s); ctx.lineTo(-s * 0.35, 0); ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}

export { TAU };

// Build every hue sprite once up front so no effect hitches the first time it uses a new colour.
export function prewarmSprites() { for (let h = 0; h < 360; h += 8) { sprite('glow', h); sprite('star', h); } }
