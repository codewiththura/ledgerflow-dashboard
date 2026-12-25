const CACHE_NAME = "ledgerflow-cache-v3";
const PRECACHE_ASSETS = ["/", "/icon-192x192.png", "/icon-512x512.png"];

const IMMUTABLE_PATH_PREFIX = "/_next/static/";
const STATIC_ASSET_EXTENSIONS = [".png", ".svg", ".ico", ".css", ".js", ".woff2", ".woff"];
const BYPASS_PATHS = ["/sw.js", "/manifest.webmanifest"];

function isCacheableResponse(response) {
  return Boolean(response && response.ok && response.status === 200 && response.type === "basic");
}

function shouldBypassRequest(url) {
  if (BYPASS_PATHS.includes(url.pathname)) return true;
  if (url.pathname.startsWith("/api/")) return true;
  if (url.pathname.includes("/_next/webpack-hmr")) return true;
  if (
    url.hostname.includes("firestore.googleapis.com") ||
    url.hostname.includes("identitytoolkit.googleapis.com")
  ) {
    return true;
  }
  return false;
}

function isStaticAsset(pathname) {
  return STATIC_ASSET_EXTENSIONS.some((ext) => pathname.endsWith(ext));
}

async function cachePutIfValid(request, response) {
  if (!isCacheableResponse(response)) return;
  const cache = await caches.open(CACHE_NAME);
  await cache.put(request, response);
}

async function networkFirstNavigation(request) {
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      cachePutIfValid(request, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    const cached = await caches.match(request);
    if (cached) return cached;
    const rootFallback = await caches.match("/");
    return rootFallback || new Response("Offline", { status: 503, statusText: "Service Unavailable" });
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (isCacheableResponse(response)) {
      cachePutIfValid(request, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    return new Response("Asset unavailable offline", { status: 503 });
  }
}

async function staleWhileRevalidate(request) {
  const cached = await caches.match(request);
  const networkPromise = fetch(request)
    .then((response) => {
      if (isCacheableResponse(response)) {
        cachePutIfValid(request, response.clone()).catch(() => {});
      }
      return response;
    })
    .catch(() => cached || new Response("Offline", { status: 503 }));

  return cached || networkPromise;
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        )
      )
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  const type = event.data?.type;
  if (type === "SKIP_WAITING") {
    self.skipWaiting();
  } else if (type === "CLEAR_CACHE") {
    event.waitUntil(
      caches
        .keys()
        .then((cacheNames) => Promise.all(cacheNames.map((name) => caches.delete(name))))
    );
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (shouldBypassRequest(url)) {
    event.respondWith(fetch(request));
    return;
  }

  // Immutable hashed Next.js assets: Cache-First for instant loads
  if (url.pathname.startsWith(IMMUTABLE_PATH_PREFIX)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  // HTML navigations: Network-First so users always see fresh shell online
  if (request.mode === "navigate" || request.headers.get("accept")?.includes("text/html")) {
    event.respondWith(networkFirstNavigation(request));
    return;
  }

  // Other same-origin static assets & fallback: Stale-While-Revalidate
  if (isStaticAsset(url.pathname)) {
    event.respondWith(staleWhileRevalidate(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});
