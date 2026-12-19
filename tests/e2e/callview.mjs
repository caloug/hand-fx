// Call view: C hides every control, forces 16:9 720p un-mirrored, and restores the user's own settings on exit.
import { createRequire } from 'module';
const require = createRequire((process.env.PW_DIR || '/tmp/tools') + '/'); const { chromium } = require('playwright-core');
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const errs = [], fails = [];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails.push(m); };
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => errs.push(e.message));
await p.goto(BASE + '/index.html?mock&manual&autostart'); await p.waitForTimeout(400);
await p.evaluate(() => { __mock.set([{ pose: 'open_palm', cx: 640, cy: 400, size: 1100 }]); __tick(10); });
const before = await p.evaluate(() => ({ w: stage.width, h: stage.height, m: __handfx.state.mirror, a: __handfx.state.aspect }));
await p.keyboard.press('c'); await p.evaluate(() => __tick(3));
const on = await p.evaluate(() => ({ w: stage.width, h: stage.height, m: __handfx.state.mirror, clean: document.body.classList.contains('clean'), studioShown: getComputedStyle(document.getElementById('studio')).display !== 'none', rect: stage.getBoundingClientRect().toJSON() }));
ok(on.clean && !on.studioShown, 'C hides the studio controls');
ok(on.w === 1280 && on.h === 720, `stage is 1280x720 (${on.w}x${on.h})`);
ok(on.m === false, 'picture is not mirrored');
ok(on.rect.x === 0 && on.rect.y === 0 && Math.round(on.rect.width) === 1280, 'picture fills the window edge to edge');
await p.evaluate(() => __handfx.state.dim = 0.2); // simulate a persisted change while in call view
await p.keyboard.press('c'); await p.evaluate(() => __tick(3));
const off = await p.evaluate(() => ({ w: stage.width, h: stage.height, m: __handfx.state.mirror, a: __handfx.state.aspect, clean: document.body.classList.contains('clean') }));
ok(!off.clean && off.w === before.w && off.h === before.h && off.m === before.m && off.a === before.a, 'C again restores size, aspect and mirror');
await p.close();
const q = await b.newPage({ viewport: { width: 1280, height: 720 } }); q.on('pageerror', (e) => errs.push(e.message));
await q.goto(BASE + '/index.html?mock&manual&autostart&clean'); await q.waitForTimeout(500);
ok(await q.evaluate(() => document.body.classList.contains('clean')), '?clean opens straight into call view');
await b.close();
console.log(errs.join('\n') || 'no errors'); process.exit(fails.length ? 1 : 0);
