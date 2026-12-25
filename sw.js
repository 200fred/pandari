// L'app si salva da sola; i dati pesanti si salvano con «Scarica» nella schermata iniziale
const V = 'pandari-app-12251255', DATI = 'pandari-dati-1', BASE = ['./', 'app.css', 'app.js', 'engine.js', 'map.js', 'sim.js', 'voce.js', 'rete.js', 'dati.js', 'carica.js', 'manifest.webmanifest', 'elenco.json', 'panda-alto.png', 'panda-lato.png', 'icona-180.png', 'icona-192.png', 'icona-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(BASE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V && x !== DATI).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request))); });
