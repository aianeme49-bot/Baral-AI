// বড়াল AI service worker — offline shell so training mode (/t) works
// with no network at all. Bump CACHE_VERSION whenever index.html changes
// in a way old clients must pick up immediately.
"use strict";

const CACHE_VERSION = "baral-ai-v1";
const SHELL = ["./", "index.html", "logo.jpg", "manifest.json"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_VERSION)
      .then((cache) =>
        // Cache each shell file on its own so one failure can't block
        // the whole install.
        Promise.all(
          SHELL.map((url) => cache.add(url).catch(() => undefined))
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_VERSION)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // fonts etc: network

  // API calls are never cached and never served from cache.
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(fetch(request));
    return;
  }

  // Page navigations: network first (fresh app when online), falling
  // back to the cached shell offline — that's what makes /t truly work
  // with no connection.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches
            .open(CACHE_VERSION)
            .then((cache) => cache.put("index.html", copy))
            .catch(() => undefined);
          return response;
        })
        .catch(() =>
          caches
            .match("index.html", { ignoreSearch: true })
            .then((cached) => cached || caches.match("./"))
        )
    );
    return;
  }

  // Static shell assets (logo, manifest): cache first, refresh in the
  // background when the network answers.
  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches
              .open(CACHE_VERSION)
              .then((cache) => cache.put(request, copy))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() => cached);
      return cached || network;
    })
  );
});
