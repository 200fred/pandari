// Motore di navigazione. Nessuna dipendenza dallo schermo: si prova da solo con tools/prova.mjs
export const rad = d => d * Math.PI / 180, norm = d => ((d % 360) + 360) % 360;
export const diff = (a, b) => ((a - b + 540) % 360 + 360) % 360 - 180; // a-b in -180..180
export const bearing = (a, b) => norm(Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI);
export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

const K = 121, G = 5, H0 = 60, SC = [-.02, -.015, -.01, -.005, 0, .005, .01, .015, .02].map(x => 1 + x), R = SC.length, KEYS = ['i', 'j', 'S', 'P', 'W', 'scale', 'log', 'mode', 'alarm', 'mute', 'muteI', 'wrong', 'vmStart', 'vmDone', 'obs', 'd4', 'cus', 'sus', 'cut'];
export const DEF = { maxAcc: 35, step: 8, amber: 2.6, red: 5.2 };
const gs = (e, s) => Math.exp(-.5 * (e / s) ** 2) / (s * 2.5066), lim = (v, a, b) => Math.max(a, Math.min(b, v));

export class Nav {
  constructor(stage, opt = {}) {
    this.stage = stage; this.N = stage.notes; this.o = { ...DEF, ...opt }; this.is4x4 = opt.is4x4 !== false;
    this.org = null; this.trk = []; this.d = 0;
    this.i = 0; this.j = 1; this.scale = 1; this.obs = {}; this.W = SC.map(c => Math.exp(-.5 * ((c - 1) / .007) ** 2)); this.S = SC.map(() => 0); this.peak(15);
    this.log = this.N.map(() => null); this.mode = 'attesa'; // attesa | nav | indietro | 4x4 | fine
    this.alarm = null; this.cus = 0; this.sus = null; this.cut = 0; this.mute = 0; this.undoS = []; this.ev = []; this.wrong = []; this.last = null; this.vmStart = null; this.vmDone = [];
  }
  xy(f) { if (!this.org) this.org = { lat: f.lat, lon: f.lon, k: Math.cos(rad(f.lat)) * 111320 }; return { x: (f.lon - this.org.lon) * this.org.k, y: (f.lat - this.org.lat) * 110950 }; }
  ll(p) { return { lat: this.org.lat + p.y / 110950, lon: this.org.lon + p.x / this.org.k }; }
  // punto della traccia alla distanza percorsa d
  at(d) {
    const T = this.trk; if (!T.length) return null; if (d <= T[0].d) return T[0]; if (d >= T[T.length - 1].d) return T[T.length - 1];
    let a = 0, b = T.length - 1; while (b - a > 1) { const m = (a + b) >> 1; T[m].d <= d ? a = m : b = m; }
    const u = (d - T[a].d) / (T[b].d - T[a].d || 1); return { x: T[a].x + (T[b].x - T[a].x) * u, y: T[a].y + (T[b].y - T[a].y) * u, d, t: T[a].t + (T[b].t - T[a].t) * u };
  }
  brg(a, b) { a = Math.max(a, this.trk[0]?.d ?? 0); b = Math.min(b, this.d); if (b - a < 12) return null; return bearing(this.at(a), this.at(b)); }
  get next() { return this.N[this.i + 1] || null; }
  get cur() { return this.N[this.i]; }
  done() { return this.pos_() - this.cur.km * 1000; }
  pos_() { return this.est; }               // posizione stimata sul roadbook, in metri
  km() { return Math.max(this.cur.km, this.pos_() / 1000); }
  get sig() { return this.sd; }
  emit(type, x = {}) { this.ev.push({ type, ...x }); }
  // ---- filtro: 9 scale del contachilometri (±2%) x 121 scarti (±300 m)
  peak(sd, at = null) { if (at != null) this.S = SC.map(() => at); this.P = SC.map((_, r) => Array.from({ length: K }, (_, b) => (Math.exp(-.5 * ((b - H0) * G / sd) ** 2) + 1e-7) * this.W[r])); this.normP(); }
  normP() {
    let t = 0; for (const Q of this.P) for (const p of Q) t += p; let m = 0, v = 0, top = 0, tx = 0; this.W = SC.map(() => 0);
    for (let r = 0; r < R; r++) { const Q = this.P[r]; let w = 0, c = 0; for (let b = 0; b < K; b++) { const p = Q[b] /= t; w += p; c += p * (b - H0) * G; m += p * (this.S[r] + (b - H0) * G); } this.W[r] = w; const k = Math.round(c / w / G); if (Math.abs(k) > 20) this.shift(r, k); }
    for (let r = 0; r < R; r++) for (let b = 0; b < K; b++) { const x = this.S[r] + (b - H0) * G, p = this.P[r][b]; v += p * (x - m) ** 2; }
    // attorno alla cima più alta, non la media fra due cime lontane
    const H = {}; for (let r = 0; r < R; r++) for (let b = 0; b < K; b++) { const q = Math.round((this.S[r] + (b - H0) * G) / 10); H[q] = (H[q] || 0) + this.P[r][b]; } for (const q in H) { const z = H[q] + (H[+q - 1] || 0) + (H[+q + 1] || 0); if (z > top) { top = z; tx = +q; } }
    let w = 0, c = 0; for (let q = tx - 5; q <= tx + 5; q++) if (H[q]) { w += H[q]; c += H[q] * q * 10; } this.est = c / w; this.sd = Math.sqrt(v); this.scale = SC.reduce((a, c, r) => a + c * this.W[r], 0);
  }
  shift(r, k) { const Q = this.P[r]; this.P[r] = Q.map((_, b) => Q[b + k] ?? 1e-12); this.S[r] += k * G; for (const n in this.obs) { const o = this.obs[n], z = {}; for (const q in o) { const a = Math.floor(q / K), b = q % K; if (a !== r) z[q] = o[q]; else if (b - k >= 0 && b - k < K) z[q - k] = o[q]; } this.obs[n] = z; } }
  mixS() { // la scala può cambiare piano piano (gomme, sabbia)
    const best = this.W.indexOf(Math.max(...this.W)); for (let r = 0; r < R; r++) if (this.W[r] < 1e-5 && Math.abs(this.S[r] - this.S[best]) > 80) this.S[r] = this.S[best];
    const N = this.P.map(Q => Q.map(p => p * .985)); for (let r = 0; r < R; r++) for (const q of [r - 1, r + 1]) if (q >= 0 && q < R) { const o = Math.round((this.S[r] - this.S[q]) / G); for (let b = 0; b < K; b++) if (b + o >= 0 && b + o < K) N[q][b + o] += this.P[r][b] * .0075; } this.P = N;
  }
  seen(c, n) { // cosa si vede sulla traccia attorno al punto c, confrontato con la nota
    if (c - 40 < this.cut) return null; const a = this.brg(Math.max(this.cut, c - 62), c - 8), b = this.brg(c + 8, c + 50); if (a == null || b == null) return null;
    const D = diff(b, a), h = n.h.find(q => (q.at || 0) <= n.turnAt + 5), eH = h ? Math.abs(diff(b, h.h)) : null; return { D, eT: Math.abs(D - n.turn), eH, k: h?.k };
  }
  on(o, n) { // quanto è normale vedere questo se siamo sulla strada giusta
    const t = Math.abs(n.turn); let L = t < 12 ? .8 * gs(o.D - n.turn, 15) + .2 * gs(o.D - n.turn, 48) : .92 * gs(o.D - n.turn, 13 + t * .15) + .08 * gs(o.D, 60);
    if (o.eH != null) L *= .93 * gs(o.eH, { fisso: 13, medio: 22, verso: 32 }[o.k]) + .07 / 360; return L;
  }
  offr(o) { // e quanto lo è su una strada qualsiasi
    let L = .75 * gs(o.D, 15) + .25 * gs(o.D, 55); if (o.eH != null) L *= .45 * gs(o.eH, 55) + .55 / 360; return L;
  }
  track(L) {
    this.dif = (this.dif || 0) + L * .1; this.mx = (this.mx || 0) + L; if (this.mx > 1000) { this.mx = 0; this.mixS(); } const df = this.dif > 11; let p = 0; if (df) { p = Math.min(.24, this.dif / (2 * G * G)); this.dif = 0; }
    const lag = 54, cd = this.d - lag, h1 = this.brg(cd - 40, cd - 6), h2 = this.brg(cd + 6, cd + 40), cur = h1 != null && h2 != null && cd - 40 > this.cut ? Math.abs(diff(h2, h1)) : 0, C = {};
    const lowS = Math.min(...this.S) - 420, near = []; for (let k = Math.max(1, this.i - 2); k < this.N.length; k++) { const n = this.N[k], ap = n.km * 1000 + n.turnAt; if (n.km * 1000 > Math.max(...this.S) + 400) break; if (ap > lowS) near.push([k, n, ap]); }
    for (let r = 0; r < R; r++) {
      const s0 = this.S[r]; this.S[r] += L * SC[r]; if (df) { const Q = this.P[r]; this.P[r] = Q.map((x, b) => x * (1 - 2 * p) + (Q[b - 1] ?? x) * p + (Q[b + 1] ?? x) * p); }
      for (let b = 0; b < K; b++) {
        const e = (b - H0) * G, lo = s0 + e - lag, hi = this.S[r] + e - lag; let expl = false;
        for (const [k, n, ap] of near) {
          if (Math.abs(n.turn) >= 15 && Math.abs(ap - hi) < 45) expl = true; if (!(ap > lo && ap <= hi)) continue;
          const c = cd - (hi - ap) / SC[r], key = k + ':' + Math.round(c / 4), o = key in C ? C[key] : C[key] = this.seen(c, n); if (!o) continue; o.on ??= this.on(o, n); o.off ??= this.offr(o);
          (this.obs[k] ||= {})[r * K + b] = [Math.round(o.D), this.P[r][b], o.on, c, o.off]; this.P[r][b] *= o.on / .02;
        } if (cur > 42 && !expl) this.P[r][b] *= Math.pow(.35, L / 45);
      }
    } this.normP();
  }
  judge() { // giudica le note già alle spalle: prova a favore o contro, sommata nota dopo nota
    for (; this.j <= this.N.length - 1; this.j++) {
      const k = this.j, n = this.N[k], ap = n.km * 1000 + n.turnAt, past = this.pos_() - ap; if (past < 58) return;
      let u = 0; for (let r = 0; r < R; r++) for (let b = 0; b < K; b++) if (this.S[r] + (b - H0) * G - 54 < ap) u += this.P[r][b]; if (u > .05 && past < 190) return;
      const O = this.obs[k]; delete this.obs[k]; const l = this.log[k] ||= { s: 'km', d: this.d - past / this.scale }; if (l.how === 'tu' || l.how === 'ritorno' || !O) continue;
      let w = 0, on = 0, off = 0, c = 0, D = 0; for (const b in O) { const o = O[b]; w += o[1]; on += o[1] * o[2]; off += o[1] * o[4]; c += o[1] * o[2] * o[3]; D += o[1] * o[2] * o[0]; } if (w < .3) continue; c /= on; D /= on;
      const t = Math.abs(n.turn), v = lim(Math.log(off / on), -4, 3.6), info = t >= 25 || n.h.length > 0; l.D = Math.round(D);
      if (info && v < -.7) { l.s = 'ok'; l.how = t >= 25 ? 'svolta' : 'rotta'; if (t >= 25) l.d = c - n.turnAt / this.scale; } else if (v > 1.2) { l.s = 'dubbia'; l.how = t >= 25 ? 'svolta' : 'rotta'; }
      if (this.weigh(v, k, l.d, t >= 25 && Math.abs(D) < t * .5 || D * n.turn < 0 && t >= 25 ? (D * n.turn < -900 ? 'svolta' : 'mancata') : 'rotta')) return;
    }
  }
  weigh(v, k, d, why) {
    if (this.mute > 0) { if (v < -.7) this.mute = 0; else return false; }
    if (v > .5 && (!this.sus || this.cus < .8)) this.sus = { k, d, why, v }; this.cus = Math.max(0, Math.min(this.cus, 7) + v); if (this.cus === 0) this.sus = null;
    if (this.cus < this.o.amber * .6 && this.alarm?.level === 1) this.alarm = null;
    if (this.cus >= this.o.red) { this.red(); return true; }
    if (this.cus >= this.o.amber && !this.alarm) { this.alarm = { level: 1, why, note: k }; this.emit('dubbio', { why }); } return false;
  }
  // rotta attesa adesso, se il roadbook la dice
  expected() {
    const n = this.cur, s = this.done(); let best = null;
    for (const q of n.h) { const from = q.at || (q.k === 'verso' && n.h.length > 1 ? 300 : 0); if (s >= from) best = { ...q, from }; }
    if (!best || (best.from < n.turnAt && s > n.turnAt - 20)) return null; const reach = { fisso: 400, medio: 500, verso: 800 }[best.k], m = 90 + this.sd;
    return { h: best.h, k: best.k, from: best.from, valid: s >= Math.max(best.from, n.turnAt) + m && s <= best.from + reach, tol: { fisso: 38, medio: 50, verso: 65 }[best.k] };
  }
  start(i = 0) { this.push(); this.mode = 'nav'; this.set(i, 12); this.log[i] = { s: 'ok', d: this.d, how: 'partenza' }; this.vm(i); this.emit('partenza'); }
  set(i, sd, extra = 0) { this.i = i; this.j = i + 1; this.obs = {}; this.peak(sd, this.N[i].km * 1000 + extra); this.sus = null; this.cus = 0; this.hw = 0; this.alarm = null; this.mute = 0; this.mode = 'nav'; this.t0 = this.last?.t; }
  push() { this.undoS.push(JSON.stringify(KEYS.map(k => this[k] ?? null))); if (this.undoS.length > 12) this.undoS.shift(); }
  undo() { const s = this.undoS.pop(); if (!s) return false; const v = JSON.parse(s); KEYS.forEach((k, n) => this[k] = v[n]); this.normP(); return true; }
  vm(i, exact) { // settore a media imposta: cronometro e passaggi
    const n = this.N[i], t = this.last?.t ?? 0; let v = this.vmStart;
    if (n.vm && (!v || v.end)) { if (v) this.vmDone.push(v); v = this.vmStart = { i, t, pass: {}, end: null }; }
    if (!v || v.end) return;
    const sp = Math.max(3, this.last?.speed ?? 8), late = exact || i === v.i ? 0 : Math.max(0, this.done()) / sp;
    v.pass[i] = { ideal: this.vmIdeal(i, v.i), real: (t - v.t) / 1000 - late, tu: !!exact }; if (!n.vm) { v.end = i; this.emit('finevm'); }
  }
  vmIdeal(i, from) { let id = 0; for (let k = from; k < i; k++) id += this.N[k + 1].part / (this.N[k].vm || 40) * 3600; return id; }
  vmVia(t) { const v = this.vmStart; if (v && !v.end) { const d = (t - v.t) / 1000; v.t = t; for (const k in v.pass) if (+k !== v.i) v.pass[k].real -= d; } } // via dato dal commissario
  here(i) { // l'utente dice: sono esattamente su questa nota
    this.push(); for (let k = this.i + 1; k < i; k++) if (!this.log[k]) this.log[k] = { s: 'saltata', d: null };
    this.set(i, 8); this.log[i] = { s: 'ok', d: this.d, how: 'tu' }; this.vm(i, true); this.after(i, 'ok');
  }
  after(i, s) { this.emit('nota', { i, s }); if (this.is4x4 && this.stage.split4x4 && this.N[i].km === this.stage.split4x4.leave) { this.mode = '4x4'; this.d4 = this.d; this.emit('4x4'); } if (i === this.N.length - 1) { this.mode = 'fine'; this.emit('fine'); } }
  suggest() { const n = this.next; if (!n) return this.i; return n.km * 1000 - this.pos_() < this.done() ? this.i + 1 : this.i; }
  adjust(m) { this.push(); this.S = this.S.map(x => x + m); this.normP(); }
  right() { // «sono giusto»: niente più allarmi per le prossime due note, poi si ricomincia a controllare
    this.push(); const w = this.alarm?.w; this.wrong = this.wrong.filter(q => !(w && q.a === w.a && q.b === w.b)); this.mode = 'nav'; this.alarm = null; this.mute = 2; this.cus = 0; this.sus = null; this.obs = {}; this.peak(Math.min(80, this.sd + 25), this.est);
  }
  rejoin() { this.here(this.N.findIndex(n => n.km === this.stage.split4x4.rejoin)); }
  red() { // l'errore è alla nota che non torna, se era una svolta non fatta; altrimenti alla nota subito prima. Da lì, una alla volta, più indietro
    this.push(); const z = this.sus || { k: this.i, d: this.d, why: 'rotta', v: 1 }; let k = z.k; if (z.why === 'rotta') { k--; while (k > 0 && this.log[k]?.d == null) k--; }
    const target = Math.max(0, (this.log[k]?.d ?? z.d) + this.N[k].turnAt / this.scale), w = { a: target, b: this.d };
    this.wrong.push(w); this.alarm = { level: 2, why: z.why, target, need: k, w, top: this.d, near: this.d, left: this.d - target }; this.mode = 'indietro'; this.emit('errore', { why: z.why });
  }
  further() { // «non è qui»: ancora più indietro, alla nota sicura precedente
    const a = this.alarm; if (!a || a.need <= 0) return; let k = a.need - 1; while (k > 0 && this.log[k]?.d == null) k--; a.need = k; a.target = Math.max(0, (this.log[k]?.d ?? 0) + this.N[k].turnAt / this.scale); a.w.a = a.target; a.hit = false; a.left = dist(this.pos, this.at(a.target));
  }
  rbAt(d) { let k = this.N.length - 1; while (k > 0 && !(this.log[k]?.d != null && this.log[k].d <= d)) k--; return { k, s: this.N[k].km * 1000 + (d - (this.log[k]?.d ?? d)) * this.scale }; }
  feed(f) {
    this.ev = []; this.weak = f.acc > this.o.maxAcc; if (this.weak) return this.ev; const p = { ...this.xy(f), t: f.t }; this.pos = p; this.last = f;
    const T = this.trk, q = T[T.length - 1]; if (!q) { T.push({ ...p, d: 0 }); return this.ev; }
    const L = dist(p, q), dt = (f.t - q.t) / 1000;
    if (L < Math.max(this.o.step, f.acc * .5) || (f.speed != null && f.speed >= 0 && f.speed < .7 && L < 25)) return this.ev;
    if (L / Math.max(dt, .5) > 60 && !this.jump) { this.jump = true; return this.ev; } this.jump = false;
    this.d += L; T.push({ ...p, d: this.d }); this.course = this.brg(this.d - 35, this.d) ?? this.course;
    if (this.mode === 'nav') { this.track(L); if (L > 150) this.peak(Math.min(150, this.sd + L * .1), this.est); this.nav(L); } else if (this.mode === 'indietro') { if (!this.alarm.rev) this.track(L); this.back(L); }
    return this.ev;
  }
  nav(L) {
    if (this.reversing(L)) return;
    let n; while (this.mode === 'nav' && (n = this.next) && this.pos_() >= n.km * 1000 + n.turnAt * .5 + (n === this.N[this.N.length - 1] ? 0 : 5)) {
      this.i++; const d = this.d - this.done() / this.scale; this.log[this.i] = { s: 'km', d, how: 'km' }; if (this.mute > 0) this.mute--; this.hw = 0; this.hs = 0; this.vm(this.i); this.after(this.i, 'km');
    }
    if (this.mode !== 'nav') return; this.judge(); if (this.mode !== 'nav') return;
    const e = this.expected(); if (e?.valid && (this.hs = (this.hs || 0) + L) > 60 && this.d - 60 > this.cut) { // direzione tenuta lungo il tratto
      this.hs = 0; const x = Math.abs(diff(this.brg(this.d - 60, this.d), e.h)), s = { fisso: 17, medio: 26, verso: 38 }[e.k]; let v = .6 * Math.log((.45 * gs(x, 55) + .55 / 360) / (.88 * gs(x, s) + .12 / 360));
      v = lim(v, -1 - this.hw, 2.6 - this.hw); this.hw += v; this.weigh(v, this.i + 1, this.d, 'rotta');
    }
  }
  nearest(a, b) { // punto più vicino della traccia fra a e b
    let m = null; for (let k = this.trk.length - 1; k >= 0; k--) { const t = this.trk[k]; if (t.d > b) continue; if (t.d < a - 15) break; const l = dist(t, this.pos); if (!m || l < m.l) m = { l, d: t.d, k }; } return m;
  }
  turned(L, o) { // sta percorrendo al contrario la propria traccia?
    const m = this.nearest(this.d - 260 - 2 * (o.rv || 0), this.d - 40 - (o.rv || 0)); if (!m || m.l > 17) { o.rv = 0; return null; } const q = this.brg(m.d - 20, m.d + 20);
    if (q == null || Math.abs(diff(this.course, q)) < 150) { o.rv = 0; return null; } o.rv = (o.rv || 0) + L; return o.rv > (o.w ? 28 : 45) ? m : null;
  }
  reversing(L) { // inversione decisa da voi, senza allarme
    const m = this.turned(L, this); if (!m) return false; this.rv = 0; this.push(); const z = this.sus, k = z ? Math.max(0, z.why === 'rotta' ? z.k - 1 : z.k) : this.i, tg = Math.max(0, (this.log[k]?.d ?? 0) + this.N[k].turnAt / this.scale), w = { a: tg, b: this.d }; this.wrong.push(w);
    this.alarm = { level: 1, why: 'inversione', target: tg, need: k, w, top: (this.d + m.d) / 2, near: m.d, on: m.d, left: Math.max(0, m.d - tg), soft: true, rev: true }; this.mode = 'indietro'; this.emit('inversione'); return true;
  }
  back(L) {
    const a = this.alarm, t = this.at(a.target); let dt = dist(this.pos, t);
    if (!a.rev) { // allarme dato, ma si va ancora avanti
      const m = this.turned(L, a); a.left = this.d - a.target; a.to = t; if (m) { a.rev = true; a.top = (this.d + m.d) / 2; a.on = m.d; } else if (dt < 22 && this.d - a.target > 120) return this.resume(a.target, 0, 'tornato', a.need); else { a.fwd = (a.fwd || 0) + L; if (a.fwd > 900) { this.right(); this.emit('ripreso'); } return; }
    }
    const m = this.nearest(Math.max(0, a.on - 260), Math.min(a.top, a.on + 260)), q = this.brg(m.d - 20, m.d + 20); a.near = m.d; a.off = m.l; if (dt < 20 && !a.hit) { a.hit = true; this.emit('bersaglio', { i: a.need }); }
    if (m.d < a.target - 25 && m.l < 20) a.hit = true; a.left = m.l < 60 ? Math.abs(m.d - a.target) : dt; a.to = m.l < 60 && m.d > a.target ? this.at(Math.max(a.target, m.d - 45)) : t;
    if (m.l < 20) { a.on = m.d; a.br = 0; if (q != null && Math.abs(diff(this.course, q)) < 40) { a.fw = (a.fw || 0) + L; if (a.fw > 50) this.resume(m.d, 0, 'ripreso'); } else a.fw = 0; }
    else { a.fw = 0; a.br = (a.br || 0) + L; if (m.l > 28 && a.br > 42) this.resume(a.on, a.br + 12, 'tornato'); } // ha preso un altro ramo
  }
  resume(d, run, type, force) { // riparte dal punto d della vecchia traccia, avendo già fatto run metri sul ramo nuovo
    const a = this.alarm, r = this.rbAt(d); let k = force ?? r.k, s = r.s, near = false;
    if (type === 'tornato') { let best = 110; for (let q = Math.max(0, r.k - 1); q <= Math.min(this.N.length - 1, r.k + 2); q++) { const e = Math.abs(this.N[q].km * 1000 + this.N[q].turnAt - s) - (Math.abs(this.N[q].turn) >= 25 ? 40 : 0) - (q === a.need ? 40 : 0); if (e < best) { best = e; k = q; near = true; } } if (near) s = this.N[k].km * 1000 + this.N[k].turnAt; }
    a.w.a = d; a.w.b = this.d; for (let q = k + 1; q < this.N.length; q++) this.log[q] = null; const keep = this.log[k]; this.set(k, near ? 18 : 28, s - this.N[k].km * 1000 + run * this.scale); this.log[k] = near ? { s: 'ok', d, how: 'ritorno' } : keep || { s: 'km', d, how: 'km' };
    this.cut = this.d - run; if (type === 'ripreso' && !a.soft && !a.hit) this.mute = 2; this.emit(type, { i: k });
  }
  vmInfo(t) { // ritardo (+) o anticipo (-) in secondi, con l'incertezza dovuta ai metri
    const v = this.vmStart; if (!v || v.end) return null; const vm = this.cur.vm || 40, D = Math.max(0, this.done()), nx = this.next, real = (t - v.t) / 1000;
    const id = this.vmIdeal(this.i, v.i) + Math.min((nx?.part ?? 0) * 1000, D) / (vm / 3.6), p = v.pass[this.i], dt = p ? real - p.real : 0; let e = this.i; while (this.N[e]?.vm) e++;
    return { target: vm, ideal: id, real, delta: real - id, inc: Math.min(this.sd, 80) / (vm / 3.6), media: dt > 5 && D > 40 ? D / dt * 3.6 : null, next: nx && { km: nx.km, ideal: this.vmIdeal(this.i + 1, v.i), vm: nx.vm }, tot: this.vmIdeal(e, v.i), fine: this.N[e]?.km };
  }
  giveUp() { // «torniamo indietro», deciso da voi
    if (this.mode !== 'nav') return; if (!this.sus) { let k = this.i; while (k > 0 && this.log[k]?.s !== 'ok') k--; this.sus = { k, d: this.log[k]?.d ?? 0, why: 'svolta', v: 3 }; } this.red();
  }
  // percorso previsto delle prossime note, dalla posizione dell'ultima nota
  ahead(count = 4) {
    if (!this.trk.length) return []; const bd = this.log[this.i]?.d ?? this.d; let p = this.at(bd), h = this.brg(bd - 60, bd - 5) ?? this.course ?? this.cur.h[0]?.h ?? 0; const out = [];
    for (let k = this.i; k < Math.min(this.N.length - 1, this.i + count); k++) {
      const n = this.N[k], D = this.N[k + 1].part * 1000; let cs = []; const sure = n.h.length > 0;
      if (n.turnAt) cs.push([0, h], [n.turnAt, h + n.turn]); else cs.push([0, h + n.turn]);
      for (const q of n.h) { const a = q.at || (q.k === 'verso' && n.h.length > 1 ? 300 : 0); cs = cs.filter(c => c[0] !== a); cs.push([a, q.h]); } cs.sort((a, b) => a[0] - b[0]);
      const pts = [p]; cs.forEach((c, j) => { const e = Math.min(D, cs[j + 1]?.[0] ?? D); if (e <= c[0]) return; p = { x: p.x + (e - c[0]) * Math.sin(rad(c[1])), y: p.y + (e - c[0]) * Math.cos(rad(c[1])) }; pts.push(p); h = c[1]; });
      out.push({ i: k + 1, pts, sure });
    } return out;
  }
  save() { const { stage, N, o, ev, undoS, ...r } = this; r.trk = this.trk.map(p => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10, d: Math.round(p.d * 10) / 10, t: p.t })); return JSON.stringify({ id: stage.id, r }); }
  static load(stage, s, opt) { const j = JSON.parse(s); if (j.id !== stage.id) return null; const n = new Nav(stage, opt); Object.assign(n, j.r); return n; }
}
