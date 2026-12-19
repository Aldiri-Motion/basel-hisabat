// ذاكرة بسيطة لملفات التطبيق: بيفتح بسرعة، وبيجيب آخر نسخة لما يكون في نت
const CACHE = 'bayya3-v40';
const SHELL = ['./', 'index.html', 'app.js', 'i18n.js', 'data.js', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'zxing.min.js', 'supabase.min.js', '591.supabase.js', 'fonts/plex-arabic-400.woff2', 'fonts/plex-latin-400.woff2', 'fonts/plex-arabic-500.woff2', 'fonts/plex-latin-500.woff2', 'fonts/plex-arabic-600.woff2', 'fonts/plex-latin-600.woff2', 'fonts/plex-arabic-700.woff2', 'fonts/plex-latin-700.woff2'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // البيانات من السيرفر دايمًا مباشرة
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
});
// لما تكبس على الإشعار بيفتح بيّاع
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => cs.length ? cs[0].focus() : clients.openWindow(url)));
});
// إشعار جاي من السيرفر (حتى لو بيّاع مسكّر)
self.addEventListener('push', e => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'بيّاع', { body: d.body || '', tag: d.tag || 'bayya3', renotify: true, icon: 'icon-192.png', badge: 'icon-192.png', dir: 'rtl', lang: 'ar', data: { url: d.url || './' } }));
});
