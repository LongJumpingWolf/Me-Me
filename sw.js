/* Service worker: makes the app load instantly and work fully offline.
 *
 * Strategy: stale-while-revalidate for the app shell. The cached copy is served
 * immediately, and a fresh copy is fetched in the background for next time.
 * Bump VERSION whenever you deploy a change so old caches are dropped.
 * Keep ASSETS in step with the files index.html loads; tests/static.js fails if they drift.
 */
const VERSION = 'v10';
const CACHE = 'meandme-' + VERSION;
const ASSETS = [
  './',
  'index.html',
  'supabase-config.js',
  'styles.css',
  'fonts/inter-tight-var.woff2',
  'fonts/jetbrains-mono-var.woff2',
  'manifest.webmanifest',
  'icons/favicon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('meandme-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(req, { ignoreSearch: true });
      const net = fetch(req)
        .then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; })
        .catch(() => null);
      if (hit) { e.waitUntil(net); return hit; }
      const res = await net;
      return res || (req.mode === 'navigate' ? cache.match('index.html') : Response.error());
    })
  );
});

/* Tapping a notification focuses the app, or opens it if it was closed. */
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow('./');
    })
  );
});
