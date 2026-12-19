// Records the stage canvas only (camera picture + effects, never the UI), with optional microphone.
export const ASPECTS = { '9:16': [9, 16], '1:1': [1, 1], '16:9': [16, 9], '4:3': [4, 3] };
export const RES = { '720p': 720, '1080p': 1080 };

// Short side of the output equals the resolution; the long side follows the aspect ratio.
export function stageSize(aspect, res) {
  const [aw, ah] = ASPECTS[aspect] || ASPECTS['9:16'], s = RES[res] || 720;
  const even = (n) => Math.round(n / 2) * 2;
  return aw >= ah ? { W: even(s * aw / ah), H: s } : { W: s, H: even(s * ah / aw) };
}

const CANDIDATES = [
  ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'mp4'], ['video/mp4;codecs=avc1', 'mp4'], ['video/mp4', 'mp4'],
  ['video/webm;codecs=vp9,opus', 'webm'], ['video/webm;codecs=vp8,opus', 'webm'], ['video/webm;codecs=vp9', 'webm'], ['video/webm;codecs=vp8', 'webm'], ['video/webm', 'webm'],
];
// MP4 preferred, WebM fallback. Returns null when MediaRecorder is missing entirely.
export function pickFormat(withAudio = false) {
  if (typeof MediaRecorder === 'undefined') return null;
  for (const [mime, ext] of CANDIDATES) {
    if (!withAudio && mime.includes('opus')) { const v = mime.replace(',opus', '').replace(',mp4a.40.2', ''); if (MediaRecorder.isTypeSupported(v)) return { mime: v, ext }; continue; }
    if (MediaRecorder.isTypeSupported(mime)) return { mime, ext };
  }
  return { mime: '', ext: 'webm' };
}
export const recordingSupported = () => typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;

export function bitrateFor(res, fps) { return Math.round((res === '1080p' ? 8_000_000 : 4_500_000) * (fps >= 60 ? 1.5 : 1)); }

export class Recorder {
  constructor(canvas) { this.canvas = canvas; this.rec = null; this.chunks = []; this.mic = null; this.t0 = 0; this.autoTimer = null; this.fmt = null; this.onStop = null; this.stream = null; }
  get active() { return !!this.rec; }
  get elapsed() { return this.rec ? (performance.now() - this.t0) / 1000 : 0; }

  async start({ fps = 30, res = '720p', mic = false, maxSeconds = 0, mixAudio = null } = {}) {
    if (!recordingSupported()) throw new Error('Recording is not supported in this browser.');
    let micStream = null;
    if (mic) { micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false }); } // explicit permission, off by default
    this.mic = micStream;
    // Optional mix (sound effects, plus the mic routed through the same graph). Falls back to the raw mic track.
    let tap = null; try { tap = mixAudio ? mixAudio(micStream) : null; } catch { tap = null; }
    this.tap = tap && tap.stream && tap.stream.getAudioTracks().length ? tap : null;
    this.fmt = pickFormat(!!micStream || !!this.tap);
    const stream = this.canvas.captureStream(fps);
    if (this.tap) for (const t of this.tap.stream.getAudioTracks()) stream.addTrack(t);
    else if (micStream) for (const t of micStream.getAudioTracks()) stream.addTrack(t);
    this.stream = stream;
    const opts = { videoBitsPerSecond: bitrateFor(res, fps) };
    if (this.fmt.mime) opts.mimeType = this.fmt.mime;
    this.chunks = [];
    this.rec = new MediaRecorder(stream, opts);
    this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
    const rec = this.rec;
    rec.onstop = () => this._finish(rec);
    rec.start(500);
    this.t0 = performance.now();
    if (maxSeconds > 0) this.autoTimer = setTimeout(() => this.stop(), maxSeconds * 1000);
  }

  stop() { clearTimeout(this.autoTimer); if (this.rec && this.rec.state !== 'inactive') this.rec.stop(); }

  _finish(rec) {
    const mime = rec.mimeType || this.fmt?.mime || 'video/webm';
    const ext = mime.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(this.chunks, { type: mime.split(';')[0] });
    for (const t of this.stream?.getTracks() || []) t.stop();
    for (const t of this.mic?.getTracks() || []) t.stop();
    try { this.tap?.dispose(); } catch {}
    this.tap = null; this.rec = null; this.stream = null; this.mic = null; this.chunks = [];
    this.onStop?.({ blob, ext, mime });
  }

  static download(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}

export function screenshot(canvas, name) {
  return new Promise((res) => canvas.toBlob((b) => { if (b) Recorder.download(b, name); res(!!b); }, 'image/png'));
}
