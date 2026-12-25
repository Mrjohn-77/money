// Generated from build/sw.src.js by build/build.mjs. Keeps a full copy of the app so it opens without internet.
const VERSION = '__VERSION__';
const FILES = __FILES__;
const CACHE = 'money-' + VERSION;

// Each file must match its checksum, so a half-published update is never installed
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(CACHE);
  await Promise.all(Object.entries(FILES).map(async ([file, integrity]) => {
    const res = await fetch(`${file}?v=${VERSION}`, { cache: 'reload', integrity });
    if (!res.ok) throw new Error(`${file}: ${res.status}`);
    await cache.put(file, res);
  }));
  await self.skipWaiting();
})()));

self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const name of await caches.keys()) {
    if (name.startsWith('money-') && name !== CACHE) await caches.delete(name);
  }
  await self.clients.claim();
})()));

self.addEventListener('fetch', event => {
  const { request } = event;
  const scope = self.registration.scope;
  const url = request.url.split(/[?#]/)[0];
  if (request.method !== 'GET' || !url.startsWith(scope)) return;
  const file = url.slice(scope.length) || 'index.html';
  if (!Object.hasOwn(FILES, file)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    return (await cache.match(file)) || fetch(request);
  })());
});
