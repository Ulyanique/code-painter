// A small offline shell. Static same-origin assets are cached when used; large
// downloads and Range requests (usually streaming media) are deliberately skipped.
// Increment the cache name when the cache strategy or cached content contract changes.
const CACHE_NAME = "code-painter-static-v1";
const SCOPE_URL = new URL(self.registration.scope);
const APP_SHELL_URL = new URL("./", SCOPE_URL).href;
const PRECACHE_URLS = [APP_SHELL_URL, new URL("site.webmanifest", SCOPE_URL).href];

async function cacheResponse(request, response) {
  if (response.ok && response.status === 200) {
    try {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    } catch {
      // Quota or storage errors must not prevent the network response reaching the app.
    }
  }
  return response;
}

function isInScope(url) {
  return url.origin === SCOPE_URL.origin && url.pathname.startsWith(SCOPE_URL.pathname);
}

function isCacheable(request, url) {
  return (
    request.method === "GET" &&
    !request.headers.has("range") &&
    isInScope(url) &&
    !url.pathname.endsWith("/service-worker.js") &&
    !url.pathname.includes("/download/")
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      await cache.addAll(PRECACHE_URLS);
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        names
          .filter((name) => name.startsWith("code-painter-static-") && name !== CACHE_NAME)
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (!isCacheable(request, url)) return;

  if (request.mode === "navigate") {
    event.respondWith(
      (async () => {
        const cache = await caches.open(CACHE_NAME);
        try {
          return await cacheResponse(request, await fetch(request));
        } catch {
          return (
            (await cache.match(request)) || (await cache.match(APP_SHELL_URL)) || Response.error()
          );
        }
      })(),
    );
    return;
  }

  // Stale-while-revalidate: return cached assets immediately and refresh them in
  // the background; first-time requests use the network and populate the cache.
  const update = fetch(request).then((response) => cacheResponse(request, response));
  event.waitUntil(
    update.then(
      () => undefined,
      () => undefined,
    ),
  );
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = await cache.match(request);
      if (cached) return cached;
      try {
        return await update;
      } catch {
        return Response.error();
      }
    })(),
  );
});
