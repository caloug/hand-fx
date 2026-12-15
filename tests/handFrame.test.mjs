import test from 'node:test';
import assert from 'node:assert/strict';
import { placeHand, POSES } from '../src/dev/syntheticHands.js';
import { computeHandFrame, handShape } from '../src/handFrame.js';

const W = 1280, H = 720;
const px = (r) => r.landmarks.map((p) => ({ x: p.x * W, y: p.y * H }));
const mk = (pose, o = {}, sgn = 1) => { const r = placeHand(POSES[pose], { cx: 640, cy: 400, size: 1500, ...o }); return computeHandFrame(px(r), r.worldLandmarks, sgn); };
const near = (a, b, e = 0.06) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

test('frame: upright open palm has fingers up, faces the camera, unit is the palm length', () => {
  const f = mk('open_palm');
  near(f.up2.x, 0, 0.1); near(f.up2.y, -1, 0.05);
  assert.ok(f.faceOn > 0.95, `faceOn ${f.faceOn}`);
  near(f.roll, 0, 0.1);
  near(f.unit, 0.1 * 1500, 12); // synthetic middle knuckle is 0.1 m above the wrist
});

test('frame: roll follows wrist rotation and attached points rotate with the hand', () => {
  for (const rot of [30, 90, 180, -60]) {
    const f = mk('open_palm', { rot });
    let d = f.roll - (rot * Math.PI) / 180; d = Math.atan2(Math.sin(d), Math.cos(d));
    near(d, 0, 0.12);
    // a point one palm length along the finger axis lands where the finger direction says it should
    const a = f.attach(0, 1, 0), v = { x: a.x - f.origin.x, y: a.y - f.origin.y };
    const l = Math.hypot(v.x, v.y);
    near(v.x / l, f.up2.x, 0.05); near(v.y / l, f.up2.y, 0.05);
  }
});

test('frame: tilting the palm about its long axis tilts the normal and foreshortens sideways offsets', () => {
  const r0 = placeHand(POSES.open_palm, { cx: 640, cy: 400, size: 1500 });
  const th = (50 * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
  const world = r0.worldLandmarks.map((p) => ({ x: p.x * c + p.z * s, y: p.y, z: -p.x * s + p.z * c }));
  const img = r0.landmarks.map((p, i) => ({ x: 640 + world[i].x * 1500 - (r0.worldLandmarks[0].x * 1500 - 0), y: p.y * H }));
  const f = computeHandFrame(img, world, 1);
  near(f.tilt, th, 0.1);
  assert.ok(f.faceOn < 0.7 && f.faceOn > 0.5);
  // the lateral axis is foreshortened on screen by about cos(tilt)
  const a = f.attach(1, 0, 0); near(Math.hypot(a.x - f.origin.x, a.y - f.origin.y) / f.unit / a.scale, c, 0.08);
  // a point lifted off the palm moves sideways on screen when the palm is tilted, but not when it faces the camera
  const lift = f.attach(0, 0, 1); assert.ok(Math.hypot(lift.x - f.origin.x, lift.y - f.origin.y) > 0.5 * f.unit);
  const ff = mk('open_palm'), flat = ff.attach(0, 0, 1); assert.ok(Math.hypot(flat.x - ff.origin.x, flat.y - ff.origin.y) < 0.2 * ff.unit);
});

test('frame: mirroring the canvas mirrors the frame instead of breaking it', () => {
  const r = placeHand(POSES.open_palm, { cx: 640, cy: 400, size: 1500, rot: 20 });
  const img = px(r).map((p) => ({ x: W - p.x, y: p.y }));
  const f = computeHandFrame(img, r.worldLandmarks, -1);
  assert.ok(f.faceOn > 0.95);
  const g = computeHandFrame(px(r), r.worldLandmarks, 1);
  near(f.roll, -g.roll, 0.1);
});

test('frame: works without world landmarks and when the hand is degenerate', () => {
  const r = placeHand(POSES.open_palm, { cx: 640, cy: 400, size: 1500 });
  const f = computeHandFrame(px(r), null, 1);
  assert.ok(f.faceOn > 0.99 && Number.isFinite(f.attach(0.5, 0.5, 0.5).x));
  const flat = Array.from({ length: 21 }, () => ({ x: 5, y: 5 }));
  const g = computeHandFrame(flat, null, 1);
  assert.ok(Number.isFinite(g.unit) && Number.isFinite(g.attach(1, 1, 1).x));
});

test('fingertip anchors point along the finger', () => {
  const f = mk('point');
  const idx = f.fingers.find((x) => x.name === 'index');
  near(idx.dir.y, -1, 0.1);
});

test('hand shape: capsules stay narrower than the palm length and follow the landmarks', () => {
  const r = placeHand(POSES.open_palm, { cx: 640, cy: 400, size: 1500 }), img = px(r), f = computeHandFrame(img, r.worldLandmarks, 1);
  const sh = handShape(img, f.unit);
  assert.equal(sh.caps.length, 15);
  for (const c of sh.caps) { assert.ok(c.wa < 0.3 * f.unit && c.wb < 0.3 * f.unit); assert.ok(c.wa >= c.wb - 1e-6); }
});
