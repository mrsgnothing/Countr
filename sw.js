const prefix = "countr:" + self.registration.scope;
const cacheName = prefix + "v2";
const assets = [
  "./",
  "./index.html",
  "./app.js",
  "./cloud.js",
  "./vendor/supabase.js",
  "./styles.css",
  "./fonts/InterVariable-subset.woff2",
].map((path) => new URL(path, self.registration.scope).href);
self.addEventListener("install", (e) =>
  e.waitUntil(caches.open(cacheName).then((c) => c.addAll(assets))),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith(prefix) && k !== cacheName)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  url.hash = "";
  if (e.request.method !== "GET" || !assets.includes(url.href)) return;
  e.respondWith(
    fetch(e.request).catch(async () =>
      (await caches.open(cacheName)).match(url.href),
    ),
  );
});
