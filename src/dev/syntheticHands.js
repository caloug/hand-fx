// Synthetic 21-landmark hands. Used by the unit tests and by the ?mock=... test mode,
// so gesture logic and effects can be exercised without a camera.
// Hand-local frame: x to the side (thumb side +), y along the fingers, z toward the camera (negative = closer).

const SEG = { index: [0.04, 0.025, 0.022], middle: [0.045, 0.028, 0.024], ring: [0.042, 0.026, 0.023], pinky: [0.032, 0.02, 0.02] };
const MCP = { index: [0.032, 0.095], middle: [0.008, 0.1], ring: [-0.016, 0.095], pinky: [-0.038, 0.082] };
const IDS = { index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20] };
const THUMB_SEG = [0.04, 0.032, 0.028];
const THUMB_CMC = [0.02, 0.015, 0];

function fingerPoints(name, curl, spreadDeg = 0) {
  const [x0, y0] = MCP[name];
  const L = SEG[name];
  const bends = [curl * 1.35, curl * 1.7, curl * 1.2];
  const sp = (spreadDeg * Math.PI) / 180;
  const bx = Math.sin(sp), by = Math.cos(sp);
  const pts = [[x0, y0, 0]];
  let theta = 0, x = x0, y = y0, z = 0;
  for (let i = 0; i < 3; i++) {
    theta += bends[i];
    x += bx * Math.cos(theta) * L[i];
    y += by * Math.cos(theta) * L[i];
    z += -Math.sin(theta) * L[i];
    pts.push([x, y, z]);
  }
  return pts;
}

// thumb: 'out' | 'up' | 'tuck' | 'rest' | {to:[x,y,z]} (tip placed on a target, e.g. pinching)
function thumbPoints(mode) {
  const p = [THUMB_CMC.slice()];
  const add = (angDeg, len, zz = 0) => {
    const a = (angDeg * Math.PI) / 180;
    const q = p[p.length - 1];
    p.push([q[0] + Math.sin(a) * len, q[1] + Math.cos(a) * len, q[2] + zz]);
  };
  if (mode === 'out') { add(50, THUMB_SEG[0]); add(50, THUMB_SEG[1]); add(50, THUMB_SEG[2]); }
  else if (mode === 'side') { add(88, THUMB_SEG[0]); add(88, THUMB_SEG[1]); add(88, THUMB_SEG[2]); }
  else if (mode === 'up') { add(70, THUMB_SEG[0]); add(30, THUMB_SEG[1]); add(0, THUMB_SEG[2]); }
  else if (mode === 'rest') { add(30, THUMB_SEG[0], -0.01); add(20, THUMB_SEG[1], -0.012); add(10, THUMB_SEG[2], -0.01); }
  else if (mode === 'tuck') { add(-20, THUMB_SEG[0], -0.015); add(-70, THUMB_SEG[1], -0.012); add(-80, THUMB_SEG[2], -0.008); }
  else if (mode && mode.to) {
    const [tx, ty, tz] = mode.to;
    const base = p[0];
    const mcp = [base[0] + 0.022, base[1] + 0.03, -0.008];
    const ip = [(mcp[0] + tx) / 2 + 0.004, (mcp[1] + ty) / 2 - 0.004, (mcp[2] + tz) / 2];
    p.push(mcp, ip, [tx, ty, tz]);
  }
  return p;
}

// pose: { thumb, index, middle, ring, pinky (curl 0..1), spread: {index, middle, ring, pinky} deg }
export function buildLocal(pose) {
  const P = new Array(21);
  P[0] = [0, 0, 0];
  const fingers = {};
  for (const n of ['index', 'middle', 'ring', 'pinky']) fingers[n] = fingerPoints(n, pose[n] ?? 0, pose.spread?.[n] ?? 0);
  let thumb = pose.thumb ?? 'rest';
  if (thumb === 'pinch') {
    const tip = fingers.index[3];
    thumb = { to: [tip[0] + 0.004, tip[1] - 0.002, tip[2]] };
  }
  const t = thumbPoints(thumb);
  for (let i = 0; i < 4; i++) P[1 + i] = t[i];
  for (const [n, ids] of Object.entries(IDS)) ids.forEach((id, k) => (P[id] = fingers[n][k]));
  return P;
}

// Place a local hand into the scene.
// opts: { cx, cy (pixels), size (pixels per meter), rot (degrees, 0 = fingers up), videoW, videoH }
export function placeHand(pose, opts) {
  const { cx, cy, size = 1500, rot = 0, pitch = 0, videoW = 1280, videoH = 720, depthJitter = 0 } = opts; // pitch: degrees, 90 lays the hand flat (palm plane horizontal, fingers pointing away)
  const local = buildLocal(pose);
  const r = (rot * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const world = [], landmarks = [];
  const pc = Math.cos((pitch * Math.PI) / 180), ps = Math.sin((pitch * Math.PI) / 180);
  for (const [X, Y0, Z0] of local) {
    const Y = Y0 * pc - Z0 * ps, Z = Y0 * ps + Z0 * pc;
    const rx = X * c + Y * s; // positive rot turns fingers clockwise on screen
    const ry = -X * s + Y * c;
    world.push({ x: rx, y: -ry, z: Z });
    const px = cx + rx * size, py = cy - ry * size;
    landmarks.push({ x: px / videoW, y: py / videoH, z: (Z * size) / videoW + depthJitter });
  }
  return { landmarks, worldLandmarks: world };
}

export const POSES = {
  open_palm: { thumb: 'out', index: 0, middle: 0, ring: 0, pinky: 0, spread: { index: 6, middle: 2, ring: -2, pinky: -8 } },
  fist: { thumb: 'tuck', index: 1, middle: 1, ring: 1, pinky: 1 },
  point: { thumb: 'tuck', index: 0, middle: 1, ring: 1, pinky: 1 },
  peace: { thumb: 'tuck', index: 0, middle: 0, ring: 1, pinky: 1, spread: { index: 12, middle: -8 } },
  rock: { thumb: 'tuck', index: 0, middle: 1, ring: 1, pinky: 0, spread: { index: 6, pinky: -8 } },
  thumb_up: { thumb: 'up', index: 1, middle: 1, ring: 1, pinky: 1 },
  l_shape: { thumb: 'side', index: 0, middle: 1, ring: 1, pinky: 1 },
  ok_sign: { thumb: 'pinch', index: 0.45, middle: 0, ring: 0, pinky: 0 },
  open_palm_thumb_tucked: { thumb: 'tuck', index: 0, middle: 0, ring: 0, pinky: 0 },
  half_curled: { thumb: 'rest', index: 0.5, middle: 0.5, ring: 0.5, pinky: 0.5 },
  pinch: { thumb: 'pinch', index: 0.45, middle: 0.2, ring: 0.2, pinky: 0.2 },
  pinch_fist_like: { thumb: 'tuck', index: 0.9, middle: 1, ring: 1, pinky: 1 },
};
