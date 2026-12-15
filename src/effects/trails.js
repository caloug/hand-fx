// Glowing fingertip trails: ring buffer of points per (hand, finger).
const LIFE = 0.6; // seconds

export class Trails {
  constructor() { this.lines = new Map(); }
  push(key, x, y, t) {
    let arr = this.lines.get(key);
    if (!arr) this.lines.set(key, arr = []);
    arr.push({ x, y, t });
  }
  draw(ctx, now) {
    ctx.globalCompositeOperation = "lighter";
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const [key, arr] of this.lines) {
      while (arr.length && now - arr[0].t > LIFE) arr.shift();
      if (arr.length < 2) { if (!arr.length) this.lines.delete(key); continue; }
      const hue = (key.charCodeAt(key.length - 1) * 47 + 200) % 360;
      for (let i = 1; i < arr.length; i++) {
        const a = arr[i - 1], b = arr[i];
        const k = 1 - (now - b.t) / LIFE; // 1 = fresh
        // Wide faint pass + thin bright pass instead of shadowBlur.
        ctx.strokeStyle = `hsla(${hue},100%,60%,${0.25 * k})`;
        ctx.lineWidth = 14 * k + 2;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        ctx.strokeStyle = `hsla(${hue},100%,85%,${0.9 * k})`;
        ctx.lineWidth = 4 * k + 1;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = "source-over";
  }
}
