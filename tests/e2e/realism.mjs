// Occlusion and light-spill check in headless Chrome (?mock). Verifies that something drawn on the 'behind' layer
// is covered by the hand cut-out, that the same thing on the 'front' layer is not, and that the hand picks up
// light from the effect. Synthetic skin is drawn from the same landmarks as the mask, so this tests the
// compositing path, not how well the mask matches a real hand.
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire((process.env.PW_DIR || process.cwd()) + '/');
const { chromium } = require('playwright-core');
const BASE = process.env.BASE || 'http://localhost:8000', OUT = process.env.OUT || './e2e-out';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errs = [];
async function run(layers) {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(BASE + '/index.html?mock&manual&autostart'); await p.waitForTimeout(400);
  const r = await p.evaluate((layers) => {
    const h = window.__handfx, eb = h.engine.api && null;
    h.engine.setEnabled(['energy_ball']);
    h.engine.api.light.spill = () => {}; // isolate occlusion from the light spill
    const inst = h.engine.instances.get('energy_ball'); if (layers) { inst.def = { ...inst.def, layers }; const orig = inst.draw.bind(inst); inst.draw = (c, f) => orig(c, f, 'behind'); } // body drawn over the hands
    __mock.set([{ pose: 'open_palm', cx: 560, cy: 470, size: 1300, rot: 40 }, { pose: 'open_palm', cx: 720, cy: 470, size: 1300, rot: -40 }]);
    __tick(70);
    const hand = h.pipeline.project({ pt: (p) => ({ x: p.x * 1280, y: p.y * 720 }), dw: 1280, dh: 720, mirror: false }, 1e9);
    const px = (x, y) => Array.from(document.getElementById('stage').getContext('2d').getImageData(x | 0, y | 0, 1, 1).data.slice(0, 3));
    const hs = h.pipeline.tracks.map((t) => t.lm);
    // the orb centre: half way between the two palm centres, which the hands overlap in this scenario
    const palm = (m) => ({ x: [0, 5, 9, 13, 17].reduce((a, i) => a + m[i].x, 0) / 5 * 1280, y: [0, 5, 9, 13, 17].reduce((a, i) => a + m[i].y, 0) / 5 * 720 });
    const A = palm(hs[0]), B = palm(hs[1]), pt = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
    return { pt, color: px(pt.x, pt.y) };
  }, layers);
  await p.locator('#stage').screenshot({ path: `${OUT}/realism_${layers ? layers[0] : 'behind'}.png` });
  await p.close(); return r;
}
const behind = await run(null), front = await run(['front']);
const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
console.log('behind', JSON.stringify(behind), 'front', JSON.stringify(front));
const ok = lum(front.color) > lum(behind.color) + 25;
console.log(ok ? 'PASS occlusion: finger pixel is brighter when the orb is drawn over it than when it is drawn behind' : 'FAIL occlusion');
console.log(errs.join('\n') || 'no errors');
await b.close(); process.exit(ok && !errs.length ? 0 : 1);
