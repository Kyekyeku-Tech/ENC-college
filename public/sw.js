// The build replaces the revision with a hash of this worker and its public assets.
const CACHE_PREFIX = "enc-college-offline-";
const CACHE_NAME = `${CACHE_PREFIX}__PWA_REVISION__`;
const OFFLINE_URL = "/offline.html";
const PUBLIC_ASSETS = [
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then(async (cache) => {
      await cache.addAll(
        PUBLIC_ASSETS.map(
          (url) => new Request(url, { cache: "reload", credentials: "omit" }),
        ),
      );
      await self.skipWaiting();
    }),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(async (names) => {
      await Promise.all(
        names
          .filter(
            (name) => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME,
          )
          .map((name) => caches.delete(name)),
      );
      await self.clients.claim();
    }),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  // Account operations, Firebase traffic and authenticated responses stay online.
  if (
    request.method !== "GET" ||
    url.origin !== self.location.origin ||
    /^\/api(?:\/|$)/.test(url.pathname) ||
    request.headers.has("authorization") ||
    request.headers.has("range")
  ) {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => {
        const cache = await caches.open(CACHE_NAME);
        return (
          (await cache.match(OFFLINE_URL)) ||
          new Response("Connect to the internet to open Enc College.", {
            status: 503,
            headers: { "Content-Type": "text/plain; charset=utf-8" },
          })
        );
      }),
    );
  } else if (!url.search && PUBLIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        return (await cache.match(url.pathname)) || fetch(request);
      }),
    );
  }
});
