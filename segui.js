// «Fatevi seguire»: manda la posizione alla pagina pubblica, solo se acceso e solo durante una giornata vera
import { leggi, scrivi } from './dati.js'; import { SERVER, PAGINA } from './segui/config.js';
const LS = 'pandari-segui', st = JSON.parse(localStorage.getItem(LS) || '{}'), salva = () => localStorage.setItem(LS, JSON.stringify(st)); let coda = null, giro = 0, fuori = false, ultimo = null; const S = () => (location.hostname === 'localhost' && localStorage.getItem('server-prova')) || SERVER;
let car = null; const carica = () => car ||= leggi('corsa', 'coda').catch(() => null).then(q => { coda = q || []; });
export const PAG = PAGINA, pronto = () => !!S(), stato = () => ({ on: !!st.on, chiave: !!st.k, inviato: st.t || 0, coda: coda?.length || 0 });
export async function chiave(cod) { const c = cod.toUpperCase().replace(/[^A-Z0-9]/g, ''); if (c.length < 12) return false; const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('segui:' + c)); st.k = [...new Uint8Array(h)].map(x => x.toString(16).padStart(2, '0')).join(''); const r = await manda({ a: 'quanti' }); if (!r?.ok) { if (r) delete st.k; salva(); return r ? false : null; } salva(); return true; }
export const accendi = v => { st.on = v; salva(); };
async function manda(d) { try { return await (await fetch(S(), { method: 'POST', body: JSON.stringify({ k: st.k, ...d }) })).json(); } catch { return null; } }
export const avvisa = () => manda({ a: 'avvisa' });
export async function punto(f, g, km, tappa) { // un punto ogni 20 s; senza rete si accumulano e partono dopo
  if (!st.on || !st.k || !S()) return; await carica(); if (!ultimo || f.t - ultimo > 20000) { ultimo = f.t; coda.push([f.t, f.lat, f.lon]); scrivi('corsa', 'coda', coda).catch(() => { }); } if (Date.now() - giro < 45000 || fuori || !coda.length) return; giro = Date.now(); await svuota(g, km, tappa); }
async function svuota(g, km, tappa, fine) { fuori = true; try { do { const p = coda.slice(0, 1500), r = await manda({ a: 'pos', g, km, tappa, p, stato: fine && coda.length <= 1500 ? 'fine' : 'viaggio' }); if (!r?.ok) return false; coda.splice(0, p.length); st.t = Date.now(); salva(); await scrivi('corsa', 'coda', coda).catch(() => { }); } while (coda.length); return true; } finally { fuori = false; } }
export async function finita(g, km, tappa) { if (!st.on || !st.k || !S()) return; await carica(); ultimo = null; return svuota(g, km, tappa, true); }
