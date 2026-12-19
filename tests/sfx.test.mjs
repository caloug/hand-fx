import test from 'node:test';
import assert from 'node:assert/strict';
import { Sfx, pitchForSize, MAX_VOICES } from '../src/audio/sfx.js';
import { SoundBoard } from '../src/audio/effectSounds.js';

// Tiny fake AudioContext: counts nodes, tracks which are connected, lets the test end sources.
function fakeCtx() {
  const log = { created: 0, nodes: [], contexts: 0 };
  const param = (v = 0) => ({ value: v, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} });
  const node = (extra = {}) => { const n = { connected: new Set(), disconnected: false, connect(t) { this.connected.add(t); return t; }, disconnect() { this.disconnected = true; this.connected.clear(); }, ...extra }; log.created++; log.nodes.push(n); return n; };
  const src = (extra) => node({ started: false, stopped: false, start() { this.started = true; }, stop() { this.stopped = true; }, onended: null, frequency: param(440), detune: param(), ...extra });
  const ctx = {
    currentTime: 0, sampleRate: 8000, state: 'suspended', destination: node({ dest: true }), log,
    resume() { this.state = 'running'; return Promise.resolve(); }, suspend() { this.state = 'suspended'; return Promise.resolve(); },
    createGain: () => node({ gain: param(1) }),
    createDynamicsCompressor: () => node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    createBiquadFilter: () => node({ frequency: param(), Q: param(), type: '' }),
    createOscillator: () => src({ type: '' }),
    createBufferSource: () => src({ buffer: null, loop: false }),
    createBuffer: (c, n) => ({ getChannelData: () => new Float32Array(n) }),
    createMediaStreamDestination: () => node({ stream: { getAudioTracks: () => [{}] } }),
    createMediaStreamSource: () => node({}),
    endAll() { for (const n of log.nodes) if (n.onended && !n.ended) { n.ended = true; n.onended(); } },
  };
  return ctx;
}
const make = () => { let ctx; const s = new Sfx({ createContext: () => (ctx = fakeCtx()) }); return { s, get ctx() { return ctx; } }; };

test('disabled: nothing is created and every voice is a no-op', () => {
  const t = make();
  t.s.unlock();
  assert.equal(t.ctx, undefined, 'no AudioContext while disabled');
  for (const v of [t.s.whoosh(), t.s.zap(), t.s.boom(), t.s.chime(), t.s.sparkle(), t.s.hum(), t.s.crackle()]) assert.equal(v, null);
  t.s.update(0.016); assert.equal(t.s.voiceCount, 0);
  assert.equal(t.s.recordingTap(), null);
});

test('enabled before a gesture creates nothing; unlock creates the context, silent master until enabled volume', () => {
  const t = make();
  t.s.setEnabled(true);
  assert.equal(t.ctx, undefined, 'needs a user gesture first');
  assert.equal(t.s.whoosh(), null);
  t.s.unlock();
  assert.ok(t.ctx); assert.equal(t.ctx.state, 'running');
  assert.ok(t.s.whoosh());
});

test('voice cap and cleanup', () => {
  const t = make(); t.s.unlock(); t.s.setEnabled(true);
  const vs = []; for (let i = 0; i < MAX_VOICES + 5; i++) vs.push(t.s.zap());
  assert.equal(t.s.voiceCount, MAX_VOICES);
  assert.equal(vs.filter(Boolean).length, MAX_VOICES);
  const nodes = t.ctx.log.nodes.filter((n) => n !== t.ctx.destination);
  t.ctx.endAll();
  assert.equal(t.s.voiceCount, 0, 'finished voices are released');
  const voiceNodes = nodes.filter((n) => n.started !== undefined || n.gain && n.disconnected !== undefined);
  assert.ok(voiceNodes.filter((n) => n.disconnected).length > 0);
  assert.ok(t.s.zap(), 'room again after cleanup');
});

test('hum and crackle are continuous and stop cleanly', () => {
  const t = make(); t.s.unlock(); t.s.setEnabled(true);
  const h = t.s.hum({ level: 0.5 }), c = t.s.crackle({ level: 0.8 });
  assert.equal(t.s.voiceCount, 2);
  h.set(1, 1.2);
  const before = t.ctx.log.created; t.s.update(0.016); t.ctx.currentTime = 0.05; t.s.update(0.016);
  assert.ok(t.ctx.log.created > before, 'crackle scheduled ticks');
  assert.ok(t.s.liveTicks <= t.s.maxTicks);
  h.stop(); c.stop(); t.ctx.endAll();
  assert.equal(t.s.voiceCount, 0);
  assert.equal(t.s.crackles.size, 0);
  const n = t.ctx.log.created; t.s.update(0.016); assert.equal(t.ctx.log.created, n, 'no ticks after stop');
});

test('disabling silences and frees everything', () => {
  const t = make(); t.s.unlock(); t.s.setEnabled(true);
  t.s.hum(); t.s.crackle(); t.s.boom();
  t.s.setEnabled(false);
  assert.equal(t.s.voiceCount, 0);
  assert.equal(t.ctx.state, 'suspended');
  const n = t.ctx.log.created; assert.equal(t.s.boom(), null); assert.equal(t.ctx.log.created, n);
});

test('pitch is lower for bigger sizes', () => { assert.ok(pitchForSize(1) < pitchForSize(0.5) && pitchForSize(0.5) < pitchForSize(0)); });

test('recording tap only exists while enabled and disposes', () => {
  const t = make(); t.s.unlock(); t.s.setEnabled(true);
  const tap = t.s.recordingTap({}); assert.ok(tap.stream.getAudioTracks().length);
  tap.dispose();
});

test('SoundBoard: loops start, follow hold events, stop on release; instant events play start only', () => {
  const t = make(); t.s.unlock(); t.s.setEnabled(true);
  const api = { W: 1000, H: 1000 }, b = new SoundBoard(t.s, api);
  const def = { sound: { start: 'zap', hold: 'crackle', release: 'boom' } };
  const hand = { speed: 800, S: 200, palm: { x: 0, y: 0 } };
  b.handle('x', def, { type: 'gestureStarted', handId: 1, hand, held: 0 });
  assert.equal(b.loops.size, 1); assert.equal(t.s.voiceCount, 2); // zap + crackle
  b.handle('x', def, { type: 'gestureHeld', handId: 1, hand, held: 0.1 });
  b.handle('x', def, { type: 'gestureReleased', handId: 1, hand, held: 1 });
  assert.equal(b.loops.size, 0); assert.equal(t.s.crackles.size, 0);
  b.handle('x', def, { type: 'gestureStarted', handId: 2, hand, held: 0, instant: true });
  assert.equal(b.loops.size, 0, 'instant events never start a loop');
});

test('SoundBoard: stale loops are dropped when hold events stop; silent when sfx disabled', () => {
  const t = make(); t.s.unlock(); t.s.setEnabled(true);
  const b = new SoundBoard(t.s, { W: 1000, H: 1000 }), def = { sound: { hold: 'hum' } };
  b.handle('x', def, { type: 'gestureStarted', handId: 1, hand: { S: 100, palm: { x: 0, y: 0 } }, held: 0 });
  assert.equal(b.loops.size, 1);
  for (let i = 0; i < 50; i++) b.update(0.016);
  assert.equal(b.loops.size, 0);
  t.s.setEnabled(false);
  const n = t.ctx.log.created;
  b.handle('x', def, { type: 'gestureStarted', handId: 1, hand: { S: 100, palm: { x: 0, y: 0 } }, held: 0 });
  assert.equal(b.loops.size, 0); assert.equal(t.ctx.log.created, n);
});
