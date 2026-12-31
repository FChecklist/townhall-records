// Townhall service worker: keeps the page shell so the app opens without a network; never caches /api answers (votes and records must always be live).
// v2: v1 could keep the answer of /cdn-cgi/trace (the visitor's internet address and browser); the new name makes "activate" delete it.
const CACHE = "townhall-shell-v2";
const SHELL = ["/", "/offline/", "/assets/townhall.css", "/assets/core.js", "/release.json", "/manifest.webmanifest"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/") || u.pathname.startsWith("/cdn-cgi/") || u.pathname === "/release.json") return; // /cdn-cgi/ belongs to the host and is never saved
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); if (r.ok) caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then((m) => m || caches.match("/offline/"))));
});
