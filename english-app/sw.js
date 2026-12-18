/* Service worker: funciona sin conexión y muestra notificaciones. */
const CACHE = "english-coach-v16";
const ASSETS = ["./", "./index.html", "./styles.css", "./js/curriculum.js", "./js/explanations.js", "./js/native.js", "./js/context.js", "./js/grammar.js", "./js/vocab.js", "./js/kate.js", "./js/play.js", "./js/connectors.js", "./js/words.js", "./js/pron.js", "./js/verbs-es.js", "./js/speak-guide.js", "./js/kate-lessons.js", "./js/kate-lessons-a2.js", "./js/kate-lessons-b1.js", "./js/kate-lessons-b2.js", "./js/kate-lessons-c1.js", "./js/puzzle.js", "./js/ai.js", "./js/app.js", "./manifest.webmanifest", "./icon.svg"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS))); self.skipWaiting(); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const copy = r.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request)));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window" }).then((cs) => (cs.length ? cs[0].focus() : self.clients.openWindow("./index.html"))));
});
