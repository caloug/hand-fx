import test from 'node:test';
import assert from 'node:assert/strict';
import { LightField } from '../src/fx/light.js';
import { EffectEngine } from '../src/effectEngine.js';

const grid = (rgb) => { const d = new Uint8ClampedArray(32 * 18 * 4); for (let i = 0; i < 32 * 18; i++) { d[i * 4] = rgb[0]; d[i * 4 + 1] = rgb[1]; d[i * 4 + 2] = rgb[2]; d[i * 4 + 3] = 255; } return d; };

test('light: dark rooms get more glow headroom than bright rooms, and exposure is smoothed', () => {
  const dark = new LightField(), bright = new LightField();
  for (let i = 0; i < 20; i++) { dark.ingest(grid([20, 20, 25]), 1280, 720); bright.ingest(grid([235, 235, 230]), 1280, 720); }
  assert.ok(dark.exposure > bright.exposure + 0.4, `${dark.exposure} ${bright.exposure}`);
  assert.ok(dark.lum < 0.15 && bright.lum > 0.8);
  const f = new LightField(); f.ingest(grid([20, 20, 20]), 1280, 720); const first = f.exposure; f.ingest(grid([240, 240, 240]), 1280, 720);
  assert.ok(Math.abs(f.exposure - first) < 0.5, 'one bright frame must not make exposure jump all the way');
});

test('light: at() samples the footage around a position', () => {
  const f = new LightField(), d = grid([10, 10, 10]);
  for (let y = 0; y < 18; y++) for (let x = 16; x < 32; x++) { const o = (y * 32 + x) * 4; d[o] = 250; d[o + 1] = 120; d[o + 2] = 40; }
  f.ingest(d, 1280, 720);
  const left = f.at(200, 360, 30), right = f.at(1000, 360, 30);
  assert.ok(right.r > 200 && left.r < 30 && right.lum > left.lum);
});

test('light: spill requests are collected per frame and ignore negligible ones', () => {
  const f = new LightField(); f.spill(10, 10, 50, 200, 0.5); f.spill(10, 10, 50, 200, 0); f.spill(10, 10, 0, 200, 1);
  assert.equal(f.requests.length, 1); f.begin(); assert.equal(f.requests.length, 0);
});

test('engine: layers decide what is drawn where, and the foreground pass is only needed while a behind effect is active', () => {
  const e = new EffectEngine(); e.setSize(1280, 720);
  e.setEnabled(['energy_ball', 'fireworks']);
  const calls = []; const stub = { globalCompositeOperation: '', globalAlpha: 1 };
  const eb = e.instances.get('energy_ball'), fw = e.instances.get('fireworks');
  eb.draw = (c, f, l) => calls.push(`eb:${l}`); fw.draw = (c, f, l) => calls.push(`fw:${l}`);
  assert.deepEqual(eb.layers, ['behind', 'front']); assert.deepEqual(fw.layers, ['front']);
  assert.equal(e.needsForeground, false, 'idle energy ball needs no cut-out');
  e.pool.draw = () => calls.push('pool');
  e.draw(stub, {}, 'behind'); e.draw(stub, {}, 'front');
  assert.deepEqual(calls, ['eb:behind', 'fw:front', 'eb:front', 'pool']); // registry order inside a layer, shared particles last
  eb.a = 1; assert.equal(e.needsForeground, true);
});
