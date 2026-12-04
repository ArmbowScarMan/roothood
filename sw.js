// Roothood service worker: hämtar alltid senaste versionen när nätet finns, annars sparad kopia.
const CACHE = 'roothood-v61';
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

// Felsökning av notiser: skickar en rad till Sentry (ingen persondata) så vi ser om push och notisklick når appen.
const SENTRY_ENV = 'https://o4512407454482432.ingest.de.sentry.io/api/4512407548657744/envelope/?sentry_key=bccb5dfe8539399d223e5a395f1b2355&sentry_version=7';
function dbg(msg, extra) {
  try {
    const id = Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    const ev = { event_id: id, message: 'sw: ' + msg, level: 'info', platform: 'javascript', tags: { sw: CACHE, kind: 'notis' }, extra: extra || {} };
    return fetch(SENTRY_ENV, { method: 'POST', body: JSON.stringify({ event_id: id, sent_at: new Date().toISOString() }) + '\n{"type":"event"}\n' + JSON.stringify(ev), keepalive: true }).catch(() => {});
  } catch (e) { return Promise.resolve(); }
}
self.addEventListener('error', e => { dbg('fel i service worker', { m: String(e.message || e).slice(0, 200) }); });
self.addEventListener('unhandledrejection', e => { dbg('ohanterat löfte', { m: String(e.reason && e.reason.message || e.reason).slice(0, 200) }); });

// Påminnelser: visa notisen som servern skickar
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  dbg('push mottagen', { tag: d.tag || '' });
  e.waitUntil(self.registration.showNotification(d.title || 'Roothood', {
    body: d.body || '', icon: 'icon-192.png', badge: 'badge-96.png', tag: d.tag || 'roothood-water', renotify: true,
    data: { url: d.url || './?tab=mine', tool: d.tool || null }
  }));
});
// Tryck på notisen: är appen synlig byter vi sida direkt. Annars öppnar vi appen på nytt på rätt sida
// (på Android kan focus() lyckas utan att en app i bakgrunden kommer fram).
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const d = e.notification.data || {};
  const url = new URL(d.url || './', self.registration.scope).href;
  const open = why => { dbg('öppnar nytt fönster', { why }); return self.clients.openWindow(url).then(w => { dbg('openWindow klar', { fönster: !!w }); return w; }).catch(err => { dbg('openWindow misslyckades', { m: String(err && err.message || err).slice(0, 200) }); }); };
  dbg('notisklick', { url: url.replace(self.registration.scope, './') });
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async list => {
    const c = list.find(x => x.url.startsWith(self.registration.scope) && 'focus' in x);
    if (!c) return open('inget fönster');
    if (c.visibilityState !== 'visible') return open('fönstret syns inte (' + c.visibilityState + ')');
    try {
      const sp = new URL(url).searchParams;
      c.postMessage(d.tool ? { tool: d.tool } : sp.get('listing') ? { listing: +sp.get('listing') } : { tab: sp.get('tab') || 'home' });
      const f = await c.focus();
      dbg('focus klar', { ok: !!f });
      if (!f) return open('focus gav inget');
    } catch (err) { return open('fel vid focus'); }
  }).catch(err => { dbg('fel i notisklick', { m: String(err && err.message || err).slice(0, 200) }); return open('fel'); }));
});
self.addEventListener('notificationclose', () => { dbg('notis stängd utan tryck'); });
