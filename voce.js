// Voce registrata nell'app (funziona senza rete). La voce del telefono si usa solo per frasi che non abbiamo.
let ctx = null, out = null, attiva = true, fine = 0, idx = null, it = null, vive = [], fila = 0;
const B = new Map(), S = globalThis.speechSynthesis;
const cerca = () => {
  const p = v => /premium|enhanced|migliorata|ottimizzata|siri/i.test(v.name + v.voiceURI) ? 2 : /federica|emma|luca|paola/i.test(v.name) ? 1 : 0;
  it = S?.getVoices().filter(v => v.lang.startsWith('it')).sort((a, b) => p(b) - p(a))[0];
};
cerca(); if (S) S.onvoiceschanged = cerca;
const zitto = () => { fila++; vive.forEach(s => { try { s.stop(); } catch { } }); vive = []; fine = 0; S?.cancel(); };
export const setVoce = v => { attiva = v; if (!v) zitto(); };
export async function sblocca() {
  try {
    if (!ctx) {
      ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)(); const c = ctx.createDynamicsCompressor(); c.threshold.value = -22; c.ratio.value = 8;
      out = ctx.createGain(); out.gain.value = 2.2; out.connect(c); c.connect(ctx.destination);
    }
    if (navigator.audioSession) navigator.audioSession.type = 'playback';
    if (ctx.state !== 'running') await ctx.resume(); idx ||= await (await fetch('parole/indice.json')).json();
  } catch { }
}
const clip = async t => {
  if (!idx?.[t]) return null;
  if (!B.has(t)) B.set(t, fetch('parole/' + idx[t]).then(r => r.arrayBuffer()).then(a => new Promise((ok, no) => ctx.decodeAudioData(a, ok, no))).catch(() => null));
  return B.get(t);
};
export const pronte = L => { if (ctx) L.forEach(clip); };
export async function parla(p, urgente, attesa = 0) { // parla(['Tra 300 metri', 'A destra']): i pezzi vengono uniti
  if (!attiva || !ctx) return; p = [].concat(p).filter(Boolean); if (urgente) zitto(); else if (fine > ctx.currentTime + .4) return;
  const io = fila, b = await Promise.all(p.map(clip)); if (io !== fila) return;
  if (b.some(x => !x)) { if (S) setTimeout(() => { if (io !== fila) return; const u = new SpeechSynthesisUtterance(p.join('. ')); u.lang = 'it-IT'; if (it) u.voice = it; S.speak(u); }, attesa * 1000); return; }
  let t = Math.max(ctx.currentTime + .02 + attesa, fine);
  for (const x of b) { const s = ctx.createBufferSource(); s.buffer = x; s.connect(out); s.start(t); vive.push(s); t += x.duration + .03; }
  fine = t; vive = vive.slice(-12);
}
const SUONI = { ok: [[1320, 0, .07], [1760, .08, .1]], dubbio: [[1050, 0, .13], [1050, .19, .13], [1050, .38, .13]], errore: [[1500, 0, .16], [900, .18, .16], [1500, .36, .16], [900, .54, .16], [1500, .72, .16], [900, .9, .22]] };
export function suono(k) {
  if (!ctx || !attiva) return;
  for (const [h, a, d] of SUONI[k]) {
    const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + a, v = k === 'ok' ? .22 : .5; o.type = k === 'ok' ? 'sine' : 'square'; o.frequency.value = h;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v, t + .008); g.gain.setValueAtTime(v, t + d - .02); g.gain.exponentialRampToValueAtTime(.0001, t + d);
    o.connect(g).connect(out); o.start(t); o.stop(t + d + .02);
  }
}
document.addEventListener('pointerdown', () => { if (ctx && ctx.state !== 'running') ctx.resume(); });
