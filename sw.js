// Offline support: always try the network first (so updates show at once), fall back to the saved copy.
const CACHE = 'chor-sipahi-v2';
const FILES = [
  './', './index.html', './css/style.css', './manifest.webmanifest', './fonts/baloo2.woff2',
  './js/main.js', './js/game.js', './js/table.js', './js/online.js', './js/net.js', './js/art.js',
  './js/audio.js', './js/fx.js', './js/store.js', './js/bots.js',
  './icons/icon-192.png', './icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
