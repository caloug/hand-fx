// 3D viewer + vanish checks in headless Chrome (?mock). Flat palms show a model; an uploaded STL and STEP replace the built-ins;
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

// 1. two flat palms -> two models
const r1 = await p.evaluate(async () => {
  const h = window.__handfx; h.engine.setEnabled(['model_viewer']);
  __mock.set([{ pose: 'open_palm', cx: 380, cy: 480, size: 1300, pitch: 90 }, { pose: 'open_palm', cx: 900, cy: 480, size: 1300, pitch: 90 }]);
  __tick(40); await new Promise((r) => setTimeout(r, 1500)); __tick(60);
  const inst = h.engine.instances.get('model_viewer');
  return { active: inst.active, hands: inst.h.size, stage: !!inst.stage };
});
console.log(JSON.stringify(r1));
await p.locator('#stage').screenshot({ path: `${OUT}/viewer_two.png` });
check('viewer: two flat palms give two models', r1.hands === 2 && r1.stage);

// 2. upload STL and STEP through the real file inputs
await p.evaluate(() => document.getElementById('libraryBtn')?.click());
await p.evaluate(() => { const c = [...document.querySelectorAll('#library .card')].find((e) => /3D viewer/.test(e.textContent)); c?.querySelector('.row-main').click(); });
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
await p.evaluate(() => { window.__handfx.manager; }); 
await p.evaluate(() => { __tick(90); }); await p.waitForTimeout(300); await p.evaluate(() => __tick(30));
await p.locator('#stage').screenshot({ path: `${OUT}/viewer_uploaded.png` });
const dark = await p.evaluate(() => { const c = document.getElementById('stage').getContext('2d'); const d = c.getImageData(250, 250, 260, 200).data; let m = 0; for (let i = 0; i < d.length; i += 4) m = Math.max(m, d[i] + d[i + 1] + d[i + 2]); return m; });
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
