# Hand FX

Webcam hand-tracking animations in the browser. No backend, no build step. Your video never leaves your device.

Built with [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe) (hand landmarks) and plain Canvas 2D.

## Gestures

| Gesture | Effect |
|---|---|
| Move fingers | Glowing trails on all 5 fingertips |
| Pinch | Particle burst on pinch, sparkles while held, bigger burst on release |
| Fist | Embers from the fist |
| Open palm | Sparkles from the fingertips |
| Two hands | Energy ball between the palms, grows with distance |
| Your face | Floating name tag above your head (type any text in the box at the top, empty hides it) |

Buttons: **Effects** cycles all / trails / particles / ball. **Record** saves a clip of the canvas (MP4 or WebM depending on browser, no audio).

## Run it

1. Download the model once: `curl -L -o assets/hand_landmarker.task https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full/resolve/main/hand_landmarker.task`
2. Serve the folder: `python -m http.server 8000`
3. Open `http://localhost:8000` and click **Start camera**.

Camera access needs `https` or `localhost`. GitHub Pages is https.

If the model file is missing, the app falls back to loading it from Hugging Face.

## Structure

- `src/tracker.js` MediaPipe setup for hands and face (pinned 1.4.0, GPU then CPU fallback)
- `src/smooth.js` One Euro filter per landmark
- `src/gestures.js` pinch (with hysteresis), fist, open palm, palm center
- `src/effects/` one file per effect
- `src/record.js` canvas recording

## Ideas to add

Swipe to change effect, clap burst, pinch-to-draw lines, Three.js layer for a 3D object in your palm, glitch strip between two pinched hands.

## License

MIT
