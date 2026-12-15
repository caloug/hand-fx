// Optional end-to-end check in headless Chrome using ?mock (synthetic hands, no camera, no network).
// Usage: npm i playwright-core (anywhere), run `npm run serve`, then:
//   PW_DIR=/path/with/node_modules BASE=http://localhost:8000 OUT=./e2e-out node tests/e2e/effects.mjs
import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire((process.env.PW_DIR || process.cwd()) + '/');
const { chromium } = require('playwright-core');
const BASE = process.env.BASE || 'http://localhost:8000', OUT = process.env.OUT || './e2e-out';
fs.mkdirSync(OUT, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox','--use-gl=swiftshader'] });
const p = await b.newPage({ viewport: { width: 560, height: 900 } });
const errs = []; p.on('pageerror', e => errs.push('PAGEERR ' + e.message)); p.on('console', m => { if (m.type()==='error' && !/404/.test(m.text())) errs.push('CONSOLE ' + m.text()); });
await p.goto(BASE + '/index.html?mock&manual&autostart', { waitUntil: 'load' });
await p.waitForTimeout(600);
await p.addStyleTag({ content: '#studio,#toast{display:none!important}' });
const scenarios = await p.evaluate(async () => {
  const { placeHand, POSES } = await import('/src/dev/syntheticHands.js');
  window.__ph = { placeHand, POSES };
  return true;
});
const SC = {
  heart_explosion: { frames: 75, shot: [70], f: `(i)=>{ if(i>50) return []; const S=1100*0.215; const mk=(cx,dx)=>({pose:'fist',cx,cy:430,size:1100,tweak:{4:[640+dx,500],8:[640+dx,500-0.9*S*1]}}); return [mk(560,-4),mk(720,4)]; }` },
  fireworks: { frames: 150, shot: [140], f: `()=>[{pose:'thumb_up',cx:480,cy:430,size:1100},{pose:'thumb_up',cx:800,cy:430,size:1100}]` },
  rainstorm: { frames: 170, shot: [165], f: `()=>[{pose:'thumb_up',cx:480,cy:330,size:1100,rot:180},{pose:'thumb_up',cx:800,cy:330,size:1100,rot:180}]`, face: true },
  balloons: { frames: 150, shot: [145], f: `()=>[{pose:'peace',cx:640,cy:480,size:1100}]` },
  laser_burst: { frames: 40, shot: [35], f: `()=>[{pose:'rock',cx:560,cy:480,size:1100,rot:-15},{pose:'rock',cx:760,cy:480,size:1100,rot:15}]` },
  golden_celebration: { frames: 70, shot: [65], f: `()=>[{pose:'peace',cx:480,cy:430,size:1100},{pose:'peace',cx:800,cy:430,size:1100}]` },
  clap_explosion: { frames: 60, shot: [52], f: `(i)=>{ const gap = i<20?420:Math.max(420-(i-20)*70,70); return [{pose:'open_palm',cx:640-gap/2,cy:430,size:1100},{pose:'open_palm',cx:640+gap/2,cy:430,size:1100}]; }` },
  energy_ball: { frames: 60, shot: [58], f: `()=>[{pose:'open_palm',cx:450,cy:430,size:1100},{pose:'open_palm',cx:830,cy:430,size:1100}]` },
  fire_hands: { frames: 60, shot: [55], f: `()=>[{pose:'fist',cx:640,cy:430,size:1100}]` },
  ice_hands: { frames: 60, shot: [55], f: `()=>[{pose:'open_palm',cx:640,cy:430,size:1100}]` },
  lightning_hands: { frames: 60, shot: [55], f: `(i)=>[{pose:'open_palm',cx:640+Math.sin(i*0.5)*350,cy:430,size:1100}]` },
  black_hole: { frames: 130, shot: [90, 126], f: `(i)=>i<100?[{pose:'pinch',cx:640,cy:430,size:1100}]:[{pose:'open_palm',cx:640,cy:430,size:1100}]` },
  portal: { frames: 60, shot: [55], f: `()=>[{pose:'l_shape',cx:640,cy:450,size:1100}]` },
  magic_drawing: { frames: 120, shot: [118], f: `(i)=>[{pose:'point',cx:640+Math.cos(i*0.1)*260,cy:420+Math.sin(i*0.1)*140,size:1100}]`, styles: ['neon','fire','lightning','rainbow','galaxy'] },
  finger_lasers: { frames: 50, shot: [45], f: `()=>[{pose:'point',cx:640,cy:480,size:1100,rot:20}]` },
  hand_trails: { frames: 70, shot: [65], f: `(i)=>[{pose:'open_palm',cx:640+Math.sin(i*0.12)*300,cy:430+Math.cos(i*0.2)*80,size:1100}]` },
  star_dust: { frames: 70, shot: [65], f: `(i)=>[{pose:'open_palm',cx:640+Math.sin(i*0.12)*300,cy:430,size:1100}]` },
  glitch: { frames: 50, shot: [12, 16, 20], f: `(i)=>[{pose:'open_palm',cx:200+i*30,cy:430,size:1100}]` },
  cheek_pinch: { frames: 40, shot: [35], f: `()=>[{pose:'pinch',cx:640,cy:430,size:1100}]` },
};
const results = {};
for (const [id, sc] of Object.entries(SC)) {
  const styles = sc.styles || [null];
  for (const style of styles) {
    const tag = style ? `${id}_${style}` : id;
    const info = await p.evaluate(async ({ id, sc, style }) => {
      const H = window.__handfx, f = eval(sc.f);
      H.engine.resetAll(); H.manager.reset(); H.pipeline.reset();
      H.engine.setEnabled([id]); if (style) H.engine.settingsFor(id).style = style;
      __mock.set([]); __tick(20);
      const shots = []; let maxMs = 0, t0 = performance.now(), total = 0;
      for (let i = 0; i < sc.frames; i++) {
        __mock.set(f(i), sc.face ? { cx: 360, top: 380, w: 260, h: 320 } : null);
        const a = performance.now(); __tick(1); const d = performance.now() - a; maxMs = Math.max(maxMs, d); total += d;
        if (sc.shot.includes(i)) { shots.push(i); await new Promise(r => requestAnimationFrame(r)); window.__snap = window.__snap || {}; window.__snap[i] = document.getElementById('stage').toDataURL('image/png'); }
      }
      return { avg: +(total / sc.frames).toFixed(2), maxMs: +maxMs.toFixed(1), pool: H.engine.pool.alive ?? null, snaps: Object.keys(window.__snap || {}) };
    }, { id, sc, style });
    // save snapshots of the stage canvas itself (full res, no UI)
    for (const i of sc.shot) {
      const data = await p.evaluate((i) => window.__snap[i], i);
      fs.writeFileSync(`${OUT}/${tag}_${i}.png`, Buffer.from(data.split(',')[1], 'base64'));
    }
    await p.evaluate(() => { window.__snap = {}; });
    results[tag] = info;
  }
}
console.log(JSON.stringify(results, null, 0));
console.log(errs.join('\n') || 'no errors');
await b.close();
