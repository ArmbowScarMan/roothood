// Roothood service worker: hämtar alltid senaste versionen när nätet finns, annars sparad kopia.
const CACHE = 'roothood-v28';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './maskable-192.png', './maskable-512.png', './badge-96.png', './phosphor/style.css', './phosphor/Phosphor.woff2', './supabase.js', './shelf-img.js', './demo-plants.js', './news.js']; // en.js hämtas bara när engelska väljs
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)));
  self.skipWaiting();
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })
      .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
  );
});

// Påminnelser: visa notisen som servern skickar
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Roothood', {
    body: d.body || '', icon: 'icon-192.png', badge: 'badge-96.png', tag: d.tag || 'roothood-water', renotify: true,
    data: { url: d.url || './?tab=mine', tool: d.tool || null }
  }));
});
// Tryck på notisen: öppna Min samling (eller växla till appen om den redan är öppen)
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const d = e.notification.data || {};
  const url = new URL(d.url || './', self.registration.scope).href;
  const open = () => self.clients.openWindow(url);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async list => {
    const c = list.find(x => x.url.startsWith(self.registration.scope) && 'focus' in x);
    if (!c) return open();
    // Ett fönster i bakgrunden kan vara fruset och kan då inte hämtas fram. Då öppnar vi appen på nytt på rätt sida.
    try {
      const sp = new URL(url).searchParams;
      c.postMessage(d.tool ? { tool: d.tool } : sp.get('listing') ? { listing: +sp.get('listing') } : { tab: sp.get('tab') || 'home' });
      const f = await c.focus();
      if (!f) return open();
    } catch (err) { return open(); }
  }).catch(() => open()));
});
