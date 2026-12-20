const prefix = "wellhouse-food-shell-";
const cacheName = prefix + "2";
const files = [
  "./", "./index.html", "./src/app.mjs?v=2", "./src/storage.mjs?v=1",
  "./src/nutrition.mjs?v=1", "./src/style.css?v=2", "./manifest.webmanifest",
  "./src/ocr.mjs?v=1", "./src/label.mjs?v=1",
  "./assets/icon-192.png", "./assets/icon-512.png"
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files.map((path) =>
    new Request(new URL(path, self.registration.scope), { cache: "reload" })
  ))));
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const obsolete = (await caches.keys()).filter((name) => name.startsWith(prefix) && name !== cacheName);
    await Promise.all(obsolete.map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    if (request.mode === "navigate") {
      return fetch(request).catch(() => cache.match("./index.html"));
    }
    const cached = await cache.match(request);
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && request.url.startsWith(new URL("./vendor/ocr-v1/", self.registration.scope).href)) {
      try { await cache.put(request, response.clone()); } catch { /* Scanning still works online. */ }
    }
    return response;
  })());
});
