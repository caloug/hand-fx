import test from 'node:test';
import assert from 'node:assert/strict';
import { ParticlePool, jit, gauss, spread } from '../src/fx/particles.js';
import { mulberry32 } from '../src/util.js';
import { EffectEngine } from '../src/effectEngine.js';

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} vs ${b}`);

test('inherit adds a fraction of the emitter velocity', () => {
  const p = new ParticlePool(8);
  const q = p.spawn({ x: 0, y: 0, vx: 10, vy: -20, from: { x: 100, y: 50 }, inherit: 0.3 });
  near(q.vx, 40); near(q.vy, -5);
  const r = p.spawn({ x: 0, y: 0, vx: 10, vy: 0, from: { x: 100, y: 50 } }); // no inherit: ignored
  near(r.vx, 10);
  const s = p.spawn({ x: 0, y: 0, vx: 10, vy: 0, inherit: 0.5 }); // no source: ignored
  near(s.vx, 10);
});

test('particles without new fields match the golden step', () => {
  const p = new ParticlePool(4);
  p.wind.x = 500; p.wind.y = 500; // wind must not touch them
  const q = p.spawn({ x: 10, y: 20, vx: 100, vy: -50, ax: 10, ay: 200, drag: 1, life: 1 });
  p.update(0.1);
  // v += a*dt ; v *= (1 - drag*dt) ; x += v*dt
  const vx = (100 + 10 * 0.1) * 0.9, vy = (-50 + 200 * 0.1) * 0.9;
  near(q.vx, vx); near(q.vy, vy); near(q.x, 10 + vx * 0.1); near(q.y, 20 + vy * 0.1); near(q.life, 0.9);
});

test('wind moves only particles with windK', () => {
  const p = new ParticlePool(4);
  const a = p.spawn({ x: 0, y: 0, windK: 1 }), b = p.spawn({ x: 0, y: 0 }), c = p.spawn({ x: 0, y: 0, windK: 0.5 });
  p.wind.x = 200; p.wind.y = -100;
  p.update(0.1);
  near(a.vx, 20); near(a.vy, -10); near(c.vx, 10); near(b.vx, 0); near(b.vy, 0);
});

test('wind is frame-rate independent (accel integrates over dt)', () => {
  const run = (steps) => { const p = new ParticlePool(2); const q = p.spawn({ x: 0, y: 0, windK: 1, life: 5 }); p.wind.x = 100; for (let i = 0; i < steps; i++) p.update(1 / steps); return q.vx; };
  near(run(10), run(60), 1e-9);
});

test('buoy rises', () => {
  const p = new ParticlePool(2);
  const q = p.spawn({ x: 0, y: 100, buoy: 300, life: 5 });
  for (let i = 0; i < 10; i++) p.update(0.05);
  assert.ok(q.vy < 0 && q.y < 100);
  near(q.vy, -150);
});

test('jit stays within bounds and is seeded-deterministic', () => {
  const r = mulberry32(7);
  for (let i = 0; i < 2000; i++) { const v = jit(10, 0.3, r); assert.ok(v >= 7 && v <= 13); }
  const a = mulberry32(42), b = mulberry32(42);
  for (let i = 0; i < 20; i++) assert.equal(jit(5, 0.4, a), jit(5, 0.4, b));
  near(jit(10, 0, () => 0.9), 10);
});

test('gaussian spread has roughly the requested mean and sd', () => {
  const r = mulberry32(1); let s = 0, s2 = 0; const n = 20000;
  for (let i = 0; i < n; i++) { const g = spread(2, r); s += g; s2 += g * g; }
  const m = s / n, sd = Math.sqrt(s2 / n - m * m);
  assert.ok(Math.abs(m) < 0.1 && Math.abs(sd - 2) < 0.1, `${m} ${sd}`);
  assert.ok(Number.isFinite(gauss(() => 0)));
});

test('spawn jl/jd jitter life and drag within bounds', () => {
  const p = new ParticlePool(300);
  for (let i = 0; i < 200; i++) { const q = p.spawn({ x: 0, y: 0, life: 1, drag: 1, jl: 0.2, jd: 0.4 }); assert.ok(q.life >= 0.8 && q.life <= 1.2 && q.drag >= 0.6 && q.drag <= 1.4 && q.max === q.life); }
});

test('engine wind: smoothed, clamped, zero with no hands', () => {
  const e = new EffectEngine();
  const frame = (vx, vy) => ({ hands: vx === null ? [] : [{ vel: { x: vx, y: vy } }] });
  e.updateWind(1 / 60, frame(500, 0));
  assert.ok(e.api.wind.x > 0 && e.api.wind.x < 100); // eased in, not a jump
  for (let i = 0; i < 120; i++) e.updateWind(1 / 60, frame(5000, 0));
  near(Math.hypot(e.api.wind.x, e.api.wind.y), 700 * e.api.u, 1); // clamped
  assert.strictEqual(e.api.wind, e.pool.wind);
  for (let i = 0; i < 400; i++) e.updateWind(1 / 60, frame(null));
  assert.equal(e.api.wind.x, 0); assert.equal(e.api.wind.y, 0);
});
