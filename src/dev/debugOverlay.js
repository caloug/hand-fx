// Development-only realism overlays. Off unless the page is opened with ?debug=realism (or a comma list of
// axes, tips, vel, mask, layers). Never drawn while recording and never part of the normal UI.
const ALL = ['axes', 'tips', 'vel', 'mask', 'layers'];

export function debugFlags(params) {
  const v = params.get('debug');
  if (!v) return null;
  if (v === 'realism' || v === '1' || v === 'all') return new Set(ALL);
  const set = new Set(v.split(',').filter((x) => ALL.includes(x)));
  return set.size ? set : null;
}

export function drawRealismDebug(ctx, frame, flags, info) {
  ctx.save();
  ctx.lineCap = 'round'; ctx.font = '12px ui-monospace, monospace';
  for (const h of frame.hands) {
    const f = h.frame, o = f.origin, L = f.unit;
    if (flags.has('axes')) {
      const ax = [['x', f.attach(0.9, 0, 0), '#ff5c5c'], ['up', f.attach(0, 0.9, 0), '#5cff7a'], ['normal', f.attach(0, 0, 0.9), '#5cb4ff']];
      for (const [name, p, col] of ax) {
        ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(p.x, p.y); ctx.stroke();
        ctx.fillText(name, p.x + 4, p.y - 4);
      }
      ctx.fillStyle = '#fff'; ctx.fillText(`roll ${(f.roll * 57.3).toFixed(0)}  tilt ${(f.tilt * 57.3).toFixed(0)}  unit ${L.toFixed(0)}px`, o.x + 10, o.y + L * 0.9);
    }
    if (flags.has('tips')) {
      ctx.strokeStyle = '#ffd24a'; ctx.fillStyle = '#ffd24a'; ctx.lineWidth = 2;
      for (const fg of f.fingers) {
        ctx.beginPath(); ctx.arc(fg.tip.x, fg.tip.y, 5, 0, 6.3); ctx.fill();
        ctx.beginPath(); ctx.moveTo(fg.tip.x, fg.tip.y); ctx.lineTo(fg.tip.x + fg.dir.x * L * 0.5, fg.tip.y + fg.dir.y * L * 0.5); ctx.stroke();
      }
    }
    if (flags.has('vel')) {
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(o.x, o.y); ctx.lineTo(o.x + h.vel.x * 0.25, o.y + h.vel.y * 0.25); ctx.stroke();
    }
  }
  if (flags.has('layers')) {
    ctx.fillStyle = '#fff'; let y = 24;
    for (const l of info.layers) { ctx.fillText(l, 12, y); y += 16; }
  }
  ctx.restore();
}
