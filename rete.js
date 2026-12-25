// Uso senza rete e roadbook protetto da codice
import { leggi, scrivi } from './dati.js';
const NOME = 'pandari-dati-1', elenco = async () => (await (await fetch('elenco.json')).json());
export async function completo() { try { const L = await elenco(), c = await caches.open(NOME), k = new Set((await c.keys()).map(r => new URL(r.url).pathname)), m = L.filter(p => !k.has(new URL(p, location.href).pathname)).length; const g = await navigator.serviceWorker?.getRegistration(), guscio = !!g?.active && (await caches.keys()).some(k => k.startsWith('pandari-app-')); return { ok: !m && guscio, guscio, manca: m, tot: L.length }; } catch { return { ok: false, manca: '?', tot: '?' }; } }
export async function scaricaTutto(avanti) {
  navigator.storage?.persist?.(); const L = await elenco(), c = await caches.open(NOME), k = new Set((await c.keys()).map(r => new URL(r.url).pathname)), M = L.filter(p => !k.has(new URL(p, location.href).pathname)); let n = L.length - M.length;
  if ('serviceWorker' in navigator) { await navigator.serviceWorker.register('sw.js'); await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('guscio')), 60000))]); }
  const uno = async () => { while (M.length) { const p = M.pop(); let r = null; for (let t = 0; t < 3 && !r?.ok; t++) r = await fetch(p, { cache: 'no-cache' }).catch(() => null); if (!r?.ok) throw new Error(p); await c.put(p, r); avanti(++n, L.length); } }; await Promise.all(Array.from({ length: 24 }, uno));
}
const pulito = t => t.toUpperCase().replace(/[^A-Z0-9]/g, '');
let aperto = null;
export async function apriPacchetto(cod) { if (aperto) return aperto; // roadbook cifrato: senza codice il file online non si legge
  const h = location.hash.slice(1); if (!cod && h) cod = h; let p = await leggi('corsa', 'pacchetto').catch(() => null);
  if (!p) { if (!cod || pulito(cod).length < 12) return null; try {
    const b = new Uint8Array(await (await fetch('data/roadbook.bin')).arrayBuffer()), K = await crypto.subtle.importKey('raw', new TextEncoder().encode(pulito(cod)), 'PBKDF2', false, ['deriveKey']), k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: b.slice(0, 16), iterations: 300000 }, K, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    const d = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(16, 28) }, k, b.slice(28))), n = new DataView(d.buffer).getUint32(0), J = JSON.parse(new TextDecoder().decode(d.slice(4, 4 + n))); let o = 4 + n; const I = J.lun.map(l => { const x = d.slice(o, o + l); o += l; return x; }); p = { stage: J.stage, imgs: I }; await scrivi('corsa', 'pacchetto', p);
  } catch (e) { console.error(e); return null; } }
  return aperto = { stage: p.stage, imgs: p.imgs.map(x => URL.createObjectURL(new Blob([x], { type: 'image/jpeg' }))) };
}
