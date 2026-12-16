import test from 'node:test';
import assert from 'node:assert/strict';
import { HoloWorld, CFG, pinchOf, qRotate, QI } from '../src/model/holo.js';

const mk = () => { const w = new HoloWorld(1280, 720); const h = w.spawn(0, 600, 300, 120); h.appear = 1; return { w, h }; };
const run = (w, secs, pins) => { for (let i = 0; i < secs * 60; i++) w.update(1 / 60, typeof pins === 'function' ? pins(i / 60) : pins); };
const front = (q) => qRotate(q, { x: 0, y: 0, z: 1 });

test('spawn is clamped into the stage and refuses a second hologram in the same slot', () => {
  const w = new HoloWorld(1280, 720);
  const h = w.spawn(0, -50, 9999, 120);
  assert.ok(h.x >= 72 && h.y <= 720 - 72);
  assert.equal(w.spawn(0, 600, 300, 120), null);
  assert.equal(w.count, 1);
});

test('pinch in empty air spins like a trackball: drag right turns the front to the right, drag down tips it down', () => {
  const { w, h } = mk(); h.q = QI(); h.w = { x: 0, y: 0, z: 0 }; w.idle = 0;
  const before = front(h.q);
  run(w, 0.5, (t) => [{ id: 1, x: 100 + 300 * t, y: 600, roll: 0 }]);    // far from the model, moving right
  const a = front(h.q);
  assert.ok(a.x > before.x + 0.3, 'front moved right');
  const x0 = a.y;
  run(w, 0.5, (t) => [{ id: 1, x: 400, y: 100 + 300 * t, roll: 0 }]);
  assert.ok(front(h.q).y < x0 - 0.2, 'front moved down');
  assert.equal(h.x, 600); assert.equal(h.y, 300); // spinning never moves it
});

test('spin keeps going after release (inertia) and then settles to the idle turn', () => {
  const { w, h } = mk(); h.q = QI(); w.idle = 0.7;
  run(w, 0.4, (t) => [{ id: 1, x: 100 + 500 * t, y: 650, roll: 0 }]);
  assert.ok(Math.abs(h.w.y) > 1.5, 'angular velocity measured');
  const yaw = front(h.q).x;
  run(w, 0.3, []);
  assert.notEqual(front(h.q).x, yaw);
  run(w, 8, []);
  assert.ok(Math.abs(h.w.y - 0.7) < 0.05 && Math.abs(h.w.x) < 0.05);
});

test('pinch on the model moves it with the hand and flings it on release, then it drifts to a stop', () => {
  const { w, h } = mk();
  run(w, 0.6, (t) => [{ id: 1, x: 600 + 400 * t, y: 300, roll: 0 }]);
  assert.ok(h.x > 760, `followed (${h.x})`);
  const xr = h.x; run(w, 0.2, []);
  assert.ok(h.x > xr, 'flung');
  const x2 = h.x; run(w, 3, []); const x3 = h.x; run(w, 1, []);
  assert.ok(Math.abs(h.x - x3) < 1 && x3 >= x2 && h.x <= 1280);
});

test('a twisting hand on the model rolls it in the view plane', () => {
  const { w, h } = mk(); h.q = QI(); w.idle = 0;
  run(w, 0.5, (t) => [{ id: 1, x: 600, y: 300, roll: t * 0.8 }]);       // clockwise on screen
  const r = qRotate(h.q, { x: 1, y: 0, z: 0 });
  assert.ok(r.y < -0.2, 'the right-hand axis tips downward = clockwise');
});

test('two pinching hands scale by their distance, roll by their angle, and never exceed the limits', () => {
  const { w, h } = mk(); h.q = QI(); w.idle = 0;
  run(w, 0.4, (t) => [{ id: 1, x: 500 - 200 * t, y: 300, roll: 0 }, { id: 2, x: 700 + 200 * t, y: 300, roll: 0 }]);
  assert.ok(h.r > 120 * 1.3, `grew (${h.r})`);
  run(w, 3, () => [{ id: 1, x: 100, y: 300, roll: 0 }, { id: 2, x: 1200, y: 300, roll: 0 }]);
  assert.ok(h.r <= CFG.rMax * 720 + 1);
  run(w, 3, () => [{ id: 1, x: 600, y: 300, roll: 0 }, { id: 2, x: 602, y: 300, roll: 0 }]);
  assert.ok(h.r >= CFG.rMin * 720 - 1);
});

test('adding or removing a hand re-baselines: no jump in position or size', () => {
  const { w, h } = mk();
  run(w, 0.3, [{ id: 1, x: 600, y: 300, roll: 0 }]);
  const r = h.r, x = h.x;
  run(w, 1 / 60, [{ id: 1, x: 600, y: 300, roll: 0 }, { id: 2, x: 800, y: 300, roll: 0 }]);
  assert.ok(Math.abs(h.r - r) < 2 && Math.abs(h.x - x) < 3, 'second hand joins');
  run(w, 1 / 60, [{ id: 2, x: 800, y: 300, roll: 0 }]);
  assert.ok(Math.abs(h.x - x) < 6, 'first hand leaves');
});

test('with no hologram, pinching does nothing; dismiss fades it out and removes it', () => {
  const w = new HoloWorld(1280, 720); run(w, 0.2, [{ id: 1, x: 10, y: 10, roll: 0 }]); assert.equal(w.grab, null);
  const h = w.spawn(1, 300, 300, 100); h.appear = 1; w.dismiss(1); run(w, 1, []);
  assert.equal(w.holos.size, 0);
});

test('two holograms: a grab goes to the nearest one and leaves the other alone', () => {
  const w = new HoloWorld(1280, 720), a = w.spawn(0, 300, 300, 100), b = w.spawn(1, 900, 300, 100); a.appear = b.appear = 1;
  run(w, 0.4, (t) => [{ id: 1, x: 900 - 200 * t, y: 300, roll: 0 }]);
  assert.ok(b.x < 900 && a.x === 300 || Math.abs(a.x - 300) < 1);
});

const lm = (pts) => pts.map(([x, y]) => ({ x, y }));
test('pinchOf: thumb-index distance in palm lengths, with hysteresis', () => {
  const base = Array.from({ length: 21 }, () => [0, 0]); base[0] = [0, 100]; base[9] = [0, 0]; // palm length 100
  const hand = (d) => { const p = base.map((q) => q.slice()); p[4] = [0, 0]; p[8] = [d, 0]; return { img: lm(p), frame: { unit: 100, roll: 0 } }; };
  assert.equal(pinchOf(hand(20)).down, true);
  assert.equal(pinchOf(hand(40)).down, false);
  assert.equal(pinchOf(hand(40), { down: true }).down, true);   // already pinching: stays down until 0.52
  assert.equal(pinchOf(hand(60), { down: true }).down, false);
});
