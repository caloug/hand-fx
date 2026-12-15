# Changelog

## Unreleased - Interface redesign

Changed
- Interface rebuilt with the unslop method: graphite surfaces, Geist and Geist Mono (self-hosted), no gradients, glows or glass blur, one easing curve, one accent (record red, used only for recording).
- Desktop layout: effects live in a docked 320 px sidebar and the stage fills the rest. Phones keep bottom sheets.
- Effect library is a dense list with the trigger in mono text and a switch per row.
- Viewfinder corner brackets and a single readout line combining hand count and current gesture. Overlays are DOM only and never recorded.
- Plainer copy throughout (no ellipses or exclamation marks).
- The effects themselves are unchanged.

## 2.0.0 - Complete product transformation

Added
- Gesture system: single-hand poses (open palm, fist, pinch, point, peace, rock-on, thumbs up/down, L shape), two-hand gestures (heart, two thumbs up/down, two peace, two palms, two pinches), motion gestures (swipe, clap, hands together/apart, cover, approach, fast move). Hand-size-normalised, rotation-invariant, with hysteresis, dwell, cooldowns, stable hand ids and loss recovery. Structured events (`gestureStarted/Held/Released/Lost`) consumed by every effect.
- Effect registry with 19 effects in 7 categories (Trending, Reactions, Magic, Energy, Drawing, Funny, Experimental) and 6 presets (Reactions, Wizard, Neon Creator, Galaxy, Chaos, Celebration). Per-effect intensity, colour, trigger and options.
- New effects: Heart Explosion, Fireworks, Rainstorm, Balloons, Laser Burst, Golden Celebration, Clap Explosion, Fire/Ice/Lightning Hands, Black Hole, Portal, Magic Drawing (5 styles), Finger Lasers, Star Dust, Glitch Transition, Cheek Pinch (experimental).
- Rewritten Energy Ball (no flicker: lightning is re-rolled at a fixed 18 Hz and held) and Hand Trails (style/colour/finger/fade/width options).
- New UI: start screen (privacy, loading, errors), studio HUD, effect library, settings, gesture guide, responsive layouts and touch support, dark premium look.
- Recording: countdown, timer, auto-stop, aspect ratios 9:16 / 1:1 / 16:9 / 4:3, 720p/1080p, 24/30/60 fps, MP4 preferred with WebM fallback, correct extension/MIME, optional microphone (off by default), screenshot. The file contains only camera and effects.
- Camera: device list and switching, visibility handling, reconnect, friendly errors. Tracker: lazy optional models, GPU->CPU fallback and runtime re-initialisation.
- Architecture: modules (`camera`, `tracker`, `hands`, `gestures`, `gestureManager`, `effectEngine`, `effectRegistry`, `record`, `settings`, `ui`), pooled particle system, delta-time rendering, inference decoupled from rendering via `requestVideoFrameCallback`.
- 31 automated tests and optional headless-Chrome end-to-end scripts (`?mock` mode).

Changed
- The old single-file demo effects (pinch burst, fist embers, palm sparkles, energy ball) are replaced by registry effects. The optional name tag is kept (Settings → Name tag).

Verified: synthetic-data tests, headless Chrome screenshots and MP4 recording.
Not yet verified on physical devices: see README "What has and has not been verified".
