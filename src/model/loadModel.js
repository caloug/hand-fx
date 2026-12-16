// Turn an uploaded 3D file into a THREE.Object3D, centred on the origin and scaled to a bounding radius of 1.
// Three.js and the STEP reader are imported on demand, so nothing here costs anything until a model is used.
// Formats: STL, OBJ, GLB (and self-contained glTF), PLY, and STEP / IGES / BREP through OpenCascade (WebAssembly).
export const MODEL_EXTENSIONS = ['stl', 'obj', 'glb', 'gltf', 'ply', 'step', 'stp', 'iges', 'igs', 'brep'];
export const ACCEPT = MODEL_EXTENSIONS.map((e) => '.' + e).join(',');
export const extOf = (name) => (String(name).split('.').pop() || '').toLowerCase();

let occtPromise = null;
function loadOcct() {
  if (occtPromise) return occtPromise;
  occtPromise = new Promise((resolve, reject) => {
    const done = () => (typeof window.occtimportjs === 'function' ? window.occtimportjs({ locateFile: (f) => new URL(`./vendor/occt/${f}`, document.baseURI).href }).then(resolve, reject) : reject(new Error('The STEP reader did not load.')));
    if (typeof window.occtimportjs === 'function') return done();
    const s = document.createElement('script');
    s.src = new URL('./vendor/occt/occt-import-js.js', document.baseURI).href;
    s.onload = done; s.onerror = () => reject(new Error('Could not load the STEP reader.'));
    document.head.appendChild(s);
  });
  occtPromise.catch(() => { occtPromise = null; });
  return occtPromise;
}

export function defaultMaterial(THREE) {
  return new THREE.MeshStandardMaterial({ color: 0xcdd6e2, metalness: 0.15, roughness: 0.42, emissive: 0x0a1c2a, side: THREE.DoubleSide });
}

async function fromCad(THREE, buffer, ext) {
  const occt = await loadOcct();
  const bytes = new Uint8Array(buffer);
  const params = { linearUnit: 'millimeter', linearDeflectionType: 'bounding_box_ratio', linearDeflection: 0.001, angularDeflection: 0.5 };
  const res = ext === 'iges' || ext === 'igs' ? occt.ReadIgesFile(bytes, params) : ext === 'brep' ? occt.ReadBrepFile(bytes, params) : occt.ReadStepFile(bytes, params);
  if (!res || !res.success || !res.meshes || !res.meshes.length) throw new Error('This CAD file could not be read.');
  const group = new THREE.Group();
  for (const m of res.meshes) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(m.attributes.position.array, 3));
    if (m.attributes.normal) g.setAttribute('normal', new THREE.Float32BufferAttribute(m.attributes.normal.array, 3));
    g.setIndex(new THREE.Uint32BufferAttribute(m.index.array, 1));
    if (!m.attributes.normal) g.computeVertexNormals();
    const mat = defaultMaterial(THREE);
    if (m.color) mat.color.setRGB(m.color[0], m.color[1], m.color[2]);
    group.add(new THREE.Mesh(g, mat));
  }
  return group;
}

export function normalize(THREE, obj) {
  obj.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(obj);
  if (box.isEmpty()) throw new Error('The model is empty.');
  const sphere = box.getBoundingSphere(new THREE.Sphere());
  const wrap = new THREE.Group();
  obj.position.sub(sphere.center);
  wrap.add(obj);
  wrap.scale.setScalar(1 / (sphere.radius || 1));
  const root = new THREE.Group(); root.add(wrap);
  return root;
}

// file: { name, buffer: ArrayBuffer }. Returns a normalised THREE.Group (radius 1, centred).
export async function loadModel({ name, buffer }) {
  const ext = extOf(name);
  if (!MODEL_EXTENSIONS.includes(ext)) throw new Error(`Unsupported file type .${ext}. Use ${MODEL_EXTENSIONS.slice(0, 6).join(', ').toUpperCase()} or STEP.`);
  if (!buffer || !buffer.byteLength) throw new Error('The file is empty.');
  const THREE = await import('three');
  let obj;
  if (ext === 'step' || ext === 'stp' || ext === 'iges' || ext === 'igs' || ext === 'brep') obj = await fromCad(THREE, buffer, ext);
  else if (ext === 'stl') {
    const { STLLoader } = await import('three/addons/loaders/STLLoader.js');
    const g = new STLLoader().parse(buffer); g.computeVertexNormals();
    obj = new THREE.Mesh(g, defaultMaterial(THREE));
  } else if (ext === 'ply') {
    const { PLYLoader } = await import('three/addons/loaders/PLYLoader.js');
    const g = new PLYLoader().parse(buffer); if (!g.getAttribute('normal')) g.computeVertexNormals();
    const mat = defaultMaterial(THREE); if (g.getAttribute('color')) { mat.vertexColors = true; mat.color.set(0xffffff); }
    obj = new THREE.Mesh(g, mat);
  } else if (ext === 'obj') {
    const { OBJLoader } = await import('three/addons/loaders/OBJLoader.js');
    obj = new OBJLoader().parse(new TextDecoder().decode(buffer));
    obj.traverse((c) => { if (c.isMesh) { if (!c.geometry.getAttribute('normal')) c.geometry.computeVertexNormals(); c.material = defaultMaterial(THREE); } });
  } else {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const gltf = await new Promise((res, rej) => new GLTFLoader().parse(buffer, '', res, rej));
    obj = gltf.scene;
  }
  let meshes = 0; obj.traverse((c) => { if (c.isMesh) meshes++; });
  if (!meshes) throw new Error('No geometry found in this file.');
  return normalize(THREE, obj);
}

// Built-in models so the viewer works before anything is uploaded.
export async function builtinModel(i) {
  const THREE = await import('three');
  const geo = i % 2 === 0 ? new THREE.TorusKnotGeometry(0.62, 0.2, 160, 24) : new THREE.IcosahedronGeometry(1, 1);
  return normalize(THREE, new THREE.Mesh(geo, defaultMaterial(THREE)));
}
