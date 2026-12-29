const STATIC_CACHE = 'ledgerflow-static-v3';
const RUNTIME_CACHE = 'ledgerflow-runtime-v3';
const MAX_RUNTIME_ENTRIES = 60;

const PRECACHE_ASSETS = [
  '/icon-192x192.png',
  '/icon-512x512.png',
];

const SHELL_ROUTES = ['/dashboard', '/login'];

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const excess = keys.length - maxEntries;
  await Promise.all(keys.slice(0, excess).map((key) => cache.delete(key)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const staticCache = await caches.open(STATIC_CACHE);
      await staticCache.addAll(PRECACHE_ASSETS);

      // Best-effort shell warmup so first offline/cold open hits cache fast
      const runtimeCache = await caches.open(RUNTIME_CACHE);
      await Promise.allSettled(
        SHELL_ROUTES.map(async (route) => {
          const response = await fetch(route, { cache: 'no-cache' });
          if (response.ok && !response.redirected) {
            await runtimeCache.put(route, response);
          }
        })
      );
    })()
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  const validCaches = new Set([STATIC_CACHE, RUNTIME_CACHE]);
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames
          .filter((name) => !validCaches.has(name))
          .map((name) => caches.delete(name))
      );
      await self.clients.claim();
    })()
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Let browser handle external origins (Firebase, Google APIs, extensions, etc.)
  if (url.origin !== self.location.origin) return;

  // Never cache service worker, manifest, API routes, or dev HMR
  if (
    url.pathname === '/sw.js' ||
    url.pathname === '/manifest.webmanifest' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.includes('/_next/webpack-hmr')
  ) {
    return;
  }

  // Never cache Next.js App Router RSC payload requests so client navigation stays fresh
  if (
    request.headers.get('RSC') === '1' ||
    request.headers.get('Next-Router-Prefetch') === '1' ||
    url.searchParams.has('_rsc')
  ) {
    return;
  }

  // Immutable Next.js hashed build assets: Cache-First (zero wasted network requests)
  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(STATIC_CACHE);
        const cached = await cache.match(request);
        if (cached) return cached;

        const response = await fetch(request);
        if (response.ok) {
          cache.put(request, response.clone());
        }
        return response;
      })()
    );
    return;
  }

  // HTML navigations: Network-First with fast cached shell fallback
  if (
    request.mode === 'navigate' ||
    request.headers.get('accept')?.includes('text/html')
  ) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(RUNTIME_CACHE);
        try {
          const response = await fetch(request);
          if (response.ok && !response.redirected) {
            cache.put(request, response.clone()).then(() => {
              void trimCache(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES);
            });
          }
          return response;
        } catch {
          return (
            (await cache.match(request)) ||
            (await cache.match('/dashboard')) ||
            (await cache.match('/login')) ||
            Response.error()
          );
        }
      })()
    );
    return;
  }

  // Other same-origin static assets (icons, images, fonts, SVGs): Stale-While-Revalidate
  const isPublicStatic =
    url.pathname.endsWith('.png') ||
    url.pathname.endsWith('.jpg') ||
    url.pathname.endsWith('.jpeg') ||
    url.pathname.endsWith('.webp') ||
    url.pathname.endsWith('.svg') ||
    url.pathname.endsWith('.ico') ||
    url.pathname.endsWith('.woff2') ||
    url.pathname.endsWith('.woff');

  if (isPublicStatic) {
    event.respondWith(
      (async () => {
        const cache = await caches.open(RUNTIME_CACHE);
        const cached = await cache.match(request);

        const networkPromise = fetch(request)
          .then((response) => {
            if (response.ok) {
              cache.put(request, response.clone()).then(() => {
                void trimCache(RUNTIME_CACHE, MAX_RUNTIME_ENTRIES);
              });
            }
            return response;
          })
          .catch(() => cached || Response.error());

        return cached || networkPromise;
      })()
    );
  }
});
