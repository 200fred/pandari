// Tappe e giornate salvate sul telefono (IndexedDB)
const apri = new Promise((ok, no) => { const r = indexedDB.open('pandari', 1); r.onupgradeneeded = () => { r.result.createObjectStore('tappe'); r.result.createObjectStore('corsa'); }; r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const op = async (s, m, f) => { const db = await apri; return new Promise((ok, no) => { const t = db.transaction(s, m), q = f(t.objectStore(s)); t.oncomplete = () => ok(q.result); t.onerror = () => no(t.error); }); };
export const leggi = (s, k) => op(s, 'readonly', o => o.get(k));
export const scrivi = (s, k, v) => op(s, 'readwrite', o => o.put(v, k));
export const togli = (s, k) => op(s, 'readwrite', o => o.delete(k));
export const tutte = s => op(s, 'readonly', o => o.getAll());
