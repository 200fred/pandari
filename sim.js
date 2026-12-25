// Guida simulata: strada "vera" con curve non scritte, GPS rumoroso, soste, chilometri che non tornano, errori ai bivi.
import { rad, norm, diff, bearing, dist } from './engine.js';
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export function road(stage, seed = 1, opt = {}) {
  const r = rng(seed), g = () => (r() + r() + r() + r() - 2) * 1.2, N = stage.notes, odo = opt.odo ?? 1 + (r() - .5) * .03;
  let x = 0, y = 0, h = 270; const P = [{ x, y, s: 0 }], J = [{ s: 0, k: 0 }]; let s = 0; const ST = 5;
  for (let k = 0; k < N.length - 1; k++) {
    const n = N[k], D = N[k + 1].part * 1000 * odo + g() * 6; let cs = []; if (n.turnAt) cs.push([n.turnAt, n.turn, 1]); else if (n.turn) cs.push([0, n.turn, 1]);
    const jit = (opt.jit ?? 1) * 9; let wob = 0, want = h, vw = 0; const nx = N[k + 1]; let used = 0;
    // bordo della prossima nota: arrivo con una direzione compatibile con la sua svolta e i suoi gradi
    const nh = nx.h.find(q => (q.at || 0) <= nx.turnAt + 5), arr = nh ? norm(nh.h - nx.turn + g() * 8) : null;
    for (let d = 0; d < D; d += ST) {
      const rb = d / odo; for (const c of cs) if (!c[3] && rb >= c[0]) { c[3] = 1; want = norm(want + c[1] + g() * 13); }
      for (const q of n.h) { const a = q.at || (q.k === 'verso' && n.h.length > 1 ? 300 : 0); if (rb >= a && !q['_' + seed + k]) { } if (rb >= a && used < a + 1) { want = norm(q.h + g() * (q.k === 'fisso' ? 6 : 13)); used = a + 1; } }
      const last = n.h.length ? 450 : 150; if (rb > last && D - d > 250) { vw += g() * 1.1; vw *= .96; want = norm(want + vw * .55 * (opt.bend ?? 1)); }
      if (arr != null && D - d < 220 && rb > 60 && D - d > 40) { const e = diff(arr, want); want = norm(want + e * ST / Math.max(ST, D - d - 40)); }
      wob = wob * .97 + g() * jit * .14; const e = diff(want, h); h = norm(h + Math.max(-16, Math.min(16, e))); const hh = rad(h + wob);
      x += ST * Math.sin(hh); y += ST * Math.cos(hh); s += ST; P.push({ x, y, s });
    } J.push({ s, k: k + 1 });
  } return { P, J, odo, len: s };
}
const at = (P, s) => { const i = Math.max(0, Math.min(P.length - 2, Math.floor(s / 5))), u = (s - P[i].s) / 5; return { x: P[i].x + (P[i + 1].x - P[i].x) * u, y: P[i].y + (P[i + 1].y - P[i].y) * u }; };
export class Drive { // guida che sbaglia ai bivi indicati e obbedisce all'app dopo qualche secondo
  constructor(stage, { seed = 1, errors = {}, from = 0, to = null, speed = 11, noise = 3.5, origin = { lat: 31.0991, lon: -4.0182 }, road: rd = null, react = 4, drop = .003, heed = .4 } = {}) {
    Object.assign(this, { stage, errors: { ...errors }, speed, noise, origin, react, drop, heed }); this.rd = rd || road(stage, seed); this.r = rng(seed * 7 + 3); this.s = this.rd.J[from].s; this.end = to == null ? this.rd.len : this.rd.J[to].s; this.t = 0; this.v = 0; this.nx = this.ny = 0; this.off = null; this.k = from; this.wait = 0; this.gone = 0;
  }
  step(dt, nav) {
    this.t += dt; const g = () => (this.r() + this.r() + this.r() + this.r() - 2) * 1.2; const P = this.rd.P, J = this.rd.J;
    if (this.stop > 0) { this.stop -= dt; this.v = 0; } else { const c = this.speed * (.8 + .2 * Math.sin(this.t / 37)); this.v += (c - this.v) * .3 + g() * .3; this.v = Math.max(1.5, this.v); if (this.r() < .0006 * dt) this.stop = 20 + this.r() * 60; }
    const mv = this.v * dt; let p;
    if (!this.off) {
      const ps = this.s; this.s += mv; const j = J[this.k + 1], n = this.stage.notes[this.k + 1];
      const jx = j && j.s + (n?.turnAt || 0) * this.rd.odo; if (j && this.s >= jx && ps < jx + 40) { this.k++; const e = this.errors[this.k]; if (e != null) { delete this.errors[this.k]; const a = at(P, jx - 30), b = at(P, jx); this.off = { p: b, h: norm(bearing(a, b) + e), run: this.s - jx, trail: [], phase: 0, heed: this.r() < (this.heed ?? .4), js: jx }; this.info = { k: this.k, out: 0 }; } }
      else if (j && this.s >= jx) this.k++;
      p = at(P, this.s);
    }
    if (this.off) {
      const o = this.off; if (o.phase === 0) { o.h = norm(o.h + g() * 1.5); const q = o.trail.at(-1) || o.p; const z = { x: q.x + mv * Math.sin(rad(o.h)), y: q.y + mv * Math.cos(rad(o.h)) }; o.trail.push(z); this.info.out += mv; p = z; if (nav?.mode === 'indietro' || (o.heed && nav?.alarm)) { this.wait += dt; if (this.wait > this.react) { o.phase = 1; this.wait = 0; o.back = this.info.out; } } if (this.info.out > 3000) { this.lost = true; o.phase = 1; o.back = this.info.out; } }
      else { o.back -= mv; let l = this.info.out, i = o.trail.length - 1; const f = Math.max(0, o.back / this.info.out) * i; p = o.trail[Math.round(f)] || o.p; if (o.back <= -5) { this.off = null; this.s = o.js + 2; p = at(P, this.s); } }
    }
    this.nx = this.nx * .94 + g() * this.noise * .34; this.ny = this.ny * .94 + g() * this.noise * .34;
    const la = this.origin.lat + (p.y + this.ny) / 110950, lo = this.origin.lon + (p.x + this.nx) / (Math.cos(rad(this.origin.lat)) * 111320); this.true = p;
    if (this.r() < this.drop) this.hole = 8; if (this.hole > 0) { this.hole -= dt; return null; }
    return { t: Math.round(this.t * 1000), lat: la, lon: lo, acc: 5 + this.r() * 6, speed: this.v, true: p };
  }
  get over() { return this.s >= this.end; }
}
