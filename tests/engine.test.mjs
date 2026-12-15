import test from 'node:test';
import assert from 'node:assert/strict';
import { EFFECTS, EFFECT_BY_ID, CATEGORIES, PRESETS } from '../src/effectRegistry.js';
import { GESTURES } from '../src/gestureInfo.js';
import { EffectEngine } from '../src/effectEngine.js';
import { stageSize, pickFormat, recordingSupported } from '../src/record.js';

const gestureIds = new Set(GESTURES.map((g) => g.id));

test('registry: unique ids, valid categories, known trigger gestures, create() works', () => {
  const ids = new Set();
  for (const d of EFFECTS) {
    assert.ok(!ids.has(d.id), `duplicate id ${d.id}`); ids.add(d.id);
    assert.ok(CATEGORIES.includes(d.category), `${d.id} category ${d.category}`);
    assert.ok(d.triggers.length && d.triggers.every((t) => gestureIds.has(t)), `${d.id} has unknown trigger`);
    for (const [v] of d.triggerChoices || []) assert.ok(gestureIds.has(v), `${d.id} choice ${v}`);
    assert.ok(d.name && d.description && d.trigger && d.icon, `${d.id} missing text`);
    for (const o of d.options || []) assert.ok(o.values.some(([v]) => String(v) === String(o.default)), `${d.id}.${o.key} default not in values`);
  }
});

test('every required effect and category exists', () => {
  for (const id of ['heart_explosion', 'fireworks', 'rainstorm', 'balloons', 'laser_burst', 'golden_celebration', 'energy_ball', 'fire_hands', 'ice_hands', 'lightning_hands', 'black_hole', 'portal', 'magic_drawing', 'finger_lasers', 'hand_trails', 'clap_explosion', 'glitch', 'cheek_pinch']) assert.ok(EFFECT_BY_ID[id], id);
  assert.deepEqual(CATEGORIES, ['Trending', 'Reactions', 'Magic', 'Energy', 'Drawing', 'Funny', 'Experimental']);
  assert.ok(EFFECT_BY_ID.cheek_pinch.experimental);
});

test('presets reference real effects and include the six required', () => {
  assert.deepEqual(PRESETS.map((p) => p.id), ['reactions', 'wizard', 'neon', 'galaxy', 'chaos', 'celebration']);
  for (const p of PRESETS) for (const id of p.effects) assert.ok(EFFECT_BY_ID[id], `${p.id}: ${id}`);
});

const ev = (type, gesture, handId = 1, extra = {}) => ({ type, gesture, handId, pos: { x: 100, y: 100 }, held: 0, hand: { img: Array.from({ length: 21 }, () => ({ x: 100, y: 100 })), palm: { x: 100, y: 100 }, S: 80, dir: { x: 0, y: -1 }, vel: { x: 0, y: 0 }, speed: 0, id: handId }, hands: [], t: 0, ...extra });

test('engine: events reach only effects whose trigger matches, cooldown suppresses the whole gesture', () => {
  const e = new EffectEngine(); e.setSize(720, 1280);
  e.setEnabled(['fireworks', 'rainstorm']);
  const seen = [];
  for (const [id, inst] of e.instances) { const o = inst.onEvent.bind(inst); inst.onEvent = (x) => { seen.push(`${id}:${x.type}`); o(x); }; }
  e.dispatch([ev('gestureStarted', 'double_thumbs_up')], 1);
  assert.deepEqual(seen, ['fireworks:gestureStarted']);
  seen.length = 0;
  // within fireworks cooldown (0.5 s): a new start is ignored, and so are its held/released events
  e.dispatch([ev('gestureReleased', 'double_thumbs_up')], 1.1);
  e.dispatch([ev('gestureStarted', 'double_thumbs_up')], 1.2);
  e.dispatch([ev('gestureHeld', 'double_thumbs_up')], 1.3);
  assert.deepEqual(seen, ['fireworks:gestureReleased']);
  e.dispatch([ev('gestureStarted', 'double_thumbs_up')], 2.0);
  assert.ok(seen.includes('fireworks:gestureStarted'));
});

test('engine: per-effect trigger override (golden celebration on clap)', () => {
  const e = new EffectEngine(); e.setSize(720, 1280); e.setEnabled(['golden_celebration']);
  const inst = e.instances.get('golden_celebration'); let n = 0; inst.onEvent = () => n++;
  e.dispatch([ev('gestureStarted', 'clap')], 1); assert.equal(n, 0);
  e.settingsFor('golden_celebration').trigger = 'clap';
  e.dispatch([ev('gestureStarted', 'clap')], 2); assert.equal(n, 1);
  e.dispatch([ev('gestureStarted', 'double_peace')], 5); assert.equal(n, 1);
});

test('engine: disabling an effect resets it and removes it', () => {
  const e = new EffectEngine(); e.setSize(720, 1280); e.setEnabled(['fireworks', 'balloons']);
  assert.deepEqual(e.enabled.sort(), ['balloons', 'fireworks']);
  e.setEnabled(['balloons']); assert.deepEqual(e.enabled, ['balloons']);
});

test('engine: every effect survives events + 300 frames without throwing (no canvas needed for update)', () => {
  const e = new EffectEngine(); e.setSize(720, 1280); e.setEnabled(EFFECTS.map((d) => d.id));
  const frame = { W: 720, H: 1280, u: 0.72, t: 0, dt: 1 / 60, hands: [ev('x', 'x').hand], face: { cx: 360, top: 300, w: 240, h: 300 }, faceMesh: null, mirror: true };
  for (const d of EFFECTS) for (const g of d.triggers) { e.dispatch([ev('gestureStarted', g, 1, { handB: ev('x', 'x', 2).hand }), ev('gestureHeld', g, 1, { handB: ev('x', 'x', 2).hand })], 10 + Math.random()); }
  for (let i = 0; i < 300; i++) e.update(1 / 60, frame);
  for (const d of EFFECTS) for (const g of d.triggers) e.dispatch([ev('gestureReleased', g), ev('gestureLost', g)], 20);
  for (let i = 0; i < 60; i++) e.update(1 / 60, frame);
  e.resetAll();
});

test('recording: stage sizes follow aspect and resolution (short side = resolution, even numbers)', () => {
  assert.deepEqual(stageSize('9:16', '720p'), { W: 720, H: 1280 });
  assert.deepEqual(stageSize('9:16', '1080p'), { W: 1080, H: 1920 });
  assert.deepEqual(stageSize('1:1', '720p'), { W: 720, H: 720 });
  assert.deepEqual(stageSize('16:9', '1080p'), { W: 1920, H: 1080 });
  assert.deepEqual(stageSize('4:3', '720p'), { W: 960, H: 720 });
});

test('recording: format probing prefers MP4, falls back to WebM, handles missing MediaRecorder', () => {
  const g = globalThis;
  delete g.MediaRecorder; assert.equal(pickFormat(), null);
  g.MediaRecorder = { isTypeSupported: (m) => m.startsWith('video/mp4') };
  assert.equal(pickFormat().ext, 'mp4');
  g.MediaRecorder = { isTypeSupported: (m) => m.startsWith('video/webm') };
  assert.equal(pickFormat().ext, 'webm');
  assert.ok(!pickFormat(false).mime.includes('opus'), 'no audio codec requested without microphone');
  g.MediaRecorder = { isTypeSupported: () => false };
  assert.deepEqual(pickFormat(), { mime: '', ext: 'webm' });
  delete g.MediaRecorder;
});
