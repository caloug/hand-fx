// Run with: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import { placeHand, POSES } from '../src/dev/syntheticHands.js';
import { classifyHand, classifyPair } from '../src/gestures.js';

const W = 1280, H = 720;
const toHand = (r) => ({ img: r.landmarks.map((p) => ({ x: p.x * W, y: p.y * H })), world: r.worldLandmarks });
const make = (pose, o = {}) => toHand(placeHand(pose, { cx: 640, cy: 400, size: 1500, ...o }));

// small seeded noise so the "noisy" tests are repeatable
function rng(seed) { let a = seed; return () => ((a = (a * 1664525 + 1013904223) >>> 0) / 4294967296); }
function noisy(h, r, wNoise = 0.002, iNoise = 2) {
  const g = () => (r() + r() + r() - 1.5) * 1.15;
  return {
    img: h.img.map((p) => ({ x: p.x + g() * iNoise, y: p.y + g() * iNoise })),
    world: h.world.map((p) => ({ x: p.x + g() * wNoise, y: p.y + g() * wNoise, z: p.z + g() * wNoise })),
  };
}

const EXPECT = {
  open_palm: 'open_palm', fist: 'fist', point: 'point', peace: 'peace', rock: 'rock',
  thumb_up: 'thumb_up', l_shape: 'l_shape', pinch: 'pinch', ok_sign: 'pinch',
  open_palm_thumb_tucked: 'open_palm', pinch_fist_like: 'fist',
};

test('every pose is recognised at several rotations and sizes', () => {
  for (const [pose, want] of Object.entries(EXPECT)) {
    for (const rot of [-30, 0, 30]) {
      for (const size of [700, 1500, 3000]) { // hand far from / close to the camera
        const c = classifyHand(make(POSES[pose], { rot, size }));
        assert.equal(c.gesture, want, `${pose} rot=${rot} size=${size} -> ${c.gesture} (${c.confidence.toFixed(2)})`);
      }
    }
  }
});

test('thumbs down is thumb up turned over', () => {
  const c = classifyHand(make(POSES.thumb_up, { rot: 180 }));
  assert.equal(c.gesture, 'thumb_down');
});

test('half-curled fingers are not a confident fist/palm/peace', () => {
  const c = classifyHand(make(POSES.half_curled));
  assert.ok(c.confidence < 0.9 || c.gesture === 'none', `got ${c.gesture} ${c.confidence}`);
});

test('peace sign survives a change of distance (scale invariance)', () => {
  const near = classifyHand(make(POSES.peace, { size: 4000 }));
  const far = classifyHand(make(POSES.peace, { size: 500 }));
  assert.equal(near.gesture, 'peace');
  assert.equal(far.gesture, 'peace');
});

test('a fist is never read as a pinch', () => {
  for (const rot of [-40, 0, 40]) assert.notEqual(classifyHand(make(POSES.fist, { rot })).gesture, 'pinch');
});

test('noisy landmarks keep >= 95% accuracy per pose', () => {
  const r = rng(7);
  for (const [pose, want] of Object.entries(EXPECT)) {
    let ok = 0; const N = 200;
    for (let k = 0; k < N; k++) {
      const h = noisy(make(POSES[pose], { rot: (r() - 0.5) * 50 }), r);
      if (classifyHand(h).gesture === want) ok++;
    }
    assert.ok(ok / N >= 0.95, `${pose}: ${(100 * ok / N).toFixed(0)}% correct`);
  }
});

// ---- two-hand gestures ----
const pair = (poseA, poseB, ax, bx, o = {}) => {
  const a = make(POSES[poseA], { cx: ax, ...o });
  const b = make(POSES[poseB], { cx: bx, ...o });
  return classifyPair(a, b, classifyHand(a), classifyHand(b));
};

test('double thumbs up / down / peace / palm', () => {
  assert.equal(pair('thumb_up', 'thumb_up', 400, 880).gesture, 'double_thumbs_up');
  assert.equal(pair('peace', 'peace', 400, 880).gesture, 'double_peace');
  assert.equal(pair('open_palm', 'open_palm', 400, 880).gesture, 'double_palm');
  const a = make(POSES.thumb_up, { cx: 400, rot: 180 }), b = make(POSES.thumb_up, { cx: 880, rot: 180 });
  assert.equal(classifyPair(a, b, classifyHand(a), classifyHand(b)).gesture, 'double_thumbs_down');
});

test('one thumb up and one fist is not a double gesture', () => {
  assert.equal(pair('thumb_up', 'fist', 400, 880).gesture, 'none');
});

// Heart hands: build two mirrored hands whose thumb tips and index tips meet at the centre line.
test('heart hands: tips meet, index tips above thumb tips', () => {
  const A = toHand(placeHand(POSES.fist, { cx: 560, cy: 420, size: 1500, rot: 0 }));
  const B = toHand(placeHand(POSES.fist, { cx: 720, cy: 420, size: 1500, rot: 0 }));
  const S = Math.hypot(A.img[0].x - A.img[9].x, A.img[0].y - A.img[9].y);
  const set = (h, idx, x, y) => { h.img[idx] = { x, y }; };
  set(A, 4, 640 - 5, 470); set(B, 4, 640 + 5, 470);               // thumbs meet low
  set(A, 8, 640 - 5, 470 - 0.9 * S); set(B, 8, 640 + 5, 470 - 0.9 * S); // index tips meet high
  const c = classifyPair(A, B, classifyHand(A), classifyHand(B));
  assert.equal(c.gesture, 'heart', `got ${c.gesture} ${c.confidence.toFixed(2)}`);
});

test('hands far apart with tips apart is not a heart', () => {
  const A = make(POSES.open_palm, { cx: 300 }), B = make(POSES.open_palm, { cx: 980 });
  assert.notEqual(classifyPair(A, B, classifyHand(A), classifyHand(B)).gesture, 'heart');
});
