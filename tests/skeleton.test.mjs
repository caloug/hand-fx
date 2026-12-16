import test from 'node:test';
import assert from 'node:assert/strict';
import { depthFactor, def } from '../src/effects/skeletonHands.js';
import { EFFECT_BY_ID } from '../src/effectRegistry.js';

const world = (zs) => zs.map((z) => ({ x: 0, y: 0, z }));
test('depthFactor: nearer than the wrist is bigger, farther is smaller, always clamped', () => {
  const w = world([0, -0.05, 0.05, -1, 1]);
  assert.ok(depthFactor(w, 1) > 1.1 && depthFactor(w, 2) < 0.9);
  assert.equal(depthFactor(w, 3), 1.45); assert.equal(depthFactor(w, 4), 0.65);
  assert.equal(depthFactor(null, 3), 1);
});
test('Skeleton Hands is registered with its options and triggers on any visible hand', () => {
  assert.ok(EFFECT_BY_ID.skeleton_hands); assert.deepEqual(def.triggers, ['hand_visible']);
  assert.deepEqual(def.options.map((o) => o.key), ['style', 'colors', 'joints', 'box', 'info']);
});
