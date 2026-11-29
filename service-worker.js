// Cache simples para o app funcionar offline. Os dados ficam no localStorage, não aqui.
const CACHE = "zazzoufinance-v12";
const FICHEIROS = ["./", "./index.html", "./styles.css?v=31", "./app.js?v=31", "./i18n.js?v=1", "./manifest.json", "./icon-192.png", "./icon-512.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHEIROS)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Rede primeiro (para receber atualizações), cache se estiver offline.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || e.request.url.includes("tokens.json") || e.request.url.includes("noticias.json") || e.request.url.includes("coingecko") || e.request.url.includes("goatcounter")) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => { const copia = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copia)); return r; })
      .catch(() => caches.match(e.request))
  );
});
