// A small WebGL scene that renders the models held above the hands, on its own transparent canvas.
// The effect hands it one item per hand each frame; it smooths pose and size, renders, and the caller draws the
// result onto the 2D stage canvas (so recordings and screenshots include it).
//
// Coordinates: positions are canvas pixels (x right, y down). The camera is orthographic and matches the canvas,
// so a model with `radius` px really is that many pixels across. Orientation comes in as three unit vectors in
// "three space" (x right, y UP, z toward the viewer).
import * as THREE from 'three';

const clamp01 = (x) => Math.max(0, Math.min(1, x));

// Hologram look: every mesh becomes a faint additive tinted surface plus glowing sharp edges. Edge geometry is built once per
// source geometry (cached); very dense meshes skip the edges and keep the translucent surface only.
const EDGE_CACHE = new WeakMap(), MAX_EDGE_TRIS = 120000;
function edgesOf(geo) {
  let e = EDGE_CACHE.get(geo);
  if (e === undefined) {
    const tris = (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    e = tris <= MAX_EDGE_TRIS ? new THREE.EdgesGeometry(geo, 28) : null;
    // smooth shapes have almost no sharp edges: show their mesh instead, as long as it is light enough to stay readable
    if (e && tris <= 3000 && e.attributes.position.count / 2 < tris * 0.25) e = new THREE.WireframeGeometry(geo);
    EDGE_CACHE.set(geo, e);
  }
  return e;
}
function holoClone(src, hue) {
  const root = src.clone(true), mats = [], col = new THREE.Color().setHSL(((hue % 360) + 360) % 360 / 360, 1, 0.62), meshes = [];
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const mk = (cls, base, extra) => { const m = new cls({ color: col, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, ...extra }); m.userData.base = base; m.opacity = base; mats.push(m); return m; };
  const face = mk(THREE.MeshBasicMaterial, 0.17, { side: THREE.DoubleSide }), line = mk(THREE.LineBasicMaterial, 0.95, {});
  for (const m of meshes) {
    m.material = face; m.renderOrder = 1;
    const eg = edgesOf(m.geometry);
    if (eg) { const l = new THREE.LineSegments(eg, line); l.renderOrder = 2; m.add(l); }
  }
  root.userData.mats = mats; root.userData.own = [face, line];
  return root;
}
function disposeHolo(root) { if (root?.userData?.own) for (const m of root.userData.own) m.dispose(); }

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

  // item: { key, src (THREE.Object3D, normalised radius 1), x, y (px), radius (px), quat {x,y,z,w} (three space), appear 0..1,
  //         style 'holo' | 'solid', hue (deg), t (seconds) }. Position and orientation are used as given: the caller does the smoothing.
  render(ctx, items) {
    const seen = new Set();
    for (const it of items) {
      seen.add(it.key);
      let s = this.items.get(it.key);
      if (!s) { const group = new THREE.Group(); this.scene.add(group); s = { group, holder: null, src: null, style: null, hue: -1 }; this.items.set(it.key, s); }
      if (s.src !== it.src || s.style !== it.style || (it.style === 'holo' && s.hue !== it.hue)) {
        if (s.holder) { s.group.remove(s.holder); disposeHolo(s.holder); }
        s.holder = it.style === 'holo' ? holoClone(it.src, it.hue) : it.src.clone(true);
        s.src = it.src; s.style = it.style; s.hue = it.hue; s.group.add(s.holder);
      }
      s.group.quaternion.set(it.quat.x, it.quat.y, it.quat.z, it.quat.w);
      s.group.position.set(it.x, this.H - it.y, 0);
      const e = clamp01(it.appear), pop = e * e * (3 - 2 * e);
      s.group.scale.setScalar(Math.max(1e-4, it.radius * pop));
      s.group.visible = e > 0.01;
      if (s.style === 'holo') { const fl = 0.93 + 0.07 * Math.sin(it.t * 31 + it.key * 1.7) * Math.sin(it.t * 7.3); for (const m of s.holder.userData.mats) m.opacity = m.userData.base * fl * pop; }
    }
    for (const [key, s] of this.items) if (!seen.has(key)) { this.scene.remove(s.group); disposeHolo(s.holder); this.items.delete(key); }
    if (!items.length) return;
    this.renderer.render(this.scene, this.camera);
    ctx.drawImage(this.canvas, 0, 0, this.W, this.H);
  }

  dispose() { this.renderer.dispose(); }
}
