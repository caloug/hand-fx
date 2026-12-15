import { FilesetResolver, HandLandmarker, FaceDetector } from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/vision_bundle.mjs";

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";
const HAND_LOCAL = "./assets/hand_landmarker.task";
const HAND_REMOTE = "https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full/resolve/main/hand_landmarker.task";
const FACE_LOCAL = "./assets/blaze_face_short_range.tflite";
const FACE_REMOTE = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

// Try each model location, GPU first then CPU, and return the first that loads.
async function firstThatLoads(models, make) {
  let lastErr;
  for (const model of models) {
    for (const delegate of ["GPU", "CPU"]) {
      try { return await make(model, delegate); } catch (e) { lastErr = e; }
    }
  }
  throw lastErr;
}

export async function createTrackers() {
  const vision = await FilesetResolver.forVisionTasks(WASM);

  const hands = await firstThatLoads([HAND_LOCAL, HAND_REMOTE], (modelAssetPath, delegate) =>
    HandLandmarker.createFromOptions(vision, {
      baseOptions: { modelAssetPath, delegate },
      runningMode: "VIDEO",
      numHands: 2,
    }));

  // Face detection is optional: if it fails, the hand effects still work.
  let face = null;
  try {
    face = await firstThatLoads([FACE_LOCAL, FACE_REMOTE], (modelAssetPath, delegate) =>
      FaceDetector.createFromOptions(vision, {
        baseOptions: { modelAssetPath, delegate },
        runningMode: "VIDEO",
      }));
  } catch (e) {
    console.warn("Face detector failed to load:", e);
  }
  return { hands, face };
}

export function detect(landmarker, video, lastTime) {
  if (video.readyState < 2 || video.currentTime === lastTime.t) return null;
  lastTime.t = video.currentTime;
  return landmarker.detectForVideo(video, performance.now());
}
