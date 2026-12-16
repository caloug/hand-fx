// Local coordinate frame for a tracked hand, so effects can attach to the hand instead of to a screen point.
//
// Inputs are what the HandPipeline already has: the 21 smoothed image landmarks in canvas pixels, and the 21
// smoothed world landmarks (metres, origin at the hand's geometric centre, MediaPipe axes: x right, y down,
// z toward the scene, so a smaller z is closer to the camera). World landmarks give the hand's local geometry
// and orientation only. They are NOT a calibrated camera-space position: the on-screen position always comes
// from the image landmarks.
//
// Frame axes, all in "viewer space" (x right on the canvas, y down, z toward the viewer):
//   up     wrist -> middle-finger knuckle (toward the fingers)
//   x      pinky knuckle -> index knuckle (toward the thumb side)
//   n      palm surface normal, always oriented toward the viewer, so +n is "in front of the visible surface"
// Units: 1 = palm length (wrist to middle knuckle), measured in pixels from the image landmarks.
import { clamp } from './util.js';

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const mul = (a, k) => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const len = (a) => Math.hypot(a.x, a.y, a.z);
const unit = (a, fb = { x: 0, y: -1, z: 0 }) => { const l = len(a); return l < 1e-9 ? fb : mul(a, 1 / l); };

export const FINGERS = [
  { name: 'thumb', ids: [1, 2, 3, 4] }, { name: 'index', ids: [5, 6, 7, 8] }, { name: 'middle', ids: [9, 10, 11, 12] },
  { name: 'ring', ids: [13, 14, 15, 16] }, { name: 'pinky', ids: [17, 18, 19, 20] },
];
const PALM_IDS = [0, 5, 9, 13, 17];
const CAMERA_DISTANCE = 4; // palm lengths: gives a gentle weak-perspective scale for points in front of / behind the palm

// img: 21 canvas-pixel points. world: 21 metre points or null. sgn: -1 when the canvas is mirrored (world x flips with it).
export function computeHandFrame(img, world, sgn = 1) {
  const P = world
    ? (i) => ({ x: world[i].x * sgn, y: world[i].y, z: -world[i].z })
    : (i) => ({ x: img[i].x, y: img[i].y, z: 0 });
  const up = unit(sub(P(9), P(0)));
  let xr = sub(P(5), P(17));
  xr = sub(xr, mul(up, dot(xr, up)));
  const x = unit(xr, { x: -up.y, y: up.x, z: 0 });
  let n = unit(cross(x, up), { x: 0, y: 0, z: 1 });
  const awayRaw = n.z < 0;               // raw normal pointed away from the viewer. Which side that is (palm or back) depends on handedness: not resolved here.
  if (awayRaw) n = mul(n, -1);

  let ox = 0, oy = 0;
  for (const i of PALM_IDS) { ox += img[i].x; oy += img[i].y; }
  const o = { x: ox / PALM_IDS.length, y: oy / PALM_IDS.length };

  // The 2D wrist->knuckle distance is foreshortened when the hand tilts; undo that to get the true palm length in pixels.
  const L2 = Math.hypot(img[9].x - img[0].x, img[9].y - img[0].y) || 1;
  // A hand laid flat with the fingers pointing along the view axis has almost no visible length: fall back on its width.
  const pw = Math.hypot(img[5].x - img[17].x, img[5].y - img[17].y);
  const L = Math.max(L2 / Math.max(0.4, Math.hypot(up.x, up.y)), 1.12 * pw);

  const attach = (lx = 0, ly = 0, lz = 0) => {
    const vx = lx * x.x + ly * up.x + lz * n.x, vy = lx * x.y + ly * up.y + lz * n.y, vz = lx * x.z + ly * up.z + lz * n.z;
    const s = clamp(CAMERA_DISTANCE / (CAMERA_DISTANCE - vz), 0.6, 1.6);
    return { x: o.x + vx * L * s, y: o.y + vy * L * s, depth: vz, scale: s };
  };
  // Direction (canvas 2D, unit) of a local axis vector, for aiming things along the finger / palm.
  const dir2 = (v) => { const l = Math.hypot(v.x, v.y) || 1; return { x: v.x / l, y: v.y / l }; };

  const fingers = FINGERS.map((f) => {
    const tip = img[f.ids[3]], prev = img[f.ids[2]], base = img[f.ids[0]];
    const d = { x: tip.x - prev.x, y: tip.y - prev.y }, dl = Math.hypot(d.x, d.y) || 1;
    return { name: f.name, base, tip, dir: { x: d.x / dl, y: d.y / dl } };
  });

  return {
    origin: o, up, x, n, unit: L,
    roll: Math.atan2(up.x, -up.y),                       // radians, 0 = fingers up, positive = clockwise on screen
    faceOn: n.z,                                          // 1 = palm plane facing the camera, 0 = edge-on
    tilt: Math.acos(clamp(n.z, 0, 1)),                    // radians away from facing the camera
    awayRaw,
    palmWidth: Math.hypot(img[5].x - img[17].x, img[5].y - img[17].y),
    fingers, attach, dir2,
    up2: dir2(up), x2: dir2(x),
  };
}

// Capsules approximating the hand silhouette from landmarks: [{a, b, wa, wb}] (widths in canvas px), plus the palm polygon.
// Finger widths are fractions of the palm length L. They are deliberately a little under the real finger thickness
// (grow < 1): a mask that overshoots the hand would paste background pixels over an effect.
export function handShape(img, L, grow = 0.92) {
  const caps = [];
  for (const f of FINGERS) {
    const ids = f.ids, thumb = f.name === 'thumb';
    const w0 = (thumb ? 0.24 : 0.205) * L * grow, w1 = (thumb ? 0.19 : 0.15) * L * grow;
    for (let j = 0; j < 3; j++) caps.push({ a: img[ids[j]], b: img[ids[j + 1]], wa: w0 + (w1 - w0) * (j / 3), wb: w0 + (w1 - w0) * ((j + 1) / 3) });
  }
  return { caps, palm: [0, 1, 5, 9, 13, 17].map((i) => img[i]), palmStroke: 0.12 * L * grow };
}

export function drawHandShape(ctx, shape) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  shape.palm.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
  ctx.closePath(); ctx.fill();
  ctx.lineWidth = shape.palmStroke; ctx.stroke();
  for (const c of shape.caps) {
    ctx.lineWidth = (c.wa + c.wb) / 2;
    ctx.beginPath(); ctx.moveTo(c.a.x, c.a.y); ctx.lineTo(c.b.x, c.b.y); ctx.stroke();
  }
}
