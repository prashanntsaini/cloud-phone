const FILES = ['/', '/style.css', '/app.js', '/extras.js', '/more.js', '/ios.js', '/tools.js', '/remote.js', '/igpost.js', '/os.js', '/os.css', '/ios.css', '/manifest.json', '/icon.svg'];
self.addEventListener('install', e => e.waitUntil(caches.open('phone-v1').then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || !FILES.includes(u.pathname)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open('phone-v1').then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
