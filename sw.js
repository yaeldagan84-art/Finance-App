/* Service worker — offline app shell (cache-first, refreshed in background) */
const CACHE = 'million-v3';
const ASSETS = [
  './', './index.html', './manifest.webmanifest', './css/styles.css',
  './js/core.js', './js/importer.js', './js/charts.js', './js/app.js', './vendor/xlsx.full.min.js', './vendor/supabase.js', './js/config.js', './js/sync.js',
  './fonts/fonts.css', './fonts/Heebo-hebrew.woff2', './fonts/Heebo-latin.woff2',
  './fonts/FrankRuhlLibre-hebrew.woff2', './fonts/FrankRuhlLibre-latin.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'
];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then((hit) => {
    const net = fetch(e.request).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, copy)); }
      return res;
    }).catch(() => hit);
    return hit || net;
  }));
});
