import test from 'node:test';
import assert from 'node:assert/strict';
import { placeHand, POSES } from '../src/dev/syntheticHands.js';
import { GestureManager } from '../src/gestureManager.js';

const W = 1280, H = 720, SIZE = { W, H }, DT = 1 / 60;

function hand(id, pose, cx, cy = 400, o = {}) {
  const r = placeHand(POSES[pose], { cx, cy, size: 1500, ...o });
  const img = r.landmarks.map((p) => ({ x: p.x * W, y: p.y * H }));
  const S = Math.hypot(img[0].x - img[9].x, img[0].y - img[9].y);
  const ids = [0, 5, 9, 13, 17];
  const palm = { x: ids.reduce((s, i) => s + img[i].x, 0) / 5, y: ids.reduce((s, i) => s + img[i].y, 0) / 5 };
  return { id, img, world: r.worldLandmarks, S, palm, dir: { x: 0, y: -1 }, vel: { x: 0, y: 0 }, speed: 0 };
}

// Drives the manager for `frames` frames; make(i) returns the hands for that frame.
function run(gm, frames, make, t0 = 0) {
  const events = [];
  for (let i = 0; i < frames; i++) events.push(...gm.update(make(i), t0 + i * DT, SIZE).map((e) => ({ ...e, frame: i })));
  return events;
}
const of = (ev, type, gesture) => ev.filter((e) => e.type === type && e.gesture === gesture);

test('a held peace sign starts once, is held every frame, then releases once', () => {
  const gm = new GestureManager();
  const ev = run(gm, 90, (i) => (i < 60 ? [hand(1, 'peace', 640)] : [hand(1, 'fist', 640)]));
  assert.equal(of(ev, 'gestureStarted', 'peace').length, 1);
  assert.equal(of(ev, 'gestureReleased', 'peace').length, 1);
  assert.ok(of(ev, 'gestureHeld', 'peace').length >= 50);
  assert.equal(of(ev, 'gestureStarted', 'fist').length, 1);
});

test('a 2-frame flicker does not start a gesture (dwell time)', () => {
  const gm = new GestureManager();
  const ev = run(gm, 40, (i) => [hand(1, i >= 10 && i < 12 ? 'peace' : 'open_palm', 640)]);
  assert.equal(of(ev, 'gestureStarted', 'peace').length, 0);
  assert.equal(of(ev, 'gestureStarted', 'open_palm').length, 1);
});

test('a short dropout of the gesture does not release it (release dwell)', () => {
  const gm = new GestureManager();
  const ev = run(gm, 80, (i) => [hand(1, i >= 40 && i < 43 ? 'fist' : 'peace', 640)]);
  assert.equal(of(ev, 'gestureReleased', 'peace').length, 0);
  assert.equal(of(ev, 'gestureStarted', 'peace').length, 1);
});

test('hand disappearing gives gestureLost after the grace period', () => {
  const gm = new GestureManager();
  const ev = run(gm, 120, (i) => (i < 40 ? [hand(1, 'fist', 640)] : []));
  const lost = of(ev, 'gestureLost', 'fist');
  assert.equal(lost.length, 1);
  assert.ok(lost[0].frame >= 40 + 0.25 / DT - 2, `lost too early at frame ${lost[0].frame}`);
  assert.equal(of(ev, 'gestureLost', 'hand_visible').length, 1);
});

test('hand returning within the grace period keeps its gesture', () => {
  const gm = new GestureManager();
  const ev = run(gm, 100, (i) => (i >= 40 && i < 50 ? [] : [hand(1, 'fist', 640)]));
  assert.equal(of(ev, 'gestureLost', 'fist').length, 0);
  assert.equal(of(ev, 'gestureStarted', 'fist').length, 1);
});

test('two thumbs up triggers the pair gesture once and releases it', () => {
  const gm = new GestureManager();
  const ev = run(gm, 90, (i) => (i < 60 ? [hand(1, 'thumb_up', 400), hand(2, 'thumb_up', 880)] : [hand(1, 'open_palm', 400), hand(2, 'open_palm', 880)]));
  assert.equal(of(ev, 'gestureStarted', 'double_thumbs_up').length, 1);
  assert.equal(of(ev, 'gestureReleased', 'double_thumbs_up').length, 1);
  assert.equal(of(ev, 'gestureStarted', 'thumb_up').length, 2); // one per hand
});

test('losing one hand ends the pair gesture with gestureLost', () => {
  const gm = new GestureManager();
  const ev = run(gm, 100, (i) => (i < 50 ? [hand(1, 'peace', 400), hand(2, 'peace', 880)] : [hand(1, 'peace', 400)]));
  assert.equal(of(ev, 'gestureStarted', 'double_peace').length, 1);
  assert.equal(of(ev, 'gestureLost', 'double_peace').length, 1);
});

test('swipe: fast horizontal open-palm travel fires once with the right direction', () => {
  const gm = new GestureManager();
  const ev = run(gm, 90, (i) => [hand(1, 'open_palm', i < 30 ? 200 : Math.min(200 + (i - 30) * 40, 1100))]);
  const right = of(ev, 'gestureStarted', 'swipe_right');
  assert.equal(right.length, 1);
  assert.equal(of(ev, 'gestureStarted', 'swipe_left').length, 0);
  assert.equal(right[0].instant, true);
});

test('slow movement is not a swipe', () => {
  const gm = new GestureManager();
  const ev = run(gm, 120, (i) => [hand(1, 'open_palm', 300 + i * 3)]);
  assert.equal(of(ev, 'gestureStarted', 'swipe_right').length, 0);
});

test('clap: open palms closing fast triggers once, with cooldown', () => {
  const gm = new GestureManager();
  const ev = run(gm, 90, (i) => {
    const gap = i < 40 ? 420 : Math.max(420 - (i - 40) * 70, 70);
    return [hand(1, 'open_palm', 640 - gap / 2), hand(2, 'open_palm', 640 + gap / 2)];
  });
  assert.equal(of(ev, 'gestureStarted', 'clap').length, 1);
});

test('hands resting still do not clap', () => {
  const gm = new GestureManager();
  const ev = run(gm, 120, () => [hand(1, 'open_palm', 560), hand(2, 'open_palm', 720)]);
  assert.equal(of(ev, 'gestureStarted', 'clap').length, 0);
});

test('every event carries the structured fields effects need', () => {
  const gm = new GestureManager();
  const ev = run(gm, 30, () => [hand(7, 'point', 640)]);
  const s = of(ev, 'gestureStarted', 'point')[0];
  assert.ok(s && s.handId === 7 && s.hand && Number.isFinite(s.pos.x) && s.conf > 0.6);
  assert.ok(of(ev, 'gestureHeld', 'point')[0].held >= 0);
});
