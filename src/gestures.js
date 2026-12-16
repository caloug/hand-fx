// Gesture classification from one frame of landmarks. No timing or state here (see gestureManager.js).
//
// A hand is { img: [{x,y}]*21 in canvas pixels, world: [{x,y,z}]*21 in meters (MediaPipe worldLandmarks) }.
// Finger shape comes from the world landmarks, so it does not change with distance from the camera or
// with how the hand is rotated. Only up/down for thumbs uses image space.
//
// Every classifier returns a score 0..1. The manager applies activation / release thresholds and dwell times.
import { smooth, dist3, dist2, mid } from './util.js';

export const CFG = {
  fingerStraight: [0.62, 0.9],   // extension ratio mapped to 0..1 (tip chord / path length)
  thumbReach: [1.15, 1.55],      // thumb tip to pinky MCP / palm width
  thumbStraight: [0.7, 0.9],
  pinchRatio: [0.35, 0.7],       // thumb tip to index tip / palm width: <= low is a full pinch
  pinchFromWrist: [0.7, 0.95],   // pinch point must be away from the palm (rejects fists)
  thumbDirection: [0.45, 0.8],   // cos of the angle to vertical
  lAngle: { low: [40, 60], high: [120, 140] },
  flatNormalY: [0.7, 0.88],      // |vertical component| of the palm normal: ~45 deg from horizontal .. ~28 deg
};

export const SINGLE = ['flat_palm', 'open_palm', 'fist', 'pinch', 'point', 'peace', 'rock', 'thumb_up', 'thumb_down', 'l_shape'];
export const PAIR = ['heart', 'double_thumbs_up', 'double_thumbs_down', 'double_peace', 'double_pinch', 'double_palm'];

const FING = { index: [5, 6, 7, 8], middle: [9, 10, 11, 12], ring: [13, 14, 15, 16], pinky: [17, 18, 19, 20] };

function fingerExt(w, ids) {
  const [m, p, d, t] = ids;
  const path = dist3(w[m], w[p]) + dist3(w[p], w[d]) + dist3(w[d], w[t]);
  return smooth(dist3(w[m], w[t]) / path, CFG.fingerStraight[0], CFG.fingerStraight[1]);
}

export function fingerStates(w) {
  const palmW = dist3(w[5], w[17]) || 1e-3;
  const reach = smooth(dist3(w[4], w[17]) / palmW, CFG.thumbReach[0], CFG.thumbReach[1]);
  const straight = smooth(dist3(w[2], w[4]) / (dist3(w[2], w[3]) + dist3(w[3], w[4])), CFG.thumbStraight[0], CFG.thumbStraight[1]);
  return {
    thumb: Math.min(reach, straight),
    index: fingerExt(w, FING.index),
    middle: fingerExt(w, FING.middle),
    ring: fingerExt(w, FING.ring),
    pinky: fingerExt(w, FING.pinky),
  };
}

// How horizontal the palm plane is, 0..1. Uses the world landmarks (camera assumed upright): the palm normal of a flat
// hand points up or down in the image, a hand facing the camera has a normal along the view axis.
export function palmHorizontal(w) {
  const a = vec(w[17], w[5]), b = vec(w[0], w[9]);
  const n = { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x };
  const l = Math.hypot(n.x, n.y, n.z) || 1;
  return Math.abs(n.y) / l;
}

const angleDeg = (a, b) => {
  const d = a.x * b.x + a.y * b.y + a.z * b.z;
  const l = Math.hypot(a.x, a.y, a.z) * Math.hypot(b.x, b.y, b.z) || 1;
  return (Math.acos(Math.max(-1, Math.min(1, d / l))) * 180) / Math.PI;
};
const vec = (a, b) => ({ x: b.x - a.x, y: b.y - a.y, z: (b.z || 0) - (a.z || 0) });

export function classifyHand(hand) {
  const w = hand.world, img = hand.img;
  const e = fingerStates(w);
  const c = { i: 1 - e.index, m: 1 - e.middle, r: 1 - e.ring, p: 1 - e.pinky };
  const curled3 = Math.min(c.m, c.r, c.p);
  const curled4 = Math.min(c.i, curled3);

  const palmW = dist3(w[5], w[17]) || 1e-3;
  const handLen = dist3(w[0], w[9]) || 1e-3;
  const pinchRatio = dist3(w[4], w[8]) / palmW;
  const pp = { x: (w[4].x + w[8].x) / 2, y: (w[4].y + w[8].y) / 2, z: (w[4].z + w[8].z) / 2 };
  const away = smooth(dist3(w[0], pp) / handLen, CFG.pinchFromWrist[0], CFG.pinchFromWrist[1]);

  // thumb direction in image space: +1 = pointing up, -1 = pointing down
  const td = { x: img[4].x - img[2].x, y: img[4].y - img[2].y };
  const tl = Math.hypot(td.x, td.y) || 1;
  const up = -td.y / tl;

  const thumbNotOut = 1 - smooth(e.thumb, 0.6, 0.9);
  const lAng = angleDeg(vec(w[2], w[4]), vec(w[5], w[8]));
  const lShape = smooth(lAng, CFG.lAngle.low[0], CFG.lAngle.low[1]) * (1 - smooth(lAng, CFG.lAngle.high[0], CFG.lAngle.high[1]));

  const flat = smooth(palmHorizontal(w), CFG.flatNormalY[0], CFG.flatNormalY[1]);
  const scores = {
    pinch: (1 - smooth(pinchRatio, CFG.pinchRatio[0], CFG.pinchRatio[1])) * away,
    // An open hand held flat is its own gesture, so it does not also count as an open palm facing the camera.
    open_palm: Math.min(e.index, e.middle, e.ring, e.pinky) * (1 - flat),
    flat_palm: Math.min(e.index, e.middle, e.ring, e.pinky) * flat,
    fist: Math.min(curled4, 1 - smooth(e.thumb, 0.55, 0.9)),
    thumb_up: Math.min(curled4, e.thumb, smooth(up, CFG.thumbDirection[0], CFG.thumbDirection[1])),
    thumb_down: Math.min(curled4, e.thumb, smooth(-up, CFG.thumbDirection[0], CFG.thumbDirection[1])),
    point: Math.min(e.index, curled3, thumbNotOut),
    l_shape: Math.min(e.index, curled3, e.thumb, lShape),
    peace: Math.min(e.index, e.middle, c.r, c.p),
    rock: Math.min(e.index, e.pinky, c.m, c.r),
  };

  // Pinch wins when the thumb and index tips actually touch (it also covers the "OK" sign).
  let best = 'none', conf = 0;
  if (scores.pinch >= 0.6) { best = 'pinch'; conf = scores.pinch; }
  else if (scores.flat_palm >= 0.6) { best = 'flat_palm'; conf = scores.flat_palm; }
  else for (const g of SINGLE) if (scores[g] > conf) { best = g; conf = scores[g]; }
  if (conf < 0.5) best = 'none';
  return { gesture: best, confidence: conf, scores, ext: e, pinchRatio };
}

// Two-hand gestures. a and b are hands (img px) with their classifyHand() results.
export function classifyPair(a, b, ca, cb) {
  const sa = ca.scores, sb = cb.scores;
  const S = (hs(a) + hs(b)) / 2;
  const scores = {
    double_thumbs_up: Math.min(sa.thumb_up, sb.thumb_up),
    double_thumbs_down: Math.min(sa.thumb_down, sb.thumb_down),
    double_peace: Math.min(sa.peace, sb.peace),
    double_pinch: Math.min(sa.pinch, sb.pinch),
    double_palm: Math.min(sa.open_palm, sb.open_palm),
  };

  // Heart hands: thumb tips meet at the bottom, index tips meet at the top.
  const tTips = dist2(a.img[4], b.img[4]) / S;
  const iTips = dist2(a.img[8], b.img[8]) / S;
  const thumbY = (a.img[4].y + b.img[4].y) / 2, indexY = (a.img[8].y + b.img[8].y) / 2;
  const palmGap = dist2(palmCenter(a), palmCenter(b)) / S;
  scores.heart = Math.min(
    1 - smooth(tTips, 0.45, 1.0),
    1 - smooth(iTips, 0.45, 1.0),
    smooth((thumbY - indexY) / S, 0.25, 0.7),
    smooth(palmGap, 0.5, 1.0) * (1 - smooth(palmGap, 3.0, 4.0)),
  );

  let best = 'none', conf = 0;
  for (const g of PAIR) if ((scores[g] || 0) > conf) { best = g; conf = scores[g]; }
  if (conf < 0.5) best = 'none';
  return { gesture: best, confidence: conf, scores };
}

export const hs = (h) => dist2(h.img[0], h.img[9]) || 1;
export function palmCenter(h) {
  const ids = [0, 5, 9, 13, 17];
  let x = 0, y = 0;
  for (const i of ids) { x += h.img[i].x; y += h.img[i].y; }
  return { x: x / ids.length, y: y / ids.length };
}

// Where a gesture "is" on screen, for effects.
export function gesturePoint(gesture, h) {
  const i = h.img;
  switch (gesture) {
    case 'pinch': return mid(i[4], i[8]);
    case 'point': return { x: i[8].x, y: i[8].y };
    case 'l_shape': return mid(i[4], i[8]);
    case 'peace': return mid(i[8], i[12]);
    case 'rock': return palmCenter(h);
    case 'thumb_up': case 'thumb_down': return { x: i[4].x, y: i[4].y };
    default: return palmCenter(h);
  }
}
