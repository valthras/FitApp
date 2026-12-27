'use strict';

// Keep caches independent when multiple copies share a static host.
const scope = self.registration.scope;
const cachePrefix = 'formwork-offline:' + encodeURIComponent(new URL(scope).pathname) + ':';
const CACHE_NAME = cachePrefix + 'v3';
const PRECACHE = [
  './',
  './index.html',
  './storage.js',
  './insights.js',
  './refresh.css',
  './manifest.json',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png'
];

async function saveFiles(cache, paths) {
  const requests = paths.map(path => new Request(new URL(path, scope), { cache: 'reload' }));
  await cache.addAll(requests);
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    // Install only after the entire app has been saved successfully.
    await saveFiles(cache, PRECACHE);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    const obsolete = names.filter(name => name.startsWith(cachePrefix) && name !== CACHE_NAME);
    await Promise.all(obsolete.map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function cachedResponse(request) {
  const cache = await caches.open(CACHE_NAME);
  const navigation = request.mode === 'navigate';
  const cached = await cache.match(request, { ignoreSearch: navigation });
  if (cached) return cached;

  // Home Screen launches and deep links can use an alternate navigation URL.
  if (navigation) {
    const app = await cache.match('./index.html');
    if (app) return app;
  }
  return fetch(request);
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  event.respondWith(cachedResponse(request));
});

self.addEventListener('message', event => {
  if (event.data !== 'check-formwork-cache' || !event.ports[0]) return;
  event.waitUntil((async () => {
    const port = event.ports[0];
    try {
      const cache = await caches.open(CACHE_NAME);
      const files = await Promise.all(PRECACHE.map(path => cache.match(path)));
      const missing = PRECACHE.filter((path, index) => !files[index]);
      if (missing.length) await saveFiles(cache, missing);
      port.postMessage(true);
    } catch {
      port.postMessage(false);
    }
  })());
});
