/* Hotel Mahaveer Inn - push notification service worker */
self.addEventListener('install', e => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'Hotel Mahaveer Inn', {
    body: d.body || '', icon: 'icon-192.png', badge: 'icon-192.png',
    tag: d.tag || 'order', renotify: true, vibrate: [200, 100, 200], data: { url: d.url || '' }
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const u = new URL((e.notification.data && e.notification.data.url) || '', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async cs => {
    for (const c of cs) {
      if (c.url.startsWith(self.registration.scope)) {
        try { const n = await c.navigate(u); return (n || c).focus(); } catch (x) { try { return c.focus(); } catch (y) {} }
      }
    }
    return self.clients.openWindow(u);
  }));
});
