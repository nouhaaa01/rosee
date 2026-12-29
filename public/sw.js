/* Service Worker Rosée — mise en cache hors ligne des données JSON et des ressources statiques */
const CACHE_NAME = 'rosee-cache-v3';
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/data/products.json',
  '/data/categories.json',
  '/data/brands.json',
  '/data/clients.json',
  '/data/orders.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => undefined)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys.map((key) => (key !== CACHE_NAME ? caches.delete(key) : Promise.resolve()))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Ne jamais intercepter ni mettre en cache les APIs externes ou les routes serveur /api/
  if (
    url.hostname.includes('dummyjson.com') ||
    url.hostname.includes('open-meteo.com') ||
    url.hostname.includes('makeup-api.herokuapp.com') ||
    url.hostname.includes('openbeautyfacts.org') ||
    url.hostname.includes('s3.amazonaws.com') ||
    url.pathname.startsWith('/api/')
  ) {
    return;
  }

  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/@vite') || url.pathname.includes('node_modules')) return;

  // Stratégie Network-First avec repli sur le cache pour les ressources locales
  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return networkResponse;
      })
      .catch(() => caches.match(request))
  );
});
