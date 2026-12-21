# Hand FX

Real-time hand-gesture effects in your browser. Show a heart or a clap and your webcam turns it into live effects: hearts, fireworks, rain, lasers, fire, lightning, magic drawing, a Kamehameha, a 3D model viewer on your palm, a vanishing act and more. Record it as a video.

- **Private:** video is processed on your device. Nothing is uploaded, there is no analytics and no backend.
- **No build step:** plain ES modules, Canvas 2D, and [MediaPipe Tasks Vision](https://ai.google.dev/edge/mediapipe) for tracking. Works on GitHub Pages.
- **MIT licensed.**

> Live: `https://caloug.github.io/hand-fx/` (after enabling GitHub Pages, see [Deploy](#deploy)).

## Use it in a video call (WhatsApp Web, Meet, Zoom, Discord, Teams)

A web page cannot appear as a camera by itself, so the picture is sent through a virtual camera. Free option on Windows: OBS Studio.

1. Install OBS Studio (obsproject.com). Open it once.
2. In Hand FX, choose your effects, then press Start camera.
3. Open Settings, then press "Open call view" (or press C). Only the picture stays on screen, 16:9, not mirrored, so words are not backwards for the other person. Press C again to get your controls back.
4. In OBS: Sources, + , Window Capture, pick the browser window with Hand FX. Make the OBS canvas 1280x720 (Settings, Video) and stretch the capture to fill it.
5. In OBS press Start Virtual Camera.
6. In the call app, choose "OBS Virtual Camera" as the camera.

You can also open `?clean` on the page address to start straight in call view.

Limits
- WhatsApp Desktop (the Windows app) does not support virtual cameras according to WhatsApp's own help page; OBS Virtual Camera does not show up there. WhatsApp Web in Chrome, Google Meet, Zoom, Discord and Teams are the places to use it. WhatsApp Web with OBS Virtual Camera was not tested here.
- Calls keep using your normal microphone. Hand FX does not touch call audio.
- Only one program can use the real camera at a time: Hand FX uses it, the call app uses the virtual one.

## Sound effects (optional)

Settings > Sound > Sound effects turns on synthesised sounds (whooshes, hums, crackle, zaps, booms, chimes), generated in the browser with no audio files. It is off by default and the page makes no sound and creates no audio context until you switch it on. The volume slider is in the same group. While it is on, the sound is also mixed into recordings (a recording that is already running is not changed). Use headphones: with speakers, the microphone (if you record it) also hears the effects a second time. The sounds have only been checked by automated tests, not by ear.

## About the "trend" effects

Several effects are Hand FX's own live interpretations of looks that circulate on social media (iPhone-style reaction gestures, hand-pinch looks, clap-confetti). Those trends are mostly AI-video templates and Apple's built-in Reactions, not real-time web filters, so this project does not claim to reproduce any of them exactly, and makes no claims about their popularity.

## Gestures and effects

| Effect | Category | Gesture (default) |
|---|---|---|
| Heart Explosion | Reactions | Heart hands (both hands, thumb tips and index tips touching) |
| Fireworks | Reactions | Two thumbs up |
| Rainstorm | Reactions | Two thumbs down |
| Laser Burst | Reactions | Rock-on (horns) |
| Golden Celebration | Reactions | Two peace signs (trigger configurable: heart, clap, hands apart, two thumbs up) |
| Clap Explosion | Energy | Clap |
| Kamehameha | Energy | Two open palms; move apart to grow it; fades out slowly when you let go |
| 3D hologram | Magic | Point to summon a 3D model in the air (one per side of the screen). Pinch it to move it, pinch empty air and drag to spin it, pinch with both hands to resize and twist it, hold a fist next to it to dismiss it |
| Vanish | Magic | Peace sign (toggle). Capture the empty background first in the effect settings; keep the camera still |
| Fire Hands | Magic | Fist |
| Ice Hands | Magic | Open palm |
| Lightning Hands | Magic | Fast hand movement (forked bolts, arcs between fingertips) |
| Black Hole | Magic | Pinch and hold; release to explode |
| Flower bloom | Magic | Open palm (toward the camera, or flat and facing up); light gathers, then a flower blooms on your hand |
| Portal | Magic | L shape (thumb + index); a spinning ring of hot sparks with your own camera picture twisted inside |
| Star Dust | Magic | Any visible hand |
| Magic Drawing | Drawing | Point with the index finger. Styles: neon, fire, lightning, rainbow, galaxy |
| Finger Lasers | Drawing | Point with the index finger |
| Hand Trails | Drawing | Any visible hand. Options: style, colours, fingers, fade, width |
| Skeleton Hands | Drawing | Any visible hand. Draws the 21 tracked joints and bones; Neon, X-ray or Minimal style, optional hand box and palm roll/tilt readout |
| Glitch Transition | Funny | Swipe an open palm sideways, or cover the camera |
| Cheek Pinch | Experimental | Pinch on your cheek and pull (needs the face model) |

Presets: **Reactions, Wizard, Neon Creator, Galaxy, Chaos, Celebration**. Every effect has intensity, colour and effect-specific options in the library (**Tune**). The in-app gesture guide (**?**) lists every gesture and which effects use it.

Also recognised, for building new effects: thumbs down/up, L shape, hands together/apart, hand approaching, swipe left/right, cover.

## Using it

1. Press **Start camera** and allow access. The tracking library and model download once from a CDN / model host (needs internet), then run locally.
2. Pick a preset or open the library to switch effects on and off.
3. Press the red button to record. Options (Settings): format **9:16, 1:1, 16:9, 4:3**, **720p/1080p**, **24/30/60 fps**, countdown, auto-stop, optional microphone (off by default, asks permission). The recording contains only the camera picture and effects, never the interface. MP4 is used where the browser supports it, otherwise WebM, with the matching file extension.
4. The camera button takes a PNG screenshot. The trash button clears drawings.
5. Optional floating name tag above your head (Settings → Name tag) using face detection.

## Run locally

```bash
npm run serve      # python3 -m http.server 8000
```

Open `http://localhost:8000`. The camera needs `https://` or `localhost`.

Optional: to avoid downloading the model at runtime, put the model files next to the app and they are used first:
`assets/hand_landmarker.task` (and optionally `assets/blaze_face_short_range.tflite`, `assets/face_landmarker.task`):

```bash
curl -L -o assets/hand_landmarker.task https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full/resolve/main/hand_landmarker.task
```

## Deploy

GitHub Pages: repo **Settings → Pages → Build and deployment → Deploy from a branch → `main` / root**. No build needed.

## How it works

```
camera.js ──► tracker.js (MediaPipe: hands, face detector, optional face landmarks)
                 │  runs on each new video frame (requestVideoFrameCallback, rAF fallback)
                 ▼
            hands.js   stable ids, One-Euro smoothing, projection to canvas pixels
                 ▼
         gestures.js   pose classification (size/rotation-invariant, world landmarks)
   gestureManager.js   hysteresis, dwell, cooldown, loss recovery -> events:
                       gestureStarted / gestureHeld / gestureReleased / gestureLost
                 ▼
      effectEngine.js  dispatches events to the effects that listen for them
     effectRegistry.js effects, categories, presets (add a file + one line to add an effect)
        effects/*.js   one file per effect, all drawing into the shared canvas
                 ▼
            main.js    render loop with delta time, record.js records the canvas only
```

Rendering and inference are decoupled: tracking runs on new video frames, drawing runs every animation frame from the latest tracked hands. Particles come from one pooled system (no per-frame allocation, hard cap). GPU delegate is tried first with CPU fallback, and tracking re-initialises on CPU if it keeps failing. Quality (Low/Medium/High) scales particle counts and halves the tracking rate on Low.

## Realism architecture

Effects are composited in layers so they can sit between the camera footage and the fingers:
camera, 'behind' effects, hand cut-out from the footage, 'front' effects, light spill. An effect opts in with `layers: ['behind', 'front']` in its definition and receives `draw(ctx, frame, layer)`. Every tracked hand carries `hand.frame` (palm axes, normal, roll, tilt, fingertip anchors, `attach()`). Effects emit light with `api.light.spill(...)`. Open the app with `?debug=realism` to see the axes, fingertip anchors, velocity, hand mask and layer assignments. The mask comes from hand landmarks, so it is approximate; see CHANGELOG for limits.

## Tests

```bash
npm test                # 31 automated tests (Node 18+, no dependencies)
```

- `tests/gestures.test.mjs`: pose classification on synthetic hands (rotations, sizes, noise, pairs).
- `tests/manager.test.mjs`: events, dwell, flicker, dropouts, loss, swipe, clap.
- `tests/engine.test.mjs`: registry integrity, event dispatch, cooldowns, trigger overrides, every effect runs, recording sizes and format probing.
- `tests/e2e/*.mjs` (optional, needs `playwright-core` + Chrome): open `?mock` mode (synthetic hands, fake camera, no network), screenshot every effect, check layouts at 390/430/768/1024/1440 px and record a real MP4/WebM.

`?mock` (add `&manual` to step time with `window.__tick(n)`, `&autostart` to skip the start screen) is a test mode only.

## What has and has not been verified

Automated and verified (3D hologram and Vanish included, on synthetic hands and a synthetic background; STL and STEP loading tested with real files, STEP through the bundled OpenCascade WASM): gesture classification and state machines on **synthetic** hand data; effect code paths; layouts at the five widths above in headless Chrome; MP4 recording in headless Chrome (H.264, correct size, no UI in the frames).

**Needs testing on real devices** (not claimed as tested): thresholds with real hands and real webcams in varied light; actual frame rates on phones and low-end laptops; the live MediaPipe model loading in browsers; Safari / Firefox / iOS recording and camera behaviour; the face detector / landmark model URLs; Cheek Pinch (cheek landmark indices are an unverified assumption, so it is marked **experimental**); microphone recording; camera switching on phones.

## Browser support and troubleshooting

Best in current Chrome and Edge, then Safari 14.1+ (recording falls back to MP4/H.264) and Firefox (WebM). Mobile browsers work but weaker phones should use Quality: Low.

- **Camera blocked:** allow it in the address-bar lock icon, then press *Try again*.
- **Camera busy:** close other tabs or apps using it.
- **Tracker won't load:** needs internet the first time; check content blockers. Or place the model in `assets/` (see above).
- **Low frame rate:** Settings → Quality → Low, 720p, fewer effects on at once.
- **Gestures misfire:** good front light, keep the hand inside the frame, show the full hand. Turn on *Show hand points* in Settings to see what is tracked.
- **No MP4:** your browser records WebM; convert with any video tool if needed.

## 3D hologram and Vanish

- **Hologram**: it stays in the air after you point; the Look option switches between a glowing hologram and the model's own colours. The interaction rules live in `src/model/holo.js` (pure maths, unit-tested). three.js (MIT) and occt-import-js (LGPL-2.1, wraps OpenCascade) are vendored in `vendor/`, so nothing is fetched from a CDN. Loaders are imported only when a model is first shown. Uploaded files are read in the browser, kept in this browser's IndexedDB so they survive a reload, and never sent anywhere. STEP/IGES files are converted to a mesh on load; very large files can take a few seconds.
- **Vanish**: there is no person-segmentation model here. You capture one picture of the empty background (5 second countdown, you step out of the frame); the effect then replaces whatever differs from that picture with it. This needs a fixed camera and steady light, and clothes that match the wall leave holes. The picture is kept in memory only.

## License

MIT

## Credits

- Interface design pass follows the [unslop](https://github.com/heydamir/unslop) skill by Damir Sokolovsky (@heydamir), licensed CC BY 4.0.
- Fonts: Geist and Geist Mono by Vercel, SIL Open Font License 1.1 (`assets/fonts/LICENSE-Geist-OFL.txt`).
- Hand tracking: MediaPipe Tasks Vision by Google.
- 3D: [three.js](https://threejs.org) (MIT) and [occt-import-js](https://github.com/kovacsv/occt-import-js) (LGPL-2.1) with OpenCascade; licences in `vendor/`.
