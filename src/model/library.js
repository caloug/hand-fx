// The two model slots (left and right half of the screen) and their persistence.
// Uploaded files stay on this device: the bytes are kept in this browser's IndexedDB and never sent anywhere.
import { loadModel } from './loadModel.js';

const DB = 'handfx-models', STORE = 'slots';
const open = () => new Promise((res, rej) => {
  if (typeof indexedDB === 'undefined') return rej(new Error('no indexedDB'));
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(STORE);
  r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
});
const tx = async (mode, fn) => { const db = await open(); return new Promise((res, rej) => { const t = db.transaction(STORE, mode), q = fn(t.objectStore(STORE)); t.oncomplete = () => res(q && q.result); t.onerror = () => rej(t.error); }); };

class ModelLibrary {
  constructor() { this.slots = [{ name: null, obj: null, error: null, busy: false }, { name: null, obj: null, error: null, busy: false }]; this.listeners = new Set(); this.restored = false; }
  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit() { for (const f of this.listeners) f(); }

  async set(i, file) {
    const s = this.slots[i]; s.busy = true; s.error = null; this.emit();
    try {
      const buffer = await file.arrayBuffer();
      s.obj = await loadModel({ name: file.name, buffer }); s.name = file.name;
      tx('readwrite', (st) => st.put({ name: file.name, buffer }, i)).catch(() => {}); // persistence is best effort
    } catch (e) { s.error = e.message || 'Could not load this file.'; }
    s.busy = false; this.emit();
    return !s.error;
  }
  async clear(i) { Object.assign(this.slots[i], { name: null, obj: null, error: null }); tx('readwrite', (st) => st.delete(i)).catch(() => {}); this.emit(); }

  async restore() {
    if (this.restored) return; this.restored = true;
    for (let i = 0; i < 2; i++) {
      try {
        const v = await tx('readonly', (st) => st.get(i));
        if (v && v.buffer) { this.slots[i].obj = await loadModel(v); this.slots[i].name = v.name; }
      } catch { /* nothing stored, or the stored file no longer loads */ }
    }
    this.emit();
  }
}
export const models = new ModelLibrary();
