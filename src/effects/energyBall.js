// Two hands -> a glowing ball between the palms with lightning to each palm.
export function drawEnergyBall(ctx, a, b, time) {
  const dist = Math.hypot(a.x - b.x, a.y - b.y);
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
  const r = Math.min(160, Math.max(20, dist * 0.28)) * (1 + 0.08 * Math.sin(time * 14));

  ctx.globalCompositeOperation = "lighter";
  const g = ctx.createRadialGradient(mx, my, 0, mx, my, r * 1.8);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.3, "rgba(120,200,255,0.7)");
  g.addColorStop(1, "rgba(80,60,255,0)");
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(mx, my, r * 1.8, 0, Math.PI * 2); ctx.fill();

  ctx.strokeStyle = "rgba(190,230,255,0.9)";
  ctx.lineWidth = 2;
  for (const end of [a, b]) {
    ctx.beginPath(); ctx.moveTo(mx, my);
    const steps = 8;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const nx = mx + (end.x - mx) * t + (Math.random() - 0.5) * 26 * Math.sin(t * Math.PI);
      const ny = my + (end.y - my) * t + (Math.random() - 0.5) * 26 * Math.sin(t * Math.PI);
      ctx.lineTo(nx, ny);
    }
    ctx.stroke();
  }
  ctx.globalCompositeOperation = "source-over";
}
