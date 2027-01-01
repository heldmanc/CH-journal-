// Offline-Cache für die App selbst. Tagebuchdaten laufen nie hier durch.
const V = 'bujo-app-v19';
const SHELL = ['./', 'index.html', 'app.css', 'app.js', 'ai.js', 'home.js', 'sprechen.js', 'mic.js', 'sprache-teile.js', 'mitschreiben.js', 'feedback-client.js', 'lib.js', 'llm-worker.js', 'stt-worker.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'fonts/caveat-latin-700-normal.woff2', 'fonts/caveat-latin-400-normal.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('bujo-app-') && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/api/')) return;
  e.respondWith(caches.open(V).then(async c => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
