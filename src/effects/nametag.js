import { OneEuro } from "../smooth.js";

// Floating name tag above the biggest detected face.
// Input box is in canvas pixels: { cx, top, w, h } (top-center of the face box).
export class NameTag {
  constructor() {
    this.f = { cx: new OneEuro(1.2, 0.01), top: new OneEuro(1.2, 0.01), w: new OneEuro(0.8, 0.005) };
    this.alpha = 0;
    this.lastSeen = -10;
    this.pos = null;
  }

  update(box, dt, now) {
    if (box) {
      this.pos = {
        cx: this.f.cx.filter(box.cx, dt),
        top: this.f.top.filter(box.top, dt),
        w: this.f.w.filter(box.w, dt),
        h: box.h,
      };
      this.lastSeen = now;
    }
    // Fade in while a face is seen, fade out ~0.4 s after it disappears.
    const target = now - this.lastSeen < 0.4 ? 1 : 0;
    this.alpha += (target - this.alpha) * Math.min(1, dt * 8);
  }

  draw(ctx, text, now) {
    if (!text || !this.pos || this.alpha < 0.02) return;
    const { cx, top, w } = this.pos;
    const size = Math.min(64, Math.max(18, w * 0.2));
    const bob = Math.sin(now * 2.2) * w * 0.03;
    const y = top - w * 0.38 + bob; // centre of the pill, above the head

    ctx.save();
    ctx.globalAlpha = this.alpha;
    ctx.font = `700 ${size}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const padX = size * 0.7, padY = size * 0.45;
    const tw = ctx.measureText(text).width;
    const pw = tw + padX * 2, ph = size + padY * 2;
    const hue = (now * 40) % 360;

    // Little pointer down toward the head.
    ctx.fillStyle = "rgba(15,12,35,0.85)";
    ctx.beginPath();
    ctx.moveTo(cx - size * 0.3, y + ph / 2 - 1);
    ctx.lineTo(cx + size * 0.3, y + ph / 2 - 1);
    ctx.lineTo(cx, y + ph / 2 + size * 0.5);
    ctx.closePath();
    ctx.fill();

    // Pill with neon outline (one shadow only, so it stays cheap).
    ctx.shadowColor = `hsl(${hue},100%,60%)`;
    ctx.shadowBlur = size * 0.6;
    ctx.fillStyle = "rgba(15,12,35,0.85)";
    ctx.strokeStyle = `hsl(${hue},100%,70%)`;
    ctx.lineWidth = Math.max(2, size * 0.08);
    pill(ctx, cx - pw / 2, y - ph / 2, pw, ph);
    ctx.fill();
    ctx.stroke();

    ctx.shadowBlur = 0;
    ctx.fillStyle = "#fff";
    ctx.fillText(text, cx, y + size * 0.04);
    ctx.restore();
  }
}

function pill(ctx, x, y, w, h) {
  const r = h / 2;
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arc(x + w - r, y + r, r, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(x + r, y + h);
  ctx.arc(x + r, y + r, r, Math.PI / 2, Math.PI * 1.5);
  ctx.closePath();
}

// Pick the biggest detection and convert its pixel box into canvas coordinates.
export function faceBoxToCanvas(result, m, videoW) {
  const dets = result && result.detections;
  if (!dets || !dets.length) return null;
  let best = dets[0].boundingBox;
  for (const d of dets) if (d.boundingBox.width > best.width) best = d.boundingBox;
  const scale = m.dw / videoW; // video pixels -> canvas pixels
  const cxNorm = (best.originX + best.width / 2) / videoW;
  const vh = m.dh / scale;
  const pt = m.pt({ x: cxNorm, y: best.originY / vh });
  return { cx: pt.x, top: pt.y, w: best.width * scale, h: best.height * scale };
}
