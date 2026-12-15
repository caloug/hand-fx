// Pooled additive sparkles. No allocation per frame.
const MAX = 700;

export class Particles {
  constructor() {
    this.p = Array.from({ length: MAX }, () => ({ on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, hue: 0, size: 4 }));
    this.i = 0;
    this.sprite = makeSprite();
  }
  emit(x, y, n, speed = 160, hue = 280) {
    for (let k = 0; k < n; k++) {
      const q = this.p[this.i = (this.i + 1) % MAX];
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random());
      q.on = true; q.x = x; q.y = y;
      q.vx = Math.cos(a) * s; q.vy = Math.sin(a) * s;
      q.life = q.max = 0.5 + Math.random() * 0.7;
      q.hue = hue + (Math.random() - 0.5) * 60;
      q.size = 10 + Math.random() * 18;
    }
  }
  update(dt) {
    for (const q of this.p) {
      if (!q.on) continue;
      q.life -= dt;
      if (q.life <= 0) { q.on = false; continue; }
      q.x += q.vx * dt; q.y += q.vy * dt;
      q.vx *= 0.96; q.vy = q.vy * 0.96 + 40 * dt;
    }
  }
  draw(ctx) {
    ctx.globalCompositeOperation = "lighter";
    for (const q of this.p) {
      if (!q.on) continue;
      const t = q.life / q.max;
      ctx.globalAlpha = t;
      const s = q.size * (0.4 + t);
      ctx.drawImage(this.sprite, q.x - s / 2, q.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";
  }
}

// One cached glow sprite instead of per-particle shadowBlur.
function makeSprite() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.25, "rgba(190,150,255,0.8)");
  grad.addColorStop(1, "rgba(120,60,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return c;
}
