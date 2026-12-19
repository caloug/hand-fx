// Sound smoke test: silent and context-free by default; creates voices only after the toggle is switched on.
// Cannot check what it sounds like; only that voices are created, capped and cleaned up.
import { createRequire } from 'module';
const require = createRequire((process.env.PW_DIR || '/tmp/tools') + '/'); const { chromium } = require('playwright-core');
const BASE = process.env.BASE || 'http://localhost:8123';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
const errs = [], fails = [];
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails.push(m); };
const p = await b.newPage({ viewport: { width: 1280, height: 720 } }); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(m.text()); });
await p.goto(BASE + '/index.html?mock&manual&autostart'); await p.waitForTimeout(400);
ok(await p.evaluate(() => __handfx.state.sfx === false && __handfx.sfx.enabled === false && !__handfx.sfx.ctx), 'off by default, no AudioContext');
await p.evaluate(() => { __mock.set([{ pose: 'thumb_up', cx: 500, cy: 400, size: 1100 }, { pose: 'thumb_up', cx: 780, cy: 400, size: 1100 }]); __tick(40); });
ok(await p.evaluate(() => !__handfx.sfx.ctx), 'effects fire without creating audio while off');
await p.click('#settingsBtn'); await p.waitForTimeout(100);
await p.locator('#settingsForm .group:has(h3:text("Sound")) .switch').first().click(); await p.waitForTimeout(150);
ok(await p.evaluate(() => __handfx.state.sfx === true && __handfx.sfx.enabled && !!__handfx.sfx.ctx), 'toggle enables sound and creates the context');
await p.evaluate(() => { __handfx.engine.setEnabled(['kamehameha', 'lightning_hands']); __mock.set([{ pose: 'open_palm', cx: 420, cy: 400, size: 1100 }, { pose: 'open_palm', cx: 860, cy: 400, size: 1100 }]); __tick(80); });
const v = await p.evaluate(() => ({ voices: __handfx.sfx.voiceCount, loops: __handfx.engine.sound.loops.size }));
ok(v.voices > 0 && v.voices <= 12 && v.loops > 0, `kamehameha hum voice running (voices ${v.voices}, loops ${v.loops})`);
await p.evaluate(() => { __mock.set([]); __tick(120); });
await p.waitForTimeout(800);
const e = await p.evaluate(() => ({ voices: __handfx.sfx.voiceCount, loops: __handfx.engine.sound.loops.size }));
ok(e.loops === 0 && e.voices <= 2, `voices cleaned up after release (${e.voices})`);
await p.evaluate(() => __handfx.sfx.setEnabled(false));
ok(await p.evaluate(() => __handfx.sfx.voiceCount === 0), 'disabling frees all voices');
await b.close();
console.log(errs.join('\n') || 'no errors'); process.exit(fails.length || errs.length ? 1 : 0);
