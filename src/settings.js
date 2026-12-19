// Tiny persistence layer. Everything stays in this browser's localStorage; failures are ignored.
const KEY = 'handfx-v2';
export const DEFAULTS = {
  enabled: ['heart_explosion', 'fireworks', 'rainstorm', 'laser_burst', 'kamehameha', 'hand_trails'],
  preset: 'reactions', quality: 'medium', dim: 0.12, bloom: true, mirror: true,
  aspect: '9:16', res: '720p', fps: 30, countdown: 3, maxSeconds: 0, mic: false, sfx: false, sfxVolume: 0.6,
  nameTag: false, tagText: 'C.A', effects: {}, deviceId: null, guideSeen: false, showDebug: false,
};
// First run: match the stage to the window (landscape window -> 16:9, portrait/phone -> 9:16).
const firstRunAspect = () => (typeof innerWidth === 'number' && innerWidth > innerHeight ? '16:9' : '9:16');
// Effects that were renamed or removed: keep old saved settings working.
const RENAMED = { energy_ball: 'kamehameha' }, REMOVED = new Set(['balloons']);
export function migrate(saved) {
  if (Array.isArray(saved.enabled)) saved.enabled = [...new Set(saved.enabled.map((id) => RENAMED[id] || id).filter((id) => !REMOVED.has(id)))];
  if (saved.effects) for (const [from, to] of Object.entries(RENAMED)) if (saved.effects[from]) { saved.effects[to] = { ...saved.effects[from], ...saved.effects[to] }; delete saved.effects[from]; }
  if (saved.effects) for (const id of REMOVED) delete saved.effects[id];
  return saved;
}
export function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch {}
  return { ...DEFAULTS, aspect: firstRunAspect(), ...migrate(saved) };
}
let timer = null;
export function saveSettings(s) { clearTimeout(timer); timer = setTimeout(() => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }, 200); }
