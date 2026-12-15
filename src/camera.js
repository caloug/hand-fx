// Camera access: device list, switching, stop, and friendly errors. Nothing here uploads anything.
export function friendlyCameraError(e) {
  const n = e && e.name;
  if (n === 'NotAllowedError' || n === 'SecurityError') return { code: 'denied', msg: 'Camera access was blocked. Allow the camera for this site in your browser (lock icon next to the address), then press Try again.' };
  if (n === 'NotFoundError' || n === 'OverconstrainedError') return { code: 'none', msg: 'No camera was found. Plug one in or pick another device in Settings, then try again.' };
  if (n === 'NotReadableError' || n === 'AbortError') return { code: 'busy', msg: 'The camera is in use by another app or tab. Close it and try again.' };
  if (!navigator.mediaDevices?.getUserMedia) return { code: 'unsupported', msg: 'This browser cannot access the camera here. Use https:// or localhost and a current Chrome, Edge, Safari or Firefox.' };
  return { code: 'other', msg: `The camera could not start: ${e?.message || e}` };
}

export class Camera {
  constructor(video) {
    this.video = video; this.stream = null; this.deviceId = null; this.facing = 'user'; this.audioTrack = null;
    this.onEnded = null;
  }
  get active() { return !!this.stream; }
  get track() { return this.stream?.getVideoTracks()[0] || null; }

  async start({ deviceId = null, facing = 'user', width = 1280, height = 720 } = {}) {
    if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error('no mediaDevices'), { name: 'Unsupported' });
    this.stop();
    const base = { width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30 } };
    const video = deviceId ? { ...base, deviceId: { exact: deviceId } } : { ...base, facingMode: facing };
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video, audio: false }); }
    catch (e) {
      if (deviceId && (e.name === 'OverconstrainedError' || e.name === 'NotFoundError')) stream = await navigator.mediaDevices.getUserMedia({ video: { ...base, facingMode: facing }, audio: false });
      else throw e;
    }
    this.stream = stream;
    this.deviceId = this.track?.getSettings().deviceId || deviceId;
    this.facing = this.track?.getSettings().facingMode || facing;
    this.track?.addEventListener('ended', () => { if (this.stream === stream) { this.stop(); this.onEnded?.(); } });
    this.video.srcObject = stream;
    await this.video.play();
    return stream;
  }

  stop() {
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    this.stream = null;
    this.video.srcObject = null;
  }

  // Labels are only filled in after permission was granted once.
  async devices() {
    try { return (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); } catch { return []; }
  }

  // Mirror the preview for front cameras only (back cameras should not be flipped).
  get mirror() { return this.facing !== 'environment'; }
}
