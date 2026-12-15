import { FilesetResolver, HandLandmarker } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/vision_bundle.mjs";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";
const MODEL_LOCAL = "./assets/hand_landmarker.task";
const MODEL_REMOTE = "https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full/resolve/main/hand_landmarker.task";

async function create(vision, modelAssetPath, delegate) {
  return HandLandmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath, delegate },
    runningMode: "VIDEO",
    numHands: 2,
  });
}

export async function createTracker() {
  const vision = await FilesetResolver.forVisionTasks(WASM);
  let lastErr;
  // Try the local model first, then the remote one; GPU first, then CPU.
  for (const model of [MODEL_LOCAL, MODEL_REMOTE]) {
    for (const delegate of ["GPU", "CPU"]) {
      try { return await create(vision, model, delegate); } catch (e) { lastErr = e; }
    }
  }
  throw lastErr;
}

export function detect(landmarker, video, lastTime) {
  if (video.readyState < 2 || video.currentTime === lastTime.t) return null;
  lastTime.t = video.currentTime;
  return landmarker.detectForVideo(video, performance.now());
}
