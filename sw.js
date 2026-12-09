/* Hotel Mahaveer Inn - service worker: fast cache (offline) + push notifications */
const V = 'rd-shell-v4', IMG = 'rd-img-v1';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
const CDN = /(^|\.)(cdnjs\.cloudflare\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)$/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V)
    .then(c => Promise.allSettled(SHELL.map(u => c.add(new Request(u, { cache: 'reload' })))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== V && k !== IMG).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function trim(c, max) {
  const ks = await c.keys();
  if (ks.length > max) await Promise.all(ks.slice(0, ks.length - max).map(k => c.delete(k)));
}
// cache first (instant), refresh in background
function swr(req, name, max) {
  return caches.open(name).then(async c => {
    const hit = await c.match(req);
    const net = fetch(req).then(r => {
      if (r && (r.ok || r.type === 'opaque')) { c.put(req, r.clone()); if (max) trim(c, max); }
      return r;
    }).catch(() => null);
    return hit || net.then(r => r || Response.error());
  });
}
// network first (always fresh), but fall back to the saved copy if the network is slow/offline
function netFirst(req, ms) {
  return caches.open(V).then(c => new Promise(res => {
    let done = false;
    const fall = () => c.match(req, { ignoreSearch: true }).then(h => h || c.match('index.html')).then(h => { if (!done && h) { done = true; res(h); } });
    const t = setTimeout(fall, ms);
    fetch(req).then(r => {
      clearTimeout(t);
      if (r && r.ok) c.put(req, r.clone());
      if (!done) { done = true; res(r); }
    }).catch(() => { clearTimeout(t); fall().then(() => { if (!done) { done = true; res(Response.error()); } }); });
  }));
}
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin === location.origin) {
    if (u.pathname.endsWith('/sw.js')) return;
    if (r.mode === 'navigate' || u.pathname.endsWith('/') || u.pathname.endsWith('index.html')) e.respondWith(netFirst(r, 3500));
    else e.respondWith(swr(r, V));
  } else if (CDN.test(u.hostname)) {
    e.respondWith(swr(r, V));
  } else if (/\.supabase\.co$/.test(u.hostname) && u.pathname.startsWith('/storage/v1/object/public/')) {
    e.respondWith(swr(r, IMG, 120));                       // menu photos
  }                                                         // baaki sab (Supabase API, maps) seedha network se
});

/* ---------- push notifications ---------- */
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
