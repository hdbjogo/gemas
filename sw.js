// Offline: guarda os arquivos do app. Com internet busca sempre a versão nova (validando no servidor),
// assim os arquivos nunca ficam misturados entre versões; sem internet usa a cópia guardada.
const CACHE = "gemas-v6";
const FILES = ["./", "index.html", "app.js", "game-core.js", "soft.js", "manifest.webmanifest",
               "icon-192.png", "icon-512.png", "apple-touch-icon.png",
               ...[0, 1, 2, 3, 4, 5, 6].flatMap((i) => [`gems/acrylic-${i}.png`, `gems/jelly-${i}.png`])];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    try {
      const r = await Promise.race([
        fetch(e.request, { cache: "no-cache" }),
        new Promise((_, no) => setTimeout(() => no(new Error("lento")), 4000)),
      ]);
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch {
      return (await c.match(e.request, { ignoreSearch: true })) || Response.error();
    }
  })());
});
