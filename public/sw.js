/*
 * Wishbrick service worker: keeps the Play pages on the phone, so "Open the controller" still works
 * once the phone has joined the set's Wi-Fi (which has no internet). Only /play pages and the site's
 * static files are cached; everything else goes straight to the network as usual.
 */
const CACHE = "wishbrick-play-v1";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("wishbrick-play-") && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const isPlay = url.pathname === "/play" || url.pathname.startsWith("/play/");
  const isStatic = url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname === "/manifest.webmanifest";
  if (isStatic) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })),
    );
  } else if (isPlay) {
    // Network first (fresh game files), the saved copy when offline
    e.respondWith(
      fetch(req)
        .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); } return res; })
        .catch(() => caches.match(req).then((hit) => hit || caches.match("/play")).then((hit) => hit || new Response("Offline. Join the set's Wi-Fi and open 192.168.4.1.", { headers: { "content-type": "text/plain" } }))),
    );
  }
});
