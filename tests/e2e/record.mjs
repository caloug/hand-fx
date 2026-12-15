// Optional end-to-end check in headless Chrome using ?mock (synthetic hands, no camera, no network).
// Usage: npm i playwright-core (anywhere), run `npm run serve`, then:
//   PW_DIR=/path/with/node_modules BASE=http://localhost:8000 OUT=./e2e-out node tests/e2e/record.mjs
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire((process.env.PW_DIR || process.cwd()) + '/');
const { chromium } = require('playwright-core');
const BASE = process.env.BASE || 'http://localhost:8000', OUT = process.env.OUT || './e2e-out';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const ctx = await b.newContext({ acceptDownloads: true, viewport: { width: 500, height: 900 } });
const p = await ctx.newPage(); const errs = [];
p.on('pageerror', e => errs.push(e.message));
await p.goto(BASE + '/index.html?mock&autostart', { waitUntil: 'load' });
await p.waitForTimeout(700);
await p.evaluate(() => { __handfx.state.countdown = 0; __handfx.state.res = '720p'; __mock.set([{pose:'peace',cx:640,cy:480,size:900}]); });
await p.click('#recBtn'); await p.waitForTimeout(2200);
const recShown = await p.evaluate(() => !document.getElementById('recPill').hidden);
const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 8000 }), p.click('#recBtn')]);
const path = OUT + '/rec_' + dl.suggestedFilename(); await dl.saveAs(path);
const sz = fs.statSync(path).size;
console.log('recPill shown:', recShown, 'file:', dl.suggestedFilename(), sz, 'bytes');
const [shot] = await Promise.all([p.waitForEvent('download'), p.click('#shotBtn')]);
await shot.saveAs(OUT + '/shot.png'); console.log('screenshot', shot.suggestedFilename());
console.log(errs.join('\n') || 'no errors'); await b.close();
