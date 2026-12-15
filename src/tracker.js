// MediaPipe Tasks Vision wrapper. The library is imported lazily so the rest of the app (and ?mock mode)
// works without network. Model files load from ./assets/ first, then from the remote URL.
const VERSION = '1.4.0';
const BUNDLE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/vision_bundle.mjs`;
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
export const MODELS = {
  hand: ['./assets/hand_landmarker.task', 'https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full/resolve/main/hand_landmarker.task'],
  face: ['./assets/blaze_face_short_range.tflite', 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite'],
  mesh: ['./assets/face_landmarker.task', 'https://huggingface.co/litert-community/MediaPipe-FaceLandmarker/resolve/main/face_landmarker.task'],
};

let libPromise = null;
function lib() { return (libPromise ||= import(/* @vite-ignore */ BUNDLE)); }
let visionPromise = null;
async function vision() { if (!visionPromise) { const m = await lib(); visionPromise = m.FilesetResolver.forVisionTasks(WASM); } return visionPromise; }

// GPU first, CPU as fallback; each model location is tried in order.
async function firstThatLoads(models, make, delegates = ['GPU', 'CPU']) {
  let lastErr;
  for (const model of models) for (const delegate of delegates) {
    try { const obj = await make(model, delegate); return { obj, delegate, model }; } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

export class Tracker {
  constructor() { this.hands = null; this.face = null; this.mesh = null; this.info = { delegate: null }; this.faceFail = false; this.meshFail = false; this.t = -1; }

  async initHands(onStatus = () => {}, forceCpu = false) {
    onStatus('Loading the hand tracker');
    const m = await lib(), v = await vision();
    const r = await firstThatLoads(MODELS.hand, (modelAssetPath, delegate) => m.HandLandmarker.createFromOptions(v, {
      baseOptions: { modelAssetPath, delegate }, runningMode: 'VIDEO', numHands: 2,
      minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5,
    }), forceCpu ? ['CPU'] : ['GPU', 'CPU']);
    this.hands = r.obj; this.info.delegate = r.delegate;
    return r.delegate;
  }

  // Optional pieces never block the app: if they fail, the features that need them are disabled.
  async initFace() {
    if (this.face || this.faceFail) return !!this.face;
    try {
      const m = await lib(), v = await vision();
      this.face = (await firstThatLoads(MODELS.face, (modelAssetPath, delegate) => m.FaceDetector.createFromOptions(v, { baseOptions: { modelAssetPath, delegate }, runningMode: 'VIDEO' }))).obj;
    } catch (e) { console.warn('Face detector unavailable:', e); this.faceFail = true; }
    return !!this.face;
  }
  async initMesh() {
    if (this.mesh || this.meshFail) return !!this.mesh;
    try {
      const m = await lib(), v = await vision();
      this.mesh = (await firstThatLoads(MODELS.mesh, (modelAssetPath, delegate) => m.FaceLandmarker.createFromOptions(v, { baseOptions: { modelAssetPath, delegate }, runningMode: 'VIDEO', numFaces: 1 }))).obj;
    } catch (e) { console.warn('Face landmarker unavailable:', e); this.meshFail = true; }
    return !!this.mesh;
  }

  detectHands(video, tMs) { return this.hands ? this.hands.detectForVideo(video, tMs) : null; }
  detectFace(video, tMs) { return this.face ? this.face.detectForVideo(video, tMs) : null; }
  detectMesh(video, tMs) { return this.mesh ? this.mesh.detectForVideo(video, tMs) : null; }

  close() { for (const k of ['hands', 'face', 'mesh']) { try { this[k]?.close(); } catch {} this[k] = null; } }
}
