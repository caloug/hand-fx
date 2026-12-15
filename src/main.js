import { createTrackers, detect } from "./tracker.js";
import { NameTag, faceBoxToCanvas } from "./effects/nametag.js";
import { HandSmoother } from "./smooth.js";
import { TIPS, PinchState, palmCenter, isFist, isOpenPalm } from "./gestures.js";
import { Particles } from "./effects/particles.js";
import { Trails } from "./effects/trails.js";
import { drawEnergyBall } from "./effects/energyBall.js";
import { Recorder } from "./record.js";

const $ = (id) => document.getElementById(id);
const canvas = $("stage"), ctx = canvas.getContext("2d");
const video = $("cam");
const status = $("status");

const particles = new Particles();
const trails = new Trails();
const recorder = new Recorder(canvas);
const smoothers = [new HandSmoother(), new HandSmoother()];
const pinches = [new PinchState(), new PinchState()];
const lastTime = { t: -1 };
const FX_MODES = ["all", "trails", "particles", "ball"];
let fxMode = 0;

const nameTag = new NameTag();
const tagInput = $("tagInput");
try { tagInput.value = localStorage.getItem("handfx-name") ?? tagInput.value; } catch {}
tagInput.addEventListener("input", () => {
  try { localStorage.setItem("handfx-name", tagInput.value); } catch {}
});
let faceRes = null, newFrames = 0;

let W = 0, H = 0, landmarker, faceDetector;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
  W = canvas.width = Math.round(innerWidth * dpr);
  H = canvas.height = Math.round(innerHeight * dpr);
}
addEventListener("resize", resize);
resize();

// Cover-fit transform from normalized video coords to mirrored canvas pixels.
function mapper() {
  const vw = video.videoWidth, vh = video.videoHeight;
  const s = Math.max(W / vw, H / vh);
  const dw = vw * s, dh = vh * s;
  const ox = (W - dw) / 2, oy = (H - dh) / 2;
  return { s, dw, dh, ox, oy, pt: (p) => ({ x: W - (ox + p.x * dw), y: oy + p.y * dh }) };
}

function drawVideo(m) {
  ctx.save();
  ctx.translate(W, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(video, m.ox, m.oy, m.dw, m.dh);
  ctx.restore();
  ctx.fillStyle = "rgba(5,6,16,0.35)"; // slight darken so glow pops
  ctx.fillRect(0, 0, W, H);
}

let prev = performance.now(), fpsAcc = 0, fpsN = 0;
let hands = []; // latest smoothed hands in canvas pixels

function frame(nowMs) {
  requestAnimationFrame(frame);
  const dt = Math.min((nowMs - prev) / 1000, 0.1);
  prev = nowMs;
  const now = nowMs / 1000;
  if (!video.videoWidth) return;

  const m = mapper();
  const res = detect(landmarker, video, lastTime);
  if (res) {
    hands = res.landmarks.slice(0, 2).map((lm, i) => smoothers[i].apply(lm, dt).map(m.pt));
    // Faces move slowly, so detect on every other camera frame to save time.
    if (faceDetector && ++newFrames % 2 === 0) faceRes = faceDetector.detectForVideo(video, nowMs);
  }
  nameTag.update(faceBoxToCanvas(faceRes, m, video.videoWidth), dt, now);
  faceRes = null; // use each result once; the tag fades out if faces stop arriving

  drawVideo(m);

  const fx = FX_MODES[fxMode];
  const useTrails = fx === "all" || fx === "trails";
  const useParticles = fx === "all" || fx === "particles";
  const useBall = fx === "all" || fx === "ball";

  hands.forEach((p, i) => {
    if (useTrails) TIPS.forEach((t) => trails.push(`${i}-${t}`, p[t].x, p[t].y, now));
    const pinch = pinches[i].update(p);
    if (useParticles) {
      if (pinch.started) particles.emit(pinch.point.x, pinch.point.y, 40, 220, 200);
      if (pinch.down) particles.emit(pinch.point.x, pinch.point.y, 3, 80, 300);
      if (pinch.released) particles.emit(pinch.point.x, pinch.point.y, 60, 320, 40);
      if (isFist(p) && Math.random() < 0.2) particles.emit(p[9].x, p[9].y, 4, 120, 20);
      if (isOpenPalm(p) && Math.random() < 0.3) TIPS.forEach((t) => particles.emit(p[t].x, p[t].y, 1, 60, 170));
    }
  });
  pinches.slice(hands.length).forEach((s) => (s.down = false));

  particles.update(dt);
  trails.draw(ctx, now);
  particles.draw(ctx);
  if (useBall && hands.length === 2) drawEnergyBall(ctx, palmCenter(hands[0]), palmCenter(hands[1]), now);
  nameTag.draw(ctx, tagInput.value.trim(), now);

  fpsAcc += dt; fpsN++;
  if (fpsAcc > 0.5) { $("fps").textContent = `${Math.round(fpsN / fpsAcc)} fps`; fpsAcc = fpsN = 0; }
}

async function start() {
  $("startBtn").disabled = true;
  status.textContent = "Loading hand tracker...";
  try {
    ({ hands: landmarker, face: faceDetector } = await createTrackers());
    status.textContent = "Asking for camera...";
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } },
      audio: false,
    });
    video.srcObject = stream;
    await video.play();
    $("start").hidden = true;
    $("hud").hidden = false;
    requestAnimationFrame(frame);
  } catch (e) {
    console.error(e);
    status.textContent = `Could not start: ${e.message || e}`;
    $("startBtn").disabled = false;
  }
}

$("startBtn").addEventListener("click", start);
$("fxBtn").addEventListener("click", (e) => {
  fxMode = (fxMode + 1) % FX_MODES.length;
  e.target.textContent = `Effects: ${FX_MODES[fxMode]}`;
});
$("recBtn").addEventListener("click", (e) => {
  if (recorder.active) { recorder.stop(); e.target.textContent = "Record"; e.target.classList.remove("on"); }
  else { recorder.start(); e.target.textContent = "Stop"; e.target.classList.add("on"); }
});
