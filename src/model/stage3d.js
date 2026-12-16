// A small WebGL scene that renders the models held above the hands, on its own transparent canvas.
// The effect hands it one item per hand each frame; it smooths pose and size, renders, and the caller draws the
// result onto the 2D stage canvas (so recordings and screenshots include it).
//
// Coordinates: positions are canvas pixels (x right, y down). The camera is orthographic and matches the canvas,
// so a model with `radius` px really is that many pixels across. Orientation comes in as three unit vectors in
// "three space" (x right, y UP, z toward the viewer).
import * as THREE from 'three';

const clamp01 = (x) => Math.max(0, Math.min(1, x));

export class ModelStage {
  constructor(W, H) {
    this.canvas = document.createElement('canvas');
    this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1.05;
    this.renderer.setPixelRatio(1);
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.HemisphereLight(0xdfeaff, 0x1b2430, 1.15));
    const key = new THREE.DirectionalLight(0xffffff, 2.4); key.position.set(-0.6, 1, 1.3); this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x6ec8ff, 1.6); rim.position.set(0.9, 0.3, -1); this.scene.add(rim);
    this.camera = new THREE.OrthographicCamera(0, 1, 1, 0, -4000, 4000);
    this.items = new Map(); // key -> { group, holder, src, q, pos, spin, r }
    this.resize(W, H);
  }

  resize(W, H) {
    this.W = W; this.H = H;
    this.renderer.setSize(W, H, false);
    Object.assign(this.camera, { left: 0, right: W, top: H, bottom: 0 }); this.camera.updateProjectionMatrix();
  }

  // item: { key, src (THREE.Object3D, normalised radius 1), x, y (px), radius (px), lift (px along up), basis {x,y,z}, appear 0..1, spin (rad/s) }
  render(ctx, items, dt) {
    const seen = new Set();
    for (const it of items) {
      seen.add(it.key);
      let s = this.items.get(it.key);
      if (!s) {
        const group = new THREE.Group(); this.scene.add(group);
        s = { group, holder: null, src: null, q: new THREE.Quaternion(), pos: new THREE.Vector3(), spin: 0, r: it.radius, fresh: true };
        this.items.set(it.key, s);
      }
      if (s.src !== it.src) { // model changed (new upload, or first frame)
        if (s.holder) s.group.remove(s.holder);
        s.holder = it.src.clone(true); s.src = it.src; s.group.add(s.holder);
      }
      const m = new THREE.Matrix4().makeBasis(it.basis.x, it.basis.y, it.basis.z);
      const qT = new THREE.Quaternion().setFromRotationMatrix(m);
      const target = new THREE.Vector3(it.x + it.basis.y.x * it.lift, this.H - it.y + it.basis.y.y * it.lift, it.basis.y.z * it.lift);
      const k = s.fresh ? 1 : 1 - Math.exp(-dt * 14); // follows quickly, but not jitter
      s.q.slerp(qT, k); s.pos.lerp(target, k); s.r += (it.radius - s.r) * k; s.fresh = false;
      s.spin += (it.spin || 0) * dt;
      const spinQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.spin);
      s.group.quaternion.copy(s.q).multiply(spinQ);
      s.group.position.copy(s.pos);
      const e = clamp01(it.appear), pop = e * e * (3 - 2 * e); // smooth in and out
      s.group.scale.setScalar(Math.max(1e-4, s.r * pop));
      s.group.visible = e > 0.01;
    }
    for (const [key, s] of this.items) if (!seen.has(key)) { this.scene.remove(s.group); this.items.delete(key); }
    if (!items.length) return;
    this.renderer.render(this.scene, this.camera);
    ctx.drawImage(this.canvas, 0, 0, this.W, this.H);
  }

  dispose() { this.renderer.dispose(); }
}
