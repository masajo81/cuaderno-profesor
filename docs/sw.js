// Service worker: la app funciona sin conexión.
// Primero red SIN caché del navegador (para recibir actualizaciones al momento); si no hay conexión, copia guardada.
const CACHE = 'cuaderno-v0.31.0';
const FILES = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/centro.js', 'js/ui.js', 'js/estado.js', 'js/datos.js', 'js/nucleo.js', 'js/vistas.js', 'js/notas.js', 'js/cuenta.js', 'js/crypto.js', 'js/db.js', 'js/model.js', 'js/storage.js', 'js/horario.js', 'js/curriculo.js', 'js/evaluacion.js', 'js/simulacion.js', 'js/tutoria.js', 'js/actas.js', 'js/calendario.js', 'js/stilus.js', 'js/competencias.js', 'js/excel.js', 'js/reuniones.js', 'js/plantillas.js', 'js/seguimiento.js', 'js/graficos.js', 'js/informes.js', 'js/paquetes.js', 'js/cuestionario.js', 'js/actareu.js', 'js/expediente.js', 'js/docente.js', 'js/ayuda.js', 'js/privacidad.js', 'js/incidencias.js', 'js/calpdf.js', 'js/horexcel.js', 'js/guia.js', 'js/vendor/pdfjs/pdf.min.js', 'js/vendor/pdfjs/pdf.worker.min.js', 'manifest.webmanifest',
  'img/logo-ms.png', 'img/logo-ies.png', 'img/icon-32.png', 'img/icon-48.png', 'img/icon-96.png', 'img/icon-144.png', 'img/icon-192.png', 'img/icon-256.png','img/icon-512.png', 'img/icon-maskable-512.png', 'img/apple-touch-icon.png'];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(url.href, { cache: 'no-cache', credentials: 'same-origin' })
    .then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('index.html'))));
});
