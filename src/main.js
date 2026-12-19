// Hand FX: wires camera -> tracking -> gestures -> effects -> canvas -> recorder, and the UI.
// Inference and rendering are decoupled: tracking runs on new video frames (requestVideoFrameCallback when
// available), rendering runs every animation frame with delta time and reads the latest tracked hands.
import { Look } from './fx/look.js';
import { Tracker, withTimeout } from './tracker.js';
import { Camera, friendlyCameraError } from './camera.js';
import { HandPipeline } from './hands.js';
import { GestureManager } from './gestureManager.js';
import { EffectEngine } from './effectEngine.js';
import { EFFECT_BY_ID, PRESETS } from './effectRegistry.js';
import { Recorder, stageSize, screenshot, recordingSupported, pickFormat } from './record.js';
import { loadSettings, saveSettings, DEFAULTS } from './settings.js';
import { NameTag, faceBoxToCanvas } from './effects/nametag.js';
import { createUI } from './ui.js';
import { LABEL, HUD_SKIP } from './gestureInfo.js';
import { prewarmSprites } from './fx/particles.js';
import { placeHand, POSES } from './dev/syntheticHands.js';
import { Compositor } from './fx/compositor.js';
import { handShape, drawHandShape } from './handFrame.js';
import { sfx } from './audio/sfx.js';
import { debugFlags, drawRealismDebug } from './dev/debugOverlay.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const MOCK = params.has('mock');          // synthetic hands + fake camera, no network: used for automated tests
const MANUAL = params.has('manual');      // mock only: advance time with window.__tick()

const canvas = $('stage'), ctx = canvas.getContext('2d', { alpha: false });
const video = $('cam');
const state = loadSettings();
state.gain ??= 1;

const engine = new EffectEngine();
const manager = new GestureManager();
const look = new Look();
const pipeline = new HandPipeline();
const tracker = new Tracker();
const camera = new Camera(video);
const recorder = new Recorder(canvas);
const nameTag = new NameTag();
const compositor = new Compositor();
const DEBUG = debugFlags(params);          // ?debug=realism: development overlays, never in normal use
let lastHands = [];

engine.loadSettings(state.effects);
engine.setQuality(state.quality);
engine.api.gain = state.gain;
engine.api.notify = (m, ms) => ui && ui.toast(m, ms);
engine.api.video = (c) => { drawBackground(c); if (state.dim > 0) { c.fillStyle = `rgba(5,6,16,${state.dim})`; c.fillRect(0, 0, W, H); } };   // the picture as shown (camera plus dim), drawn into any 2D context at stage size
engine.setSfx(sfx);
sfx.setVolume(state.sfxVolume ?? 0.6); sfx.setEnabled(!!state.sfx);   // silent unless the user turned it on; the context only starts after a click
addEventListener('pointerdown', () => sfx.unlock(), { capture: true });
engine.setEnabled(state.enabled);

const app = { state, engine, devices: [], recording: false, actions: {} };
let ui;
let running = false, ready = false;
let W = 0, H = 0;
let faceBox = null, faceT = -10, meshPts = null, meshT = -10;
let videoAspect = 16 / 9, lastVideoT = -1, inferTick = 0, inferErrors = 0;
const frame = { W: 0, H: 0, u: 1, t: 0, dt: 0, hands: [], face: null, faceMesh: null, mirror: true };
const mapper = { s: 1, dw: 0, dh: 0, ox: 0, oy: 0, mirror: true, pt: null };
mapper.pt = (p) => ({ x: mapper.mirror ? W - (mapper.ox + p.x * mapper.dw) : mapper.ox + p.x * mapper.dw, y: mapper.oy + p.y * mapper.dh });

const clockNow = () => (MANUAL ? virtualNow : performance.now());
let virtualNow = 0;

// ---------- persistence
function persist() {
  state.effects = engine.settings; state.enabled = engine.enabled;
  // In call view the stage is forced to 16:9 and un-mirrored in memory only; never save those over the user's own choices.
  saveSettings(cleanPrev ? { ...state, ...cleanPrev } : state);
}

// ---------- call view: just the picture, full window, for a virtual camera (OBS) in WhatsApp / Meet / Zoom calls.
// The picture is un-mirrored (people on the call must not see backwards text) and 16:9 720p. Press C to switch back.
let cleanPrev = null;
function setClean(on) {
  if (on === !!cleanPrev) return;
  if (on) {
    if (recorder.active) { recorder.stop(); }
    cleanPrev = { mirror: state.mirror, aspect: state.aspect, res: state.res };
    state.mirror = false; state.aspect = '16:9'; state.res = '720p';
  } else { Object.assign(state, cleanPrev); cleanPrev = null; }
  document.body.classList.toggle('clean', on);
  applyStage(); if (ui) ui.renderAll();
}
{
  addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'c' || e.ctrlKey || e.metaKey || e.altKey || !ready) return;
    const t = e.target; if (t && /^(INPUT|SELECT|TEXTAREA)$/.test(t.tagName)) return;
    setClean(!cleanPrev);
  });
}

// ---------- stage size / layout
function applyStage() {
  const { W: w, H: h } = stageSize(state.aspect, state.res);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; engine.resetAll(); }
  W = w; H = h; engine.setSize(W, H); compositor.resize(W, H); fit();
}
function fit() {
  const wrap = $('stageWrap').getBoundingClientRect(), pad = innerWidth >= 1024 ? 0 : 0;
  const k = Math.min((wrap.width - pad) / W, (wrap.height - pad) / H);
  canvas.style.width = `${Math.floor(W * k)}px`; canvas.style.height = `${Math.floor(H * k)}px`;
}
addEventListener('resize', fit);

function updateMapper() {
  const vw = MOCK ? 1280 : video.videoWidth, vh = MOCK ? 720 : video.videoHeight;
  if (!vw || !vh) return false;
  videoAspect = vw / vh;
  const s = Math.max(W / vw, H / vh);
  mapper.s = s; mapper.dw = vw * s; mapper.dh = vh * s; mapper.ox = (W - mapper.dw) / 2; mapper.oy = (H - mapper.dh) / 2;
  mapper.mirror = state.mirror && (MOCK || camera.mirror);
  return true;
}

// ---------- optional models
const wantFace = () => state.nameTag || engine.instances.has('rainstorm') || engine.instances.has('cheek_pinch');
const wantMesh = () => engine.instances.has('cheek_pinch');

// ---------- inference
function infer(nowMs) {
  if (!ready || MOCK) return;
  if (state.quality === 'low' && (inferTick++ & 1)) return; // half rate on Low
  if (video.readyState < 2) return;
  try {
    const res = tracker.detectHands(video, nowMs);
    pipeline.ingest(res, nowMs / 1000, videoAspect);
    inferErrors = 0;
    if (wantFace() && tracker.face && (inferTick & 1) === 0) {
      const f = tracker.detectFace(video, nowMs);
      updateMapper();
      faceBox = faceBoxToCanvas(f, mapper, video.videoWidth); if (faceBox) faceT = nowMs / 1000;
    }
    if (wantMesh() && tracker.mesh && (inferTick % 3) === 0) {
      const r = tracker.detectMesh(video, nowMs), lm = r && r.faceLandmarks && r.faceLandmarks[0];
      if (lm) { updateMapper(); meshPts = lm.map(mapper.pt); meshT = nowMs / 1000; }
    }
  } catch (e) {
    if (++inferErrors === 8) recoverTracker(e);
  }
}
async function recoverTracker(e) {
  console.warn('Tracking kept failing, reinitialising on CPU:', e);
  ui.toast('Tracking stalled. Switching to CPU mode.');
  try { tracker.close(); await tracker.initHands(() => {}, true); inferErrors = 0; } catch (err) { ui.toast('Tracking failed. Reload the page and try again.'); }
}
function scheduleInference() {
  if (MOCK) return;
  if ('requestVideoFrameCallback' in HTMLVideoElement.prototype) {
    const cb = (now) => { if (!running) return; infer(now); video.requestVideoFrameCallback(cb); };
    video.requestVideoFrameCallback(cb);
  } else {
    infer.fallback = true; // rAF loop below calls infer when the video time advanced
  }
}

// ---------- mock hands (tests only)
const mock = { hands: [], face: null, t: 0 };
if (MOCK) {
  window.__mock = {
    // hands: [{pose, cx, cy, size, rot}] in 1280x720 video pixels; face: {cx, top, w, h} in canvas px
    set(hands, face = null) { mock.hands = hands || []; mock.face = face; },
    poses: Object.keys(POSES),
  };
}
function mockIngest(nowMs) {
  const landmarks = [], worldLandmarks = [];
  for (const h of mock.hands) { const r = placeHand(POSES[h.pose], { cx: h.cx, cy: h.cy, size: h.size ?? 1500, rot: h.rot ?? 0, pitch: h.pitch ?? 0, videoW: 1280, videoH: 720 }); if (h.tweak) for (const [i, [x, y]] of Object.entries(h.tweak)) r.landmarks[i] = { ...r.landmarks[i], x: x / 1280, y: y / 720 }; landmarks.push(r.landmarks); worldLandmarks.push(r.worldLandmarks); }
  pipeline.ingest({ landmarks, worldLandmarks }, nowMs / 1000, 16 / 9);
  if (mock.face) { faceBox = mock.face; faceT = nowMs / 1000; }
}

// ---------- render
let prevMs = 0, fpsAcc = 0, fpsN = 0, statAcc = 0, lastHandCount = -1;
function drawBackground(c = ctx) {
  if (MOCK) {
    const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#2a2d33'); g.addColorStop(1, '#1c1d21');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,.06)'; for (let x = 0; x < W; x += 80) c.fillRect(x, 0, 2, H);
    const bars = ['#e0457b', '#35c4a0', '#e0b13a', '#4a7bd9']; bars.forEach((col, i) => { c.fillStyle = col; c.globalAlpha = 0.5; c.fillRect(W * (0.1 + i * 0.22), H * 0.7, W * 0.14, H * 0.2); c.globalAlpha = 1; });
    c.fillStyle = 'rgba(255,255,255,.1)'; c.beginPath(); c.ellipse(W / 2, H * 0.52, W * 0.13, W * 0.17, 0, 0, Math.PI * 2); c.fill();
    // Synthetic skin so occlusion is visible in tests: same landmarks as the mask, slightly fatter, like a real hand.
    c.fillStyle = c.strokeStyle = '#c28a68';
    for (const h of lastHands) drawHandShape(c, handShape(h.img, h.frame.unit, 1.08));
    return;
  }
  c.save();
  if (mapper.mirror) { c.translate(W, 0); c.scale(-1, 1); }
  c.drawImage(video, mapper.ox, mapper.oy, mapper.dw, mapper.dh);
  c.restore();
}

function render(nowMs) {
  const dt = Math.min(Math.max((nowMs - prevMs) / 1000, 0), 0.1); prevMs = nowMs;
  const now = nowMs / 1000;
  if (MOCK) mockIngest(nowMs);
  else if (infer.fallback && video.currentTime !== lastVideoT) { lastVideoT = video.currentTime; infer(nowMs); }
  if (!updateMapper()) return;

  const hands = pipeline.project(mapper, now); lastHands = hands;
  const events = manager.update(hands, now, { W, H });
  if (events.length) {
    engine.dispatch(events, now);
    for (const e of events) if (e.type === 'gestureStarted' && !HUD_SKIP.has(e.gesture)) ui.showGesture(LABEL[e.gesture] || e.gesture);
  }
  frame.W = W; frame.H = H; frame.u = engine.api.u; frame.t = now; frame.dt = dt; frame.hands = hands; frame.mirror = mapper.mirror;
  frame.face = now - faceT < 0.6 ? faceBox : null;
  frame.faceMesh = now - meshT < 0.5 ? meshPts : null;
  engine.update(dt, frame);

  ctx.save();
  const sh = engine.shakeOffset();
  if (sh) { ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.translate(sh.x, sh.y); }
  drawBackground();
  if (state.dim > 0) { ctx.fillStyle = `rgba(5,6,16,${state.dim})`; ctx.fillRect(0, 0, W, H); }
  engine.api.light.probe(canvas, W, H);
  compositor.update(hands, dt);
  engine.draw(ctx, frame, 'behind');
  if (engine.needsForeground) {
    compositor.foreground(ctx, (c) => { drawBackground(c); if (state.dim > 0) { c.fillStyle = `rgba(5,6,16,${state.dim})`; c.fillRect(0, 0, W, H); } }, now);
  }
  engine.draw(ctx, frame, 'front');
  compositor.spill(ctx, engine.api.light);
  engine.post(ctx, frame);
  ctx.restore();
  lookPass(dt);

  if (state.nameTag) {
    nameTag.update(frame.face, dt, now);
    nameTag.draw(ctx, state.tagText.trim(), now);
  }
  if (state.showDebug && !recorder.active) drawDebug(hands);
  if (DEBUG && !recorder.active) {
    if (DEBUG.has('mask')) compositor.debugMask(ctx);
    drawRealismDebug(ctx, frame, DEBUG, { layers: [...engine.instances].map(([id, i]) => `${id}: ${i.layers.join('+')}${i.active ? '' : ' (idle)'}`) });
  }

  fpsAcc += dt; fpsN++; statAcc += dt;
  if (fpsAcc > 0.5) { ui.setFps(Math.round(fpsN / fpsAcc)); fpsAcc = fpsN = 0; }
  if (statAcc > 0.25) {
    statAcc = 0;
    if (hands.length !== lastHandCount) {
      lastHandCount = hands.length;
      ui.setStatus({ ok: hands.length ? true : null, text: hands.length ? `${hands.length} hand${hands.length > 1 ? 's' : ''}` : 'Show your hands' });
    }
    if (recorder.active) ui.setRecording(true, recorder.elapsed);
  }
}
// Bloom only runs while an effect is on screen, so the plain camera picture is never hazed and idle frames cost nothing.
function lookPass(dt) {
  look.enabled = state.bloom !== false && !(DEBUG && DEBUG.has('nobloom'));
  let on = false; for (const i of engine.instances.values()) if (i.active) { on = true; break; }
  if (!on) return;
  look.apply(ctx, W, H, 1);
  look.govern(dt);
}
function drawDebug(hands) {
  ctx.fillStyle = '#22d3ee';
  for (const h of hands) { for (const p of h.img) { ctx.beginPath(); ctx.arc(p.x, p.y, 3 * engine.api.u + 1, 0, 6.3); ctx.fill(); } }
  ctx.fillStyle = '#fff'; ctx.font = `${14 * engine.api.u + 8}px system-ui`;
  ctx.fillText(`${tracker.info.delegate || (MOCK ? 'mock' : '?')} · ${[...manager.hands.values()].map((x) => x.active?.id || '-').join(',')}`, 12, H - 14);
}

function loop(nowMs) { if (!running) return; requestAnimationFrame(loop); render(nowMs); }

// Deterministic stepping for automated tests (mock + manual only).
if (MOCK && MANUAL) window.__tick = (n = 1, stepMs = 1000 / 60) => { for (let i = 0; i < n; i++) { virtualNow += stepMs; render(virtualNow); } };

// ---------- actions
const actions = app.actions;
actions.callView = () => setClean(true);
actions.set = (key, val) => {
  state[key] = val;
  if (key === 'quality') engine.setQuality(val);
  if (key === 'gain') engine.api.gain = val;
  if (key === 'sfxVolume') sfx.setVolume(val);
  if (key === 'sfx') { sfx.unlock(); sfx.setEnabled(!!val); sfx.unlock(); if (val) sfx.chime({ notes: [0, 7], gap: 0.08, gain: 0.12 }); }   // called from the toggle click, so the browser allows audio
  if (key === 'aspect' || key === 'res') { if (recorder.active) { ui.toast('Stop recording first.'); state[key] = key === 'aspect' ? state.aspect : state.res; return; } applyStage(); }
  if (key === 'mic' && val && !navigator.mediaDevices?.getUserMedia) { state.mic = false; ui.toast('Microphone is not available in this browser.'); }
  if (key === 'nameTag' && val) tracker.initFace().then((ok) => { if (!ok) ui.toast('Name tag needs the face model, which failed to load. Check your connection.'); });
  persist();
};
actions.setEffect = (id, key, val) => { engine.settingsFor(id)[key] = val; persist(); };
actions.resetEffect = (id) => { const d = EFFECT_BY_ID[id], s = engine.settingsFor(id); Object.assign(s, { intensity: 1, hue: null, trigger: null }); for (const o of d.options || []) s[o.key] = o.default; persist(); };
actions.toggleEffect = async (id, on) => {
  const cur = engine.enabled.filter((x) => x !== id);
  state.preset = null;
  engine.setEnabled(on ? [...cur, id] : cur);
  persist(); ui.renderPresets(); ui.renderStrip();
  if (on) await ensureModelsFor(id);
};
async function ensureModelsFor(id) {
  if (MOCK) return;
  if (id === 'cheek_pinch') {
    ui.toast('Loading the face model for Cheek Pinch', 4000);
    const ok = await tracker.initMesh() && await tracker.initFace();
    ui.toast(ok ? 'Cheek Pinch is experimental: pinch on your cheek and pull.' : 'Cheek Pinch needs the face model and it could not load. Check your connection.', 5000);
  } else if (id === 'rainstorm') await tracker.initFace();
}
actions.applyPreset = async (pid) => {
  const p = PRESETS.find((x) => x.id === pid); if (!p) return;
  engine.resetAll();
  for (const [id, over] of Object.entries(p.settings || {})) Object.assign(engine.settingsFor(id), over);
  engine.setEnabled(p.effects); state.preset = pid;
  persist(); ui.renderPresets(); ui.renderStrip();
  for (const id of p.effects) await ensureModelsFor(id);
};
actions.resetAll = () => {
  const keep = state.deviceId;
  Object.assign(state, DEFAULTS, { deviceId: keep, gain: 1 });
  sfx.setEnabled(false); sfx.setVolume(state.sfxVolume); engine.settings = {}; engine.setQuality(state.quality); engine.api.gain = 1; engine.setEnabled(state.enabled); applyStage(); persist(); ui.renderAll();
};
actions.setCamera = async (deviceId) => {
  state.deviceId = deviceId; persist();
  try { await camera.start({ deviceId }); pipeline.reset(); manager.reset(); } catch (e) { ui.toast(friendlyCameraError(e).msg); }
};
actions.flip = async () => {
  const list = app.devices;
  try {
    if (list.length > 1) { const i = Math.max(0, list.findIndex((d) => d.deviceId === camera.deviceId)); await camera.start({ deviceId: list[(i + 1) % list.length].deviceId }); }
    else await camera.start({ facing: camera.facing === 'environment' ? 'user' : 'environment' });
    pipeline.reset(); manager.reset();
  } catch (e) { ui.toast(friendlyCameraError(e).msg); }
};

// ---------- recording
let counting = false, countTimer = 0;
async function toggleRecord() {
  if (recorder.active) { recorder.stop(); return; }
  if (counting) { clearTimeout(countTimer); counting = false; ui.setCountdown(null); return; }
  if (!recordingSupported()) { ui.toast('Recording is not supported in this browser. Try Chrome, Edge or Safari 14.1+.', 5000); return; }
  if (state.mic) { try { const s = await navigator.mediaDevices.getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); } catch { state.mic = false; ui.toast('Microphone permission was denied, recording without sound.'); } }
  counting = true;
  for (let n = state.countdown; n > 0 && counting; n--) { ui.setCountdown(n); await new Promise((r) => { countTimer = setTimeout(r, 1000); }); }
  if (!counting) return;
  counting = false; ui.setCountdown(null);
  try {
    recorder.onStop = ({ blob, ext }) => { app.recording = false; ui.setRecording(false); Recorder.download(blob, `hand-fx-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.${ext}`); ui.toast(`Saved as .${ext}. Check your downloads.`); ui.refreshSettings(); };
    await recorder.start({ fps: state.fps, res: state.res, mic: state.mic, mixAudio: (m) => sfx.recordingTap(m), maxSeconds: state.maxSeconds });
    app.recording = true; ui.setRecording(true, 0); ui.refreshSettings();
    const f = pickFormat(state.mic || sfx.active); if (f && f.ext === 'webm') ui.toast('This browser records WebM (MP4 is not available).', 3500);
  } catch (e) { app.recording = false; ui.setRecording(false); ui.toast(`Could not start recording: ${e.message || e}`, 5000); }
}
async function takeShot() { await screenshot(canvas, `hand-fx-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.png`); ui.toast('Screenshot saved.'); }

// ---------- start / stop
async function start() {
  ui.showStart({ mode: 'loading', msg: MOCK ? 'Starting test mode…' : 'Starting the camera and loading the hand tracker' });
  try {
    if (!MOCK) {
      let camOk = false, trkOk = false;
      const note = () => ui.showStart({ mode: 'loading', msg: camOk ? 'Camera ready. Loading the hand tracker' : trkOk ? 'Hand tracker ready. Waiting for the camera (allow it if your browser asks)' : 'Starting the camera and loading the hand tracker' });
      const cam = withTimeout(camera.start({ deviceId: state.deviceId }), 40000, 'The camera')
        .then((x) => { camOk = true; note(); return x; })
        .catch((e) => { if (/timed out/.test(e.message)) throw Object.assign(new Error('The camera did not start. Look for a permission prompt near the address bar and allow it, and close anything else using the camera (OBS, a call, another tab). Then press Try again.'), { camera: true }); throw Object.assign(new Error(friendlyCameraError(e).msg), { camera: true }); });
      const trk = tracker.initHands((m) => ui.showStart({ mode: 'loading', msg: m }))
        .then((x) => { trkOk = true; note(); return x; })
        .catch((e) => { throw Object.assign(new Error(`The hand tracker could not load (${e?.message || e}). It downloads from cdn.jsdelivr.net and huggingface.co the first time, so it needs an internet connection that allows them (check a VPN, school or work filter, or an ad blocker). Then press Try again.`), { tracker: true }); });
      await Promise.all([cam, trk]);
      app.devices = await camera.devices();
      camera.onEnded = () => { running = false; ui.showStart({ mode: 'error', msg: 'The camera was disconnected. Reconnect it and press Try again.' }); };
      if (wantFace()) tracker.initFace(); // optional, in the background
      if (wantMesh()) tracker.initMesh();
    }
    prewarmSprites();
    ready = true; running = true;
    applyStage(); updateMapper();
    ui.setFlipVisible(MOCK ? false : (app.devices.length > 1 || matchMedia('(pointer: coarse)').matches));
    ui.showStudio(); ui.renderAll();
    ui.setStatus({ ok: null, text: 'Show your hands' }); requestAnimationFrame(fit);
    if (!state.guideSeen) { state.guideSeen = true; persist(); ui.toast('Open the gesture guide with the ? button.', 5000); }
    prevMs = clockNow(); scheduleInference();
    if (!MANUAL) requestAnimationFrame(loop);
    if (params.has('clean')) setClean(true);
  } catch (e) {
    console.error(e);
    camera.stop(); tracker.close(); ready = false; running = false;
    ui.showStart({ mode: 'error', msg: e.message || String(e) });
  }
}
function stopAll() { running = false; ready = false; if (recorder.active) recorder.stop(); camera.stop(); tracker.close(); pipeline.reset(); manager.reset(); engine.resetAll(); }

document.addEventListener('visibilitychange', async () => {
  if (document.hidden) { if (recorder.active) { recorder.stop(); ui.toast('Recording stopped because the tab was hidden.'); } pipeline.reset(); manager.reset(); return; }
  if (ready && !MOCK && camera.track && camera.track.readyState !== 'live') { try { await camera.start({ deviceId: state.deviceId }); } catch (e) { ui.showStart({ mode: 'error', msg: friendlyCameraError(e).msg }); } }
});
addEventListener('pagehide', () => { camera.stop(); });

// ---------- boot
ui = createUI(app);
$('startBtn').addEventListener('click', start);
$('retryBtn').addEventListener('click', start);
$('recBtn').addEventListener('click', toggleRecord);
$('shotBtn').addEventListener('click', takeShot);
$('clearBtn').addEventListener('click', () => { engine.clearAll(); ui.toast('Cleared.', 1200); });
$('flipBtn').addEventListener('click', () => actions.flip());
ui.renderAll();
if (!recordingSupported()) { $('recBtn').title = 'Recording is not supported in this browser'; }
if (MOCK) { $('start').querySelector('.lead').textContent = 'Test mode with a synthetic camera and hands.'; if (params.has('autostart')) start(); }
window.__handfx = { sfx, state, engine, manager, pipeline, compositor, stopAll };
