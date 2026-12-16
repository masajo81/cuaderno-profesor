// Service worker: la app funciona sin conexión. Primero red (para recibir actualizaciones), si falla, caché.
const CACHE = 'cuaderno-v0.1.1';
const FILES = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/crypto.js', 'js/db.js', 'js/model.js', 'js/storage.js', 'js/horario.js', 'manifest.webmanifest',
  'img/logo-ms.png', 'img/logo-ies.png', 'img/icon-192.png', 'img/icon-512.png', 'img/icon-maskable-512.png', 'img/apple-touch-icon.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
