// Mappa disegnata sul telefono: nessuna rete. Coordinate in metri dal punto di partenza.
import { rad, diff, bearing, dist } from './engine.js';
const css = k => getComputedStyle(document.documentElement).getPropertyValue(k).trim();
const segno = (g, q, t) => { g.font = '900 13px -apple-system,system-ui,sans-serif'; g.textAlign = 'center'; g.fillStyle = '#101317'; g.fillText(t, q[0], q[1] + 4.5); };
const PANDA = new Image(); PANDA.src = 'panda-alto.png';
export class Mappa {
  constructor(cv) { this.cv = cv; this.g = cv.getContext('2d'); this.z = .55; this.auto = true; this.pan = null; this.nord = false; this.rot = 0; this.c = null; this.ways = []; this.places = []; this.gesti(); }
  colori() { this.C = Object.fromEntries(['ink', 'carta', 'terra', 'blu', 'verde', 'ambra', 'rosso', 'tenue', 'riga'].map(k => [k, css('--' + k)])); this.notte = document.documentElement.dataset.tema === 'notte'; }
  piste(m, nav) { // da gradi a metri, una volta sola
    this.ways = m.ways.map(w => { let a = w[1], o = w[2]; const p = [nav.xy({ lat: a / 1e5, lon: o / 1e5 })]; for (let i = 3; i < w.length; i += 2) { a += w[i]; o += w[i + 1]; p.push(nav.xy({ lat: a / 1e5, lon: o / 1e5 })); } const X = p.map(q => q.x), Y = p.map(q => q.y); return { c: w[0], p, b: [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] }; });
    this.places = m.places.map(p => ({ n: p[0], k: p[3], ...nav.xy({ lat: p[1], lon: p[2] }) }));
  }
  gesti() {
    const P = new Map(); let d0 = 0; const cv = this.cv; cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); P.set(e.pointerId, [e.clientX, e.clientY]); d0 = 0; this.mosso = 0; });
    cv.addEventListener('pointermove', e => { const a = P.get(e.pointerId); if (!a) return; const dx = e.clientX - a[0], dy = e.clientY - a[1]; this.mosso += Math.abs(dx) + Math.abs(dy); P.set(e.pointerId, [e.clientX, e.clientY]);
      if (P.size === 1 && this.mosso > 8) { const r = rad(this.rot), x = -dx / this.z, y = dy / this.z; this.pan ||= { x: this.c?.x ?? 0, y: this.c?.y ?? 0 }; this.pan.x += x * Math.cos(r) + y * Math.sin(r); this.pan.y += -x * Math.sin(r) + y * Math.cos(r); this.onpan?.(); }
      if (P.size === 2) { const [p, q] = [...P.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d0) { this.z = Math.max(this.zmin || .004, Math.min(4, this.z * d / d0)); this.auto = false; this.onpan?.(); } d0 = d; } });
    const su = e => { if (P.size === 1 && this.mosso < 8 && this.ontap) { const r = cv.getBoundingClientRect(); this.ontap(e.clientX - r.left, e.clientY - r.top); } P.delete(e.pointerId); d0 = 0; }; cv.addEventListener('pointerup', su); cv.addEventListener('pointercancel', e => P.delete(e.pointerId));
    cv.addEventListener('wheel', e => { e.preventDefault(); this.z = Math.max(this.zmin || .004, Math.min(4, this.z * Math.exp(-e.deltaY * .002))); this.auto = false; this.onpan?.(); }, { passive: false });
  }
  dim() { const r = this.cv.getBoundingClientRect(), k = Math.min(3, devicePixelRatio || 1); if (this.cv.width !== Math.round(r.width * k) || this.cv.height !== Math.round(r.height * k)) { this.cv.width = Math.round(r.width * k); this.cv.height = Math.round(r.height * k); } this.w = r.width; this.h = r.height; this.g.setTransform(k, 0, 0, k, 0, 0); }
  s(p) { const o = this.o, x = (p.x - o.x) * this.z, y = -(p.y - o.y) * this.z; return [o.sx + x * this.cs + y * this.sn, o.sy - x * this.sn + y * this.cs]; }
  via(P, col, w, dash, da = 0) { const g = this.g; if (P.length < 2) return; g.beginPath(); let l = null; for (let i = da; i < P.length; i++) { const q = this.s(P[i]); if (l && i < P.length - 1 && Math.abs(q[0] - l[0]) + Math.abs(q[1] - l[1]) < 2) continue; l ? g.lineTo(...q) : g.moveTo(...q); l = q; } g.strokeStyle = col; g.lineWidth = w; g.setLineDash(dash || []); g.lineCap = dash ? 'butt' : 'round'; g.lineJoin = 'round'; g.stroke(); g.setLineDash([]); }
  // v: {pos, course, trk, wrong, log, notes, ahead, target, alarm, estra}
  disegna(v, tutto) {
    if (!this.C) this.colori(); this.dim(); const g = this.g, C = this.C, ctr = tutto ? v.centro : this.pan || v.pos; this.c = this.pan || ctr; const rot = tutto || this.nord ? 0 : v.course ?? 0; this.rot = rot; this.cs = Math.cos(rad(rot)); this.sn = -Math.sin(rad(rot)) * -1; this.sn = Math.sin(rad(rot));
    // x' = x cos - y sin sullo schermo, con y verso il basso
    const free = this.pan || tutto; this.o = { x: this.c.x, y: this.c.y, sx: this.w / 2, sy: free ? this.h / 2 : this.h * (v.alarm ? .55 : this.sat ? .56 : v.estra ? .64 : .74) };
    g.fillStyle = C.terra; g.fillRect(0, 0, this.w, this.h); const R = Math.hypot(this.w, this.h) / this.z, c = this.c, inq = b => b[0] < c.x + R && b[2] > c.x - R && b[1] < c.y + R && b[3] > c.y - R;
    if (v.nav) this.satellite(v.nav); const st = this.sat ? [['#fff', 4], ['rgba(255,255,255,.8)', 3], ['rgba(255,255,255,.75)', 2.2], ['rgba(255,255,255,.5)', 1.5]] : this.notte ? [['#6b6455', 5], ['#544f45', 4], ['#443f37', 3], ['#38342e', 2]] : [['#b7a888', 6], ['#c3b596', 4.5], ['#cbbf9f', 3.2], ['#d3c9ae', 2]], th = Math.max(.45, Math.min(1, this.z * 2.2));
    for (let k = 3; k >= 0; k--) { if (k === 3 && this.z < .06) continue; for (const w of this.ways) if (w.c === k && inq(w.b)) this.via(w.p, st[k][0], st[k][1] * th); }
    if (v.estra) for (const P of v.estra) this.via(P, st[1][0], 9 * Math.max(.4, th));
    this.nomi(v, R, tutto); if (this.sat && !tutto) this.cerchi(v);
    this.fatta(v, tutto); if (!tutto) this.davanti(v); this.note(v, tutto); if (v.pos) this.auto_(v, tutto); this.scala();
  }
  fatta(v, tutto) { // strada già percorsa: colore = quanto è sicura
    const T = v.trk; if (T.length < 2) return; const C = this.C, w = tutto ? 5 : 8, bad = v.wrong, isBad = d => bad.some(b => d > b.a + 4 && d < b.b - 2); const seg = []; let cur = null; const far = tutto ? 0 : Math.max(0, T.length - 2500);
    let li = 0; const L = v.log.map((l, i) => l && l.d != null ? { d: l.d, s: l.s } : null).filter(Boolean).sort((a, b) => a.d - b.d);
    for (let i = far; i < T.length; i++) { const d = T[i].d; while (li < L.length && L[li].d <= d) li++; const s = isBad(d) ? 'rosso' : (L[li]?.s === 'dubbia' ? 'ambra' : 'verde'); if (!cur || cur.s !== s) { const p = cur ? [T[i - 1], T[i]] : [T[i]]; cur = { s, p }; seg.push(cur); } else cur.p.push(T[i]); }
    if (v.pos) cur?.p.push(v.pos); for (const q of seg) this.via(q.p, this.sat ? '#fff' : C.carta, w + 5); for (const q of seg) { this.via(q.p, q.s === 'verde' && this.sat ? '#0b0d10' : C[q.s], q.s === 'rosso' ? w - 2 : w, q.s === 'rosso' ? [9, 7] : null); if (q.s === 'rosso') this.croci(q.p, w); }
  }
  croci(P, w) { // la strada sbagliata si riconosce anche senza colori
    const g = this.g; let l = 0, a = null; for (const p of P) { const q = this.s(p); if (a) l += Math.hypot(q[0] - a[0], q[1] - a[1]); a = q; if (l < 46) continue; l = 0; for (const [c, k] of [['#fff', 7], [this.C.rosso, 3.5]]) { g.beginPath(); g.moveTo(q[0] - 6, q[1] - 6); g.lineTo(q[0] + 6, q[1] + 6); g.moveTo(q[0] + 6, q[1] - 6); g.lineTo(q[0] - 6, q[1] + 6); g.strokeStyle = c; g.lineWidth = k; g.lineCap = 'round'; g.stroke(); } } }
  davanti(v) { const C = this.C; v.ahead.forEach((s, i) => this.via(s.pts, C.carta, 15)); v.ahead.forEach((s, i) => i === 0 ? this.primo(s.pts, C.blu) : this.via(s.pts, C.blu, 7, [4, 9])); if (v.ind) { this.via(v.ind, C.carta, 15); this.via(v.ind, C.rosso, 10); } }
  primo(P, col) { // pieno per i primi 300 m, poi tratteggiato: più lontano è solo una stima
    let l = 300, a = [P[0]], b = null; for (let i = 1; i < P.length; i++) { if (b) { b.push(P[i]); continue; } const d = dist(P[i - 1], P[i]); if (d <= l) { a.push(P[i]); l -= d; } else { const u = l / d, q = { x: P[i - 1].x + (P[i].x - P[i - 1].x) * u, y: P[i - 1].y + (P[i].y - P[i - 1].y) * u }; a.push(q); b = [q, P[i]]; } }
    if (b) this.via(b, col, 10, [14, 9]); this.via(a, col, 10);
  }
  punto(p, col, r, t, bg) { const g = this.g, q = this.s(p); if (q[0] < -40 || q[1] < -40 || q[0] > this.w + 40 || q[1] > this.h + 40) return; g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.fillStyle = bg || this.C.carta; g.fill(); g.lineWidth = Math.max(2, r * .38); g.strokeStyle = col; g.stroke(); if (t) { g.font = '700 16px -apple-system,system-ui,sans-serif'; g.textAlign = 'left'; const x = q[0] + r + 7, y = q[1] + 6; g.strokeStyle = this.sat ? '#fff' : this.C.terra; g.lineWidth = 5; g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = this.sat ? '#101317' : this.C.ink; g.fillText(t, x, y); } return q; }
  note(v, tutto) { const C = this.C; this.toc = []; let lx = -99, ly = -99; for (const n of v.punti) { const col = { ok: C.verde, km: C.tenue, dubbia: C.ambra, saltata: C.tenue, ora: C.blu, poi: C.blu }[n.s]; const q = this.s(n.p), lab = this.sat && !tutto ? n.s === 'ora' : !tutto || Math.hypot(q[0] - lx, q[1] - ly) > 74; const z = this.punto(n.p, col, tutto || (this.sat && n.s !== 'ora') ? 5 : n.s === 'ora' ? 10 : 7, lab ? n.t : '', n.s === 'ok' ? C.verde : null); if (z && n.s === 'dubbia') segno(this.g, z, '?'); if (z) { this.toc.push({ i: n.i, x: z[0], y: z[1] }); if (lab) [lx, ly] = q; } } }
  auto_(v, tutto) { const g = this.g, q = this.s(v.pos), a = rad((v.course ?? 0) - this.rot), r = tutto ? .7 : this.sat ? .66 : 1; if (v.acc > 12 && !tutto) { g.beginPath(); g.arc(q[0], q[1], v.acc * this.z, 0, 7); g.fillStyle = 'rgba(10,85,224,.14)'; g.fill(); } g.save(); g.translate(...q); g.rotate(a); g.scale(r, r); this.panda(g); g.restore(); }
  panda(g) { // Panda 4x4 prima serie dall'alto: una scatola, cofano piatto, vetri dritti, portapacchi e ruota di scorta
    if (PANDA.complete && PANDA.naturalWidth) { const h = 88, w = h * PANDA.naturalWidth / PANDA.naturalHeight; g.drawImage(PANDA, -w / 2, -h / 2, w, h); return; }
    const b = (x, y, w, h, r, c) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = c; g.fill(); }, nero = '#15181d', bianco = '#f4f1e8', vetro = '#2c3947';
    b(-21, -40, 42, 80, 7, this.sat || !this.notte ? '#fff' : '#0c0e11'); for (const [x, y] of [[-18.5, -28], [14.5, -28], [-18.5, 14], [14.5, 14]]) b(x, y, 4, 14, 1, nero);
    b(-16, -36, 32, 72, 2.5, nero); b(-15, -33, 30, 66, 1.5, '#c8102e'); b(-14, -35, 6, 3.5, .5, '#ffe9a0'); b(8, -35, 6, 3.5, .5, '#ffe9a0'); // paraurti neri, carrozzeria, fari quadrati
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1.2; g.strokeRect(-10, -30, 20, 13); b(-13.5, -15, 27, 7.5, .8, vetro); b(-12.5, 28, 25, 3.5, .6, vetro); b(-14.5, -5, 2, 29, 0, vetro); b(12.5, -5, 2, 29, 0, vetro); // cofano, parabrezza, lunotto, finestrini
    b(-11.5, -5, 23, 30, 1, bianco); g.strokeStyle = nero; g.lineWidth = 1.6; g.strokeRect(-10, -3, 20, 26); g.beginPath(); for (const y of [2, 7]) { g.moveTo(-10, y); g.lineTo(10, y); } g.stroke(); g.beginPath(); g.arc(0, 14.5, 7, 0, 7); g.fillStyle = nero; g.fill(); g.beginPath(); g.arc(0, 14.5, 2.8, 0, 7); g.fillStyle = '#cfd3d8'; g.fill();
  }
  nomi(v, R, tutto) { // paesi, cime, oued, dune e benzina: mai uno sopra l'altro
    const g = this.g, c = this.c, B = []; if (this.z < .008) return; g.textAlign = 'center'; g.lineJoin = 'round';
    const L = this.places.filter(p => Math.abs(p.x - c.x) < R && Math.abs(p.y - c.y) < R && !(p.k === 2 && this.z < .05)).sort((a, b) => (a.k === 4 ? -1 : a.k) - (b.k === 4 ? -1 : b.k));
    for (const p of L) { const q = this.s(p); g.font = `${p.k === 5 || p.k === 3 ? 'italic ' : ''}700 15px -apple-system,system-ui,sans-serif`; const w = g.measureText(p.n).width / 2 + 5; if (q[1] < 74 && !tutto || B.some(b => Math.abs(b[0] - q[0]) < b[2] + w && Math.abs(b[1] - q[1]) < 24)) continue; B.push([q[0], q[1], w]);
      if (p.k === 4) { g.fillStyle = '#0a55e0'; g.beginPath(); g.roundRect(q[0] - w - 3, q[1] - 16, w * 2 + 6, 22, 6); g.fill(); g.fillStyle = '#fff'; g.fillText(p.n, ...q); continue; }
      g.strokeStyle = this.sat ? '#101317' : this.C.terra; g.lineWidth = 4.5; g.strokeText(p.n, ...q); g.fillStyle = this.sat ? '#fff' : this.C.tenue; g.fillText(p.n, ...q); } }
  cerchi(v) { // distanze attorno alla macchina
    if (!v.pos) return; const g = this.g, q = this.s(v.pos); for (const km of [1, 2]) { const r = km * 1000 * this.z; if (r < 40) continue; g.beginPath(); g.arc(q[0], q[1], r, 0, 7); g.setLineDash([2, 7]); g.lineCap = 'round'; for (const [c, w] of [['rgba(0,0,0,.6)', 4.5], ['#fff', 2.5]]) { g.strokeStyle = c; g.lineWidth = w; g.stroke(); } g.setLineDash([]); const x = q[0] - r * .72, y = q[1] - r * .69; g.font = '800 15px -apple-system,system-ui,sans-serif'; g.textAlign = 'center'; g.strokeStyle = '#101317'; g.lineWidth = 4.5; g.strokeText(km + ' km', x, y); g.fillStyle = '#fff'; g.fillText(km + ' km', x, y); } }
  satellite(nav) { // riquadri salvati sul telefono, caricati solo quando servono
    const I = this.sat, g = this.g, c = this.c; if (!I) return; const kx = nav.org.k, ky = 110950, R = Math.hypot(this.w, this.h) / 2 / this.z + (this.h * .3) / this.z, W = I.s * kx, H = I.s * ky, X0 = (I.w - nav.org.lon) * kx, Y0 = (I.n - nav.org.lat) * ky; if (this.z < .012) return;
    const i0 = Math.max(0, Math.floor((c.x - R - X0) / W)), i1 = Math.min(I.nx - 1, Math.floor((c.x + R - X0) / W)), j0 = Math.max(0, Math.floor((Y0 - c.y - R) / H)), j1 = Math.min(I.ny - 1, Math.floor((Y0 - c.y + R) / H)); this.ti ||= new Map(); g.save();
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = i + '_' + j; let m = this.ti.get(k); if (!m) { m = new Image(); m.src = 'sat/' + k + '.webp'; this.ti.set(k, m); if (this.ti.size > 90) this.ti.delete(this.ti.keys().next().value); } if (!m.complete || !m.naturalWidth) continue; const a = this.s({ x: X0 + i * W, y: Y0 - j * H }), d = devicePixelRatio > 3 ? 3 : devicePixelRatio || 1, u = W * this.z / m.naturalWidth, v = H * this.z / m.naturalHeight; g.setTransform(d * this.cs * u, -d * this.sn * u, d * this.sn * v, d * this.cs * v, d * a[0], d * a[1]); g.drawImage(m, 0, 0, m.naturalWidth + 1, m.naturalHeight + 1); }
    g.restore(); if (this.notte) { g.fillStyle = 'rgba(8,10,14,.5)'; g.fillRect(0, 0, this.w, this.h); }
  }
  scala() { let m = 90 / this.z; const p = 10 ** Math.floor(Math.log10(m)); m = [5, 2, 1].map(k => k * p).find(k => k <= m); this.sc = { w: m * this.z, t: m >= 1000 ? m / 1000 + ' km' : m + ' m' }; }
  inquadra(P, m = 46) { this.dim(); const X = P.map(p => p.x), Y = P.map(p => p.y), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Y), d = Math.max(...Y); this.z = Math.min(1, (this.w - 2 * m) / Math.max(200, b - a), (this.h - 2 * m) / Math.max(200, d - c)); this.zmin = this.z * .6; return { x: (a + b) / 2, y: (c + d) / 2 }; }
}
