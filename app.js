import { Nav, diff, bearing, dist, rad, norm } from './engine.js';
import { Drive, road } from './sim.js';
import { Mappa } from './map.js';
import { parla, suono, sblocca, setVoce, pronte } from './voce.js';
import { completo, scaricaTutto, apriPacchetto } from './rete.js';
import { leggi, scrivi, togli, tutte } from './dati.js';

const $ = s => document.querySelector(s), el = id => document.getElementById(id);
const kmT = (k, d = 2) => k.toFixed(d).replace('.', ','), mmss = s => { const n = s < 0 ? '-' : '', a = Math.round(Math.abs(s)); return n + (a >= 3600 ? Math.floor(a / 3600) + ':' + String(Math.floor(a / 60) % 60).padStart(2, '0') : Math.floor(a / 60)) + ':' + String(a % 60).padStart(2, '0'); };
const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PREF = { tema: 'auto', voce: true, is4x4: true, sat: false, ...JSON.parse(localStorage.getItem('pandari') || '{}') }, salvaPref = () => localStorage.setItem('pandari', JSON.stringify(PREF));
let stage, imgs = null, nav, sim = null, mappa, mapData, watch = null, lock = null, timer = null, vis = null, vCourse = 0, gpsT = 0, acc = 0, dettoK = {}, okT = 0, okI = 0, lastSave = 0, ultimoHtml = {};
const img = i => imgs?.[i] ?? '';
const met = (id, h) => { if (ultimoHtml[id] !== h) { ultimoHtml[id] = h; el(id).innerHTML = h; } };

const IC = { si: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.800 12 21 12 21z"/><path d="M9 9.500l2.200 2.200L15.200 7.800"/>', rb: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M5 9.600h14M5 15.300h14M8.500 2.500v3M12 2.500v3M15.500 2.500v3"/>', mp: '<path d="M3 6.500l6-2.500 6 2.500 6-2.500v13.500l-6 2.500-6-2.500-6 2.500z"/><path d="M9 4v13.500M15 6.500V20"/>', pc: '<circle cx="6" cy="19" r="2"/><circle cx="18" cy="5" r="2"/><path d="M8 19h6.500a3.500 3.500 0 0 0 0-7h-5a3.500 3.500 0 0 1 0-7H16"/>', mn: '<path d="M4 6h16M4 12h16M4 18h16"/>' }, ico = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
let vistaRb = false, rbI = -9;
// ---------- tema
function tema() { const h = new Date().getHours(), n = PREF.tema === 'notte' || PREF.tema === 'auto' && (h >= 19 || h < 7); document.documentElement.dataset.tema = n ? 'notte' : 'giorno'; if (mappa) mappa.C = null; }

// ---------- frecce
function freccia(n, col = 'currentColor') {
  const t = Math.max(-165, Math.min(165, n.turn)), a = rad(t), x = 50 + 40 * Math.sin(a), y = 52 - 40 * Math.cos(a), hx = Math.sin(a), hy = -Math.cos(a);
  const p = (f, s) => `${(x + hx * f - hy * s).toFixed(1)},${(y + hy * f + hx * s).toFixed(1)}`, bx = x - hx * 12, by = y - hy * 12;
  return `<svg viewBox="0 0 100 100" fill="none" stroke="${col}" stroke-width="13" stroke-linejoin="round"><path d="M50 98V${Math.abs(t) < 12 ? 40 : 62}Q50 52 ${bx.toFixed(1)} ${by.toFixed(1)}"/><path d="M${p(9, 0)}L${p(-17, 20)}L${p(-17, -20)}Z" fill="${col}" stroke-width="3"/></svg>`;
}
const giro = g => `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="12" stroke-linejoin="round" style="transform:rotate(${Math.round(g)}deg)"><path d="M50 96V30"/><path d="M50 6L76 42H24Z" fill="currentColor" stroke-width="3"/></svg>`;
const met_ = m => { m = Math.max(0, m); return m >= 995 ? kmT(m / 1000, m >= 9950 ? 1 : 2) + '<small>km</small>' : (m >= 100 ? Math.round(m / 10) * 10 : Math.round(m / 5) * 5) + '<small>m</small>'; };
const grado = n => { const q = n.h.find(q => (q.at || 0) <= n.turnAt + 5) || null; return q ? `${{ fisso: 'tieni', medio: 'circa', verso: 'verso' }[q.k]} ${q.h}°` : ''; };
const punti = n => '!'.repeat(n.danger || 0);

// ---------- inizio
const EROE = `<svg viewBox="0 0 430 176" aria-hidden="true"><path d="M0 112L58 86L104 98L166 70L232 96L300 74L372 98L430 82V176H0Z" fill="#33291f"/><path d="M0 146C90 118 170 138 240 140S370 118 430 126V176H0Z" fill="#d8a15a"/><image href="panda-lato.png" x="172" y="38" width="196" height="112" preserveAspectRatio="xMidYMax meet"/></svg>`;
async function casa() {
  tema(); el('guida').hidden = true; el('casa').hidden = false; ferma(); const pac = await apriPacchetto(), base = pac?.stage, mie = await tutte('tappe'), corsa = await leggi('corsa', 'ora').catch(() => null);
  const scheda = (s, k) => { const vm = s.notes.filter(n => n.vm).length; return `<section class="tappa"><h2>${esc(s.name)}</h2><p>${s.notes.length} note · ${kmT(s.total)} km${vm ? ' · 1 prova di regolarità' : ''}</p><button class="azione" data-vai="${k}">Parti</button><div class="scegli" style="margin-top:10px"><button class="azione sec" data-prova="${k}">Avvia simulazione</button><button class="azione sec" data-note="${k}">Leggi le note</button></div>${k === 'b' ? '' : `<button class="voce" data-togli="${k}" style="border:0;min-height:48px"><span></span><em>Elimina tappa</em></button>`}</section>`; };
  el('casa').innerHTML = `<header class="eroe"><h1>Pandari</h1><p>Il roadbook che vi dice dove siete.</p>${EROE}</header><div class="corpo">${corsa ? `<button class="azione" data-riprendi style="margin:0 0 22px">Riprendi la giornata, km ${kmT(corsa.km)}</button>` : ''}${mie.map((m, i) => scheda(m.stage, 'm' + i)).join('')}${base ? scheda(base, 'b') : `<section class="tappa"><h2>Roadbook 2024</h2><p>Per aprirlo serve il codice che avete ricevuto.</p><label class="campo">Codice<input id="cod" autocapitalize="characters" autocomplete="off" placeholder="XXXX-XXXX-XXXX"></label><button class="azione" data-codice>Apri</button></section>`}<button class="azione sec" data-carica>Carica un nuovo roadbook</button><button class="voce" data-scarica style="margin-top:14px"><span>Sul telefono<small id="scs">Controllo…</small></span><em id="sce">…</em></button><button class="voce" data-imp><span>Impostazioni</span><em>Apri</em></button></div>`;
  const prendi = k => { if (k === 'b') { stage = base; imgs = pac.imgs; } else { const m = mie[+k.slice(1)]; stage = m.stage; imgs = m.stage.notes.map((_, i) => m.imgs[i] ? URL.createObjectURL(new Blob([m.imgs[i]], { type: 'image/jpeg' })) : ''); } };
  const stato = async () => { const c = await completo(); if (!el('scs')) return; el('scs').textContent = c.ok ? 'App, mappa, satellite e voce: pronti senza rete' : `Mancano ${c.manca} file su ${c.tot}. Scaricate con il Wi-Fi`; el('sce').textContent = c.ok ? 'Tutto scaricato' : 'Scarica'; el('sce').className = c.ok ? 'si' : ''; }; stato();
  el('casa').onclick = async e => { const b = e.target.closest('button'), d = b?.dataset; if (!b) return; if ('codice' in d) { if (await apriPacchetto(el('cod').value)) casa(); else toast('Codice non valido'); } else if (d.togli) { const m = mie[+d.togli.slice(1)]; foglio('Eliminare la tappa?', `<p style="font-size:19px">${esc(m.stage.name)}: le note caricate si cancellano da questo telefono.</p><button class="azione via" data-s>Elimina</button>`, async e => { if (e.target.closest('[data-s]')) { await togli('tappe', m.stage.id); chiudi(); casa(); } }); } else if ('scarica' in d) { b.disabled = true; try { await scaricaTutto((n, t) => { if (el('sce')) el('sce').textContent = Math.round(n / t * 100) + '%'; }); } catch { toast('Scaricamento interrotto: riprovate con la rete'); } b.disabled = false; stato(); } else if (d.vai) { prendi(d.vai); sblocca(); parti(false); } else if (d.prova) { prendi(d.prova); sblocca(); sceltaProva(); } else if (d.note) { prendi(d.note); nav = new Nav(stage, PREF); roadbook(true); } else if ('riprendi' in d) { if (corsa.k !== 'b') { const m = mie.find(m => m.stage.id === corsa.k); stage = m.stage; imgs = m.stage.notes.map((_, i) => m.imgs[i] ? URL.createObjectURL(new Blob([m.imgs[i]], { type: 'image/jpeg' })) : ''); } else { stage = base; imgs = pac.imgs; } sblocca(); parti(false, 0, corsa.dati); } else if ('carica' in d) (await import('./carica.js')).carica(casa); else if ('imp' in d) impostazioni(); };
}
function sceltaProva() {
  const vm = stage.notes.findIndex(n => n.vm), x = [[0, 'Dalla partenza', 'Asfalto, poi le prime piste'], [stage.notes.findIndex(n => n.km >= 60), 'In pieno deserto', 'Bivi, gradi e oued'], [vm, 'Prova di regolarità', 'Cronometro e media imposta']].filter(q => q[0] >= 0);
  foglio('Da dove proviamo?', x.map(q => `<button class="voce" data-da="${q[0]}"><span>${q[1]}<small>${q[2]}, km ${kmT(stage.notes[q[0]].km)}</small></span><em>Via</em></button>`).join('') + '<p style="margin-top:14px;color:var(--tenue)">Funziona anche dal divano: non usa la vostra posizione. La Panda si muove da sola nella zona vera della tappa, con le note vere del 2024. La strada tra una nota e l’altra è inventata, perché il roadbook non ha coordinate. Il tasto «Simulazione» sulla mappa cambia velocità e prova un errore.</p>', e => { const b = e.target.closest('[data-da]'); if (b) { chiudi(); parti(true, +b.dataset.da); } });
}

// ---------- partenza
async function parti(prova, da = 0, salvata = null) {
  el('casa').hidden = true; el('guida').hidden = false; ultimoHtml = {}; vis = null; dettoK = {}; tema(); setVoce(PREF.voce);
  nav = salvata ? Nav.load(stage, salvata, PREF) : new Nav(stage, PREF); mappa ||= new Mappa(el('tela')); mappa.auto = true; mappa.pan = null; mappa.ways = []; mappa.places = []; mappa.onpan = () => el('ricentra').hidden = false; el('ricentra').hidden = true; el('prova').hidden = !prova; sim = null;
  if (prova) { const rd = road(stage, 7); sim = { dr: new Drive(stage, { seed: 7, road: rd, from: da, react: 5, heed: 0, drop: 0 }), rd, v: 1, da, giu: 0 }; if (da) sim.dr.s = Math.max(0, sim.dr.s - 260), sim.dr.k = da - 1; if (da) sim.pre = 1; mondoProva(); batti(); }
  else { try { mapData ||= await (await fetch('data/mappa.json')).json(); } catch { } watch = navigator.geolocation?.watchPosition(p => fix({ t: p.timestamp, lat: p.coords.latitude, lon: p.coords.longitude, acc: p.coords.accuracy, speed: p.coords.speed }), e => { nav.gpsErr = e.code; dipingi(); }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 }); }
  PREF.sat = false; satellite(); sveglia(); dipingi(); requestAnimationFrame(giraMappa);
}
function mondoProva() { const o = sim.dr.origin, k = Math.cos(rad(o.lat)) * 111320; sim.xy = p => nav.xy({ lat: o.lat + p.y / 110950, lon: o.lon + p.x / k }); }
function batti() { clearInterval(timer); if (!sim || !sim.v) return; timer = setInterval(() => { const f = sim.dr.step(1, { mode: nav.mode === 'indietro' && nav.alarm?.level === 2 ? 'indietro' : sim.torna ? 'indietro' : nav.mode === 'indietro' ? 'nav' : nav.mode, alarm: null }); if (!sim.dr.off) sim.torna = false; if (f) fix({ ...f, t: f.t + sim.t0 }); if (sim.dr.over) { clearInterval(timer); } }, 1000 / sim.v); sim.t0 ??= Date.now(); }
function ferma() { clearInterval(timer); if (watch != null) navigator.geolocation.clearWatch(watch); watch = null; sim = null; lock?.release?.().catch(() => { }); lock = null; }
async function sveglia() { try { lock = await navigator.wakeLock?.request('screen'); } catch { } }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !el('guida').hidden) sveglia(); else salva(true); });

function fix(f) {
  acc = f.acc; gpsT = Date.now(); nav.gpsErr = null; const primo = !nav.pos, ev = nav.feed(f);
  if (primo && nav.pos) { if (mapData && !sim) mappa.piste(mapData, nav); if (sim) { sim.strada = sim.rd.P.filter((_, i) => i % 3 === 0).map(sim.xy); } }
  if (nav.mode === 'attesa' && nav.pos && sim) { if (sim.da) { if (sim.dr.k >= sim.da) { nav.start(sim.da); } } else nav.start(0); }
  for (const e of [...ev, ...(nav.ev !== ev ? nav.ev : [])]) evento(e); if (!sim) salva(); avvisi(); dipingi();
}
function evento(e) {
  const N = stage.notes;
  if (e.type === 'nota') { okT = Date.now(); okI = e.i; }
  if (e.type === 'dubbio') { suono('dubbio'); lampo('giallo'); parla(nav.alarm?.why === 'rotta' ? 'Controllate la direzione.' : 'Controllate: la svolta non risulta.', true, .6); navigator.vibrate?.(200); }
  if (e.type === 'errore') { if (mappa.sat) { PREF.sat = false; satellite(); } suono('errore'); lampo('rosso'); parla(['Fermatevi. Strada sbagliata.', 'Tornate indietro.'], true, 1.15); navigator.vibrate?.([400, 150, 400]); }
  if (e.type === 'bersaglio') { suono('ok'); parla(['Il bivio è qui.', N[e.i].text], true, .2); }
  if (e.type === 'tornato') { suono('ok'); parla('Bene, strada giusta.', true, .2); }
  if (e.type === '4x4') parla('Tratto quattro per quattro. Usate il foglio a parte.', true);
  if (e.type === 'finevm') { const v = nav.vmStart, p = v.pass[v.end], d = Math.round(p.real - p.ideal); parla('Prova di regolarità finita.', true); toast(`Prova finita: ${Math.abs(d)} s ${d > 0 ? 'di ritardo' : d < 0 ? 'di anticipo' : ', perfetti'}`, 'Tabella', () => tabellaVm()); }
  if (e.type === 'fine') parla('Tappa finita. Bravi!', true);
}
function lampo(c) { const l = el('lampo'); l.className = 'lampo ' + c; l.hidden = false; void l.offsetWidth; l.classList.add('via'); clearTimeout(l.t); l.t = setTimeout(() => l.hidden = true, c === 'rosso' ? 2400 : 1000); }
function avvisi() { // voce in anticipo
  if (nav.mode !== 'nav' || nav.alarm) return; const m = manovra(); if (!m) return; const k = m.i + (m.dopo ? 'b' : ''), d = dettoK[k] ||= 0, sv = Math.abs(m.n.turn) >= 15 || m.n.danger, sp = Math.max(6, nav.last.speed || 8);
  if (!sv) return; const t = m.n.text; pronte([t]);
  if (d < 1 && m.m < 420 && m.m > 180) { dettoK[k] = 1; parla([`Tra ${Math.max(150, Math.min(400, Math.round(m.m / 50) * 50))} metri`, t]); } else if (d < 2 && m.m < Math.max(60, sp * 6)) { dettoK[k] = 2; parla(t); }
}
function manovra() { const c = nav.cur, s = nav.done(); if (c.turnAt && s < c.turnAt + 8) return { n: c, i: nav.i, m: c.turnAt - s, dopo: true }; const n = nav.next; return n && { n, i: nav.i + 1, m: n.km * 1000 - nav.pos_() }; }
async function salva(ora) { if (!nav || sim || nav.mode === 'attesa' || !ora && Date.now() - lastSave < 10000) return; lastSave = Date.now(); try { await scrivi('corsa', 'ora', { k: stage.id === '2024-4' ? 'b' : stage.id, km: nav.km(), t: Date.now(), dati: nav.save() }); } catch { toast('Memoria del telefono piena: la giornata non si salva'); } }

// ---------- schermata di guida
function dipingi() {
  if (el('guida').hidden) return; const T = el('testa'), a = nav.alarm; let c = '', h; const N = stage.notes;
  if (nav.mode === 'attesa') h = nav.pos && !sim ? `<div class="titolo">Siete alla partenza?</div><div class="testo">${esc(N[0].text)}. Azzerate il contachilometri e partite.</div><button class="uno" data-f="via">Partiamo ora</button><button class="uno" data-f="altra" style="background:var(--c2);color:var(--ink)">Siamo già più avanti</button>` : `<div class="titolo">${sim ? 'Arriviamo al punto di partenza' : nav.gpsErr === 1 ? 'Posizione non permessa' : 'Cerco il GPS'}</div><div class="testo">${sim ? 'La prova comincia tra poco.' : nav.gpsErr === 1 ? 'Attivatela in Impostazioni, Privacy, Localizzazione, Safari.' : 'Tenete il telefono vicino al parabrezza.'}</div>`;
  else if (nav.mode === 'fine') h = `<div class="titolo">Tappa finita</div><div class="testo">${kmT(nav.d / 1000, 1)} km percorsi, ${nav.log.filter(l => l?.s === 'ok').length} note confermate dal percorso.</div><button class="uno" data-f="percorso">Guarda la strada fatta</button>`;
  else if (nav.mode === '4x4') { const s = stage.split4x4; h = `<div class="titolo">Tratto 4x4: usate il foglio a parte</div><div class="testo">Road Book 4x4, pagina ${s.page}. Fatti ${kmT((nav.d - nav.d4) / 1000)} km. Si rientra alla nota ${kmT(s.rejoin)}.</div><button class="uno" data-f="rientrati">Siamo rientrati alla ${kmT(s.rejoin)}</button>`; }
  else if (nav.mode === 'indietro') {
    const n = N[a.need], q = a.to || nav.at(a.target), g = q && nav.pos ? diff(bearing(nav.pos, q), nav.course ?? 0) : 180; c = a.soft && !a.hit ? 'giallo' : 'rosso';
    if (a.hit) { c = 'giallo'; h = `<div class="man">${freccia(n)}<div><div class="titolo">Il bivio è qui</div><div class="testo">${esc(n.text)}${grado(n) ? ', ' + grado(n) : ''}</div></div></div><div class="sotto"><img class="disegno" src="${img(a.need)}" alt=""><div class="poi">Nota<b>${kmT(n.km)}</b></div></div><div class="due"><button class="chiaro" data-f="oltre">Non è questo</button><button data-f="qui">Siamo sulla ${kmT(n.km)}</button></div>`; }
    else h = `<div class="man">${giro(g)}<div><div class="titolo">${a.soft ? 'State tornando indietro' : '✕ Strada sbagliata: tornate indietro'}</div><div class="metri" style="margin-top:6px">${met_(a.left)}</div></div></div><div class="sotto"><img class="disegno" src="${img(a.need)}" alt=""><div class="poi">fino alla nota<b>${kmT(n.km)}</b>${esc(n.text)}</div></div><div class="due"><button class="chiaro" data-f="giusto">Siamo giusti</button><button data-f="percorso">Vedi il percorso</button></div>`;
  } else {
    const m = manovra(), n = m.n, d = N[m.i + 1], y = a?.level === 1; if (y) c = 'giallo';
    if (y) { const e = nav.expected(), q = N[a.note ?? nav.i], r = a.why === 'rotta' && q.h.length; h = `<div class="titolo">${r ? 'Controllate la direzione' : `La svolta alla ${kmT(q.km)} non risulta`}</div><div class="testo">${r ? `Il roadbook dice ${q.h[0].h}°, andate a ${Math.round(nav.course ?? 0)}°.` : `${esc(q.text)}. L’avete fatta?`}</div><div class="sotto"><img class="disegno" src="${img(a.note ?? nav.i)}" alt=""><div class="poi">tra ${met_(m.m).replace('<small>', ' ').replace('</small>', '')}<b>${esc(n.text)}</b></div></div><div class="due"><button class="chiaro" data-f="giusto">Siamo giusti</button><button data-f="indietro">Torniamo indietro</button></div>`; }
    else h = `<div class="man">${freccia(n)}<div><div class="metri">${met_(m.m)}</div><div class="cosa ${n.text.length > 34 ? 'lungo' : ''}">${n.danger ? `<span class="peric">${punti(n)}</span>` : ''}${esc(n.text)}</div></div></div><div class="sotto"><button data-f="disegno" data-i="${m.i}" aria-label="Ingrandisci il disegno"><img class="disegno" src="${img(m.i)}" alt=""></button><div class="poi">${d ? `poi, dopo ${d.part >= 1 ? kmT(d.part) + ' km' : Math.round(d.part * 1000) + ' m'}<b>${esc(d.text)}</b>` : 'ultima nota'}</div></div>`;
  }
  if (T.className !== 'testa ' + c) T.className = 'testa ' + c; met('testa', h);
  const vm = nav.vmInfo(adesso()), e = nav.mode === 'nav' ? nav.expected() : null, vel = Math.round((nav.last?.speed > 0 ? nav.last.speed : 0) * 3.6), P = [];
  const gm = Date.now() - gpsT; if (gpsT && gm > 6000 && (!sim || sim.v)) P.push(`<div class="pill male">GPS perso da ${Math.round(gm / 1000)} s</div>`); else if (nav.weak) P.push(`<div class="pill mah">GPS debole, ±${Math.round(acc)} m</div>`);
  if (Date.now() - okT < 3500 && nav.log[okI] && nav.mode === 'nav') P.push(`<div class="pill ok">✓ Superata la nota ${kmT(N[okI].km)}</div>`); else if (nav.sd > 70 && nav.mode === 'nav') P.push(`<div class="pill mah">Posizione incerta, ±${Math.round(nav.sd)} m</div>`);
  met('pillole', P.join('')); const seg = s => (s > 0 ? '+' : s < 0 ? '−' : '') + Math.abs(s);
  if (vm) { const s = Math.round(vm.delta), k = Math.abs(s) <= 1 ? 'bene' : 'male'; met('dati', `<button data-f="km"><span>Km</span><b>${kmT(nav.km())}</b></button><button data-f="vm" class="${k}"><span>${Math.abs(s) <= 1 ? 'In orario' : s > 0 ? 'Ritardo, accelera' : 'Anticipo, rallenta'}</span><b>${Math.abs(s) <= 1 ? '✓ ' : s > 0 ? '▲ ' : '▼ '}${s ? seg(s) + ' s' : '0 s'}</b></button><button data-f="vm"><span>Media ${vm.target}, ora</span><b>${vel}</b></button>`); }
  else { const x = e && nav.course != null ? Math.abs(diff(nav.course, e.h)) : 0; met('dati', `<button data-f="km"><span>Km</span><b>${kmT(nav.km())}</b></button><button data-f="gradi" class="${e?.valid ? x > e.tol ? 'male' : 'bene' : ''}"><span>${e ? 'Tieni ' + e.h + '°, vai a' : 'Direzione'}</span><b>${nav.course == null ? '–' : (e?.valid ? x > e.tol ? (diff(e.h, nav.course) > 0 ? '▶ ' : '◀ ') : '✓ ' : '') + Math.round(nav.course) + '°'}</b></button><button data-f="vel"><span>km/h</span><b>${vel}</b></button>`); }
  const at = nav.mode === 'attesa'; met('tasti', `<button class="primo" data-f="${at ? 'casa' : 'sonoqui'}">${at ? 'Esci' : ico('si') + 'Conferma nota'}</button><button data-f="vistarb">${vistaRb ? ico('mp') + 'Mappa' : ico('rb') + 'Roadbook'}</button><button data-f="menu">${ico('mn')}Menu</button>`); striscia();
  if (sim) met('prova', sim.dr.off ? `<button data-p="torna">Fai tornare indietro la Panda</button>` : `<button data-p="sim">Simulazione${sim.v === 1 ? '' : sim.v ? ' ×' + sim.v : ' in pausa'}</button>`);
  if (aperto === 'vm') regolarita();
}
const adesso = () => sim ? nav.last?.t ?? 0 : Date.now();

// ---------- roadbook al posto della mappa, sempre aperto sulla nota giusta
function striscia() {
  const S = el('striscia'); S.hidden = !vistaRb; el('prova').classList.toggle('sopra', vistaRb); if (!vistaRb) { rbI = -9; return; } const N = stage.notes, q = nav.mode === 'attesa' ? 0 : nav.mode === 'indietro' ? nav.alarm.need : manovra()?.i ?? nav.i;
  if (rbI !== q) { rbI = q; S.innerHTML = N.map((n, i) => `<button class="rb ${i === q ? 'ora' : i < q ? 'fatta' : ''}" data-f="disegno" data-i="${i}"><span class="k"><b>${kmT(n.km)}</b><span>${kmT(n.part)}</span>${n.vm ? `<span>VM ${n.vm}</span>` : ''}${i === q ? '<strong></strong>' : ''}</span><img loading="lazy" src="${img(i)}" alt="${esc(n.text)}"></button>`).join(''); const o = S.querySelector('.ora'); if (o) S.scrollTop = o.offsetTop - o.offsetHeight * .55; }
  const m = manovra(), z = S.querySelector('.ora strong'); if (z && nav.mode === 'nav' && m) z.innerHTML = met_(m.m).replace('<small>', ' ').replace('</small>', '');
}
function legenda() {
  const l = (c, t, d) => `<div class="voce"><i style="width:44px;height:9px;border-radius:5px;flex:none;background:${c}"></i><span style="flex:1">${t}<small>${d}</small></span></div>`;
  foglio('Come si legge', l('var(--blu)', 'Blu: la strada da fare', 'Pieno fino a 300 m, poi tratteggiato perché è una stima') + l('var(--verde)', 'Linea scura: la strada già fatta', 'Resta segnata tutta la giornata') + l('var(--ambra)', 'Arancione: un tratto dubbio', 'Una svolta o una direzione che non torna col roadbook') + l('repeating-linear-gradient(90deg,var(--rosso) 0 8px,transparent 8px 13px)', 'Tratteggio con le croci: strada sbagliata', 'Da rifare al contrario fino al bivio indicato') + `<p class="aiuto"><b>Conferma nota</b>: toccatelo quando siete proprio su una nota, l’app si riallinea lì.<br><b>Roadbook</b>: i disegni originali al posto della mappa, già aperti sulla nota giusta.<br><b>Satellite</b>: vista larga per capire dove siete, con cerchi a 1 e 2 km. <b>Mappa</b> torna alla guida.<br><b>Menu, Strada fatta</b>: tutto il percorso dalla partenza.</p>`);
}

// ---------- mappa animata
let ultimoGiro = 0;
function giraMappa(t) {
  if (el('guida').hidden) return; requestAnimationFrame(giraMappa); if (t - ultimoGiro < 32 || !nav.pos) return; const dt = Math.min(.2, (t - ultimoGiro) / 1000); ultimoGiro = t; const k = 1 - Math.exp(-dt * 3.2 * Math.max(1, (sim?.v || 1) / 3));
  if (!vis || dist(vis, nav.pos) > 400) vis = { ...nav.pos }; vis.x += (nav.pos.x - vis.x) * k; vis.y += (nav.pos.y - vis.y) * k; vCourse = norm(vCourse + diff(nav.course ?? vCourse, vCourse) * k * .8);
  if (mappa.auto && !mappa.pan) { const m = nav.mode === 'nav' && mappa.sat ? 0 : nav.mode === 'nav' ? Math.max(90, Math.min(900, manovra()?.m ?? 400)) : nav.alarm ? Math.max(120, Math.min(1500, nav.alarm.left)) : 400, z = m ? Math.max(.12, Math.min(1.5, mappa.h * .56 / (m + 60))) : mappa.w / 5000; mappa.z *= Math.exp(Math.log((z || .5) / mappa.z) * k * (mappa.sat ? 1.6 : .5)); }
  mappa.disegna(vista(vis, vCourse)); met('nord', `<svg viewBox="0 0 40 40" style="transform:rotate(${Math.round(-mappa.rot)}deg)"><path d="M20 3L27 20H13Z" fill="var(--rosso)"/><path d="M20 37L27 20H13Z" fill="var(--tenue)"/></svg>`); const s = el('scala'); s.style.width = mappa.sc.w + 'px'; if (s.textContent !== mappa.sc.t) s.textContent = mappa.sc.t;
}
function vista(pos, course) {
  const N = stage.notes, P = []; nav.log.forEach((l, i) => { if (l && l.d != null && i <= nav.i && i > nav.i - 40) P.push({ i, p: nav.at(l.d), s: l.s, t: kmT(N[i].km) }); }); let A = [];
  if (nav.mode === 'nav') { A = nav.ahead(4); let L = Math.max(0, nav.done()), off = null; // il tratto già fatto si toglie; il resto parte dalla macchina
    const seg = A[0]?.pts; if (seg) { let i = 0, l = L; while (i < seg.length - 1 && l > dist(seg[i], seg[i + 1])) { l -= dist(seg[i], seg[i + 1]); i++; } if (i >= seg.length - 1) { off = { x: pos.x - seg.at(-1).x, y: pos.y - seg.at(-1).y }; seg.splice(0, seg.length - 1); } else { const u = l / (dist(seg[i], seg[i + 1]) || 1), q = { x: seg[i].x + (seg[i + 1].x - seg[i].x) * u, y: seg[i].y + (seg[i + 1].y - seg[i].y) * u }; off = { x: pos.x - q.x, y: pos.y - q.y }; seg.splice(0, i + 1, q); } A = A.map(a => ({ ...a, pts: a.pts.map(p => ({ x: p.x + off.x, y: p.y + off.y })) })); }
    A.forEach((a, k) => P.push({ i: a.i, p: a.pts.at(-1), s: k ? 'poi' : 'ora', t: kmT(N[a.i].km) })); }
  let ind = null; if (nav.mode === 'indietro') { const a = nav.alarm, hi = a.rev ? a.near : nav.d; ind = nav.trk.filter(p => p.d >= a.target && p.d <= hi); if (ind.length) ind = [nav.at(a.target), ...ind, pos]; P.push({ i: a.need, p: nav.at(a.target), s: 'ora', t: kmT(N[a.need].km) }); }
  let ex = null; if (sim?.strada && !mappa.sat) { const j = Math.floor(sim.dr.s / 15); ex = [sim.strada.slice(Math.max(0, j - 260), j + 320)]; }
  return { nav, pos, course, trk: nav.trk, wrong: nav.wrong, log: nav.log, ahead: A, punti: P, alarm: nav.mode === 'indietro', ind, acc: nav.last?.acc, estra: ex };
}

// ---------- fogli
let aperto = null, fogClick = null;
function foglio(titolo, corpo, click, pieno, tipo = 'altro') { aperto = tipo; el('foglio').hidden = false; el('foglio').innerHTML = `<div class="fog ${pieno ? 'pieno' : ''}" role="dialog" aria-label="${esc(titolo)}"><div class="capo"><h2>${esc(titolo)}</h2><button class="chiudi" data-chiudi>Chiudi</button></div>${corpo}</div>`; fogClick = click; }
function chiudi() { aperto = null; el('foglio').hidden = true; el('foglio').innerHTML = ''; }
el('foglio').addEventListener('click', e => { if (e.target === el('foglio') || e.target.closest('[data-chiudi]')) return chiudi(); fogClick?.(e); });
let tt; function toast(t, az, f) { const a = el('avviso'); a.hidden = false; a.innerHTML = `<span>${esc(t)}</span>${az ? `<button>${az}</button>` : ''}`; if (az) a.querySelector('button').onclick = () => { a.hidden = true; f(); }; clearTimeout(tt); tt = setTimeout(() => a.hidden = true, 8000); }

function sonoQui(i = nav.mode === 'indietro' ? nav.alarm.need : nav.suggest()) {
  const n = stage.notes[i], fatto = k => { nav.here(k); nav.ev.forEach(evento); chiudi(); dipingi(); toast(`Allineati alla nota ${kmT(stage.notes[k].km)}`, 'Annulla', () => { nav.undo(); dipingi(); }); };
  foglio('Su quale nota siete?', `<img class="grande" src="${img(i)}" alt=""><div class="riganota">${kmT(n.km)}<small>${esc(n.text)}</small></div><button class="azione" data-si>Sì, siamo su questa</button><div class="scegli"><button class="azione sec" data-v="-1" ${i ? '' : 'disabled'}>Quella prima</button><button class="azione sec" data-v="1">Quella dopo</button></div>`, e => { const b = e.target.closest('button'); if (!b) return; if ('si' in b.dataset) fatto(i); else if (b.dataset.v) sonoQui(Math.max(0, Math.min(stage.notes.length - 1, i + +b.dataset.v))); });
}
const nomeSt = { ok: 'Confermata dal percorso', km: 'Passata, solo per chilometri', dubbia: 'Dubbia: la strada non torna', saltata: 'Saltata' };
function roadbook(prima) {
  const N = stage.notes, vm = N.some(n => n.vm), corpo = N.map((n, i) => { const l = nav.log[i]; return `<button class="nota ${i === nav.i + 1 && nav.mode !== 'attesa' ? 'ora' : ''}" data-i="${i}"><span class="k"><b>${kmT(n.km)}</b><span>${n.vm ? 'media ' + n.vm : '+' + kmT(n.part)}</span>${l && i <= nav.i ? `<span class="st ${l.s}">${{ ok: 'Confermata', km: 'Passata', dubbia: 'Dubbia', saltata: 'Saltata' }[l.s]}</span>` : ''}</span><img loading="lazy" src="${img(i)}" alt="${esc(n.text)}"></button>`; }).join('');
  foglio('Roadbook', `${vm ? '<button class="azione sec" data-vm style="margin:0 0 10px;min-height:54px">Solo la prova di regolarità</button>' : ''}<div class="lista">${corpo}</div>`, e => { if (e.target.closest('[data-vm]')) return tabellaVm(prima); const b = e.target.closest('[data-i]'); if (b) nota(+b.dataset.i, prima); }, true);
  $('.nota.ora')?.scrollIntoView({ block: 'center' });
}
function nota(i, prima) {
  const n = stage.notes[i], l = nav.log[i], att = nav.mode !== 'attesa' && !prima; foglio('Nota ' + kmT(n.km), `<img class="grande" src="${img(i)}" alt=""><div class="riganota">${esc(n.text)}<small>${[grado(n), n.vm ? 'media imposta ' + n.vm + ' km/h' : '', l && i <= nav.i ? nomeSt[l.s] : ''].filter(Boolean).join(' · ')}</small></div>${att ? `<button class="azione" data-qui>Siamo qui</button>` : ''}<button class="azione sec" data-tutte>Tutte le note</button>`, e => { if (e.target.closest('[data-qui]')) sonoQui(i); if (e.target.closest('[data-tutte]')) roadbook(prima); });
}
function tabellaVm(prima) {
  const N = stage.notes, a = N.findIndex(n => n.vm); let e = a; while (N[e].vm) e++; const v = nav.vmStart || nav.vmDone.at(-1); let h = '';
  for (let k = a; k <= e; k++) { const p = v?.pass[k], d = p ? Math.round(p.real - p.ideal) : null; h += `<tr class="${k === nav.i && v && !v.end ? 'ora' : ''}"><td>${kmT(N[k].km)}</td><td>${N[k].vm || 'fine'}</td><td>${mmss(nav.vmIdeal(k, a))}</td><td>${p ? mmss(p.real) + (p.tu ? '' : '<i>~</i>') : ''}</td><td>${d == null ? '' : (d > 0 ? '+' : '') + d}</td></tr>`; }
  foglio('Prova di regolarità', `<p style="margin-bottom:8px;color:var(--tenue);font-weight:600">Dal km ${kmT(N[a].km)} al ${kmT(N[e].km)}. Tempo totale ideale ${mmss(nav.vmIdeal(e, a))}. Il segno ~ è un passaggio calcolato dal GPS; senza segno l’avete confermato voi.</p><div class="lista"><table class="tab"><thead><tr><th>Km</th><th>Media</th><th>Ideale</th><th>Vostro</th><th>Diff.</th></tr></thead><tbody>${h}</tbody></table></div><button class="azione sec" data-r>${prima ? 'Torna alle note' : 'Chiudi tabella'}</button>`, x => { if (x.target.closest('[data-r]')) prima ? roadbook(prima) : (chiudi(), nav.vmInfo(adesso()) && regolarita()); }, true);
}
function regolarita() {
  const v = nav.vmInfo(adesso()); if (!v) return tabellaVm(); const s = Math.round(v.delta), man = v.next ? v.next.ideal - v.real : 0;
  const h = `<div class="maxi ${Math.abs(s) <= 1 ? 'bene' : ''}">${s > 0 ? '+' : s < 0 ? '−' : ''}${Math.abs(s)} s</div><p class="dico">${Math.abs(s) <= 1 ? 'Siete in orario' : s > 0 ? 'Siete in ritardo: accelerate' : 'Siete in anticipo: rallentate'}. Margine d’errore ±${Math.max(1, Math.round(v.inc))} s.</p><dl class="tavola"><div><dt>Cronometro</dt><dd>${mmss(v.real)}</dd></div><div><dt>Tempo ideale qui</dt><dd>${mmss(v.ideal)}</dd></div><div><dt>Media da tenere</dt><dd>${v.target}</dd></div><div><dt>Vostra media dalla nota</dt><dd>${v.media ? kmT(v.media, 1) : '–'}</dd></div><div><dt>Passare alla ${kmT(v.next.km)} a</dt><dd>${mmss(v.next.ideal)}</dd></div><div><dt>${man >= 0 ? 'Mancano' : 'Passata da'}</dt><dd>${mmss(Math.abs(man))}</dd></div></dl>`;
  if (aperto === 'vm') { const q = el('vmq'); if (q && q.innerHTML !== h) q.innerHTML = h; return; }
  foglio('Regolarità', `<div id="vmq">${h}</div><div class="scegli"><button class="azione" data-t>Tabella passaggi</button><button class="azione sec" data-q>Siamo sulla nota</button></div><button class="azione sec" data-z>Il via è adesso: azzera il cronometro</button>`, e => { if (e.target.closest('[data-t]')) tabellaVm(); else if (e.target.closest('[data-q]')) sonoQui(); else if (e.target.closest('[data-z]')) { const b = nav.vmStart.t; nav.vmVia(adesso()); toast('Cronometro ripartito', 'Annulla', () => nav.vmVia(b)); regolarita(); } }, false, 'vm');
}
function correggi() {
  const m = () => foglio('Correggi i chilometri', `<div class="maxi">${kmT(nav.km())}</div><div class="passi"><button data-m="-100">−100</button><button data-m="-10">−10</button><button data-m="10">+10</button><button data-m="100">+100</button></div><p style="margin:14px 0 0;color:var(--tenue)">In metri. Se siete proprio su una nota, è più preciso «Siamo qui». Scarto del vostro contachilometri: ${((nav.scale - 1) * 100).toFixed(1).replace('.', ',')}%.</p>`, e => { const b = e.target.closest('[data-m]'); if (b) { nav.adjust(+b.dataset.m); dipingi(); m(); } }); m();
}
function simulazione() {
  const V = [[0, 'Pausa'], [1, 'Normale'], [5, 'Veloce'], [20, 'Molto']], att = Object.keys(sim.dr.errors).length;
  foglio('Simulazione', `<p class="lab">Velocità</p><div class="quattro">${V.map(([v, t]) => `<button data-v="${v}" class="${sim.v === v ? 'si' : ''}">${t}</button>`).join('')}</div><button class="voce" data-s="err"><span>Prova un errore<small>${att ? 'Al prossimo bivio la Panda prenderà la strada sbagliata' : 'La Panda prende apposta la strada sbagliata: vedete come vi avvisa l’app'}</small></span><em class="${att ? 'si' : ''}">${att ? 'Pronto' : 'Prova'}</em></button><button class="voce" data-s="punto"><span>Cambia punto di partenza</span><em>Scegli</em></button><button class="azione via" data-s="esci">Esci dalla simulazione</button>`, e => {
    const b = e.target.closest('button'); if (!b) return; if (b.dataset.v) { sim.v = +b.dataset.v; batti(); chiudi(); dipingi(); } const q = b.dataset.s;
    if (q === 'err') { const k = sim.dr.k + 1, t = stage.notes[k]?.turn ?? 0; sim.dr.errors[k] = Math.abs(t) >= 30 ? 0 : 60; if (!sim.v) { sim.v = 1; batti(); } chiudi(); dipingi(); toast('Al prossimo bivio la Panda sbaglia strada'); } if (q === 'punto') sceltaProva(); if (q === 'esci') { chiudi(); casa(); } });
}
function menu() {
  foglio('Menu', `<button class="voce" data-m="percorso"><span>Strada fatta<small>Tutto il percorso dalla partenza</small></span><em>Apri</em></button><button class="voce" data-m="leg"><span>Come si legge<small>Colori e tasti</small></span><em>Apri</em></button><button class="voce" data-m="imp"><span>Impostazioni<small>Voce, giorno e notte, 4x4</small></span><em>Apri</em></button>${stage.notes.some(n => n.vm) ? '<button class="voce" data-m="vm"><span>Prova di regolarità<small>Tempi ideali e vostri passaggi</small></span><em>Apri</em></button>' : ''}<button class="voce" data-m="annulla"><span>Annulla l’ultima correzione</span><em>Annulla</em></button><button class="voce" data-m="indietro"><span>Abbiamo sbagliato strada<small>Vi riporto all’ultima nota sicura</small></span><em>Torna</em></button><button class="voce" data-m="gpx"><span>Salva la traccia<small>File GPX da tenere o condividere</small></span><em>Salva</em></button><button class="azione via" data-m="fine">${sim ? 'Esci dalla simulazione' : 'Chiudi la giornata'}</button>`, async e => { const k = e.target.closest('[data-m]')?.dataset.m; if (!k) return; if (k === 'percorso') percorso(); if (k === 'imp') impostazioni(); if (k === 'leg') legenda(); if (k === 'vm') { chiudi(); regolarita(); } if (k === 'annulla') { chiudi(); toast(nav.undo() ? 'Fatto' : 'Niente da annullare'); dipingi(); } if (k === 'indietro') { chiudi(); nav.giveUp(); dipingi(); } if (k === 'gpx') gpx(); if (k === 'fine') { if (sim) { chiudi(); casa(); } else foglio('Chiudere la giornata?', '<p style="font-size:19px">La traccia di oggi si cancella dal telefono. Se vi serve, salvatela prima.</p><button class="azione sec" data-g>Salva la traccia</button><button class="azione via" data-c>Chiudi e cancella</button>', async e => { if (e.target.closest('[data-g]')) gpx(); if (e.target.closest('[data-c]')) { await togli('corsa', 'ora'); chiudi(); nav = null; casa(); } }); } });
}
function impostazioni() {
  const r = (k, t, s, v, on) => `<button class="voce" data-k="${k}"><span>${t}<small>${s}</small></span><em class="${on ? 'si' : ''}">${v}</em></button>`;
  foglio('Impostazioni', r('tema', 'Schermo', 'Automatico: scuro dalle 19 alle 7', { auto: 'Automatico', giorno: 'Giorno', notte: 'Notte' }[PREF.tema]) + r('voce', 'Voce e suoni', 'Avvisi prima delle svolte e se sbagliate', PREF.voce ? 'Accesa' : 'Spenta', PREF.voce) + r('is4x4', 'La vostra Panda', 'Con 4x4 l’app vi avvisa dove inizia il foglio a parte', PREF.is4x4 ? '4x4' : '4x2') + r('prova', 'Prova la voce', 'Alzate il volume del telefono', 'Ascolta') + `<p style="margin-top:12px;font-size:14px;color:var(--tenue)">Piste: © OpenStreetMap contributors, licenza ODbL. Satellite: contiene dati Copernicus Sentinel 2026.</p>`, async e => { const k = e.target.closest('[data-k]')?.dataset.k; if (!k) return; if (k === 'prova') { await sblocca(); suono('dubbio'); return parla(['Tra 300 metri', 'A destra'], true, .7); } if (k === 'tema') PREF.tema = { auto: 'giorno', giorno: 'notte', notte: 'auto' }[PREF.tema]; else PREF[k] = !PREF[k]; salvaPref(); tema(); setVoce(PREF.voce); if (nav) nav.is4x4 = PREF.is4x4; impostazioni(); });
}
let mp = null; function percorso() {
  const N = stage.notes, L = nav.log, c = s => L.filter((l, i) => l && i <= nav.i && l.s === s).length, sb = nav.wrong.reduce((a, w) => a + Math.max(0, w.b - w.a), 0) / 1000;
  foglio('Percorso fatto', `<div class="perc"><canvas id="tela2"></canvas></div><div class="conta"><span><i style="background:var(--verde)"></i>${c('ok')} confermate</span><span><i style="background:var(--tenue)"></i>${c('km')} passate</span><span><i style="background:var(--ambra)"></i>${c('dubbia')} dubbie</span><span><i style="background:var(--rosso)"></i>${kmT(sb, 1)} km sbagliati</span></div><div class="riganota" style="margin:0">${kmT(nav.d / 1000, 1)} km percorsi<small>Toccate un punto per rivedere la nota</small></div>`, () => { }, true);
  mp = new Mappa(el('tela2')); mp.ways = mappa.ways; mp.places = mappa.places; mp.sat = mappa.sat; if (!nav.trk.length) return; const fuori = mp.inquadra(nav.trk);
  const v = { ...vista(nav.pos, nav.course), punti: L.map((l, i) => l && l.d != null && i <= nav.i ? { i, p: nav.at(l.d), s: l.s, t: kmT(N[i].km) } : null).filter(Boolean), estra: null, centro: fuori }, dis = () => { if (!el('tela2')) return; if (mp.pan) v.centro = mp.pan; mp.disegna(v, true); requestAnimationFrame(dis); }; dis();
  mp.ontap = (x, y) => { const q = mp.toc.map(t => [Math.hypot(t.x - x, t.y - y), t.i]).sort((a, b) => a[0] - b[0])[0]; if (q && q[0] < 36) nota(q[1]); };
}
function gpx() { const p = nav.trk.map(p => { const q = nav.ll(p); return `<trkpt lat="${q.lat.toFixed(6)}" lon="${q.lon.toFixed(6)}"><time>${new Date(p.t).toISOString()}</time></trkpt>`; }).join(''), w = nav.log.map((l, i) => l?.d != null && i <= nav.i ? (q => `<wpt lat="${q.lat.toFixed(6)}" lon="${q.lon.toFixed(6)}"><name>${kmT(stage.notes[i].km)}</name></wpt>`)(nav.ll(nav.at(l.d))) : '').join(''); const f = new File([`<?xml version="1.0"?><gpx version="1.1" creator="Pandari" xmlns="http://www.topografix.com/GPX/1/1">${w}<trk><trkseg>${p}</trkseg></trk></gpx>`], 'pandari.gpx', { type: 'application/gpx+xml' }); if (navigator.canShare?.({ files: [f] })) navigator.share({ files: [f] }).catch(() => { }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); } }

// ---------- tocchi
async function satellite() { try { mappa.sat = PREF.sat ? await (await fetch('sat/indice.json')).json() : null; } catch { mappa.sat = null; PREF.sat = false; toast('Satellite non ancora scaricato: serve la rete una volta'); } el('bsat').classList.toggle('acceso', !!mappa.sat); el('bsat').lastChild.textContent = mappa.sat ? 'Mappa' : 'Satellite'; el('scala').hidden = !!mappa.sat; }
el('guida').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b) return; const f = b.dataset.f, p = b.dataset.p;
  if (b.id === 'ricentra') { mappa.pan = null; mappa.auto = true; b.hidden = true; } if (b.id === 'bsat') { PREF.sat = !mappa.sat; mappa.pan = null; mappa.auto = true; el('ricentra').hidden = true; await satellite(); if (mappa.sat) toast('Cerchi a 1 e 2 km da voi. Cercate oued chiari, creste scure e dune'); else el('avviso').hidden = true; } if (b.id === 'nord') mappa.nord = !mappa.nord;
if (p === 'sim') simulazione(); if (p === 'torna') { sim.torna = true; }
  ({ via: () => { nav.start(0); dipingi(); }, altra: () => sonoQui(0), sonoqui: () => sonoQui(), roadbook: () => roadbook(), vistarb: () => { vistaRb = !vistaRb; dipingi(); }, percorso, menu, casa, km: correggi, vm: regolarita, disegno: () => nota(+b.dataset.i), giusto: () => { nav.right(); dipingi(); toast('Ok, continuo a controllare più avanti', 'Annulla', () => { nav.undo(); dipingi(); }); }, indietro: () => { nav.giveUp(); nav.ev.forEach(evento); dipingi(); }, oltre: () => { nav.further(); dipingi(); }, qui: () => sonoQui(nav.alarm.need), rientrati: () => { nav.rejoin(); dipingi(); } })[f]?.();
});
setInterval(() => { if (!el('guida').hidden && nav && (!sim || !sim.v)) dipingi(); }, 1000); setInterval(tema, 60000);
if ('serviceWorker' in navigator && !location.search.includes('nosw')) navigator.serviceWorker.register('sw.js').catch(() => { });
globalThis.__p = { get nav() { return nav; }, get sim() { return sim; }, fix, dipingi, salta(n) { clearInterval(timer); for (let i = 0; i < n; i++) { const f = sim.dr.step(1, { mode: nav.mode === 'indietro' && nav.alarm?.level === 2 ? 'indietro' : 'nav', alarm: null }); if (f) { sim.t0 ??= Date.now(); fix({ ...f, t: f.t + sim.t0 }); } } vis = null; vCourse = nav.course ?? 0; }, get mappa() { return mappa; } };
casa();
