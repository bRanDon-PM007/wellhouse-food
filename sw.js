const prefix = "wellhouse-food-shell-";
const cacheName = prefix + "1";
const files = [
  "./", "./index.html", "./src/app.mjs?v=1", "./src/storage.mjs?v=1",
  "./src/nutrition.mjs?v=1", "./src/style.css?v=1", "./manifest.webmanifest",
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
    return (await cache.match(request)) || fetch(request);
  })());
});
