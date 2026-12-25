// Do not edit. Generated from build/sw.src.js by build/build.mjs. Keeps a full copy of the app so it opens without internet.
const VERSION = '276a3e9e818f';
const FILES = {
  "index.html": "sha256-8BlT7I+fW+IlTXVhumcJGnCv623UegO22tjJ7ucMesI=",
  "app.css": "sha256-qeF29xZlRiYC/8+lJ9eJ1RBAob/42xaWD6XA6owFDX0=",
  "config.js": "sha256-yq1QewZBrJCEW7nEUzr7IrugP7kzjted3Qvt1+P9XBI=",
  "cloud.js": "sha256-8KCx40AW9zzSdk78ZGedr/mM4VBo3JgGHFQ+rIl2JRc=",
  "plan.js": "sha256-AocoxFxz065pxNtOWXPCIPAm0o/T4LUpYLAQXV6IYRM=",
  "apple-touch-icon.png": "sha256-1KbkrqcsRbB01huJkTgpMc+hqXl9hh35vdamU9WIoy4=",
  "icon-192.png": "sha256-PIX64XsNruBZGZ+HjMAAWZE3eQnVl0++jbjIq38rqwY=",
  "vendor/chart.umd.js": "sha256-DuKDN/JYOKel1rHosrAieasQ6A4XwhepmJOnpxfyugU=",
  "vendor/firebase-app.js": "sha256-rCHvnqvMW8eoxBHTG6ekFSJGmdZ4zJpiaZoHrBdubm4=",
  "vendor/firebase-firestore.js": "sha256-UwFovLQGeQKUeae16nDJ7yL0zHraeN1XCqSZTATihog=",
  "fonts/prompt-thai-400.woff2": "sha256-tA8+0E2ij5OlKbO2FdvPH6OxzZPHZt9reQIjcLrAc8Q=",
  "fonts/prompt-thai-500.woff2": "sha256-8G4mWY3ng432B3xhyp+9FJ6tE54HTy3obIAa2pzYEXU=",
  "fonts/prompt-thai-600.woff2": "sha256-wYlg+QEjWRTrWtglK1XVyTv94WQs9CmEoGhmJ2oUUjs=",
  "fonts/prompt-thai-700.woff2": "sha256-krmVKvkxxKiDD3kxWwmPAFoXXxz/KwFgGUTIo/dT5t4=",
  "fonts/prompt-latin-400.woff2": "sha256-XXWj+3uGd+3T06YyNz6TVYD7IAReI5zsBgzipw8uMt0=",
  "fonts/prompt-latin-500.woff2": "sha256-QP63ojWDFRMa6xoshnvT1PkV9qP2d09SzKfPFy5CWKY=",
  "fonts/prompt-latin-600.woff2": "sha256-X4PHl6na9m3x25y3f2WgLtgCG4k+Mc+U+2iWCuHywpU=",
  "fonts/prompt-latin-700.woff2": "sha256-1AtW029/M7SIgm/MLeMZ61fQ0EGoDpC610bxfKCoLbQ="
};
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
