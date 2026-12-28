/* VDC Daily Log service worker: makes the app installable, keeps a copy for when there's no signal,
   and shows push notifications + the app-icon badge. */
const CACHE = 'vdc-log-v1';
self.addEventListener('install', e => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(['./', './icon-192.png', './badge-96.png'])).catch(() => {}));
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});
/* Always try the network first so everyone gets the newest version; fall back to the saved copy offline. */
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || r.mode !== 'navigate' || new URL(r.url).origin !== location.origin) return;
  e.respondWith(fetch(r).then(res => {
    const copy = res.clone();
    caches.open(CACHE).then(c => c.put('./', copy)).catch(() => {});
    return res;
  }).catch(() => caches.match('./')));
});
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (_) { d = { title: 'Daily Log', body: e.data ? e.data.text() : '' }; }
  e.waitUntil((async () => {
    await self.registration.showNotification(d.title || 'Daily Log', {
      body: d.body || '', icon: './icon-192.png', badge: './badge-96.png',
      tag: d.tag || undefined, renotify: !!d.tag, data: { url: d.url || './' }
    });
    try {
      if (self.navigator && 'setAppBadge' in self.navigator) {
        if (d.badge) await self.navigator.setAppBadge(d.badge); else await self.navigator.clearAppBadge();
      }
    } catch (_) {}
  })());
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope)) { await w.focus(); w.postMessage({ type: 'go', url }); return; }
    }
    await self.clients.openWindow(url);
  })());
});
