/* ChatAgent PWA service worker — shell hors-ligne honnête :
   - navigations : réseau d'abord, repli sur le shell caché (jamais de fausse réponse) ;
   - assets statiques (icônes, manifest, _next/static) : cache d'abord ;
   - API : JAMAIS interceptées (données, jetons, SSE doivent rester live). */
const CACHE = "chatagent-shell-v4";
const SHELL = ["/chat", "/copilot", "/manifest.webmanifest", "/copilot.webmanifest", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/copilot/zin-192.png", "/copilot/zin-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return; // live uniquement
  if (event.request.mode === "navigate") {
    /* Le repli hors-ligne suit la famille de la page demandée :
       /copilot* → shell /copilot, sinon /chat. */
    const family = url.pathname.startsWith("/copilot") ? "/copilot" : "/chat";
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(family, copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match(family).then((hit) => hit || caches.match("/chat")))
    );
    return;
  }
  if (url.pathname.startsWith("/_next/static/") || SHELL.includes(url.pathname)) {
    event.respondWith(
      caches.match(event.request).then((hit) => hit || fetch(event.request).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(event.request, copy)).catch(() => {});
        return res;
      }))
    );
  }
});
