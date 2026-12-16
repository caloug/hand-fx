// 3D viewer + vanish checks in headless Chrome (?mock). Pointing summons a floating hologram, pinches move, spin and resize it; an uploaded STL and STEP replace the built-ins;
// the vanish effect empties the picture once a background has been captured. Synthetic hands, software WebGL: tests the pipeline, not a real webcam.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire((process.env.PW_DIR || process.cwd()) + '/');
const { chromium } = require('playwright-core');
const BASE = process.env.BASE || 'http://localhost:8000', OUT = process.env.OUT || './e2e-out', FIX = process.env.FIX || 'tests/fixtures';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errs = [], res = [];
const check = (n, ok, d = '') => { res.push(ok); console.log((ok ? 'PASS ' : 'FAIL ') + n + (d ? ' ' + d : '')); };
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/404/.test(m.text())) errs.push(m.text()); });
await p.goto(BASE + '/index.html?mock&manual&autostart'); await p.waitForTimeout(500);

// The mock is mirrored like a selfie camera: a pinch tip lands at screen x = 1236 - cx and y = cy - 162; a fist palm at x = 1280 - cx.
await p.evaluate(() => { window.__P = (sx, sy) => ({ pose: 'pinch', cx: 1236 - sx, cy: sy + 162, size: 1300 }); window.__Pt = (sx, sy) => ({ pose: 'point', cx: 1236 - sx, cy: sy, size: 1300 }); });

// 1. point summons a hologram at the fingertip (one per screen half); it stays when the hand goes away
const r1 = await p.evaluate(async () => {
  const h = window.__handfx; h.engine.setEnabled(['model_viewer']);
  __mock.set([__Pt(338, 300), __Pt(858, 300)]);
  __tick(50); await new Promise((r) => setTimeout(r, 1500)); __tick(30);
  const inst = h.engine.instances.get('model_viewer');
  const first = [...inst.world.holos.values()].map((x) => ({ slot: x.slot, x: Math.round(x.x), y: Math.round(x.y), r: Math.round(x.r) }));
  __mock.set([]); __tick(90);
  return { first, after: inst.world.holos.size, stage: !!inst.stage };
});
console.log(JSON.stringify(r1));
await p.locator('#stage').screenshot({ path: `${OUT}/viewer_two.png` });
check('point summons one hologram per side', r1.first.length === 2 && r1.first[0].slot !== r1.first[1].slot && r1.stage);
check('holograms stay in the air after the hands leave', r1.after === 2);

// 1b. pinch in empty air spins; two pinches scale; fist dismisses
const r2 = await p.evaluate(async () => {
  const h = window.__handfx, inst = h.engine.instances.get('model_viewer'), w = inst.world, A = w.holos.get(0), B = w.holos.get(1);
  inst.s.spin = 0; w.idle = 0; __tick(300);                       // let the idle turn and any inertia die, so only the hand can change it
  const q0 = { ...A.q }, pos0 = { x: A.x, y: A.y }; let sawPinch = false;
  for (let i = 0; i < 40; i++) { __mock.set([__P(480 + i * 6, 520)]); __tick(1); if (inst.pinches.length) sawPinch = true; }
  const mode = w.grab && w.grab.mode, slot = w.grab && w.grab.slot;
  const spun = Math.abs(A.q.y - q0.y) + Math.abs(A.q.x - q0.x) + Math.abs(A.q.z - q0.z) + Math.abs(A.q.w - q0.w);
  __mock.set([]); __tick(40);
  const r0 = B.r;
  for (let i = 0; i < 50; i++) { __mock.set([__P(B.x - 150 - i * 3, B.y + 30), __P(B.x + 150 + i * 3, B.y + 30)]); __tick(1); }
  const grown = B.r / r0, mode2 = w.grab && w.grab.mode; __mock.set([]); __tick(60);
  return { sawPinch, mode, slot, spun, grown, mode2, move: { dx: A.x - pos0.x, dy: A.y - pos0.y } };
});
console.log(JSON.stringify(r2));
check('mock pinch is recognised', r2.sawPinch);
check('pinch + drag in empty air spins the model without moving it', r2.mode === 'spin' && r2.slot === 0 && r2.spun > 0.2 && Math.abs(r2.move.dx) < 2 && Math.abs(r2.move.dy) < 2, `(mode ${r2.mode}, spun ${r2.spun.toFixed(2)})`);
check('two pinching hands resize it', r2.mode2 === 'two' && r2.grown > 1.2, `(x${r2.grown.toFixed(2)})`);
const r3 = await p.evaluate(async () => {
  const h = window.__handfx, inst = h.engine.instances.get('model_viewer'), A = inst.world.holos.get(0);
  __mock.set([{ pose: 'fist', cx: 1280 - (A.x + 70), cy: A.y + 40, size: 1300 }]); __tick(30); await new Promise((r) => setTimeout(r, 1200)); __tick(100);
  __mock.set([]); __tick(80);
  return { left: inst.world.holos.size, hasLeft: inst.world.holos.has(0) };
});
console.log(JSON.stringify(r3));
check('a fist held next to a hologram dismisses only that one', r3.left === 1 && !r3.hasLeft);
// bring the dismissed one back for the upload test
await p.evaluate(async () => { __mock.set([__Pt(338, 300)]); __tick(50); await new Promise((r) => setTimeout(r, 400)); __tick(30); __mock.set([]); __tick(40); });

// 2. upload STL and STEP through the real file inputs
await p.evaluate(() => document.getElementById('libraryBtn')?.click());
await p.evaluate(() => { const c = [...document.querySelectorAll('#library .card')].find((e) => /3D hologram/.test(e.textContent)); c?.querySelector('.row-main').click(); });
await p.waitForTimeout(300);
const inputs = p.locator('input[type=file]');
const n = await inputs.count(); check('upload UI: two file inputs present', n >= 2, `(${n})`);
if (n >= 2) {
  await inputs.nth(0).setInputFiles(`${FIX}/pyramid.stl`);
  await p.waitForTimeout(500);
  const lbl = await p.locator('.model-meta small').allTextContents(); console.log(lbl);
  const slots = await p.evaluate(async () => (await import('/src/model/library.js')).models.slots.map((s) => ({ name: s.name, ok: !!s.obj, err: s.error })));
  console.log(JSON.stringify(slots)); check('STL upload loads', slots[0].ok && slots[0].name === 'pyramid.stl');
  await p.locator('input[type=file]').nth(1).setInputFiles(process.env.STEP || `${FIX}/cube.step`); await p.waitForTimeout(3000);
  const s2 = await p.evaluate(async () => (await import('/src/model/library.js')).models.slots.map((s) => ({ name: s.name, ok: !!s.obj, err: s.error })));
  console.log(JSON.stringify(s2)); check('STEP upload loads (occt WASM)', s2[1].ok, s2[1].err || '');
}
await p.evaluate(() => { __tick(90); }); await p.waitForTimeout(300); await p.evaluate(() => __tick(30));
await p.locator('#stage').screenshot({ path: `${OUT}/viewer_uploaded.png` });
const dark = await p.evaluate(() => { const c = document.getElementById('stage').getContext('2d'); const d = c.getImageData(200, 200, 500, 360).data; let m = 0; for (let i = 0; i < d.length; i += 4) m = Math.max(m, d[i] + d[i + 1] + d[i + 2]); return m; });
check('model pixels drawn on the stage', dark > 0);

// 3. vanish
const v = await p.evaluate(async () => {
  const h = window.__handfx; h.engine.setEnabled(['vanish']); __mock.set([]); __tick(5);
  const inst = h.engine.instances.get('vanish');
  // capture without the 5 s countdown: patch timers
  const st = window.setTimeout; window.setTimeout = (f) => st(f, 0);
  await inst.capture(); window.setTimeout = st;
  return inst.status;
});
check('vanish: background captured', v === 'ready', v);
const v2 = await p.evaluate(() => {
  const h = window.__handfx, inst = h.engine.instances.get('vanish');
  __mock.set([{ pose: 'open_palm', cx: 640, cy: 420, size: 1500 }]); __tick(30);
  const c = document.getElementById('stage').getContext('2d'), px = () => Array.from(c.getImageData(640, 420, 1, 1).data.slice(0, 3));
  const before = px(); inst.target = 1; __tick(240); const after = px();
  return { before, after, v: inst.v };
});
console.log(JSON.stringify(v2));
await p.locator('#stage').screenshot({ path: `${OUT}/vanish_on.png` });
const dist = v2.before.reduce((a, x, i) => a + Math.abs(x - v2.after[i]), 0);
check('vanish: hand pixels change to the background', dist > 40 && v2.v > 0.95, `(delta ${dist})`);
console.log(errs.join('\n') || 'no errors');
process.exit(res.every(Boolean) && !errs.length ? 0 : 1);
