// Optional end-to-end check in headless Chrome using ?mock (synthetic hands, no camera, no network).
// Usage: npm i playwright-core (anywhere), run `npm run serve`, then:
//   PW_DIR=/path/with/node_modules BASE=http://localhost:8000 OUT=./e2e-out node tests/e2e/layout.mjs
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire((process.env.PW_DIR || process.cwd()) + '/');
const { chromium } = require('playwright-core');
const BASE = process.env.BASE || 'http://localhost:8000', OUT = process.env.OUT || './e2e-out';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errs = [];
const sizes = [[390,844],[430,932],[768,1024],[1024,768],[1440,900]];
const out = [];
for (const [w,h] of sizes) {
  const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: w < 800 });
  p.on('pageerror', e => errs.push(w+' PAGEERR ' + e.message));
  await p.goto(BASE + '/index.html?mock&manual', { waitUntil: 'load' });
  await p.screenshot({ path: `${OUT}/ui_start_${w}.png` });
  await p.click('#startBtn'); await p.waitForTimeout(300);
  await p.evaluate(() => { __mock.set([{pose:'peace',cx:640,cy:480,size:900}]); __tick(50); });
  await p.screenshot({ path: `${OUT}/ui_studio_${w}.png` });
  if (w < 1024) await p.click('#libraryBtn'); // docked sidebar on desktop
  await p.waitForTimeout(150);
  await p.screenshot({ path: `${OUT}/ui_lib_${w}.png` });
  // overflow check
  const ov = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, cards: document.querySelectorAll('#libCards .card').length }));
  out.push([w, ov]);
  if (w < 1024) await p.keyboard.press('Escape');
  await p.click('#settingsBtn'); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/ui_set_${w}.png` });
  await p.keyboard.press('Escape'); await p.click('#guideBtn'); await p.waitForTimeout(150); await p.screenshot({ path: `${OUT}/ui_guide_${w}.png` });
  await p.close();
}
console.log(JSON.stringify(out), errs.join('\n') || 'no errors');
await b.close();
