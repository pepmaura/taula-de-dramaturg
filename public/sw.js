const CACHE_NAME = 'taula-de-dramaturg-v24';
const CACHE_PREFIX = 'taula-de-dramaturg-';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(['./', './index.html', './manifest.webmanifest', './privacitat.html']))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME)
          .map((k) => caches.delete(k))
      )
    )
  );
  self.clients.claim();
});

// Network-first strategy: always loads latest build immediately when server is reachable,
// falls back to cache seamlessly when completely offline.
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/') || url.pathname.includes('/video/')) return;

  const isHtmlNav = request.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  const networkFetch = isHtmlNav ? fetch(request, { cache: 'no-cache' }) : fetch(request);

  event.respondWith(
    networkFetch
      .then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached || Response.error()))
  );
});
