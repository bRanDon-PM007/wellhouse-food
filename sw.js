const prefix = "wellhouse-food-shell-";
const cacheName = prefix + "10";
const gemmaCache = "wellhouse-food-gemma-runtime-v1";
const gemmaRuntimeUrl = new URL("./vendor/gemma-v1/", self.registration.scope).href;
const scannerCache = "wellhouse-food-ocr-v1";
const scannerUrl = new URL("./vendor/ocr-v1/", self.registration.scope).href;
const isScannerAsset = (request) => request.url.startsWith(scannerUrl);
const files = [
  "./", "./index.html", "./src/app.mjs?v=9", "./src/storage.mjs?v=3",
  "./src/nutrition.mjs?v=1", "./src/style.css?v=7", "./manifest.webmanifest",
  "./src/ocr.mjs?v=1", "./src/label.mjs?v=1", "./src/gemma.mjs?v=1", "./src/gemma-worker.mjs?v=1", "./src/starter-foods.mjs?v=2", "./src/everyday-foods.mjs?v=1",
  "./src/indb.mjs?v=1", "./src/history.mjs?v=1", "./src/usda.mjs?v=1", "./vendor/indb-v1/xlsx.mjs",
  "./assets/food-icon-192.png", "./assets/food-icon-512.png"
];
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files.map((path) =>
    new Request(new URL(path, self.registration.scope), { cache: "reload" })
  ))));
});
self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const obsolete = (await caches.keys()).filter((name) => name.startsWith(prefix) && name !== cacheName);
    await Promise.all(obsolete.map(async (name) => {
      if (name === prefix + "2") {
        const oldCache = await caches.open(name);
        const scanner = await caches.open(scannerCache);
        const downloads = (await oldCache.keys()).filter(isScannerAsset);
        try {
          await Promise.all(downloads.map(async (request) => {
            const response = await oldCache.match(request);
            if (response) await scanner.put(request, response);
          }));
        } catch {
          // Preserve the previous scanner downloads if they could not be moved.
          return;
        }
      }
      await caches.delete(name);
    }));
    await self.clients.claim();
  })());
});
self.addEventListener("message", (event) => {
  if (event.data === "wellhouse-food-gemma-v1") event.ports[0]?.postMessage("ready");
});
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || !request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const scannerAsset = isScannerAsset(request);
    const gemmaAsset = request.url.startsWith(gemmaRuntimeUrl);
    const cache = await caches.open(scannerAsset ? scannerCache : gemmaAsset ? gemmaCache : cacheName);
    if (request.mode === "navigate") {
      return fetch(request).catch(() => cache.match("./index.html"));
    }
    const cached = (await cache.match(request))
      || (scannerAsset && await caches.match(request, { cacheName: prefix + "2" }));
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok && (scannerAsset || gemmaAsset)) {
      try { await cache.put(request, response.clone()); } catch { /* Scanning still works online. */ }
    }
    return response;
  })());
});
