/* Service worker: tiene in cache tutti i file così l'app funziona senza rete.
   Quando modifichi un file dell'app, cambia VERSION qui sotto: i telefoni scaricheranno la nuova versione. */
var VERSION = 'v17';
var CACHE = 'allenamento-' + VERSION;
var ASSETS = [
  './',
  'index.html',
  'style.css',
  'schedule.js',
  'store.js',
  'audio.js',
  'i18n.js',
  'en.js',
  'ui.js',
  'settings.js',
  'history.js',
  'app.js',
  'manifest.json',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(CACHE)
      .then(function (cache) {
        // cache: 'reload' evita di salvare copie vecchie tenute dalla cache HTTP del browser
        return cache.addAll(ASSETS.map(function (u) { return new Request(u, { cache: 'reload' }); }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys()
      .then(function (keys) {
        return Promise.all(keys.filter(function (k) { return k.indexOf('allenamento-') === 0 && k !== CACHE; })
          .map(function (k) { return caches.delete(k); }));
      })
      .then(function () { return self.clients.claim(); })
  );
});

/* Prima la cache (veloce e offline), poi aggiorna in background se c'è rete. */
self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      var network = fetch(req).then(function (res) {
        if (res && res.ok && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return null; });

      if (hit) { event.waitUntil(network); return hit; }
      return network.then(function (res) {
        if (res) return res;
        if (req.mode === 'navigate') return caches.match('index.html');
        return Response.error();
      });
    })
  );
});
