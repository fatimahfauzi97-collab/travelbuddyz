// Simpan fail app supaya boleh buka walaupun internet lemah.
const CACHE = 'tb-v3';
const SHELL = ['./', 'index.html', 'style.css', 'app.js', 'money.js', 'scenes.js', 'i18n.js', 'config.js', 'manifest.json', 'icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n !== CACHE).map(n => caches.delete(n))))); self.clients.claim(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  const own = u.origin === location.origin, lib = u.hostname === 'www.gstatic.com';
  if (e.request.method !== 'GET' || (!own && !lib)) return;
  // Fail sendiri: ambil yang terbaru dulu, guna simpanan kalau offline.
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true })));
});
