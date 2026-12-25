// Uso senza rete e roadbook protetto da codice
import { leggi, scrivi } from './dati.js';
const NOME = 'pandari-dati-1', elenco = async () => (await (await fetch('elenco.json')).json());
const TIPI = { webp: 'image/webp', m4a: 'audio/mp4', json: 'application/json', js: 'text/javascript' }, dentro = async c => new Set((await c.keys()).map(r => new URL(r.url).pathname)), via = f => new URL(f, location.href).pathname;
export async function completo() {
  try { const P = await elenco(), k = await dentro(await caches.open(NOME)), F = P.flatMap(p => p[1]), manca = F.filter(f => !k.has(via(f[0]))), g = await navigator.serviceWorker?.getRegistration(), guscio = !!g?.active && (await caches.keys()).some(k => k.startsWith('pandari-app-')); return { ok: !manca.length && guscio, guscio, mb: Math.ceil(manca.reduce((a, f) => a + f[1], 0) / 1e6) }; } catch { return { ok: false, mb: '?' }; }
}
export async function scaricaTutto(avanti) { // pochi pacchi grandi: se si interrompe, riparte da dove era
  navigator.storage?.persist?.(); if ('serviceWorker' in navigator) { await navigator.serviceWorker.register('sw.js'); await Promise.race([navigator.serviceWorker.ready, new Promise((_, no) => setTimeout(() => no(new Error('guscio')), 60000))]); }
  const P = await elenco(), c = await caches.open(NOME), k = await dentro(c), peso = p => p[1].reduce((a, f) => a + f[1], 0), tot = P.reduce((a, p) => a + peso(p), 0), M = P.filter(p => p[1].some(f => !k.has(via(f[0])))); let n = tot - M.reduce((a, p) => a + peso(p), 0); avanti(n, tot);
  const uno = async () => { while (M.length) { const p = M.shift(); let b = null; for (let t = 0; t < 3 && !b; t++) { try { const r = await fetch(p[0], { cache: 'no-cache' }); if (r.ok) { const x = await r.arrayBuffer(); if (x.byteLength === peso(p)) b = x; } } catch { } } if (!b) throw new Error(p[0]);
    let o = 0; const W = []; for (const [f, l] of p[1]) { W.push(c.put(f, new Response(b.slice(o, o + l), { headers: { 'Content-Type': TIPI[f.split('.').pop()] || 'application/octet-stream' } }))); o += l; if (W.length > 40) await Promise.all(W.splice(0)); } await Promise.all(W); n += peso(p); avanti(n, tot); } }; await Promise.all([uno(), uno(), uno()]);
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
