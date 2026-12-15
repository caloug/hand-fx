// Tiny persistence layer. Everything stays in this browser's localStorage; failures are ignored.
const KEY = 'handfx-v2';
export const DEFAULTS = {
  enabled: ['heart_explosion', 'fireworks', 'rainstorm', 'balloons', 'laser_burst', 'energy_ball', 'hand_trails'],
  preset: 'reactions', quality: 'medium', dim: 0.12, mirror: true,
  aspect: '9:16', res: '720p', fps: 30, countdown: 3, maxSeconds: 0, mic: false,
  nameTag: false, tagText: 'C.A', effects: {}, deviceId: null, guideSeen: false, showDebug: false,
};
// First run: match the stage to the window (landscape window -> 16:9, portrait/phone -> 9:16).
const firstRunAspect = () => (typeof innerWidth === 'number' && innerWidth > innerHeight ? '16:9' : '9:16');
export function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
  return { ...DEFAULTS, aspect: firstRunAspect(), ...saved };
}
let timer = null;
export function saveSettings(s) { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }, 200); }
