import test from 'node:test';
import assert from 'node:assert/strict';
import { Look } from '../src/fx/look.js';
import { HandPipeline } from '../src/hands.js';
import { placeHand, POSES } from '../src/dev/syntheticHands.js';
import { lightning } from '../src/fx/draw.js';
import { mulberry32 } from '../src/util.js';

test('governor sheds bloom quality after sustained slow frames, and never flaps', () => {
  const l = new Look();
  for (let i = 0; i < 60; i++) l.govern(0.016); // healthy
  assert.equal(l.level, 0);
  for (let i = 0; i < 50; i++) l.govern(0.05); // 20 fps for 2.5 s
  assert.equal(l.level, 1);
  for (let i = 0; i < 50; i++) l.govern(0.05); // lock-out: still level 1 about 2.5 s later
  assert.equal(l.level, 1);
  for (let i = 0; i < 1200; i++) l.govern(0.05); // stays slow -> off
  assert.equal(l.level, 2);
});

test('governor restores quality after a long healthy stretch', () => {
  const l = new Look(); l.level = 1; l.lock = 0;
  for (let i = 0; i < 20 * 60; i++) l.govern(1 / 70);
  assert.equal(l.level, 0);
});

const mapper = { pt: (p) => ({ x: p.x * 1000, y: p.y * 1000 }), dw: 1000, dh: 1000, mirror: false };
function moving(predict) {
  const p = new HandPipeline(); p.predict = predict;
  for (let k = 0; k < 6; k++) {
    const r = placeHand(POSES.open_palm, { cx: 300 + k * 40, cy: 360, size: 1100, rot: 0, pitch: 0, videoW: 1280, videoH: 720 });
    p.ingest({ landmarks: [r.landmarks], worldLandmarks: [r.worldLandmarks] }, k / 30, 16 / 9);
  }
  return p;
}
test('prediction pushes a moving hand forward, capped, and leaves a still hand alone', () => {
  const a = moving(true).project(mapper, 5 / 30 + 0.02)[0], b = moving(false).project(mapper, 5 / 30 + 0.02)[0];
  assert.ok(a.img[0].x > b.img[0].x, 'moving right: predicted point is further right');
  const edge = moving(true).project(mapper, 5 / 30 + 0.13)[0];
  assert.ok(edge.img[0].x - b.img[0].x < 70, 'lead is capped at 60 ms of motion');
  const s = new HandPipeline(), r = placeHand(POSES.open_palm, { cx: 640, cy: 360, size: 1100, rot: 0, pitch: 0, videoW: 1280, videoH: 720 });
  for (let k = 0; k < 6; k++) s.ingest({ landmarks: [r.landmarks], worldLandmarks: [r.worldLandmarks] }, k / 30, 16 / 9);
  const s1 = s.project(mapper, 5 / 30)[0], s2 = (() => { s.predict = false; return s.project(mapper, 5 / 30)[0]; })();
  assert.ok(Math.abs(s1.img[0].x - s2.img[0].x) < 1.5, 'still hand barely moves');
});

test('lightning keeps both ends pinned and is deterministic per seed', () => {
  const a = { x: 10, y: 10 }, b = { x: 410, y: 210 };
  const l1 = lightning(a, b, mulberry32(5)), l2 = lightning(a, b, mulberry32(5)), l3 = lightning(a, b, mulberry32(6));
  assert.deepEqual(l1.main[0], a); assert.deepEqual(l1.main.at(-1), b);
  assert.deepEqual(l1, l2); assert.notDeepEqual(l1.main, l3.main);
  assert.ok(l1.main.length > 20 && l1.branches.length === 3);
});
