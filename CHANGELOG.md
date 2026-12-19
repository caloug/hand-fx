# Changelog

## Unreleased - Realism phase 2 (look and feel)

Added
- Glow (bloom): a cheap quarter-resolution bloom pass over the finished picture (`src/fx/look.js`), only while an effect is on screen, so the plain camera view is never hazed. Settings > Performance > Glow (bloom) turns it off. Included in recordings.
- Frame-time governor: if frames stay slow it drops the bloom to 1/8 resolution, then switches it off, with lock-outs so it never flaps, and restores it after a long healthy stretch.
- Hand prediction: landmarks are pushed along the wrist velocity by the time since the last detection plus 30 ms (capped at 60 ms), so effects trail the hand less on phones. `pipeline.predict = false` disables it.
- Sound effects (off by default): procedural Web Audio voices in `src/audio/sfx.js` (whoosh, hum, crackle, zap, boom, chime, sparkle; 12-voice cap, soft limiter) with no audio files. Effects declare `sound: { start, hold, release }` in their def and `EffectEngine.setSfx()` plays them (hum pitch and boom size follow hand size, crackle follows hand speed). Settings > Sound has the switch and a volume slider; the audio context is only created after the switch is turned on. Sound is mixed into recordings (with the microphone, if enabled) through a MediaStreamDestination. Untested by ear; only node and headless Chrome checks of voice creation, cap and cleanup.
- Lightning helper `lightning()` / `drawLightning()` (midpoint displacement with branches) and a cached plasma texture helper in `src/fx/draw.js`.

- Call view (press C, Settings > Camera > Open call view, or open `?clean`): hides every control and fills the window with the picture at 16:9 720p, not mirrored, for use with a virtual camera such as OBS in video calls. Your saved size and mirror settings are not changed.

Changed
- Particle physics: particles can inherit a fraction of the emitting hand's velocity, rise with buoyancy, drift on a shared wind (smoothed average hand velocity, about 0.15 s, clamped, zero with no hands) and get random life, drag and size variation (`inherit`, `buoy`, `windK`, `jl`, `jd`, `jit()`, `gauss()` in `src/fx/particles.js`). Fire Hands embers rise and lean with the hand, Ice Hands snow drifts with the air, Star Dust follows hand motion, and heart, clap, black hole, portal, fireworks and golden bursts lean slightly in the direction the hands move. Particle counts and colours are unchanged; particles without the new fields behave exactly as before.
- Lightning Hands: real forked bolts re-rolled at 30 Hz and held between rolls, arcs that jump between neighbouring fingertips, and bolts that stay attached to the fingertip they started from.
- Kamehameha: three plasma textures turning at different speeds over a dim body and a white-hot core, a charge-up that breathes then settles, energy streaming inward while held, forked lightning, and on release a short shock ring, flash and screen shake before the slow fade.

Limits
- Everything above was checked with synthetic hands in headless Chrome (software rendering), never a real webcam or phone. Frame rates, prediction feel and bloom strength still need tuning on real devices.
- Not done from the research list: moving tracking into a web worker, a shared WebGL effects canvas, shader-based heat distortion, and ML hand matting. The hand mask is still built from landmarks.

## Unreleased - Kamehameha, 3D hologram, Vanish

Added
- 3D hologram (effect `model_viewer`): point and a 3D model appears at your fingertip and stays suspended in the air, one per side of the screen. Pinch on it to move it (twist your hand to roll it, let go to fling it), pinch empty air and drag to spin it like a trackball (it keeps turning, then settles into a slow idle turn), pinch with both hands to resize and twist it, hold a fist next to it to dismiss it. Look: glowing hologram (additive surface, bright edges or mesh, projector ring) or the model's own colours. Upload STL, STEP/STP, IGES, BREP, OBJ, GLB/glTF or PLY in the effect settings (stored locally, never uploaded). The WebGL canvas is drawn onto the stage, so recordings include it.
- New gesture `flat_palm` (open hand, palm horizontal; no effect uses it by default). `open_palm` now means an open hand facing the camera, which also stops two flat palms from counting as the two-palm gesture.
- Vanish (effect `vanish`): peace sign toggles an invisibility dissolve over a captured background picture, with a glowing dissolve edge. Dissolve time and sensitivity are options.
- Vendored three.js 0.187 and occt-import-js (about 9.7 MB) in `vendor/`.

- Skeleton Hands (effect `skeleton_hands`): draws the tracked hand skeleton, 21 joints and 21 bones, over your hands. Styles: Neon (glowing per-finger colours), X-ray, Minimal. Joints nearer the camera than the wrist are drawn bigger and brighter. Optional hand box and a palm roll/tilt readout. Included in recordings.

Changed
- Portal rebuilt: a wobbling, glowing rim whose colours sweep around it, an inside with a drifting vanishing point, tunnel rings rushing toward you, spiral arms, streaming stars and a pulsing core, an opening shockwave with a burst of sparks, and a slower closing spin. It is larger and grows as you spread your thumb and index finger. New Colours option: orange and blue, green or purple.
- Energy Ball is now Kamehameha and fades out slowly when you let go (fade time 1, 2.5 or 5 seconds) instead of vanishing at once. Saved settings are migrated.

Removed
- Balloons (and its peace-sign trigger).

## Unreleased - Realism overhaul, phase 1 (AR foundation)

Added
- `src/handFrame.js`: a local coordinate frame per hand (palm axes, surface normal, roll, tilt, true palm length, fingertip anchors and directions) and `frame.attach(x, y, z)`, which places a point in palm-length units relative to the hand with foreshortening and a gentle weak-perspective scale. Available on every hand as `hand.frame`. Built from the existing smoothed image and world landmarks.
- Depth layers: effects declare `layers: ['behind', 'front']`. The 'behind' layer is drawn first, then the hand is cut out of the camera footage and composited over it (`src/fx/compositor.js`), then the 'front' layer. The cut-out pass runs only while a behind-layer effect is on screen and only over the area the hands cover.
- Hand mask from landmarks: capsules along every finger plus the palm polygon, rendered at quarter resolution (soft edge), smoothed over time with less smoothing when the hand moves fast.
- Camera-aware light (`src/fx/light.js`): the footage is probed on a 32x18 grid every 4th frame for brightness, colour and contrast. Effects emit light with `api.light.spill(x, y, r, hue, strength)`; it is added faintly to the scene and more strongly to skin only. Spill strength follows scene exposure.
- Energy Ball and Portal now draw behind the fingers and light the hands.
- Development overlays: open the page with `?debug=realism` (or a list of `axes,tips,vel,mask,layers`). Off by default, never drawn while recording.
- Tests: hand frame (rotation, tilt, mirroring, degenerate input), light probe, layer dispatch, and a headless occlusion check (`tests/e2e/realism.mjs`).

Limits
- The hand mask is an approximation of the silhouette from landmarks, not a segmentation. It ignores the forearm. Person segmentation is not enabled: the model cannot be downloaded in the build sandbox, so it is not validated. The compositor already accepts a person mask (`setPerson`).
- Whether the palm or the back of the hand faces the camera is not resolved yet. The frame's normal always points toward the viewer.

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
