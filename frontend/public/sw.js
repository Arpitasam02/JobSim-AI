// Bump this whenever the app shell changes so clients drop a stale cached shell
// instead of serving an old (possibly broken) page from the service worker.
const CACHE_NAME = 'placeprep-shell-v2';
const APP_SHELL = ['/', '/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key)))),
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then((response) => {
      if (!response.ok) return response;
      const cachedResponse = response.clone();
      return caches.open(CACHE_NAME)
        .then((cache) => cache.put('/', cachedResponse))
        .then(() => response, () => response);
    }).catch(async () => (await caches.match('/')) ?? Response.error()));
    return;
  }

  event.respondWith(caches.match(request).then((cached) => cached ?? fetch(request).then((response) => {
    if (!response.ok || !url.pathname.startsWith('/assets/')) return response;
    const cachedResponse = response.clone();
    return caches.open(CACHE_NAME)
      .then((cache) => cache.put(request, cachedResponse))
      .then(() => response, () => response);
  })));
});