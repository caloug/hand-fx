import test from 'node:test';
import assert from 'node:assert/strict';
import { EffectEngine } from '../src/effectEngine.js';
import { migrate } from '../src/settings.js';

const hand = (id, x) => ({ id, palm: { x, y: 400 }, S: 120, img: [], vel: { x: 0, y: 0 } });
function run(fade) {
  const e = new EffectEngine(); e.setSize(1280, 720); e.setEnabled(['kamehameha']);
  if (fade) e.settingsFor('kamehameha').fade = fade;
  const k = e.instances.get('kamehameha'), A = hand(1, 500), B = hand(2, 780), frame = { hands: [A, B] };
  k.onStart({ hand: A, handB: B });
  for (let i = 0; i < 60; i++) k.update(1 / 30, frame);
  return { k, frame };
}

test('kamehameha: letting go fades slowly instead of vanishing', () => {
  const { k, frame } = run();
  assert.ok(k.a > 0.95);
  k.onRelease();
  const at = (sec) => { for (let i = 0; i < Math.round(sec * 30); i++) k.update(1 / 30, frame); return k.a; };
  const a1 = at(0.5);   // 0.35 s hold, then a short fade
  assert.ok(a1 > 0.9, `still strong half a second after release: ${a1}`);
  const a2 = at(1.0);   // 1.5 s after release
  assert.ok(a2 > 0.3 && a2 < 0.8, `mid-fade at 1.5 s: ${a2}`);
  const a3 = at(2.0);   // 3.5 s after release
  assert.equal(a3, 0, 'gone after the fade time');
});

test('kamehameha: the fade time setting is respected and a new charge during the fade brings it back', () => {
  const { k, frame } = run(1);
  k.onRelease(); for (let i = 0; i < 45; i++) k.update(1 / 30, frame);
  assert.equal(k.a, 0);
  const r = run(5); r.k.onRelease(); for (let i = 0; i < 60; i++) r.k.update(1 / 30, r.frame);
  assert.ok(r.k.a > 0.5 && r.k.a < 0.9, `5 s fade after 2 s: ${r.k.a}`);
  r.k.onStart({ hand: r.frame.hands[0], handB: r.frame.hands[1] }); for (let i = 0; i < 20; i++) r.k.update(1 / 30, r.frame);
  assert.ok(r.k.a > 0.95);
});

test('kamehameha: lost hands fade in place instead of snapping off', () => {
  const { k } = run();
  k.onLost(); for (let i = 0; i < 40; i++) k.update(1 / 30, { hands: [] });
  assert.ok(k.a > 0.2 && k.a < 1);
});

test('settings migration: old Energy Ball id is renamed and Balloons is dropped', () => {
  const s = migrate({ enabled: ['balloons', 'energy_ball', 'fireworks'], effects: { energy_ball: { hue: 10 }, balloons: { hue: 3 } } });
  assert.deepEqual(s.enabled, ['kamehameha', 'fireworks']);
  assert.deepEqual(s.effects, { kamehameha: { hue: 10 } });
});
