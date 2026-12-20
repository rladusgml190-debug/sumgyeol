// 숨결 서비스 워커: 알림 받기 + 바다가 끊겨도 열리게(숨결 첫 화면만 저장)
const CACHE = 'sumgyeol-v1';
const CORE = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// 숨결 첫 화면만 맡아요(bamboo, foot-fit 같은 다른 페이지는 건드리지 않아요). 새 버전을 먼저, 안 되면 저장본.
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const base = new URL('./', self.registration.scope).pathname;
  const isHome = u.pathname === base || u.pathname === base + 'index.html';
  const isAsset = u.pathname.startsWith(base + 'icons/') || u.pathname === base + 'manifest.webmanifest';
  if (!isHome && !isAsset) return;
  e.respondWith(
    fetch(e.request).then(r => {
      if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(isHome ? './' : e.request, copy)); }
      return r;
    }).catch(() => caches.match(isHome ? './' : e.request))
  );
});

self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data && e.data.text() }; }
  const title = d.title || '숨결';
  e.waitUntil(self.registration.showNotification(title, {
    body: d.body || '숨 고를 시간이에요 🌊',
    icon: 'icons/icon-192.png',
    badge: 'icons/icon-192.png',
    tag: 'sumgyeol-remind',
    renotify: true,
    data: { url: d.url || './?from=push' },
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './?from=push', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) if (c.url.startsWith(self.registration.scope) && 'focus' in c) { c.navigate(url).catch(() => {}); return c.focus(); }
    return self.clients.openWindow(url);
  }));
});
