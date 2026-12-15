// Records the composited canvas (video + effects). No audio.
const TYPES = ["video/mp4;codecs=avc1", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];

export class Recorder {
  constructor(canvas) { this.canvas = canvas; this.rec = null; this.chunks = []; }
  get active() { return !!this.rec; }
  start() {
    const type = TYPES.find((t) => MediaRecorder.isTypeSupported(t)) || "";
    const stream = this.canvas.captureStream(30);
    this.rec = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 6_000_000 } : {});
    this.chunks = [];
    this.rec.ondataavailable = (e) => e.data.size && this.chunks.push(e.data);
    this.rec.onstop = () => this.save(this.rec.mimeType || type);
    this.rec.start(250);
  }
  stop() { if (this.rec) { this.rec.stop(); this.rec = null; } }
  save(mime) {
    const ext = mime.includes("mp4") ? "mp4" : "webm";
    const url = URL.createObjectURL(new Blob(this.chunks, { type: mime }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `hand-fx-${Date.now()}.${ext}` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}
