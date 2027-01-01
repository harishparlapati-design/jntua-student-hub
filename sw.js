/* JNTUA Student Hub — network-first app shell with offline fallback. */
const CACHE_NAME = "jntua-student-hub-v31";
const APP_SHELL = [
  "./",
  "./index.html",
  "./custom-overrides.css",
  "./motion-effects.js",
  "./auto-update.js",
  "./manifest.webmanifest",
  "./app-release.json",
  "./icons/jntua-hub.svg",
  "./academic-catalogue.js",
  "./student-sync.js",
  "./results.js",
  "./results-data.json",
  "./news.js",
  "./papers.js",
  "./regulation-wizard-v4.js",
  "./sgpa-enhancements.js",
  "./supabase-config.js",
  "./previous-papers.html"
];

self.addEventListener("install", event => event.waitUntil(
  caches.open(CACHE_NAME)
    .then(cache => cache.addAll(APP_SHELL.map(url => new Request(url, { cache: "reload" }))))
    .then(() => self.skipWaiting())
));

self.addEventListener("message", event => {
  if (event.data && event.data.type === "JSH_SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("activate", event => event.waitUntil(
  caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith("jntua-student-hub-") && key !== CACHE_NAME).map(key => caches.delete(key))))
    .then(() => self.clients.claim())
));

async function networkFirst(request) {
  const cache = await caches.open(CACHE_NAME);
  try {
    // "no-cache" asks the server for the newest copy instead of reusing the browser's saved one.
    const response = await fetch(request, { cache: "no-cache" });
    if (response && response.ok && response.type === "basic") {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const cached = await cache.match(request);
    if (cached) return cached;
    if (request.mode === "navigate") {
      return (await cache.match("./index.html")) || Response.error();
    }
    throw error;
  }
}

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(networkFirst(request));
});
